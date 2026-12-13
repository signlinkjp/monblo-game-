# MONBLO!!（モンブロ）— No.001-D2 / 操作入れ替え・BGM再生・ブロック視認性

逆重力武器ブロックバトル。9列×16行の盤面を下から上へ積み、横一列を完成させると
武器が鍛造され、ボスへ飛んで攻撃する Web ゲーム（単体HTML・外部通信なし）。

- 基点: No.001-C（`signlinkjp/monblo-game-` の `main`）
- 本版: No.001-D2（剣の上下ボタン入れ替え、BGM再生の復帰、ブロック視認性の修正）
- ビルド: `dist/MONBLO.html`（画像・アイコン・JS・CSS 内蔵の単体版）/ `dist/index.html`（WebView 用の入口）

## 起動

```sh
# 単体版（そのままブラウザで開く）
dist/MONBLO.html

# ソース版
python3 -m http.server 8000      # http://localhost:8000/
node build.js                    # dist/MONBLO.html + dist/index.html を再生成
npm test                         # 90テスト（A回帰18 + B/T 18 + C 35 + iOS構成9 + D2 10）
python3 tests/browser_b.py downloads/monblo-d2-preview/   # Playwright 検証（99項目・要 Chromium）
python3 tests/d2_preview.py downloads/monblo-d2-preview/  # D2 操作・音・視認性の実画面検証（22項目）
python3 tests/verify_orientation.py  # ボスの天地・弓の向きの回帰
python3 tests/boss_states.py     # 3ボス×全ポーズと武器7種の画像ダンプ
python3 tools/make_icons.py      # assets/icon/ を再生成（元画像 source.jpg）
```
Node.js 22 以上。Web のビルドとテストは依存なしで動く。`npm ci` が要るのは iOS の
`npx cap sync ios`（Capacitor 8.6.2）と GitHub Actions の TestFlight ビルドだけ。

## 画面と導線（Tセット）

1. **オープニング** — アイコン＋ロゴ、タップでスタート
2. **ホーム** — ゲームスタート／遊び方／設定／プロモード／シェア、追加モード2種（ベスト表示）
3. **ゲーム** — 左上 ⌂ ホーム、⚙ 設定、Ⅱ 一時停止、♪ 音
4. **各サブ画面**（遊び方・設定・プライバシー・プロ案内）— すべて「戻る」「ホーム」ボタン付き
5. **プロゲート** — 大ボス直前（ストーリー）／追加モード選択時に Pro 案内
6. プライバシーポリシー・問い合わせ先は **t.maks.ts@gmail.com** に統一

## 操作（No.001-D2 で剣の上下を入れ替え）

- **左の剣（縦2ボタン）**
  - **剣先の上ボタン ↑（加速）**: 長押ししている間、上昇スピードが上がる（ソフトドロップ）
  - **持ち手の下ボタン ↓（一気）**: 一気に配置（ハードドロップ。上まで上がって固定）
  - ◀▶ 移動（長押しで連続移動）
- **右の盾**: タップで回転、180ms 長押しで防御、防御開始 520ms 以内の被攻撃はジャスト防御（0ダメ＋12反撃）
- 左右同時タッチ対応（剣と盾を別指で操作可）
- キーボード: ←→ 移動、↑ 長押しで加速、↓/Space で一気に配置、X 回転、Z 長押し防御
- 遊び方画面に同じ操作説明を日本語・英語で明記

## 武器7種（No.001-B 正式採用案）

| ID | 形 | 武器 | 属性 | 通常 | 固有効果 |
|---|---|---|---|---|---|
| 0 | I | 蒼晶槍 | 氷 | ×1.10 | 貫通。必殺「氷晶貫通槍」 |
| 1 | O | 黄金守護盾 | 光 | ×0.75 | 次の被攻撃 −30%（1回・重複なし） |
| 2 | T | 紫鋼戦槌 | 土 | ×1.00 | 次のライン攻撃 +15%（1回） |
| 3 | L | 紅蓮戦斧 | 炎 | ×1.15 | 炎の追加打撃表示 |
| 4 | J | 疾風ブーメラン | 風 | ×1.00 | 60%＋40%の2ヒット（往路・復路表示） |
| 5 | S | 翡翠魔弓 | 樹 | ×1.10 | 光の照準から矢。必殺は3本流星矢（合計一致） |
| 6 | Z | 雷鳴魔剣 | 雷 | ×1.05 | 2斬撃に分割（合計一致） |

- 消去セルの最多武器で攻撃（同数はID昇順）。4ライン以上で必殺演出。
- 基礎値 18/48/95/170（1/2/3/4ライン）、5以上は +70/行、コンボ +20%刻み（上限+100%）。
- 分割ダメージは整数で合計一致。表示が複数でもHPは1回だけ減算。
- 槌・盾のバフはボス交代・再開でクリア。ジャスト防御は12反撃のみ。

## 3ボスとストーリーモード

| ボス | 無料/Pro | HP | 周期 | 攻撃 |
|---|---|---|---|---|
| 氷牙獣（小） | 無料 | 100 | 10.5s | 12 |
| 溶岩巨人（中） | 無料 | 210 | 8.5s | 18 |
| 紅蓮竜王（大） | **Pro** | 360 | 7.0s | 23 |

- 通常は小ボス・中ボスまでプレイ可。中ボス撃破後、**プロゲート**が出て大ボスはPro解放時に続行。
- 3ボス討伐で勝利（全ボス討伐！）。

## 追加モード（No.001-C 本実装・Pro限定）

| モード | ルール | 終了 | 記録 |
|---|---|---|---|
| **エンドレス** | 倒すたびに次のボスが強化されてループ。W1 氷牙獣 → W2 溶岩巨人 → W3 紅蓮竜王 → W4 氷牙獣… | HP0／出現不能 | スコア・撃破数・到達ウェーブ・ベスト |
| **タイムアタック** | 120秒カウントダウン。ボスは3体ループ、HPは通常の70% | タイマー0／HP0 | スコア・撃破数・ベスト |

- エンドレス強化: HP `+15%/wave`、攻撃力 `+6%/wave`（上限40）、間隔 `−320ms/wave`（下限4200ms）、
  撃破ごとにHP +15回復、撃破ボーナス `250 + 50×(wave−1)`。
- タイムアタック: 撃破ごとにHP +10、撃破ボーナス 300。残り15秒以下でタイマーが赤点滅。
- 未解放でモードカードを押すと Pro シートが開き、選択中のモードを表示。Pro 有効化後はそのまま開始。
- ベストはホームのモードカードとリザルトに表示し、`localStorage['monblo.no001c.records']` に保存。
- 詳細仕様: `spec/04-modes.md`

### Pro の有効化とストア連携

- ブラウザ版は**課金なしのプレビュー**。Pro シートのボタンは端末内フラグのみを立てる
  （「プレビュー」と明記、実課金は発生しない）。
- `#pro=1`、`window.MONBLO.setPro(true)`、設定の「検証用」トグルは**プレビュー専用**。
- ネイティブ（`window.MONBLONative`）がある場合はストアの entitled だけを正とし、
  上記のフラグをすべて無視する。購入失敗時は Pro を有効化しない。
- ストア接続時のみ Pro シートに「購入を復元」（`#proRestore`）が出る（機種変更・再インストール用、App Store 3.1.1 対応）。
- 契約・配線例（WKWebView / Android WebView / Capacitor）: `docs/native-bridge.md`
- Capacitor 設定: `capacitor.config.json`（`webDir: dist`、`dist/index.html` が単体版へ遷移）
- iOS の確定値（2026-12-14）: Bundle ID `jp.signlink.Monblo` / Pro 製品 `jp.signlink.Monblo.pro` /
  配布プロファイル `MONBLO App Store CI`。詳細は `docs/ios-setup.md`
- ASC に Pro 製品を作る前の TestFlight では、設定画面に「テスト用：プロモードをプレビュー」が出る
  （サンドボックス かつ 製品未作成のときだけ。本番レシートでは表示されない。`docs/ios-setup.md`）

## アイコン（トモアキさん作成）

- 元画像: `assets/icon/source.jpg`（1254×1254、作成: トモアキさん）
- 生成: `python3 tools/make_icons.py`
  - 余白トリミング（ネオン枠が画面端まで届くため実質0〜1px）→ 1024×1024 に Lanczos 縮小＋軽い補正
  - `icon-1024.png`（App Store 用・アルファなし・角丸なし）
  - `icon-512/192/180/120/60.png`、`favicon-32/16.png`、`icon-512/192.webp`
  - `AppIcon.appiconset/`（iPhone/iPad 全サイズ + `Contents.json`）
  - `android/mipmap-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/`（ic_launcher / ic_launcher_round / adaptive foreground）、
    `mipmap-anydpi-v26/`、`values/colors.xml`
  - `icon-preview.png`（1024・iOSマスク・Android丸・各サイズ・アダプティブ前景の目視確認シート）
- ゲーム内: オープニングのアイコン、ホームのブランドマーク、favicon / apple-touch-icon（単体HTMLには data URI で内蔵）
- 32px 以下では文字ロゴが判読しづらい（意図したデザインの限界。ストア用は 1024 を使用）。

## iOS（Capacitor 8）

- 構成: `ios/App/App.xcodeproj`（Capacitor 8.6.2 / SPM）。Web は `dist/` → `npx cap sync ios` で
  `ios/App/App/public/` へ。`dist/index.html` が `MONBLO.html` へ遷移する
- ネイティブ: `ios/App/App/AppDelegate.swift`
  - `window.MONBLONative`（`isPro` / `purchasePro` / `restorePro` / `share` / `haptic` / `previewAvailable` / `previewPro`）
    を `.atDocumentStart` で注入
  - StoreKit 2 の `MonbloStore` プラグイン（`jp.signlink.Monblo.pro`・買い切り）。検証済みトランザクションのみ Pro
  - WKWebView: ピンチ/バウンス無効・リンクプレビュー無効・Release は `isInspectable=false`
  - AVAudioSession `.playback`（サイレントスイッチでも BGM/SE が出る）
- アイコン: `assets/icon/AppIcon.appiconset` の13枚をそのまま `Assets.xcassets` へ、スプラッシュは
  2732×2732（#04080f＋アイコン）
- TestFlight: `.github/workflows/ios-testflight.yml`（＝`docs/ios-testflight.yml`）を手動実行のみで使用。
  `signing=manual`・`upload=yes` が既定、ビルド番号は `run_number + 100`、IPA の中身を検査してから上げる
- バージョン: 1.0.0（Build 101〜）。Bundle ID `jp.signlink.Monblo` / プロファイル `MONBLO App Store CI`

```sh
npm ci
npm run build
npx cap sync ios
```

## 設定（Tセット）

- BGM（ON/OFF・音量、ボス別ループ）、効果音（ON/OFF・音量）、バイブ（ON/OFF）
- 演出（フル／軽量＝演出オフ。軽量は攻撃判定そのままで飛翔演出を省く）
- 言語（日本語／English）、文字サイズ（標準／大／特大）、描画品質（高＝DPR上限／低＝省電力）
- プライバシーポリシー、Pro検証トグル（ネイティブ時は非表示）、設定は localStorage に保存
- シェア: Web Share API → クリップボード → execCommand の順でフォールバック

## 描画・音・素材

- 盤面: WebGL2（WebGL1 フォールバック）で1ドロー。金属グラデ・ベベル・スペキュラ・
  紋章アトラス・色覚対応パターン（実線枠／内枠／破線枠）。コンテキストロストで
  Canvas 2D に自動切替、復帰で WebGL に戻る。
- 武器: Canvas 2D で描いたオリジナル7種（金属光沢・刃の反射・宝石・発光）。GPU テクスチャとして飛翔。
- ボス: 選択済み2D素材＋GPUメッシュ変形（呼吸・咆哮・突進・被弾リップル・怯み・撃破溶解）。
  **骨格付き3D/GLBは未統合**（No.001-B の調査どおり）。
- 音: Web Audio 合成のみ（外部音源なし）。コンプレッサでクリッピング対策、同時発音12、初回タップ解禁。
- No.001-C の軽量化: 未使用の `ice.webp` / `lava.webp` / `dragon.webp`（計243KB）を削除、
  背景を 1600→1024px（177→63KB）、ボス3枚を 1024px・q88 へ最適化（995→609KB）。
  単体HTMLは 1.47MB → **1.07MB**。

### 3D/GLB の調査結果（未統合の理由・No.001-B から継続）

`Ashwing_Drake_Lite_v1.0.0.glb` を実測: 11,407,532 B / 11,992 三角形 / 61 ジョイント /
5 クリップ / 2K テクスチャ3枚。ライセンスは商用利用可・改変可だが
「アセット単体での再配布・再アップロード不可（完成品への同梱は可）」。
本作の赤竜デザインと異なる上、単体HTMLの容量とソース引継ぎZIPでの再配布条件から
**本体未採用**。ボスは「2D高精細＋GPUシェーダー／メッシュ変形演出」であり、3D骨格モデルではない。

## セキュリティ / プライバシー

- 外部通信ゼロ: `fetch` / `XMLHttpRequest` / `WebSocket` / `sendBeacon` なし。CSP は
  `default-src 'none'; connect-src 'none'`（画像は data: / 同梱のみ）。
- 動的コード実行なし（`eval` / `new Function` / `document.write` なし）。`innerHTML` は
  静的文言と i18n 辞書のみ。動的な値は `textContent` / `replaceChildren`。
- 保存は `monblo.no001c.settings` と `monblo.no001c.records` の2キーのみ（氏名・位置・連絡先なし）。
- 問い合わせ先は `t.maks.ts@gmail.com` に統一（`tests/i18n.test.js` が他のメールアドレス混入を検出）。
- これらは `tests/security.test.js` がソースと `dist` を走査して検証。

## テストと実測（2026-12-14）

- `npm test`: **80/80 PASS**（A回帰18 + B/T 18 + C 35: モード14・i18n5・bridge9・security7 + iOS構成9）
- `tests/browser_b.py`: **99/99 PASS**（320×568 / 390×844 / 430×932、日英・特大含む）
  - 既存59項目（画面・入力・WebGL・Proゲート・設定・シェア・永続化・性能）
  - 追加: モードカード、Proシート、エンドレス開始〜WAVE2、撃破ボーナス、リザルト、ベスト保存/再読込、
    タイムアタック120秒・残り15秒警告・タイムアップ、ベスト保存、アイコン内蔵、
    英語＋特大のホーム/ゲーム/タイムアタック見出し、ネイティブ購入フロー（`MONBLONative` 注入）
- `tests/preview_row.py`: **12/12 PASS**（`MONBLONative` 注入でプレビュー行と復元ボタンの表示/非表示・Pro 反映・復元失敗の案内）
- 性能（390×844、Chromium Headless 159 / SwiftShader ソフトウェア描画、10秒×2、単独実行）:
  高品質 DPR1.6 **40.6〜42.6fps / p95 33.4ms**（No.001-B 同時条件 42.5〜44.8fps、差は約5%＝有意差なし）。
  全99項目を続けて実行した直後は 20.9fps まで落ちる（試験環境の負荷）。**物理端末・実GPUは未計測**。

## 既知の制限

- ボスは 2D 素材＋シェーダー変形（3D骨格GLB・物理アニメは未実装）
- iOS/Android 実機の音・振動（iOS は Vibration API 非対応）、実GPUの60fps は未検証
- iOS はプロジェクト・署名・ワークフローまで整備済みだが、**Xcode 実ビルド・TestFlight・実課金は未実施**
  （この環境は Linux のため Swift は構文検査まで。ASC の App レコードと Pro 製品もブラウザ作業待ち）
- Android ラッパーは未着手（`capacitor.config.json` の applicationId のみ）
- MONBLO の商標調査は未完了。公開前に知財確認
- 32px 以下のアイコンでは文字ロゴが読めない
- SwiftShader での画面・数値であり、実機の見え方・速度とは異なる

## Git / 引き継ぎ

- ブランチ: `main`（No.001-C までを fast-forward 済み。iOS 整備も `main` にコミット）
- 完全ソース: `downloads/MONBLO-No001C-complete-handoff.zip`（18MB以下、`dist/` と bundle 同梱）
- Git bundle: `monblo-no001c.bundle`（No.001-C 時点の履歴）
- GitHub リモートへの push は行っていない（リポジトリ `signlinkjp/monblo-game` は未作成）

## 次工程

1. トモアキさん: `signlinkjp/monblo-game` 作成 → `main` を push → Secrets 8つ登録（`docs/app-store-connect-setup.md` §1）
2. トモアキさん: ASC に App レコード（`MONBLO!!` / `jp.signlink.Monblo` / SKU `MONBLO001`）と
   Pro 製品（`jp.signlink.Monblo.pro`・¥200）を作成（同 §2・§3）
3. ワークフロー手動実行 → TestFlight → 実機で音・振動・購入・プレビューを確認
4. 追加モードのプレイテストとバランス調整（エンドレス強化率・タイムアタックのHP70%）
5. 背景・ボスの 3D 化可否判断（ライセンスと容量の再評価）、武器数値・ボスHPの調整
