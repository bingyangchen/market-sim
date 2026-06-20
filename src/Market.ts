import { Consumer, Supplier } from "./Individual";
import { MathUtils } from "./MathUtils";

const OPENING_MARGIN = 0.4;
const MIN_PRICE = 1;

export type Role = "consumer" | "supplier";

export interface ConsumerInfo {
  role: "consumer";
  id: number;
  maxPayable: number;
  bidPrice: number;
  active: boolean;
}

export interface SupplierInfo {
  role: "supplier";
  id: number;
  minSellable: number;
  askPrice: number;
  active: boolean;
}

export type NodeInfo = ConsumerInfo | SupplierInfo;

export interface CurvePoint {
  quantity: number;
  bid: number;
  ask: number;
  maxPayable: number;
  minSellable: number;
}

export interface TradeOutcome {
  dealt: boolean;
  price: number;
  consumerSurplus: number;
  producerSurplus: number;
}

const NO_DEAL: TradeOutcome = {
  dealt: false,
  price: 0,
  consumerSurplus: 0,
  producerSurplus: 0,
};

export class Market {
  readonly #equilibrium: number;
  #consumers: Consumer[];
  #suppliers: Supplier[];
  #now = 0;
  #referencePrice: number;

  public constructor(initialEquilibrium: number) {
    this.#equilibrium = initialEquilibrium;
    this.#referencePrice = initialEquilibrium;
    this.#consumers = [];
    this.#suppliers = [];
  }

  public setPopulation(consumerCount: number, supplierCount: number): void {
    while (this.#consumers.length < consumerCount) {
      const consumer = new Consumer(this.#consumers.length, this.#generatePrice());
      this.#enterConsumer(consumer);
      this.#consumers.push(consumer);
    }
    this.#consumers.length = consumerCount;
    while (this.#suppliers.length < supplierCount) {
      const supplier = new Supplier(this.#suppliers.length, this.#generatePrice());
      this.#enterSupplier(supplier);
      this.#suppliers.push(supplier);
    }
    this.#suppliers.length = supplierCount;
  }

  public tick(now: number, referencePrice: number): void {
    this.#now = now;
    this.#referencePrice = referencePrice;
    for (const consumer of this.#consumers) {
      if (consumer.active) consumer.updateOffer(now);
    }
    for (const supplier of this.#suppliers) {
      if (supplier.active) supplier.updateOffer(now);
    }
  }

  public isConsumerActive(id: number): boolean {
    return id >= 0 && id < this.#consumers.length && this.#consumers[id].active;
  }

  public isSupplierActive(id: number): boolean {
    return id >= 0 && id < this.#suppliers.length && this.#suppliers[id].active;
  }

  public attemptTrade(consumerId: number, supplierId: number): TradeOutcome {
    const consumer = this.#consumers[consumerId];
    const supplier = this.#suppliers[supplierId];
    if (consumer === undefined || supplier === undefined) return NO_DEAL;

    if (consumer.bidPrice < supplier.askPrice) return NO_DEAL;

    const price = (consumer.bidPrice + supplier.askPrice) / 2;
    const outcome: TradeOutcome = {
      dealt: true,
      price,
      consumerSurplus: consumer.maxPayable - price,
      producerSurplus: price - supplier.minSellable,
    };
    consumer.leaveMarket();
    supplier.leaveMarket();
    return outcome;
  }

  public replenishConsumer(id: number): void {
    const consumer = this.#consumers[id];
    if (consumer !== undefined) this.#enterConsumer(consumer);
  }

  public replenishSupplier(id: number): void {
    const supplier = this.#suppliers[id];
    if (supplier !== undefined) this.#enterSupplier(supplier);
  }

  public describe(role: Role, id: number): NodeInfo | null {
    if (role === "consumer") {
      const consumer = this.#consumers[id];
      if (consumer === undefined) return null;
      return {
        role,
        id,
        maxPayable: consumer.maxPayable,
        bidPrice: consumer.bidPrice,
        active: consumer.active,
      };
    }
    const supplier = this.#suppliers[id];
    if (supplier === undefined) return null;
    return {
      role,
      id,
      minSellable: supplier.minSellable,
      askPrice: supplier.askPrice,
      active: supplier.active,
    };
  }

  public curveData(): CurvePoint[] {
    const activeConsumers = this.#consumers.filter((c) => c.active);
    const activeSuppliers = this.#suppliers.filter((s) => s.active);
    const bids = activeConsumers.map((c) => c.bidPrice).sort((a, b) => b - a);
    const asks = activeSuppliers.map((s) => s.askPrice).sort((a, b) => a - b);
    const payables = activeConsumers.map((c) => c.maxPayable).sort((a, b) => b - a);
    const sellables = activeSuppliers.map((s) => s.minSellable).sort((a, b) => a - b);
    const at = (values: number[], index: number): number =>
      values[Math.min(index, values.length - 1)];
    const points: CurvePoint[] = [];
    const quantityCount = Math.max(bids.length, asks.length);
    for (let quantity = 0; quantity < quantityCount; quantity++) {
      points.push({
        quantity,
        bid: at(bids, quantity),
        ask: at(asks, quantity),
        maxPayable: at(payables, quantity),
        minSellable: at(sellables, quantity),
      });
    }
    return points;
  }

  #enterConsumer(consumer: Consumer): void {
    const opening = MathUtils.clamp(
      this.#referencePrice * (1 - OPENING_MARGIN),
      MIN_PRICE,
      consumer.maxPayable,
    );
    consumer.enterMarket(this.#now, opening);
  }

  #enterSupplier(supplier: Supplier): void {
    const opening = MathUtils.clamp(
      this.#referencePrice * (1 + OPENING_MARGIN),
      supplier.minSellable,
      this.#equilibrium * 2,
    );
    supplier.enterMarket(this.#now, opening);
  }

  #generatePrice(): number {
    return Math.min(
      this.#equilibrium * 2,
      Math.max(1, MathUtils.normalSample(this.#equilibrium, this.#equilibrium / 2)),
    );
  }
}
