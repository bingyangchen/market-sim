import {
  BarChart,
  type BarSeriesOption,
  LineChart,
  type LineSeriesOption,
} from "echarts/charts";
import {
  GridComponent,
  type GridComponentOption,
  LegendComponent,
  type LegendComponentOption,
  MarkLineComponent,
  TitleComponent,
  type TitleComponentOption,
  TooltipComponent,
  type TooltipComponentOption,
} from "echarts/components";
import type { ComposeOption, EChartsType } from "echarts/core";
import * as echarts from "echarts/core";
import { CanvasRenderer } from "echarts/renderers";

echarts.use([
  LineChart,
  BarChart,
  GridComponent,
  TitleComponent,
  TooltipComponent,
  LegendComponent,
  MarkLineComponent,
  CanvasRenderer,
]);

type Option = ComposeOption<
  | LineSeriesOption
  | BarSeriesOption
  | TitleComponentOption
  | TooltipComponentOption
  | GridComponentOption
  | LegendComponentOption
>;

// Design tokens. The two market roles reuse the exact hues of the canvas dots
// so the animation and the charts read as one visual system.
const FONT =
  'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const INK = "#2b333b"; // primary text
const INK_SOFT = "#9aa6b2"; // axis labels, secondary text
const HAIRLINE = "#edf0f4"; // split lines
const AXIS_LINE = "#cbd3dc"; // axis pointers, reference line
const CONSUMER = "#4c8bf5"; // demand side (matches canvas consumer dots)
const SUPPLIER = "#de5246"; // supply side (matches canvas supplier dots)
const PRICE = "#7b68ee"; // cleared price = a blend of buyer blue and seller red

echarts.registerTheme("marketsim", {
  color: [CONSUMER, SUPPLIER, PRICE],
  backgroundColor: "transparent",
  textStyle: { fontFamily: FONT },
  title: { textStyle: { color: INK, fontSize: 13, fontWeight: 600 } },
  line: { symbol: "none", smooth: false, lineStyle: { width: 2.4 } },
  categoryAxis: {
    axisLine: { show: false },
    axisTick: { show: false },
    splitLine: { show: false },
    axisLabel: { color: INK_SOFT },
  },
  valueAxis: {
    axisLine: { show: false },
    axisTick: { show: false },
    splitLine: { show: true, lineStyle: { color: HAIRLINE } },
    axisLabel: { color: INK_SOFT },
    splitNumber: 4,
  },
  legend: {
    textStyle: { color: INK_SOFT, fontSize: 11 },
    icon: "roundRect",
    itemWidth: 12,
    itemHeight: 4,
    itemGap: 14,
  },
  tooltip: {
    backgroundColor: "rgba(255,255,255,0.97)",
    borderColor: "#e3e8ee",
    borderWidth: 1,
    padding: [8, 12],
    textStyle: { color: INK, fontSize: 12 },
    extraCssText: "border-radius:10px;box-shadow:0 8px 28px rgba(31,45,61,0.12);",
  },
});

function fmt1(value: unknown): string {
  return typeof value === "number" ? value.toFixed(1) : String(value);
}

function vGradient(top: string, bottom: string) {
  return new echarts.graphic.LinearGradient(0, 0, 0, 1, [
    { offset: 0, color: top },
    { offset: 1, color: bottom },
  ]);
}

function curveLine(
  name: string,
  data: number[][],
  color: string,
  latent: boolean,
): LineSeriesOption {
  return {
    type: "line",
    name,
    data,
    showSymbol: false,
    smooth: false,
    z: latent ? 1 : 3,
    // itemStyle drives the legend swatch; keep it in sync with the line color so
    // the legend doesn't fall back to the default palette.
    itemStyle: { color },
    lineStyle: latent
      ? { width: 1.4, color, type: "dashed", opacity: 0.5 }
      : { width: 2.6, color },
    emphasis: { disabled: true },
  };
}

// Shared lifecycle for every chart: lazy init (a tab can start hidden at 0x0),
// resize via ResizeObserver, and a "draw only when visible" guard so the hidden
// tab does zero rendering work while the simulation streams a frame every ~40ms.
abstract class EChart {
  protected readonly _el: HTMLElement;
  private _chart: EChartsType | null = null;
  private _pending: Option | null = null;
  private _resizeRaf = 0;

  public constructor(el: HTMLElement) {
    this._el = el;
    new ResizeObserver(() => this.scheduleResize()).observe(el);
  }

  protected render(option: Option): void {
    const chart = this.ensureChart();
    if (chart !== null && this.isVisible()) {
      chart.setOption(option);
      this._pending = null;
    } else {
      this._pending = option;
    }
  }

  private ensureChart(): EChartsType | null {
    if (this._chart === null && this.isVisible()) {
      this._chart = echarts.init(this._el, "marketsim", { renderer: "canvas" });
    }
    return this._chart;
  }

  private isVisible(): boolean {
    return this._el.offsetWidth > 0 && this._el.offsetHeight > 0;
  }

  private scheduleResize(): void {
    if (this._resizeRaf !== 0) return;
    this._resizeRaf = requestAnimationFrame(() => {
      this._resizeRaf = 0;
      if (!this.isVisible()) return;
      const chart = this.ensureChart();
      if (chart === null) return;
      chart.resize();
      if (this._pending !== null) {
        chart.setOption(this._pending);
        this._pending = null;
      }
    });
  }
}

export class MarketEqChart extends EChart {
  private readonly _eq: number;

  public constructor(el: HTMLElement, equilibrium: number) {
    super(el);
    this._eq = equilibrium;
  }

  public drawChart(dataIn: (number | string)[][]): void {
    const points: number[][] = [];
    for (let i = 1; i < dataIn.length; i++) {
      points.push([Number(dataIn[i][0]), Number(dataIn[i][1])]);
    }
    this.render(this.buildOption(points));
  }

  private buildOption(points: number[][]): Option {
    return {
      animation: false,
      title: { text: "Market Equilibrium", left: 18, top: 14 },
      grid: { left: 12, right: 24, top: 52, bottom: 16, containLabel: true },
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "line", lineStyle: { color: AXIS_LINE, width: 1 } },
        valueFormatter: fmt1,
      },
      xAxis: {
        type: "value",
        name: "Day",
        nameLocation: "end",
        nameGap: 8,
        nameTextStyle: { color: INK_SOFT, fontSize: 11 },
        minInterval: 1,
        splitLine: { show: false },
      },
      yAxis: { type: "value", scale: true },
      series: [
        {
          type: "line",
          name: "Mkt. Eq.",
          data: points,
          showSymbol: false,
          sampling: "lttb",
          lineStyle: { width: 2.4, color: PRICE },
          itemStyle: { color: PRICE },
          areaStyle: {
            color: vGradient("rgba(123,104,238,0.20)", "rgba(123,104,238,0.01)"),
          },
          emphasis: { disabled: true },
          markLine: {
            silent: true,
            symbol: "none",
            data: [{ yAxis: this._eq }],
            lineStyle: { color: AXIS_LINE, width: 1.2, type: "dashed" },
            label: {
              formatter: `Eq ${this._eq}`,
              position: "insideEndTop",
              color: INK_SOFT,
              fontSize: 10,
            },
          },
        },
      ],
    };
  }
}

export class DSCurveChart extends EChart {
  public drawChart(dataIn: (number[] | string[])[], initialEq: number): void {
    const bid: number[][] = [];
    const ask: number[][] = [];
    const payable: number[][] = [];
    const sellable: number[][] = [];
    for (let i = 1; i < dataIn.length; i++) {
      const row = dataIn[i] as number[];
      bid.push([row[0], row[1]]);
      ask.push([row[0], row[2]]);
      payable.push([row[0], row[3]]);
      sellable.push([row[0], row[4]]);
    }
    const maxQ = Math.max(1, dataIn.length - 2);
    this.render(this.buildOption(bid, ask, payable, sellable, initialEq, maxQ));
  }

  private buildOption(
    bid: number[][],
    ask: number[][],
    payable: number[][],
    sellable: number[][],
    eq: number,
    maxQ: number,
  ): Option {
    return {
      animation: false,
      legend: { top: 10, right: 14 },
      grid: { left: 10, right: 18, top: 44, bottom: 30, containLabel: true },
      tooltip: {
        trigger: "axis",
        axisPointer: {
          type: "cross",
          lineStyle: { color: AXIS_LINE },
          crossStyle: { color: AXIS_LINE },
        },
        valueFormatter: fmt1,
      },
      xAxis: {
        type: "value",
        name: "Q",
        nameLocation: "end",
        nameGap: 6,
        nameTextStyle: { color: INK_SOFT, fontSize: 11 },
        min: 0,
        max: maxQ,
        splitLine: { show: false },
      },
      yAxis: {
        type: "value",
        name: "P",
        nameLocation: "end",
        nameGap: 6,
        nameTextStyle: { color: INK_SOFT, fontSize: 11 },
        min: 0,
        max: eq * 2,
      },
      series: [
        curveLine("Bid", bid, CONSUMER, false),
        curveLine("Ask", ask, SUPPLIER, false),
        curveLine("Max payable", payable, CONSUMER, true),
        curveLine("Min sellable", sellable, SUPPLIER, true),
      ],
    };
  }
}

export class SurplusChart extends EChart {
  private _vMax = 0;

  public drawChart(consumerSurplus: number, producerSurplus: number): void {
    this._vMax = Math.max(this._vMax, consumerSurplus, producerSurplus);
    this.render(
      this.buildOption(Math.round(consumerSurplus), Math.round(producerSurplus)),
    );
  }

  private buildOption(consumerSurplus: number, producerSurplus: number): Option {
    return {
      animation: false,
      grid: { left: 12, right: 16, top: 30, bottom: 10, containLabel: true },
      tooltip: { trigger: "item", valueFormatter: fmt1 },
      xAxis: {
        type: "category",
        data: ["Consumer", "Producer"],
        axisLabel: { color: INK, fontSize: 12 },
      },
      yAxis: { type: "value", min: 0, max: Math.max(1, Math.ceil(this._vMax)) },
      series: [
        {
          type: "bar",
          barWidth: "46%",
          showBackground: true,
          backgroundStyle: {
            color: "rgba(155,166,178,0.08)",
            borderRadius: [8, 8, 0, 0],
          },
          itemStyle: { borderRadius: [8, 8, 0, 0] },
          label: { show: true, position: "top", color: INK_SOFT, fontSize: 11 },
          data: [
            {
              value: consumerSurplus,
              itemStyle: {
                color: vGradient("rgba(76,139,245,1)", "rgba(76,139,245,0.5)"),
              },
            },
            {
              value: producerSurplus,
              itemStyle: {
                color: vGradient("rgba(222,82,70,1)", "rgba(222,82,70,0.5)"),
              },
            },
          ],
        },
      ],
    };
  }
}
