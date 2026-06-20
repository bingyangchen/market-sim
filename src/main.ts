import { DSCurveChart, MarketEqChart, SurplusChart } from "./Chart";
import { type DayResult, Market } from "./Market";
import { MathUtils } from "./MathUtils";
import { CanvasRenderer } from "./Renderer";

const INITIAL_EQ = 100;
const DEFAULT_PAUSE_TIME = 100;
const ANIMATION_MIN_MS = 40;
const SLIDER_TWEEN_MS = 150;

function requireElement<T extends HTMLElement>(
  id: string,
  ElementClass: new () => T,
): T {
  const element = document.getElementById(id);
  if (element instanceof ElementClass) return element;
  const expected = (ElementClass as unknown as { name: string }).name;
  const actual = element === null ? "missing" : element.nodeName.toLowerCase();
  throw new Error(`Element #${id} must be a ${expected}, but it is ${actual}.`);
}

const canvas = requireElement("animation-field", HTMLCanvasElement);
const marketEqChart = requireElement("market-eq-chart", HTMLDivElement);
const curveChart = requireElement("demand-supply-chart", HTMLDivElement);
const surplusChart = requireElement("surplus-chart", HTMLDivElement);
const runPauseBtn = requireElement("run-pause-btn", HTMLButtonElement);
const clearBtn = requireElement("clear-btn", HTMLButtonElement);
const numOfConsumerInput = requireElement("number-of-consumer", HTMLInputElement);
const numOfConsumerText = requireElement("consumer-num-text", HTMLSpanElement);
const numOfSupplierInput = requireElement("number-of-supplier", HTMLInputElement);
const numOfSupplierText = requireElement("supplier-num-text", HTMLSpanElement);
const pauseTimeInput = requireElement("pause-time", HTMLInputElement);
const pauseTimeText = requireElement("pause-time-text", HTMLSpanElement);
const allTabs = [...document.querySelectorAll<HTMLElement>(".tab")];
const allInfoCharts = [...document.querySelectorAll<HTMLElement>(".info-chart")];

let market: Market;
let renderer: CanvasRenderer;
let marketEqChartDrawer: MarketEqChart;
let curveChartDrawer: DSCurveChart;
let surplusChartDrawer: SurplusChart;
let marketEqData: (number | string)[][];

let pauseTime = DEFAULT_PAUSE_TIME;
let running = false;
let rafId = 0;
let dayStartMs: number | null = null;
let currentPhase = -1;
let dayResult: DayResult | null = null;

// A day is split into four quarters: scatter, gather (phase 1), gather (phase 2),
// go home. The rAF loop advances this clock and the renderer eases between them.
function frame(now: number): void {
  if (!running) return;
  if (dayStartMs === null) beginDay(now);
  let elapsed = now - (dayStartMs as number);
  if (elapsed >= pauseTime) {
    beginDay(now);
    elapsed = 0;
  }
  if (pauseTime >= ANIMATION_MIN_MS) {
    const phase = Math.min(3, Math.floor(elapsed / (pauseTime / 4)));
    if (phase !== currentPhase) {
      currentPhase = phase;
      applyPhase(phase, now);
    }
    renderer.tick(now);
  }
  rafId = requestAnimationFrame(frame);
}

function beginDay(now: number): void {
  reconcilePopulation();
  dayResult = market.step();
  updateCharts(dayResult);
  dayStartMs = now;
  currentPhase = -1;
}

function applyPhase(phase: number, now: number): void {
  if (dayResult === null) return;
  const dur = pauseTime / 4;
  if (phase === 0) renderer.scatterAll(now, dur);
  else if (phase === 1) renderer.gatherToSuppliers(dayResult.matches, 1, now, dur);
  else if (phase === 2) renderer.gatherToSuppliers(dayResult.matches, 2, now, dur);
  else renderer.sendHome(now, dur);
}

function reconcilePopulation(): void {
  const consumerCount = parseInt(numOfConsumerInput.value);
  const supplierCount = parseInt(numOfSupplierInput.value);
  market.setPopulation(consumerCount, supplierCount);
  renderer.setPopulation(consumerCount, supplierCount);
}

function updateCharts(result: DayResult): void {
  curveChartDrawer.drawChart(result.curveData, INITIAL_EQ);
  pushEquilibrium(result.dealPrices);
  marketEqChartDrawer.drawChart(marketEqData);
  surplusChartDrawer.drawChart(result.consumerSurplus, result.producerSurplus);
}

function pushEquilibrium(dealPrices: number[]): void {
  if (dealPrices.length > 0) {
    marketEqData.push([marketEqData.length, MathUtils.mid(dealPrices)]);
  } else if (marketEqData.length === 1) {
    marketEqData.push([marketEqData.length, INITIAL_EQ]);
  } else {
    const prev = marketEqData[marketEqData.length - 1][1] as number;
    marketEqData.push([marketEqData.length, prev]);
  }
}

function start(): void {
  document.body.classList.remove("setup");
  applyPauseTime();
  market = new Market(INITIAL_EQ);
  renderer = new CanvasRenderer(canvas);
  marketEqChartDrawer = new MarketEqChart(marketEqChart, INITIAL_EQ);
  curveChartDrawer = new DSCurveChart(curveChart);
  surplusChartDrawer = new SurplusChart(surplusChart);
  marketEqData = [["Day", "Mkt. Eq."]];
  dayStartMs = null;
  currentPhase = -1;
  dayResult = null;
  running = true;
  changeRunBtnToPauseBtn();
  rafId = requestAnimationFrame(frame);
}

function pause(): void {
  running = false;
  cancelAnimationFrame(rafId);
  changePauseBtnToContinueBtn();
}

function resume(): void {
  running = true;
  dayStartMs = null;
  changeRunBtnToPauseBtn();
  rafId = requestAnimationFrame(frame);
}

function commitPauseTime(value: number): void {
  pauseTime = value > 0 ? value : DEFAULT_PAUSE_TIME;
  document.body.classList.toggle("animation-hidden", pauseTime < ANIMATION_MIN_MS);
}

function applyPauseTime(): void {
  const parsed = parseInt(pauseTimeInput.value);
  commitPauseTime(isNaN(parsed) ? DEFAULT_PAUSE_TIME : parsed);
  syncSlider(pauseTimeInput, pauseTimeText);
}

function highlightTab(event: Event): void {
  allTabs.forEach((tab, index) => {
    const isActive = tab === event.currentTarget;
    tab.classList.toggle("active", isActive);
    allInfoCharts[index].classList.toggle("active", isActive);
  });
}

function initAllUserInputs(): void {
  numOfConsumerInput.min = "1";
  numOfConsumerInput.max = "300";
  numOfConsumerInput.step = "1";
  numOfConsumerInput.value = "30";

  numOfSupplierInput.min = "1";
  numOfSupplierInput.max = "300";
  numOfSupplierInput.step = "1";
  numOfSupplierInput.value = "30";

  pauseTimeInput.min = "20";
  pauseTimeInput.max = "1000";
  pauseTimeInput.step = "5";
  pauseTimeInput.value = String(DEFAULT_PAUSE_TIME);
}

function syncSlider(input: HTMLInputElement, text: HTMLElement): void {
  text.textContent = input.value;
  const min = Number(input.min);
  const max = Number(input.max);
  const pct = max > min ? ((Number(input.value) - min) / (max - min)) * 100 : 0;
  input.style.setProperty("--pct", `${pct}%`);
}

function smoothBindSlider(
  input: HTMLInputElement,
  text: HTMLElement,
  onChange?: (value: number) => void,
): void {
  let dragging = false;
  let displayValue = Number(input.value);
  let tweenRaf = 0;

  const render = (value: number): void => {
    input.value = String(value);
    syncSlider(input, text);
    displayValue = Number(input.value);
  };

  const tweenTo = (target: number): void => {
    cancelAnimationFrame(tweenRaf);
    const from = displayValue;
    onChange?.(target);
    if (from === target) {
      render(target);
      return;
    }
    const startTime = performance.now();
    const stepFrame = (now: number): void => {
      const t = Math.min((now - startTime) / SLIDER_TWEEN_MS, 1);
      const eased = 1 - Math.pow(1 - t, 3);
      render(Math.round(from + (target - from) * eased));
      if (t < 1) tweenRaf = requestAnimationFrame(stepFrame);
    };
    tweenRaf = requestAnimationFrame(stepFrame);
  };

  const endDrag = (): void => {
    dragging = false;
  };

  input.addEventListener("pointerdown", endDrag);
  input.addEventListener("pointermove", (e: PointerEvent) => {
    if (e.buttons !== 0) dragging = true;
  });
  input.addEventListener("pointerup", endDrag);
  input.addEventListener("pointercancel", endDrag);
  input.addEventListener("input", () => {
    const target = Number(input.value);
    if (dragging) {
      cancelAnimationFrame(tweenRaf);
      render(target);
      onChange?.(target);
    } else {
      tweenTo(target);
    }
  });
}

function changeRunBtnToPauseBtn(): void {
  runPauseBtn.removeEventListener("click", start);
  runPauseBtn.removeEventListener("click", resume);
  runPauseBtn.innerHTML = "PAUSE";
  runPauseBtn.addEventListener("click", pause);
}

function changePauseBtnToContinueBtn(): void {
  runPauseBtn.removeEventListener("click", pause);
  runPauseBtn.innerHTML = "RUN";
  runPauseBtn.addEventListener("click", resume);
}

function addAllEventListeners(): void {
  for (const tab of allTabs) tab.addEventListener("click", highlightTab);
  smoothBindSlider(numOfConsumerInput, numOfConsumerText);
  smoothBindSlider(numOfSupplierInput, numOfSupplierText);
  smoothBindSlider(pauseTimeInput, pauseTimeText, commitPauseTime);
  runPauseBtn.addEventListener("click", start);
  clearBtn.addEventListener("click", () => location.reload());
}

initAllUserInputs();
syncSlider(numOfConsumerInput, numOfConsumerText);
syncSlider(numOfSupplierInput, numOfSupplierText);
applyPauseTime();
addAllEventListeners();
