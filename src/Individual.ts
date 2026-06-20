import { MathUtils } from "./MathUtils";

export abstract class Individual {
  public readonly id: number;
  public active = true;
  protected aggressiveness: number;

  public constructor(id: number) {
    this.id = id;
    this.aggressiveness = MathUtils.oneTailNormalSample(0, 0.25, "right");
  }

  public onDeal(): void {
    this.aggressiveness = Math.max(0.05, this.aggressiveness * 1.1);
    this.active = false;
    this.reprice();
  }

  public onFailedEncounter(): void {
    this.aggressiveness *= 0.9;
    this.reprice();
  }

  public replenish(): void {
    this.active = true;
    this.reprice();
  }

  protected abstract reprice(): void;
}

export class Consumer extends Individual {
  readonly #maxPayable: number;
  #bidPrice = 0;

  public constructor(id: number, maxPayable: number) {
    super(id);
    this.#maxPayable = maxPayable;
    this.reprice();
  }

  public get maxPayable(): number {
    return this.#maxPayable;
  }

  public get bidPrice(): number {
    return this.#bidPrice;
  }

  protected reprice(): void {
    this.#bidPrice = this.#maxPayable * Math.max(0, 1 - this.aggressiveness);
  }
}

export class Supplier extends Individual {
  readonly #minSellable: number;
  #askPrice = 0;

  public constructor(id: number, minSellable: number) {
    super(id);
    this.#minSellable = minSellable;
    this.reprice();
  }

  public get minSellable(): number {
    return this.#minSellable;
  }

  public get askPrice(): number {
    return this.#askPrice;
  }

  protected reprice(): void {
    this.#askPrice = this.#minSellable * (1 + this.aggressiveness);
  }
}
