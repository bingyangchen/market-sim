const SLIDER_TWEEN_MS = 150;

export function syncSlider(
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

export function smoothBindSlider(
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
