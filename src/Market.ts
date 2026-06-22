import { Consumer, type NodeInfo, Producer, type Role } from "./Individual";
import { MathUtils } from "./MathUtils";

export interface CurvePoint {
  quantity: number;
  bid: number | null;
  ask: number | null;
  maxPayable: number | null;
  minSellable: number | null;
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

export interface Population {
  consumers: readonly Consumer[];
  producers: readonly Producer[];
}

export class Market {
  readonly #averageConsumerValue: number;
  readonly #averageProducerCost: number;
  #consumers: Consumer[];
  #producers: Producer[];
  #now = 0;
  #equilibriumPrice: number;

  public constructor(averageConsumerValue: number, averageProducerCost: number) {
    this.#averageConsumerValue = averageConsumerValue;
    this.#averageProducerCost = averageProducerCost;
    this.#equilibriumPrice = Market.theoreticalEquilibrium(
      averageConsumerValue,
      averageProducerCost,
    );
    this.#consumers = [];
    this.#producers = [];
  }

  public static theoreticalEquilibrium(
    averageConsumerValue: number,
    averageProducerCost: number,
  ): number {
    return (
      (2 * averageConsumerValue * averageProducerCost) /
      (averageConsumerValue + averageProducerCost)
    );
  }

  public setPopulation(consumerCount: number, producerCount: number): Population {
    while (this.#consumers.length < consumerCount) {
      const consumer = new Consumer(this.#consumers.length, this.#averageConsumerValue);
      this.activateConsumer(consumer);
      this.#consumers.push(consumer);
    }
    this.#consumers.length = consumerCount;
    while (this.#producers.length < producerCount) {
      const producer = new Producer(this.#producers.length, this.#averageProducerCost);
      this.activateProducer(producer);
      this.#producers.push(producer);
    }
    this.#producers.length = producerCount;
    return { consumers: [...this.#consumers], producers: [...this.#producers] };
  }

  public tick(now: number, equilibriumPrice: number | null): void {
    this.#now = now;
    if (equilibriumPrice !== null) this.#equilibriumPrice = equilibriumPrice;
    for (const consumer of this.#consumers) {
      consumer.updateOffer(now, this.#equilibriumPrice);
    }
    for (const producer of this.#producers) {
      producer.updateOffer(now, this.#equilibriumPrice);
    }
  }

  public trade(consumer: Consumer, producer: Producer): TradeOutcome {
    if (consumer.bidPrice < producer.askPrice) return NO_DEAL;

    const bid = consumer.bidPrice;
    const ask = producer.askPrice;
    const spread = bid - ask;
    const price = MathUtils.clamp(
      MathUtils.normalSample(this.#equilibriumPrice, spread / 6),
      ask,
      bid,
    );
    return {
      dealt: true,
      price,
      consumerSurplus: consumer.maxPayable - price,
      producerSurplus: price - producer.minSellable,
    };
  }

  public describe(role: Role, id: number): NodeInfo | null {
    const individual = role === "consumer" ? this.#consumers[id] : this.#producers[id];
    return individual?.describe() ?? null;
  }

  public curveData(): CurvePoint[] {
    const bids = this.#consumers
      .filter((c) => c.active)
      .map((c) => c.bidPrice)
      .sort((a, b) => b - a);
    const asks = this.#producers
      .filter((s) => s.active)
      .map((s) => s.askPrice)
      .sort((a, b) => a - b);
    const payables = this.#consumers.map((c) => c.maxPayable).sort((a, b) => b - a);
    const sellables = this.#producers.map((s) => s.minSellable).sort((a, b) => a - b);
    const at = (values: number[], index: number): number | null =>
      index < values.length ? values[index] : null;
    const points: CurvePoint[] = [];
    const quantityCount = Math.max(
      bids.length,
      asks.length,
      payables.length,
      sellables.length,
    );
    for (let i = 0; i < quantityCount; i++) {
      points.push({
        quantity: i,
        bid: at(bids, i),
        ask: at(asks, i),
        maxPayable: at(payables, i),
        minSellable: at(sellables, i),
      });
    }
    return points;
  }

  public activateConsumer(consumer: Consumer): void {
    consumer.enterMarket(this.#now, this.#equilibriumPrice);
  }

  public activateProducer(producer: Producer): void {
    producer.enterMarket(this.#now, this.#equilibriumPrice);
  }
}
