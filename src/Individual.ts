import { MathUtils } from "./MathUtils";

const CONCESSION_MS = 5000;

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
  public active = true;
  protected concessionMs = CONCESSION_MS;
  protected abstract readonly role: Role;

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

  public abstract describe(): NodeInfo;
}

export class Consumer extends Individual {
  protected readonly role = "consumer";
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
