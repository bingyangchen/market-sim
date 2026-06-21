import { SimulationController } from "./Simulation";

const REFERENCE_PAUSE_TIME = 100;
const MIN_PAUSE_TIME = 10;
const MAX_PAUSE_TIME = 200;
const SPEED_SCALE = 100;
const SLIDER_TWEEN_MS = 150;

type RunState = "idle" | "running" | "paused";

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
const equilibriumChartElement = requireElement(
  "market-equilibrium-chart",
  HTMLDivElement,
);
const curveChartElement = requireElement("demand-supply-chart", HTMLDivElement);
const surplusChartElement = requireElement("surplus-chart", HTMLDivElement);
const runPauseButton = requireElement("run-pause-btn", HTMLButtonElement);
const clearButton = requireElement("clear-btn", HTMLButtonElement);
const consumerCountInput = requireElement("number-of-consumer", HTMLInputElement);
const consumerCountText = requireElement("consumer-num-text", HTMLSpanElement);
const producerCountInput = requireElement("number-of-producer", HTMLInputElement);
const producerCountText = requireElement("producer-num-text", HTMLSpanElement);
const speedInput = requireElement("speed", HTMLInputElement);
const speedText = requireElement("speed-text", HTMLSpanElement);
const allTabs = [...document.querySelectorAll<HTMLElement>(".tab")];
const allInfoCharts = [...document.querySelectorAll<HTMLElement>(".info-chart")];

let runState: RunState = "idle";

function readSpeedValue(): number {
  const parsed = parseInt(speedInput.value);
  return isNaN(parsed) || parsed <= 0 ? SPEED_SCALE : parsed;
}

const controller = new SimulationController({
  canvas,
  equilibriumChart: equilibriumChartElement,
  curveChart: curveChartElement,
  surplusChart: surplusChartElement,
});

function pushPopulation(): void {
  controller.setPopulation(
    parseInt(consumerCountInput.value),
    parseInt(producerCountInput.value),
  );
}

function commitSpeed(sliderValue: number): void {
  const safe = sliderValue > 0 ? sliderValue : SPEED_SCALE;
  controller.setSpeed(safe / SPEED_SCALE);
}

function formatSpeed(sliderValue: number): string {
  return `${(sliderValue / SPEED_SCALE).toFixed(1)}x`;
}

function applySpeed(): void {
  commitSpeed(readSpeedValue());
  syncSlider(speedInput, speedText, formatSpeed);
}

function handleRunPauseClick(): void {
  switch (runState) {
    case "idle":
      document.body.classList.remove("setup");
      pushPopulation();
      controller.start();
      runState = "running";
      break;
    case "running":
      controller.pause();
      runState = "paused";
      break;
    case "paused":
      controller.resume();
      runState = "running";
      break;
  }
  runPauseButton.textContent = runState === "running" ? "PAUSE" : "RUN";
}

function handleClear(): void {
  location.reload();
}

function handleKeydown(event: KeyboardEvent): void {
  const target = event.target;
  if (target instanceof HTMLInputElement || target instanceof HTMLButtonElement) {
    target.blur();
  }
  switch (event.code) {
    case "Space":
      event.preventDefault();
      handleRunPauseClick();
      break;
    case "Escape":
      event.preventDefault();
      handleClear();
      break;
  }
}

function highlightTab(event: Event): void {
  allTabs.forEach((tab, index) => {
    const isActive = tab === event.currentTarget;
    tab.classList.toggle("active", isActive);
    allInfoCharts[index].classList.toggle("active", isActive);
  });
}

function initAllUserInputs(): void {
  consumerCountInput.min = "1";
  consumerCountInput.max = "300";
  consumerCountInput.step = "1";
  consumerCountInput.value = "100";

  producerCountInput.min = "1";
  producerCountInput.max = "300";
  producerCountInput.step = "1";
  producerCountInput.value = "100";

  speedInput.min = String((REFERENCE_PAUSE_TIME / MAX_PAUSE_TIME) * SPEED_SCALE);
  speedInput.max = String((REFERENCE_PAUSE_TIME / MIN_PAUSE_TIME) * SPEED_SCALE);
  speedInput.step = "5";
  speedInput.value = String(SPEED_SCALE);
}

function syncSlider(
  input: HTMLInputElement,
  text: HTMLElement,
  format: (value: number) => string = String,
): void {
  text.textContent = format(Number(input.value));
  const min = Number(input.min);
  const max = Number(input.max);
  const pct = max > min ? ((Number(input.value) - min) / (max - min)) * 100 : 0;
  input.style.setProperty("--pct", `${pct}%`);
}

function smoothBindSlider(
  input: HTMLInputElement,
  text: HTMLElement,
  onChange?: (value: number) => void,
  format?: (value: number) => string,
): void {
  let dragging = false;
  let displayValue = Number(input.value);
  let tweenRaf = 0;

  const render = (value: number): void => {
    input.value = String(value);
    syncSlider(input, text, format);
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

function addAllEventListeners(): void {
  for (const tab of allTabs) tab.addEventListener("click", highlightTab);
  smoothBindSlider(consumerCountInput, consumerCountText, pushPopulation);
  smoothBindSlider(producerCountInput, producerCountText, pushPopulation);
  smoothBindSlider(speedInput, speedText, commitSpeed, formatSpeed);
  runPauseButton.addEventListener("click", handleRunPauseClick);
  clearButton.addEventListener("click", handleClear);
  document.addEventListener("keydown", handleKeydown);
}

initAllUserInputs();
syncSlider(consumerCountInput, consumerCountText);
syncSlider(producerCountInput, producerCountText);
applySpeed();
pushPopulation();
addAllEventListeners();
