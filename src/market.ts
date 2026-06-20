import { Consumer, Supplier } from "./individual.js";
import { MathUtils } from "./myMath.js";

export type MatchPhase = 1 | 2;

export interface MatchEvent {
  consumerId: number;
  supplierId: number;
  phase: MatchPhase;
  dealt: boolean;
}

export interface DayResult {
  matches: MatchEvent[];
  dealPrices: number[];
  consumerSurplus: number;
  producerSurplus: number;
  curveData: (number[] | string[])[];
}

interface DayAccumulator {
  matches: MatchEvent[];
  dealPrices: number[];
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

  private generatePrice(): number {
    return Math.min(
      this.#equilibrium * 2,
      Math.max(1, MathUtils.normalSample(this.#equilibrium, this.#equilibrium / 2)),
    );
  }

  public setPopulation(consumerNum: number, supplierNum: number): void {
    while (this.#consumers.length < consumerNum) {
      const payable = this.generatePrice();
      this.#consumers.push(new Consumer(this.#consumers.length, payable));
    }
    this.#consumers.length = consumerNum;
    while (this.#suppliers.length < supplierNum) {
      const sellable = this.generatePrice();
      this.#suppliers.push(new Supplier(this.#suppliers.length, sellable));
    }
    this.#suppliers.length = supplierNum;
  }

  public step(): DayResult {
    for (const c of this.#consumers) c.dealt = false;
    for (const s of this.#suppliers) s.dealt = false;

    const curveData = this.buildCurveData();
    const acc: DayAccumulator = {
      matches: [],
      dealPrices: [],
      consumerSurplus: 0,
      producerSurplus: 0,
    };

    // Phase 1: match every consumer against every supplier.
    this.match(1, this.#consumers, this.#suppliers, acc);

    // Phase 2: leftovers get one more try against other leftovers.
    const undealtConsumers = this.#consumers.filter((c) => !c.dealt);
    const undealtSuppliers = this.#suppliers.filter((s) => !s.dealt);
    this.match(2, undealtConsumers, undealtSuppliers, acc);

    // Learning: deals raise aggressiveness, misses lower it.
    for (const c of this.#consumers) if (!c.dealt) c.failedToDeal();
    for (const s of this.#suppliers) if (!s.dealt) s.failedToDeal();

    // Re-price for the next day using the updated aggressiveness.
    for (const c of this.#consumers) c.bid();
    for (const s of this.#suppliers) s.ask();

    return {
      matches: acc.matches,
      dealPrices: acc.dealPrices,
      consumerSurplus: acc.consumerSurplus,
      producerSurplus: acc.producerSurplus,
      curveData,
    };
  }

  private match(
    phase: MatchPhase,
    consumers: readonly Consumer[],
    suppliers: readonly Supplier[],
    acc: DayAccumulator,
  ): void {
    const shuffledConsumers = MathUtils.suffleArray([...consumers]);
    const shuffledSuppliers = MathUtils.suffleArray([...suppliers]);
    const available = [...shuffledSuppliers];

    for (let i = 0; i < shuffledConsumers.length; i++) {
      const consumer = shuffledConsumers[i];
      let supplierFound: Supplier | undefined;

      for (let j = 0; j < available.length; j++) {
        if (consumer.bidPrice >= available[j].askPrice) {
          supplierFound = available[j];
          available.splice(j, 1);
          break;
        }
      }
      // No acceptable supplier: still walk toward someone (no deal expected).
      if (supplierFound === undefined && shuffledSuppliers.length > 0) {
        supplierFound = shuffledSuppliers[i % shuffledSuppliers.length];
      }
      if (supplierFound === undefined) continue;

      let dealt = false;
      if (supplierFound.decideWhetherToSell(consumer) === "accept") {
        consumer.deal();
        supplierFound.deal();
        const dealPrice = (consumer.bidPrice + supplierFound.askPrice) / 2;
        acc.dealPrices.push(dealPrice);
        acc.consumerSurplus += consumer.maxPayable - dealPrice;
        acc.producerSurplus += dealPrice - supplierFound.minSellable;
        dealt = true;
      }
      acc.matches.push({
        consumerId: consumer.id,
        supplierId: supplierFound.id,
        phase,
        dealt,
      });
    }
  }

  private buildCurveData(): (number[] | string[])[] {
    const bids = this.#consumers.map((c) => c.bidPrice).sort((a, b) => b - a);
    const asks = this.#suppliers.map((s) => s.askPrice).sort((a, b) => a - b);
    const payables = this.#consumers.map((c) => c.maxPayable).sort((a, b) => b - a);
    const sellables = this.#suppliers.map((s) => s.minSellable).sort((a, b) => a - b);
    const rows: (number[] | string[])[] = [["Q", "d", "s", "D", "S"]];
    const maxLoop = Math.max(bids.length, asks.length);
    for (let q = 0; q < maxLoop; q++) {
      const pd = q < bids.length ? bids[q] : bids[bids.length - 1];
      const payable = q < payables.length ? payables[q] : payables[payables.length - 1];
      const ps = q < asks.length ? asks[q] : asks[asks.length - 1];
      const sellable =
        q < sellables.length ? sellables[q] : sellables[sellables.length - 1];
      rows.push([q, pd, ps, payable, sellable]);
    }
    return rows;
  }
}
