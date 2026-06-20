import type { MatchEvent, MatchPhase } from "./Market";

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
  private _canvas: HTMLCanvasElement;
  private _ctx: CanvasRenderingContext2D;
  private _w: number;
  private _h: number;
  private _consumerNodes: NodeView[];
  private _supplierNodes: NodeView[];

  public constructor(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext("2d");
    if (ctx === null) throw new Error("2D canvas context unavailable");
    this._canvas = canvas;
    this._ctx = ctx;
    this._w = 0;
    this._h = 0;
    this._consumerNodes = [];
    this._supplierNodes = [];
    this.resize();
    window.addEventListener("resize", () => this.resize());
  }

  public resize(): void {
    const dpr = window.devicePixelRatio || 1;
    this._w = this._canvas.clientWidth;
    this._h = this._canvas.clientHeight;
    this._canvas.width = Math.floor(this._w * dpr);
    this._canvas.height = Math.floor(this._h * dpr);
    this._ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  public setPopulation(consumerNum: number, supplierNum: number): void {
    if (this._w === 0 || this._h === 0) this.resize();
    this.resizeNodes(this._consumerNodes, consumerNum);
    this.resizeNodes(this._supplierNodes, supplierNum);
  }

  public scatterAll(now: number, duration: number): void {
    for (const n of this._consumerNodes) {
      this.setTarget(n, this.randomX(), this.randomY(), now, duration);
    }
    for (const n of this._supplierNodes) {
      this.setTarget(n, this.randomX(), this.randomY(), now, duration);
    }
  }

  public gatherToSuppliers(
    matches: MatchEvent[],
    phase: MatchPhase,
    now: number,
    duration: number,
  ): void {
    for (const m of matches) {
      if (m.phase !== phase) continue;
      const consumer = this._consumerNodes[m.consumerId];
      const supplier = this._supplierNodes[m.supplierId];
      if (consumer === undefined || supplier === undefined) continue;
      const tx = this.clampX(supplier.toX + (Math.random() * 3 - 1) * NODE_SIZE);
      const ty = this.clampY(supplier.toY + (Math.random() * 3 - 1) * NODE_SIZE);
      this.setTarget(consumer, tx, ty, now, duration);
    }
  }

  public sendHome(now: number, duration: number): void {
    const band = Math.max(0, this._h - NODE_SIZE) / 3;
    for (const n of this._supplierNodes) {
      this.setTarget(
        n,
        this.randomX(),
        NODE_RADIUS + Math.random() * band,
        now,
        duration,
      );
    }
    for (const n of this._consumerNodes) {
      this.setTarget(
        n,
        this.randomX(),
        NODE_RADIUS + band * 2 + Math.random() * band,
        now,
        duration,
      );
    }
  }

  public tick(now: number): void {
    this._ctx.clearRect(0, 0, this._w, this._h);
    this.drawNodes(this._supplierNodes, SUPPLIER_COLOR, now);
    this.drawNodes(this._consumerNodes, CONSUMER_COLOR, now);
  }

  private drawNodes(nodes: NodeView[], color: string, now: number): void {
    this._ctx.fillStyle = color;
    for (const n of nodes) {
      const p = n.durationMs <= 0 ? 1 : clamp((now - n.startMs) / n.durationMs, 0, 1);
      const e = easeInOutQuad(p);
      n.x = n.fromX + (n.toX - n.fromX) * e;
      n.y = n.fromY + (n.toY - n.fromY) * e;
      this._ctx.beginPath();
      this._ctx.arc(n.x, n.y, NODE_RADIUS, 0, Math.PI * 2);
      this._ctx.fill();
    }
  }

  private resizeNodes(nodes: NodeView[], count: number): void {
    while (nodes.length < count) nodes.push(this.makeNode());
    nodes.length = count;
  }

  private makeNode(): NodeView {
    const x = this.randomX();
    const y = this.randomY();
    return { x, y, fromX: x, fromY: y, toX: x, toY: y, startMs: 0, durationMs: 0 };
  }

  private setTarget(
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

  private randomX(): number {
    return NODE_RADIUS + Math.random() * Math.max(0, this._w - NODE_SIZE);
  }

  private randomY(): number {
    return NODE_RADIUS + Math.random() * Math.max(0, this._h - NODE_SIZE);
  }

  private clampX(v: number): number {
    return clamp(v, NODE_RADIUS, Math.max(NODE_RADIUS, this._w - NODE_RADIUS));
  }

  private clampY(v: number): number {
    return clamp(v, NODE_RADIUS, Math.max(NODE_RADIUS, this._h - NODE_RADIUS));
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function easeInOutQuad(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}
