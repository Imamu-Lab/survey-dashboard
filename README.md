# 学力調査 ダッシュボード システム（Ver_3.0.0 統合完成版）

## 1. プロジェクト概要と動作環境
共通マスタExcel（B）・解答CSV（C/D）・名簿・答案番号Excel（A）をブラウザ上で読み込み、集計・可視化・印刷プレビュー・データ出力・AI分析プロンプト生成を行う、ビルド不要の Vanilla HTML / CSS / JavaScript ダッシュボードシステムです。

- **公開・動作環境**: GitHub Pages および ローカル単体動作（ディレクトリ丸ごとの移動・`file://` 直開き対応）
- **2つの独立したダッシュボードツール**:
  1. **`survey-dashboard-admin.html`（教科調査用 統合分析ダッシュボード）**
     - 全体レポート、選択レポート、比較レポート、選択肢・解答類型分析、滞在時間クロス、AI分析用プロンプト生成（Ver_3.0.0）。
     - 委員会モード（複数市町村・学校）および学校モード（1校単独＋クラス自動判定）を完全自動で切り替え。
  2. **`survey-dashboard-personal.html`（個人帳票・指導支援ダッシュボード）**
     - クラス別ドットプロット（出席番号入り◯積み上げ、A〜D層背景帯、設問別色分け、クリックで個人票へジャンプ）。
     - 生徒名表示あり S-P表（S曲線・P曲線、生徒/問題の注意係数 Cs・Cp、Excelコピー・A4印刷対応）。
     - 個人レポート（個人レーダー、県全体得点分布、設問別解答一覧［MathJax数式対応］、個人＆クラス全員一括印刷）。

---

## 2. 設計上の絶対制約（AIへ修正依頼する際の前提ルール）
1. **ES Modules（`import` / `export`）や `fetch()` によるローカルファイル参照は禁止**
   - ローカル環境（`file://`）でHTMLを直接開いた際にCORSエラーで動かなくなるため、すべてのJSは通常の `<script src="...">` で順番に読み込み、グローバルスコープで共有します。
2. **ファイル間の読み込み順序を維持すること**
   - 各HTMLの末尾で指定されている `lib/` → 状態・データ読込JS → UI・描画・機能JS → 起動JS の読み込み順序を厳守してください。
3. **印刷用CSSは `css/` へ外部化しないこと**
   - 印刷プレビュー（`print.js` / `personal-print.js`）は `window.open('', '_blank')` へHTMLを書き出す仕組みのため、相対パスの `<link>` は使えません。印刷画面のスタイルは各印刷JS内の `printStyle` を編集します。
4. **`switchTab()` のボタン特定ルール**
   - UIのタブ切り替えは `button[onclick="switchTab('...')"]` を検索してアクティブ状態を切り替えています。HTML上の `onclick` 記述形式は変更しないでください。

---

## 3. ディレクトリ・ファイル構成マップ

```text
dashboard/
├── survey-dashboard-admin.html      # 統合分析ダッシュボード（委員会・学校共通）
├── survey-dashboard-personal.html   # 個人帳票・指導支援ダッシュボード（ドットプロット・S-P表・個人票）
├── README.md                        # 本設計マップ
├── lib/                             # 共通外部ライブラリ（PapaParse, SheetJS, Chart.js, Boxplot, MathJax）
│   ├── papaparse.min.js
│   ├── xlsx.full.min.js
│   ├── chart.umd.min.js
│   ├── chartjs-chart-boxplot.umd.min.js
│   └── mathjax/
├── css/                             # スタイルシート群
│   ├── base.css                     # [admin] 全体土台・グリッド・カード等
│   ├── file-load.css                # [admin] 手順1〜4ガイド画面
│   ├── export-panels.css            # [admin] 出力テーブル・コピー欄
│   ├── analysis-tabs.css            # [admin] 選択肢・時間分析タブ
│   ├── ai-drawer.css                # [admin] AIドロワー
│   ├── personal-base.css            # [personal] 全体土台・ヘッダー・タブ
│   ├── personal-file-load.css       # [personal] 手順1〜4ガイド画面
│   ├── personal-report.css          # [personal] 個人レポート・テーブル
│   └── personal-views.css           # [personal] ドットプロット・S-P表スタイル
└── js/                              # JavaScript群
    ├── state-utils.js               # [admin] 共有変数・共通ユーティリティ
    ├── data-loader.js               # [admin] マスタ・名簿・CSV読込・範囲判定
    ├── ui-panels.js                 # [admin] ガイドUI・タブ切替・メンテナンス
    ├── charts-dashboard.js          # [admin] グラフ共通・箱ひげ図・全体/選択/比較描画
    ├── tab-choice.js                # [admin] 選択肢・解答類型分析タブ
    ├── tab-time.js                  # [admin] 滞在時間クロスタブ
    ├── export.js                    # [admin] 県・地域データ出力
    ├── print.js                     # [admin] 比較/選択レポート印刷プレビュー
    ├── main.js                      # [admin] ドロップゾーン・イベント・初期化
    ├── ai-prompt-config.js          # [admin] AIプロンプト設定
    ├── ai-drawer.js                 # [admin] AIドロワー制御
    ├── personal-state-utils.js      # [personal] 共有変数・MathJax数式ユーティリティ
    ├── personal-data-loader.js      # [personal] マスタ・名簿・CSV読込
    ├── personal-ui-panels.js        # [personal] ガイドUI・タブ切替・メンテナンス
    ├── personal-report.js           # [personal] 個人レポート描画・生徒ナビ・レーダー
    ├── personal-dotplot.js          # [personal] クラス別ドットプロット描画・個人ジャンプ・印刷
    ├── personal-sp-table.js         # [personal] 生徒名表示S-P表・S/P曲線・注意係数・TSVコピー・印刷
    ├── personal-print.js            # [personal] 個人・クラス全員印刷プレビュー（MathJax対応）
    └── personal-main.js             # [personal] ドロップゾーン・イベント・初期化