> **D10優先事項（2026-12-15 JST）：現在は完全無料・単一モード。Pro商品を作成、添付、購入テスト、復元テストしないこと。下記は将来の課金検討用に残したD9以前の履歴。既存のApp ID・署名構成のみ継続使用。実際のASC商品状態は担当AIが確認し、審査メタデータから旧Pro説明を除くこと。**

# iOS（Capacitor 8）— MONBLO!!

初回リリース **1.0.0（Build 101〜）**。App Store Connect の「App」レコードだけは API で作れないため、
トモアキさんのブラウザ作業が必要（`docs/app-store-connect-setup.md` に値と手順をまとめた）。

## 確定値（2026-12-14 時点・ASC API で実行／確認）

| 項目 | 値 |
|---|---|
| Bundle ID | `jp.signlink.Monblo`（ASC bundleId id `9TPC7KH783` / name `MONBLO` / platform UNIVERSAL / seed `TGBNH8WJV6`） |
| Bundle ID capability | `IN_APP_PURCHASE`（`9TPC7KH783_IN_APP_PURCHASE`）。Game Center なし |
| 配布プロファイル | `MONBLO App Store CI`（profile id `A4C42KBPB7` / UUID `f37cd913-712c-4234-9391-b6eb036b717e` / `IOS_APP_STORE` / ACTIVE / 期限 2027-12-02） |
| 署名証明書 | Apple Distribution: Tomoaki Shimabukuro `9NQH4S4YRU`（期限 2027-12-02）。プロファイル内の証明書はこの1枚のみ |
| Team ID | `TGBNH8WJV6` |
| Pro 製品 ID | `jp.signlink.Monblo.pro`（Non-Consumable・¥200 想定。ASC で作成する） |
| 表示名 | `MONBLO!!` |
| マーケティングバージョン | `1.0.0`（pbxproj の `MARKETING_VERSION`） |
| ビルド番号 | ワークフローが `github.run_number + 100`（手動入力で上書き可）。pbxproj の初期値は `1` |
| 対応OS | iOS 15.0 以上、iPhone/iPad 縦向きのみ |

プロファイルの実体（テスト用ではないことの確認）:
`get-task-allow=false` / `beta-reports-active=true` / `application-identifier=TGBNH8WJV6.jp.signlink.Monblo` /
証明書1枚（Apple Distribution）。.mobileprovision はリポジトリに入れない（`.gitignore` 済み・作業フォルダ保管）。

## プロジェクト構成

```
ios/
  debug.xcconfig                      CAPACITOR_DEBUG
  App/App.xcodeproj                   PRODUCT_BUNDLE_IDENTIFIER = jp.signlink.Monblo
  App/App/AppDelegate.swift           AppDelegate + MonbloBridgeViewController
                                      + MonbloNativeBridge（window.MONBLONative 注入）
                                      + MonbloStorePlugin（StoreKit 2）
                                      + MonbloProPreview（TestFlight プレビュー）
  App/App/SceneDelegate.swift         ルートは MonbloBridgeViewController
  App/App/Info.plist                  表示名 MONBLO!! / 縦向き / Dark / ITSAppUsesNonExemptEncryption=false
  App/App/Assets.xcassets/AppIcon.appiconset    assets/icon/AppIcon.appiconset の13枚＋Contents.json
  App/App/Assets.xcassets/Splash.imageset       2732×2732（#04080f 背景＋アイコン）3枚
  App/App/Base.lproj/*.storyboard     Capacitor 標準（LaunchScreen は Splash を scaleAspectFill）
  App/CapApp-SPM                      capacitor-swift-pm 8.6.2（`cap sync` が管理）
  App/App/public                      `npm run build` → `npx cap sync ios` が生成（Git 管理外）
```

Web の実体は `dist/`（`npm run build`）→ `cap sync` で `ios/App/App/public/` へ。
`dist/index.html` は `MONBLO.html` へ遷移する1行で、WKWebView はそちらを読み込む。

## 同期（ローカル）

```sh
npm ci
npm run build
npx cap sync ios
```

CI コンテナなどで `os.userInfo()` が ENOENT になる場合は `tools/cap-shim.cjs` を前置きする:

```sh
node -r ./tools/cap-shim.cjs node_modules/@capacitor/cli/bin/capacitor sync ios
```

## ビルド / TestFlight

`.github/workflows/ios-testflight.yml`（＝`docs/ios-testflight.yml`、内容は同一）を
**手動実行のみ**（`workflow_dispatch`）で回す。`signing=manual`・`upload=yes` が既定、
ビルド番号は空欄なら `run_number + 100`。ExportOptions は `method=app-store-connect` /
`signingStyle=manual` / `provisioningProfiles[jp.signlink.Monblo] = MONBLO App Store CI`。

必要な GitHub Secrets（PENTO シリーズと同じ8つ）:

| Secret | 値 |
|---|---|
| `APP_STORE_CONNECT_KEY_ID` | ASC API キー ID（`notes/apple-asc-secrets.md`） |
| `APP_STORE_CONNECT_ISSUER_ID` | 同上 Issuer ID |
| `APP_STORE_CONNECT_PRIVATE_KEY` | `AuthKey_XXX.p8` の中身をそのまま |
| `IOS_TEAM_ID` | `TGBNH8WJV6` |
| `IOS_DIST_CERT_P12_BASE64` | Apple Distribution（`9NQH4S4YRU`）の .p12 を base64 |
| `IOS_DIST_CERT_PASSWORD` | その .p12 のパスワード |
| `IOS_PROVISIONING_PROFILE_NAME` | `MONBLO App Store CI` |
| `IOS_PROVISIONING_PROFILE_BASE64` | 任意。`MONBLO_App_Store_CI.mobileprovision` を base64（未設定なら Xcode が取得） |

ワークフローはビルド後に IPA の中の `Info.plist` を検査し、Bundle ID / 1.0.0 / ビルド番号 /
表示名 `MONBLO!!` が一致しない場合は TestFlight へ上げる前に止まる。

## ネイティブ連携（`docs/native-bridge.md` の実装）

`MonbloBridgeViewController.capacitorDidLoad()` が `.atDocumentStart` のユーザースクリプトで
`window.MONBLONative`（`isPro` / `getPro` / `purchasePro` / `restorePro` / `share` / `haptic` /
`previewAvailable` / `previewPro`）を注入し、`CAPPlugin` として `MonbloStore` を登録する。
Web 側は `src/bridge.js` の契約どおり、ストアが答えない・壊れている・遅い場合は必ず
`{ok:false}` に倒れて例外をゲームへ投げない。

- 購入・復元の結果は `MonbloStore.pushPro()` が `window.MonbloBridge.setPro(true/false)` を
  `evaluateJavaScript` で呼び、`src/app.js` の `setPro(v,'native')` 経由で反映される。
- `Transaction.updates`（Ask to Buy・他端末・返金）も `finish()` して entitlements を取り直す。
- 検証済み（`verified`）かつ未返金のトランザクションだけを Pro とみなす。
- 商品が見つからないときの購入は例外ではなく `status:"unavailable"` を返す（UI は
  `pro.purchaseFailed` を表示し、Pro は有効化しない）。
- Pro シートの「購入を復元」は `restorePro` → `AppStore.sync()` → `Transaction.currentEntitlements` で判定する
- WKWebView: ピンチ/バウンス無効、`pageZoom=1`、リンクプレビュー無効、Release では
  `isInspectable=false`（Debug のみ true）。CSP は `connect-src 'none'` のまま。

## TestFlight プレビュー（課金アイテム審査前の確認用）

ASC に Pro 製品を作る前の TestFlight ビルドでは、購入が必ず失敗してエンドレス／タイムアタックを
確認できない。そこで**次の3条件をすべて満たすときだけ**、設定画面に
「テスト用：プロモードをプレビュー（TestFlightのみ）」のスイッチが出る。

1. レシートがサンドボックス（`appStoreReceiptURL.lastPathComponent == "sandboxReceipt"` ＝ TestFlight / Xcode ビルド）
2. 直近の `Product.products(for:)` が空（＝ App Store にまだ製品が無い。通信失敗時は `unknown` で出さない）
3. テスターが自分でスイッチを入れる（既定 OFF・UserDefaults に保存）

製品が ASC にできて Apple が返すようになると、スイッチは自動で消えて OFF に戻る。
本番レシートの端末では条件1で弾かれ、設定にも表示されない。App レビュー用ビルドで製品が
存在していれば条件2で弾かれる。判定は `MonbloProPreview`（Swift）と
`wirePreviewRow()`（`src/app.js`）に閉じている。

## 未実施（このリポジトリでは確認できないこと）

- Xcode / macOS での実ビルド（この環境は Linux。Swift は `swiftc -parse` の構文検査まで）
- TestFlight へのアップロード、実機の音・振動・課金
- ASC の App レコード作成と Pro 製品 `jp.signlink.Monblo.pro` の作成（ブラウザ作業）
