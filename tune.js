/* tune.js — experiment with rating weights and see how the flagged players move.
 * Not part of the game; just a calibration tool. Usage: node tune.js
 */
"use strict";
var players = require("./players.json").players;

var SETS = {
  current: { bpm: .28, ws48: .16, per: .14, ppg: .13, rpg: .07, apg: .07, spg: .05, bpg: .05, usg: .05 },
  // v2: lean toward scoring volume + role(minutes) + usage; cut efficiency & big-man accumulators
  v2: { ppg: .22, mpg: .16, bpm: .16, usg: .10, apg: .10, rpg: .06, per: .05, ws48: .06, spg: .05, bpg: .04 },
  // v3: even more scoring/role, BPM kept, efficiency minimal
  v3: { ppg: .24, mpg: .18, bpm: .15, usg: .11, apg: .10, rpg: .05, per: .03, ws48: .04, spg: .06, bpg: .04 }
};

var tooHigh = ["Jalen Duren","Ty Jerome","Jimmy Butler III","Walker Kessler","Paul Reed","Isaiah Hartenstein","Kevin Porter Jr.","Robert Williams III","Neemias Queta","Mitchell Robinson","Mark Williams","Zach Edey","Kel'el Ware","Luke Kornet","Goga Bitadze","Tre Jones"];
var tooLow = ["Jalen Green","Myles Turner","Alex Caruso","Devin Vassell","Julian Champagnie","Donte DiVincenzo","Cason Wallace","Jabari Smith Jr.","Jaden McDaniels","CJ McCollum","Andrew Nembhard","VJ Edgecombe","Ja Morant","Jaren Jackson Jr.","Keldon Johnson","Dylan Harper","Tobias Harris","Naz Reid"];

function played(p) { return p.played !== false && (p.gamesPlayed || 0) > 0; }

function rank(weights) {
  var keys = Object.keys(weights);
  var pool = players.filter(played);
  var mom = {};
  keys.forEach(function (k) {
    var v = pool.map(function (p) { return p[k] || 0; });
    var m = v.reduce(function (a, b) { return a + b; }, 0) / v.length;
    var sd = Math.sqrt(v.reduce(function (a, b) { return a + (b - m) * (b - m); }, 0) / v.length) || 1;
    mom[k] = { m: m, sd: sd };
  });
  pool.forEach(function (p) {
    var z = 0; keys.forEach(function (k) { z += weights[k] * (((p[k] || 0) - mom[k].m) / mom[k].sd); });
    p._z = z;
  });
  var sorted = pool.slice().sort(function (a, b) { return b._z - a._z; });
  var r = {}; sorted.forEach(function (p, i) { r[p.name] = i + 1; });
  return { sorted: sorted, rankOf: r };
}

Object.keys(SETS).forEach(function (name) {
  var res = rank(SETS[name]);
  var hi = tooHigh.map(function (n) { return res.rankOf[n] || 999; });
  var lo = tooLow.map(function (n) { return res.rankOf[n] || 999; });
  var avg = function (a) { return Math.round(a.reduce(function (x, y) { return x + y; }, 0) / a.length); };
  console.log("\n========== " + name + " ==========");
  console.log("Top 20:", res.sorted.slice(0, 20).map(function (p) { return p.name.split(" ").slice(-1)[0]; }).join(", "));
  console.log("avg rank of TOO-HIGH group (want HIGHER/worse): " + avg(hi));
  console.log("avg rank of TOO-LOW group  (want LOWER/better): " + avg(lo));
  console.log("-- too-high players' new ranks --");
  tooHigh.forEach(function (n) { console.log("  #" + String(res.rankOf[n]).padStart(3) + "  " + n); });
  console.log("-- too-low players' new ranks --");
  tooLow.forEach(function (n) { console.log("  #" + String(res.rankOf[n]).padStart(3) + "  " + n); });
});
