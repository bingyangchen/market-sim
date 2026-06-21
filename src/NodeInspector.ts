import { BallTooltip, formatNodeTooltip } from "./BallTooltip";
import type { Market } from "./Market";
import type { CanvasRenderer } from "./Renderer";

export class NodeInspector {
  readonly #canvas: HTMLCanvasElement;
  readonly #renderer: CanvasRenderer;
  readonly #market: Market;
  readonly #isRunning: () => boolean;
  readonly #tooltip = new BallTooltip();
  #hoverRaf = 0;

  public constructor(
    canvas: HTMLCanvasElement,
    renderer: CanvasRenderer,
    market: Market,
    isRunning: () => boolean,
  ) {
    this.#canvas = canvas;
    this.#renderer = renderer;
    this.#market = market;
    this.#isRunning = isRunning;
    this.#canvas.addEventListener("pointermove", this.#onPointerMove);
    this.#canvas.addEventListener("pointerleave", this.#onPointerLeave);
  }

  public dispose(): void {
    this.#canvas.removeEventListener("pointermove", this.#onPointerMove);
    this.#canvas.removeEventListener("pointerleave", this.#onPointerLeave);
    cancelAnimationFrame(this.#hoverRaf);
    this.#hoverRaf = 0;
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
      if (!this.#isRunning()) this.#renderer.repaint(performance.now());
      return;
    }
    this.#tooltip.show(event.clientX, event.clientY, formatNodeTooltip(info));
    if (!this.#isRunning()) {
      this.#renderer.repaint(performance.now());
      if (this.#hoverRaf === 0)
        this.#hoverRaf = requestAnimationFrame(this.#hoverFrame);
    }
  };

  readonly #onPointerLeave = (): void => {
    this.#renderer.setHovered(null);
    this.#tooltip.hide();
    if (!this.#isRunning()) this.#renderer.repaint(performance.now());
  };

  readonly #hoverFrame = (now: number): void => {
    if (this.#isRunning() || this.#renderer.hovered === null) {
      this.#hoverRaf = 0;
      return;
    }
    this.#renderer.repaint(now);
    this.#hoverRaf = requestAnimationFrame(this.#hoverFrame);
  };
}
