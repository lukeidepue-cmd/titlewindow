---
topic: Other
sub-topic: NBA sim / game dev
date: 2026-06-15
depth: standard
tags: [nba, simulation, game-dev, franchiseproject, formulas, research-complete]
sources: 40
confidence: medium-high
related: [[team-strength-simulation-brief]] [[team-strength-simulation-sources]]
---

# Deep Dive — Team Strength & Season Simulation (implementation reference)

This is the "how to actually code it" companion to [[team-strength-simulation-brief]]. Everything here is JS-implementable with no backend.

---

## Part 1 — Player rating: which metric, and where to get it

### Predictiveness ranking (lower RMSE = better at predicting team point differential)
From Dunks & Threes' retrodiction study:
`EPM 2.48 < RPM 2.60 < RAPTOR 2.63 < BPM 2.71 < PREDATOR 2.73 < PIPM 2.78 < RAPM 2.80 < Win Shares 2.85 < PER 3.20`

The RAPM-based "impact" metrics (EPM, RPM, RAPTOR, LEBRON) are most accurate but the best ones are paywalled or discontinued. **PER is the worst — ignores defense, rewards volume scoring. Do not use as primary.**

### The metrics and their scales (for hard-coding thresholds)
- **BPM** — points per 100 possessions vs. league-average player. **0 = average, +2 good starter, +4 All-Star, +6 All-NBA, +8 MVP, +10 all-time; −2 = replacement, below −2 = deep bench.** Free, box-score based.
- **VORP** — BPM converted to value above a −2.0 replacement player, prorated to 82 games (formula below). Free.
- **Win Shares / WS/48** — denominated in wins; **a team's player WS sum ≈ its actual win total** (great as a sanity check). WS/48: 0.100 = average, 0.200+ elite. Free.
- **EPM** (Dunks & Threes), **LEBRON** (BBall-Index): most accurate, but bulk data is paid.
- **RAPTOR** (FiveThirtyEight): off/def points per 100 vs average; **free CSVs on GitHub**, frozen ~2023 — fine for a static game. Columns include `raptor_offense/defense/total`, `war_total`, `mp`.
- **DARKO**, **RAPM**: free to view; more niche.

### Decision for FranchiseProject
**Use BPM as the player rating** (free, complete, hard-codeable scale, only modestly behind the leaders). Optionally average with `raptor_total` for defense awareness. Keep salary (already in `players.json`) as the *draft constraint*; BPM becomes the *on-court value*.

> **Action item:** add a `bpm` field to each player in `players.json` (scrape Basketball-Reference 2025-26 advanced stats). This is a Phase 3 prerequisite.

---

## Part 2 — Aggregating ~11 players into one team rating

### The core mechanism: minutes-weighting (240-minute budget)
There are 5 positions × 48 minutes = **240 player-minutes per game**. You cannot sum 11 players' full impact — you distribute 240 minutes among them. This is how 538/CARMELO did it: *"team ratings are based on how much that talent is expected to play."*

Practical recipe:
1. Each drafted player has `rating` (BPM, in pts/100) and a `minutesShare`.
2. Assign minutes by rotation: **only the top ~8–9 players get real minutes**; bench heavily discounted; 10th–11th ≈ near zero. Example weighting: starters ~32–36 min, 6th–8th ~18–24, 9th ~10, rest garbage time.
3. `teamNetRating = Σ (player.rating × player.minutesShare)`, where minutes shares are normalized so the on-court total at any moment = 5 players.

This automatically handles **depth** (a benched star adds little) without any special-case code.

### Diminishing returns of stacking stars: Pythagorean win curve
Convert team net rating → expected win% with a concave curve so marginal wins flatten at the top:

```
Win% = PF^x / (PF^x + PA^x)
```
- `PF`/`PA` = points scored/allowed (derive from net rating around a league-average base, e.g. PF = 114 + netRating/2, PA = 114 − netRating/2).
- Exponent `x`: **13.91 (Morey)** or **16.5 (Hollinger)**. Higher = wider spread.
- `expectedWins = Win% × 82`.
- Alternative linear rule of thumb: **~2.7 points of season-long margin ≈ 1 win**, ~41 wins at 0 margin (`wins ≈ 41 + margin/2.7`).

### Positional balance (optional, 82-0 style)
82-0 reportedly applies a **weakest-link cap**: a roster missing a category (no rim protection, no playmaking) is capped regardless of overall strength. Cheap to add later: tag players with positions/skills, penalize rosters with a glaring hole.

### BPM team reconciliation (reference)
Basketball-Reference calibrates BPM so the minute-weighted player sum ties back to the team's actual rating: if team rating = +10 but minute-weighted raw BPM = +6, add `(10×1.2 − 6)/5 = +1.2` to every player. We don't need this for a game, but it confirms minutes-weighting is the canonical aggregation.

---

## Part 3 — Converting a player rating into wins (the math chain)

**Path A — BPM → VORP → Wins (all free):**
```
VORP = (BPM − (−2.0)) × minutesShare × (teamGames / 82)
WinsOverReplacement ≈ VORP × 2.70
```
Example: 2017 LeBron, BPM +7.6, 70% of minutes → VORP = (7.6+2.0)×0.70×1 = 6.7.

**Path B — points-impact → margin → wins:** minutes-weight & sum the per-100 impacts to a team margin, then Pythagorean (Part 2).

**Path C — Win Shares:** already in wins; just sum. Best as a cross-check.

---

## Part 4 — Single-game win probability (three interchangeable models)

### Model 1 — Elo (FiveThirtyEight method, recommended)
```
E_A = 1 / (1 + 10^((Elo_B − Elo_A) / 400))      // win prob for A
```
- League mean **1500**; expansion/weak teams ~1300.
- **Home-court advantage: +100 Elo** added to the home rating before computing E (≈64% home win at equal strength). nicidob argues ~+70 is more realistic for the modern NBA.
- **Elo → point spread:** `margin = (Elo_diff + 100_home) / 28` → **28 Elo ≈ 1 point**, 100 Elo ≈ 3.5 pts.
- **Update after a game:** `Elo_new = Elo_old + K·(S − E)`, S = 1 win / 0 loss, **K = 20**.
- **Margin-of-victory multiplier** (optional, makes ratings drift realistically over the season):
  ```
  K_eff = 20 · (MOV + 3)^0.8 / (7.5 + 0.006·ED)
  ```
  MOV = |margin|, ED = (winner Elo − loser Elo) before the game. The `0.006·ED` term stops favorites' blowouts from over-inflating.
- **Season carryover (mean reversion):** `Elo_new_season = 0.75·Elo_old + 0.25·1505`.

### Model 2 — Normal/point-differential
```
P(A wins) = Φ( (rating_diff + home_edge) / σ )      // Φ = standard normal CDF
```
- **σ (NBA game-margin SD) ≈ 11.5–12** (Winston/Mathletics ~12; some use 13; range 11–13).
- `home_edge` ≈ +2.5 to +3.5 points.
- To simulate: `actualMargin = (rating_diff + home_edge) + Normal(0, σ)`; A wins if `actualMargin > 0`.

### Model 3 — Log5 (from standalone win %s)
```
P(A beats B) = (A − A·B) / (A + B − 2·A·B)
```
where A, B are win percentages. No home-court term built in (add via Elo). Mathematically equivalent to Bradley-Terry/Elo.

---

## Part 5 — Adding realistic randomness

- **Never just "better team wins."** Each game = a random draw against the win prob (Bernoulli) or a Normal margin draw (Model 2). The σ term *is* the upset engine.
- **Reality check:** even a 70% favorite loses ~30% of single games. Upset rates are genuinely random year to year.
- **Calibrating the season spread (top ~60–65 W, bottom ~15–20 W):** with σ≈11.5 and an Elo span ~1300–1700 (~7-pt top-to-bottom), 82 independent games reproduce realistic standings. To widen the spread: increase the rating span or use Pythagorean exponent 16.5. **σ too large → everyone compresses toward 41–41.**
- **Reproducible-but-varying runs:** simulate each game as an independent draw from a **seedable PRNG** (small JS LCG or Mersenne-Twister). Different seed → different standings, same expected values.

---

## Part 6 — Playoff bracket

### Structure
16 teams, 8 per conference. First round **1v8, 2v7, 3v6, 4v5**; **fixed bracket, no re-seeding**; higher seed has home court every round; all rounds best-of-7. (Modern NBA adds a Play-In for seeds 7–10; core bracket as above.)

### Best-of-7 series win probability from single-game `p`
```
P_series = Σ_{n=4}^{7} C(n−1, 3) · p^4 · (1−p)^(n−4)     // "first to 4"
```
Reference values: p=.50→.50, **p=.60→.710**, p=.65→.80, **p=.70→.874**. A series amplifies the favorite vs. a single game.

**Better:** simulate game-by-game using the **2-2-1-1-1 home pattern** (higher seed hosts G1,2,5,7; lower seed G3,4,6) so home-court shifts each game's `p`.

---

## Recommended minimal implementation stack
1. Drafted players → `rating` (BPM) + `minutesShare`.
2. `teamNetRating = Σ(rating × minutesShare)`, top-8/9 rotation, 240-min cap → handles depth.
3. Net rating → expected win% via Pythagorean (exp 14–16.5) → handles diminishing returns. (Or convert net rating to an Elo.)
4. Regular season: simulate 82 games per team, per-game winner from Elo/Normal model with σ≈11.5 (the upset engine), via a seeded PRNG. Monte Carlo if you want probability distributions.
5. Playoffs: seed 1–8 per conference, fixed 1v8…4v5 bracket, best-of-7 game-by-game with the 2-2-1-1-1 home pattern.
6. Optional: 82-0 weakest-category cap for positional balance.

**Constants cheat-sheet:** Elo scale 400 · K 20 · home +100 Elo (≈3.5 pts; consider +70) · Elo↔pts ÷28 · margin σ ≈ 11.5–12 · Pythagorean exponent 13.91 / 16.5 · season carryover 0.75·old + 0.25·1505 · replacement BPM −2.0 · VORP→wins ×2.7.

## Open questions / next threads
- Where exactly to get clean 2025-26 BPM for all 475 players (Basketball-Reference scrape vs. the RAPTOR CSV which is frozen at 2023 and won't have 2025-26 rookies).
- How bot managers should value players at draft time — by BPM, by BPM-per-dollar (cap efficiency), or a mix?
- Whether to model minutes shares manually or derive them from each player's real minutes last season.
