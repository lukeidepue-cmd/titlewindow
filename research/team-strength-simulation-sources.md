---
topic: Other
sub-topic: NBA sim / game dev
date: 2026-06-15
depth: standard
tags: [nba, simulation, game-dev, franchiseproject, sources]
sources: 40
confidence: medium-high
related: [[team-strength-simulation-brief]] [[team-strength-simulation-deep-dive]]
---

# Sources — Team Strength & Season Simulation

Authority key: 5 = primary/named expert with track record · 4 = reputable outlet · 3 = solid secondary · 2 = aggregator/blog.

## Player metrics & predictiveness
- Dunks & Threes — metric retrodiction comparison (EPM/RPM/RAPTOR/BPM/PER RMSE) — **A5** — https://dunksandthrees.com/blog/metric-comparison
- Basketball-Reference — BPM 2.0 methodology + team reconciliation + VORP formula — **A5** — https://www.basketball-reference.com/about/bpm2.html
- Basketball-Reference — glossary (VORP→wins ×2.7, definitions) — **A5** — https://www.basketball-reference.com/about/glossary.html
- Basketball-Reference — Win Shares (team WS ≈ team wins) — **A5** — https://www.basketball-reference.com/about/ws.html
- NBAstuffer — BPM explainer + scale — **A4** — https://www.nbastuffer.com/analytics101/box-plus-minus/
- Dunks & Threes — EPM about page — **A5** — https://dunksandthrees.com/about/epm
- NBAstuffer — RAPTOR explainer — **A4** — https://www.nbastuffer.com/analytics101/raptor/
- FiveThirtyEight data — RAPTOR CSVs (GitHub, columns, coverage) — **A5** — https://github.com/fivethirtyeight/data/blob/master/nba-raptor/README.md
- NBAstuffer — LEBRON explainer + scale — **A4** — https://www.nbastuffer.com/analytics101/lebron/
- NBAstuffer — DARKO explainer — **A4** — https://www.nbastuffer.com/analytics101/darko-daily-plus-minus/
- DARKO app — https://www.darko.app/ — **A4**
- Cryptbeam — "10 best NBA impact metrics" (RAPM gold standard framing) — **A3** — https://www.cryptbeam.com/2021/05/21/the-10-best-nba-impact-metrics/
- Wikipedia — Player Efficiency Rating — **A3** — https://en.wikipedia.org/wiki/Player_efficiency_rating
- Hackastat — BPM & VORP worked examples — **A3** — https://hackastat.eu/en/learn-a-stat-box-plus-minus-and-vorp/
- BBall-Index — LEBRON database (paywall note) — **A4** — https://www.bball-index.com/lebron-database/
- nbarapm.com — free RAPM datasets — **A3** — https://www.nbarapm.com/datasets/nba

## Simulation math (Pythagorean, Elo, Normal, Log5, series)
- Wikipedia — Pythagorean expectation (Morey 13.91) — **A4** — https://en.wikipedia.org/wiki/Pythagorean_expectation
- Northwestern Sports Analytics — Hollinger exponent 16.5, team stats intro — **A4** — https://sites.northwestern.edu/nusportsanalytics/2021/04/05/an-introduction-to-advanced-basketball-statistics-team-statistics/
- luke-lite — "How to build an NBA Elo system" (K, MOV multiplier, carryover) — **A4** — https://luke-lite.github.io/blog/how-to-build-an-NBA-Elo-rating-system/
- FiveThirtyEight — "How our NBA predictions work" (Elo + Monte Carlo) — **A5** — https://fivethirtyeight.com/methodology/how-our-nba-predictions-work/
- FiveThirtyEight — "How our RAPTOR metric works" (player forecasts → team, exponents 14.3/13.2) — **A5** — https://fivethirtyeight.com/features/how-our-raptor-metric-works/
- nicidob — NBA Elo critique (HCA ~+70) — **A4** — https://nicidob.github.io/nba_elo/
- aussportstipping — Elo→spread (÷28), HCA +100 — **A3** — https://www.aussportstipping.com/sports/nba/elo_ratings/
- Harvard Sports Analysis — improvement to 538 Elo — **A4** — https://harvardsportsanalysis.org/2019/01/a-simple-improvement-to-fivethirtyeights-nba-elo-model/
- Wayne Winston (Mathletics) — game-margin σ ≈ 12 — **A5** — https://waynewinston.com/wordpress/p_2333/
- Crockpot Thoughts — Normal model for game prediction (σ≈13) — **A3** — https://crockpotthoughts.wordpress.com/2019/08/05/predicting-nba-games-part-3-the-model/
- Boyd's Bets — ATS margin standard deviations — **A3** — https://www.boydsbets.com/ats-margin-standard-deviations-by-point-spread/
- Wikipedia — Log5 — **A4** — https://en.wikipedia.org/wiki/Log5
- Statistical Odds & Ends — best-of-7 series probability — **A4** — https://statisticaloddsandends.wordpress.com/2019/04/23/probability-of-winning-a-best-of-7-series/
- Bruin Sports Analytics — NBA odds & upsets — **A3** — https://www.bruinsportsanalytics.com/post/nba-odds-upsets
- Medium/Danolytics — Pythagoras & WAR in the NBA — **A3** — https://medium.com/danolytics/pythagoras-and-war-in-the-nba-81309c827b45

## How existing sims/games work
- 82-0 game sites (methodology self-reported) — **A2** — https://82-0game.org/ , https://82-0.net/en
- FanSided — 82-0 viral game coverage — **A3** — https://fansided.com/nba/can-you-go-82-0-every-player-who-is-a-cheat-code-in-new-viral-nba-game
- FiveThirtyEight — CARMELO project — **A5** — https://projects.fivethirtyeight.com/carmelo/
- NBAstuffer — CARMELO explainer — **A4** — https://www.nbastuffer.com/analytics101/carmelo/
- Sports-Reference blog — SRS calculation details — **A5** — https://www.sports-reference.com/blog/2015/03/srs-calculation-details/
- NBAstuffer — SRS & SOS explainers — **A4** — https://www.nbastuffer.com/analytics101/simple-rating-system-srs/
- Strat-O-Matic — board game methodology — **A4** — https://www.strat-o-matic.com/board-games/ ; https://en.wikipedia.org/wiki/Strat-O-Matic
- ZenGM (Basketball GM) — open-source JS sim, OVR + game-sim blogs — **A4** — https://github.com/zengm-games/zengm ; https://zengm.com/blog/2019/11/game-simulation-ovr-beta/ ; https://zengm.com/blog/2020/07/game-sim-realism/
- matsonj/nba-monte-carlo — season Monte Carlo (dbt/DuckDB) — **A3** — https://github.com/matsonj/nba-monte-carlo
- martinm43/nba_playoff_odds — Elo + Monte Carlo playoff odds — **A3** — https://github.com/martinm43/nba_playoff_odds
- tmont/nba-elo , m1nce/nba-elo — minimal Elo engines — **A3** — https://github.com/tmont/nba-elo

## Bias / reliability flags
- **82-0 methodology is self-reported marketing** (A2) — treat as illustrative inspiration, not rigorous.
- **RAPTOR & CARMELO are discontinued** (FiveThirtyEight shut down ~2023); CSVs frozen at 2023 — great for static data, but won't include 2024-26 rookies.
- **EPM / LEBRON** lead on accuracy but bulk data is paywalled — not practical for a free game.
- Game-margin σ and Pythagorean exponent disagree across sources (σ 11–13; exponent 13.91 vs 16.5) — these are tuning knobs, not settled constants.
