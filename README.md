# そらまめ

作業時間を記録すると、キャラクターが空を飛んで世界の首都をめぐる、自分専用のスマホアプリ（PWA）です。
仕様は [SPEC.md](SPEC.md)、開発のルールは [CLAUDE.md](CLAUDE.md) にあります。

## よく使うコマンド

| やりたいこと | コマンド |
|---|---|
| 最初に1回だけ：必要なものを入れる | `npm install` |
| 手元で動かす（PCとスマホで確認） | `npm run dev` |
| テストを実行する | `npm test` |
| 公開用にビルドする | `npm run build` |
| アイコン（`public/icon.svg`）を変えたあと、PNGを作り直す | `npm run icons` |
| 国・首都データを作り直す（下の説明を参照） | `npm run data:countries -- <ファイルのパス>` |
| ルートを作り直す | `npm run data:route` |

## 国・首都データとルートを作り直す

国名・首都名は外務省のページで確認して `scripts/data/asia.source.json` に手で書き、座標は GeoNames から取ります（SPEC.md §18.2）。

1. GeoNames の [cities15000.zip](https://download.geonames.org/export/dump/cities15000.zip) をダウンロードして展開する（リポジトリには入れない）
2. `npm run data:countries -- C:/どこか/cities15000.txt` を実行する → `src/data/countries.json` ができる
   - 確認できなかった首都があると、一覧が表示されます（その首都はアプリに出ません）
3. `npm run data:route` を実行する → `src/data/route.json` ができる（1周の距離や順番が表示されます）
4. `npm test` でテストが通ることを確認する

## 同じWi-Fiのスマホで確認する

1. PCで `npm run dev` を実行する
2. 表示される `Network: http://192.168.x.x:5173/` のアドレスを、スマホのブラウザで開く
   - PCとスマホが同じWi-Fiにつながっている必要があります
   - Windowsで「ファイアウォール」の確認が出たら、「プライベートネットワーク」を許可します
3. この方法では、ホーム画面への追加（PWAのインストール）は試せません（HTTPSではないため）

## GitHub Pages で公開する（最初の1回だけの設定）

1. GitHub で新しいリポジトリを作る（例：`soramame`。無料プランで Pages を使うには Public にする）
2. このフォルダをそのリポジトリにつなぎ、`main` ブランチを push する
   ```
   git remote add origin https://github.com/ユーザー名/soramame.git
   git push -u origin main
   ```
3. GitHub のリポジトリ画面で「Settings」→「Pages」を開き、「Source」を **GitHub Actions** にする
4. 「Actions」タブで「GitHub Pages に公開」が緑色のチェックになるまで待つ（数分）
5. `https://ユーザー名.github.io/soramame/` をスマホで開く

2回目からは、`main` に push するだけで自動で公開されます。

## クレジット

- 国名・首都名：外務省ホームページ「国・地域」の各国の基礎データ
- 首都の座標：[GeoNames](https://www.geonames.org/)（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)）
- 地図：[Natural Earth](https://www.naturalearthdata.com/)（パブリックドメイン。[world-atlas](https://github.com/topojson/world-atlas) パッケージの TopoJSON を使用）
- 作業中の画面の仮キャラ「羽の生えたコーヒー豆」とカフェの絵（`src/assets/`）は、このアプリのオリジナルです
- 書体：[Dela Gothic One](https://fonts.google.com/specimen/Dela+Gothic+One)（Copyright 2020 The Dela Gothic Project Authors）・[Zen Kaku Gothic New](https://fonts.google.com/specimen/Zen+Kaku+Gothic+New)（Copyright 2022 The Zen Project Authors）。どちらも [SIL Open Font License 1.1](https://openfontlicense.org/)。[@fontsource](https://fontsource.org/) のパッケージで入れています。ライセンスの全文は `public/licenses/`
- 天気データ・東方Projectのクレジットは、使い始めるフェーズで設定画面に表示します（SPEC.md §9、§12）
