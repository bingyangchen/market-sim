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
| Supply unit | Upward-sloping supply; reservation cost c | `minSellable` fixed per supplier | Same |
| Valuation draw | Often uniform or general distribution for transparency | `Normal(equilibrium, σ)` clipped | Stylized; document distributional assumption |
| Bid/ask | Strategic choice, competitive price-taking, or mechanism rule | `bid = maxPayable×(1−aggr)`, `ask = minSellable×(1+aggr)` | **Non-standard** state variable `aggressiveness`; not a textbook object—rename or define carefully in UI |
| Learning | RE, Bayesian, or explicit adaptive process with stated convergence | Success ×1.1, fail ×0.9 on aggressiveness | **Stylized** heuristic; do not call it rational learning without proof |

---

## Market Institution

| Topic | Academic standard | Project (`Market.ts`) | Audit notes |
|-------|-------------------|----------------------|-------------|
| Institution type | Named: Walrasian, double auction, posted offer, search, etc. | Random-order greedy matching, 2 phases | **Stylized** bilateral search; **not** perfect competition or Walrasian clearing |
| Matching | Often price priority, core stability, or optimal assignment | First compatible supplier in shuffled order | Low search depth; efficiency claims must be conditional |
| Pricing rule | Competitive price, auction rule, or bargaining solution | Midpoint of bid and ask | Nash split-the-difference **bargaining**; not marginal competitive price |
| Quantity | Market clearing Q* at intersection (competitive benchmark) | Realized matches ≤ potential from schedules | Gap is expected under frictions; **do not** call realized Q "equilibrium quantity" without qualification |

---

## Welfare

| Topic | Academic standard | Project (`DayResult`) | Audit notes |
|-------|-------------------|----------------------|-------------|
| CS | Σ(v − p) over trades | `maxPayable − transactionPrice` | Standard **if** reservation values are correct |
| PS | Σ(p − c) over trades | `transactionPrice − minSellable` | Standard **if** costs are correct |
| Unrealized gains | DWL from unmet bid≥ask pairs | Not computed | Consider reporting lost gains from trade for honesty |
| Surplus split comparative static | Short side captures more rent **under stated pricing rule** | README claims PS>CS when consumers excess | Direction often plausible under scarcity + midpoint rule, but **verify**; confounded by learning and random matching |

---

## Equilibrium Language

| Topic | Academic standard | Project | Audit notes |
|-------|-------------------|---------|-------------|
| Equilibrium | Price/quantity pair clearing market (or steady state of dynamics) | `INITIAL_EQUILIBRIUM=100` seeds distribution; median deal price tracked | **Problematic** if UI/docs equate anchor or median price with "the equilibrium" |
| Supply/demand chart | Market schedules | Step bids/asks from current quotes | Stylized; intersection is schedule crossing, not realized outcome |

---

## Documentation and Pedagogy

| Topic | Academic standard | Project (README/UI) | Audit notes |
|-------|-------------------|---------------------|-------------|
| Terminology | WTP, WTA, CS, PS, competitive vs. monopolistic competition | Mixed; README typo ("aggressive consumer" for supplier) | Correct copy to standard terms |
| Claims | Qualified by institution | "Market organizes itself into equilibrium" | **Problematic** if unqualified—prefer "stable pattern under these rules" |
| FAQ: Q below intersection | Search/matching frictions vs. clearing | README explanation (random matching, 2 tries) | Academically sound **if** not labeled as market failure |

---

## Typical Corrections to Propose

When auditing finds **Problematic** or under-labeled **Stylized** items:

1. **Relabel UI/charts** — "Median transaction price" not "Equilibrium price"; "Step bid/ask schedules" not "Supply and demand equilibrium" alone.
2. **Add disclaimers** — State institution (decentralized matching with midpoint bargaining), not perfect competition.
3. **Fix surplus reporting** — Optional: show unrealized gains from trade when bid≥ask but no match.
4. **Align learning claims** — Describe aggressiveness as adaptive heuristic; compare to static benchmark explicitly.
5. **Fix documentation errors** — README supplier aggressiveness typo; inconsistent economic narrative.
6. **Mechanism upgrades (if fidelity matters)** — Walrasian clearing module, double auction, or price-priority matching as contrast experiments.

---

## Suggested Validation Experiments (Theory-First)

Design experiments to test **specific** academic claims—not to confirm README prose:

| Claim to test | Design | Academic expectation |
|---------------|--------|----------------------|
| Scarcity rents | Vary consumer/supplier counts, hold distribution fixed | Short side should capture larger share of gains **under this pricing rule** |
| Friction vs. clearing | Same preferences, vary matching rounds or order | Realized Q rises toward schedule potential as frictions fall |
| Learning vs. static | Disable learning; compare surplus paths | Separates adaptive dynamics from pure scarcity effect |
