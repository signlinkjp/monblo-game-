/* No.001-C: Japanese / English dictionaries must stay complete and in step.
   Every key used by the markup or by app.js must exist in both languages, and
   no "next build" placeholder may remain. */
const { test } = require('node:test');
const a = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const L = require('../src/i18n');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(root, 'src', 'app.js'), 'utf8');

function markupKeys() {
  const keys = new Set();
  for (const m of html.matchAll(/data-i18n(?:-html|-aria|-title)?="([^"]+)"/g)) keys.add(m[1]);
  return keys;
}
function appKeys() {
  const keys = new Set();
  for (const m of app.matchAll(/L\.t\('([^']+)'/g)) if (!m[1].endsWith('.')) keys.add(m[1]);
  // dynamic keys: 'mode.' + pendingMode and 'state.' + name
  keys.add('mode.endless'); keys.add('mode.timeattack');
  for (const s of ['idle', 'roar', 'attack', 'hit', 'stagger', 'defeat', 'won', 'lost', 'timeup']) keys.add('state.' + s);
  return keys;
}

test('C: every markup / app key exists in Japanese and English', () => {
  const ja = L.dict('ja'), en = L.dict('en');
  const used = new Set([...markupKeys(), ...appKeys()]);
  const missing = [];
  for (const k of used) {
    if (!(k in ja)) missing.push('ja:' + k);
    if (!(k in en)) missing.push('en:' + k);
    if (!L.t(k) || L.t(k) === k) missing.push('ja-empty:' + k);
  }
  a.deepEqual(missing, []);
});

test('C: ja and en have the same key set and no empty strings', () => {
  const ja = L.dict('ja'), en = L.dict('en');
  a.deepEqual(Object.keys(ja).sort(), Object.keys(en).sort());
  for (const k of Object.keys(ja)) {
    a.ok(String(ja[k]).length > 0, 'ja ' + k);
    a.ok(String(en[k]).length > 0, 'en ' + k);
  }
});

test('C: mode strings exist in both languages (12 items of the T-set)', () => {
  const need = ['mode.endless', 'mode.timeattack', 'mode.locked', 'mode.play',
    'mode.endless.desc', 'mode.timeattack.desc', 'mode.best', 'mode.bestNone',
    'hud.wave', 'hud.kills', 'overlay.endlessTitle', 'overlay.timeupTitle',
    'overlay.modeResult', 'overlay.best', 'overlay.newBest',
    'toast.modeEndless', 'toast.modeTime', 'toast.wave', 'toast.kill',
    'pro.cta', 'pro.ctaPreview', 'pro.previewNote', 'pro.storeNote', 'pro.pending',
    'pro.modeLocked', 'pro.purchased', 'pro.purchaseCancel', 'pro.purchaseFailed',
    'howto.p6', 'howto.p7'];
  for (const k of need) {
    a.ok(L.dict('ja')[k], 'ja ' + k);
    a.ok(L.dict('en')[k], 'en ' + k);
  }
  L.setLang('en');
  a.equal(L.t('hud.wave', { n: 3 }), 'WAVE 3');
  a.equal(L.t('hud.kills', { n: 2 }), 'KILL 2');
  a.ok(L.t('overlay.endlessTitle', { wave: 4 }).includes('4'));
  a.ok(!L.t('overlay.modeResult', { score: 1, kills: 2, lines: 3 }).includes('{'));
  L.setLang('ja');
  a.equal(L.t('hud.wave', { n: 3 }), 'WAVE 3');
});

test('C: no "next build" placeholder text remains', () => {
  for (const lang of ['ja', 'en']) {
    for (const [k, v] of Object.entries(L.dict(lang))) {
      a.ok(!/次工程|next build|実装予定/.test(v), lang + ' ' + k + ': ' + v);
    }
  }
});

test('C: contact address is the single t.maks.ts@gmail.com', () => {
  const emails = new Set();
  for (const file of ['index.html', 'src/i18n.js', 'src/app.js', 'src/bridge.js']) {
    const text = fs.readFileSync(path.join(root, file), 'utf8');
    for (const m of text.matchAll(/[\w.+-]+@[\w-]+\.[\w.]+/g)) emails.add(m[0]);
  }
  a.deepEqual([...emails], ['t.maks.ts@gmail.com']);
});
