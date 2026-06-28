/* list-top.js — prints the top N players by composite OVR and writes top-250-ovr.md */
"use strict";
var fs = require("fs");
var Rating = require("./rating.js");
var data = require("./players.json");
var players = data.players;
Rating.computeRatings(players);

var N = 250;
var sorted = players.slice().sort(function (a, b) { return b.rating - a.rating; }).slice(0, N);

var md = "# Top " + N + " Players by OVR (composite rating)\n\n" +
  "Composite of 9 stats (BPM, WS/48, PER, PPG, RPG, APG, SPG, BPG, USG). " +
  "2025-26 stats unless noted. `*` = prior-season stats (player missed 2025-26 injured).\n\n" +
  "| # | Player | Tm | OVR | Salary | Note |\n|---:|---|:--|---:|---:|:--|\n";

var lines = [];
sorted.forEach(function (p, i) {
  var rank = i + 1;
  var note = p.statsSeason ? ("from " + p.statsSeason) : "";
  md += "| " + rank + " | " + p.name + " | " + p.team + " | " + p.ovr + " | $" +
        (p.salary / 1e6).toFixed(1) + "M | " + note + " |\n";
  var name = p.name + (p.statsSeason ? " *" : "");
  lines.push((rank + ".").padEnd(5) + name.padEnd(28) + p.team.padEnd(4) +
             " OVR " + String(p.ovr).padStart(2) + "   $" + (p.salary / 1e6).toFixed(1) + "M");
});

fs.writeFileSync(__dirname + "/top-250-ovr.md", md);
console.log(lines.join("\n"));
console.log("\n(* = prior-season rating due to 2025-26 injury. Full table saved to top-250-ovr.md)");
