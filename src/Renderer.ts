import type { Role } from "./Individual";
import {
  makeBallSprite,
  makeShadowSprite,
  NODE_RADIUS,
  type NodeSprite,
} from "./NodeSprites";

const CONSUMER_COLOR = "#4C8BF5";
const PRODUCER_COLOR = "#DE5246";
const HIT_SLOP = 1.1;
const BREATH_BASE = 1.16;
const BREATH_AMP = 0.12;
const BREATH_PERIOD_MS = 1400;
const DORMANT_ALPHA = 0.3;
const RING_PERIOD_MS = 900;

export interface HoverTarget {
  role: Role;
  id: number;
}

export interface AgentView {
  x: number;
  y: number;
  active: boolean;
  trading: boolean;
}

export class CanvasRenderer {
  #canvas: HTMLCanvasElement;
  #context: CanvasRenderingContext2D;
  #width = 0;
  #height = 0;
  #consumerSprite: NodeSprite;
  #producerSprite: NodeSprite;
  #shadowSprite: NodeSprite;
  #hovered: HoverTarget | null = null;
  #consumers: readonly AgentView[] = [];
  #producers: readonly AgentView[] = [];

  public constructor(canvas: HTMLCanvasElement) {
    const context = canvas.getContext("2d");
    if (context === null) throw new Error("2D canvas context unavailable");
    this.#canvas = canvas;
    this.#context = context;
    this.#consumerSprite = makeBallSprite(CONSUMER_COLOR);
    this.#producerSprite = makeBallSprite(PRODUCER_COLOR);
    this.#shadowSprite = makeShadowSprite();
    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  public get width(): number {
    return this.#width;
  }

  public get height(): number {
    return this.#height;
  }

  public resize(): void {
    const dpr = window.devicePixelRatio || 1;
    this.#width = this.#canvas.clientWidth;
    this.#height = this.#canvas.clientHeight;
    this.#canvas.width = Math.floor(this.#width * dpr);
    this.#canvas.height = Math.floor(this.#height * dpr);
    this.#context.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public draw(
    consumers: readonly AgentView[],
    producers: readonly AgentView[],
    now: number,
  ): void {
    this.#consumers = consumers;
    this.#producers = producers;
    this.#paint(now);
  }

  public repaint(now: number): void {
    this.#paint(now);
  }

  public get hovered(): HoverTarget | null {
    return this.#hovered;
  }

  public setHovered(target: HoverTarget | null): void {
    this.#hovered = target;
  }

  public hitTest(px: number, py: number): HoverTarget | null {
    const consumerId = this.#nearestWithin(this.#consumers, px, py);
    if (consumerId !== -1) return { role: "consumer", id: consumerId };
    const producerId = this.#nearestWithin(this.#producers, px, py);
    if (producerId !== -1) return { role: "producer", id: producerId };
    return null;
  }

  #paint(now: number): void {
    this.#context.clearRect(0, 0, this.#width, this.#height);
    this.#drawShadows(this.#producers);
    this.#drawShadows(this.#consumers);
    this.#drawBalls(this.#producerSprite, this.#producers, "producer");
    this.#drawBalls(this.#consumerSprite, this.#consumers, "consumer");
    this.#drawRings(now, PRODUCER_COLOR, this.#producers);
    this.#drawRings(now, CONSUMER_COLOR, this.#consumers);
    this.#drawHovered(now);
  }

  #drawShadows(views: readonly AgentView[]): void {
    for (const view of views) {
      this.#context.globalAlpha = view.active ? 1 : DORMANT_ALPHA;
      this.#drawSprite(this.#shadowSprite, view.x, view.y, 1);
    }
    this.#context.globalAlpha = 1;
  }

  #drawBalls(sprite: NodeSprite, views: readonly AgentView[], role: Role): void {
    const skip = this.#hovered?.role === role ? this.#hovered.id : -1;
    for (let i = 0; i < views.length; i++) {
      if (i === skip) continue;
      const view = views[i];
      this.#context.globalAlpha = view.active ? 1 : DORMANT_ALPHA;
      this.#drawSprite(sprite, view.x, view.y, 1);
    }
    this.#context.globalAlpha = 1;
  }

  #drawRings(now: number, color: string, views: readonly AgentView[]): void {
    const pulse = 0.5 + 0.5 * Math.sin((now / RING_PERIOD_MS) * Math.PI * 2);
    const radius = NODE_RADIUS + 4 + pulse * 4;
    this.#context.save();
    this.#context.lineWidth = 2;
    this.#context.strokeStyle = color;
    for (const view of views) {
      if (!view.trading) continue;
      this.#context.globalAlpha = 0.35 + 0.45 * (1 - pulse);
      this.#context.beginPath();
      this.#context.arc(view.x, view.y, radius, 0, Math.PI * 2);
      this.#context.stroke();
    }
    this.#context.restore();
  }

  #drawHovered(now: number): void {
    if (this.#hovered === null) return;
    const { role, id } = this.#hovered;
    const views = role === "consumer" ? this.#consumers : this.#producers;
    if (id < 0 || id >= views.length) return;
    const sprite = role === "consumer" ? this.#consumerSprite : this.#producerSprite;
    const scale =
      BREATH_BASE + BREATH_AMP * Math.sin((now / BREATH_PERIOD_MS) * Math.PI * 2);
    const view = views[id];
    this.#context.globalAlpha = view.active ? 1 : DORMANT_ALPHA + 0.3;
    this.#drawSprite(sprite, view.x, view.y, scale);
    this.#context.globalAlpha = 1;
  }

  #drawSprite(sprite: NodeSprite, x: number, y: number, scale: number): void {
    this.#context.drawImage(
      sprite.canvas,
      x - sprite.anchorX * scale,
      y - sprite.anchorY * scale,
      sprite.drawWidth * scale,
      sprite.drawHeight * scale,
    );
  }

  #nearestWithin(views: readonly AgentView[], px: number, py: number): number {
    let best = -1;
    let bestDistSq = (NODE_RADIUS * HIT_SLOP) ** 2;
    for (let i = 0; i < views.length; i++) {
      const dx = views[i].x - px;
      const dy = views[i].y - py;
      const distSq = dx * dx + dy * dy;
      if (distSq <= bestDistSq) {
        bestDistSq = distSq;
        best = i;
      }
    }
    return best;
  }
}
