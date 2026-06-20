import type { Deal, MatchPhase, Role } from "./Market";
import { MathUtils } from "./MathUtils";
import {
  makeBallSprite,
  makeShadowSprite,
  NODE_RADIUS,
  NODE_SIZE,
  type NodeSprite,
} from "./NodeSprites";

const CONSUMER_COLOR = "#4C8BF5";
const SUPPLIER_COLOR = "#DE5246";
const HIT_SLOP = 1.1;
const BREATH_BASE = 1.16;
const BREATH_AMP = 0.12;
const BREATH_PERIOD_MS = 1400;

export interface HoverTarget {
  role: Role;
  id: number;
}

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
  #consumerSprite: NodeSprite;
  #supplierSprite: NodeSprite;
  #shadowSprite: NodeSprite;
  #hovered: HoverTarget | null;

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
    this.#hovered = null;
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
    this.#advance(this.#supplierNodes, now);
    this.#advance(this.#consumerNodes, now);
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
    const consumerId = this.#nearestWithin(this.#consumerNodes, px, py);
    if (consumerId !== -1) return { role: "consumer", id: consumerId };
    const supplierId = this.#nearestWithin(this.#supplierNodes, px, py);
    if (supplierId !== -1) return { role: "supplier", id: supplierId };
    return null;
  }

  #paint(now: number): void {
    this.#context.clearRect(0, 0, this.#width, this.#height);
    this.#drawGroup(this.#shadowSprite, this.#supplierNodes);
    this.#drawGroup(this.#shadowSprite, this.#consumerNodes);
    this.#drawGroup(
      this.#supplierSprite,
      this.#supplierNodes,
      this.#skipIndex("supplier"),
    );
    this.#drawGroup(
      this.#consumerSprite,
      this.#consumerNodes,
      this.#skipIndex("consumer"),
    );
    this.#drawHovered(now);
  }

  #drawHovered(now: number): void {
    if (this.#hovered === null) return;
    const { role, id } = this.#hovered;
    const nodes = role === "consumer" ? this.#consumerNodes : this.#supplierNodes;
    if (id < 0 || id >= nodes.length) return;
    const sprite = role === "consumer" ? this.#consumerSprite : this.#supplierSprite;
    const scale =
      BREATH_BASE + BREATH_AMP * Math.sin((now / BREATH_PERIOD_MS) * Math.PI * 2);
    this.#drawNode(sprite, nodes[id], scale);
  }

  #skipIndex(role: Role): number {
    return this.#hovered?.role === role ? this.#hovered.id : -1;
  }

  #nearestWithin(nodes: NodeView[], px: number, py: number): number {
    let best = -1;
    let bestDistSq = (NODE_RADIUS * HIT_SLOP) ** 2;
    for (let i = 0; i < nodes.length; i++) {
      const dx = nodes[i].x - px;
      const dy = nodes[i].y - py;
      const distSq = dx * dx + dy * dy;
      if (distSq <= bestDistSq) {
        bestDistSq = distSq;
        best = i;
      }
    }
    return best;
  }

  #advance(nodes: NodeView[], now: number): void {
    for (const n of nodes) {
      const p =
        n.durationMs <= 0 ? 1 : MathUtils.clamp((now - n.startMs) / n.durationMs, 0, 1);
      const e = easeInOutQuad(p);
      n.x = n.fromX + (n.toX - n.fromX) * e;
      n.y = n.fromY + (n.toY - n.fromY) * e;
    }
  }

  #drawGroup(sprite: NodeSprite, nodes: NodeView[], skipIndex = -1): void {
    for (let i = 0; i < nodes.length; i++) {
      if (i === skipIndex) continue;
      this.#drawNode(sprite, nodes[i], 1);
    }
  }

  #drawNode(sprite: NodeSprite, node: NodeView, scale: number): void {
    this.#context.drawImage(
      sprite.canvas,
      node.x - sprite.anchorX * scale,
      node.y - sprite.anchorY * scale,
      sprite.drawWidth * scale,
      sprite.drawHeight * scale,
    );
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
