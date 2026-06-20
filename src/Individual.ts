import { MathUtils } from "./MathUtils";

export abstract class Individual {
  public readonly id: number;
  protected _aggressiveness: number;
  protected _dealt: boolean;

  public constructor(id: number) {
    this.id = id;
    this._aggressiveness = MathUtils.oneTailNormalSample(0, 0.25, "right");
    this._dealt = false;
  }

  public get aggressiveness(): number {
    return this._aggressiveness;
  }

  public get dealt(): boolean {
    return this._dealt;
  }

  public set dealt(b: boolean) {
    this._dealt = b;
  }

  public deal(): void {
    this._dealt = true;
    this._aggressiveness = Math.max(0.05, this._aggressiveness * 1.1);
  }

  public failedToDeal(): void {
    this._aggressiveness *= 0.9;
  }
}

export class Consumer extends Individual {
  #maxPayable: number;
  #bidPrice: number;

  public constructor(id: number, maxPayable: number) {
    super(id);
    this.#maxPayable = maxPayable;
    this.#bidPrice = this.bid();
  }

  public get maxPayable(): number {
    return this.#maxPayable;
  }

  public get bidPrice(): number {
    return this.#bidPrice;
  }

  public bid(): number {
    this.#bidPrice = this.#maxPayable * Math.max(0, 1 - this._aggressiveness);
    return this.#bidPrice;
  }
}

export class Supplier extends Individual {
  #minSellable: number;
  #askPrice: number;

  public constructor(id: number, minSellable: number) {
    super(id);
    this.#minSellable = minSellable;
    this.#askPrice = this.ask();
  }

  public get minSellable(): number {
    return this.#minSellable;
  }

  public get askPrice(): number {
    return this.#askPrice;
  }

  public ask(): number {
    this.#askPrice = this.#minSellable * (1 + this._aggressiveness);
    return this.#askPrice;
  }
}
