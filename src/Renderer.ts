import type { Deal, MatchPhase } from "./Market";
import { MathUtils } from "./MathUtils";

const NODE_SIZE = 20;
const NODE_RADIUS = NODE_SIZE / 2;
const CONSUMER_COLOR = "#4C8BF5";
const SUPPLIER_COLOR = "#DE5246";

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

  public constructor(canvas: HTMLCanvasElement) {
    const context = canvas.getContext("2d");
    if (context === null) throw new Error("2D canvas context unavailable");
    this.#canvas = canvas;
    this.#context = context;
    this.#width = 0;
    this.#height = 0;
    this.#consumerNodes = [];
    this.#supplierNodes = [];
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
    this.#drawNodes(this.#supplierNodes, SUPPLIER_COLOR, now);
    this.#drawNodes(this.#consumerNodes, CONSUMER_COLOR, now);
  }

  #drawNodes(nodes: NodeView[], color: string, now: number): void {
    this.#context.fillStyle = color;
    for (const n of nodes) {
      const p =
        n.durationMs <= 0 ? 1 : MathUtils.clamp((now - n.startMs) / n.durationMs, 0, 1);
      const e = easeInOutQuad(p);
      n.x = n.fromX + (n.toX - n.fromX) * e;
      n.y = n.fromY + (n.toY - n.fromY) * e;
      this.#context.beginPath();
      this.#context.arc(n.x, n.y, NODE_RADIUS, 0, Math.PI * 2);
      this.#context.fill();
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
