import type { NodeInfo } from "./Individual";

const CONSUMER_COLOR = "#4c8bf5";
const PRODUCER_COLOR = "#de5246";
const CURSOR_OFFSET = 14;

export class BallTooltip {
  readonly #element: HTMLElement;
  #visible = false;

  public constructor() {
    const element = document.createElement("div");
    element.className = "ball-tooltip";
    element.style.display = "none";
    document.body.appendChild(element);
    this.#element = element;
  }

  public show(clientX: number, clientY: number, html: string): void {
    this.#element.innerHTML = html;
    this.#element.style.display = "block";
    this.#visible = true;
    this.move(clientX, clientY);
  }

  public move(clientX: number, clientY: number): void {
    if (!this.#visible) return;
    const width = this.#element.offsetWidth;
    const height = this.#element.offsetHeight;
    let left = clientX + CURSOR_OFFSET;
    let top = clientY + CURSOR_OFFSET;
    if (left + width > window.innerWidth) left = clientX - CURSOR_OFFSET - width;
    if (top + height > window.innerHeight) top = clientY - CURSOR_OFFSET - height;
    this.#element.style.left = `${Math.max(0, left)}px`;
    this.#element.style.top = `${Math.max(0, top)}px`;
  }

  public hide(): void {
    if (!this.#visible) return;
    this.#visible = false;
    this.#element.style.display = "none";
  }
}

export function formatNodeTooltip(info: NodeInfo): string {
  if (info.role === "consumer") {
    return buildTooltip(CONSUMER_COLOR, `Consumer #${info.id}`, [
      ["Max payable", info.maxPayable.toFixed(1)],
      ["Bid price", info.bidPrice.toFixed(1)],
      ["Status", info.active ? "Shopping" : "Satisfied"],
    ]);
  }
  return buildTooltip(PRODUCER_COLOR, `Producer #${info.id}`, [
    ["Min sellable", info.minSellable.toFixed(1)],
    ["Ask price", info.askPrice.toFixed(1)],
    ["Status", info.active ? "Selling" : "Sold out"],
  ]);
}

function buildTooltip(color: string, title: string, rows: [string, string][]): string {
  const marker = `<span class="ball-tooltip__marker" style="background:${color}"></span>`;
  const body = rows
    .map(
      ([label, value]) =>
        `<div class="ball-tooltip__row">` +
        `<span class="ball-tooltip__label">${label}</span>` +
        `<span class="ball-tooltip__value">${value}</span>` +
        `</div>`,
    )
    .join("");
  return `<div class="ball-tooltip__title">${marker}${title}</div>${body}`;
}
