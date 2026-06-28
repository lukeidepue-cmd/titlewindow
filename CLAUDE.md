# FranchiseProject — NBA Fantasy Draft Simulation Game

## What this is
A browser-based game where the user plays as one of 30 fantasy "managers" in an NBA player draft.
Inspired by the website **82-0**, but deeper and more strategic.

### Core gameplay loop
1. User is assigned a random draft slot (1–30).
2. **Snake draft**: 30 managers (1 user + 29 bots) draft real NBA players over 11 rounds.
3. Every roster must fit under a **salary cap** = the NBA first apron, **$207.8M**.
4. Each team drafts exactly **11 players**.
5. User simulates the season → sees regular-season record → playoff result (round eliminated, or champion).

### Design principles
- The salary cap is the central strategic tension: you can't just draft all stars.
- Snake draft means draft position matters and creates trade-offs.
- Start simple, layer complexity. We are deliberately building in phases (see PLAN.md).

## Build order (high level)
1. **DATA FIRST** — every NBA player on a roster last season + their salary. (current focus)
2. Draft logic (snake order, cap enforcement, bot picking).
3. Season simulation + team strength model.
4. UI / UX.

> We are intentionally NOT building the simulation or UI yet. Do not get ahead of the current phase.

## Tech stack
- **Static site**: HTML + CSS + JavaScript, no backend, runs by opening `index.html` in a browser.
- Why: zero setup, free to host, easy for a first-time builder to run and see changes (just refresh).
- Player data stored as a local `players.json` file the game reads in.

## Project status
- [x] Player + salary dataset (`players.json`) — 475 players, 2025-26, +stats +archetypes +eyeTest.
- [x] Draft engine (`draft.js`) — snake draft, cap enforcement, rating-based bots.
- [x] Simulation engine (`sim.js`) — OVR+fit team strength, season + playoffs, Monte Carlo.
- [x] UI / UX + manual user picking (Phase 4) — full game in `index.html` (start → live draft → results).

## Working notes / conventions
- The user is new to building websites — explain concepts plainly, avoid jargon dumps.
- "This past season" = the most recently completed NBA season (2025–26 as of mid-2026).
- Keep everything runnable by double-clicking `index.html` for as long as possible.

## Key files
- `index.html` — the full game (Phase 4 UI). Three screens: start (assigned draft slot) → live draft board (on-the-clock manual picking, available-player table with pos/search/sort filters, cap meter, roster-needs helper, animated bot picks + pick feed) → results (roster, power rankings, Simulate Season / 10k title odds). Self-contained JS in an IIFE; uses Draft.createDraft for interactive drafting.
- `players.json` — canonical dataset (475 players, 2025-26). name/team/salary + stats per player (ppg/rpg/apg/spg/bpg/mpg/per/usg/ws48/bpm + pos/threePA/threePct/ts/ftr/threePAr/orbPct/rebPct/astPct/stlPct/blkPct) + age, from Basketball-Reference, plus primaryArchetype/secondaryArchetype for every played player (~30-role taxonomy). Injured/no-stat players use prior-season stats (`statsSeason` field, via backfill-injured.js); 4 remain floored (`played:false`: 2025 rookies + Terence Davis).
- `players.js` — AUTO-GENERATED browser mirror of players.json (`window.PLAYER_DATA`). Regenerate with `node build-players.js` after editing the JSON.
- `build-players.js` — generates players.js from players.json.
- `fetch-stats.js` — pulls per-game + advanced stats from Basketball-Reference (Node fetch with browser UA bypasses the 403; caches to .cache_*.html) and matches to players.json. Run `node fetch-stats.js` (report) / `--write` (save).
- `rating.js` — composite player rating (`window.Rating`/Node). Weighted z-score blend of 10 stats → `.rating` (bot math) + `.ovr` (0-99 display). WEIGHTS object at top is the tuning knob — calibrated (v3) to favor scoring/minutes/usage over efficiency so star scorers outrank efficient backup bigs. EPM omitted (paywalled; BPM stands in). Defensive specialists (e.g. Caruso) under-rate because box stats miss defense.
- `tune.js` — rating calibration harness: re-ranks under candidate weight sets and reports how flagged players move. Not part of the game.
- `archetypes.js` — assigns primary/secondary role archetypes (`window.Archetypes`/Node) to EVERY played player, from position + stats (incl. age, salary, 3PT, FT rate, rate%s) via z-scored, position-gated scoring. ~30 roles modeled on the community archetype video (Franchise Cornerstone, Walking Bucket, Mid-Range Maestro, Slasher, Free-Throw Merchant, Sixth Man, Gunner, Sniper, Corner Specialist, 3-and-D, Stretch Big, Floor General, Combo Guard, Secondary Playmaker, Point Forward, Point Center, Lockdown Defender, Ballhawk, Switchable Defender, Rim Protector, Post Scorer, Lob Threat, Paint Beast, Rebound Guy, Swiss Army Knife, Hustle Guy, Glue Guy, Textbook Backup, Veteran Leader, Max Contract Min Impact, Deep Bench). Pure-vibe ones (Vibes Guy, Trash Talker, Ref's Enemy) are omitted — not derivable from box stats. ~165 distinct primary/secondary combos. Used for team-fit diversity in the sim.
- `assign-archetypes.js` — runs rating + archetype assignment and writes the roles into players.json (`--write`). Re-run after tuning rating.js/archetypes.js or eye-test.js.
- `eye-test.js` — manual "Eye Test" overrides: given target rank ranges (RANGES map), solves a per-player `eyeTest` rating delta and writes it into players.json (`--write`). rating.js adds `eyeTest` on top of the stat composite. Pipeline order after edits: `node eye-test.js --write` → `node assign-archetypes.js --write` → `node build-players.js`. Re-run if rating weights change (deltas are relative).
- `draft.js` — snake-draft engine (`window.Draft`/Node). `runDraft` (full auto, for sim/Monte Carlo) + `createDraft` (interactive, step-able controller for the live UI: onClock/isUserTurn/info/legalForCurrent/submitUserPick/stepBot/autoFinish/result). Cap enforcement (isLegalPick + FILL_SAFETY buffer). Bots draft like GMs via `botPick`: value = OVR + FIT_WEIGHT·(fills unmet team needs, mirrors Sim.NEEDS) − CAP_WEIGHT·(cap strain vs per-slot budget), chosen with softmax randomness (TOP_K/TEMP) — tunable `BOT` object at top. This keeps the cap as the equalizer so top picks don't always win (slot→strength corr ~−0.25 vs −0.69 greedy). `userPickFn` hook for the future manual-pick UI; `pickBestAvailable` kept for tests.
- `sim.js` — Phase 3 season/playoff simulation (`window.Sim`/Node). Team strength = 70% minutes-weighted OVR + 30% archetype FIT (6 needs), standardized → net rating; games via Normal margin model. Config in CFG (mutable via `Sim.setConfig`): NET_STD 2.8, SIGMA 12 (regular season), PLAYOFF_SIGMA 22 (high on purpose — decouples playoff randomness from regular-season record spread to flatten title odds), HOME_EDGE 2.5. `computeStrength`, `runSeason`, `monteCarlo`. Calibrated to an NBA-like curve: best ~61 wins / worst ~26, title favorite ~28%, ~8 contenders, bottom ~10 near 0%. NOTE: bots draft on OVR+cap only (NOT team fit yet) — possible future upgrade.
- `PLAN.md` — the phased roadmap.
- `research/` — deep-research output on how to model team strength & simulate a season (brief + deep-dive + sources). Read before building Phase 3.

## How to run / test
- Browser: double-click `index.html` (loads players.js, no server needed).
- Engine test (Node): `node -e "const D=require('./draft.js');const p=require('./players.json').players;console.log(D.verifyDraft(D.runDraft({players:p})))"`

## Color palette (index.html design system)
Dark-green "war-room" theme with warm (orange) + danger (red) balancers. **All colors are CSS variables in `:root` at the top of `index.html` — change them there, never inline.** Roles: green = brand/UI/positive, orange = money/rating/energy + warnings, red = danger only. This is the canonical list of every hex in use; keep it updated when colors change.

**User-provided source colors**
- Greens: `#b5ffe1` `#93e5ab` `#65b891` `#4e878c` `#00241b`
- Oranges: `#ff9f1c` `#ffbf69`
- Reds: `#ad2831` `#800e13`

**Greens — brand / surfaces / text**
- `#b5ffe1` `--mint` (brightest highlights) · `#93e5ab` `--accent` (primary brand, actions, active, on-the-clock; buttons use `--pine` text on it) · `#65b891` `--green-2` / `--ok` (positive, bars) · `#4e878c` `--teal` (grid lines, tertiary) · `#00241b` `--pine` (dark text on accent buttons)
- Surfaces: `#00190f` `--bg` · `#00211a` `--bg-2` · `#04291f` `--panel` · `#0a3528` `--panel-2` · `#0f4032` `--row-hover`
- Depth-gradient stops: `#063026` `#021c15` `#00100b` `#000704` · scrollbar `#0e4435` `#155242` · start-screen rain `#7ef0b8`
- Text: `#eafff6` `--ink` · `#a6d6c2` `--dim` · `#76ab95` `--muted` · `#4e8270` `--faint` · `#f2fffa` (bright mint-white) · hairlines `rgba(149,229,171,.10/.17/.27)` `--line/-2/-3`

**Oranges — warm balancers**
- `#ff9f1c` `--orange` / `--warn` — cap-meter warning zone, needs-medium, elite OVR (`.ovr.hi`), brand `//`, slot `#`
- `#ffbf69` `--orange-2` / `--gold` — big-board salary figures (`.cap`), championship glow

**Reds**
- `#ad2831` `--red` / `--bad` — over-cap (salary turns red + faint row tint `rgba(173,40,49,.08)`), errors
- `#e0625c` `--red-light` — archetype names on the draft board rows (`.bigrow .meta`)
- `#800e13` `--red-deep` — reserved for deep danger fills

**Position legend (cool-green family):** G `#5cc1c9` `--pg` · F `#86dd9b` `--pf` · C `#c7e89a` `--pc` · n/a `#76ab95` `--pna`

## Design skills (Phase 4 UI/UX) — PROJECT-SCOPED
Installed in `.claude/skills/` (this project only — NOT global). Invoke via `/<name>`. For the UI/UX redesign of `index.html`, prefer **impeccable**, **ui-ux-pro-max**, **redesign-skill**, and **taste-skill**; the rest are situational.

**Core UI/UX & quality:**
- `impeccable` — design quality + 44 anti-pattern detectors; 23 sub-commands (`/impeccable polish|audit|critique|animate|layout|typeset|bolder|quieter|distill|init|live` …). Has a project PostToolUse hook (`.claude/settings.local.json`) that auto-runs the detector after Edit/Write on UI files. Run `/impeccable init` first to set design direction.
- `ui-ux-pro-max` — UI/UX intelligence: 50+ styles, 161 palettes, 57 font pairings, 99 UX guidelines, 25 chart types across 10 stacks. Plan/build/review UI. (shadcn/ui MCP integration optional.)
- `redesign-skill` (name `redesign-existing-projects`) — audits an existing site, strips generic-AI patterns, upgrades to premium without breaking functionality. Best fit for redoing our current `index.html`.
- `taste-skill` (name `design-taste-frontend`) — "anti-slop" frontend; audit-first on redesigns, infers design direction, avoids templated looks.
- `ui-styling` (name `ckm:ui-styling`) — shadcn/ui + Tailwind components, accessible patterns, dark mode, theming.
- `design-system` (name `ckm:design-system`) — three-layer design tokens (primitive→semantic→component), CSS variables, spacing/type scales.

**Style flavors (pick a direction):**
- `minimalist-skill` (`minimalist-ui`) — clean editorial, warm monochrome, flat bento grids, no gradients/heavy shadows.
- `brutalist-skill` (`industrial-brutalist-ui`) — raw Swiss/terminal aesthetic, rigid grids, extreme type contrast (good for data-heavy/blueprint feel).
- `soft-skill` (`high-end-visual-design`) — "expensive agency" look: exact fonts/spacing/shadows/animations; blocks cheap defaults.
- `stitch-skill` (`stitch-design-taste`) — generates a semantic `DESIGN.md` enforcing premium anti-generic UI (strict type, calibrated color, micro-motion).

**Code/output helpers:**
- `image-to-code-skill` (`image-to-code`) — generate a design image, analyze it, then build the UI to match.
- `output-skill` (`full-output-enforcement`) — forces complete, un-truncated code output (no placeholders).

**Branding / marketing / asset-gen (situational; some need an external image generator like Gemini/ChatGPT Images, so partially functional here):**
- `brand` (`ckm:brand`), `design` (`ckm:design`), `banner-design` (`ckm:banner-design`), `slides` (`ckm:slides`), `brandkit`, `imagegen-frontend-web`, `imagegen-frontend-mobile` — logos, brand kits, banners, social images, HTML/Chart.js slide decks, image reference boards.

**Not a skill — `skillui` (CLI via `npx skillui`):** reverse-engineers any website's design system into a `design-references/<site>/` folder (DESIGN.md + tokens + fonts + scroll screenshots). Workflow: `npx skillui --url <site> --mode ultra --out ./design-references` (ultra mode needs a project-local Playwright+Chromium install), then read the output to match that site's look. Nothing installed globally.
