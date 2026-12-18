# 学力調査 ダッシュボード システム（Ver_3.1.0 統合完成版）

## 1. プロジェクト概要と動作環境
共通マスタExcel（B）・解答CSV（C/D）・名簿・答案番号Excel（A）をブラウザ上で読み込み、集計・可視化・印刷プレビュー・データ出力・AI分析プロンプト生成を行う、ビルド不要の Vanilla HTML / CSS / JavaScript ダッシュボードシステムです。

- **公開・動作環境**: GitHub Pages および ローカル単体動作（ディレクトリ丸ごとの移動・`file://` 直開き対応）
- **2つの独立した教科調査用ダッシュボードツール**:
  1. **`survey-dashboard-admin.html`（教育委員会向け 統合分析ダッシュボード）**
     - 全体レポート、選択レポート、比較レポート、選択肢・解答類型分析、滞在時間クロス、AI分析用プロンプト生成（Ver_3.1.0）。
     - 委員会モード（教育事務所・市町村・学校）に対応。個人情報関連機能やMathJaxを含まない軽量・高セキュリティ設計。
  2. **`survey-dashboard-school.html`（学校向け 統合支援ダッシュボード）**
     - 1つのHTMLファイル内で「ファイル読み込み・全体・選択・比較・選択肢・滞在時間」の基本分析から、「個人レポート」までをシームレスに完結。
     - ファイル読み込み最下部の「オプション機能を表示」チェック（Advanced Mode）をONにすると、**クラス別 dotplot（ドットプロット）** と **生徒名表示あり S-P表** が出現する段階的UI設計。
     - 学校現場の利便性を考慮し、個人情報保護の観点から個人レポート・ドットプロット・S-P表タブではAIプロンプト機能を自動非表示化。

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

## 3. ディレクトリ・ファイル構成マップ（Ver_3.1.0 整理版）

```text
dashboard/
├── survey-dashboard-admin.html      # 教育委員会向け統合分析ダッシュボード
├── survey-dashboard-school.html     # 学校向け統合・指導支援ダッシュボード（Advanced Mode対応）
├── README.md                        # 本設計マップ
├── lib/                             # 共通外部ライブラリ（PapaParse, SheetJS, Chart.js, Boxplot, MathJax）
│   ├── papaparse.min.js
│   ├── xlsx.full.min.js
│   ├── chart.umd.min.js
│   ├── chartjs-chart-boxplot.umd.min.js
│   └── mathjax/
├── css/                             # スタイルシート群
│   ├── base.css                     # [共用] 全体土台・グリッド・カード・オプション切替等
│   ├── file-load.css                # [共用] 手順1〜4ガイド画面・ローディング表示
│   ├── export-panels.css            # [admin] 出力テーブル・コピー欄
│   ├── analysis-tabs.css            # [admin] 選択肢・時間分析タブ
│   ├── ai-drawer.css                # [admin] AIドロワー
│   ├── personal-report.css          # [school] 個人レポート・テーブル
│   └── personal-views.css           # [school] ドットプロット・S-P表スタイル
└── js/                              # JavaScript群
    ├── state-utils.js               # [共用] 共有変数・数学/数式・共通ユーティリティ
    ├── data-loader.js               # [共用] マスタ・名簿・CSV読込・ロール別範囲判定
    ├── ui-panels.js                 # [共用] ガイドUI・タブ切替・Advanced切替・メンテナンス
    ├── charts-dashboard.js          # [共用] グラフ共通・箱ひげ図・全体/選択/比較描画
    ├── tab-choice.js                # [共用] 選択肢・解答類型分析タブ
    ├── tab-time.js                  # [共用] 滞在時間クロスタブ
    ├── export.js                    # [共用] 県・地域データ出力
    ├── print.js                     # [admin] 比較/選択レポート印刷プレビュー
    ├── personal-report.js           # [school] 個人レポート描画・生徒ナビ・レーダー
    ├── personal-dotplot.js          # [school] クラス別ドットプロット描画・個人ジャンプ・印刷
    ├── personal-sp-table.js         # [school] 生徒名表示S-P表・S/P曲線・注意係数・TSVコピー・印刷
    ├── personal-print.js            # [school] 個人・クラス全員印刷プレビュー（MathJax対応）
    ├── main.js                      # [共用] ドロップゾーン・イベント・初期化
    ├── ai-prompt-config.js          # [admin] AIプロンプト設定
    └── ai-drawer.js                 # [admin] AIドロワー制御