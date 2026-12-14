/**
 * საიდუმლო სანტა — სერვერი (Google Apps Script)
 * Secret Santa backend.
 *
 * Players are kept in Script Properties (hidden from the sheet).
 * The sheet "მოთამაშეები" only shows who registered: name, girl/boy, gift.
 * The pairs are never written to the sheet, so nobody can peek.
 */

var HOST_SECRET_NAME = 'alisa.s';   // compared in lower case
var HOST_DISPLAY_NAME = 'ალისა';
var RESERVED_NAMES = ['ალისა', 'алиса'];   // kept for the host only
var MIN_PLAYERS = 3;
var SHEET_NAME = 'მოთამაშეები';
var MAX_NAME = 40;
var MAX_GIFT = 500;   // several gift categories, joined with commas

function doPost(e) {
  var result;
  try {
    var req = JSON.parse(e.postData.contents);
    result = handle_(req);
  } catch (err) {
    result = { ok: false, error: 'server' };
  }
  return ContentService.createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return ContentService.createTextOutput(JSON.stringify({ ok: true, hello: 'საიდუმლო სანტა' }))
    .setMimeType(ContentService.MimeType.JSON);
}

function handle_(req) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (req.action === 'register') return register_(req);
    if (req.action === 'status') return status_(req);
    if (req.action === 'start') return start_(req);
    return { ok: false, error: 'unknown' };
  } finally {
    lock.releaseLock();
  }
}

// ---------- storage ----------

function props_() { return PropertiesService.getScriptProperties(); }

function loadPlayers_() {
  var all = props_().getProperties();
  var players = [];
  for (var key in all) {
    if (key.indexOf('player:') === 0) players.push(JSON.parse(all[key]));
  }
  players.sort(function (a, b) { return a.order - b.order; });
  return players;
}

function getPlayer_(token) {
  if (!token || typeof token !== 'string') return null;
  var raw = props_().getProperty('player:' + token);
  return raw ? JSON.parse(raw) : null;
}

// The host is always shown as HOST_DISPLAY_NAME (also for players saved by older versions).
function shownName_(p) { return p.isHost ? HOST_DISPLAY_NAME : p.name; }

function isStarted_() { return props_().getProperty('started') === '1'; }

function clean_(s, max) {
  return String(s || '').replace(/\s+/g, ' ').trim().slice(0, max);
}

// Names are unique ignoring upper/lower case and extra spaces: "Nino", "nino" and " NINO " are the same.
function nameKey_(s) { return clean_(s, MAX_NAME).toLowerCase(); }

function findByName_(name, players) {
  var key = nameKey_(name);
  if (!key) return null;
  players = players || loadPlayers_();
  for (var i = 0; i < players.length; i++) {
    if (nameKey_(shownName_(players[i])) === key) return players[i];
  }
  return null;
}

// The private link is the nickname plus 5 random digits: …/?me=Nino-48213
// The digits can't be guessed, so nobody can open another player's link.
function newCode_() { return String(Math.floor(10000 + Math.random() * 90000)); }
function linkOf_(p) { return shownName_(p) + '-' + p.code; }

function findByLink_(link) {
  var m = /^(.*)-(\d{5})$/.exec(String(link || '').trim());
  if (!m) return null;
  var p = findByName_(m[1]);
  return p && p.code === m[2] ? p : null;
}

// ---------- actions ----------

function register_(req) {
  if (isStarted_()) return { ok: false, error: 'started' };

  var name = clean_(req.name, MAX_NAME);
  var gender = req.gender === 'girl' || req.gender === 'boy' ? req.gender : '';
  var gift = clean_(req.gift, MAX_GIFT);
  if (!name || !gender || !gift) return { ok: false, error: 'fields' };

  var players = loadPlayers_();
  var isHost = name.toLowerCase() === HOST_SECRET_NAME;

  if (isHost) {
    // Only the first phone that uses the secret name becomes the host.
    for (var i = 0; i < players.length; i++) {
      if (players[i].isHost) return { ok: false, error: 'nameTaken' };
    }
    name = HOST_DISPLAY_NAME;
  } else if (RESERVED_NAMES.indexOf(nameKey_(name)) !== -1) {
    return { ok: false, error: 'nameTaken' };
  }

  if (findByName_(name, players)) return { ok: false, error: 'nameTaken' };

  var player = {
    token: Utilities.getUuid(),
    name: name,
    gender: gender,
    gift: gift,
    isHost: isHost,
    code: newCode_(),
    order: new Date().getTime()
  };
  props_().setProperty('player:' + player.token, JSON.stringify(player));
  addToSheet_(player);

  return { ok: true, token: player.token, name: shownName_(player), link: linkOf_(player) };
}

function status_(req) {
  // Look the player up by private link (nickname + digits), or by the hidden token on their own phone.
  var me = req.link ? findByLink_(req.link) : getPlayer_(req.token);
  if (!me) return { ok: false, error: 'notFound' };

  if (!me.code) {   // players saved before links had digits
    me.code = newCode_();
    props_().setProperty('player:' + me.token, JSON.stringify(me));
  }

  // Host powers need the hidden token from the host's own phone, not just the link.
  var isHost = me.isHost && typeof req.token === 'string' && req.token === me.token;

  var started = isStarted_();
  var res = {
    ok: true,
    me: { name: shownName_(me), gender: me.gender, gift: me.gift, isHost: isHost, link: linkOf_(me) },
    started: started
  };

  if (isHost) {
    var players = loadPlayers_();
    res.count = players.length;
    res.names = players.map(shownName_);
    res.minPlayers = MIN_PLAYERS;
  }

  if (started) {
    var receiver = getPlayer_(props_().getProperty('giftFor:' + me.token));
    if (receiver) {
      res.receiver = { name: shownName_(receiver), gender: receiver.gender, gift: receiver.gift };
    }
  }
  return res;
}

function start_(req) {
  var me = getPlayer_(req.token);
  if (!me || !me.isHost) return { ok: false, error: 'notHost' };
  if (isStarted_()) return { ok: false, error: 'started' };

  var players = loadPlayers_();
  if (players.length < MIN_PLAYERS) return { ok: false, error: 'tooFew' };

  var pairs = makePairs_(players.map(function (p) { return p.token; }));
  var toSave = { started: '1' };
  for (var giver in pairs) toSave['giftFor:' + giver] = pairs[giver];
  props_().setProperties(toSave);

  return { ok: true };
}

/**
 * Shuffle everyone into one big circle; each person gives to the next one.
 * So nobody gets themselves and everybody is picked exactly once.
 */
function makePairs_(tokens) {
  var list = tokens.slice();
  for (var i = list.length - 1; i > 0; i--) {
    var k = Math.floor(Math.random() * (i + 1));
    var t = list[i]; list[i] = list[k]; list[k] = t;
  }
  var pairs = {};
  for (var n = 0; n < list.length; n++) {
    pairs[list[n]] = list[(n + 1) % list.length];
  }
  return pairs;
}

// ---------- sheet (only for looking, no secrets) ----------

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(['სახელი', 'გოგო / ბიჭი', 'საჩუქარი', 'დრო']);
    sh.setFrozenRows(1);
  }
  return sh;
}

function addToSheet_(p) {
  sheet_().appendRow([shownName_(p), p.gender === 'girl' ? 'გოგო' : 'ბიჭი', p.gift, new Date()]);
}

/**
 * Run this by hand from the Apps Script editor to wipe everything
 * and play a new game.
 */
function resetGame() {
  props_().deleteAllProperties();
  var sh = sheet_();
  if (sh.getLastRow() > 1) sh.deleteRows(2, sh.getLastRow() - 1);
}
