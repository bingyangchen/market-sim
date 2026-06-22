# MarketSim

[![Deploy](https://github.com/bingyangchen/market-sim/actions/workflows/deploy.yml/badge.svg?branch=main)](https://github.com/bingyangchen/market-sim/actions/workflows/deploy.yml)

A real-time, agent-based simulation of a **decentralized market**. Buyers and
sellers wander on a canvas, bump into each other at random, and strike bilateral
deals. You watch a price emerge over time and compare consumer vs. producer
surplus as you change how many buyers and sellers are in the market.

> **What this is (and isn't).** This is a **search-and-bargaining** market:
> agents meet randomly and settle on a price drawn around the prevailing market
> price. It is **not** Walrasian market clearing or perfect competition. The
> "Market Equilibrium" chart plots the *realized median transaction price*, and
> the dashed line on it is the *theoretical competitive equilibrium* `P*` shown
> only as a benchmark — the two need not coincide. See [Caveats](#caveats).

## Mechanism

### 1. Agents and reservation values

* Each **consumer** draws a **max willingness to pay** (WTP, `maxPayable`) from a
  normal distribution centered on `AVERAGE_CONSUMER_VALUE`.
* Each **producer** draws a **min willingness to sell** (WTA, `minSellable`) from
  a normal distribution centered on `AVERAGE_PRODUCER_COST`.
* **Buyers' values and sellers' costs come from *different* distributions** with
  `AVERAGE_CONSUMER_VALUE > AVERAGE_PRODUCER_COST`. That gap is the **wedge** that
  creates gains from trade. Each role's spread is proportional to its own mean
  (`σ = mean / 2`), and draws are clamped to stay positive. Reservation values
  are fixed for the lifetime of an agent.
* Sorting these reservation values yields the **latent demand curve** (WTP, high
  to low) and **latent supply curve** (WTA, low to high). Where they cross is the
  competitive equilibrium `(P*, Q*)`.

  With the proportional-spread convention above and equal agent counts, the
  schedules cross at the **harmonic mean** of the two means:

  ```
  P* = 2 · μ_value · μ_cost / (μ_value + μ_cost)
  ```

### 2. Offers and concession

* On entering the market an agent posts an **aggressive opening offer** relative
  to the current market price (`OPENING_MARGIN`): a buyer bids *below* it, a
  seller asks *above* it.
* Over `CONCESSION_MS` it **concedes linearly toward its own reservation value**:
  an unmatched buyer raises its bid toward its WTP; an unmatched seller lowers its
  ask toward its WTA. A buyer never bids above its WTP; a seller never asks below
  its WTA.
* "Market price" here is the **running median of recent transaction prices**
  (seeded at the theoretical `P*`). Note this makes offers *self-referential*:
  agents anchor to a price that is itself produced by past deals.

### 3. Matching and pricing

* Agents move randomly. When a buyer and a seller come within `ENCOUNTER_RADIUS`,
  they pair up and freeze briefly.
* A deal happens **iff `bid ≥ ask`**. Because that condition reduces to
  `WTP ≥ WTA`, only mutually beneficial trades ever execute. The transaction
  price is **drawn toward the prevailing market price**, not the pair's own
  midpoint: it is a sample from a normal distribution centered on the current
  market price (the running median of recent deals, seeded at `P*`) with standard
  deviation `spread / 6` (where `spread = bid − ask`), then **clamped to
  `[ask, bid]`**. The clamp enforces individual rationality — neither side ever
  transacts past its reservation value — and when the market price sits outside
  `[ask, bid]` the price pins to the nearer offer. This **anchors every deal to a
  single market-wide price** (tightening price convergence) and lets wider-apart
  pairs scatter more, rather than splitting each pair's surplus down the middle.
* After a **successful** deal both parties leave the market for a cooldown
  (`DEAL_COOLDOWN_MS`), then re-enter with fresh offers. After a **failed**
  meeting each party blacklists the other (entries expire after
  `BLACKLIST_TTL_MS`) and keeps searching with everyone else.
* Because matching is random and time-limited, **not every feasible trade is
  realized.**

### 4. Read-outs

* **Market Equilibrium** — the median transaction price over time (solid line),
  with a dashed reference line at the theoretical competitive equilibrium `P*`.
  The gap between the two is the combined effect of search frictions and the
  market-anchored (rather than competitive) pricing rule.
* **Surplus** — consumer surplus `Σ(WTP − price)` and producer surplus
  `Σ(price − WTA)` summed over deals in a recent time window.
* **Curve** — the live `bid`/`ask` offers (solid) together with the latent
  `WTP`/`WTA` reservation schedules (dashed). The crossing of the dashed lines is
  `(P*, Q*)`.

## What to try

* **Change the buyer/seller mix.** The **scarcer side tends to capture more
  surplus**. Be precise about *why* in this model, though: same-side agents never
  bid against one another, so this is **not** textbook price competition. The
  crowded side waits longer to find a partner, concedes further toward its
  reservation value, and therefore accepts worse prices. It is a
  **search-congestion** effect, not a competitive scarcity rent at a common
  clearing price.
* **Compare realized quantity to the dashed crossing.** Realized `Q` falls short
  of `Q*` because random meeting plus limited search time leaves some feasible
  trades unmatched.

## Caveats

* This is a **decentralized search market** where each bilateral deal price is
  drawn around the prevailing market price and clamped to the pair's `[ask, bid]`
  band — not Walrasian clearing, not perfect competition, not a double auction,
  and **not** within-pair split-the-difference bargaining.
* The "Market Equilibrium" series is a **realized median price**, not a
  market-clearing price, and it is **self-referential**: agents anchor their
  offers to it, and each transaction price is itself drawn around it.
* Concession is a **mechanical, time-based heuristic** within a single market
  visit. There is **no cross-round learning** and no rational/Bayesian updating.

## Development

```bash
npm install      # install dependencies
npm run dev      # start the Vite dev server
npm run build    # type-check and produce a production build
npm run typecheck
npm run lint
npm run format
```
