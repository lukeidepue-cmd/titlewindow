/* ============================================================================
 * draft.js — Phase 2: Snake Draft Engine (NO simulation yet)
 *
 * What this does:
 *   - Sets up 30 managers (1 = you, 29 = bots).
 *   - Gives you a random draft slot (1–30).
 *   - Runs an 11-round SNAKE draft (order reverses every round).
 *   - Enforces the SALARY CAP ($207.8M = NBA first apron): a team can never
 *     spend so much that it can't still fill its 11 roster spots under the cap.
 *   - Bots draft like GMs: value = player OVR + team-fit (fill needs) - cap
 *     strain (don't overpay), chosen with controlled randomness. This keeps the
 *     cap as the real equalizer so top picks don't win every time.
 *
 * Works in the browser (attaches to window.Draft) and in Node (module.exports)
 * so it can be unit-tested from the command line.
 * ========================================================================== */

(function () {
  "use strict";

  var SALARY_CAP = 207800000; // NBA first apron (2025-26)
  var NUM_TEAMS = 30;
  var ROSTER_SIZE = 11;

  /* Bot drafting knobs (tunable). Bots value a player by:
   *   value = ovr + FIT_WEIGHT*fitBonus - CAP_WEIGHT*capStrain
   * then pick with controlled randomness among the top TOP_K. This makes the
   * salary cap the real equalizer and keeps early picks only slightly favored,
   * instead of top picks dominating every time. */
  var BOT = {
    FIT_WEIGHT: 7.0,     // weight on filling unmet team needs (archetype balance)
    CAP_WEIGHT: 0.45,    // penalty per $M a player costs above the even per-slot budget
    TARGET_COVER: 2.0,   // desired coverage per need (a need is "filled" near here)
    TOP_K: 10,           // randomly pick among the TOP_K best-value legal players
    TEMP: 8.0            // softmax temperature in OVR-points (higher = more random)
  };
  // Calibrated so draft-slot -> team-strength correlation ~ -0.26 (was -0.69 with
  // greedy bots): early picks keep a small edge, but any slot can build a contender.

  /* Archetype -> team-need contributions. MIRRORS Sim.NEEDS in sim.js (kept here
   * so draft.js stays standalone / load-order independent). If you edit one, edit
   * both. Used only to steer bot picks toward roster balance. */
  var NEEDS = {
    Shooting:      { "Sniper": 1, "Corner Specialist": 1, "3-and-D": 0.85, "Stretch Big": 0.9, "Gunner": 0.7, "Mid-Range Maestro": 0.3, "Combo Guard": 0.3, "Franchise Cornerstone": 0.4, "Sixth Man": 0.4 },
    Creation:      { "Franchise Cornerstone": 1, "Walking Bucket": 1, "Mid-Range Maestro": 0.9, "Slasher": 0.8, "Free-Throw Merchant": 0.8, "Post Scorer": 0.8, "Sixth Man": 0.7, "Combo Guard": 0.6, "Gunner": 0.5, "Point Forward": 0.5, "Secondary Playmaker": 0.4 },
    Playmaking:    { "Floor General": 1, "Point Center": 1, "Point Forward": 0.9, "Secondary Playmaker": 0.8, "Combo Guard": 0.6, "Franchise Cornerstone": 0.5, "Textbook Backup": 0.4, "Swiss Army Knife": 0.3 },
    PerimeterD:    { "Lockdown Defender": 1, "Ballhawk": 1, "Switchable Defender": 0.9, "3-and-D": 0.85, "Hustle Guy": 0.4, "Glue Guy": 0.35, "Swiss Army Knife": 0.3 },
    RimProtection: { "Rim Protector": 1, "Paint Beast": 0.8, "Switchable Defender": 0.5, "Lob Threat": 0.45, "Stretch Big": 0.2 },
    SizeReb:       { "Rebound Guy": 1, "Paint Beast": 0.9, "Rim Protector": 0.8, "Lob Threat": 0.8, "Hustle Guy": 0.7, "Post Scorer": 0.6, "Stretch Big": 0.55, "Point Center": 0.5, "Point Forward": 0.3 }
  };
  var NEED_KEYS = Object.keys(NEEDS);
  function contribNeed(need, p) {
    var map = NEEDS[need];
    var pr = map[p.primaryArchetype] || 0, sec = map[p.secondaryArchetype] || 0;
    return Math.min(1, pr + 0.5 * sec);
  }

  /* Small seedable pseudo-random generator (mulberry32).
   * Same seed => same draft, which is handy for testing. */
  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* Build the snake draft order as a flat list of team indexes.
   * Round 1: 0,1,2,...,29   Round 2: 29,...,1,0   Round 3: 0,1,...  etc. */
  function buildSnakeOrder(numTeams, rounds) {
    var order = [];
    for (var r = 0; r < rounds; r++) {
      var base = [];
      for (var t = 0; t < numTeams; t++) base.push(t);
      if (r % 2 === 1) base.reverse();
      order = order.concat(base);
    }
    return order;
  }

  /* Reserve cost = sum of the k cheapest available players, EXCLUDING `exclude`.
   * Used to guarantee a team can still fill its remaining spots after a pick. */
  function cheapestReserve(availableAsc, k, exclude) {
    var sum = 0, count = 0;
    for (var i = 0; i < availableAsc.length && count < k; i++) {
      if (availableAsc[i] === exclude) continue;
      sum += availableAsc[i].salary;
      count++;
    }
    return sum;
  }

  // Small per-remaining-slot safety buffer. The reserve below uses the cheapest
  // players available NOW, but other teams may grab some before this team picks
  // again, so the real fill cost can be a touch higher. This buffer absorbs that
  // (without it, ~0.5% of drafts left one team a hair over the cap).
  var FILL_SAFETY = 400000;

  /* Is it legal for a team to draft player `p` right now?
   * Legal = after taking p, the team can still fill its other open slots with
   * the cheapest available players (plus a safety buffer) without exceeding cap. */
  function isLegalPick(p, capLeft, availableAsc, slotsLeft) {
    var slotsAfter = slotsLeft - 1; // spots still to fill after taking p
    var reserve = cheapestReserve(availableAsc, slotsAfter, p);
    return p.salary + reserve + slotsAfter * FILL_SAFETY <= capLeft;
  }

  /* A player's draft value. Uses the composite `rating` from rating.js when it
   * has been computed; falls back to salary (Phase 2 behavior) if not. */
  function valueOf(p) { return (typeof p.rating === "number") ? p.rating : p.salary; }

  /* Greedy "best available" by quality (kept for tests / backward-compat). */
  function pickBestAvailable(capLeft, available, slotsLeft) {
    var asc = available.slice().sort(function (a, b) { return a.salary - b.salary; });
    var byValue = available.slice().sort(function (a, b) { return valueOf(b) - valueOf(a); });
    for (var i = 0; i < byValue.length; i++) {
      if (isLegalPick(byValue[i], capLeft, asc, slotsLeft)) return byValue[i];
    }
    return asc[0] || null; // fallback (shouldn't happen given cap headroom)
  }

  /* Pick one of the top-K scored candidates via softmax weighting (randomness). */
  function pickWeighted(scored, rng, K, temp) {
    scored.sort(function (a, b) { return b.value - a.value; });
    var top = scored.slice(0, Math.min(K, scored.length));
    var best = top[0].value;
    var weights = top.map(function (c) { return Math.exp((c.value - best) / temp); });
    var sum = weights.reduce(function (a, b) { return a + b; }, 0);
    var r = rng() * sum, acc = 0;
    for (var i = 0; i < top.length; i++) { acc += weights[i]; if (r <= acc) return top[i].cand; }
    return top[0].cand;
  }

  /* Smart bot pick (the default chooser): value = quality (OVR) + fit (fills the
   * roster's unmet needs) - cap strain (overspending vs the even per-slot budget),
   * chosen with controlled randomness. Only considers cap-legal candidates. */
  function botPick(capLeft, available, slotsLeft, team, rng) {
    var asc = available.slice().sort(function (a, b) { return a.salary - b.salary; });
    var budgetPerSlot = capLeft / slotsLeft;

    // Team's current need coverage from already-drafted players, and the gap to target.
    var cover = {}, gap = {};
    NEED_KEYS.forEach(function (n) { cover[n] = 0; });
    team.roster.forEach(function (p) { NEED_KEYS.forEach(function (n) { cover[n] += contribNeed(n, p); }); });
    NEED_KEYS.forEach(function (n) { gap[n] = Math.max(0, BOT.TARGET_COVER - cover[n]); });

    var scored = [];
    for (var i = 0; i < available.length; i++) {
      var p = available[i];
      if (!isLegalPick(p, capLeft, asc, slotsLeft)) continue;
      var fitBonus = 0;
      NEED_KEYS.forEach(function (n) { fitBonus += gap[n] * contribNeed(n, p); });
      var capStrain = Math.max(0, (p.salary - budgetPerSlot) / 1e6);
      var value = (p.ovr || 0) + BOT.FIT_WEIGHT * fitBonus - BOT.CAP_WEIGHT * capStrain;
      scored.push({ cand: p, value: value });
    }
    if (!scored.length) return asc[0] || null;
    return pickWeighted(scored, (rng || Math.random), BOT.TOP_K, BOT.TEMP);
  }

  /* Run a full draft.
   * opts: { players, numTeams, rosterSize, cap, seed, userSlot, userPickFn }
   *   - userSlot: 1-based draft slot for you; omit for random.
   *   - userPickFn(capLeft, available, slotsLeft) -> player : lets a UI inject
   *     the human pick. Defaults to pickBestAvailable (auto-draft placeholder).
   * Returns { teams, picks, userTeamIndex, cap, rosterSize }. */
  function runDraft(opts) {
    opts = opts || {};
    var players = opts.players;
    if (!players || !players.length) throw new Error("runDraft: no players provided");
    var numTeams = opts.numTeams || NUM_TEAMS;
    var rosterSize = opts.rosterSize || ROSTER_SIZE;
    var cap = opts.cap || SALARY_CAP;
    var seed = (opts.seed != null) ? opts.seed : (Date.now() >>> 0);
    var rng = mulberry32(seed);
    var userPickFn = opts.userPickFn || botPick;

    // Build teams.
    var teams = [];
    for (var i = 0; i < numTeams; i++) {
      teams.push({ id: i, name: "Manager " + (i + 1), isUser: false, roster: [], spent: 0 });
    }

    // Assign the user a draft slot (1-based input -> 0-based index).
    var userIndex = (opts.userSlot != null)
      ? (opts.userSlot - 1)
      : Math.floor(rng() * numTeams);
    teams[userIndex].isUser = true;
    teams[userIndex].name = "YOU";

    // Draft.
    var available = players.slice();
    var order = buildSnakeOrder(numTeams, rosterSize);
    var picks = [];
    for (var pickNo = 0; pickNo < order.length; pickNo++) {
      var team = teams[order[pickNo]];
      var slotsLeft = rosterSize - team.roster.length;
      var capLeft = cap - team.spent;
      var chooser = team.isUser ? userPickFn : botPick;
      var player = chooser(capLeft, available, slotsLeft, team, rng);
      if (!player) throw new Error("No legal pick for team " + team.id + " at pick " + (pickNo + 1));

      team.roster.push(player);
      team.spent += player.salary;
      var idx = available.indexOf(player);
      if (idx !== -1) available.splice(idx, 1);

      picks.push({
        overall: pickNo + 1,
        round: Math.floor(pickNo / numTeams) + 1,
        teamIndex: team.id,
        isUser: team.isUser,
        player: player
      });
    }

    return { teams: teams, picks: picks, userTeamIndex: userIndex, cap: cap, rosterSize: rosterSize };
  }

  /* Interactive, step-able draft for the live UI. Same setup as runDraft, but
   * the caller drives it pick-by-pick so a human can pick on the clock.
   * Returns a controller object (see methods below). */
  function createDraft(opts) {
    opts = opts || {};
    var players = opts.players;
    if (!players || !players.length) throw new Error("createDraft: no players");
    var numTeams = opts.numTeams || NUM_TEAMS;
    var rosterSize = opts.rosterSize || ROSTER_SIZE;
    var cap = opts.cap || SALARY_CAP;
    var seed = (opts.seed != null) ? opts.seed : (Date.now() >>> 0);
    var rng = mulberry32(seed);

    var teams = [];
    for (var i = 0; i < numTeams; i++) teams.push({ id: i, name: "Manager " + (i + 1), isUser: false, roster: [], spent: 0 });
    var userIndex = (opts.userSlot != null) ? (opts.userSlot - 1) : Math.floor(rng() * numTeams);
    teams[userIndex].isUser = true; teams[userIndex].name = "YOU";

    var available = players.slice();
    var order = buildSnakeOrder(numTeams, rosterSize);
    var pickNo = 0, picks = [];

    function done() { return pickNo >= order.length; }
    function onClock() { return done() ? null : teams[order[pickNo]]; }
    function legalFor(team) {
      var slotsLeft = rosterSize - team.roster.length, capLeft = cap - team.spent;
      var asc = available.slice().sort(function (a, b) { return a.salary - b.salary; });
      return available.filter(function (p) { return isLegalPick(p, capLeft, asc, slotsLeft); });
    }
    function assign(team, player) {
      team.roster.push(player); team.spent += player.salary;
      var idx = available.indexOf(player); if (idx !== -1) available.splice(idx, 1);
      var rec = { overall: pickNo + 1, round: Math.floor(pickNo / numTeams) + 1, teamIndex: team.id, isUser: team.isUser, player: player };
      picks.push(rec); pickNo++; return rec;
    }

    return {
      teams: teams, picks: picks, userTeamIndex: userIndex, cap: cap, rosterSize: rosterSize, numTeams: numTeams,
      available: function () { return available; },
      done: done,
      onClock: onClock,
      isUserTurn: function () { var t = onClock(); return !!t && t.isUser; },
      info: function () { return done() ? null : { round: Math.floor(pickNo / numTeams) + 1, overall: pickNo + 1, team: onClock() }; },
      legalForCurrent: function () { var t = onClock(); return t ? legalFor(t) : []; },
      // Make the human pick (must be a cap-legal available player).
      submitUserPick: function (player) {
        var t = onClock();
        if (!t || !t.isUser) throw new Error("not the user's turn");
        var slotsLeft = rosterSize - t.roster.length, capLeft = cap - t.spent;
        var asc = available.slice().sort(function (a, b) { return a.salary - b.salary; });
        if (!isLegalPick(player, capLeft, asc, slotsLeft)) throw new Error("illegal pick (cap)");
        return assign(t, player);
      },
      // Advance exactly one bot pick (caller checks it's not the user's turn).
      stepBot: function () {
        var t = onClock(); if (!t) return null;
        var player = botPick(cap - t.spent, available, rosterSize - t.roster.length, t, rng);
        return assign(t, player);
      },
      // Auto-pick the rest (including the user's remaining picks) via botPick.
      autoFinish: function () { while (!done()) { var t = onClock(); assign(t, botPick(cap - t.spent, available, rosterSize - t.roster.length, t, rng)); } },
      // Shape compatible with runDraft() for feeding the simulation.
      result: function () { return { teams: teams, picks: picks, userTeamIndex: userIndex, cap: cap, rosterSize: rosterSize }; }
    };
  }

  /* Sanity-check a completed draft. Returns { ok, errors[] }. */
  function verifyDraft(result) {
    var errors = [];
    result.teams.forEach(function (t) {
      if (t.roster.length !== result.rosterSize) {
        errors.push(t.name + " has " + t.roster.length + " players (expected " + result.rosterSize + ")");
      }
      if (t.spent > result.cap) {
        errors.push(t.name + " is over the cap: $" + t.spent.toLocaleString());
      }
    });
    // No player drafted twice.
    var seen = {};
    result.picks.forEach(function (pk) {
      if (seen[pk.player.name]) errors.push("Duplicate pick: " + pk.player.name);
      seen[pk.player.name] = true;
    });
    return { ok: errors.length === 0, errors: errors };
  }

  var api = {
    SALARY_CAP: SALARY_CAP,
    NUM_TEAMS: NUM_TEAMS,
    ROSTER_SIZE: ROSTER_SIZE,
    mulberry32: mulberry32,
    buildSnakeOrder: buildSnakeOrder,
    pickBestAvailable: pickBestAvailable,
    botPick: botPick,
    isLegalPick: isLegalPick,
    runDraft: runDraft,
    createDraft: createDraft,
    verifyDraft: verifyDraft,
    BOT: BOT,
    NEEDS: NEEDS,
    NEED_KEYS: NEED_KEYS,
    contribNeed: contribNeed
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.Draft = api;
})();
