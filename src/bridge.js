/* MONBLO!! No.001-C — native (StoreKit / Google Play Billing) bridge.
   The web build never spends money by itself. When the game runs inside the
   native wrapper (iOS WKWebView / Android WebView / Capacitor) the wrapper
   injects `window.MONBLONative`. Every call is feature-detected and wrapped so
   that a missing, broken or slow bridge can only fall back to the preview
   behaviour — it can never throw into the game loop.

   Contract (see docs/native-bridge.md):
     window.MONBLONative.isPro()            -> boolean | Promise<boolean>
     window.MONBLONative.purchasePro(id)    -> boolean | {ok, pro, reason} | Promise<...>
     window.MONBLONative.restorePro()       -> same shape as purchasePro
     window.MONBLONative.share(text, url)   -> boolean | Promise<boolean>
     window.MONBLONative.haptic(pattern)    -> any
     window.MONBLONative.version            -> string
   Native -> web:
     window.MonbloBridge.setPro(bool)
     window.MonbloBridge.purchaseResult({ok, pro, reason})
*/
(function (root) {
  'use strict';
  const PRODUCT_ID = 'jp.signlink.Monblo.pro';   // placeholder: confirm with the store record
  const listeners = { pro: [], purchase: [] };
  const noop = () => {};

  const host = () => root.MONBLONative || null;
  const isThenable = (v) => !!v && typeof v.then === 'function';
  const toBool = (v) => v === true || v === 'true' || v === 1 || v === '1';

  function normalizePro(v) {
    if (isThenable(v)) return v.then(normalizePro).catch(() => false);
    if (v && typeof v === 'object') return toBool(v.pro) || toBool(v.entitled) || toBool(v.ok);
    return toBool(v);
  }

  function normalizePurchase(v) {
    if (isThenable(v)) return v.then(normalizePurchase).catch((e) => ({ ok: false, pro: false, reason: 'error', message: String((e && e.message) || e || '') }));
    if (v === true) return { ok: true, pro: true, reason: 'purchased' };
    if (v === false) return { ok: false, pro: false, reason: 'cancel' };
    if (typeof v === 'string') {
      const ok = /^(ok|true|purchased|restored|1)$/i.test(v);
      return { ok, pro: ok, reason: ok ? 'purchased' : v };
    }
    if (v && typeof v === 'object') {
      const pro = toBool(v.pro) || toBool(v.entitled);
      const ok = pro || toBool(v.ok);
      return { ok, pro: ok, reason: v.reason || (ok ? 'purchased' : 'unknown'), message: v.message ? String(v.message) : '' };
    }
    return { ok: false, pro: false, reason: 'unknown' };
  }

  function call(name, ...args) {
    const n = host();
    if (!n || typeof n[name] !== 'function') return { called: false, value: undefined };
    try {
      return { called: true, value: n[name](...args) };
    } catch (e) {
      return { called: true, value: Promise.reject(e) };
    }
  }

  const B = {
    PRODUCT_ID,
    available() {
      if (host()) return true;
      // A Capacitor build whose injected object arrived late is still a store
      // build: the game must never fall back to the browser preview there.
      try {
        const cap = root.Capacitor;
        if (cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform()) return true;
        if (cap && typeof cap.platform === 'string' && cap.platform !== 'web') return true;
      } catch (e) { /* ignore */ }
      return false;
    },
    version() {
      const n = host();
      return (n && typeof n.version === 'string') ? n.version : '';
    },
    isPro() {
      const r = call('isPro');
      if (!r.called) {
        const g = call('getPro');
        return g.called ? Promise.resolve(normalizePro(g.value)) : Promise.resolve(false);
      }
      try { return Promise.resolve(normalizePro(r.value)); } catch (e) { return Promise.resolve(false); }
    },
    async purchasePro(productId = PRODUCT_ID) {
      if (!host()) return { ok: false, pro: false, reason: 'unavailable' };
      const r = call('purchasePro', productId);
      if (!r.called) return { ok: false, pro: false, reason: 'unsupported' };
      try {
        const res = await normalizePurchase(r.value);
        if (res.ok) emit('purchase', res);
        return res;
      } catch (e) {
        return { ok: false, pro: false, reason: 'error', message: String((e && e.message) || e || '') };
      }
    },
    async restorePro() {
      if (!host()) return { ok: false, pro: false, reason: 'unavailable' };
      const r = call('restorePro');
      if (!r.called) return { ok: false, pro: false, reason: 'unsupported' };
      try {
        const res = await normalizePurchase(r.value);
        if (res.ok) emit('purchase', res);
        return res;
      } catch (e) {
        return { ok: false, pro: false, reason: 'error', message: String((e && e.message) || e || '') };
      }
    },
    // TestFlight preview: the wrapper offers it only on a sandbox build where
    // the store has no Pro product yet. Everything else answers false.
    previewAvailable() {
      const n = host();
      if (!n || typeof n.previewAvailable !== 'function') return Promise.resolve(false);
      try {
        const v = n.previewAvailable();
        return isThenable(v)
          ? v.then((x) => x === true).catch(() => false)
          : Promise.resolve(v === true);
      } catch (e) { return Promise.resolve(false); }
    },
    async previewPro(on) {
      const n = host();
      if (!n || typeof n.previewPro !== 'function') return false;
      try {
        const v = n.previewPro(!!on);
        const res = isThenable(v) ? await v : v;
        const active = !!res;
        emit('pro', active);
        return active;
      } catch (e) { return false; }
    },
    async share(text, url) {
      const r = call('share', text, url);
      if (!r.called) return false;
      try { return !!(isThenable(r.value) ? await r.value : r.value); } catch (e) { return false; }
    },
    haptic(pattern) {
      try {
        const r = call('haptic', pattern);
        if (r.called && isThenable(r.value)) r.value.catch(noop);
      } catch (e) { /* ignore */ }
    },
    onProChange(fn) {
      if (typeof fn === 'function') listeners.pro.push(fn);
      return () => { const i = listeners.pro.indexOf(fn); if (i >= 0) listeners.pro.splice(i, 1); };
    },
    onPurchase(fn) {
      if (typeof fn === 'function') listeners.purchase.push(fn);
      return () => { const i = listeners.purchase.indexOf(fn); if (i >= 0) listeners.purchase.splice(i, 1); };
    },
    // Native -> web entry points (callable from the wrapper).
    setPro(v) {
      const on = !!normalizePro(v);
      for (const fn of listeners.pro.slice()) { try { fn(on); } catch (e) { /* ignore */ } }
      return on;
    },
    purchaseResult(json) {
      const res = normalizePurchase(json);
      for (const fn of listeners.purchase.slice()) { try { fn(res); } catch (e) { /* ignore */ } }
      return res;
    }
  };

  function emit(kind, payload) {
    for (const fn of listeners[kind].slice()) { try { fn(payload); } catch (e) { /* ignore */ } }
  }

  root.MonbloBridge = B;
  if (typeof module !== 'undefined' && module.exports) module.exports = B;
})(globalThis);
