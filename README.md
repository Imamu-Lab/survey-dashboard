# 学力調査・質問調査 ダッシュボード システム（Ver_4.1.0 統合版）

## 1. プロジェクト概要と動作環境
共通マスタExcel（B）・解答CSV（C/D）・質問調査CSV（E）・名簿・答案番号Excel（A）をブラウザ上で読み込み、集計・可視化・印刷プレビュー・データ出力・AI分析プロンプト生成を行う、ビルド不要の Vanilla HTML / CSS / JavaScript ダッシュボードシステムです。

- **公開・動作環境**: GitHub Pages および ローカル単体動作（ZIP配付・ディレクトリ丸ごとの移動・`file://` 直開き対応）
- **2軸ロール設計（`window.DASHBOARD_ROLE`）**:
  - 立場：`admin`（教育委員会・管理用） / `school`（学校用）
  - 調査種別：教科調査（`admin`, `school`） / 質問調査（`admin-q`, `school-q`）
- **体験版（デモモード）搭載（全4ツール共通）**:
  - 実ファイル不要・オフライン完結で架空データ（小学校前提）による段階的読み込み演出・全タブ体験が可能。ヘッダーに赤色「体験版」バッジを表示し、実データ誤認を防止。

### 提供ツール一覧
1. **`survey-dashboard-admin.html`（教科調査・教育委員会向け 統合分析ダッシュボード / `ROLE: 'admin'` / Ver_4.0.0）**
   - 全体レポート、選択レポート、比較レポート、選択肢・解答類型分析、滞在時間クロス、問題遷移ナビ、AI分析用プロンプト生成、体験版（デモモード）を搭載。
   - 委員会モード（教育事務所・市町村・学校）に対応。個人情報関連機能やMathJaxを含まない軽量・高セキュリティ設計。
2. **`survey-dashboard-school.html`（教科調査・学校向け 統合支援ダッシュボード / `ROLE: 'school'` / Ver_4.0.0）**
   - 1つのHTMLファイル内で「ファイル読み込み・全体・選択・比較・選択肢・滞在時間」の基本分析から「個人レポート」、体験版（デモモード）までをシームレスに完結。
   - ファイル読み込み最下部の「オプション機能を表示」チェック（Advanced Mode）をONにすると、**クラス別ドットプロット**と**生徒名表示ありS-P表**が出現する段階的UI設計。
   - 個人情報保護の観点から、個人レポート・ドットプロット・S-P表タブではAI分析ボタンを自動無効化（ドロワー表示時は自動で閉じる）。
3. **`survey-dashboard-admin-q.html`（質問調査・管理用ダッシュボード / `ROLE: 'admin-q'` / Ver_4.1.0）**
   - 3ステップ読み込み（B:共通マスタ → E:質問調査CSV → A:名簿・答案番号）＋オプション（C/D:追加教科CSV）、体験版（デモモード）に対応。
   - 全体レポート（質問項目別分布・横置きExcelコピー・CSV全体再集計）、選択レポート（県データ比較・単問/全問A4横印刷）、比較レポートを提供。
   - クロス分析にて、追加教科CSV結合による平均得点率・スピアマン順位相関係数・棒グラフに加え、**地域・市町村・学校別のクロス一覧出力（TSVコピー対応）**、AI分析プロンプト生成を提供。
4. **`survey-dashboard-school-q.html`（質問調査・学校向けダッシュボード / `ROLE: 'school-q'` / Ver_4.1.0）**
   - 3ステップ読み込み（B:共通マスタ → E:質問調査CSV → A:名簿・答案番号）＋オプション（C/D:追加教科CSV）、体験版（デモモード）に対応。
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
7. **パス表記の大文字・小文字をGitHub上の実名と一致させること**
   - GitHub Pages（Linux）は大文字・小文字を厳密に区別するため、HTML/JSからの参照パスはWindowsローカル名ではなくGitHubリポジトリ上の実名に合わせます（例：`./lib/mathJax/tex-chtml.js`）。
---

## 3. ディレクトリ・ファイル構成マップ（Ver_4.1.0）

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
│   └── mathJax/                      # ※GitHub上の実名（J大文字）に厳密一致させること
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
         ├── demo-mode.js                  # [全共用] 体験版（デモモード）切替・段階演出・赤バッジ・通常読込ガード・状態初期化
         ├── demo-data-subject.js          # [教科共用] 教科調査版（admin / school）架空サンプルデータ生成
         ├── demo-data-question.js         # [質問共用] 質問調査版（admin-q / school-q）架空サンプルデータ・クロス分析データ生成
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

### パッチ修正（MathJaxパス不整合の解消）
- GitHub Pages（大文字・小文字を区別）で数式が未変換になる不具合を修正。
- `survey-dashboard-school.html` および `js/personal-print.js` の参照パスを `./lib/mathjax/tex-chtml.js` から GitHub上の実フォルダ名 `./lib/mathJax/tex-chtml.js` に統一。

### Ver_4.1.0（質問調査版アップデート）
- **質問調査版（`admin-q` / `school-q`）を Ver_4.1.0 に更新**
  - 今回の機能拡張は質問調査版を対象とし、教科調査版（`admin` / `school`）は `Ver_4.0.0` を維持。
- **質問調査・管理用（`admin-q`）クロス分析タブの地域・市町村・学校別クロス一覧出力**
  - `survey-dashboard-admin-q.html` の「クロス分析」タブ下部に、選択中の1問に対する教育事務所・市町村・学校別のクロス分析一覧パネル（`#step5GroupBreakdownPanel`）を追加。
  - `js/question-cross.js` の `buildStep5Aggregation()` を任意集団（地域・市町村・学校）の絞り込み引数に対応するよう拡張し、`buildStep5GroupBreakdown()` を新設。
  - 各行に対象名・所属に加え「結合対象(N)」「教科平均正答率(%)」「質問平均スコア」「相関対象(n)」「スピアマン順位相関係数(ρ)」「備考（少人数警告・計算不可理由）」を算出し、学力水準と質問の浸透度を多面的に確認可能とした。
  - 集計単位切替（学校／市町村／教育事務所）、上位所属（教育事務所・市町村）による絞り込み、5系統の並び順ソート、およびExcel貼り付け用のタブ区切り（TSV）コピー機能を実装。
  - `css/question-views.css` に一覧テーブルおよびコントロール用のスタイルを追記。
  - `school-q` 側にはUI・集計ともに影響を与えない完全分離設計を維持。
- **クロス分析のAI分析用プロンプト連携強化・専用プリセット追加**
  - `js/ai-drawer.js` を拡張し、`admin-q` のクロス分析タブ表示時に「地域・市町村・学校別の一覧も含める（選択中の質問）」チェックボックスを表示・連動。
  - 「対象名を匿名化して出力する」がONの際は、所属・対象名を一貫性のある仮名（`教育事務所1 / 市町村1 / 学校1` 等）に置換して出力する匿名化処理を実装。
  - `js/ai-prompt-config.js` に管理者向け専用プリセット「地域・学校別の成果と取組要因の抽出」および、好事例校における天井効果（校内ρの低下）や少人数校（N<15）のブレを正しく読み解くための解釈ガイドラインを追加。
- **バージョン表記の整理**
  - `survey-dashboard-admin-q.html` / `survey-dashboard-school-q.html`、および共通基盤の `js/state-utils.js` を `Ver_4.1.0` に更新。教科調査版（`survey-dashboard-admin.html` / `survey-dashboard-school.html`）は `Ver_4.0.0` を維持。
- **ハブページ（`index.html`）の事務局作業用ツール追加**
  - 「事務局作業用ツール」欄の最上部に、外部ツール「公文・添書作成補助ジェネレーター（`tensho-generator`）」のカード（オレンジ系配色・`DOC`アイコン）を追加し、セクション補足文言を「データ準備・分析・文書作成用のツールです。」へ更新（※システム本体のバージョン `Ver_4.1.0` は変更なし）。

### Ver_4.0.0
- **全4ツールへの「体験版（デモモード）」実装**
  - `js/demo-mode.js`（全4ツール共用）、`js/demo-data-subject.js`（教科調査用）、`js/demo-data-question.js`（質問調査用）を新設し、実ファイルを用意せずに全機能（全体・選択・比較・選択肢/解答類型・滞在時間・個人レポート・ドットプロット・S-P表・個人回答・クロス分析・印刷・AI分析プロンプト）を体験できるデモモードを実装。
  - ファイル読み込み画面最下部の「体験版に切り替える」チェックボックスで起動し、各ステップが順次読み込み完了（緑色）へ切り替わる約4秒の演出を搭載（演出中のキャンセル・タイマー破棄対応）。
  - 体験版稼働中はヘッダー右上のAIボタン左側に赤色基調の「体験版」バッジ（`#demoModeBadge`）を常時表示し、調査名にも「【体験版】」を付与して実データとの誤認を防止。
  - 体験版解除時、通常稼働中からの体験版切替時、および体験版稼働中の実ファイル選択／ドロップ時（`data-loader.js` / `question-cross.js` にガード組み込み）に確認ダイアログを表示し、データを完全初期化して安全に切り替えられるよう制御。
  - サンプルデータは完全オリジナルの架空データ（小学校前提・学校コード `990001`〜`990008`・`A小学校`〜`H小学校`・生徒名 `生徒1-01` 形式・固定シード乱数）で構成し、委員会版（8校240名）と学校版（`A小学校` 3クラス45名）で整合性を統一。質問調査版の体験版ではクロス分析用の追加教科データも自動結合済み。
  - `js/question-cross.js` に `clearSubjectCsvState()` を追加し、解除ボタン・体験版リセットの共通化を実施。
  - `js/state-utils.js`、`index.html`、および全4ツールのバージョン表記を `Ver_4.0.0` へ同期更新。

### Ver_3 の修正内容まとめ（Ver_3.1.0 〜 Ver_3.4.2）
- **4ツール統合基盤の確立（Ver_3.1.0 〜 Ver_3.2.0）**: 教科調査（`admin` / `school`）と質問調査（`admin-q`）のCSS/JSを共通基盤（`DASHBOARD_ROLE` の2軸判定）へ統合し、3/4ステップ読み込みガイド・Advanced Mode（ドットプロット・S-P表）・共通クリップボードコピー等を整備。
- **質問調査・学校版の拡充と個人回答復活（Ver_3.3.0, Ver_3.4.1）**: `survey-dashboard-school-q.html` を新設し、クラス単位の集計・印刷・生徒別1人1行Excelコピー出力・個人回答タブ（`js/question-personal.js`）を実装。選択レポート初期値を「学校」へ変更し、`school-q` / `admin-q` の選択レポートを2行レイアウト化。
- **全4ツールへのAI分析プロンプト統合とUI統一（Ver_3.4.0, Ver_3.4.2）**: 全4ツールにAI分析用プロンプト作成ライトドロワーを統合し、個人情報保護のため個人分析系タブ等でのAIボタン自動無効化を統一。教科版の選択肢分析・滞在時間クロスタブに「←前の問題へ」「次の問題へ→」問題遷移ボタンを追加。