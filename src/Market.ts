import { Consumer, Supplier } from "./Individual";
import { MathUtils } from "./MathUtils";

export type MatchPhase = 1 | 2;

export type Role = "consumer" | "supplier";

export interface ConsumerInfo {
  role: "consumer";
  id: number;
  maxPayable: number;
  bidPrice: number;
  dealt: boolean;
}

export interface SupplierInfo {
  role: "supplier";
  id: number;
  minSellable: number;
  askPrice: number;
  dealt: boolean;
}

export type NodeInfo = ConsumerInfo | SupplierInfo;

export interface Deal {
  consumerId: number;
  supplierId: number;
  phase: MatchPhase;
  price: number;
}

export interface CurvePoint {
  quantity: number;
  bid: number;
  ask: number;
  maxPayable: number;
  minSellable: number;
}

export interface DayResult {
  deals: Deal[];
  consumerSurplus: number;
  producerSurplus: number;
  curveData: CurvePoint[];
}

interface DayAccumulator {
  deals: Deal[];
  consumerSurplus: number;
  producerSurplus: number;
}

export class Market {
  readonly #equilibrium: number;
  #consumers: Consumer[];
  #suppliers: Supplier[];

  public constructor(initialEquilibrium: number) {
    this.#equilibrium = initialEquilibrium;
    this.#consumers = [];
    this.#suppliers = [];
  }

  public setPopulation(consumerCount: number, supplierCount: number): void {
    while (this.#consumers.length < consumerCount) {
      this.#consumers.push(new Consumer(this.#consumers.length, this.#generatePrice()));
    }
    this.#consumers.length = consumerCount;
    while (this.#suppliers.length < supplierCount) {
      this.#suppliers.push(new Supplier(this.#suppliers.length, this.#generatePrice()));
    }
    this.#suppliers.length = supplierCount;
  }

  public describe(role: Role, id: number): NodeInfo | null {
    if (role === "consumer") {
      if (id < 0 || id >= this.#consumers.length) return null;
      const consumer = this.#consumers[id];
      return {
        role,
        id,
        maxPayable: consumer.maxPayable,
        bidPrice: consumer.bidPrice,
        dealt: consumer.dealt,
      };
    }
    if (id < 0 || id >= this.#suppliers.length) return null;
    const supplier = this.#suppliers[id];
    return {
      role,
      id,
      minSellable: supplier.minSellable,
      askPrice: supplier.askPrice,
      dealt: supplier.dealt,
    };
  }

  public step(): DayResult {
    for (const consumer of this.#consumers) consumer.dealt = false;
    for (const supplier of this.#suppliers) supplier.dealt = false;

    const curveData = this.#buildCurveData();
    const acc: DayAccumulator = { deals: [], consumerSurplus: 0, producerSurplus: 0 };

    // Phase 1: match every consumer against every supplier.
    this.#match(1, this.#consumers, this.#suppliers, acc);

    // Phase 2: leftovers get one more try against other leftovers.
    const undealtConsumers = this.#consumers.filter((consumer) => !consumer.dealt);
    const undealtSuppliers = this.#suppliers.filter((supplier) => !supplier.dealt);
    this.#match(2, undealtConsumers, undealtSuppliers, acc);

    // Learning: deals raise aggressiveness, misses lower it.
    this.#consumers.forEach((consumer) => {
      if (!consumer.dealt) consumer.failedToDeal();
    });
    this.#suppliers.forEach((supplier) => {
      if (!supplier.dealt) supplier.failedToDeal();
    });

    // Re-price for the next day using the updated aggressiveness.
    this.#consumers.forEach((consumer) => consumer.bid());
    this.#suppliers.forEach((supplier) => supplier.ask());

    return {
      deals: acc.deals,
      consumerSurplus: acc.consumerSurplus,
      producerSurplus: acc.producerSurplus,
      curveData,
    };
  }

  #generatePrice(): number {
    return Math.min(
      this.#equilibrium * 2,
      Math.max(1, MathUtils.normalSample(this.#equilibrium, this.#equilibrium / 2)),
    );
  }

  #match(
    phase: MatchPhase,
    consumers: readonly Consumer[],
    suppliers: readonly Supplier[],
    acc: DayAccumulator,
  ): void {
    const shuffledConsumers = MathUtils.shuffleArray([...consumers]);
    const availableSuppliers = MathUtils.shuffleArray([...suppliers]);

    for (const consumer of shuffledConsumers) {
      const supplierIndex = availableSuppliers.findIndex(
        (supplier) => consumer.bidPrice >= supplier.askPrice,
      );
      if (supplierIndex === -1) continue;

      const [supplier] = availableSuppliers.splice(supplierIndex, 1);
      consumer.deal();
      supplier.deal();
      const price = (consumer.bidPrice + supplier.askPrice) / 2;
      acc.deals.push({
        consumerId: consumer.id,
        supplierId: supplier.id,
        phase,
        price,
      });
      acc.consumerSurplus += consumer.maxPayable - price;
      acc.producerSurplus += price - supplier.minSellable;
    }
  }

  #buildCurveData(): CurvePoint[] {
    const bids = this.#consumers.map((c) => c.bidPrice).sort((a, b) => b - a);
    const asks = this.#suppliers.map((s) => s.askPrice).sort((a, b) => a - b);
    const payables = this.#consumers.map((c) => c.maxPayable).sort((a, b) => b - a);
    const sellables = this.#suppliers.map((s) => s.minSellable).sort((a, b) => a - b);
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
}
