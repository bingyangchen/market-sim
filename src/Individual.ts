import { MathUtils } from "./MathUtils";

export abstract class Individual {
  public readonly id: number;
  public dealt = false;
  protected aggressiveness: number;

  public constructor(id: number) {
    this.id = id;
    this.aggressiveness = MathUtils.oneTailNormalSample(0, 0.25, "right");
  }

  public deal(): void {
    this.dealt = true;
    this.aggressiveness = Math.max(0.05, this.aggressiveness * 1.1);
  }

  public failedToDeal(): void {
    this.aggressiveness *= 0.9;
  }
}

export class Consumer extends Individual {
  readonly #maxPayable: number;
  #bidPrice = 0;

  public constructor(id: number, maxPayable: number) {
    super(id);
    this.#maxPayable = maxPayable;
    this.bid();
  }

  public get maxPayable(): number {
    return this.#maxPayable;
  }

  public get bidPrice(): number {
    return this.#bidPrice;
  }

  public bid(): void {
    this.#bidPrice = this.#maxPayable * Math.max(0, 1 - this.aggressiveness);
  }
}

export class Supplier extends Individual {
  readonly #minSellable: number;
  #askPrice = 0;

  public constructor(id: number, minSellable: number) {
    super(id);
    this.#minSellable = minSellable;
    this.ask();
  }

  public get minSellable(): number {
    return this.#minSellable;
  }

  public get askPrice(): number {
    return this.#askPrice;
  }

  public ask(): void {
    this.#askPrice = this.#minSellable * (1 + this.aggressiveness);
  }
}
