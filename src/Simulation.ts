import { BallTooltip, formatNodeTooltip } from "./BallTooltip";
import {
  EquilibriumHistoryLineChart,
  SupplyDemandCurve,
  SurplusBarChart,
} from "./Charts";
import { type DayResult, Market } from "./Market";
import { MathUtils } from "./MathUtils";
import { CanvasRenderer } from "./Renderer";

const INITIAL_EQUILIBRIUM = 100;

const DayStage = {
  Scatter: 0,
  GatherFirstWave: 1,
  GatherSecondWave: 2,
  SendHome: 3,
} as const;
const DAY_STAGE_COUNT = 4;

type EquilibriumPoint = [day: number, price: number];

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
  #pauseTime: number;

  readonly #equilibriumHistory: EquilibriumPoint[] = [];
  #consumerCount = 0;
  #supplierCount = 0;
  #running = false;
  #rafId = 0;
  #dayStartMs: number | null = null;
  #currentStage = -1;
  #dayResult: DayResult | null = null;
  #hoverActive = false;
  #hoverRaf = 0;

  public constructor(elements: SimulationElements, pauseTime: number) {
    this.#market = new Market(INITIAL_EQUILIBRIUM);
    this.#renderer = new CanvasRenderer(elements.canvas);
    this.#canvas = elements.canvas;
    this.#tooltip = new BallTooltip();
    this.#equilibriumChart = new EquilibriumHistoryLineChart(
      elements.equilibriumChart,
      INITIAL_EQUILIBRIUM,
    );
    this.#curveChart = new SupplyDemandCurve(elements.curveChart, INITIAL_EQUILIBRIUM);
    this.#surplusChart = new SurplusBarChart(elements.surplusChart);
    this.#pauseTime = pauseTime;
  }

  public setPopulation(consumerCount: number, supplierCount: number): void {
    this.#consumerCount = consumerCount;
    this.#supplierCount = supplierCount;
  }

  public setPauseTime(pauseTime: number): void {
    this.#pauseTime = pauseTime;
  }

  public start(): void {
    this.#running = true;
    this.#dayStartMs = null;
    this.#currentStage = -1;
    this.#dayResult = null;
    this.#rafId = requestAnimationFrame(this.#frame);
  }

  public pause(): void {
    this.#running = false;
    cancelAnimationFrame(this.#rafId);
    this.#enableHover();
  }

  public resume(): void {
    this.#disableHover();
    this.#running = true;
    this.#dayStartMs = null;
    this.#rafId = requestAnimationFrame(this.#frame);
  }

  #enableHover(): void {
    if (this.#hoverActive) return;
    this.#hoverActive = true;
    this.#canvas.addEventListener("pointermove", this.#onPointerMove);
    this.#canvas.addEventListener("pointerleave", this.#onPointerLeave);
  }

  #disableHover(): void {
    if (!this.#hoverActive) return;
    this.#hoverActive = false;
    this.#canvas.removeEventListener("pointermove", this.#onPointerMove);
    this.#canvas.removeEventListener("pointerleave", this.#onPointerLeave);
    cancelAnimationFrame(this.#hoverRaf);
    this.#hoverRaf = 0;
    this.#renderer.setHovered(null);
    this.#tooltip.hide();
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
      this.#renderer.repaint(performance.now());
      return;
    }
    this.#tooltip.show(event.clientX, event.clientY, formatNodeTooltip(info));
    if (this.#hoverRaf === 0) this.#hoverRaf = requestAnimationFrame(this.#hoverFrame);
  };

  readonly #onPointerLeave = (): void => {
    this.#renderer.setHovered(null);
    this.#tooltip.hide();
    this.#renderer.repaint(performance.now());
  };

  readonly #hoverFrame = (now: number): void => {
    if (!this.#hoverActive || this.#renderer.hovered === null) {
      this.#hoverRaf = 0;
      return;
    }
    this.#renderer.repaint(now);
    this.#hoverRaf = requestAnimationFrame(this.#hoverFrame);
  };

  readonly #frame = (now: number): void => {
    if (!this.#running) return;
    if (this.#dayStartMs === null) this.#beginDay(now);

    let elapsed = now - this.#dayStartMs!;
    if (elapsed >= this.#pauseTime) {
      this.#beginDay(now);
      elapsed = 0;
    }
    const stageDuration = this.#pauseTime / DAY_STAGE_COUNT;
    const stage = Math.min(DAY_STAGE_COUNT - 1, Math.floor(elapsed / stageDuration));
    if (stage !== this.#currentStage) {
      this.#currentStage = stage;
      this.#applyStage(stage, now, stageDuration);
    }
    this.#renderer.tick(now);
    this.#rafId = requestAnimationFrame(this.#frame);
  };

  #beginDay(now: number): void {
    this.#market.setPopulation(this.#consumerCount, this.#supplierCount);
    this.#renderer.setPopulation(this.#consumerCount, this.#supplierCount);
    this.#dayResult = this.#market.step();
    this.#updateCharts(this.#dayResult);
    this.#dayStartMs = now;
    this.#currentStage = -1;
  }

  #applyStage(stage: number, now: number, stageDuration: number): void {
    if (this.#dayResult === null) return;
    switch (stage) {
      case DayStage.Scatter:
        this.#renderer.scatterAll(now, stageDuration);
        break;
      case DayStage.GatherFirstWave:
        this.#renderer.gatherToSuppliers(this.#dayResult.deals, 1, now, stageDuration);
        break;
      case DayStage.GatherSecondWave:
        this.#renderer.gatherToSuppliers(this.#dayResult.deals, 2, now, stageDuration);
        break;
      case DayStage.SendHome:
        this.#renderer.sendHome(now, stageDuration);
        break;
    }
  }

  #updateCharts(result: DayResult): void {
    this.#curveChart.render(result.curveData);
    this.#pushEquilibrium(result.deals.map((deal) => deal.price));
    this.#equilibriumChart.render(this.#equilibriumHistory);
    this.#surplusChart.render(result.consumerSurplus, result.producerSurplus);
  }

  #pushEquilibrium(dealPrices: number[]): void {
    const day = this.#equilibriumHistory.length + 1;
    let price: number;
    if (dealPrices.length > 0) {
      price = MathUtils.median(dealPrices);
    } else if (this.#equilibriumHistory.length === 0) {
      price = INITIAL_EQUILIBRIUM;
    } else {
      price = this.#equilibriumHistory[this.#equilibriumHistory.length - 1][1];
    }
    this.#equilibriumHistory.push([day, price]);
  }
}
