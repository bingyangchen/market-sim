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

import type { CurvePoint } from "./Market";
import { CONSUMER_COLOR, PRICE_COLOR, PRODUCER_COLOR } from "./Palette";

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

const FONT =
  'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
const INK = "#2b333b";
const INK_SOFT = "#9aa6b2";
const HAIRLINE = "#edf0f4";
const AXIS_LINE = "#cbd3dc";

echarts.registerTheme("marketsim", {
  color: [CONSUMER_COLOR, PRODUCER_COLOR, PRICE_COLOR],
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

function formatTooltipValue(value: unknown): string {
  return typeof value === "number" ? value.toFixed(1) : String(value);
}

function vGradient(top: string, bottom: string) {
  return new echarts.graphic.LinearGradient(0, 0, 0, 1, [
    { offset: 0, color: top },
    { offset: 1, color: bottom },
  ]);
}

const EQUILIBRIUM_AREA_FILL = vGradient(
  "rgba(123,104,238,0.20)",
  "rgba(123,104,238,0.01)",
);
const CONSUMER_BAR_FILL = vGradient("rgba(76,139,245,1)", "rgba(76,139,245,0.5)");
const PRODUCER_BAR_FILL = vGradient("rgba(222,82,70,1)", "rgba(222,82,70,0.5)");

abstract class Chart {
  readonly #element: HTMLElement;
  #chart: EChartsType | null = null;
  #staticApplied = false;
  #pendingBuild: (() => Option) | null = null;
  #resizeRaf = 0;

  public constructor(element: HTMLElement) {
    this.#element = element;
    new ResizeObserver(() => this.#scheduleResize()).observe(element);
  }

  protected abstract buildStaticOption(): Option;

  protected update(buildDynamicOption: () => Option): void {
    this.#pendingBuild = buildDynamicOption;
    this.#flush();
  }

  #flush(): void {
    const chart = this.#ensureChart();
    if (chart === null || !this.#isVisible) return;
    if (!this.#staticApplied) {
      chart.setOption(this.buildStaticOption());
      this.#staticApplied = true;
    }
    if (this.#pendingBuild !== null) {
      chart.setOption(this.#pendingBuild());
      this.#pendingBuild = null;
    }
  }

  #ensureChart(): EChartsType | null {
    if (this.#chart === null && this.#isVisible) {
      this.#chart = echarts.init(this.#element, "marketsim", { renderer: "canvas" });
    }
    return this.#chart;
  }

  get #isVisible(): boolean {
    return this.#element.offsetWidth > 0 && this.#element.offsetHeight > 0;
  }

  #scheduleResize(): void {
    if (this.#resizeRaf !== 0) return;
    this.#resizeRaf = requestAnimationFrame(() => {
      this.#resizeRaf = 0;
      if (!this.#isVisible) return;
      const chart = this.#ensureChart();
      if (chart === null) return;
      chart.resize();
      this.#flush();
    });
  }
}

export class EquilibriumHistoryLineChart extends Chart {
  readonly #equilibriumPrice: number;

  public constructor(element: HTMLElement, equilibriumPrice: number) {
    super(element);
    this.#equilibriumPrice = equilibriumPrice;
  }

  public render(data: (number | null)[][]): void {
    this.update(() => ({ series: [{ type: "line", data }] }));
  }

  protected buildStaticOption(): Option {
    return {
      animation: false,
      title: { text: "Market Equilibrium", left: 18, top: 14 },
      grid: { left: 12, right: 24, top: 52, bottom: 16, containLabel: true },
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "line", lineStyle: { color: AXIS_LINE, width: 1 } },
        valueFormatter: formatTooltipValue,
      },
      xAxis: {
        type: "value",
        name: "t (s)",
        nameLocation: "end",
        nameGap: 8,
        nameTextStyle: { color: INK_SOFT, fontSize: 11 },
        splitLine: { show: false },
      },
      yAxis: {
        type: "value",
        scale: true,
        min: (value: { min: number }) =>
          Math.floor(Math.min(value.min, this.#equilibriumPrice)),
        max: (value: { max: number }) =>
          Math.ceil(Math.max(value.max, this.#equilibriumPrice)),
      },
      series: [
        {
          type: "line",
          name: "Mkt. Eq.",
          data: [],
          showSymbol: false,
          connectNulls: false,
          lineStyle: { width: 2.4, color: PRICE_COLOR },
          itemStyle: { color: PRICE_COLOR },
          areaStyle: { color: EQUILIBRIUM_AREA_FILL },
          emphasis: { disabled: true },
          markLine: {
            silent: true,
            symbol: "none",
            data: [{ yAxis: this.#equilibriumPrice }],
            lineStyle: { color: AXIS_LINE, width: 1.2, type: "dashed" },
            label: {
              formatter: `Eq. P*: ${this.#equilibriumPrice.toFixed(1)}`,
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

export class SupplyDemandCurve extends Chart {
  public constructor(element: HTMLElement) {
    super(element);
  }

  public render(curveData: CurvePoint[]): void {
    this.update(() => ({
      xAxis: { max: Math.max(1, curveData.length - 1) },
      series: [
        { type: "line", data: curveData.map((point) => [point.quantity, point.bid]) },
        { type: "line", data: curveData.map((point) => [point.quantity, point.ask]) },
        {
          type: "line",
          data: curveData.map((point) => [point.quantity, point.maxPayable]),
        },
        {
          type: "line",
          data: curveData.map((point) => [point.quantity, point.minSellable]),
        },
      ],
    }));
  }

  protected buildStaticOption(): Option {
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
        valueFormatter: formatTooltipValue,
      },
      xAxis: {
        type: "value",
        name: "Q",
        nameLocation: "end",
        nameGap: 6,
        nameTextStyle: { color: INK_SOFT, fontSize: 11 },
        min: 0,
        splitLine: { show: false },
      },
      yAxis: {
        type: "value",
        name: "P",
        nameLocation: "end",
        nameGap: 6,
        nameTextStyle: { color: INK_SOFT, fontSize: 11 },
        min: 0,
      },
      series: [
        SupplyDemandCurve.#buildCurveLine("Bid", [], CONSUMER_COLOR, false),
        SupplyDemandCurve.#buildCurveLine("Ask", [], PRODUCER_COLOR, false),
        SupplyDemandCurve.#buildCurveLine("Max payable", [], CONSUMER_COLOR, true),
        SupplyDemandCurve.#buildCurveLine("Min sellable", [], PRODUCER_COLOR, true),
      ],
    };
  }

  static #buildCurveLine(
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
      itemStyle: { color },
      lineStyle: latent
        ? { width: 1.4, color, type: "dashed", opacity: 0.5 }
        : { width: 2.6, color },
      emphasis: { disabled: true },
    };
  }
}

export class SurplusBarChart extends Chart {
  public render(consumerSurplus: number, producerSurplus: number): void {
    this.update(() => ({
      series: [
        {
          type: "bar",
          data: [
            {
              value: Math.round(consumerSurplus),
              itemStyle: { color: CONSUMER_BAR_FILL },
            },
            {
              value: Math.round(producerSurplus),
              itemStyle: { color: PRODUCER_BAR_FILL },
            },
          ],
        },
      ],
    }));
  }

  protected buildStaticOption(): Option {
    return {
      animation: false,
      grid: { left: 12, right: 16, top: 30, bottom: 10, containLabel: true },
      tooltip: { trigger: "item", valueFormatter: formatTooltipValue },
      xAxis: {
        type: "category",
        data: ["Consumer", "Producer"],
        axisLabel: { color: INK, fontSize: 12 },
      },
      yAxis: { type: "value", min: 0 },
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
          data: [],
        },
      ],
    };
  }
}
