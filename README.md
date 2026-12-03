\# 学力調査 管理用ダッシュボード（Ver\_2.6.0）



\## 1. プロジェクト概要と動作環境

共通マスタExcel（B）・解答CSV（C/D）・名簿・答案番号Excel（A）をブラウザ上で読み込み、集計・可視化・印刷プレビュー・データ出力・AI分析用プロンプト生成を行う管理用ダッシュボードです。



\- \*\*公開・動作環境\*\*: GitHub Pages および ローカル単体動作（ディレクトリ丸ごとの移動・`file://` 直開き対応）

\- \*\*技術構成\*\*: ビルド不要の Vanilla HTML / CSS / JavaScript



\---



\## 2. 設計上の絶対制約（AIへ修正依頼する際の前提ルール）

1\. \*\*ES Modules（`import` / `export`）や `fetch()` によるローカルファイル参照は禁止\*\*

&#x20;  - ローカル環境（`file://`）でHTMLを直接開いた際にCORSエラーで動かなくなるため、すべてのJSは通常の `<script src="...">` で順番に読み込み、グローバルスコープで共有します。

2\. \*\*ファイル間の読み込み順序を維持すること\*\*

&#x20;  - `lib/` → `state-utils.js` → 各機能JS → `main.js` → `ai-prompt-config.js` → `ai-drawer.js` の順で読み込む前提で組まれています。

3\. \*\*印刷用CSSは `css/` へ外部化しないこと\*\*

&#x20;  - `js/print.js` の印刷プレビューは `window.open('', '\_blank')` へHTMLを書き出す仕組みのため、相対パスの `<link>` は使えません。印刷画面の見た目を直す場合は `js/print.js` 内の `printStyle` を編集します。

4\. \*\*`switchTab()` のボタン特定ルール\*\*

&#x20;  - `js/ui-panels.js` の `switchTab(id)` は `button\[onclick="switchTab('...')"]` を検索してタブのアクティブ状態を切り替えています。`index.html` のタブボタンの `onclick` 記述形式は変更しないでください。



\---



\## 3. ディレクトリ・ファイル構成マップ



```text

dashboard/

├── index.html                   # 画面骨格（タブ・入力UI・グラフcanvas・AIドロワーHTML）

├── README.md                    # 本設計マップ

├── lib/                         # 外部ライブラリ（相対パス参照）

│   ├── papaparse.min.js         # CSV解析

│   ├── xlsx.full.min.js         # Excel読み込み（SheetJS）

│   ├── chart.umd.min.js         # グラフ描画（Chart.js）

│   └── chartjs-chart-boxplot.umd.min.js  # 箱ひげ図プラグイン

├── css/                         # スタイルシート（index.html の <head> で順に読み込み）

│   ├── base.css                 # 全体土台・グリッド・カード・グラフ枠・本体印刷設定

│   ├── file-load.css            # 手順1〜4のファイル読み込みガイド画面

│   ├── export-panels.css        # 県データ出力・地域データ出力テーブル＆コピー欄

│   ├── analysis-tabs.css        # 「選択肢・解答類型分析」と「滞在時間クロス」タブ

│   └── ai-drawer.css            # 右側のAI分析プロンプト作成ドロワー

└── js/                          # JavaScript（index.html の </body> 直前で上から順に読み込み）

&#x20;   ├── state-utils.js           # 全体共有変数（charts, allRows, analysisRows, masterConfig等）・共通ユーティリティ

&#x20;   ├── data-loader.js           # マスタExcel（設定/問題/選択肢/解答類型/県データ）・名簿・CSV読み込み＆集計行構築

&#x20;   ├── ui-panels.js             # ガイドUI更新・教科切替・タブ切替・メンテナンスタブ各パネル更新

&#x20;   ├── charts-dashboard.js      # グラフ共通・箱ひげ図・得点層・観点別、全体/選択/比較タブの描画

&#x20;   ├── tab-choice.js            # 選択肢・解答類型・短答式（自動採点）分析・事前診断・縦持ち出力

&#x20;   ├── tab-time.js              # 滞在時間クロス集計・グラフ・箱ひげ図・コピー出力

&#x20;   ├── export.js                # 県データ出力（prefExport）・選択対象配下出力（regionExport）とコピー

&#x20;   ├── print.js                 # 比較レポート・選択レポートのA4横印刷プレビュー生成（専用CSS内包）

&#x20;   ├── main.js                  # ドロップゾーン・ファイル入力イベント登録・起動時の初期処理

&#x20;   ├── ai-prompt-config.js      # AI分析プロンプトのロール・共通ルール・タブ別テンプレート設定

&#x20;   └── ai-drawer.js             # AIドロワー制御・表示データのMarkdown生成・既存描画関数の自動フック連動

