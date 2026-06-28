/* backfill-injured.js — for players who recorded NO 2025-26 stats (played:false),
 * pull their most recent prior season's stats so injured stars aren't worthless.
 * Tries 2024-25 first, then 2023-24. Marks each with statsSeason.
 *
 * Usage:  node backfill-injured.js          (report only)
 *         node backfill-injured.js --write   (save into players.json)
 */
"use strict";
var fs = require("fs");
var UA = { headers: {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
  "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9"
}};
var ALIAS = { "ronald holland": "ron holland" };

function norm(s) {
  return String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/\b(jr|sr|ii|iii|iv)\b/g, "").replace(/[^a-z ]/g, "").replace(/\s+/g, " ").trim();
}
function cell(row, stat) {
  var m = row.match(new RegExp('data-stat="' + stat + '"[^>]*>(?:<[^>]+>)*([^<]*)'));
  return m ? m[1].trim() : "";
}
function parseTable(html) {
  var tb = html.slice(html.indexOf("<tbody>"), html.indexOf("</tbody>"));
  var rows = tb.split("<tr").filter(function (r) { return r.includes("data-stat"); });
  var byName = {};
  rows.forEach(function (r) {
    var name = cell(r, "name_display") || cell(r, "player");
    if (!name) return;
    var rec = {
      g: parseFloat(cell(r, "games")) || 0, pos: cell(r, "pos"), age: parseFloat(cell(r, "age")) || 0,
      per: parseFloat(cell(r, "per")), usg: parseFloat(cell(r, "usg_pct")),
      ws48: parseFloat(cell(r, "ws_per_48")), bpm: parseFloat(cell(r, "bpm")),
      ts: parseFloat(cell(r, "ts_pct")), threePAr: parseFloat(cell(r, "fg3a_per_fga_pct")),
      ftr: parseFloat(cell(r, "fta_per_fga_pct")), orbPct: parseFloat(cell(r, "orb_pct")),
      rebPct: parseFloat(cell(r, "trb_pct")), astPct: parseFloat(cell(r, "ast_pct")),
      stlPct: parseFloat(cell(r, "stl_pct")), blkPct: parseFloat(cell(r, "blk_pct")),
      ppg: parseFloat(cell(r, "pts_per_g")), rpg: parseFloat(cell(r, "trb_per_g")),
      apg: parseFloat(cell(r, "ast_per_g")), spg: parseFloat(cell(r, "stl_per_g")),
      bpg: parseFloat(cell(r, "blk_per_g")), mpg: parseFloat(cell(r, "mp_per_g")),
      threePA: parseFloat(cell(r, "fg3a_per_g")), threePct: parseFloat(cell(r, "fg3_pct"))
    };
    var key = norm(name);
    if (!byName[key] || rec.g > byName[key].g) byName[key] = rec;
  });
  return byName;
}
async function getPage(url, cacheFile) {
  if (fs.existsSync(__dirname + "/" + cacheFile)) return fs.readFileSync(__dirname + "/" + cacheFile, "utf8");
  var html = await (await fetch(url, UA)).text();
  fs.writeFileSync(__dirname + "/" + cacheFile, html);
  return html;
}

(async function () {
  var write = process.argv.includes("--write");
  var seasons = [{ yr: "2025", label: "2024-25" }, { yr: "2024", label: "2023-24" }];
  var data = JSON.parse(fs.readFileSync(__dirname + "/players.json", "utf8"));
  var need = data.players.filter(function (p) { return p.played === false; });
  console.log("Players needing backfill:", need.length);

  var tables = {};
  for (var i = 0; i < seasons.length; i++) {
    var s = seasons[i];
    var adv = await getPage("https://www.basketball-reference.com/leagues/NBA_" + s.yr + "_advanced.html", ".cache_adv_" + s.yr + ".html");
    var pg = await getPage("https://www.basketball-reference.com/leagues/NBA_" + s.yr + "_per_game.html", ".cache_pg_" + s.yr + ".html");
    tables[s.yr] = { adv: parseTable(adv), pg: parseTable(pg) };
  }

  var filled = [], still = [];
  need.forEach(function (p) {
    var key = ALIAS[norm(p.name)] || norm(p.name);
    for (var i = 0; i < seasons.length; i++) {
      var t = tables[seasons[i].yr];
      var a = t.adv[key], g = t.pg[key];
      var games = (a ? a.g : 0) || (g ? g.g : 0);
      if ((a || g) && games >= 10) { // skip tiny-sample seasons (avoids garbage BPM outliers)
        p.ppg = g && !isNaN(g.ppg) ? g.ppg : 0; p.rpg = g && !isNaN(g.rpg) ? g.rpg : 0;
        p.apg = g && !isNaN(g.apg) ? g.apg : 0; p.spg = g && !isNaN(g.spg) ? g.spg : 0;
        p.bpg = g && !isNaN(g.bpg) ? g.bpg : 0; p.mpg = g && !isNaN(g.mpg) ? g.mpg : 0;
        p.threePA = g && !isNaN(g.threePA) ? g.threePA : 0; p.threePct = g && !isNaN(g.threePct) ? g.threePct : 0;
        p.per = a && !isNaN(a.per) ? a.per : 0; p.usg = a && !isNaN(a.usg) ? a.usg : 0;
        p.ws48 = a && !isNaN(a.ws48) ? a.ws48 : 0; p.bpm = a && !isNaN(a.bpm) ? a.bpm : 0;
        p.ts = a && !isNaN(a.ts) ? a.ts : 0; p.threePAr = a && !isNaN(a.threePAr) ? a.threePAr : 0;
        p.ftr = a && !isNaN(a.ftr) ? a.ftr : 0; p.orbPct = a && !isNaN(a.orbPct) ? a.orbPct : 0;
        p.rebPct = a && !isNaN(a.rebPct) ? a.rebPct : 0; p.astPct = a && !isNaN(a.astPct) ? a.astPct : 0;
        p.stlPct = a && !isNaN(a.stlPct) ? a.stlPct : 0; p.blkPct = a && !isNaN(a.blkPct) ? a.blkPct : 0;
        p.pos = a && a.pos ? a.pos : (g ? g.pos : "");
        p.age = (a && a.age ? a.age : (g ? g.age : 0)) + 1; // prior-season age +1 ≈ this season
        p.gamesPlayed = (a ? a.g : 0) || (g ? g.g : 0);
        p.played = true;
        p.statsSeason = seasons[i].label;
        filled.push(p.name + " (" + seasons[i].label + ", " + p.ppg + " ppg, BPM " + p.bpm + ")");
        return;
      }
    }
    still.push(p.name);
  });

  console.log("\nBackfilled (" + filled.length + "):\n  " + filled.join("\n  "));
  console.log("\nStill no stats — likely never played a prior NBA season (" + still.length + "): " + still.join(", "));

  if (write) {
    fs.writeFileSync(__dirname + "/players.json", JSON.stringify(data, null, 2) + "\n");
    console.log("\nWrote players.json");
  } else {
    console.log("\n(report only — re-run with --write to save)");
  }
})().catch(function (e) { console.log("ERR", e.message); });
