import {
  EquilibriumHistoryLineChart,
  SupplyDemandCurve,
  SurplusBarChart,
} from "./Charts";
import type { Consumer, Individual, Producer } from "./Individual";
import { Market } from "./Market";
import { MathUtils } from "./MathUtils";
import { NodeInspector } from "./NodeInspector";
import { NODE_RADIUS, NODE_SIZE } from "./NodeSprites";
import { type AgentView, CanvasRenderer } from "./Renderer";
import { Walker } from "./Walker";

const AVERAGE_PRODUCER_COST = 100;
const MAX_FRAME_MS = 50;
const TRADE_PAUSE_MS = 600;
const ENCOUNTER_LOCK_MS = 900;
const COOLDOWN_MS = 4000;
const WINDOW_MS = 5000;
const CHART_REFRESH_MS = 200;
const ENCOUNTER_RADIUS = NODE_SIZE * 1.3;
const EQUILIBRIUM_HISTORY_MAX = 600;

type EquilibriumPoint = [seconds: number, price: number | null];

class AgentRuntime<T extends Individual> {
  public readonly individual: T;
  public readonly walker: Walker;
  #trading = false;
  #lockUntil = 0;
  #reactivateAt = 0;

  public constructor(individual: T, walker: Walker) {
    this.individual = individual;
    this.walker = walker;
  }

  public get trading(): boolean {
    return this.#trading;
  }

  public isAvailable(now: number): boolean {
    return !this.#trading && now >= this.#lockUntil;
  }

  public freeze(): void {
    this.#trading = true;
    this.walker.frozen = true;
  }

  public release(now: number): void {
    this.#trading = false;
    this.walker.frozen = false;
    this.#lockUntil = now + ENCOUNTER_LOCK_MS;
  }

  public scheduleReactivation(now: number): void {
    this.#reactivateAt = now + COOLDOWN_MS;
  }

  public consumeDueReactivation(now: number): boolean {
    if (this.#reactivateAt === 0 || now < this.#reactivateAt) return false;
    this.#reactivateAt = 0;
    return true;
  }

  public endTrade(): void {
    this.#trading = false;
    this.walker.frozen = false;
  }

  public reset(): void {
    this.#trading = false;
    this.#lockUntil = 0;
    this.#reactivateAt = 0;
    this.walker.frozen = false;
  }
}

interface ActiveTrade {
  consumer: AgentRuntime<Consumer>;
  producer: AgentRuntime<Producer>;
  resolveAt: number;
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

  readonly #consumers: AgentRuntime<Consumer>[] = [];
  readonly #producers: AgentRuntime<Producer>[] = [];
  readonly #trades: ActiveTrade[] = [];
  readonly #deals: DealRecord[] = [];
  readonly #binPrices: number[] = [];
  readonly #equilibriumHistory: EquilibriumPoint[] = [];

  #timeScale = 1;
  #running = false;
  #rafId = 0;
  #simNow = 0;
  #lastFrameMs: number | null = null;
  #lastChartMs = 0;
  #nextEquilibriumBinAt = WINDOW_MS;

  public constructor(
    canvas: HTMLCanvasElement,
    equilibriumChart: HTMLElement,
    curveChart: HTMLElement,
    surplusChart: HTMLElement,
  ) {
    this.#market = new Market(AVERAGE_PRODUCER_COST);
    this.#renderer = new CanvasRenderer(canvas);
    this.#canvas = canvas;
    this.#equilibriumChart = new EquilibriumHistoryLineChart(
      equilibriumChart,
      AVERAGE_PRODUCER_COST,
    );
    this.#curveChart = new SupplyDemandCurve(curveChart);
    this.#surplusChart = new SurplusBarChart(surplusChart);
    new NodeInspector(this.#canvas, this.#renderer, this.#market, () => this.#running);
  }

  public setPopulation(consumerCount: number, producerCount: number): void {
    const { consumers, producers } = this.#market.setPopulation(
      consumerCount,
      producerCount,
    );
    this.#pruneTrades(consumers, producers);
    this.#syncRuntime(this.#consumers, consumers);
    this.#syncRuntime(this.#producers, producers);
  }

  public set speed(multiplier: number) {
    this.#timeScale = multiplier > 0 ? multiplier : 1;
  }

  public start(): void {
    this.#renderer.resize();
    this.#scatterWalkers();
    this.#deals.length = 0;
    this.#binPrices.length = 0;
    this.#trades.length = 0;
    this.#equilibriumHistory.length = 0;
    this.#simNow = 0;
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
    const realDt = Math.min(MAX_FRAME_MS, now - this.#lastFrameMs);
    this.#lastFrameMs = now;
    const simDt = realDt * this.#timeScale;
    this.#simNow += simDt;

    this.#stepWalkers(simDt);
    this.#market.tick(this.#simNow, this.#calculateEquilibriumPrice());
    this.#processReactivations();
    this.#resolveTrades();
    this.#detectEncounters();
    this.#updateAnalytics();
    this.#render(now);

    this.#rafId = requestAnimationFrame(this.#frame);
  };

  #stepWalkers(simDt: number): void {
    const width = this.#renderer.width;
    const height = this.#renderer.height;
    for (const runtime of this.#consumers) runtime.walker.step(simDt, width, height);
    for (const runtime of this.#producers) runtime.walker.step(simDt, width, height);
  }

  #processReactivations(): void {
    for (const runtime of this.#consumers) {
      if (runtime.consumeDueReactivation(this.#simNow)) {
        this.#market.activateConsumer(runtime.individual);
      }
    }
    for (const runtime of this.#producers) {
      if (runtime.consumeDueReactivation(this.#simNow)) {
        this.#market.activateProducer(runtime.individual);
      }
    }
  }

  #resolveTrades(): void {
    let kept = 0;
    for (const trade of this.#trades) {
      if (this.#simNow < trade.resolveAt) {
        this.#trades[kept++] = trade;
        continue;
      }
      const { consumer, producer } = trade;
      const outcome = this.#market.attemptTrade(
        consumer.individual,
        producer.individual,
      );
      consumer.release(this.#simNow);
      producer.release(this.#simNow);
      if (outcome.dealt) {
        consumer.scheduleReactivation(this.#simNow);
        producer.scheduleReactivation(this.#simNow);
        this.#deals.push({
          t: this.#simNow,
          consumerSurplus: outcome.consumerSurplus,
          producerSurplus: outcome.producerSurplus,
        });
        this.#binPrices.push(outcome.price);
      }
    }
    this.#trades.length = kept;
  }

  #detectEncounters(): void {
    const radiusSq = ENCOUNTER_RADIUS * ENCOUNTER_RADIUS;
    for (const consumer of this.#consumers) {
      if (!consumer.isAvailable(this.#simNow) || !consumer.individual.active) {
        continue;
      }
      const cx = consumer.walker.x;
      const cy = consumer.walker.y;
      for (const producer of this.#producers) {
        if (!producer.isAvailable(this.#simNow) || !producer.individual.active) {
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
          resolveAt: this.#simNow + TRADE_PAUSE_MS,
        });
        break;
      }
    }
  }

  #updateAnalytics(): void {
    const cutoff = this.#simNow - WINDOW_MS;
    let kept = 0;
    for (const deal of this.#deals) {
      if (deal.t >= cutoff) this.#deals[kept++] = deal;
    }
    this.#deals.length = kept;

    if (this.#simNow - this.#lastChartMs >= CHART_REFRESH_MS) {
      this.#lastChartMs = this.#simNow;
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
    while (this.#simNow >= this.#nextEquilibriumBinAt) {
      const price = this.#calculateEquilibriumPrice();
      this.#equilibriumHistory.push([
        Math.round(this.#nextEquilibriumBinAt / 100) / 10,
        price,
      ]);
      if (this.#equilibriumHistory.length > EQUILIBRIUM_HISTORY_MAX) {
        this.#equilibriumHistory.shift();
      }
      this.#binPrices.length = 0;
      this.#nextEquilibriumBinAt += WINDOW_MS;
      equilibriumChanged = true;
    }
    if (equilibriumChanged) this.#equilibriumChart.render(this.#equilibriumHistory);
  }

  #calculateEquilibriumPrice(): number | null {
    return this.#binPrices.length > 0 ? MathUtils.median(this.#binPrices) : null;
  }

  #render(now: number): void {
    this.#renderer.draw(
      this.#toViews(this.#consumers),
      this.#toViews(this.#producers),
      now,
    );
  }

  #toViews(runtimes: readonly AgentRuntime<Individual>[]): AgentView[] {
    return runtimes.map((runtime) => ({
      x: runtime.walker.x,
      y: runtime.walker.y,
      active: runtime.individual.active,
      trading: runtime.trading,
    }));
  }

  #scatterWalkers(): void {
    for (const runtime of this.#consumers) this.#placeWalker(runtime);
    for (const runtime of this.#producers) this.#placeWalker(runtime);
  }

  #placeWalker(runtime: AgentRuntime<Individual>): void {
    const pos = this.#spawnPosition();
    runtime.walker.x = pos.x;
    runtime.walker.y = pos.y;
    runtime.reset();
  }

  #syncRuntime<T extends Individual>(
    runtimes: AgentRuntime<T>[],
    individuals: readonly T[],
  ): void {
    while (runtimes.length < individuals.length) {
      const pos = this.#spawnPosition();
      runtimes.push(
        new AgentRuntime(individuals[runtimes.length], new Walker(pos.x, pos.y)),
      );
    }
    if (runtimes.length > individuals.length) {
      runtimes.length = individuals.length;
    }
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
      if (consumerStays) trade.consumer.endTrade();
      if (producerStays) trade.producer.endTrade();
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
