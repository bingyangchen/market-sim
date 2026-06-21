import {
  EquilibriumHistoryLineChart,
  SupplyDemandCurve,
  SurplusBarChart,
} from "./Charts";
import type { Consumer, Individual, Producer } from "./Individual";
import { Market, type TradeOutcome } from "./Market";
import { MathUtils } from "./MathUtils";
import { NodeInspector } from "./NodeInspector";
import { NODE_RADIUS, NODE_SIZE } from "./NodeSprites";
import { type AgentView, CanvasRenderer } from "./Renderer";
import { Walker } from "./Walker";

const AVERAGE_CONSUMER_VALUE = 100 * 1.1;
const AVERAGE_PRODUCER_COST = 100 / 1.1;
const MAX_FRAME_MS = 50;
const TRADE_FREEZE_MS = 600;
const BLACKLIST_TTL_MS = 4000;
const DEAL_COOLDOWN_MS = 4000;
const WINDOW_MS = 5000;
const CHART_REFRESH_MS = 200;
const ENCOUNTER_RADIUS = NODE_SIZE * 1.3;
const EQUILIBRIUM_HISTORY_MAX = 600;

type EquilibriumPoint = [seconds: number, price: number | null];

class TradeBlacklist {
  readonly #ttlMs: number;
  #entries = new Map<number, number>();

  public constructor(ttlMs: number) {
    this.#ttlMs = ttlMs;
  }

  public isBlocked(partnerId: number, now: number): boolean {
    const expiresAt = this.#entries.get(partnerId);
    if (expiresAt === undefined) return false;
    if (now >= expiresAt) {
      this.#entries.delete(partnerId);
      return false;
    }
    return true;
  }

  public add(partnerId: number, now: number): void {
    this.#pruneExpired(now);
    this.#entries.set(partnerId, now + this.#ttlMs);
  }

  #pruneExpired(now: number): void {
    for (const [partnerId, expiresAt] of this.#entries) {
      if (now >= expiresAt) this.#entries.delete(partnerId);
    }
  }
}

class Agent<T extends Individual> {
  public readonly individual: T;
  public readonly walker: Walker;
  readonly #blacklist = new TradeBlacklist(BLACKLIST_TTL_MS);
  #reactivateAt = 0;

  public constructor(individual: T, walker: Walker) {
    this.individual = individual;
    this.walker = walker;
  }

  public isAvailable(): boolean {
    return this.individual.active && !this.walker.frozen;
  }

  public isBlockedFrom(partnerId: number, now: number): boolean {
    return this.#blacklist.isBlocked(partnerId, now);
  }

  public freeze(): void {
    this.walker.frozen = true;
  }

  public unfreeze(): void {
    this.walker.frozen = false;
  }

  public block(partnerId: number, now: number): void {
    this.#blacklist.add(partnerId, now);
  }

  public leaveMarket(now: number): void {
    this.individual.leaveMarket();
    this.#reactivateAt = now + DEAL_COOLDOWN_MS;
  }

  public reactivateIfNeeded(now: number): boolean {
    if (this.#reactivateAt === 0 || now < this.#reactivateAt) return false;
    this.#reactivateAt = 0;
    return true;
  }
}

interface ActiveTrade {
  consumer: Agent<Consumer>;
  producer: Agent<Producer>;
  outcome: TradeOutcome;
  completeAt: number;
}

interface DealRecord {
  t: number;
  consumerSurplus: number;
  producerSurplus: number;
}

export class SimulationController {
  readonly #market: Market;
  readonly #renderer: CanvasRenderer;
  readonly #canvas: HTMLCanvasElement;
  readonly #equilibriumChart: EquilibriumHistoryLineChart;
  readonly #curveChart: SupplyDemandCurve;
  readonly #surplusChart: SurplusBarChart;

  readonly #consumers: Agent<Consumer>[] = [];
  readonly #producers: Agent<Producer>[] = [];
  readonly #trades: ActiveTrade[] = [];
  readonly #deals: DealRecord[] = [];
  readonly #equilibriumPricesChunks: number[] = [];
  readonly #equilibriumHistory: EquilibriumPoint[] = [];

  #timeScale = 1;
  #running = false;
  #rafId = 0;
  #now = 0;
  #lastFrameMs: number | null = null;
  #lastChartMs = 0;
  #nextEquilibriumBinAt = WINDOW_MS;

  public constructor(
    canvas: HTMLCanvasElement,
    equilibriumChart: HTMLElement,
    curveChart: HTMLElement,
    surplusChart: HTMLElement,
  ) {
    this.#market = new Market(AVERAGE_CONSUMER_VALUE, AVERAGE_PRODUCER_COST);
    this.#renderer = new CanvasRenderer(canvas);
    this.#canvas = canvas;
    this.#equilibriumChart = new EquilibriumHistoryLineChart(
      equilibriumChart,
      Market.theoreticalEquilibrium(AVERAGE_CONSUMER_VALUE, AVERAGE_PRODUCER_COST),
    );
    this.#curveChart = new SupplyDemandCurve(curveChart);
    this.#surplusChart = new SurplusBarChart(surplusChart);
    new NodeInspector(this.#canvas, this.#renderer, this.#market, () => this.#running);
  }

  public set speed(multiplier: number) {
    this.#timeScale = multiplier > 0 ? multiplier : 1;
  }

  public setPopulation(consumerCount: number, producerCount: number): void {
    const { consumers, producers } = this.#market.setPopulation(
      consumerCount,
      producerCount,
    );
    this.#pruneTrades(consumers, producers);
    this.#syncAgents(this.#consumers, consumers);
    this.#syncAgents(this.#producers, producers);
  }

  public start(): void {
    this.#renderer.resize();
    this.#scatterWalkers();
    this.#deals.length = 0;
    this.#equilibriumPricesChunks.length = 0;
    this.#trades.length = 0;
    this.#equilibriumHistory.length = 0;
    this.#now = 0;
    this.#lastChartMs = 0;
    this.#nextEquilibriumBinAt = WINDOW_MS;
    this.#lastFrameMs = null;
    this.#running = true;
    this.#rafId = requestAnimationFrame(this.#frame);
  }

  public pause(): void {
    this.#running = false;
    cancelAnimationFrame(this.#rafId);
  }

  public resume(): void {
    this.#running = true;
    this.#lastFrameMs = null;
    this.#rafId = requestAnimationFrame(this.#frame);
  }

  readonly #frame = (now: number): void => {
    if (!this.#running) return;
    if (this.#lastFrameMs === null) this.#lastFrameMs = now;
    const realTimeDelta = Math.min(MAX_FRAME_MS, now - this.#lastFrameMs);
    this.#lastFrameMs = now;
    const simulationTimeDelta = realTimeDelta * this.#timeScale;
    this.#now += simulationTimeDelta;

    this.#stepWalkers(simulationTimeDelta);
    this.#market.tick(this.#now, this.#calculateEquilibriumPrice());
    this.#reactivateAgents();
    this.#resolveTrades();
    this.#detectEncounters();
    this.#updateAnalytics();
    this.#renderer.draw(
      this.#toViews(this.#consumers),
      this.#toViews(this.#producers),
      now,
    );

    this.#rafId = requestAnimationFrame(this.#frame);
  };

  #stepWalkers(simulationTimeDelta: number): void {
    const width = this.#renderer.width;
    const height = this.#renderer.height;
    for (const agent of this.#consumers) {
      agent.walker.step(simulationTimeDelta, width, height);
    }
    for (const agent of this.#producers) {
      agent.walker.step(simulationTimeDelta, width, height);
    }
  }

  #reactivateAgents(): void {
    for (const agent of this.#consumers) {
      if (agent.reactivateIfNeeded(this.#now)) {
        this.#market.activateConsumer(agent.individual);
      }
    }
    for (const agent of this.#producers) {
      if (agent.reactivateIfNeeded(this.#now)) {
        this.#market.activateProducer(agent.individual);
      }
    }
  }

  #resolveTrades(): void {
    let kept = 0;
    for (const trade of this.#trades) {
      if (this.#now < trade.completeAt) {
        this.#trades[kept++] = trade;
        continue;
      }
      const { consumer, producer, outcome } = trade;
      consumer.unfreeze();
      producer.unfreeze();
      if (outcome.dealt) {
        consumer.leaveMarket(this.#now);
        producer.leaveMarket(this.#now);
        this.#deals.push({
          t: this.#now,
          consumerSurplus: outcome.consumerSurplus,
          producerSurplus: outcome.producerSurplus,
        });
        this.#equilibriumPricesChunks.push(outcome.price);
      } else {
        consumer.block(producer.individual.id, this.#now);
        producer.block(consumer.individual.id, this.#now);
      }
    }
    this.#trades.length = kept;
  }

  #detectEncounters(): void {
    const radiusSq = ENCOUNTER_RADIUS * ENCOUNTER_RADIUS;
    for (const consumer of this.#consumers) {
      if (!consumer.isAvailable()) continue;
      const cx = consumer.walker.x;
      const cy = consumer.walker.y;
      for (const producer of this.#producers) {
        if (!producer.isAvailable()) continue;
        if (
          consumer.isBlockedFrom(producer.individual.id, this.#now) ||
          producer.isBlockedFrom(consumer.individual.id, this.#now)
        ) {
          continue;
        }
        const dx = cx - producer.walker.x;
        const dy = cy - producer.walker.y;
        if (dx * dx + dy * dy > radiusSq) continue;
        consumer.freeze();
        producer.freeze();
        this.#trades.push({
          consumer,
          producer,
          outcome: this.#market.trade(consumer.individual, producer.individual),
          completeAt: this.#now + TRADE_FREEZE_MS,
        });
        break;
      }
    }
  }

  #updateAnalytics(): void {
    const cutoff = this.#now - WINDOW_MS;
    let kept = 0;
    for (const deal of this.#deals) {
      if (deal.t >= cutoff) this.#deals[kept++] = deal;
    }
    this.#deals.length = kept;

    if (this.#now - this.#lastChartMs >= CHART_REFRESH_MS) {
      this.#lastChartMs = this.#now;
      let consumerSurplus = 0;
      let producerSurplus = 0;
      for (const deal of this.#deals) {
        consumerSurplus += deal.consumerSurplus;
        producerSurplus += deal.producerSurplus;
      }
      this.#surplusChart.render(consumerSurplus, producerSurplus);
      this.#curveChart.render(this.#market.curveData());
    }

    let equilibriumChanged = false;
    while (this.#now >= this.#nextEquilibriumBinAt) {
      const price = this.#calculateEquilibriumPrice();
      this.#equilibriumHistory.push([
        Math.round(this.#nextEquilibriumBinAt / 100) / 10,
        price,
      ]);
      if (this.#equilibriumHistory.length > EQUILIBRIUM_HISTORY_MAX) {
        this.#equilibriumHistory.shift();
      }
      this.#equilibriumPricesChunks.length = 0;
      this.#nextEquilibriumBinAt += WINDOW_MS;
      equilibriumChanged = true;
    }
    if (equilibriumChanged) this.#equilibriumChart.render(this.#equilibriumHistory);
  }

  #calculateEquilibriumPrice(): number | null {
    return this.#equilibriumPricesChunks.length > 0
      ? MathUtils.median(this.#equilibriumPricesChunks)
      : null;
  }

  #toViews(agents: readonly Agent<Individual>[]): AgentView[] {
    return agents.map((agent) => ({
      x: agent.walker.x,
      y: agent.walker.y,
      active: agent.individual.active,
      frozen: agent.walker.frozen,
    }));
  }

  #scatterWalkers(): void {
    for (const agent of this.#consumers) this.#placeWalker(agent);
    for (const agent of this.#producers) this.#placeWalker(agent);
  }

  #placeWalker(agent: Agent<Individual>): void {
    const { x, y } = this.#spawnPosition();
    agent.walker.x = x;
    agent.walker.y = y;
  }

  #syncAgents<T extends Individual>(
    agents: Agent<T>[],
    individuals: readonly T[],
  ): void {
    while (agents.length < individuals.length) {
      const { x, y } = this.#spawnPosition();
      agents.push(new Agent(individuals[agents.length], new Walker(x, y)));
    }
    if (agents.length > individuals.length) agents.length = individuals.length;
  }

  #pruneTrades(consumers: readonly Consumer[], producers: readonly Producer[]): void {
    const consumerSurvivors = new Set<Consumer>(consumers);
    const producerSurvivors = new Set<Producer>(producers);
    let kept = 0;
    for (const trade of this.#trades) {
      const consumerStays = consumerSurvivors.has(trade.consumer.individual);
      const producerStays = producerSurvivors.has(trade.producer.individual);
      if (consumerStays && producerStays) {
        this.#trades[kept++] = trade;
        continue;
      }
      if (consumerStays) trade.consumer.unfreeze();
      if (producerStays) trade.producer.unfreeze();
    }
    this.#trades.length = kept;
  }

  #spawnPosition(): { x: number; y: number } {
    const width = Math.max(NODE_SIZE, this.#renderer.width);
    const height = Math.max(NODE_SIZE, this.#renderer.height);
    return {
      x: NODE_RADIUS + Math.random() * (width - NODE_SIZE),
      y: NODE_RADIUS + Math.random() * (height - NODE_SIZE),
    };
  }
}
