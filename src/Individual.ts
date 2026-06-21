import { MathUtils } from "./MathUtils";

const CONCESSION_MS = 10000;
const OPENING_MARGIN = 0.4;

export type Role = "consumer" | "producer";

export interface ConsumerInfo {
  role: "consumer";
  id: number;
  maxPayable: number;
  bidPrice: number;
  active: boolean;
}

export interface ProducerInfo {
  role: "producer";
  id: number;
  minSellable: number;
  askPrice: number;
  active: boolean;
}

export type NodeInfo = ConsumerInfo | ProducerInfo;

export abstract class Individual {
  public active = true;
  protected offer = 0;
  #roundStart = 0;

  public readonly id: number;
  protected averageProducerCost: number;
  protected abstract readonly role: Role;

  public constructor(id: number, averageProducerCost: number) {
    this.id = id;
    this.averageProducerCost = averageProducerCost;
  }

  public enterMarket(now: number, marketPrice: number): void {
    this.active = true;
    this.#roundStart = now;
    this.offer = this.determineInitialOffer(marketPrice);
  }

  public leaveMarket(): void {
    this.active = false;
  }

  protected abstract determineInitialOffer(marketPrice: number): number;

  protected getConcessionProgress(now: number): number {
    return MathUtils.clamp((now - this.#roundStart) / CONCESSION_MS, 0, 1);
  }

  public abstract updateOffer(now: number, marketPrice: number): void;

  protected abstract get limit(): number;

  public abstract describe(): NodeInfo;

  protected generatePrice(): number {
    return MathUtils.clamp(
      MathUtils.normalSample(this.averageProducerCost, this.averageProducerCost / 2),
      1,
      this.averageProducerCost * 2,
    );
  }
}

export class Consumer extends Individual {
  protected readonly role = "consumer";
  readonly #maxPayable: number;

  public constructor(id: number, averageProducerCost: number, maxPayable?: number) {
    super(id, averageProducerCost);
    this.#maxPayable = maxPayable ?? this.generatePrice();
  }

  public get maxPayable(): number {
    return this.#maxPayable;
  }

  protected determineInitialOffer(marketPrice: number): number {
    return marketPrice * (1 - OPENING_MARGIN);
  }

  public updateOffer(now: number, marketPrice: number): void {
    if (!this.active) return;
    if (marketPrice >= this.#maxPayable) {
      this.offer = this.#maxPayable;
      return;
    }
    const progress = this.getConcessionProgress(now);
    this.offer = marketPrice + (this.#maxPayable - marketPrice) * progress;
  }

  public get bidPrice(): number {
    return this.offer;
  }

  protected get limit(): number {
    return this.#maxPayable;
  }

  public describe(): ConsumerInfo {
    return {
      role: this.role,
      id: this.id,
      maxPayable: this.maxPayable,
      bidPrice: this.bidPrice,
      active: this.active,
    };
  }
}

export class Producer extends Individual {
  protected readonly role = "producer";
  readonly #minSellable: number;

  public constructor(id: number, averageProducerCost: number, minSellable?: number) {
    super(id, averageProducerCost);
    this.#minSellable = minSellable ?? this.generatePrice();
  }

  public get minSellable(): number {
    return this.#minSellable;
  }

  protected determineInitialOffer(marketPrice: number): number {
    return marketPrice * (1 + OPENING_MARGIN);
  }

  public updateOffer(now: number, marketPrice: number): void {
    if (!this.active) return;
    if (marketPrice <= this.#minSellable) {
      this.offer = this.#minSellable;
      return;
    }
    const progress = this.getConcessionProgress(now);
    this.offer = marketPrice + (this.#minSellable - marketPrice) * progress;
  }

  public get askPrice(): number {
    return this.offer;
  }

  protected get limit(): number {
    return this.#minSellable;
  }

  public describe(): ProducerInfo {
    return {
      role: this.role,
      id: this.id,
      minSellable: this.minSellable,
      askPrice: this.askPrice,
      active: this.active,
    };
  }
}
