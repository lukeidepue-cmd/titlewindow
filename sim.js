/* ============================================================================
 * sim.js — Phase 3: season + playoff simulation.
 *
 * Pipeline:
 *   1. TEAM STRENGTH = OVR (70%) + FIT (30%), each standardized across the 30
 *      teams, combined, then mapped to a NET RATING (point differential).
 *        - OVR: minutes-weighted (5 starters + 6 bench, by lineup slot) avg player OVR.
 *               => starters dominate; deep-bench minutes taper off.
 *        - FIT: how well the rotation covers 6 team needs (shooting, creation,
 *               playmaking, perimeter D, rim protection, size/reb) via archetypes.
 *               => an unbalanced roster (e.g. all guards) is dragged down.
 *   2. GAME: margin ~ Normal(netA - netB + homeEdge, SIGMA); positive = home win.
 *      The SIGMA term is the upset engine — better team usually (not always) wins.
 *   3. SEASON: balanced 82-game schedule (circle method) -> records.
 *   4. PLAYOFFS: top 16 seeded, best-of-7 each round (2-2-1-1-1 home pattern).
 *
 * Tunable constants are grouped at the top. Works in browser + Node.
 * ========================================================================== */

(function () {
  "use strict";

  // ---- Tunable knobs (mutable via Sim.setConfig for calibration) ----
  var CFG = {
    W_OVR: 0.70,        // OVR's share of team strength (the rest is fit)
    W_FIT: 0.30,
    NET_STD: 2.8,       // std of regular-season team net ratings (record spread)
    SIGMA: 12.0,        // std of a single REGULAR-SEASON game margin
    PLAYOFF_SIGMA: 22.0,// std of a single PLAYOFF game margin (high on purpose: "anything can happen in the playoffs" — flattens title odds toward NBA-like ~28% favorite without compressing regular-season records)
    HOME_EDGE: 2.5      // home-court advantage, in points
  };
  function setConfig(o) { for (var k in o) if (o.hasOwnProperty(k)) CFG[k] = o[k]; }
  var ROTATION_MINUTES = [35, 35, 35, 35, 35, 23, 19, 16, 10, 7, 3]; // by slot (5 starters + 6 bench)
  var ROTATION_TOTAL = ROTATION_MINUTES.reduce(function (a, b) { return a + b; }, 0); // normalizer for true minutes-weighted averages

  // Which archetypes satisfy each team "need", and how well (0..1).
  // Archetype -> team-need contributions (mirrors the map in draft.js; matches
  // the labels assigned by archetypes.js). Roles not listed (Veteran Leader,
  // Max Contract, Deep Bench, etc.) intentionally add ~nothing to team fit.
  var NEEDS = {
    Shooting:      { "Sniper": 1, "Corner Specialist": 1, "3-and-D": 0.85, "Stretch Big": 0.9, "Gunner": 0.7, "Mid-Range Maestro": 0.3, "Combo Guard": 0.3, "Franchise Cornerstone": 0.4, "Sixth Man": 0.4 },
    Creation:      { "Franchise Cornerstone": 1, "Walking Bucket": 1, "Mid-Range Maestro": 0.9, "Slasher": 0.8, "Free-Throw Merchant": 0.8, "Post Scorer": 0.8, "Sixth Man": 0.7, "Combo Guard": 0.6, "Gunner": 0.5, "Point Forward": 0.5, "Secondary Playmaker": 0.4 },
    Playmaking:    { "Floor General": 1, "Point Center": 1, "Point Forward": 0.9, "Secondary Playmaker": 0.8, "Combo Guard": 0.6, "Franchise Cornerstone": 0.5, "Textbook Backup": 0.4, "Swiss Army Knife": 0.3 },
    PerimeterD:    { "Lockdown Defender": 1, "Ballhawk": 1, "Switchable Defender": 0.9, "3-and-D": 0.85, "Hustle Guy": 0.4, "Glue Guy": 0.35, "Swiss Army Knife": 0.3 },
    RimProtection: { "Rim Protector": 1, "Paint Beast": 0.8, "Switchable Defender": 0.5, "Lob Threat": 0.45, "Stretch Big": 0.2 },
    SizeReb:       { "Rebound Guy": 1, "Paint Beast": 0.9, "Rim Protector": 0.8, "Lob Threat": 0.8, "Hustle Guy": 0.7, "Post Scorer": 0.6, "Stretch Big": 0.55, "Point Center": 0.5, "Point Forward": 0.3 }
  };
  var NEED_TARGET = 0.33; // coverage at/above this fully satisfies a need

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function gauss(rng) { var u = 1 - rng(), v = rng(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

  // Rotation: assign minutes by rank. `order` (optional) is an explicit player
  // ordering (starters first) — used so the USER's chosen lineup drives minutes;
  // without it, the roster is ranked by rating (how bots are rotated).
  function rotation(team, order) {
    var arr = order || team.roster.slice().sort(function (a, b) { return (b.rating || 0) - (a.rating || 0); });
    return arr.map(function (p, i) { return { player: p, min: ROTATION_MINUTES[i] || 0 }; });
  }

  function teamOvr(rot) {
    var s = 0; rot.forEach(function (x) { s += (x.player.ovr || 0) * x.min; });
    return s / ROTATION_TOTAL;
  }

  function contrib(need, p) {
    var map = NEEDS[need];
    var pr = map[p.primaryArchetype] || 0;
    var sec = map[p.secondaryArchetype] || 0;
    return Math.min(1, pr + 0.5 * sec);
  }
  function teamFit(rot) {
    var total = 0, needs = Object.keys(NEEDS);
    needs.forEach(function (need) {
      var cov = 0;
      rot.forEach(function (x) { cov += (x.min / ROTATION_TOTAL) * contrib(need, x.player); });
      total += Math.min(cov / NEED_TARGET, 1); // cap: no benefit to over-stacking one need
    });
    return total / needs.length; // 0..1, higher = more balanced
  }

  function stdize(vals) {
    var m = vals.reduce(function (a, b) { return a + b; }, 0) / vals.length;
    var sd = Math.sqrt(vals.reduce(function (a, b) { return a + (b - m) * (b - m); }, 0) / vals.length) || 1;
    return vals.map(function (v) { return (v - m) / sd; });
  }

  /* Compute each team's strength. Returns array aligned to teams:
   * { teamOvr, fit, power, netRating }. */
  function computeStrength(teams, opts) {
    opts = opts || {};
    var orders = opts.lineupOrders || {}; // teamIndex -> explicit player order (starters first)
    var rots = teams.map(function (t, i) { return rotation(t, orders[i]); });
    var ovrs = rots.map(teamOvr);
    var fits = rots.map(teamFit);
    var zO = stdize(ovrs), zF = stdize(fits);
    var power = zO.map(function (z, i) { return CFG.W_OVR * z + CFG.W_FIT * zF[i]; });
    var zP = stdize(power); // re-standardize so NET_STD controls absolute spread
    return teams.map(function (t, i) {
      return { teamOvr: ovrs[i], fit: fits[i], power: power[i], netRating: CFG.NET_STD * zP[i] };
    });
  }

  // Balanced 82-game schedule via the circle method. Home/away is assigned by
  // giving home to whichever team has fewer home games so far, so every team
  // ends with ~41 home games (a naive parity rule left a 29–53 home-game spread,
  // which handed extra wins to certain team indexes regardless of roster).
  function buildSchedule(numTeams, rounds) {
    var rot = []; for (var i = 1; i < numTeams; i++) rot.push(i);
    var games = [];
    var homeCount = new Array(numTeams).fill(0);
    for (var r = 0; r < rounds; r++) {
      var day = [0].concat(rot);
      for (var k = 0; k < numTeams / 2; k++) {
        var a = day[k], b = day[numTeams - 1 - k];
        var aHome = (homeCount[a] !== homeCount[b]) ? (homeCount[a] < homeCount[b]) : ((r + k) % 2 === 0);
        if (aHome) { games.push([a, b]); homeCount[a]++; } // [home, away]
        else { games.push([b, a]); homeCount[b]++; }
      }
      rot.unshift(rot.pop()); // rotate
    }
    return games;
  }

  function simGame(homeNet, awayNet, rng, sigma) {
    return (homeNet - awayNet + CFG.HOME_EDGE) + sigma * gauss(rng) > 0; // true = home wins
  }

  function bestOf7(hiSeed, loSeed, nets, rng) {
    var pattern = [hiSeed, hiSeed, loSeed, loSeed, hiSeed, loSeed, hiSeed]; // 2-2-1-1-1
    var w = {}; w[hiSeed] = 0; w[loSeed] = 0;
    for (var g = 0; g < 7; g++) {
      var home = pattern[g], away = (home === hiSeed) ? loSeed : hiSeed;
      var homeWins = simGame(nets[home], nets[away], rng, CFG.PLAYOFF_SIGMA);
      var winner = homeWins ? home : away;
      w[winner]++;
      if (w[hiSeed] === 4) return hiSeed;
      if (w[loSeed] === 4) return loSeed;
    }
    return w[hiSeed] > w[loSeed] ? hiSeed : loSeed;
  }

  // Standard 16-seed bracket order (keeps seeds 1 & 2 apart until the final).
  var BRACKET_SEEDS = [1, 16, 8, 9, 5, 12, 4, 13, 3, 14, 6, 11, 7, 10, 2, 15];
  var ROUND_NAME = { 16: "1st Round", 8: "2nd Round", 4: "Semifinals", 2: "Finals" };

  /* Simulate one full season + playoffs.
   * Returns { wins[], standings[], result{teamIndex->placement}, champion, schedule }. */
  function simSeason(teams, nets, schedule, rng) {
    var n = teams.length;
    var wins = new Array(n).fill(0), losses = new Array(n).fill(0);
    for (var i = 0; i < schedule.length; i++) {
      var h = schedule[i][0], a = schedule[i][1];
      if (simGame(nets[h], nets[a], rng, CFG.SIGMA)) { wins[h]++; losses[a]++; } else { wins[a]++; losses[h]++; }
    }
    var order = teams.map(function (_, i) { return i; }).sort(function (x, y) {
      return (wins[y] - wins[x]) || (nets[y] - nets[x]);
    });
    var result = {}; order.forEach(function (ti, seed) { if (seed >= 16) result[ti] = "Missed Playoffs"; });

    // Build round-of-16 from seeds.
    var bracket = BRACKET_SEEDS.map(function (s) { return order[s - 1]; }); // team indices, paired (0,1),(2,3)...
    var round = bracket, roundSize = 16;
    while (roundSize > 1) {
      var next = [];
      for (var m = 0; m < round.length; m += 2) {
        var t1 = round[m], t2 = round[m + 1];
        // higher seed = better regular-season finish = earlier in `order`
        var hi = order.indexOf(t1) < order.indexOf(t2) ? t1 : t2;
        var lo = (hi === t1) ? t2 : t1;
        var winner = bestOf7(hi, lo, nets, rng);
        var loser = (winner === hi) ? lo : hi;
        result[loser] = ROUND_NAME[roundSize];
        next.push(winner);
      }
      round = next; roundSize /= 2;
    }
    var champion = round[0];
    result[champion] = "Champion";
    return { wins: wins, losses: losses, standings: order, result: result, champion: champion };
  }

  /* One season with a fresh random seed (or provided). */
  function runSeason(teams, opts) {
    opts = opts || {};
    var strength = opts.strength || computeStrength(teams);
    var nets = strength.map(function (s) { return s.netRating; });
    var rng = mulberry32(opts.seed != null ? opts.seed : (Date.now() >>> 0));
    var schedule = opts.schedule || buildSchedule(teams.length, 82);
    var sea = simSeason(teams, nets, schedule, rng);
    return { strength: strength, wins: sea.wins, losses: sea.losses, standings: sea.standings, result: sea.result, champion: sea.champion };
  }

  /* Monte Carlo: simulate N seasons, return per-team title/finals/playoff odds + avg wins. */
  function monteCarlo(teams, N, opts) {
    opts = opts || {};
    var strength = opts.strength || computeStrength(teams);
    var nets = strength.map(function (s) { return s.netRating; });
    var schedule = buildSchedule(teams.length, 82);
    var rng = opts.seed != null ? mulberry32(opts.seed) : Math.random;
    var n = teams.length;
    var titles = new Array(n).fill(0), finals = new Array(n).fill(0),
        playoffs = new Array(n).fill(0), winSum = new Array(n).fill(0);
    for (var s = 0; s < N; s++) {
      var sea = simSeason(teams, nets, schedule, rng);
      for (var i = 0; i < n; i++) {
        winSum[i] += sea.wins[i];
        if (sea.result[i] !== "Missed Playoffs") playoffs[i]++;
        if (sea.result[i] === "Champion" || sea.result[i] === "Finals") finals[i]++;
      }
      titles[sea.champion]++;
    }
    return teams.map(function (_, i) {
      return { titlePct: titles[i] / N, finalsPct: finals[i] / N, playoffPct: playoffs[i] / N, avgWins: winSum[i] / N };
    });
  }

  var api = {
    computeStrength: computeStrength, runSeason: runSeason, monteCarlo: monteCarlo,
    buildSchedule: buildSchedule, NEEDS: NEEDS, setConfig: setConfig, config: CFG
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.Sim = api;
})();
