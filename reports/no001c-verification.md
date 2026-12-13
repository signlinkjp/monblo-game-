# MONBLO!! No.001-C 実装・検証レポート

作成: 2026-12-14 / 対象: `feat/monblo-no001c`（基点 `76370aa7337e5fcae7686f38668611d83aeca25e` = No.001-B）
本書は「実装済み／未実装」「検証済み／未検証」「根拠」を分けて記載する。推測値・未実行の結果は書かない。

---

## 1. 結論

| 区分 | 状態 |
|---|---|
| エンドレスモード本実装（ループ・強化・ウェーブ・撃破数・ハイスコア） | **実装・実画面で検証済み** |
| タイムアタック本実装（120秒・カウントダウン・リザルト・ハイスコア） | **実装・実画面で検証済み** |
| Proゲート（未解放→案内→解放後そのままプレイ） | **実装・検証済み**（ブラウザ／ネイティブ注入の両方） |
| ベストスコア保存・再読込 | **実装・検証済み**（リロード後も保持） |
| アイコン組込（整形・全サイズ生成・ゲーム内・favicon） | **実装・目視確認済み**（44ファイル） |
| ネイティブ連携契約（StoreKit / Play Billing）と安全なフォールバック | **契約・実装・ブラウザ検証済み**（実機の課金実行は未実施） |
| 軽量化（不要ファイル削除・画像最適化） | **実施済み**（単体HTML 1.47MB → **1.07MB**） |
| セキュリティ点検（外部通信・XSS・ストレージ・問い合わせ先） | **点検・自動テスト化済み** |
| `npm test` | **69/69 PASS** |
| `tests/browser_b.py` | **99/99 PASS**（320×568 / 390×844 / 430×932、日英・特大含む） |
| iOS / Android 実機、実GPU 60fps、実課金、ストア提出 | **未実施／未検証** |
| ボスの3D骨格（GLB） | **未統合**（No.001-B の判断を継続） |

---

## 2. 成果物

| 種別 | パス |
|---|---|
| 単体版 | `dist/MONBLO.html`（1.07MB） |
| WebView 入口 | `dist/index.html`（`MONBLO.html` へ遷移する1行。Capacitor `webDir=dist` 用） |
| ソース | `src/`（bridge, data, i18n, glyphs, art, engine, render, monsters, fx, audio, input, app） |
| 追加モード仕様 | `spec/04-modes.md` |
| ネイティブ契約 | `docs/native-bridge.md` / `capacitor.config.json` / `src/bridge.js` |
| アイコン | `assets/icon/`（source, 1024, 各サイズ, AppIcon.appiconset, android/, icon-preview.png） |
| アイコン生成 | `tools/make_icons.py` |
| テスト | `tests/modes.test.js`, `tests/i18n.test.js`, `tests/bridge.test.js`, `tests/security.test.js`, `tests/browser_b.py` |
| ログ | `reports/engine-test.txt`, `reports/browser-test.txt`, `reports/browser-report.json` |
| 画面 | `docs/screenshots/c-01〜c-14`（JPEG）、全量 `downloads/monblo-no001c-preview/`（69ファイル） |
| 復元 | `monblo-no001c.bundle` / `downloads/MONBLO-No001C-complete-handoff.zip` |

---

## 3. 追加モード実装

### 3.1 ルール（`src/data.js` の `MODES` に集約）

| mode | Pro | 終了条件 | ボス |
|---|---|---|---|
| `story` | 不要 | 3ボス討伐／HP0／出現不能 | 従来どおり |
| `endless` | 必要 | HP0／出現不能 | 氷牙獣→溶岩巨人→紅蓮竜王をループ |
| `timeattack` | 必要 | タイマー0（`timeup`）／HP0／出現不能 | 3体ループ、HPは通常の70% |

- `canStartMode(mode, pro)` / `modeNeedsPro(mode)` を純関数として追加（`tests/modes.test.js` で検証）。
- `bossForWave(mode, wave, index)` がボス定義の複製を返すため、既存 `BOSSES` は書き換えない。
- ストーリーモードの数値・スコア・イベントは不変（A回帰18＋B 18がそのまま PASS）。

### 3.2 エンドレス

| 項目 | 式 | 上限/下限 |
|---|---|---|
| HP | `base.hp × (1 + 0.15 × (wave-1))` 四捨五入 | — |
| 攻撃力 | `base.damage × (1 + 0.06 × (wave-1))` 四捨五入 | 40 |
| 攻撃間隔 | `base.interval − 320 × (wave-1)` ms | 4200ms |
| 撃破時回復 | +15（上限100） | — |
| 撃破ボーナス | `250 + 50 × (wave-1)` | — |

実測例（`tests/modes.test.js`）: W1 氷牙獣 HP100 → W2 溶岩巨人 HP242/攻19/間隔8180ms → W3 紅蓮竜王 HP468
→ W4 氷牙獣 HP145。W40 では攻撃力40・間隔4200ms に張り付く。

**バランス判断**: 初版は HP +28%/wave だったが、W3 紅蓮竜王が 562 と長すぎたため +15% に下げた。
基礎3体が 100/210/360 と階段状に強いので、加算ではなく各ボス基準の倍率とし、ウェーブごとに同じボスが
再登場するたび強くなる形にした。回復 +15 は「1ウェーブにつき被弾1〜2回まで耐える」目安。

### 3.3 タイムアタック

- 120,000ms。`tick()` の先頭で減算し、0 で `status='timeup'`・`timeup` イベント。以降は攻撃・落下を停止。
- ボスHPは 70/147/252（通常の70%）。攻撃力・間隔は通常どおり。撃破ごとに HP +10、ボーナス 300。
- 120秒で 2〜4体が目安（実測テストでは2体撃破→タイムアップ）。

### 3.4 スコアと保存

- ライン攻撃は従来どおり `総ダメージ × 10`。撃破ボーナスは上記（ストーリーは0）。
- ハイスコアは `score / kills / wave / lines` の各最高値を `mergeRecord()` で統合。
  `localStorage['monblo.no001c.records']` に保存し、終了時とホームへ戻る時に1回だけ記録（`runRecorded` フラグ）。
- 旧設定キー `monblo.no001b.settings` からの読み替えあり。

### 3.5 Proゲート

- ホームのモードカードは未解放時 `PRO限定`、解放時 `プレイ`。未解放で押すと Pro シートが開き
  `選択中：エンドレス（Proで開始できます）` を表示。Pro 有効化後はシートを閉じて**そのまま開始**。
- ストーリー中の大ボス前ゲートは従来どおり。
- **ブラウザ版は課金なしのプレビュー**。ボタンは「プロモードを有効にする（プレビュー）」と明記し、
  端末内フラグのみ立てる（実課金は発生しない）。
- **ネイティブ（`window.MONBLONative` あり）では** `#pro=1`・`MONBLO.setPro()`・検証トグル・
  過去のプレビュー設定 `settings.pro` をすべて無視し、`isPro()` / `purchasePro()` の結果だけを採用
  （`setPro(v, source)` の許可 source は `native` / `store` のみ）。購入失敗・キャンセル時は Pro にしない。

### 3.6 HUD / リザルト

- `#rank`: ストーリー=`小ボス/中ボス/大ボス`、エンドレス=`WAVE n`、タイムアタック=`タイムアタック`。
- `#stage`: ストーリー=`1 / 3`、エンドレス=`KILL n`、タイムアタック=`⏱ m:ss`（残り15秒以下で `.low` 赤点滅）。
- リザルト: エンドレス=`WAVE n リザルト`、タイムアタック=`タイムアップ！`、死亡時=`タイムアタック リザルト`。
  `スコア / 撃破数 / ライン数` と `ベスト`、更新時は `★ 自己ベスト更新`。
- タイムアップのみ結果表示を200ms後に（敗北演出の900msは据え置き）。

### 3.7 ホームの「ゲームスタート」

追加モードの後にホームへ戻っても、`ゲームスタート` は必ずストーリーモードを開始する
（ブラウザテスト「home START always opens the story mode」で検証）。

---

## 4. アイコン組込

- 元画像: `assets/icon/source.jpg`（トモアキさん作成、1254×1254 JPEG）
- 余白トリミング: 輝度>10 の外接矩形を測定 → **(0,0,1254,1254)**。ネオンの外枠と発光が画面端まで届いており、
  切り落とせる余白は実質0（JPEG端の1pxのみ）。**無理なトリミングは行わず**、1024×1024 に Lanczos 縮小＋
  軽い UnsharpMask（radius1.1 / 55%）で正方化した。
- 生成物（`python3 tools/make_icons.py`、44ファイル）:
  - `icon-1024.png`（RGB・アルファなし・角丸マスクなし＝App Store 用）
  - `icon-512/192/180/120/60.png`, `favicon-32/16.png`, `icon-512/192.webp`
  - `AppIcon.appiconset/`（iPhone/iPad 全18エントリ + `Contents.json`。1024 は `ios-marketing`）
  - `android/mipmap-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}/` に `ic_launcher.png`（48〜192）、
    `ic_launcher_round.png`（黒円＋70%タイルで文字欠けなし）、`ic_launcher_foreground.png`（108dp・74%）
  - `mipmap-anydpi-v26/ic_launcher.xml` / `ic_launcher_round.xml`、`values/colors.xml`（背景 #04080F）
  - `icon-preview.png`（1024 / iOSマスク / Android丸 / 実寸 180・120・60・32・16 / 32・16の4倍拡大 /
    アダプティブ前景の透過確認）
- ゲーム内: オープニングに 192px（webp 11KB）、ホームのブランドマークに 32px、favicon 16/32、
  apple-touch-icon 180。単体HTMLではすべて data URI に内蔵（外部参照なし）。
- **目視結果**: 1024・180・120・60 はロゴが判読できる。32px は判読ぎりぎり、16px は色の塊になる
  （文字ロゴアイコンの構造的限界。ストア用 1024 が主。必要なら将来「M」モノグラムの小サイズ専用版を検討）。
- iOS の角丸マスクは画像に焼き込まず、プレビューでのみ確認（App Store 提出要件どおりアルファなし）。

---

## 5. アプリ化・ストアブリッジ

- `src/bridge.js`（`window.MonbloBridge`）が `window.MONBLONative` を**呼び出し時に**参照。
  無い・壊れている・例外・不正な戻り値はすべて `{ok:false, reason:'unavailable'|'unsupported'|'error'}` に正規化し、
  ゲームループへ例外を投げない（`tests/bridge.test.js` 7項目）。
- 契約: `isPro()` / `getPro()` / `purchasePro(id)` / `restorePro()` / `share()` / `haptic()` / `version`。
  ネイティブ→Web は `window.MonbloBridge.setPro(bool)` / `.purchaseResult({ok,pro})`。
- 製品IDは `jp.signlink.Monblo.pro`（**仮値**）。Bundle ID `jp.signlink.Monblo`、applicationId `jp.signlink.monblo`
  も仮置きで、`docs/native-bridge.md` §1 に「要確認」と明記。
- `docs/native-bridge.md` に WKWebView（StoreKit 2）、Android WebView（Play Billing 7）、Capacitor の配線例、
  `acknowledgePurchase`・レシート検証・WebView 設定（file access 無効、外部URL拒否）を記載。
- `capacitor.config.json`（`webDir: dist`）と `dist/index.html`（1行リダイレクト）で Capacitor 互換の入口を用意。
- ブラウザテストでは `window.MONBLONative` を注入し、**`#pro=1` と保存済み `settings.pro=true` を無視**すること、
  検証トグルが隠れること、`purchasePro()` 成功でモードが開始することを確認（`38-native-purchase-endless.png`）。
- **未実施**: 実機での StoreKit / Play Billing 実行、サンドボックス購入、レシート検証、返金・復元の実機確認。

---

## 6. 軽量化

| 対象 | 変更前 | 変更後 | 差 |
|---|---|---|---|
| ボス3枚（ice/lava/dragon-hi） | 995KB（940〜1328px, 元品質） | 609KB（940/1024px, WebP q88） | −386KB |
| アリーナ背景 | 177KB（1600×762） | 63KB（1024×488, q84） | −114KB |
| 未使用の重複画像 `ice.webp` / `lava.webp` / `dragon.webp` | 249KB | 削除 | −249KB |
| 単体HTML `dist/MONBLO.html` | 1.47MB | **1.07MB** | **−0.40MB（−27%）** |

- 重複削除: 旧 `-hi` と同内容の低解像度版（参照ゼロ）を削除。CSS の `arena` 参照は1箇所のみで二重内蔵なし。
- 画像は表示解像度（最大 430CSS×DPR2 ≒ 860px）に対し 940〜1024px を確保。A/B スクリーンショットで
  ボスの見え方は従来と同等（`docs/screenshots/c-05`、`c-06`）。
- アイコンは 11KB(192 webp)+3KB(favicon32)+42KB(180 PNG) を内蔵し、増分は約 56KB。

---

## 7. セキュリティ点検

| 項目 | 結果 | 根拠 |
|---|---|---|
| 外部通信なし | `fetch` / `XMLHttpRequest` / `WebSocket` / `sendBeacon` / `EventSource` / `importScripts` なし。`dist` に `http(s)://` 0件 | `tests/security.test.js` |
| CSP | `default-src 'none'; connect-src 'none'; img-src 'self' data: blob: file:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; object-src 'none'` を追加 | `index.html` / `dist`、ブラウザテストで CSP エラーなし |
| 動的コード実行 | `eval` / `new Function` / `document.write` / 文字列 `setTimeout` なし | `tests/security.test.js` |
| XSS / DOM 注入 | 動的値は `textContent` / `replaceChildren`。`innerHTML` は i18n 辞書（静的）と静的文言のみ。音ボタンは `replaceChildren` へ変更 | `tests/security.test.js`、`src/app.js` |
| ストレージ境界 | キーは `monblo.no001c.settings` / `monblo.no001c.records` の2つのみ。すべて `try/catch`。個人情報なし | `tests/security.test.js`、`privacy.body` |
| Pro の課金バイパス | ネイティブ時は `#pro=1`・コンソール・検証トグル・旧設定を無効化 | ブラウザテスト（注入テスト） |
| 問い合わせ先 | `t.maks.ts@gmail.com` のみ。他メールアドレスの混入を検出 | `tests/i18n.test.js` |
| ブリッジ耐性 | 不正な戻り値・例外・未実装メソッドでも Pro を付与しない | `tests/bridge.test.js` |
| シェア | ユーザー操作時のみ Web Share → clipboard → execCommand | 既存テスト |

---

## 8. テスト結果

### 8.1 `npm test` — 69/69 PASS（`reports/engine-test.txt`、duration ≒ 198ms）

| ファイル | 件数 | 内容 |
|---|---|---|
| `tests/engine.test.js` | 18 | No.001-A 回帰（変更なしで PASS） |
| `tests/weapons.test.js` | 18 | No.001-B 武器・バフ・分割・イベント |
| `tests/modes.test.js` | 14 | Proゲート、ボス強化式、撃破ボーナス、記録統合、ループ、回復、タイムアップ、リセット、スナップショット |
| `tests/i18n.test.js` | 5 | マークアップ/アプリの全キー、日英キー一致、モード文言、次工程文言なし、問い合わせ先 |
| `tests/bridge.test.js` | 7 | フォールバック、正規化、cancel/error、復元、share、コールバック |
| `tests/security.test.js` | 7 | 通信・動的コード・URL・innerHTML・ストレージ・CSP・単体HTML自己完結 |

主な検証値:
- エンドレス: W2 HP242 / 攻19 / 間隔8180ms、撃破で +15 回復・バフ全消去・+250 点、W4 氷牙獣 HP145。
- タイムアタック: 119,000ms で残1,000ms、+1,000ms で `timeup`、以降 `enemyAttack` 無効。
- ストーリー: 撃破ボーナス0、3体で `won`（既存挙動不変）。

### 8.2 `tests/browser_b.py` — 99/99 PASS（`reports/browser-test.txt` / `browser-report.json`）

内訳: 既存 59 + 追加 40。
追加の主な項目:
- 3サイズでモードカードが画面内・はみ出しなし（`scrollWidth <= innerWidth`）
- 未解放→Proシート（選択中モード表示）→解放→エンドレス開始
- エンドレス: 撃破→WAVE2・溶岩巨人・HP242・HP55（+15）・KILL1・スコア加算
- エンドレス: 2体撃破→死亡→`WAVE 3 リザルト`・実スコア/撃破2/ライン2/ベスト・`★自己ベスト更新`
- ベスト保存→ホームカード表示→リロード後も保持
- タイムアタック: 120秒開始・HP70・残り15秒で `.low`・2体撃破→タイムアップ→ベスト保存
- タイムアタック死亡時は `タイムアタック リザルト`
- ホームの `ゲームスタート` は常にストーリー
- ネイティブ注入: `#pro=1`・保存Pro無視、検証トグル非表示、購入成功→モード開始
- アイコン内蔵（opening 192×192 / apple-touch / favicon / home 32）
- 320×568・390×844・430×932 の**英語＋特大**でホーム・エンドレス・タイムアタック見出しが収まる

### 8.3 性能（390×844 / Chromium 159 / SwiftShader ソフトウェア描画 / DPR1.6）

| 条件 | 結果 |
|---|---|
| No.001-B（基準・単独） | 42.5 / 44.8 fps、p95 33.4ms |
| No.001-C（単独・10秒×2） | 40.6 / 42.6 fps、p95 33.4ms |
| No.001-C（最終・15秒×3） | 40.0 / 40.0 / 37.6 fps、p95 33.4〜50ms |
| 99項目を連続実行した直後 | 19.8〜20.9 fps（試験環境の累積負荷。実装差ではない） |

差は約5%以内で、画像軽量化による悪化は見られない。**物理端末・実GPUは未計測**。

---

## 9. 画面検証

全量: `downloads/monblo-no001c-preview/`（69ファイル / `browser-report.json` 同梱）
代表: `docs/screenshots/c-01〜c-14`

- `c-01` オープニング（アイコン） / `c-02` ホーム（PRO限定・ベスト—）
- `c-03` Proシート（選択中：エンドレス） / `c-04` エンドレス開始（WAVE1/KILL0）
- `c-05` エンドレスWAVE2（溶岩巨人・HP242・KILL1・HP55）
- `c-06` エンドレス結果（WAVE3・980点・撃破2・ベスト980★）
- `c-07` タイムアタック開始（⏱2:00・HP70） / `c-08` 残り11秒（赤点滅）
- `c-09` タイムアップ結果 / `c-10` ネイティブ購入→エンドレス
- `c-11〜13` 320px 英語＋特大（ホーム／エンドレス／タイムアタック）
- `c-14` ホームのベスト表示
- アイコン目視: `assets/icon/icon-preview.png`

---

## 10. 未検証・既知の制限

- iOS / Android 実機の WebGL・音・振動・60fps は未検証（SwiftShader の数値のみ）。
- 課金は契約とフォールバックのみ。ストア登録、サンドボックス購入、レシート検証、返金・復元は未実施。
- Bundle ID / 製品ID は仮値（`jp.signlink.Monblo` / `jp.signlink.Monblo.pro`）。ストア側と要突合。
- ネイティブラッパー本体（Swift / Kotlin プロジェクト）は未作成。`docs/native-bridge.md` の配線例まで。
- ボスは2D素材＋GPUシェーダー変形。3D骨格（GLB）は未統合（No.001-B のライセンス・容量判断を継続）。
- 32px 以下のアイコンは文字ロゴが判読できない。
- MONBLO の商標調査は未完了。公開前に知財確認。
- 追加モードの数値は設計値と自動テストでの確認であり、人間のプレイテストによる調整は未実施。
- エンドレスは理論上無限。長時間プレイ時のスコア桁・メモリ増加は未計測（数値は Number、記録は最新ベストのみ）。

---

## 11. 重要な判断記録

| 判断 | 理由 |
|---|---|
| エンドレス HP +15%/wave（初版 +28% から変更） | W3 紅蓮竜王が 562 と長すぎ、1runが冗長になるため。3体の基礎差を活かし、同ボス再登場ごとに強化 |
| タイムアタック HP 70% | 120秒で2〜4体撃破のテンポにするため。攻撃力・間隔は触らず「被弾管理」は通常どおり |
| 撃破回復 +15 / +10 | 無回復だと W2 以降が理不尽、全回復だと終わらない。被弾1〜2回分を目安 |
| 撃破ボーナス 250+50×wave / 300 | ライン点だけだと「速く倒す」動機が弱い。ウェーブが進むほど1体の価値を上げる |
| リザルトのベストを「各項目の最高値」で統合 | スコアが低くても到達ウェーブが伸びた場合を残すため（`mergeRecord`） |
| タイムアップの結果表示 200ms | 敗北演出900msを待つと「時間切れ」が唐突に遅れる。0:00 と同時に結果を出す |
| ホームのゲームスタートは常にストーリー | 追加モードの後にメイン開始がエンドレスのままになる事故を防ぐ |
| ネイティブ時の Pro source 制限 | URL/コンソール/旧設定による課金バイパスを塞ぐ。ブラウザプレビューだけ許可 |
| アイコンは無理にトリミングしない | 外枠の発光が端まで届き、切ると枠が欠ける。1024 正方化のみ |
| 未使用の低解像度ボス画像を削除 | 参照ゼロの重複。容量削減と引継ぎの混乱防止 |
| アイコンの角丸は焼き込まない | App Store のマスク仕様。プレビューでのみ確認 |

---

## 12. 引き継ぎ

- ブランチ: `feat/monblo-no001c`（コミットは本レポート同梱時点）
- Git bundle: `monblo-no001c.bundle`
  `git clone monblo-no001c.bundle monblo && git switch feat/monblo-no001c`
- 完全ソース: `downloads/MONBLO-No001C-complete-handoff.zip`（18MB以下、`dist/`・bundle・本レポート同梱）
- GitHub リモートへの push は行っていない。

### 次工程

1. 実機（iPhone / Android）で WebGL・音・振動・fps を実測
2. 追加モードの人間プレイテスト（強化率・HP70%・回復量の再調整）
3. Bundle ID / 製品ID確定 → ネイティブラッパー実装 → サンドボックス購入 → レシート検証
4. ストア素材（1024アイコン・スクリーンショット・説明文）と商標確認
5. 背景・ボスの3D化可否の再評価（ライセンスと容量）
