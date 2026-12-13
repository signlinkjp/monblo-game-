/* No.001-C: StoreKit / Play Billing bridge contract + safe fallback.
   The browser build must never spend money; a missing or broken native object
   only ever yields {ok:false} and never throws. */
const { test } = require('node:test');
const a = require('node:assert/strict');
const B = require('../src/bridge');
const root = globalThis;

function clearNative() { delete root.MONBLONative; }

test('C: no native object — fallback is safe', async () => {
  clearNative();
  a.equal(B.available(), false);
  a.equal(await B.isPro(), false);
  a.deepEqual(await B.purchasePro(), { ok: false, pro: false, reason: 'unavailable' });
  a.deepEqual(await B.restorePro(), { ok: false, pro: false, reason: 'unavailable' });
  a.equal(await B.share('x', 'y'), false);
  B.haptic(10);   // must not throw
});

test('C: product id is the documented placeholder', () => {
  a.equal(B.PRODUCT_ID, 'jp.signlink.Monblo.pro');
});

test('C: native boolean / object / promise answers are normalised', async () => {
  root.MONBLONative = { isPro: () => true };
  a.equal(B.available(), true);
  a.equal(await B.isPro(), true);
  root.MONBLONative = { isPro: () => Promise.resolve('false') };
  a.equal(await B.isPro(), false);
  root.MONBLONative = { isPro: () => ({ pro: true }) };
  a.equal(await B.isPro(), true);
  root.MONBLONative = { isPro: () => { throw new Error('boom'); } };
  a.equal(await B.isPro(), false);
  root.MONBLONative = { getPro: () => '1' };
  a.equal(await B.isPro(), true);
  clearNative();
});

test('C: purchase results are normalised, cancel vs error kept apart', async () => {
  root.MONBLONative = { purchasePro: () => Promise.resolve({ ok: true, pro: true }) };
  a.deepEqual(await B.purchasePro(), { ok: true, pro: true, reason: 'purchased', message: '' });
  root.MONBLONative = { purchasePro: () => false };
  a.deepEqual(await B.purchasePro(), { ok: false, pro: false, reason: 'cancel' });
  root.MONBLONative = { purchasePro: () => ({ ok: false, reason: 'network' }) };
  a.equal((await B.purchasePro()).reason, 'network');
  root.MONBLONative = { purchasePro: () => { throw new Error('nope'); } };
  const e = await B.purchasePro();
  a.equal(e.ok, false);
  a.equal(e.reason, 'error');
  root.MONBLONative = {};
  a.equal((await B.purchasePro()).reason, 'unsupported');
  clearNative();
});

test('C: restore is normalised like a purchase', async () => {
  root.MONBLONative = { restorePro: async () => 'restored' };
  const r = await B.restorePro();
  a.equal(r.ok, true);
  a.equal(r.pro, true);
  clearNative();
});

test('C: share proxies the native call and survives failure', async () => {
  root.MONBLONative = { share: async () => true };
  a.equal(await B.share('MONBLO', 'url'), true);
  root.MONBLONative = { share: () => { throw new Error('x'); } };
  a.equal(await B.share('MONBLO', 'url'), false);
  clearNative();
});

test('C: native -> web callbacks reach the listeners', () => {
  const pro = [], buy = [];
  const offPro = B.onProChange((v) => pro.push(v));
  const offBuy = B.onPurchase((v) => buy.push(v));
  a.equal(B.setPro(true), true);
  a.equal(B.setPro('false'), false);
  a.deepEqual(pro, [true, false]);
  B.purchaseResult({ ok: true, pro: true });
  a.equal(buy.length, 1);
  a.equal(buy[0].ok, true);
  offPro(); offBuy();
  B.setPro(true);
  a.equal(pro.length, 2);
});

test('C: TestFlight preview stays closed without a native answer', async () => {
  clearNative();
  a.equal(await B.previewAvailable(), false);
  a.equal(await B.previewPro(true), false);
  root.MONBLONative = { isPro: () => false };
  a.equal(await B.previewAvailable(), false);
  a.equal(await B.previewPro(true), false);
  clearNative();
});

test('C: TestFlight preview is normalised and reports Pro changes', async () => {
  const seen = [];
  const off = B.onProChange((v) => seen.push(v));
  root.MONBLONative = {
    previewAvailable: () => Promise.resolve(true),
    previewPro: async (on) => on,
    isPro: () => false
  };
  a.equal(await B.previewAvailable(), true);
  a.equal(await B.previewPro(true), true);
  a.deepEqual(seen, [true]);
  a.equal(await B.previewPro(false), false);
  a.deepEqual(seen, [true, false]);
  root.MONBLONative = { previewAvailable: () => { throw new Error('x'); }, previewPro: () => { throw new Error('y'); } };
  a.equal(await B.previewAvailable(), false);
  a.equal(await B.previewPro(true), false);
  off();
  clearNative();
});
