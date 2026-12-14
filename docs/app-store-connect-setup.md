> **D10優先事項（2026-12-15 JST）：現在は完全無料・単一モード。Pro商品を作成、添付、購入テスト、復元テストしないこと。下記は将来の課金検討用に残したD9以前の履歴。既存のApp ID・署名構成のみ継続使用。実際のASC商品状態は担当AIが確認し、審査メタデータから旧Pro説明を除くこと。**

# App Store Connect / GitHub — トモアキさんの作業（MONBLO!!）

API で作れない2つだけ、ブラウザでの作業が必要。値はそのままコピーして使える。

---

## 1. GitHub リポジトリ作成 → 初回 push

1. https://github.com/new
   - Owner: `signlinkjp`
   - Repository name: `monblo-game`
   - Public
   - **README / .gitignore / license は追加しない**（このリポジトリの内容をそのまま push するため）
2. このフォルダ（`work/monblo/monblo-work`、ブランチ `main`）から push:

```sh
git remote add origin https://github.com/signlinkjp/monblo-game.git
git push -u origin main
```

3. Actions が有効になったら **Settings → Secrets and variables → Actions** に
   `docs/ios-setup.md` の表の8つを登録する。
4. 公開ページを使う場合のみ **Settings → Pages**（Branch: `main` / root）を有効化し、
   `https://signlinkjp.github.io/monblo-game/privacy.html` が 200 になることを確認する
   （プライバシーポリシー URL として ASC に登録する）。

---

## 2. App Store Connect に「App」を新規作成

https://appstoreconnect.apple.com/apps → 「+」→「新規アプリ」

| 項目 | 入力値 |
|---|---|
| プラットフォーム | iOS |
| 名前 | `MONBLO!!` |
| 主言語 | 日本語 |
| バンドル ID | `jp.signlink.Monblo`（一覧に出る。出ない場合は Bundle ID 登録の反映待ち） |
| SKU | `MONBLO001` |
| ユーザアクセス | フルアクセス |

作成後の初期設定:

| 項目 | 値 |
|---|---|
| カテゴリ（プライマリ） | ゲーム → パズル |
| カテゴリ（セカンダリ） | ゲーム → アクション（任意） |
| 価格 | 無料（Pro は App 内課金） |
| 年齢区分 | 4+（暴力表現は抽象的・リアルな流血なし） |
| プライバシーポリシー URL | `https://signlinkjp.github.io/monblo-game/privacy.html` |
| サポート URL | `https://github.com/signlinkjp/monblo-game` |
| マーケティング URL | `https://signlinkjp.github.io/monblo-game/` |
| App Privacy | 「データを収集していません」→ 公開（API では公開できない） |

---

## 3. App 内課金（Pro）を作成

App のページ →「App 内課金」→「+」→「非消費型」

| 項目 | 入力値 |
|---|---|
| 参照名 | `MONBLO Pro` |
| 製品 ID | `jp.signlink.Monblo.pro`（`src/bridge.js` の `PRODUCT_ID` と完全一致） |
| 価格 | ¥200（PENTO シリーズの Pro と同じ買い切り） |
| 表示名（日本語） | `プロモード` |
| 説明（日本語） | 大ボス「ドラゴ」への挑戦と、追加モード（エンドレス／タイムアタック）を解放します。 |
| 表示名（English） | `Pro Mode` |
| スクリーンショット | 1024×1024 以上（`assets/icon/icon-1024.png` を流用可） |
| 審査用メモ | 無料部分：小ボス「フロスト」・中ボス「マグマ」・全7武器。Pro：大ボス「ドラゴ」と追加2モード。 |

作成後の状態が「提出準備完了」になれば、TestFlight ビルドから商品が引けるようになる
（それまでは TestFlight の設定画面に「テスト用：プロモードをプレビュー」スイッチが出る。
`docs/ios-setup.md` の「TestFlight プレビュー」参照）。

---

## 4. 最初のビルド

1. GitHub → Actions →「MONBLO!! iOS TestFlight」→ Run workflow
   - `signing=manual` / `build_number` 空欄（= run number + 100）/ `upload=yes`
2. TestFlight にビルドが届いたら実機で確認:
   - 起動 → オープニング → ホーム → ストーリー（フロスト）
   - Pro シート → 購入（サンドボックス。Pro 製品が「提出準備完了」なら実購入テストが可能）
   - 製品がまだ無い間は 設定 →「テスト用：プロモードをプレビュー」を ON → エンドレス／タイムアタックを確認
   - 音（サイレントスイッチを切った状態でも BGM/SE が出る）、振動、シェアシート
3. 問題なければ ASC でバージョン情報（説明文・スクリーンショット・App Privacy）を埋めて審査提出。
   Pro 製品も同じバージョンに添付する（未添付だと却下要因）。
