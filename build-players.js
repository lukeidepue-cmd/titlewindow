/* build-players.js — generates players.js from players.json.
 *
 * Why: browsers block fetch() of local files when you just double-click
 * index.html (file:// security). Loading the data as a <script> avoids that.
 * players.json stays the canonical source; players.js is the generated mirror.
 *
 * Run after any edit to players.json:   node build-players.js
 */
var fs = require("fs");
var json = fs.readFileSync(__dirname + "/players.json", "utf8");
JSON.parse(json); // fail loudly if players.json is invalid
var out = "/* AUTO-GENERATED from players.json by build-players.js — do not edit by hand. */\n" +
          "window.PLAYER_DATA = " + json.trim() + ";\n";
fs.writeFileSync(__dirname + "/players.js", out);
console.log("Wrote players.js");
