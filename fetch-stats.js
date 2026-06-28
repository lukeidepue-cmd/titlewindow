/* fetch-stats.js — pull 2025-26 player stats from Basketball-Reference and
 * attach them to players.json.
 *
 * Stats added per player: ppg, rpg, apg, spg, bpg (per-game page) and
 * per, usg, ws48, bpm (advanced page). EPM is intentionally omitted
 * (Dunks & Threes paywalled; no free 2025-26 source).
 *
 * Usage:
 *   node fetch-stats.js          # REPORT ONLY: prints match rate + unmatched
 *   node fetch-stats.js --write  # writes enriched data back to players.json
 */
"use strict";
var fs = require("fs");

var SEASON_ADV = "https://www.basketball-reference.com/leagues/NBA_2026_advanced.html";
var SEASON_PG = "https://www.basketball-reference.com/leagues/NBA_2026_per_game.html";
var UA = { headers: {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
  "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9"
}};

// Normalize a name for matching: lowercase, strip accents, drop suffixes & punctuation.
function norm(s) {
  return String(s).toLowerCase()
    .normalize("NFD").replace(/[̀-ͯ]/g, "")
    .replace(/\b(jr|sr|ii|iii|iv)\b/g, "")
    .replace(/[^a-z ]/g, "")
    .replace(/\s+/g, " ").trim();
}

// Map our-data normalized name -> BR normalized name, for genuine nickname
// mismatches only. (Most names match natively after accent/punctuation/suffix
// normalization; BR uses "Nic Claxton", "Cam Thomas", "OG Anunoby", etc.)
var ALIAS = {
  "ronald holland": "ron holland"
};

function cell(row, stat) {
  var m = row.match(new RegExp('data-stat="' + stat + '"[^>]*>(?:<[^>]+>)*([^<]*)'));
  return m ? m[1].trim() : "";
}

function parseTable(html) {
  var tb = html.slice(html.indexOf("<tbody>"), html.indexOf("</tbody>"));
  var rows = tb.split("<tr").filter(function (r) { return r.includes("data-stat"); });
  var byName = {}; // normalized name -> best row object (most minutes)
  rows.forEach(function (r) {
    var name = cell(r, "name_display") || cell(r, "player");
    if (!name) return;
    var mp = parseFloat(cell(r, "mp")) || 0; // total MP on advanced; per-game MP on pg page
    var rec = {
      name: name,
      team: cell(r, "team_name_abbr") || cell(r, "team_id"),
      pos: cell(r, "pos"),
      age: parseFloat(cell(r, "age")) || 0,
      g: parseFloat(cell(r, "games")) || 0,
      mp: mp,
      // advanced
      per: parseFloat(cell(r, "per")),
      usg: parseFloat(cell(r, "usg_pct")),
      ws48: parseFloat(cell(r, "ws_per_48")),
      bpm: parseFloat(cell(r, "bpm")),
      ts: parseFloat(cell(r, "ts_pct")),
      threePAr: parseFloat(cell(r, "fg3a_per_fga_pct")),
      ftr: parseFloat(cell(r, "fta_per_fga_pct")),
      orbPct: parseFloat(cell(r, "orb_pct")),
      rebPct: parseFloat(cell(r, "trb_pct")),
      astPct: parseFloat(cell(r, "ast_pct")),
      stlPct: parseFloat(cell(r, "stl_pct")),
      blkPct: parseFloat(cell(r, "blk_pct")),
      // per-game (keys differ on the per_game page)
      ppg: parseFloat(cell(r, "pts_per_g")),
      rpg: parseFloat(cell(r, "trb_per_g")),
      apg: parseFloat(cell(r, "ast_per_g")),
      spg: parseFloat(cell(r, "stl_per_g")),
      bpg: parseFloat(cell(r, "blk_per_g")),
      mpg: parseFloat(cell(r, "mp_per_g")),
      threePA: parseFloat(cell(r, "fg3a_per_g")),
      threePct: parseFloat(cell(r, "fg3_pct"))
    };
    var key = norm(name);
    // For traded players there are multiple rows; keep the one with most games
    // (the combined/2TM season row), which is what we want for the whole season.
    if (!byName[key] || rec.g > byName[key].g) byName[key] = rec;
  });
  return byName;
}

async function getPage(url, cacheFile) {
  if (fs.existsSync(__dirname + "/" + cacheFile)) {
    return fs.readFileSync(__dirname + "/" + cacheFile, "utf8");
  }
  var html = await (await fetch(url, UA)).text();
  fs.writeFileSync(__dirname + "/" + cacheFile, html);
  return html;
}

(async function () {
  var write = process.argv.includes("--write");
  var advHtml = await getPage(SEASON_ADV, ".cache_adv.html");
  var pgHtml = await getPage(SEASON_PG, ".cache_pg.html");
  var adv = parseTable(advHtml);
  var pg = parseTable(pgHtml);
  console.log("BR advanced players:", Object.keys(adv).length, "| per-game players:", Object.keys(pg).length);

  var data = JSON.parse(fs.readFileSync(__dirname + "/players.json", "utf8"));
  var matched = 0, unmatched = [];

  data.players.forEach(function (p) {
    var key = norm(p.name);
    key = ALIAS[key] || key;
    var a = adv[key];
    var g = pg[key];
    if (!a && !g) {
      // Player had a roster salary but recorded no 2025-26 stats (season-long
      // injury, waived, or never appeared). Give zeroed stats + a flag.
      unmatched.push(p.name);
      p.ppg = p.rpg = p.apg = p.spg = p.bpg = 0;
      p.per = p.usg = p.ws48 = p.bpm = 0;
      p.gamesPlayed = 0;
      p.played = false;
      return;
    }
    matched++;
    p.played = true;
    // advanced stats from adv row; per-game from pg row (fall back across pages)
    p.ppg = (g && !isNaN(g.ppg)) ? g.ppg : (a && !isNaN(a.ppg) ? a.ppg : 0);
    p.rpg = (g && !isNaN(g.rpg)) ? g.rpg : 0;
    p.apg = (g && !isNaN(g.apg)) ? g.apg : 0;
    p.spg = (g && !isNaN(g.spg)) ? g.spg : 0;
    p.bpg = (g && !isNaN(g.bpg)) ? g.bpg : 0;
    p.mpg = (g && !isNaN(g.mpg)) ? g.mpg : 0;
    p.threePA = (g && !isNaN(g.threePA)) ? g.threePA : 0;
    p.threePct = (g && !isNaN(g.threePct)) ? g.threePct : 0;
    p.per = (a && !isNaN(a.per)) ? a.per : 0;
    p.usg = (a && !isNaN(a.usg)) ? a.usg : 0;
    p.ws48 = (a && !isNaN(a.ws48)) ? a.ws48 : 0;
    p.bpm = (a && !isNaN(a.bpm)) ? a.bpm : 0;
    p.ts = (a && !isNaN(a.ts)) ? a.ts : 0;
    p.threePAr = (a && !isNaN(a.threePAr)) ? a.threePAr : 0;
    p.ftr = (a && !isNaN(a.ftr)) ? a.ftr : 0;
    p.orbPct = (a && !isNaN(a.orbPct)) ? a.orbPct : 0;
    p.rebPct = (a && !isNaN(a.rebPct)) ? a.rebPct : 0;
    p.astPct = (a && !isNaN(a.astPct)) ? a.astPct : 0;
    p.stlPct = (a && !isNaN(a.stlPct)) ? a.stlPct : 0;
    p.blkPct = (a && !isNaN(a.blkPct)) ? a.blkPct : 0;
    p.pos = (a && a.pos) ? a.pos : (g ? g.pos : "");
    p.age = (a && a.age) ? a.age : (g ? g.age : 0);
    p.gamesPlayed = (a && a.g) ? a.g : (g ? g.g : 0);
  });

  console.log("Matched:", matched, "/", data.players.length);
  console.log("Unmatched (" + unmatched.length + "):", unmatched.join(", "));

  if (write) {
    data.statsSource = "Basketball-Reference 2025-26 (per-game + advanced), retrieved " + new Date().toISOString().slice(0, 10) + ". EPM omitted (paywalled).";
    fs.writeFileSync(__dirname + "/players.json", JSON.stringify(data, null, 2) + "\n");
    console.log("Wrote enriched players.json");
  } else {
    console.log("(report only — re-run with --write to save)");
  }
})().catch(function (e) { console.log("ERR", e.message); });
