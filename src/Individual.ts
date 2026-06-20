import { MathUtils } from "./MathUtils";

const CONCESSION_MS = 5000;

export abstract class Individual {
  public readonly id: number;
  public active = true;
  protected concessionMs = CONCESSION_MS;
  #roundStart = 0;
  #opening = 0;
  #offer = 0;

  public constructor(id: number) {
    this.id = id;
  }

  public enterMarket(now: number, opening: number): void {
    this.active = true;
    this.#roundStart = now;
    this.#opening = opening;
    this.#offer = opening;
  }

  public leaveMarket(): void {
    this.active = false;
  }

  public updateOffer(now: number): void {
    const progress = MathUtils.clamp(
      (now - this.#roundStart) / this.concessionMs,
      0,
      1,
    );
    this.#offer = this.#opening + (this.reservation - this.#opening) * progress;
  }

  protected get offer(): number {
    return this.#offer;
  }

  protected abstract get reservation(): number;
}

export class Consumer extends Individual {
  readonly #maxPayable: number;

  public constructor(id: number, maxPayable: number) {
    super(id);
    this.#maxPayable = maxPayable;
  }

  public get maxPayable(): number {
    return this.#maxPayable;
  }

  public get bidPrice(): number {
    return this.offer;
  }

  protected get reservation(): number {
    return this.#maxPayable;
  }
}

export class Supplier extends Individual {
  readonly #minSellable: number;

  public constructor(id: number, minSellable: number) {
    super(id);
    this.#minSellable = minSellable;
  }

  public get minSellable(): number {
    return this.#minSellable;
  }

  public get askPrice(): number {
    return this.offer;
  }

  protected get reservation(): number {
    return this.#minSellable;
  }
}
