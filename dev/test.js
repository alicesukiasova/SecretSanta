// Run: node dev/test.js
const assert = require('assert');
const { loadBackend } = require('./fake-google');

let passed = 0;
function test(name, fn) { fn(); passed++; console.log('✓', name); }

test('pairs: nobody gets themselves, everybody picked once (1000 rounds, 3..15 players)', () => {
  const b = loadBackend();
  for (let round = 0; round < 1000; round++) {
    const n = 3 + (round % 13);
    const tokens = Array.from({ length: n }, (_, i) => 't' + i);
    const pairs = b.ctx.makePairs_(tokens);
    const receivers = Object.values(pairs);
    assert.strictEqual(Object.keys(pairs).length, n);
    assert.strictEqual(new Set(receivers).size, n);
    for (const g of tokens) assert.notStrictEqual(pairs[g], g);
  }
});

test('register checks fields and names', () => {
  const b = loadBackend();
  assert.strictEqual(b.call({ action: 'register', name: '', gender: 'girl', gift: 'x' }).error, 'fields');
  assert.strictEqual(b.call({ action: 'register', name: 'Nino', gender: 'cat', gift: 'x' }).error, 'fields');
  assert.ok(b.call({ action: 'register', name: 'Nino', gender: 'girl', gift: 'წიგნები' }).ok);
  assert.strictEqual(b.call({ action: 'register', name: ' nino ', gender: 'girl', gift: 'x' }).error, 'nameTaken');
  assert.strictEqual(b.call({ action: 'register', name: 'Алиса', gender: 'girl', gift: 'x' }).error, 'nameTaken');
});

test('several gift categories fit (joined, up to 500 chars)', () => {
  const b = loadBackend();
  const many = 'თოჯინები 🪆, წიგნები 📚, ტკბილეული 🍫, სლაიმი 🫧, რბილი სათამაშოები 🧸, ჩემი: ლამაზი რვეული';
  const t = b.call({ action: 'register', name: 'Mari', gender: 'girl', gift: many }).token;
  assert.strictEqual(b.call({ action: 'status', token: t }).me.gift, many);
});

test('Alisa.s becomes host, shown as ალისა; second Alisa.s and both "Алиса"/"ალისა" refused', () => {
  const b = loadBackend();
  const r = b.call({ action: 'register', name: 'Alisa.s', gender: 'girl', gift: 'სლაიმი' });
  assert.ok(r.ok);
  const s = b.call({ action: 'status', token: r.token });
  assert.strictEqual(s.me.isHost, true);
  assert.strictEqual(s.me.name, 'ალისა');
  assert.strictEqual(b.call({ action: 'register', name: 'ალისა', gender: 'girl', gift: 'x' }).error, 'nameTaken');
  assert.strictEqual(b.sheetRows[0][0], 'ალისა');
  assert.strictEqual(b.call({ action: 'register', name: 'alisa.S', gender: 'girl', gift: 'x' }).error, 'nameTaken');
});

test('only host can start, needs 3 players, then each sees only own receiver', () => {
  const b = loadBackend();
  const host = b.call({ action: 'register', name: 'Alisa.s', gender: 'girl', gift: 'A' }).token;
  const p1 = b.call({ action: 'register', name: 'Luka', gender: 'boy', gift: 'B' }).token;
  assert.strictEqual(b.call({ action: 'start', token: host }).error, 'tooFew');
  const p2 = b.call({ action: 'register', name: 'Nino', gender: 'girl', gift: 'C' }).token;
  assert.strictEqual(b.call({ action: 'start', token: p1 }).error, 'notHost');
  assert.strictEqual(b.call({ action: 'status', token: p1 }).names, undefined, 'players do not see the list');
  assert.ok(b.call({ action: 'start', token: host }).ok);
  assert.strictEqual(b.call({ action: 'start', token: host }).error, 'started');
  assert.strictEqual(b.call({ action: 'register', name: 'Late', gender: 'boy', gift: 'x' }).error, 'started');

  const tokens = [host, p1, p2];
  const got = tokens.map((t) => b.call({ action: 'status', token: t }));
  const names = got.map((s) => s.receiver.name);
  assert.strictEqual(new Set(names).size, 3);
  got.forEach((s) => assert.notStrictEqual(s.receiver.name, s.me.name));
  assert.ok(names.includes('ალისა'));
  assert.ok(!JSON.stringify(got).includes('Alisa.s'));
});

test('private link = nickname + 5 digits; nickname alone or wrong digits do not open it', () => {
  const b = loadBackend();
  const host = b.call({ action: 'register', name: 'Alisa.s', gender: 'girl', gift: 'A' });
  const r = b.call({ action: 'register', name: 'Nino  Beridze', gender: 'girl', gift: 'B' });
  assert.strictEqual(r.name, 'Nino Beridze');
  assert.match(r.link, /^Nino Beridze-\d{5}$/);
  assert.match(host.link, /^ალისა-\d{5}$/);
  assert.strictEqual(b.call({ action: 'register', name: ' nino beridze ', gender: 'girl', gift: 'x' }).error, 'nameTaken');

  // the right link opens the page from any phone, ignoring case/spaces in the nickname
  const s = b.call({ action: 'status', link: r.link.toUpperCase() });
  assert.ok(s.ok);
  assert.strictEqual(s.me.name, 'Nino Beridze');
  assert.strictEqual(s.me.link, r.link);
  // the nickname alone or wrong digits do not
  const code = r.link.slice(-5);
  const wrong = String((Number(code) - 10000 + 1) % 90000 + 10000);
  for (const bad of ['Nino Beridze', 'Nino Beridze-' + wrong, 'Nino Beridze-' + code + '0', 'Nobody-' + code]) {
    assert.strictEqual(b.call({ action: 'status', link: bad }).error, 'notFound', bad);
  }
  // the old nickname-only request is ignored
  assert.strictEqual(b.call({ action: 'status', name: 'Nino Beridze' }).error, 'notFound');

  // host link without the host's hidden token gives no host powers
  const h1 = b.call({ action: 'status', link: host.link });
  assert.strictEqual(h1.me.isHost, false);
  assert.strictEqual(h1.names, undefined);
  assert.strictEqual(b.call({ action: 'status', link: host.link, token: r.token }).me.isHost, false);
  const h2 = b.call({ action: 'status', link: host.link, token: host.token });
  assert.strictEqual(h2.me.isHost, true);
  assert.strictEqual(h2.count, 2);
  // own phone without the link still works by token
  assert.strictEqual(b.call({ action: 'status', token: r.token }).me.link, r.link);
});

test('players saved before links had digits get a code', () => {
  const b = loadBackend();
  const t = b.call({ action: 'register', name: 'Old', gender: 'boy', gift: 'B' }).token;
  const raw = JSON.parse(b.store['player:' + t]); delete raw.code;
  b.store['player:' + t] = JSON.stringify(raw);
  const s = b.call({ action: 'status', token: t });
  assert.match(s.me.link, /^Old-\d{5}$/);
  assert.ok(b.call({ action: 'status', link: s.me.link }).ok);
});

test('unknown token -> notFound; resetGame wipes everything', () => {
  const b = loadBackend();
  b.call({ action: 'register', name: 'Nino', gender: 'girl', gift: 'C' });
  assert.strictEqual(b.call({ action: 'status', token: 'nope' }).error, 'notFound');
  b.ctx.resetGame();
  assert.strictEqual(Object.keys(b.store).length, 0);
  assert.strictEqual(b.sheetRows.length, 0);
});

test('pairs never reach the sheet', () => {
  const b = loadBackend();
  const host = b.call({ action: 'register', name: 'Alisa.s', gender: 'girl', gift: 'A' }).token;
  b.call({ action: 'register', name: 'Luka', gender: 'boy', gift: 'B' });
  b.call({ action: 'register', name: 'Nino', gender: 'girl', gift: 'C' });
  b.call({ action: 'start', token: host });
  assert.strictEqual(b.sheetRows.length, 3);
  b.sheetRows.forEach((r) => assert.strictEqual(r.length, 4));
});

console.log(`\nAll ${passed} tests passed 🎄`);
