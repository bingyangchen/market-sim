import { SimulationController } from "./Simulation";
import { smoothBindSlider, syncSlider } from "./SliderControl";

const SPEED_SCALE = 100;
const MIN_SPEED_MULTIPLIER = 0.5;
const MAX_SPEED_MULTIPLIER = 10;
const DEFAULT_SPEED_MULTIPLIER = 1;
const SPEED_STEP_MULTIPLIER = 0.05;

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

const controller = new SimulationController(
  canvas,
  equilibriumChartElement,
  curveChartElement,
  surplusChartElement,
);

function setPopulation(): void {
  controller.setPopulation(
    parseInt(consumerCountInput.value),
    parseInt(producerCountInput.value),
  );
}

function commitSpeed(sliderValue: number): void {
  controller.speed = sliderValue / SPEED_SCALE;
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
      setPopulation();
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

  speedInput.min = String(MIN_SPEED_MULTIPLIER * SPEED_SCALE);
  speedInput.max = String(MAX_SPEED_MULTIPLIER * SPEED_SCALE);
  speedInput.step = String(SPEED_STEP_MULTIPLIER * SPEED_SCALE);
  speedInput.value = String(DEFAULT_SPEED_MULTIPLIER * SPEED_SCALE);
}

function addAllEventListeners(): void {
  for (const tab of allTabs) tab.addEventListener("click", highlightTab);
  smoothBindSlider(consumerCountInput, consumerCountText, setPopulation);
  smoothBindSlider(producerCountInput, producerCountText, setPopulation);
  smoothBindSlider(speedInput, speedText, commitSpeed, formatSpeed);
  runPauseButton.addEventListener("click", handleRunPauseClick);
  clearButton.addEventListener("click", handleClear);
  document.addEventListener("keydown", handleKeydown);
}

initAllUserInputs();
syncSlider(consumerCountInput, consumerCountText);
syncSlider(producerCountInput, producerCountText);
applySpeed();
setPopulation();
addAllEventListeners();
