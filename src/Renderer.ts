import type { Deal, MatchPhase } from "./Market";
import { MathUtils } from "./MathUtils";

const NODE_SIZE = 20;
const NODE_RADIUS = NODE_SIZE / 2;
const CONSUMER_COLOR = "#4C8BF5";
const SUPPLIER_COLOR = "#DE5246";

const SPRITE_PAD = 3;
const SPRITE_SIZE = NODE_SIZE + SPRITE_PAD * 2;
const SPRITE_SUPERSAMPLE = 4;

const SHADOW_RX = NODE_RADIUS * 1.3;
const SHADOW_RY = NODE_RADIUS * 0.7;
const SHADOW_PAD = 3;
const SHADOW_W = (SHADOW_RX + SHADOW_PAD) * 2;
const SHADOW_H = (SHADOW_RY + SHADOW_PAD) * 2;
const SHADOW_OFFSET_X = NODE_RADIUS * 0.3;
const SHADOW_OFFSET_Y = NODE_RADIUS * 0.55;

interface NodeView {
  x: number;
  y: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  startMs: number;
  durationMs: number;
}

export class CanvasRenderer {
  #canvas: HTMLCanvasElement;
  #context: CanvasRenderingContext2D;
  #width: number;
  #height: number;
  #consumerNodes: NodeView[];
  #supplierNodes: NodeView[];
  #consumerSprite: HTMLCanvasElement;
  #supplierSprite: HTMLCanvasElement;
  #shadowSprite: HTMLCanvasElement;

  public constructor(canvas: HTMLCanvasElement) {
    const context = canvas.getContext("2d");
    if (context === null) throw new Error("2D canvas context unavailable");
    this.#canvas = canvas;
    this.#context = context;
    this.#width = 0;
    this.#height = 0;
    this.#consumerNodes = [];
    this.#supplierNodes = [];
    this.#consumerSprite = makeBallSprite(CONSUMER_COLOR);
    this.#supplierSprite = makeBallSprite(SUPPLIER_COLOR);
    this.#shadowSprite = makeShadowSprite();
    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  public resize(): void {
    const dpr = window.devicePixelRatio || 1;
    this.#width = this.#canvas.clientWidth;
    this.#height = this.#canvas.clientHeight;
    this.#canvas.width = Math.floor(this.#width * dpr);
    this.#canvas.height = Math.floor(this.#height * dpr);
    this.#context.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public setPopulation(consumerNum: number, supplierNum: number): void {
    if (this.#width === 0 || this.#height === 0) this.resize();
    this.#resizeNodes(this.#consumerNodes, consumerNum);
    this.#resizeNodes(this.#supplierNodes, supplierNum);
  }

  public scatterAll(now: number, duration: number): void {
    for (const n of this.#consumerNodes) {
      this.#setTarget(n, this.#randomX(), this.#randomY(), now, duration);
    }
    for (const n of this.#supplierNodes) {
      this.#setTarget(n, this.#randomX(), this.#randomY(), now, duration);
    }
  }

  public gatherToSuppliers(
    deals: Deal[],
    phase: MatchPhase,
    now: number,
    duration: number,
  ): void {
    if (this.#supplierNodes.length === 0) return;

    const settledConsumerIds = new Set<number>();
    const consumerIdToSupplierId = new Map<number, number>();
    for (const deal of deals) {
      if (deal.phase < phase) settledConsumerIds.add(deal.consumerId);
      else if (deal.phase === phase) {
        consumerIdToSupplierId.set(deal.consumerId, deal.supplierId);
      }
    }

    for (let consumerId = 0; consumerId < this.#consumerNodes.length; consumerId++) {
      if (settledConsumerIds.has(consumerId)) continue;
      const consumer = this.#consumerNodes[consumerId];
      const supplierId =
        consumerIdToSupplierId.get(consumerId) ?? this.#randomSupplierId();
      const supplier = this.#supplierNodes[supplierId];
      const tx = this.#clampX(supplier.toX + (Math.random() * 3 - 1) * NODE_SIZE);
      const ty = this.#clampY(supplier.toY + (Math.random() * 3 - 1) * NODE_SIZE);
      this.#setTarget(consumer, tx, ty, now, duration);
    }
  }

  public sendHome(now: number, duration: number): void {
    const band = Math.max(0, this.#height - NODE_SIZE) / 3;
    for (const n of this.#supplierNodes) {
      this.#setTarget(
        n,
        this.#randomX(),
        NODE_RADIUS + Math.random() * band,
        now,
        duration,
      );
    }
    for (const n of this.#consumerNodes) {
      this.#setTarget(
        n,
        this.#randomX(),
        NODE_RADIUS + band * 2 + Math.random() * band,
        now,
        duration,
      );
    }
  }

  public tick(now: number): void {
    this.#context.clearRect(0, 0, this.#width, this.#height);
    this.#drawShadows(this.#supplierNodes, now);
    this.#drawShadows(this.#consumerNodes, now);
    this.#drawBalls(this.#supplierNodes, this.#supplierSprite);
    this.#drawBalls(this.#consumerNodes, this.#consumerSprite);
  }

  #drawShadows(nodes: NodeView[], now: number): void {
    for (const n of nodes) {
      const p =
        n.durationMs <= 0 ? 1 : MathUtils.clamp((now - n.startMs) / n.durationMs, 0, 1);
      const e = easeInOutQuad(p);
      n.x = n.fromX + (n.toX - n.fromX) * e;
      n.y = n.fromY + (n.toY - n.fromY) * e;
      this.#context.drawImage(
        this.#shadowSprite,
        n.x - SHADOW_W / 2 + SHADOW_OFFSET_X,
        n.y - SHADOW_H / 2 + SHADOW_OFFSET_Y,
        SHADOW_W,
        SHADOW_H,
      );
    }
  }

  #drawBalls(nodes: NodeView[], sprite: HTMLCanvasElement): void {
    const offset = SPRITE_SIZE / 2;
    for (const n of nodes) {
      this.#context.drawImage(
        sprite,
        n.x - offset,
        n.y - offset,
        SPRITE_SIZE,
        SPRITE_SIZE,
      );
    }
  }

  #resizeNodes(nodes: NodeView[], count: number): void {
    while (nodes.length < count) nodes.push(this.#makeNode());
    nodes.length = count;
  }

  #makeNode(): NodeView {
    const x = this.#randomX();
    const y = this.#randomY();
    return { x, y, fromX: x, fromY: y, toX: x, toY: y, startMs: 0, durationMs: 0 };
  }

  #setTarget(
    node: NodeView,
    tx: number,
    ty: number,
    now: number,
    duration: number,
  ): void {
    node.fromX = node.x;
    node.fromY = node.y;
    node.toX = tx;
    node.toY = ty;
    node.startMs = now;
    node.durationMs = duration;
  }

  #randomSupplierId(): number {
    return Math.floor(Math.random() * this.#supplierNodes.length);
  }

  #randomX(): number {
    return NODE_RADIUS + Math.random() * Math.max(0, this.#width - NODE_SIZE);
  }

  #randomY(): number {
    return NODE_RADIUS + Math.random() * Math.max(0, this.#height - NODE_SIZE);
  }

  #clampX(value: number): number {
    return MathUtils.clamp(
      value,
      NODE_RADIUS,
      Math.max(NODE_RADIUS, this.#width - NODE_RADIUS),
    );
  }

  #clampY(value: number): number {
    return MathUtils.clamp(
      value,
      NODE_RADIUS,
      Math.max(NODE_RADIUS, this.#height - NODE_RADIUS),
    );
  }
}

function easeInOutQuad(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

type Rgb = [number, number, number];

function hexToRgb(hex: string): Rgb {
  const h = hex.replace("#", "");
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

function shade([r, g, b]: Rgb, amount: number): Rgb {
  if (amount >= 0) {
    return [r + (255 - r) * amount, g + (255 - g) * amount, b + (255 - b) * amount];
  }
  const k = 1 + amount;
  return [r * k, g * k, b * k];
}

function rgba([r, g, b]: Rgb, a: number): string {
  return `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${a})`;
}

function makeBallSprite(color: string): HTMLCanvasElement {
  const sprite = document.createElement("canvas");
  sprite.width = SPRITE_SIZE * SPRITE_SUPERSAMPLE;
  sprite.height = SPRITE_SIZE * SPRITE_SUPERSAMPLE;
  const ctx = sprite.getContext("2d");
  if (ctx === null) throw new Error("2D sprite context unavailable");
  ctx.scale(SPRITE_SUPERSAMPLE, SPRITE_SUPERSAMPLE);

  const base = hexToRgb(color);
  const sheen = shade(base, 0.55);
  const r = NODE_RADIUS;
  const cx = SPRITE_SIZE / 2;
  const cy = SPRITE_SIZE / 2;
  const hx = cx - r * 0.32;
  const hy = cy - r * 0.36;
  const body = ctx.createRadialGradient(hx, hy, r * 0.1, hx, hy, r * 1.5);
  body.addColorStop(0, rgba(shade(base, 0.4), 1));
  body.addColorStop(0.45, rgba(base, 1));
  body.addColorStop(1, rgba(shade(base, -0.56), 1));
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.clip();
  const rx = cx + r * 0.22;
  const ry = cy + r * 0.22;
  const rim = ctx.createRadialGradient(rx, ry, r * 0.45, rx, ry, r * 1.18);
  rim.addColorStop(0, rgba(sheen, 0));
  rim.addColorStop(0.62, rgba(sheen, 0));
  rim.addColorStop(0.88, rgba(sheen, 0.5));
  rim.addColorStop(1, rgba(sheen, 0.16));
  ctx.fillStyle = rim;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  ctx.restore();

  return sprite;
}

function makeShadowSprite(): HTMLCanvasElement {
  const sprite = document.createElement("canvas");
  sprite.width = SHADOW_W * SPRITE_SUPERSAMPLE;
  sprite.height = SHADOW_H * SPRITE_SUPERSAMPLE;
  const ctx = sprite.getContext("2d");
  if (ctx === null) throw new Error("2D shadow context unavailable");
  ctx.scale(SPRITE_SUPERSAMPLE, SPRITE_SUPERSAMPLE);

  const cx = SHADOW_W / 2;
  const cy = SHADOW_H / 2;
  fillEllipseGradient(ctx, cx, cy, SHADOW_RX, SHADOW_RY, [
    [0, "rgba(0, 0, 0, 0.16)"],
    [0.55, "rgba(0, 0, 0, 0.07)"],
    [1, "rgba(0, 0, 0, 0)"],
  ]);
  fillEllipseGradient(ctx, cx, cy, SHADOW_RX * 0.62, SHADOW_RY * 0.62, [
    [0, "rgba(0, 0, 0, 0.26)"],
    [0.7, "rgba(0, 0, 0, 0.1)"],
    [1, "rgba(0, 0, 0, 0)"],
  ]);
  return sprite;
}

function fillEllipseGradient(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  stops: Array<[number, string]>,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / rx);
  const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  for (const [offset, color] of stops) gradient.addColorStop(offset, color);
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
