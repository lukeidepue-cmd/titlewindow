/* assign-archetypes.js — compute ratings, assign primary/secondary archetypes,
 * write them into players.json. Re-run after editing rating.js or archetypes.js.
 *
 *   node assign-archetypes.js          (report only)
 *   node assign-archetypes.js --write  (save into players.json)
 */
"use strict";
var fs = require("fs");
var Rating = require("./rating.js");
var Arch = require("./archetypes.js");

var data = JSON.parse(fs.readFileSync(__dirname + "/players.json", "utf8"));
var players = data.players;
Rating.computeRatings(players);
Arch.assign(players);

// Distribution of primary archetypes (top-300 only; rest are Rotation Player).
var dist = {};
players.forEach(function (p) {
  if (p.primaryArchetype && p.primaryArchetype !== "Rotation Player") {
    dist[p.primaryArchetype] = (dist[p.primaryArchetype] || 0) + 1;
  }
});
console.log("=== Primary archetype distribution (top 300) ===");
Object.keys(dist).sort(function (a, b) { return dist[b] - dist[a]; })
  .forEach(function (k) { console.log("  " + k.padEnd(20) + dist[k]); });

// Spot-check well-known players.
var check = ["Karl-Anthony Towns","Lauri Markkanen","OG Anunoby","Myles Turner","Jaren Jackson Jr.",
  "Nikola Jokic","Victor Wembanyama","Stephen Curry","Jalen Brunson","Cason Wallace","Giannis Antetokounmpo",
  "Anthony Edwards","Ja Morant","Tyrese Haliburton","Alex Caruso","Rudy Gobert","Jalen Duren","Zion Williamson",
  "Herbert Jones","Domantas Sabonis","Sam Hauser","Dyson Daniels","Trae Young","De'Aaron Fox","Tobias Harris"];
console.log("\n=== Spot check ===");
check.forEach(function (n) {
  var p = players.find(function (x) { return x.name === n; });
  if (p) console.log("  " + n.padEnd(24) + (p.pos || "?").padEnd(4) + "  " + String(p.primaryArchetype).padEnd(20) + " + " + p.secondaryArchetype);
});

if (process.argv.includes("--write")) {
  // Keep only the archetype fields persisted (ratings stay runtime-computed).
  data.archetypeNote = "primary/secondary roles (~30-role taxonomy) assigned to every played player via archetypes.js; no-stat players = Deep Bench. Re-run assign-archetypes.js after tuning.";
  fs.writeFileSync(__dirname + "/players.json", JSON.stringify(data, null, 2) + "\n");
  console.log("\nWrote archetypes into players.json");
} else {
  console.log("\n(report only — re-run with --write to save)");
}
