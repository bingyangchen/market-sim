import { DSCurveChart, MarketEqChart, SurplusChart } from "./Chart";
import { type DayResult, Market } from "./Market";
import { MathUtils } from "./MathUtils";
import { CanvasRenderer } from "./Renderer";

const INITIAL_EQ = 100;
const DEFAULT_PAUSE_TIME = 100;
const ANIMATION_MIN_MS = 40;
const SLIDER_TWEEN_MS = 150;

const canvas = document.getElementById("animation-field");
const marketEqChart = document.getElementById("market-eq-chart");
const curveChart = document.getElementById("demand-supply-chart");
const surplusChart = document.getElementById("surplus-chart");
const runPauseBtn = document.getElementById("run-pause-btn");
const clearBtn = document.getElementById("clear-btn");
const numOfConsumerInput = document.getElementById("number-of-consumer");
const numOfConsumerText = document.getElementById("consumer-num-text");
const numOfSupplierInput = document.getElementById("number-of-supplier");
const numOfSupplierText = document.getElementById("supplier-num-text");
const pauseTimeInput = document.getElementById("pause-time");
const pauseTimeText = document.getElementById("pause-time-text");
const allTabs = document.getElementsByClassName("tab");
const allInfoCharts = document.getElementsByClassName("info-chart");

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
  if (
    numOfConsumerInput instanceof HTMLInputElement &&
    numOfSupplierInput instanceof HTMLInputElement
  ) {
    const cNum = parseInt(numOfConsumerInput.value);
    const sNum = parseInt(numOfSupplierInput.value);
    market.setPopulation(cNum, sNum);
    renderer.setPopulation(cNum, sNum);
  }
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
  if (
    canvas instanceof HTMLCanvasElement &&
    marketEqChart instanceof HTMLElement &&
    surplusChart instanceof HTMLElement &&
    curveChart instanceof HTMLElement
  ) {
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
  if (pauseTimeInput instanceof HTMLInputElement) {
    const parsed = parseInt(pauseTimeInput.value);
    commitPauseTime(isNaN(parsed) ? DEFAULT_PAUSE_TIME : parsed);
    syncSlider(pauseTimeInput, pauseTimeText);
  }
}

function highlightTab(e: Event): void {
  for (let i = 0; i < allTabs.length; i++) {
    if (allTabs[i] === e.currentTarget && allInfoCharts[i] instanceof HTMLElement) {
      allTabs[i].classList.add("active");
      allInfoCharts[i].classList.add("active");
    } else {
      allTabs[i].classList.remove("active");
      allInfoCharts[i].classList.remove("active");
    }
  }
}

function initAllUserInputs(): void {
  if (
    numOfConsumerInput instanceof HTMLInputElement &&
    numOfSupplierInput instanceof HTMLInputElement &&
    pauseTimeInput instanceof HTMLInputElement
  ) {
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
}

function syncSlider(input: HTMLInputElement, text: Element | null): void {
  if (text !== null) text.textContent = input.value;
  const min = Number(input.min);
  const max = Number(input.max);
  const pct = max > min ? ((Number(input.value) - min) / (max - min)) * 100 : 0;
  input.style.setProperty("--pct", `${pct}%`);
}

function smoothBindSlider(
  input: HTMLInputElement,
  text: Element | null,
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

function updateConsumerNum(): void {
  if (numOfConsumerInput instanceof HTMLInputElement) {
    syncSlider(numOfConsumerInput, numOfConsumerText);
  }
}

function updateSupplierNum(): void {
  if (numOfSupplierInput instanceof HTMLInputElement) {
    syncSlider(numOfSupplierInput, numOfSupplierText);
  }
}

function changeRunBtnToPauseBtn(): void {
  if (runPauseBtn instanceof HTMLButtonElement) {
    runPauseBtn.removeEventListener("click", start);
    runPauseBtn.removeEventListener("click", resume);
    runPauseBtn.innerHTML = "PAUSE";
    runPauseBtn.addEventListener("click", pause);
  }
}

function changePauseBtnToContinueBtn(): void {
  if (runPauseBtn instanceof HTMLButtonElement) {
    runPauseBtn.removeEventListener("click", pause);
    runPauseBtn.innerHTML = "RUN";
    runPauseBtn.addEventListener("click", resume);
  }
}

function addAllEventListeners(): void {
  for (const each of allTabs) {
    if (each instanceof HTMLElement) each.addEventListener("click", highlightTab);
  }
  if (
    runPauseBtn !== null &&
    clearBtn !== null &&
    numOfConsumerInput instanceof HTMLInputElement &&
    numOfSupplierInput instanceof HTMLInputElement &&
    pauseTimeInput instanceof HTMLInputElement
  ) {
    smoothBindSlider(numOfConsumerInput, numOfConsumerText);
    smoothBindSlider(numOfSupplierInput, numOfSupplierText);
    smoothBindSlider(pauseTimeInput, pauseTimeText, commitPauseTime);
    runPauseBtn.addEventListener("click", start);
    clearBtn.addEventListener("click", () => location.reload());
  }
}

initAllUserInputs();
updateConsumerNum();
updateSupplierNum();
applyPauseTime();
addAllEventListeners();
