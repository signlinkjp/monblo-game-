# MONBLO!!（モンブロ）— No.001-D3 / HP・自動防御・回復システム

逆重力武器ブロックバトル。10列×17行の盤面を下から上へ積み、横一列を完成させると
武器が鍛造され、ボスへ飛んで攻撃する Web ゲーム（単体HTML・外部通信なし）。

- 基点: No.001-D2（`signlinkjp/monblo-game-` の `main`）
- 本版: No.001-D3 — **HP 5個のハート制・4ライン同時消しの自動防御・回復**、
  3ボス（フロスト／マグマ／ドラゴ）の新数値、盤面10×17、剣と盾の間に盤面を置く配置、
  ユーザー名保存・日英切替、BGMテンポの段階アップと効果音の追加
- ビルド: `dist/MONBLO.html`（画像・アイコン・JS・CSS 内蔵の単体版）/ `dist/index.html`（WebView 用の入口）

## 起動

```sh
# 単体版（そのままブラウザで開く）
dist/MONBLO.html

# ソース版
python3 -m http.server 8000      # http://localhost:8000/
node build.js                    # dist/MONBLO.html + dist/index.html を再生成
npm test                         # 103テスト（A回帰19 + B/T 18 + C 35 + iOS構成9 + D2 9 + D3 13）
python3 tests/browser_b.py downloads/monblo-d3-preview/   # Playwright 検証（102項目・要 Chromium）
python3 tests/d2_preview.py downloads/monblo-d3-preview/  # 剣の上下操作・音・視認性の実画面検証（22項目）
python3 tests/verify_orientation.py  # ボスの天地・弓の向きの回帰（9項目）
python3 tests/preview_row.py     # TestFlightプレビュー行の表示/非表示（12項目）
python3 tests/boss_states.py     # 3ボス×全ポーズと武器7種の画像ダンプ
python3 tools/make_icons.py      # assets/icon/ を再生成（元画像 source.jpg）
```

Node.js 22 以上。Web のビルドとテストは依存なしで動く。`npm ci` が要るのは iOS の
`npx cap sync ios`（Capacitor 8.6.2）と GitHub Actions の TestFlight ビルドだけ。

## 画面と導線（Tセット）

1. **オープニング** — アイコン＋ロゴ、タップでスタート
2. **ホーム** — ゲームスタート／遊び方／設定／プロモード／シェア、追加モード2種（ベスト表示）
3. **ゲーム** — 上から ボスカード（小）／名前・ハート・ステージ／防御・回復チャージ／盤面／剣・盾
   - 左上 ⌂ ホーム、⚙ 設定、Ⅱ 一時停止、♪ 音
4. **各サブ画面**（遊び方・設定・プライバシー・プロ案内）— すべて「戻る」「ホーム」ボタン付き
5. **プロゲート** — 大ボス直前（ストーリー）／追加モード選択時に Pro 案内
6. プライバシーポリシー・問い合わせ先は **t.maks.ts@gmail.com** に統一

ゲーム画面の No.001-D3 変更点:

- ボス表示スペースを縮小し、**ボスHPゲージと攻撃までの秒数をカード下部へ移動**
- **名前・♥5個のHP・ステージ**を横一列、その下に**防御チャージ（🛡 n/2〜4）と回復チャージ（♥+ n/4〜6）**
- **盤面は剣（左）と盾（右）の間**。盤面10×17（縦長）
- **ネクストは形だけ**（武器名の文字を廃止）、ゲーム下部の説明文・「回転／防御」の文字を廃止
- **剣の上ボタンを長尺化**、下ボタンは**300msの連続誤入力抑制**
- リスタートは設定画面へ移動、**ユーザー名**を設定で変更して端末に保存

## 操作（No.001-D2 の剣の上下＋No.001-D3 の自動防御）

- **左の剣（縦）**
  - **剣先の上ボタン ↑（加速）**: 長押ししている間、上昇スピードが上がる（ソフトドロップ）
  - **◀ ▶**: 移動（長押しで連続移動）
  - **持ち手の下ボタン ↓（一気）**: 一気に配置（ハードドロップ。上まで上がって固定）
    - 300ms以内の連打は無視（連続誤入力抑制）
- **右の盾**: タップで回転。**防御は自動**（4ライン同時消しのチャージで発動）
- 左右同時タッチ対応（剣と盾を別指で操作可）
- キーボード: ←→ 移動、↑ 長押しで加速、↓/Space で一気に配置、X 回転
- 遊び方画面に同じ操作説明を日本語・英語で明記

## 戦闘ルール（No.001-D3）

| 項目 | 値 |
|---|---|
| プレイヤーHP | **5（ハート5個）**、上限5 |
| 被弾 | ハート −1（ボス攻撃間隔ごと） |
| 防御 | **4ライン同時消し**を 小ボス2回／中ボス3回／大ボス4回 → **次の攻撃を完全防御（被害ゼロ）** |
| 回復 | 4ライン同時消しを 小ボス4回／中ボス5回／大ボス6回 → **HP +1**（1サイクル1回まで） |
| チャージ | ボス攻撃ごとにリセット。5ライン以上の消去はチャージにならない（ダメージは入る） |
| ボス撃破 | 残りハートを**次ステージへ引き継ぎ**（無料回復なし） |
| 敗北 | ハート0、または武器の出現スペースなし |

- 盾ボタンは**回転専用**。チャージが条件を満たすと**盾が発光**し、次の攻撃を自動で受ける。
- 黄金守護盾（O武器）の固有効果は「**次の被弾を無効（1回）**」（HPが1単位のため30%軽減から変更）。

### 3ボスとストーリーモード

| ボス | 無料/Pro | HP | 攻撃間隔 | 防御/回復チャージ |
|---|---|---|---|---|
| **フロスト**（小・氷） | 無料 | 1,000 | 50秒 | 2 / 4 |
| **マグマ**（中・土） | 無料 | 1,800 | 40秒 | 3 / 5 |
| **ドラゴ**（大・炎） | **Pro** | 2,800 | 30秒 | 4 / 6 |

- 通常は小ボス・中ボスまでプレイ可。中ボス撃破後、**プロゲート**が出て大ボスはPro解放時に続行。
- 3ボス討伐で勝利（全ボス討伐！）。数値は**暫定バランス**（No.001-D3 の指定値）。
  実プレイの手応えを見て D4 で調整する前提。

## 武器7種（No.001-B 正式採用案）

| ID | 形 | 武器 | 属性 | 通常 | 固有効果 |
|---|---|---|---|---|---|
| 0 | I | 蒼晶槍 | 氷 | ×1.10 | 貫通。必殺「氷晶貫通槍」 |
| 1 | O | 黄金守護盾 | 光 | ×0.75 | 次の被弾を無効（1回・重複なし） |
| 2 | T | 紫鋼戦槌 | 土 | ×1.00 | 次のライン攻撃 +15%（1回） |
| 3 | L | 紅蓮戦斧 | 炎 | ×1.15 | 炎の追加打撃表示 |
| 4 | J | 疾風ブーメラン | 風 | ×1.00 | 60%＋40%の2ヒット（往路・復路表示） |
| 5 | S | 翡翠魔弓 | 樹 | ×1.10 | 光の照準から矢。必殺は3本流星矢（合計一致） |
| 6 | Z | 雷鳴魔剣 | 雷 | ×1.05 | 2斬撃に分割（合計一致） |

- 消去セルの最多武器で攻撃（同数はID昇順）。4ライン以上で必殺演出。
- 基礎値 18/48/95/170（1/2/3/4ライン）、5以上は +70/行、コンボ +20%刻み（上限+100%）。
- 分割ダメージは整数で合計一致。表示が複数でもHPは1回だけ減算。
- 槌・盾のバフはボス交代・再開でクリア。

## 追加モード（No.001-C 本実装・Pro限定）

| モード | ルール | 終了 | 記録 |
|---|---|---|---|
| **エンドレス** | 倒すたびに次のボスが強化されてループ。W1 フロスト → W2 マグマ → W3 ドラゴ → W4 フロスト… | HP0／出現不能 | スコア・撃破数・到達ウェーブ・ベスト |
| **タイムアタック** | 120秒カウントダウン。ボスは3体ループ、HPは通常の**30%** | タイマー0／HP0 | スコア・撃破数・ベスト |

- エンドレス強化: HP `+15%/wave`、攻撃力 `+10%/wave`（上限3＝ハート2個分まで）、間隔 `−900ms/wave`（下限12秒）、
  撃破ごとにHP +1（上限5）、撃破ボーナス `250 + 50×(wave−1)`。
- タイムアタック: 撃破ごとにHP +1、撃破ボーナス 300。残り15秒以下でタイマーが赤点滅。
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

- **プレイヤー名**（最大12文字・端末に保存、HUDに表示、リスタートボタンもこの画面）
- BGM（ON/OFF・音量、ボス別ループ／進むほどテンポアップ）、効果音（ON/OFF・音量）、バイブ（ON/OFF）
- 演出（フル／軽量＝演出オフ。軽量は攻撃判定そのままで飛翔演出を省く）
- 言語（日本語／English）、文字サイズ（標準／大／特大）、描画品質（高＝DPR上限／低＝省電力）
- プライバシーポリシー、Pro検証トグル（ネイティブ時は非表示）、設定は localStorage に保存
- シェア: Web Share API → クリップボード → execCommand の順でフォールバック

## 描画・音・素材

- 盤面: WebGL2（WebGL1 フォールバック）で1ドロー。金属グラデ・ベベル・スペキュラ・
  紋章アトラス・色覚対応パターン（実線枠／内枠／破線枠）。コンテキストロストで
  Canvas 2D に自動切替、復帰で WebGL に戻る。10×17でもセルは正方形。
- 武器: Canvas 2D で描いたオリジナル7種（金属光沢・刃の反射・宝石・発光）。GPU テクスチャとして飛翔。
- ボス: 選択済み2D素材＋GPUメッシュ変形（呼吸・咆哮・突進・被弾リップル・怯み・撃破溶解）。
  **骨格付き3D/GLBは未統合**（No.001-B の調査どおり）。
- 音: Web Audio 合成のみ（外部音源なし）。コンプレッサでクリッピング対策、同時発音12、初回タップ解禁。
  No.001-D3 で BGM を小→中→大の順にテンポアップ、配置音・回転音・武器攻撃音・4ライン専用音・
  防御音・HP回復音・盾発光音を追加。
- No.001-C の軽量化: 未使用の `ice.webp` / `lava.webp` / `dragon.webp`（計243KB）を削除、背景を 1600→1024px。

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
- 保存は `monblo.no001c.settings`（設定・ユーザー名）と `monblo.no001c.records`（ベスト）の2キーのみ。
  位置・連絡先などの個人情報は取得しない。ユーザー名は端末内のみで、外部送信はない。
- 問い合わせ先は `t.maks.ts@gmail.com` に統一（`tests/i18n.test.js` が他のメールアドレス混入を検出）。
- これらは `tests/security.test.js` がソースと `dist` を走査して検証。

## テストと実測（2026-12-14 / No.001-D3）

- `npm test`: **103/103 PASS**（A回帰19 + B/T 18 + C 35: モード14・i18n5・bridge9・security7 + iOS構成9 + D2 9 + D3 13）
- `tests/browser_b.py`: **102/102 PASS**（320×568 / 390×844 / 430×932、日英・特大含む）
  - 画面・入力・WebGL・Proゲート・設定・シェア・永続化・モード・性能
  - D3追加: 盾タップは回転のみ／4ラインチャージで盾発光→被弾ゼロ／次はハート−1／
    4ライン回復でハート+1／剣と盾の同時操作／下ボタン連打の抑制
- `tests/d2_preview.py`: **22/22 PASS**、`tests/verify_orientation.py`: **9/9 PASS**、
  `tests/preview_row.py`: **12/12 PASS**
- 性能（390×844、Chromium Headless 159 / SwiftShader ソフトウェア描画、10秒×3・単独実行）:
  高品質 DPR2 **42.6〜46.7fps / p95 33.4ms**（No.001-D2 40.6〜42.6fps と同等以上）。
  全102項目を続けて実行した直後は 22.4fps まで落ちる（試験環境の負荷）。**物理端末・実GPUは未計測**。
- 実画面スクリーンショット（No.001-D3、390×844 / 320×568 / 430×932）:
  オープニング・ホーム・設定（ユーザー名）・遊び方・開始画面・盤面・盾発光・自動防御・被弾・回復・
  一時停止・英語UI・リロード後の名前保持を目視確認（`reports/no001d3-verification.md`）

## 既知の制限

- ボスは 2D 素材＋シェーダー変形（3D骨格GLB・物理アニメは未実装）
- iOS/Android 実機の音・振動（iOS は Vibration API 非対応）、実GPUの60fps は未検証
- iOS はプロジェクト・署名・ワークフローまで整備済み。TestFlight は Build 101〜106 まで配信実績、
  本版は**未発火**（内容確定後に Build 107 で発火予定）
- Android ラッパーは未着手（`capacitor.config.json` の applicationId のみ）
- MONBLO の商標調査は未完了。公開前に知財確認
- ボスHP・攻撃間隔・防御/回復チャージ数は **No.001-D3 の暫定値**。D4 でプレイテスト調整
- 32px 以下のアイコンでは文字ロゴが読めない
- SwiftShader での画面・数値であり、実機の見え方・速度とは異なる

## Git / 引き継ぎ

- ブランチ: `feat/monblo-no001-d3`（No.001-D3 統合。**未push・未マージ**、PR未作成）
- 完全ソース: `downloads/MONBLO-No001C-complete-handoff.zip`（No.001-C 時点）

## 次工程（No.001-D4 案）

1. 戦闘バランス最適化（HP/チャージ数/攻撃間隔の実プレイ調整）
2. 剣盾デザインの高精細化、全武器7種の必殺技強化、ボス攻撃演出の強化
3. BGM・効果音の高品質化（`downloads/monblo-sfx-pack-2026-12-14.zip` の217本の採用検討）
4. GPU描画最適化と実機検証（音・振動・購入・60fps）
5. 追加モードのプレイテストとバランス調整（エンドレス強化率・タイムアタックHP30%）
