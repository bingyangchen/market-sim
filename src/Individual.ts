import { MathUtils } from "./MathUtils";

const CONCESSION_MS = 5000;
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
  public readonly id: number;
  protected averageProducerCost: number;
  public active = true;
  protected abstract readonly role: Role;

  #roundStart = 0;
  #initailOffer = 0;
  #offer = 0;

  public constructor(id: number, averageProducerCost: number) {
    this.id = id;
    this.averageProducerCost = averageProducerCost;
  }

  public enterMarket(now: number, marketPrice: number): void {
    this.active = true;
    this.#roundStart = now;
    this.#initailOffer = this.determineInitialOffer(marketPrice);
    this.#offer = this.#initailOffer;
  }

  public leaveMarket(): void {
    this.active = false;
  }

  protected abstract determineInitialOffer(marketPrice: number): number;

  public updateOffer(now: number): void {
    if (!this.active) return;
    const progress = MathUtils.clamp((now - this.#roundStart) / CONCESSION_MS, 0, 1);
    this.#offer = this.#initailOffer + (this.limit - this.#initailOffer) * progress;
  }

  protected get offer(): number {
    return this.#offer;
  }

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
    return MathUtils.clamp(marketPrice * (1 - OPENING_MARGIN), 1, this.#maxPayable);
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
    return MathUtils.clamp(
      marketPrice * (1 + OPENING_MARGIN),
      this.#minSellable,
      this.averageProducerCost * 2,
    );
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
