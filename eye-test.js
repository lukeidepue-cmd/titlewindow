/* eye-test.js — manual "Eye Test" overrides. For named players, solve a rating
 * delta (`eyeTest`) so their RANK lands inside a target range, then write the
 * deltas into players.json. Captures human judgment the box stats miss.
 *
 *   node eye-test.js          (report only)
 *   node eye-test.js --write  (save eyeTest deltas into players.json)
 *
 * Add/edit players in RANGES below (1-based target rank range within the rated
 * pool). Re-run after changing rating.js weights, since deltas are relative.
 */
"use strict";
var fs = require("fs");
var Rating = require("./rating.js");

// name -> [minRank, maxRank] desired placement in the rated list.
var RANGES = {
  "Damian Lillard": [60, 70],
  "Tyrese Maxey": [10, 15],
  "Jalen Brunson": [10, 15],
  "Jamal Murray": [20, 30],
  "Ty Jerome": [75, 100],
  "Kevin Porter Jr.": [75, 100],
  "Ausar Thompson": [50, 70],
  "Jaden McDaniels": [80, 95],
  "Ivica Zubac": [80, 95],
  "Rudy Gobert": [70, 80],
  "Dylan Harper": [100, 115],
  "T.J. McConnell": [110, 125],
  "Tari Eason": [130, 150],
  "Aaron Nesmith": [130, 150],
  "Jonathan Kuminga": [140, 160],
  "Alex Caruso": [130, 150],
  "James Harden": [22, 30],
  "Jayson Tatum": [13, 18],
  "Alperen Sengun": [27, 32],
  "Kyrie Irving": [32, 37],
  "Jimmy Butler III": [37, 42]
};

var data = JSON.parse(fs.readFileSync(__dirname + "/players.json", "utf8"));
var players = data.players;

function played(p) { return p.played !== false && (p.gamesPlayed || 0) > 0; }
var pool = players.filter(played);

// Base composite z (NO eyeTest), using the live rating weights.
var W = Rating.WEIGHTS, keys = Object.keys(W), mom = {};
keys.forEach(function (k) {
  var v = pool.map(function (p) { return p[k] || 0; });
  var m = v.reduce(function (a, b) { return a + b; }, 0) / v.length;
  var sd = Math.sqrt(v.reduce(function (a, b) { return a + (b - m) * (b - m); }, 0) / v.length) || 1;
  mom[k] = { m: m, sd: sd };
});
var base = {};
pool.forEach(function (p) {
  var z = 0; keys.forEach(function (k) { z += W[k] * (((p[k] || 0) - mom[k].m) / mom[k].sd); });
  base[p.name] = z;
});

// Validate names exist.
Object.keys(RANGES).forEach(function (n) {
  if (base[n] === undefined) console.log("WARNING: '" + n + "' not found / no stats — skipping.");
});

// Iteratively solve eyeTest deltas to hit target ranks.
var eye = {};
for (var iter = 0; iter < 80; iter++) {
  var eff = pool.map(function (p) { return { name: p.name, r: base[p.name] + (eye[p.name] || 0) }; });
  eff.sort(function (a, b) { return b.r - a.r; });
  var rankOf = {}; eff.forEach(function (e, i) { rankOf[e.name] = i + 1; });

  var changed = false;
  Object.keys(RANGES).forEach(function (n) {
    if (base[n] === undefined) return;
    var lo = RANGES[n][0], hi = RANGES[n][1], rank = rankOf[n];
    if (rank >= lo && rank <= hi) return; // already in range
    changed = true;
    var target = Math.round((lo + hi) / 2);
    var others = eff.filter(function (e) { return e.name !== n; });
    // To sit at rank `target`, slot between others[target-2] and others[target-1].
    var hiNeighbor = others[target - 2] ? others[target - 2].r : others[0].r + 1;
    var loNeighbor = others[target - 1] ? others[target - 1].r : others[others.length - 1].r - 1;
    eye[n] = (hiNeighbor + loNeighbor) / 2 - base[n];
  });
  if (!changed) break;
}

// Report final ranks.
var effF = pool.map(function (p) { return { name: p.name, r: base[p.name] + (eye[p.name] || 0) }; });
effF.sort(function (a, b) { return b.r - a.r; });
var finalRank = {}; effF.forEach(function (e, i) { finalRank[e.name] = i + 1; });
console.log("=== Eye Test results (target -> final rank) ===");
Object.keys(RANGES).forEach(function (n) {
  if (base[n] === undefined) return;
  var inRange = finalRank[n] >= RANGES[n][0] && finalRank[n] <= RANGES[n][1];
  console.log("  " + n.padEnd(22) + "target " + (RANGES[n][0] + "-" + RANGES[n][1]).padEnd(8) +
    "-> #" + String(finalRank[n]).padStart(3) + "  delta " + (eye[n] >= 0 ? "+" : "") + eye[n].toFixed(2) + (inRange ? "  OK" : "  <-- OUT"));
});

if (process.argv.includes("--write")) {
  players.forEach(function (p) { delete p.eyeTest; });
  Object.keys(eye).forEach(function (n) {
    var p = players.find(function (x) { return x.name === n; });
    if (p) p.eyeTest = Math.round(eye[n] * 1000) / 1000;
  });
  fs.writeFileSync(__dirname + "/players.json", JSON.stringify(data, null, 2) + "\n");
  console.log("\nWrote eyeTest deltas into players.json");
} else {
  console.log("\n(report only — re-run with --write to save)");
}
