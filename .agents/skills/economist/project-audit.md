# Market-Sim: Project Audit Checklist

Use this file **only after** establishing the academic benchmark in `SKILL.md`. It maps what this codebase implements so you can compare it to standard theory—not to define what economics is.

## How to Use

For each row: state the **academic standard**, read the **project behavior**, assign a **verdict**, and recommend a **correction** if not Standard.

Verdicts:

- **Standard** — consistent with textbook/literature usage
- **Stylized** — simplified but acceptable if labeled explicitly to users
- **Problematic** — misleading or incorrect relative to academic norms; propose a fix

---

## Agents and Preferences

| Topic | Academic standard | Project (`Individual.ts`) | Audit notes |
|-------|-------------------|---------------------------|-------------|
| Demand unit | Downward-sloping demand; reservation value v | `maxPayable` fixed per consumer | Verify fixed vs. shifting demand is intentional |
| Supply unit | Upward-sloping supply; reservation cost c | `minSellable` fixed per producer | Same |
| Valuation draw | Distinct value vs. cost distributions; demand center above supply center | Consumers `N(AVERAGE_CONSUMER_VALUE, σ)`, producers `N(AVERAGE_PRODUCER_COST, σ)`, with value mean > cost mean (`σ = mean/2`, clamped) | **Stylized but sound**: distinct distributions create a positive gains-from-trade wedge; document the proportional-σ choice |
| Bid/ask | Strategic choice, competitive price-taking, or mechanism rule | Opens at `marketPrice×(1∓OPENING_MARGIN)`, then concedes linearly toward own reservation over `CONCESSION_MS` | **Stylized** time-based concession anchored to the running median price; no `aggressiveness` state variable exists anymore |
| Learning | RE, Bayesian, or explicit adaptive process with stated convergence | None across market visits; only within-visit time concession | **Stylized** heuristic; do **not** call it learning — there is no cross-round adaptation |

---

## Market Institution

| Topic | Academic standard | Project (`Market.ts`) | Audit notes |
|-------|-------------------|----------------------|-------------|
| Institution type | Named: Walrasian, double auction, posted offer, search, etc. | Random spatial encounters (proximity collisions) with deal/fail cooldowns; single pass per meeting | **Stylized** bilateral search; **not** perfect competition or Walrasian clearing. (The old "2-phase" matching no longer exists.) |
| Matching | Often price priority, core stability, or optimal assignment | First in-range producer met during a random walk | No price priority; efficiency claims must stay conditional on the search process |
| Pricing rule | Competitive price, auction rule, or bargaining solution | `clamp(N(running median price, spread/6), ask, bid)` — price drawn around the prevailing market price, **not** the pair midpoint | **No longer Nash split-the-difference.** Each deal is anchored to a market-wide price and clamped to `[ask, bid]` for individual rationality; assess whether anchoring deal price to the running median (a law-of-one-price pull) is the intended mechanism vs. local bargaining |
| Quantity | Market clearing Q* at intersection (competitive benchmark) | Realized matches ≤ potential from schedules | Gap is expected under frictions; **do not** call realized Q "equilibrium quantity" without qualification |

---

## Welfare

| Topic | Academic standard | Project (`DayResult`) | Audit notes |
|-------|-------------------|----------------------|-------------|
| CS | Σ(v − p) over trades | `maxPayable − transactionPrice` | Standard **if** reservation values are correct |
| PS | Σ(p − c) over trades | `transactionPrice − minSellable` | Standard **if** costs are correct |
| Unrealized gains | DWL from unmet bid≥ask pairs | Not computed | Consider reporting lost gains from trade for honesty |
| Surplus split comparative static | Short side captures more rent **under stated pricing rule** | README attributes the split to search congestion (the crowded side waits longer, concedes deeper, accepts worse prices) — **not** price competition | **Re-examine under the market-anchored price.** Because every deal is pulled toward the running median rather than the pair midpoint, the "crowded side accepts worse prices" channel weakens; the split now depends on which agents clear and where the median sits, confounded by random matching and concession timing |

---

## Equilibrium Language

| Topic | Academic standard | Project | Audit notes |
|-------|-------------------|---------|-------------|
| Equilibrium | Price/quantity pair clearing market (or steady state of dynamics) | Price anchor seeded at theoretical `P* = 2μ_vμ_c/(μ_v+μ_c)`; dashed `P*` benchmark line now drawn; median deal price tracked as the "Mkt. Eq." series | **Improved**: a genuine competitive `P*` benchmark is now shown. Still **Problematic** that the chart title/series ("Market Equilibrium" / "Mkt. Eq.") name the *median transaction price* as the equilibrium — rename to "Median transaction price" |
| Supply/demand chart | Market schedules | Step bids/asks from current quotes | Stylized; intersection is schedule crossing, not realized outcome |

---

## Documentation and Pedagogy

| Topic | Academic standard | Project (README/UI) | Audit notes |
|-------|-------------------|---------------------|-------------|
| Terminology | WTP, WTA, CS, PS, competitive vs. monopolistic competition | README rewritten to standard terms (WTP/WTA/CS/PS); old aggressiveness typo removed | **Resolved** in README; UI chart/series labels still pending |
| Claims | Qualified by institution | README now explicitly states "search + bilateral bargaining, not Walrasian clearing" and adds a Caveats section | **Resolved** in README |
| FAQ: Q below intersection | Search/matching frictions vs. clearing | README explains realized `Q < Q*` via random meeting + limited search time | **Sound** — framed as friction, not market failure |

---

## Typical Corrections to Propose

When auditing finds **Problematic** or under-labeled **Stylized** items:

1. **Relabel UI/charts** *(still pending)* — chart title/series should read "Median transaction price", not "Market Equilibrium" / "Mkt. Eq."; the `P*` markline is the only true equilibrium object on that chart. (README disclaimers are already done.)
2. **Fix surplus reporting** — Optional: show unrealized gains from trade when `bid ≥ ask` but no match (deadweight loss from search frictions).
3. **Mechanism upgrades (if fidelity matters)** — Walrasian clearing module, double auction, or price-priority matching as contrast experiments.

---

## Suggested Validation Experiments (Theory-First)

Design experiments to test **specific** academic claims—not to confirm README prose:

| Claim to test | Design | Academic expectation |
|---------------|--------|----------------------|
| Scarcity rents | Vary consumer/producer counts, hold distributions fixed | Short side should capture larger share of gains **under this pricing rule** |
| Friction vs. clearing | Same preferences, vary `ENCOUNTER_RADIUS`, cooldowns, or time scale | Realized Q rises toward `Q*` as search frictions fall |
| Concession channel | Vary `CONCESSION_MS` / `OPENING_MARGIN`, hold counts fixed | Isolates the effect of concession timing on the realized price from the scarcity effect |
