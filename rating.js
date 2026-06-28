/* ============================================================================
 * rating.js — turns each player's raw stats into a single "value" number that
 * the draft bots use to decide who's best.
 *
 * It is a WEIGHTED COMBINATION of 9 stats (not just one). The all-in-one
 * impact metrics (BPM, WS/48, PER) carry the most weight because they already
 * fold in efficiency and role; the box-score stats and usage carry less.
 *
 * HOW IT WORKS (plain english):
 *   1. For each stat, we measure how far above/below average a player is, in
 *      "standard deviations" (a z-score). This puts every stat on the same
 *      scale even though PPG (~0-35) and WS/48 (~0-0.3) look totally different.
 *   2. We multiply each z-score by its weight and add them up = the composite.
 *   3. We map the composite onto a friendly 0-99 "OVR" (like a 2K rating).
 *
 * TWEAK THE WEIGHTS below to change how bots value players. They should sum to
 * ~1.0. Want assists to matter more? Bump `apg`. Think usage is overrated?
 * Lower `usg`. (EPM isn't here — its data is paywalled; BPM stands in for it.)
 *
 * Works in the browser (window.Rating) and in Node (module.exports).
 * ========================================================================== */

(function () {
  "use strict";

  var WEIGHTS = {
    // Scoring + role — what makes someone a real contributor / star (53%).
    ppg:  0.24, // points per game — primary value signal
    mpg:  0.18, // minutes per game — "role"/coach trust; separates starters from backups
    usg:  0.11, // usage rate — share of offense they shoulder (star-ish responsibility)
    // Balanced impact (15%).
    bpm:  0.15, // Box Plus/Minus — best all-round box metric (kept, not dominant)
    // Playmaking + defense (20%).
    apg:  0.10, // assists per game
    spg:  0.06, // steals per game
    rpg:  0.05, // rebounds per game (trimmed — over-rewards bigs)
    bpg:  0.04, // blocks per game (trimmed — over-rewards rim-protecting centers)
    // Efficiency (7%) — intentionally LOW. PER/WS48 over-reward efficient,
    // low-volume bigs and punish high-usage star scorers, so they ride shotgun.
    ws48: 0.04, // Win Shares per 48
    per:  0.03  // Player Efficiency Rating
  };
  // NOTE on tuning: this set was calibrated against hand-picked "too high"
  // (efficient backup bigs) and "too low" (high-usage star scorers) lists.
  // Want stars to pop even more? raise ppg/usg. Value defense/efficiency more?
  // raise spg/bpg/ws48. (True defensive impact — e.g. Alex Caruso — isn't in the
  // box score, so elite low-minute defenders will always rate modestly here.)

  // OVR display range for players who actually played. DNP/no-stat players
  // (season-long injuries, waived) are floored below everyone who played.
  var OVR_MIN = 35, OVR_MAX = 99, OVR_DNP = 20;

  function played(p) { return p.played !== false && (p.gamesPlayed || 0) > 0; }

  /* Compute .rating (composite z-score, used by bot math) and .ovr (0-99
   * display) for every player. Mutates and returns the players array. */
  function computeRatings(players) {
    var keys = Object.keys(WEIGHTS);
    var pool = players.filter(played);
    if (!pool.length) return players;

    // Mean & standard deviation for each stat across players who played.
    var moments = {};
    keys.forEach(function (k) {
      var vals = pool.map(function (p) { return p[k] || 0; });
      var mean = vals.reduce(function (a, b) { return a + b; }, 0) / vals.length;
      var variance = vals.reduce(function (a, b) { return a + (b - mean) * (b - mean); }, 0) / vals.length;
      moments[k] = { mean: mean, sd: Math.sqrt(variance) || 1 };
    });

    // Composite z-score for each player who played; track min/max for scaling.
    // `eyeTest` is a manual override delta (see eye-test.js) that nudges a
    // player's rating up/down to match human judgment, applied on top of the stats.
    var min = Infinity, max = -Infinity;
    pool.forEach(function (p) {
      var z = 0;
      keys.forEach(function (k) {
        z += WEIGHTS[k] * (((p[k] || 0) - moments[k].mean) / moments[k].sd);
      });
      z += (p.eyeTest || 0);
      p._z = z;
      if (z < min) min = z;
      if (z > max) max = z;
    });

    var span = (max - min) || 1;
    players.forEach(function (p) {
      if (!played(p)) { p.rating = min - 0.5; p.ovr = OVR_DNP; return; }
      p.rating = p._z;
      p.ovr = Math.round(OVR_MIN + ((p._z - min) / span) * (OVR_MAX - OVR_MIN));
      delete p._z;
    });

    return players;
  }

  var api = { WEIGHTS: WEIGHTS, computeRatings: computeRatings };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (typeof window !== "undefined") window.Rating = api;
})();
