import { Consumer, Producer } from "./Individual";
import { MathUtils } from "./MathUtils";

const OPENING_MARGIN = 0.4;
const MIN_PRICE = 1;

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

export class Market {
  readonly #averageProducerCost: number;
  #consumers: Consumer[];
  #producer: Producer[];
  #now = 0;
  #equilibriumPrice: number;

  public constructor(averageProducerCost: number) {
    this.#averageProducerCost = averageProducerCost;
    this.#equilibriumPrice = averageProducerCost;
    this.#consumers = [];
    this.#producer = [];
  }

  public setPopulation(consumerCount: number, producerCount: number): void {
    while (this.#consumers.length < consumerCount) {
      const consumer = new Consumer(this.#consumers.length, this.#generatePrice());
      this.#enterConsumer(consumer);
      this.#consumers.push(consumer);
    }
    this.#consumers.length = consumerCount;
    while (this.#producer.length < producerCount) {
      const producer = new Producer(this.#producer.length, this.#generatePrice());
      this.#enterProducer(producer);
      this.#producer.push(producer);
    }
    this.#producer.length = producerCount;
  }

  public tick(now: number, equilibriumPrice: number | null): void {
    this.#now = now;
    if (equilibriumPrice !== null) this.#equilibriumPrice = equilibriumPrice;
    for (const consumer of this.#consumers) {
      if (consumer.active) consumer.updateOffer(now);
    }
    for (const producer of this.#producer) {
      if (producer.active) producer.updateOffer(now);
    }
  }

  public isConsumerActive(id: number): boolean {
    return id >= 0 && id < this.#consumers.length && this.#consumers[id].active;
  }

  public isProducerActive(id: number): boolean {
    return id >= 0 && id < this.#producer.length && this.#producer[id].active;
  }

  public attemptTrade(consumerId: number, producerId: number): TradeOutcome {
    const consumer = this.#consumers[consumerId];
    const producer = this.#producer[producerId];
    if (consumer === undefined || producer === undefined) return NO_DEAL;

    if (consumer.bidPrice < producer.askPrice) return NO_DEAL;

    const price = (consumer.bidPrice + producer.askPrice) / 2;
    const outcome: TradeOutcome = {
      dealt: true,
      price,
      consumerSurplus: consumer.maxPayable - price,
      producerSurplus: price - producer.minSellable,
    };
    consumer.leaveMarket();
    producer.leaveMarket();
    return outcome;
  }

  public replenishConsumer(id: number): void {
    const consumer = this.#consumers[id];
    if (consumer !== undefined) this.#enterConsumer(consumer);
  }

  public replenishProducer(id: number): void {
    const producer = this.#producer[id];
    if (producer !== undefined) this.#enterProducer(producer);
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
    const producer = this.#producer[id];
    if (producer === undefined) return null;
    return {
      role,
      id,
      minSellable: producer.minSellable,
      askPrice: producer.askPrice,
      active: producer.active,
    };
  }

  public curveData(): CurvePoint[] {
    const activeConsumers = this.#consumers.filter((c) => c.active);
    const activeProducers = this.#producer.filter((s) => s.active);
    const bids = activeConsumers.map((c) => c.bidPrice).sort((a, b) => b - a);
    const asks = activeProducers.map((s) => s.askPrice).sort((a, b) => a - b);
    const payables = activeConsumers.map((c) => c.maxPayable).sort((a, b) => b - a);
    const sellables = activeProducers.map((s) => s.minSellable).sort((a, b) => a - b);
    const at = (values: number[], index: number): number | null =>
      index < values.length ? values[index] : null;
    const points: CurvePoint[] = [];
    const quantityCount = Math.max(bids.length, asks.length);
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

  #enterConsumer(consumer: Consumer): void {
    const opening = MathUtils.clamp(
      this.#equilibriumPrice * (1 - OPENING_MARGIN),
      MIN_PRICE,
      consumer.maxPayable,
    );
    consumer.enterMarket(this.#now, opening);
  }

  #enterProducer(producer: Producer): void {
    const opening = MathUtils.clamp(
      this.#equilibriumPrice * (1 + OPENING_MARGIN),
      producer.minSellable,
      this.#averageProducerCost * 2,
    );
    producer.enterMarket(this.#now, opening);
  }

  #generatePrice(): number {
    return MathUtils.clamp(
      MathUtils.normalSample(this.#averageProducerCost, this.#averageProducerCost / 2),
      MIN_PRICE,
      this.#averageProducerCost * 2,
    );
  }
}
