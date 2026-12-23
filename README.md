# 学力調査・質問調査 ダッシュボード システム（Ver_3.4.1 統合版）

## 1. プロジェクト概要と動作環境
共通マスタExcel（B）・解答CSV（C/D）・質問調査CSV（E）・名簿・答案番号Excel（A）をブラウザ上で読み込み、集計・可視化・印刷プレビュー・データ出力・AI分析プロンプト生成を行う、ビルド不要の Vanilla HTML / CSS / JavaScript ダッシュボードシステムです。

- **公開・動作環境**: GitHub Pages および ローカル単体動作（ZIP配付・ディレクトリ丸ごとの移動・`file://` 直開き対応）
- **2軸ロール設計（`window.DASHBOARD_ROLE`）**:
  - 立場：`admin`（教育委員会・管理用） / `school`（学校用）
  - 調査種別：教科調査（`admin`, `school`） / 質問調査（`admin-q`, `school-q`）

### 提供ツール一覧
1. **`survey-dashboard-admin.html`（教科調査・教育委員会向け 統合分析ダッシュボード / `ROLE: 'admin'`）**
   - 全体レポート、選択レポート、比較レポート、選択肢・解答類型分析、滞在時間クロス、AI分析用プロンプト生成。
   - 委員会モード（教育事務所・市町村・学校）に対応。個人情報関連機能やMathJaxを含まない軽量・高セキュリティ設計。
2. **`survey-dashboard-school.html`（教科調査・学校向け 統合支援ダッシュボード / `ROLE: 'school'`）**
   - 1つのHTMLファイル内で「ファイル読み込み・全体・選択・比較・選択肢・滞在時間」の基本分析から、「個人レポート」までをシームレスに完結。
   - ファイル読み込み最下部の「オプション機能を表示」チェック（Advanced Mode）をONにすると、**クラス別ドットプロット**と**生徒名表示ありS-P表**が出現する段階的UI設計。
   - 個人情報保護の観点から、個人レポート・ドットプロット・S-P表タブではAI分析ボタンを自動無効化（ドロワー表示時は自動で閉じる）。
3. **`survey-dashboard-admin-q.html`（質問調査・管理用ダッシュボード / `ROLE: 'admin-q'`）**
   - 3ステップ読み込み（B:共通マスタ → E:質問調査CSV → A:名簿・答案番号）＋オプション（C/D:追加教科CSV）に対応。
   - 全体レポート（質問項目別分布・横置きExcelコピー・CSV全体再集計）、選択レポート（県データ比較・単問/全問A4横印刷）、比較レポート、クロス分析（追加教科CSV結合による平均得点率・スピアマン順位相関係数・棒グラフ）、AI分析プロンプト生成を提供。
4. **`survey-dashboard-school-q.html`（質問調査・学校向けダッシュボード / `ROLE: 'school-q'`）**
   - 3ステップ読み込み（B:共通マスタ → E:質問調査CSV → A:名簿・答案番号）＋オプション（C/D:追加教科CSV）に対応。
   - 学校・クラス単位での選択レポート／比較レポート／印刷プレビュー、個人回答タブ（`js/question-personal.js`・表示中はAI分析ボタンを自動無効化）、クロス分析（オプション）、AI分析プロンプト生成を提供。
   - 全体レポートにて、エンドユーザーがExcelで自由に二次分析できる **「生徒別回答一覧（1人1行）」コピペ出力**（氏名列の含有切替チェックボックス、自由記述の1セル整形、追加教科CSV読込時の得点・満点・正答率(%)出力対応）を提供。

---

## 2. 設計上の絶対制約・改修時の留意点（AI・開発者向けルール）

1. **ES Modules（`import` / `export`）や `fetch()` によるローカルファイル参照は禁止**
   - ローカル環境（`file://`）でHTMLを直接開いた際にCORSエラーで動かなくなるため、すべてのJSは通常の `<script src="...">` で順番に読み込み、グローバルスコープで共有します。
2. **ファイル間の読み込み順序を維持すること**
   - 各HTMLの末尾で指定されている `lib/` → 共通コア・読込・UI・出力JS（`state-utils.js` → `data-loader.js` → `ui-panels.js` → `export.js`）→ ロール別専用モジュール（`charts-dashboard.js` / `personal-*.js` / `question-*.js`）→ 起動JS（`main.js`）→ AIドロワー（`ai-prompt-config.js` → `ai-drawer.js`）の順序を厳守してください。
3. **印刷用CSSは `css/` へ外部化しないこと**
   - 印刷プレビュー（`print.js` / `personal-print.js` / `question-print.js`）は `window.open('', '_blank')` へHTMLを書き出す仕組みのため、相対パスの `<link>` は使えません。印刷画面のスタイルは各印刷JS内にインライン記述します。
4. **`switchTab()` のボタン特定ルール**
   - UIのタブ切り替えは `button[onclick="switchTab('...')"]` を検索してアクティブ状態を切り替えています。HTML上の `onclick` 記述形式は変更しないでください。
5. **共通モジュールと専用モジュールの名前衝突・フックルール**
   - `charts-dashboard.js`（教科版）と `question-dashboard.js`（質問版）は同一名の描画関数（`drawOverallDashboard` 等）を持つため、同一HTMLに同時読み込みしないでください。
   - 質問版固有の仕様は `isQuestionMode()` 分岐または専用フック（`onDashboardFileLoaded`, `onDashboardFileLoadFailed`, `onQuestionMasterLoaded`, `onQuestionAnalysisRowsBuilt`, `onCrossTabActivated`）経由で連携します。
   - クリップボードコピー処理は `export.js` の `copyTextareaToClipboard()` に統一されています。
6. **AI分析プロンプト機能のUIルール**
   - 全4ツール共通で、ヘッダー右上のAI分析ボタン（`#aiDrawerToggleBtn`）は常に表示され、「ファイル読み込み」「メンテナンス」、および学校版の個人分析系タブ（「個人レポート」「クラス別ドットプロット」「S-P表」「個人回答」）表示時は自動で `disabled`（グレーアウト＋ツールチップ表示）になります。

---

## 3. ディレクトリ・ファイル構成マップ（Ver_3.4.1）

```text
dashboard/
├── index.html                        # GitHub Pages等の開発・動作確認用ハブ（全4ツール・外部ツールへの入口）
├── survey-dashboard-admin.html       # 教科調査・教育委員会用ダッシュボード
├── survey-dashboard-school.html      # 教科調査・学校用ダッシュボード（Advanced Mode対応）
├── survey-dashboard-admin-q.html     # 質問調査・管理用ダッシュボード
├── survey-dashboard-school-q.html    # 質問調査・学校用ダッシュボード（1人1行出力対応）
├── README.md                         # 本設計マップ＆変更履歴
├── lib/                              # 共通外部ライブラリ（PapaParse, SheetJS, Chart.js, Boxplot, MathJax）
│   ├── papaparse.min.js
│   ├── xlsx.full.min.js
│   ├── chart.umd.min.js
│   ├── chartjs-chart-boxplot.umd.min.js
│   └── mathjax/
├── css/                              # スタイルシート群
│   ├── base.css                      # [共用] 全体土台・グリッド・カード・タブ・オプション切替等
│   ├── file-load.css                 # [共用] ガイド画面（4ステップ / 3ステップ .flow-3step 対応）
│   ├── export-panels.css             # [教科共用] 出力テーブル・コピー欄
│   ├── analysis-tabs.css             # [教科共用] 選択肢・時間分析タブ
│   ├── ai-drawer.css                 # [全共用] AIドロワー（:disabledボタンスタイル含む）
│   ├── personal-report.css           # [school専用] 個人レポート・テーブル
│   ├── personal-views.css            # [school専用] ドットプロット・S-P表スタイル
│   └── question-views.css            # [質問共用] 質問一覧・横置き出力・1人1行出力・比較UI・クロス分析(STEP3〜5)
└── js/                               # JavaScript群
    ├── state-utils.js                # [共用] ロール/モード2軸判定・共有変数・数式/共通ユーティリティ
    ├── data-loader.js                # [共用] 設定/学校コード/名簿読込・CSV解析・入口委譲
    ├── ui-panels.js                  # [共用] 3/4ステップガイドUI・タブ切替・Advanced切替・AIボタン無効化連動
    ├── export.js                     # [共用] 共通コピー関数(copyTextareaToClipboard)・教科データ出力
    ├── charts-dashboard.js           # [教科共用] グラフ共通・箱ひげ図・全体/選択/比較描画
    ├── tab-choice.js                 # [教科共用] 選択肢・解答類型分析タブ
    ├── tab-time.js                   # [教科共用] 滞在時間クロスタブ
    ├── print.js                      # [教科共用] 比較/選択レポート印刷プレビュー
    ├── personal-report.js            # [school専用] 個人レポート描画・生徒ナビ・レーダー
    ├── personal-dotplot.js           # [school専用] クラス別ドットプロット描画・個人ジャンプ・印刷
    ├── personal-sp-table.js          # [school専用] 生徒名表示S-P表・S/P曲線・注意係数・TSVコピー・印刷
    ├── personal-print.js             # [school専用] 個人・クラス全員印刷プレビュー（MathJax対応）
    ├── question-loader.js            # [質問共用] 質問/選択肢/県/教科1・2マスタ読込・重複検証・集計
    ├── question-dashboard.js         # [質問共用] 質問版 全体/選択/比較・横置き・1人1行出力・AI連動
    ├── question-cross.js             # [質問共用] クロス分析 STEP3〜5（追加教科CSV・結合・相関・AI連動）
    ├── question-personal.js          # [school-q専用] 個人回答タブ描画・生徒ナビ・氏名/クラスなしフォールバック
    ├── question-print.js             # [質問共用] 質問版 選択レポート印刷プレビュー（単問/全問A4横）
    ├── main.js                       # [共用] ドロップゾーン・イベント・起動分岐
    ├── ai-prompt-config.js           # [全共用] 教科用・質問用AIプロンプト設定
    └── ai-drawer.js                  # [全共用] 全4ツール共通AIドロワー制御（ボタン無効化・全タブビルダー）
```

---

## 4. バージョン管理・変更履歴の記録ルール
本システムの変更履歴は、以下のルールに従って `README.md` へ記録します。

1. **マイナーアップデート（`Ver_X.Y.Z` の上から2桁目の更新：例 `Ver_3.1.0` → `Ver_3.2.0` → `Ver_3.3.0`）**
   - 修正・機能追加・構成変更の具体的な内容を、変更履歴セクションに**追記形式**で詳細に記録します。
2. **メジャーアップデート（上から1桁目の更新：例 `Ver_3.4.0` → `Ver_4.0.0`）**
   - 旧メジャーバージョン（`Ver_3.*.*`）に蓄積された各マイナーバージョンの記録を要約して**「Ver_3 の修正内容まとめ」**として整理し、新しいメジャーバージョン系列の履歴を開始します。
3. **ハブページ（`index.html`）の同期更新**
   - バージョン更新や主要機能の追加・復活を行った際は、`index.html` のバージョン表記・各ツールカードの説明文・推奨読み込み順も併せて見直す。
   
---

## 5. 変更履歴

### Ver_3.4.2
- **教科調査版（`admin` / `school`）の分析タブへ問題遷移ボタンを追加**
  - `survey-dashboard-admin.html` / `survey-dashboard-school.html` の「選択肢・解答類型分析」タブおよび「滞在時間クロス」タブにおいて、対象選択リストと問題選択リストの間に「←前の問題へ」「次の問題へ→」ボタンを追加。
  - `js/tab-choice.js` に `updateChoiceQuestionNavButtons()` / `moveChoiceQuestion()`、`js/tab-time.js` に `updateTimeQuestionNavButtons()` / `moveTimeQuestion()` を追加。
  - ボタン操作時に問題プルダウンの選択表示・集計・グラフ・出力テキストに加え、既存のフック経由でAI分析用プロンプトドロワーも自動連動して切り替わるよう実装。
  - 問題が0件・1件の場合や先頭／最終問題を表示中の場合は、該当ボタンを自動で無効化（`disabled`）。ボタン未配置でもエラーが出ないガード付き。
  - `css/analysis-tabs.css` に共通ボタンスタイル（`.question-nav-controls` / `.question-nav-button`）を追記し、両タブのコントロールパネルは均等配置に統一。
  - `survey-dashboard-admin.html` / `survey-dashboard-school.html` の画面内バージョン表記を `Ver_3.4.2` に更新。

### Ver_3.4.1
- **質問調査・学校用ダッシュボード（`survey-dashboard-school-q.html`）の「個人回答」タブ復活・モジュール分離**
  - リファクタリング時に欠落していた「個人回答」タブを、`school-q` 専用モジュール `js/question-personal.js` として新規分離のうえ復活。
  - 既存の共通関数（`naturalGroupCompare` / `formatGroupLabel` / `getQuestionChoiceDisplay` 等）を流用し、クラス情報なし・氏名なし名簿でもエラーなく動作するフォールバックを実装。
  - タブ構成を「比較レポート → 個人回答 → クロス分析（オプション）→ メンテナンス」の順に整理。
  - 個人情報保護のため、`personal` タブ表示中は既存の `isPersonalRestrictedTab()` によりAI分析ボタンを自動無効化（ドロワー表示時は自動閉じ）。
  - `js/question-dashboard.js` に再集計・リセット時の連携フック（`setupPersonalView` / `resetPersonalView`）を追加し、`css/question-views.css` に個人回答タブ用スタイルを追記。
- **選択レポートUIの軽微な調整（`school-q` / `admin-q`）**
  - `school-q` 選択レポートの集計単位初期値を「クラス」から「学校」へ変更。
  - `school-q` / `admin-q` 選択レポートのコントロールパネルを2行レイアウト化（1行目：集計単位・対象・印刷ボタン×2、2行目：質問プルダウンを単独行・横幅いっぱい）。
  
### Ver_3.4.0
- **質問調査版（`admin-q` / `school-q`）への AI分析プロンプト機能統合**
  - `ai-prompt-config.js` に質問調査専用設定 `AI_QUESTION_PROMPT_CONFIG` を追加（全体・選択・比較・クロス分析の各タブ用テンプレート、自由記述本文非出力ルール、相関解釈ガイド等）。
  - `ai-drawer.js` を拡張し、質問調査版の4タブ（`overall` / `region` / `compare` / `cross`）向けデータビルダーを実装。
    - 個人情報保護のため、自由記述項目は回答あり／未回答の人数と割合のみ出力（本文は非出力）。
    - 選択レポート／比較レポートでは、選択中1問の詳細分布に加えてオプションで「配下対象別サマリー」「全質問のサマリー一覧」の出力に対応。
    - クロス分析では、選択中1問の回答別平均得点率・スピアマン順位相関係数に加えて、オプションで「全選択式質問と教科得点の相関一覧（`|ρ|` 降順）」の出力に対応。
  - `survey-dashboard-admin-q.html` / `survey-dashboard-school-q.html` にAI分析ライトドロワーと連動フックを組み込み。
- **全4ツールでのAI分析ボタン無効化（disabled）仕様の完全統一**
  - 全4ツール（`admin` / `school` / `admin-q` / `school-q`）共通で、ヘッダー右上のAI分析ボタン（`#aiDrawerToggleBtn`）の表示位置を固定。
  - 「ファイル読み込み」「メンテナンス」、および学校版の個人分析系タブ（「個人レポート」「クラス別ドットプロット」「S-P表」）表示時は一貫してボタンを自動無効化（`disabled`、グレーアウト表示、ツールチップによる理由案内、ドロワー表示時は自動閉じ）するように `ui-panels.js` / `ai-drawer.js` / `ai-drawer.css` を統一。

### Ver_3.3.0
- **質問調査・学校用ダッシュボード（`survey-dashboard-school-q.html`）の新設**
  - `DASHBOARD_ROLE = 'school-q'` として、クラス単位・学校単位での集計、選択レポート・比較レポート・単問／全問A4横印刷に対応。
  - 全体レポートに **「生徒別回答一覧（1人1行）・エクセルへのコピー用データ出力」** を実装。
    - クラス順・出席番号順にソートしてTSV出力（`氏名列を含める` チェックボックスによるON/OFF切替対応、氏名なし名簿時は自動無効化）。
    - 選択肢は表示値で出力（複数選択は `；` 区切り）、自由記述は改行・タブを半角スペースに置換してExcel貼り付け時の行ズレを防止。
    - オプションの追加教科CSV（C/D）結合時は、末尾に `[教科名]_得点`, `[教科名]_満点`, `[教科名]_正答率(%)` を自動出力。
- **質問調査・共通モジュールの学校ロール拡張**
  - `question-loader.js`: 名簿の出席番号・氏名を保持し、`isSchoolRole()` 時の集計単位（`class` / `school` / `pref`）制御とフィルタを追加。
  - `question-dashboard.js`: クラス単位の表示・比較・初期表示、1人1行TSV生成、メンテナンス画面のクラス・氏名情報表示を追加。
  - `question-print.js`: クラス単位の印刷見出し表示に対応。
  - `question-cross.js` / `ui-panels.js` / `question-views.css`: 教科CSV追加・解除時の1人1行出力連動、メンテナンス画面のクラス数表示、1人1行UIスタイルを追加。

### Ver_3.2.0
- **質問調査版ダッシュボード（`survey-dashboard-admin-q.html`）のモジュール分離・統合**
  - 単一HTML内に記述されていたCSS/JSを外部ファイル（`css/question-views.css`, `js/question-loader.js`, `js/question-dashboard.js`, `js/question-cross.js`, `js/question-print.js`）へ分割。
  - `survey-dashboard-admin-q.html` の可読性向上（HTML/CSS/JSおよび印刷テンプレートの整形）を実施。
- **共通基盤の4ロール・2軸対応（`admin` / `school` × `教科` / `質問`）**
  - `state-utils.js` に `isQuestionMode()` / `isSubjectMode()` を追加し、`isSchoolRole()` / `isAdminRole()` と合わせて2軸判定へ拡張。`normalizeQuestionId()`（`S`/`Q` 自動切替）や `getSurveyTitle()` を統合。
  - `file-load.css` に3ステップ読み込み用クラス（`.flow-3step`）を追加。
  - `data-loader.js` の設定シート読込（`教科1問題マスタシート` 等）・学校コード表検証・処理委譲を拡張。
  - `ui-panels.js` の `failFileLoading()` 第2・第3引数対応、3/4ステップガイド表示切替、`cross` タブ制御・ライフサイクルフック（`onDashboardFileLoaded` 等）を追加し、`question-cross.js` の既存関数モンキーパッチを廃止。
  - `export.js` に共通クリップボードコピー関数 `copyTextareaToClipboard()` を追加し、質問版の横置きコピー処理と共通化。
  - `main.js` の初期化を `isQuestionMode()` で分岐。

### Ver_3.1.0
- 教科調査用の教育委員会向け（`survey-dashboard-admin.html`）と学校向け（`survey-dashboard-school.html`）のCSS/JS共通化・統合版を完成。
- 学校向け Advanced Mode（クラス別ドットプロット・S-P表）および AI分析用プロンプト作成ドロワーを実装。