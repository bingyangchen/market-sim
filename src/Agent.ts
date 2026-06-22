import type { Individual } from "./Individual";
import type { Walker } from "./Walker";

const BLACKLIST_TTL_MS = 4000;
const DEAL_COOLDOWN_MS = 4000;

class TradeBlacklist {
  readonly #ttlMs: number;
  #entries = new Map<number, number>();

  public constructor(ttlMs: number) {
    this.#ttlMs = ttlMs;
  }

  public isBlocked(partnerId: number, now: number): boolean {
    const expiresAt = this.#entries.get(partnerId);
    if (expiresAt === undefined) return false;
    if (now >= expiresAt) {
      this.#entries.delete(partnerId);
      return false;
    }
    return true;
  }

  public add(partnerId: number, now: number): void {
    this.#pruneExpired(now);
    this.#entries.set(partnerId, now + this.#ttlMs);
  }

  #pruneExpired(now: number): void {
    for (const [partnerId, expiresAt] of this.#entries) {
      if (now >= expiresAt) this.#entries.delete(partnerId);
    }
  }
}

export class Agent<T extends Individual> {
  public readonly individual: T;
  public readonly walker: Walker;
  readonly #blacklist = new TradeBlacklist(BLACKLIST_TTL_MS);
  #reactivateAt = 0;

  public constructor(individual: T, walker: Walker) {
    this.individual = individual;
    this.walker = walker;
  }

  public isAvailable(): boolean {
    return this.individual.active && !this.walker.frozen;
  }

  public isBlockedFrom(partnerId: number, now: number): boolean {
    return this.#blacklist.isBlocked(partnerId, now);
  }

  public freeze(): void {
    this.walker.frozen = true;
  }

  public unfreeze(): void {
    this.walker.frozen = false;
  }

  public block(partnerId: number, now: number): void {
    this.#blacklist.add(partnerId, now);
  }

  public leaveMarket(now: number): void {
    this.individual.leaveMarket();
    this.#reactivateAt = now + DEAL_COOLDOWN_MS;
  }

  public reactivateIfNeeded(now: number): boolean {
    if (this.#reactivateAt === 0 || now < this.#reactivateAt) return false;
    this.#reactivateAt = 0;
    return true;
  }
}
