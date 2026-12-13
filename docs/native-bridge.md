# MONBLO!! ネイティブ連携契約（StoreKit / Google Play Billing）

No.001-C 時点の Web 版は **一切の課金・外部通信を行わない**。ストア課金は、iOS（WKWebView）/
Android（WebView）/ Capacitor のいずれかのラッパーが `window.MONBLONative` を注入したときだけ動く。
ブリッジが無い・壊れている・遅い場合は `src/bridge.js` が必ず安全側（`{ok:false}`）に倒し、
例外をゲームへ投げない。

実装: `src/bridge.js`（`window.MonbloBridge`） / 呼び出し: `src/app.js`（`enablePro()`、起動時の `isPro()`）

## 1. バンドル / 製品 ID（2026-12-14 確定）

| 項目 | 値 | 備考 |
|---|---|---|
| iOS Bundle ID | `jp.signlink.Monblo` | ASC bundleId id `9TPC7KH783`（IN_APP_PURCHASE 付き）。`docs/ios-setup.md` |
| Android applicationId | `jp.signlink.monblo` | 未登録（Android は未着手） |
| Pro 製品 ID | `jp.signlink.Monblo.pro` | `src/bridge.js` の `PRODUCT_ID`。ASC で作成する（`docs/app-store-connect-setup.md` §3） |
| 種別 | 買い切り（Non-Consumable） | 既存アプリ群の Pro と同じ買い切り路線 |

> iOS 側は `ios/App/App/AppDelegate.swift` の `MonbloStorePlugin.defaultProductId` と
> プロビジョニングプロファイル `MONBLO App Store CI` がこの値で揃っている。

## 2. JS → ネイティブ（Web が呼ぶ）

`window.MONBLONative` に以下を実装する。戻り値は **同期値でも Promise でもよい**。

| メソッド | 引数 | 戻り値 | 用途 |
|---|---|---|---|
| `isPro()` | なし | `boolean` / `Promise<boolean>` | 起動時と復帰時の entitlement 確認 |
| `getPro()` | なし | 同上 | `isPro` が無い場合の互換読み取り |
| `purchasePro(productId)` | 製品ID | `boolean` または `{ok, pro, reason, message}` / Promise | Pro 購入 |
| `restorePro()` | なし | purchase と同じ | 購入の復元 |
| `share(text, url)` | 文字列 | `boolean` / Promise | OS 共有シート（`src/app.js` のシェアは Web Share → ネイティブ → クリップボードの順） |
| `haptic(pattern)` | 数値/配列 | 任意 | 振動（iOS には Vibration API が無いので `src/audio.js` の `Haptics.pulse` がここへ流す） |
| `previewAvailable()` | なし | `boolean` / Promise | TestFlight プレビューを出してよいか（サンドボックス かつ 製品未作成のときだけ true） |
| `previewPro(on)` | 真偽値 | `boolean` / Promise | そのプレビューの ON/OFF。ON のときネイティブが `MonbloBridge.setPro(true)` を呼ぶ |
| `version` | — | 文字列 | デバッグ表示用（任意） |

正規化（`bridge.js`）:
- `true` / `'true'` / `'1'` / `{pro:true}` / `{entitled:true}` → Pro 有効
- `false` → キャンセル（`reason:'cancel'`）
- `{ok:false, reason:'network'}` など → その `reason` を保持
- 例外・タイムアウト → `{ok:false, reason:'error'}`。**Pro は有効化しない**

## 3. ネイティブ → JS（ラッパーが呼ぶ）

購入完了や復元、外部からの entitlement 変更を Web へ戻す。

```js
window.MonbloBridge.setPro(true);                                  // entitlement 変更
window.MonbloBridge.purchaseResult({ ok: true, pro: true });       // 購入結果
```

`setPro` は `app.js` の `setPro(v, 'native')` を経由する。`purchaseResult` が `ok` のときも Pro を有効化する。

## 4. iOS（WKWebView + StoreKit 2）配線例

```swift
let config = WKWebViewConfiguration()
let ucc = WKUserContentController()
ucc.add(self, name: "monblo")                  // purchase / restore 要求を受ける
config.userContentController = ucc
// 起動直後にブリッジを注入（http(s) でも file でも可）
let js = """
window.MONBLONative = {
  version: 'ios-1.0',
  isPro: () => \(Entitlements.isPro ? "true" : "false"),
  purchasePro: (id) => { window.webkit.messageHandlers.monblo.postMessage({op:'buy', id}); return new Promise(()=>{}); },
  restorePro: () => { window.webkit.messageHandlers.monblo.postMessage({op:'restore'}); return new Promise(()=>{}); },
  share: (text, url) => { window.webkit.messageHandlers.monblo.postMessage({op:'share', text, url}); return true; },
  haptic: (p) => true
};
"""
ucc.addUserScript(WKUserScript(source: js, injectionTime: .atDocumentStart, forMainFrameOnly: true))
```

`WKScriptMessageHandler` 側で StoreKit 2 の `Product.purchase()` を実行し、結果を
`webView.evaluateJavaScript("window.MonbloBridge.purchaseResult({ok:true,pro:true})")` で返す。
購入・復元のたびに `window.MonbloBridge.setPro(true/false)` も呼ぶ。

- `Promise(()=>{})` は「ネイティブのコールバックで解決する」ためのプレースホルダ。実際には
  `purchasePro` が結果を返す実装（Swift 側で resolve を保持）にしてもよい。
- 未確定トランザクションは `Transaction.finish()` を忘れない。

## 5. Android（WebView + Play Billing 7）配線例

```kotlin
class NativeBridge(private val act: Activity) {
  @JavascriptInterface fun isPro(): Boolean = Billing.isPro
  @JavascriptInterface fun purchasePro(id: String): Boolean { Billing.buy(act, id); return false }
  @JavascriptInterface fun restorePro(): Boolean { Billing.restore(); return false }
  @JavascriptInterface fun share(text: String, url: String): Boolean { /* Intent.ACTION_SEND */ ; return true }
  @JavascriptInterface fun haptic(pattern: String): Boolean = true
}
webView.addJavascriptInterface(NativeBridge(this), "MONBLONative")
```

Billing の結果は UI スレッドで
`webView.evaluateJavascript("window.MonbloBridge.purchaseResult({ok:true,pro:true})", null)`。
購入の確認（`acknowledgePurchase`）とサーバー側レシート検証を行うこと。

`WebView` 設定の推奨:
- `javaScriptEnabled = true`、`allowFileAccess = false`（`https://` 配信時）、`allowContentAccess = false`
- `setSupportMultipleWindows(false)`、外部 URL は `shouldOverrideUrlLoading` で拒否
- テキスト選択・デバッグビルド以外の `WebContentsDebuggingEnabled` は無効

## 6. Capacitor 互換

`capacitor.config.json`（同梱）は `webDir: "dist"`、`appId: jp.signlink.monblo`。
`npm run build` は `dist/MONBLO.html` と、それを読み込む `dist/index.html` を出力する。
Capacitor では `MonbloNative` プラグインを作り、`window.MONBLONative` に**そのまま**
`Capacitor.Plugins.MonbloNative` を代入すれば `bridge.js` が認識する（起動時 `addInitScript` 相当）。

```js
// ネイティブ側の初期化スクリプト例
window.MONBLONative = {
  version: 'capacitor',
  isPro: () => Capacitor.Plugins.MonbloNative.isPro(),
  purchasePro: (id) => Capacitor.Plugins.MonbloNative.purchasePro({ id }),
  restorePro: () => Capacitor.Plugins.MonbloNative.restorePro(),
  share: (text, url) => Capacitor.Plugins.MonbloNative.share({ text, url }).then(() => true),
  haptic: (p) => Capacitor.Plugins.MonbloNative.haptic({ pattern: p })
};
```

## 7. セキュリティ / 出荷前チェック

- Web 側は CSP `default-src 'none'; connect-src 'none'` で外部通信ゼロ。ラッパー側でも
  不要なネットワーク権限を付けない。
- Pro 判定は**クライアントのフラグを信用しない**。`isPro()` は StoreKit / Play Billing の
  entitlement を読み、可能ならサーバー検証を併用する。
- ネイティブ連携時は `#pro=1` / コンソール / 検証トグル / 旧 `settings.pro` を無効化済み
  （`setPro` の source 制限）。ブラウザプレビューでのみ有効。
- JS インターフェースは自社配信ページにのみ公開（第三者コンテンツを読み込まない）。
- 返金・ファミリー共有・機種変更に備え `restorePro()` を必ず用意する。
- 購入失敗時に Pro を有効化しないこと（`bridge.js` が保証）。UI は
  `pro.purchaseCancel` / `pro.purchaseFailed` を表示する。

## 8. 動作確認（ブラウザで可能）

`tests/browser_b.py` の「native store mode」節が `window.MONBLONative` を注入して検証する。

- `#pro=1` と保存済み `settings.pro=true` を無視して `MONBLO.pro === false`
- 検証トグルが非表示
- モードカード → Pro シート → `purchasePro()` 成功 → そのままエンドレス開始
- JS エラーなし
