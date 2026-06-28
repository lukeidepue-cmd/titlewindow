/* ============================================================================
 * archetypes.js — assigns each player a PRIMARY and SECONDARY archetype (role).
 *
 * Big taxonomy (~30 roles) modeled on the community "player archetypes" video,
 * mapped to stats so they can be auto-assigned. Each archetype has a score built
 * from normalized (z-scored) stats + position/role gates; the two highest scores
 * become primary/secondary. EVERY player who logged minutes gets a real pair;
 * the handful with no stats get "Deep Bench".
 *
 * A few archetypes from the video are pure vibes (Vibes Guy, Trash Talker, Ref's
 * Enemy, Breakout Loading, Trade-Block Regular) and CANNOT be derived from box
 * stats, so they're intentionally omitted.
 *
 * The archetype -> team-need mapping used by the simulation/bots lives in sim.js
 * and draft.js (Sim.NEEDS / Draft.NEEDS). If you add an archetype here, add it
 * there too or it won't count toward team fit.
 *
 * Works in browser (window.Archetypes) and Node.
 * ========================================================================== */

(function () {
  "use strict";

  var LABEL = {
    FRANCHISE_CORNERSTONE: "Franchise Cornerstone", WALKING_BUCKET: "Walking Bucket",
    MIDRANGE_MAESTRO: "Mid-Range Maestro", SLASHER: "Slasher", FREE_THROW_MERCHANT: "Free-Throw Merchant",
    SIXTH_MAN: "Sixth Man", GUNNER: "Gunner", SNIPER: "Sniper", CORNER_SPECIALIST: "Corner Specialist",
    THREE_AND_D: "3-and-D", STRETCH_BIG: "Stretch Big", FLOOR_GENERAL: "Floor General",
    COMBO_GUARD: "Combo Guard", SECONDARY_PLAYMAKER: "Secondary Playmaker", POINT_FORWARD: "Point Forward",
    POINT_CENTER: "Point Center", LOCKDOWN_DEFENDER: "Lockdown Defender", BALLHAWK: "Ballhawk",
    SWITCHABLE_DEFENDER: "Switchable Defender", RIM_PROTECTOR: "Rim Protector", POST_SCORER: "Post Scorer",
    LOB_THREAT: "Lob Threat", PAINT_BEAST: "Paint Beast", REBOUND_GUY: "Rebound Guy",
    SWISS_ARMY_KNIFE: "Swiss Army Knife", HUSTLE_GUY: "Hustle Guy", GLUE_GUY: "Glue Guy",
    TEXTBOOK_BACKUP: "Textbook Backup", VETERAN_LEADER: "Veteran Leader",
    MAX_MIN_IMPACT: "Max Contract, Min Impact", DEEP_BENCH: "Deep Bench"
  };

  function firstPos(p) { return String(p.pos || "").split("-")[0].trim().toUpperCase(); }
  function played(p) { return p.played !== false && (p.gamesPlayed || 0) > 0; }
  function bigBias(pos) { return { C: 1.0, PF: 0.65, SF: 0.25, SG: 0, PG: 0 }[pos] || 0.3; }
  function guardBias(pos) { return { PG: 1.0, SG: 0.85, SF: 0.3, PF: 0.1, C: 0 }[pos] || 0.5; }
  function perimBias(pos) { return { PG: 1.0, SG: 1.0, SF: 0.9, PF: 0.5, C: 0.1 }[pos] || 0.6; }
  function wingBias(pos) { return { SF: 1.0, SG: 0.7, PF: 0.6, PG: 0.3, C: 0.2 }[pos] || 0.5; }

  var Z_STATS = ["ppg","rpg","apg","spg","bpg","mpg","per","usg","ws48","bpm","ts","threePA","threePct",
                 "threePAr","ftr","orbPct","rebPct","astPct","stlPct","blkPct","salary","age","ovr"];

  function buildZ(pool) {
    var m = {};
    Z_STATS.forEach(function (k) {
      var v = pool.map(function (p) { return p[k] || 0; });
      var mean = v.reduce(function (a, b) { return a + b; }, 0) / v.length;
      var sd = Math.sqrt(v.reduce(function (a, b) { return a + (b - mean) * (b - mean); }, 0) / v.length) || 1;
      m[k] = { mean: mean, sd: sd };
    });
    return function (p, k) { return (((p[k] || 0) - m[k].mean) / m[k].sd); };
  }

  function scoreArchetypes(p, z) {
    var pos = firstPos(p), big = bigBias(pos), gd = guardBias(pos), per = perimBias(pos), wing = wingBias(pos);
    var mpg = p.mpg || 0, age = p.age || 0, realBig = big >= 0.6 && (p.rebPct || 0) >= 8.5;
    var s = {};

    // ---- Lead playmaking ----
    s.FLOOR_GENERAL    = gd * (1.3 * z(p,"astPct") + 0.9 * z(p,"apg") + 0.2 * z(p,"usg") + 0.2 * z(p,"mpg"));
    s.COMBO_GUARD      = gd * (0.8 * z(p,"ppg") + 0.5 * z(p,"usg") + 0.45 * z(p,"astPct") + 0.2 * z(p,"threePct"));
    s.SECONDARY_PLAYMAKER = per * (0.9 * z(p,"astPct") + 0.45 * z(p,"ppg") - 0.4 * z(p,"usg")) + (mpg < 30 ? 0.4 : 0);
    s.POINT_FORWARD    = (pos === "SF" || pos === "PF" ? 1 : 0.2) * (1.2 * z(p,"astPct") + 0.6 * z(p,"ppg") + 0.3 * z(p,"rebPct"));
    s.POINT_CENTER     = (pos === "C" ? 1 : 0) * (1.5 * z(p,"astPct") + 0.3 * z(p,"ppg"));

    // ---- Scorers ----
    s.FRANCHISE_CORNERSTONE = z(p,"ovr") > 1.6 ? (1.5 * z(p,"ovr") + 0.4 * z(p,"usg") + 0.3 * z(p,"mpg") + 0.3 * z(p,"salary")) : -5;
    s.WALKING_BUCKET   = 1.3 * z(p,"ppg") + 0.6 * z(p,"usg") - 0.5 * z(p,"astPct") + 0.2 * z(p,"mpg");
    s.MIDRANGE_MAESTRO = 1.0 * z(p,"ppg") - 0.9 * z(p,"threePAr") - 0.2 * z(p,"ftr") + 0.3 * z(p,"usg");
    s.SLASHER          = (per * 0.9 + big * 0.5) * (1.2 * z(p,"ftr") - 0.8 * z(p,"threePAr") + 0.85 * z(p,"ppg") + 0.3 * z(p,"usg")) + 0.3;
    s.FREE_THROW_MERCHANT = (per * 0.85 + 0.15) * (1.2 * z(p,"ftr") + 0.55 * z(p,"ppg") + 0.2 * z(p,"usg"));
    s.SIXTH_MAN        = (mpg >= 14 && mpg <= 28.5) ? (1.0 + 0.7 * z(p,"ppg") + 0.5 * z(p,"usg")) : -5;
    s.GUNNER           = 1.0 * z(p,"threePA") + 0.6 * z(p,"usg") - 0.5 * z(p,"ts");

    // ---- Shooters ----
    s.SNIPER           = 1.3 * z(p,"threePA") + 1.0 * z(p,"threePct") + 0.2 * z(p,"threePAr");
    s.CORNER_SPECIALIST= per * (0.5 * z(p,"threePAr") + 0.8 * z(p,"threePct") - 0.6 * z(p,"usg")) + ((p.threePAr || 0) >= 0.55 && (p.usg || 99) <= 16 && (p.threePct || 0) >= 0.36 ? 0.6 : 0);
    s.THREE_AND_D      = per * (0.8 * z(p,"threePct") + 0.45 * z(p,"threePA") + 1.0 * z(p,"stlPct") + 0.2 * z(p,"blkPct") - 0.3 * z(p,"usg"));
    s.STRETCH_BIG      = big * (1.3 * z(p,"threePA") + 1.0 * z(p,"threePct"))
                         + (realBig && (p.threePA||0) >= 3 && (p.threePct||0) >= 0.34 ? 1.6 : 0)
                         + (realBig && (p.threePA||0) >= 2 && (p.threePct||0) >= 0.33 ? 0.6 : 0);

    // ---- Defense ----
    s.LOCKDOWN_DEFENDER= per * (1.5 * z(p,"stlPct") + 0.5 * z(p,"spg") + 0.3 * z(p,"blkPct") - 0.5 * z(p,"usg") - 0.3 * z(p,"ppg")) + 0.3;
    s.BALLHAWK         = 1.3 * z(p,"stlPct") + 0.7 * z(p,"spg") - 0.2 * z(p,"usg");
    s.SWITCHABLE_DEFENDER = (pos === "SF" || pos === "PF" || pos === "C" ? 1 : 0.5) * (0.9 * z(p,"stlPct") + 0.9 * z(p,"blkPct") + 0.3 * z(p,"rebPct") - 0.2 * z(p,"usg"));
    s.RIM_PROTECTOR    = 1.4 * z(p,"blkPct") + 0.6 * z(p,"bpg") + big * 0.3 + 0.3 * z(p,"rebPct") - 0.2 * z(p,"usg");

    // ---- Bigs ----
    s.POST_SCORER      = big * (1.15 * z(p,"usg") + 1.05 * z(p,"ppg") - 0.35 * z(p,"threePAr") + 0.3 * z(p,"ftr")) + (big >= 0.6 ? 0.3 : 0);
    s.LOB_THREAT       = big * (0.9 * z(p,"orbPct") + 0.8 * z(p,"ts") - 0.8 * z(p,"threePAr") - 0.4 * z(p,"usg") + 0.4 * z(p,"bpg"));
    s.PAINT_BEAST      = big * (0.7 * z(p,"orbPct") + 0.7 * z(p,"blkPct") + 0.6 * z(p,"rebPct") + 0.4 * z(p,"ppg") - 0.6 * z(p,"threePAr"));
    s.REBOUND_GUY      = 1.5 * z(p,"rebPct") + 0.6 * z(p,"orbPct") - 0.4 * z(p,"usg") - 0.4 * z(p,"ppg");

    // ---- Versatile / role ----
    var cats = [z(p,"ppg"), z(p,"rpg"), z(p,"apg"), z(p,"spg"), z(p,"bpg")];
    var sumPos = cats.reduce(function (a, c) { return a + Math.max(0, Math.min(c, 1.3)); }, 0);
    s.SWISS_ARMY_KNIFE = sumPos - 0.7 * Math.max.apply(null, cats) + (mpg >= 24 ? 0.3 : 0);
    s.HUSTLE_GUY       = 0.9 * z(p,"orbPct") + 0.7 * z(p,"rebPct") + 0.4 * z(p,"stlPct") - 0.45 * z(p,"usg") - 0.3 * z(p,"ppg");
    s.GLUE_GUY         = 0.5 - 0.7 * z(p,"usg") + 0.35 * z(p,"ts") + 0.3 * z(p,"stlPct") + 0.2 * z(p,"threePct") - 0.3 * z(p,"ppg");
    s.TEXTBOOK_BACKUP  = (mpg >= 12 && mpg < 26) ? (0.8 + 0.7 * z(p,"astPct") - 0.4 * z(p,"usg") + 0.2 * z(p,"ts")) : -5;
    s.VETERAN_LEADER   = age >= 33 ? ((age - 32) * 0.6 + 0.2 * z(p,"ts") - 0.25 * z(p,"usg") - 0.2 * z(p,"mpg")) : -5;
    s.MAX_MIN_IMPACT   = (z(p,"salary") > 0.8 && z(p,"ovr") < 0.3) ? (0.8 + z(p,"salary") - 1.0 * z(p,"ovr")) : -5;

    return s;
  }

  var POS_FALLBACK = { C: "RIM_PROTECTOR", PF: "STRETCH_BIG", SF: "THREE_AND_D", SG: "COMBO_GUARD", PG: "COMBO_GUARD" };

  /* Assign primary/secondary archetypes to every player. Requires .ovr/.rating
   * computed (call Rating.computeRatings first). Mutates and returns players. */
  function assign(players, opts) {
    var pool = players.filter(played);
    if (!pool.length) return players;
    var z = buildZ(pool);

    players.forEach(function (p) {
      if (!played(p)) {
        p.primaryArchetype = LABEL.DEEP_BENCH;
        p.secondaryArchetype = LABEL[POS_FALLBACK[firstPos(p)] || "COMBO_GUARD"];
        return;
      }
      var s = scoreArchetypes(p, z);
      var order = Object.keys(s).sort(function (a, b) { return s[b] - s[a]; });
      p.primaryArchetype = LABEL[order[0]];
      p.secondaryArchetype = LABEL[order[1]];
    });
    return players;
  }

  var api = { assign: assign, scoreArchetypes: scoreArchetypes, LABEL: LABEL };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.Archetypes = api;
})();
