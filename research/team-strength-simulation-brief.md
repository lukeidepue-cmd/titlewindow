---
topic: Other
sub-topic: NBA sim / game dev
date: 2026-06-15
depth: standard
tags: [nba, simulation, game-dev, franchiseproject, research-complete]
sources: 40
confidence: medium-high
related: [[team-strength-simulation-deep-dive]] [[team-strength-simulation-sources]]
---

# Brief — Modeling Team Strength & Simulating a Season (FranchiseProject)

**The question:** How do we turn a drafted roster of ~11 real NBA players into (a) a single team-strength number and (b) a believable 82-game record + playoff result — all in plain browser JavaScript, no backend?

## TL;DR recommendation

A three-stage pipeline, all implementable in JS:

1. **Player rating → use BPM (Box Plus/Minus) from Basketball-Reference.** It's free for every player/season, has a hard-codeable scale (0 = average, +2 starter, +4 All-Star, +6 All-NBA, +8 MVP, −2 = replacement), and is nearly as predictive as paid metrics. Optionally blend with FiveThirtyEight's free RAPTOR CSVs (frozen ~2023) for defense it misses. **Avoid PER** (worst predictor). This means Phase 1's dataset needs a second pass to add a BPM per player.

2. **Aggregate to team rating with MINUTES-WEIGHTING, not a plain sum.** This is the key insight that handles all three of your worries at once:
   - **Depth & "can't play everyone":** there are only ~240 player-minutes per game. Give each player a projected minutes share; only your top ~8–9 rotation players get meaningful minutes, the bench is heavily discounted. A 12th-man star adds almost nothing because he barely plays. This is exactly how 538/CARMELO did it.
   - **Diminishing returns of stacking stars:** run the team's net rating through a **Pythagorean win curve** (`Win% = PF^x/(PF^x+PA^x)`, exponent ~14–16.5). The curve flattens at the top, so a 5th star converts to fewer marginal wins than the 1st.
   - **Positional balance (optional flavor):** borrow 82-0's "weakest-category cap" — a roster with a glaring hole gets capped regardless of overall strength.

3. **Simulate with a per-game win-probability model + Monte Carlo.** Give each of the 30 teams an Elo (~1300–1700, mean 1500) or a net-rating-in-points. Per game: `expected margin = (rating_diff + home_edge)/28`; decide the winner by drawing `margin + Normal(0, σ≈11.5)` and taking the sign. Simulate all 82 games (and a 16-team, best-of-7 playoff bracket) — the σ term naturally produces realistic upsets so the best team doesn't always win.

## Why this is the right altitude for us
- It's the same family of methods FiveThirtyEight (RAPTOR/CARMELO) and ESPN (Hollinger Playoff Odds) use — **Monte Carlo over team ratings** — which is fast and JS-friendly, rather than slow possession-by-possession sims (Strat-O-Matic, Basketball GM).
- Every constant we need is published (see Deep Dive): Elo scale 400, K=20, home +100 Elo (~3.5 pts), Elo↔points ÷28, game-margin σ ≈ 11.5–12, Pythagorean exponent 13.91 (Morey) or 16.5 (Hollinger).

## Most important finding
**Minutes-weighting is the single mechanism that makes a roster sim realistic.** It is how the pros handle depth, and combined with a Pythagorean win curve it also produces the diminishing-returns-of-stars behavior for free — no special-case "stacking penalty" code needed. Get those two right and the sim will feel believable.

## Open contradictions / choices to make later
- **Pythagorean exponent:** 13.91 (Morey) vs 16.5 (Hollinger). Higher = wider win spread. Pick by tuning to a realistic 60-win-top / ~18-win-bottom spread.
- **Home-court edge:** 538's +100 Elo vs nicidob's argument for ~+70 in the modern NBA.
- **Game-margin σ:** 11–13 across sources; ~11.5–12 is the safe default. Too high compresses everyone toward 41–41.

## Impact on our plan
Phase 1 (salaries) is done, but **Phase 3 needs a player rating column (BPM)** we don't have yet. Add "gather BPM per player from Basketball-Reference" as a Phase 3 prerequisite. Salary stays the draft constraint; BPM becomes the on-court value.

See [[team-strength-simulation-deep-dive]] for formulas/constants and [[team-strength-simulation-sources]] for citations.
