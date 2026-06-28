# PLAN.md — NBA Fantasy Draft Simulation

A phased roadmap. We finish each phase before moving to the next so the project never
gets ahead of itself. Current focus: **Phase 1 (Data)**.

---

## Phase 1 — DATA (current)
**Goal:** A clean, structured dataset of every NBA player who appeared on a roster last
season, plus that season's salary.

Output: `players.json` — an array of player records:
```json
{
  "name": "Player Name",
  "team": "Team abbreviation last season",
  "salary": 12345678,          // season cap hit in dollars
  "position": "PG/SG/SF/PF/C"  // (nice-to-have, may add later)
}
```

Tasks:
- [ ] Decide data source (see open question below).
- [ ] Gather all players + salaries.
- [ ] Normalize into `players.json` (consistent name spelling, numeric salaries).
- [ ] Sanity-check: count of players, salary totals look reasonable, no duplicates.

Open question (decide before gathering):
- **Best source for a complete, accurate roster + salary list?** Options being weighed:
  Spotrac / HoopsHype / Basketball-Reference style salary tables (structured, scrapeable)
  vs. the deep-research skill (great for narrative analysis, weaker for clean data tables).

Decisions still to make later (not blocking):
- How to handle tiny salaries (two-way deals, 10-day contracts, minimums)?
- Whether to filter to players with a real cap hit, or include everyone.

---

## Phase 2 — DRAFT ENGINE  ✅ DONE
**Goal:** A working draft, no UI required. Built in `draft.js` (runs in browser + Node).
- [x] 30 managers, user assigned a random slot 1–30.
- [x] Snake draft order across 11 rounds (`buildSnakeOrder`).
- [x] Salary cap enforcement ($207.8M) — feasibility reserve guarantees a team can always fill its 11 spots under cap (`isLegalPick`).
- [x] Bot drafting logic: "best available" = most expensive legal player (salary as a value proxy until BPM lands in Phase 3).
- [x] Each team ends with exactly 11 players, all under the cap. Verified across 25 seeds (`verifyDraft`).
- [x] Visible (plain) output wired into `index.html`: your roster, cap used, league spend.
- [ ] FUTURE (needs Phase 4 UI): let the user pick manually. The engine already supports this via the `userPickFn` hook in `runDraft`.
- [x] DONE (Phase 3 data, pulled forward): bots now value players by a weighted composite `rating` (rating.js) built from 9 stats, not salary.

## Phase 3 — SIMULATION ENGINE  ✅ DONE (sim.js)
**Goal:** Turn 30 rosters into a season result.
Built: team strength = 70% minutes-weighted OVR + 30% archetype fit (6 needs) → net rating; 82-game balanced schedule (circle method) + 16-team best-of-7 playoffs; Normal margin model for upsets. `runSeason` + `monteCarlo`. Validated: best ~64 wins, worst ~24, title favorite ~55% over 10k+ sims. Wired into index.html (Simulate Season + 10k title odds).
**Research is done** — see `research/team-strength-simulation-brief.md` (+ deep-dive + sources). Recommended approach:
- [x] **Prerequisite data:** 9 stats per player added to `players.json` (per-game + advanced, from Basketball-Reference). Salary = draft constraint; composite `rating` = on-court value.
- [ ] Define **team strength** via **minutes-weighting**: top ~8–9 rotation, 240-min budget, `teamNetRating = Σ(rating × minutesShare)`. (Handles depth automatically.) NOTE: need a minutes/role number per player — derive from `gamesPlayed` + a depth-chart heuristic, or pull MP/G.
- [ ] Convert net rating → win% via **Pythagorean curve** (exponent ~14–16.5). (Handles diminishing returns of stacking stars.)
- [ ] Simulate an 82-game regular season → records & standings (per-game winner via Elo/Normal model, margin σ≈11.5).
- [ ] Simulate playoffs → 16-team bracket, best-of-7 game-by-game → user sees round eliminated or championship.
- [ ] Add randomness via a **seeded PRNG** so outcomes vary per run but the better team doesn't always win.
- [ ] Optional: 82-0-style "weakest-category cap" for positional balance.

## Phase 4 — UI / UX  ✅ DONE
**Goal:** Make it look and feel like a real game.
- [x] Draft board screen (available players w/ pos+search+sort filters, your roster, cap meter, roster-needs helper).
- [x] On-the-clock manual pick flow with cap-legal enforcement; animated bot picks + live pick feed.
- [x] Start screen (assigned draft slot) and results screen (roster, power rankings, Simulate Season / 10k title odds).
- [x] Styling (NBA theme, card layout, responsive). Built on `Draft.createDraft`.
- [ ] FUTURE polish ideas: trade logic, multi-season franchise mode, save/load, nicer playoff bracket view.

---

## Guardrails
- One phase at a time. Don't build simulation or UI during Phase 1.
- Keep it a static site (just open `index.html`) as long as possible.
- Verify each phase works before moving on.
