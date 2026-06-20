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
  private _maxPayable: number;
  private _bidPrice: number;

  public constructor(id: number, maxPayable: number) {
    super(id);
    this._maxPayable = maxPayable;
    this._bidPrice = this.bid();
  }

  public get maxPayable(): number {
    return this._maxPayable;
  }

  public get bidPrice(): number {
    return this._bidPrice;
  }

  public bid(): number {
    this._bidPrice = this._maxPayable * Math.max(0, 1 - this._aggressiveness);
    return this._bidPrice;
  }
}

export class Supplier extends Individual {
  private _minSellable: number;
  private _askPrice: number;

  public constructor(id: number, minSellable: number) {
    super(id);
    this._minSellable = minSellable;
    this._askPrice = this.ask();
  }

  public get minSellable(): number {
    return this._minSellable;
  }

  public get askPrice(): number {
    return this._askPrice;
  }

  public ask(): number {
    this._askPrice = this._minSellable * (1 + this._aggressiveness);
    return this._askPrice;
  }

  public decideWhetherToSell(c: Consumer): "accept" | "tooLow" | "noGoods" {
    if (!this._dealt) {
      if (c.bidPrice >= this._askPrice) return "accept";
      return "tooLow";
    }
    return "noGoods";
  }
}
