import { BallTooltip, formatNodeTooltip } from "./BallTooltip";
import {
  EquilibriumHistoryLineChart,
  SupplyDemandCurve,
  SurplusBarChart,
} from "./Charts";
import { Market } from "./Market";
import { MathUtils } from "./MathUtils";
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

interface AgentRuntime {
  walker: Walker;
  trading: boolean;
  reactivateAt: number;
  lockUntil: number;
}

interface ActiveTrade {
  consumerId: number;
  producerId: number;
  resolveAt: number;
}

interface DealRecord {
  t: number;
  consumerSurplus: number;
  producerSurplus: number;
}

export interface SimulationElements {
  canvas: HTMLCanvasElement;
  equilibriumChart: HTMLElement;
  curveChart: HTMLElement;
  surplusChart: HTMLElement;
}

export class SimulationController {
  readonly #market: Market;
  readonly #renderer: CanvasRenderer;
  readonly #canvas: HTMLCanvasElement;
  readonly #tooltip: BallTooltip;
  readonly #equilibriumChart: EquilibriumHistoryLineChart;
  readonly #curveChart: SupplyDemandCurve;
  readonly #surplusChart: SurplusBarChart;

  readonly #consumers: AgentRuntime[] = [];
  readonly #producers: AgentRuntime[] = [];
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
  #hoverRaf = 0;

  public constructor(elements: SimulationElements) {
    this.#market = new Market(AVERAGE_PRODUCER_COST);
    this.#renderer = new CanvasRenderer(elements.canvas);
    this.#canvas = elements.canvas;
    this.#tooltip = new BallTooltip();
    this.#equilibriumChart = new EquilibriumHistoryLineChart(
      elements.equilibriumChart,
      AVERAGE_PRODUCER_COST,
    );
    this.#curveChart = new SupplyDemandCurve(elements.curveChart);
    this.#surplusChart = new SurplusBarChart(elements.surplusChart);
    this.#canvas.addEventListener("pointermove", this.#onPointerMove);
    this.#canvas.addEventListener("pointerleave", this.#onPointerLeave);
  }

  public setPopulation(consumerCount: number, producerCount: number): void {
    this.#market.setPopulation(consumerCount, producerCount);
    this.#trades.length = 0;
    this.#resizeRuntime(this.#consumers, consumerCount);
    this.#resizeRuntime(this.#producers, producerCount);
  }

  public setSpeed(multiplier: number): void {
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
    this.#market.tick(this.#simNow, this.#referencePrice());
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
    for (let id = 0; id < this.#consumers.length; id++) {
      const runtime = this.#consumers[id];
      if (runtime.reactivateAt !== 0 && this.#simNow >= runtime.reactivateAt) {
        this.#market.replenishConsumer(id);
        runtime.reactivateAt = 0;
      }
    }
    for (let id = 0; id < this.#producers.length; id++) {
      const runtime = this.#producers[id];
      if (runtime.reactivateAt !== 0 && this.#simNow >= runtime.reactivateAt) {
        this.#market.replenishProducer(id);
        runtime.reactivateAt = 0;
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
      const consumer = this.#consumers[trade.consumerId];
      const producer = this.#producers[trade.producerId];
      if (consumer === undefined || producer === undefined) continue;

      const outcome = this.#market.attemptTrade(trade.consumerId, trade.producerId);
      this.#release(consumer);
      this.#release(producer);
      if (outcome.dealt) {
        consumer.reactivateAt = this.#simNow + COOLDOWN_MS;
        producer.reactivateAt = this.#simNow + COOLDOWN_MS;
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

  #release(runtime: AgentRuntime): void {
    runtime.trading = false;
    runtime.walker.frozen = false;
    runtime.lockUntil = this.#simNow + ENCOUNTER_LOCK_MS;
  }

  #detectEncounters(): void {
    const radiusSq = ENCOUNTER_RADIUS * ENCOUNTER_RADIUS;
    for (let cid = 0; cid < this.#consumers.length; cid++) {
      const consumer = this.#consumers[cid];
      if (!this.#available(consumer) || !this.#market.isConsumerActive(cid)) continue;
      const cx = consumer.walker.x;
      const cy = consumer.walker.y;
      for (let sid = 0; sid < this.#producers.length; sid++) {
        const producer = this.#producers[sid];
        if (!this.#available(producer) || !this.#market.isProducerActive(sid)) continue;
        const dx = cx - producer.walker.x;
        const dy = cy - producer.walker.y;
        if (dx * dx + dy * dy > radiusSq) continue;
        this.#freeze(consumer);
        this.#freeze(producer);
        this.#trades.push({
          consumerId: cid,
          producerId: sid,
          resolveAt: this.#simNow + TRADE_PAUSE_MS,
        });
        break;
      }
    }
  }

  #available(runtime: AgentRuntime): boolean {
    return !runtime.trading && this.#simNow >= runtime.lockUntil;
  }

  #freeze(runtime: AgentRuntime): void {
    runtime.trading = true;
    runtime.walker.frozen = true;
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
      const price =
        this.#binPrices.length > 0 ? MathUtils.median(this.#binPrices) : null;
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

  #referencePrice(): number {
    if (this.#binPrices.length > 0) return MathUtils.median(this.#binPrices);
    for (let i = this.#equilibriumHistory.length - 1; i >= 0; i--) {
      const price = this.#equilibriumHistory[i][1];
      if (price !== null) return price;
    }
    return AVERAGE_PRODUCER_COST;
  }

  #render(now: number): void {
    this.#renderer.draw(
      this.#toViews(this.#consumers, (id) => this.#market.isConsumerActive(id)),
      this.#toViews(this.#producers, (id) => this.#market.isProducerActive(id)),
      now,
    );
  }

  #toViews(runtimes: AgentRuntime[], isActive: (id: number) => boolean): AgentView[] {
    return runtimes.map((runtime, id) => ({
      x: runtime.walker.x,
      y: runtime.walker.y,
      active: isActive(id),
      trading: runtime.trading,
    }));
  }

  #scatterWalkers(): void {
    for (const runtime of this.#consumers) this.#placeWalker(runtime);
    for (const runtime of this.#producers) this.#placeWalker(runtime);
  }

  #placeWalker(runtime: AgentRuntime): void {
    const pos = this.#spawnPosition();
    runtime.walker.x = pos.x;
    runtime.walker.y = pos.y;
    runtime.walker.frozen = false;
    runtime.trading = false;
    runtime.lockUntil = 0;
    runtime.reactivateAt = 0;
  }

  #resizeRuntime(runtimes: AgentRuntime[], count: number): void {
    while (runtimes.length < count) {
      const pos = this.#spawnPosition();
      runtimes.push({
        walker: new Walker(pos.x, pos.y),
        trading: false,
        reactivateAt: 0,
        lockUntil: 0,
      });
    }
    if (runtimes.length > count) runtimes.length = count;
    for (const runtime of runtimes) {
      runtime.trading = false;
      runtime.walker.frozen = false;
    }
  }

  #spawnPosition(): { x: number; y: number } {
    const width = Math.max(NODE_SIZE, this.#renderer.width);
    const height = Math.max(NODE_SIZE, this.#renderer.height);
    return {
      x: NODE_RADIUS + Math.random() * (width - NODE_SIZE),
      y: NODE_RADIUS + Math.random() * (height - NODE_SIZE),
    };
  }

  readonly #onPointerMove = (event: PointerEvent): void => {
    const rect = this.#canvas.getBoundingClientRect();
    const target = this.#renderer.hitTest(
      event.clientX - rect.left,
      event.clientY - rect.top,
    );
    this.#renderer.setHovered(target);

    const info = target === null ? null : this.#market.describe(target.role, target.id);
    if (info === null) {
      this.#tooltip.hide();
      if (!this.#running) this.#renderer.repaint(performance.now());
      return;
    }
    this.#tooltip.show(event.clientX, event.clientY, formatNodeTooltip(info));
    if (!this.#running) {
      this.#renderer.repaint(performance.now());
      if (this.#hoverRaf === 0)
        this.#hoverRaf = requestAnimationFrame(this.#hoverFrame);
    }
  };

  readonly #onPointerLeave = (): void => {
    this.#renderer.setHovered(null);
    this.#tooltip.hide();
    if (!this.#running) this.#renderer.repaint(performance.now());
  };

  readonly #hoverFrame = (now: number): void => {
    if (this.#running || this.#renderer.hovered === null) {
      this.#hoverRaf = 0;
      return;
    }
    this.#renderer.repaint(now);
    this.#hoverRaf = requestAnimationFrame(this.#hoverFrame);
  };
}
