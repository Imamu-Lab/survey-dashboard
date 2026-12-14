/* =========================================================
   1. 全体共有データ・状態変数（personal用）
   ========================================================= */
const DASHBOARD_VERSION = 'Ver_3.0.0';

let charts = {};
let allData = [];
let analysisData = [];
let csvHeaders = [];

let questionMasterList = [];
let scoreMasters = [];
let studentInfoMap = {};
let questionList = [];
let areaMap = {};
let aspectMap = {};
let aspectsList = [];
let overallAspectRates = [];

let correctAnswersMaster = {};
let answerDisplayMap = {};
let questionMasterMap = {};

let choiceMasterList = [];
let choiceDisplayMap = {};
let choiceDisplayMapNoResp = {};
let choiceCorrectMap = {};
let choiceStats = { total: 0, withDisplay: 0, withCorrect: 0, samples: [] };

let answerTypeMasterList = [];
let answerTypeMasterMap = {};
let answerTypeStats = { total: 0, correct: 0, blank: 0, samples: [] };

let areasList = [];
let overallQuestionRates = [];
let overallAreaRates = [];
let overallQuartileInfo = null;
let overallMaxScore = 0;

let isCsvLoaded = false;
let isRosterLoaded = false;
let isMasterLoaded = false;
let masterSource = '未読み込み';
let currentMasterWorkbook = null;
let currentSubjectSlotOverride = '';
let isSubjectConfirmed = false;

let matchStats = {
  csvCount: 0,
  memberCount: 0,
  matchedCount: 0,
  unmatchedCount: 0,
  unmatchedIds: [],
  matchedSamples: []
};

let masterStats = {
  total: 0,
  enabled: 0,
  scoreTargets: 0,
  displayOnly: 0,
  excluded: 0,
  missingCsvKey: 0,
  csvHeaderTotal: 0,
  csvHeaderMatched: 0,
  csvHeaderMissing: [],
  samples: [],
  issues: []
};

let normalizedStats = {
  rawRows: 0,
  finalRows: 0,
  nonFinalRows: 0,
  analysisRows: 0,
  samples: [],
  scoreDiagnostics: null
};

let masterConfig = createDefaultMasterConfig();

let prefStats = {
  loaded: false,
  targetCode: 'pref',
  targetName: '県全体',
  surveyTitle: '',
  sourceSheet: '',
  summary: {},
  questionRates: {},
  questionAreas: {},
  choiceRates: {},
  scoreDist: [],
  counts: { summary: 0, question: 0, choice: 0, scoreDist: 0, title: 0 },
  issues: [],
  samples: [],
  matchedQuestions: 0,
  missingQuestions: [],
  areaMismatches: [],
  invalidRates: []
};

/* =========================================================
   2. 初期設定・ライブラリ確認
   ========================================================= */
function createDefaultMasterConfig() {
  return {
    hasSettings: false,
    formatVersion: '',
    schoolType: '',
    surveyYear: '',
    surveyName: '',
    subjectCount: null,
    questionnaireEnabled: false,
    maintenanceTabVisible: false,
    subject1Name: '',
    subject2Name: '',
    subject1CsvLabel: '',
    subject2CsvLabel: '',
    questionCsvLabel: '',
    subject1MasterSheet: '問題マスタ_教科1',
    subject2MasterSheet: '問題マスタ_教科2',
    questionMasterSheet: '質問マスタ',
    choiceMasterSheet: '選択肢マスタ',
    answerTypeMasterSheet: '解答類型マスタ',
    subject1PrefSheet: '県データ_教科1',
    subject2PrefSheet: '県データ_教科2',
    questionPrefSheet: '県データ_質問',
    defaultSubjectSlot: '教科1',
    fallbackMasterSheet: '問題マスタ',
    fallbackPrefSheet: '県データ',
    targetSubjectSlot: '教科1',
    targetSubjectName: '',
    targetMasterSheet: '',
    targetPrefSheet: '',
    selectedMasterSheet: '',
    selectedPrefSheet: '',
    selectedChoiceSheet: '',
    selectedAnswerTypeSheet: '',
    issues: []
  };
}

function checkLibraries() {
  const missing = [];
  if (typeof Papa === 'undefined') missing.push('PapaParse（papaparse.min.js）');
  if (typeof XLSX === 'undefined') missing.push('SheetJS（xlsx.full.min.js）');
  if (typeof Chart === 'undefined') missing.push('Chart.js（chart.umd.min.js）');
  if (missing.length) {
    alert('必要なライブラリが読み込めていません。\n\n' + missing.join('\n') + '\n\nHTMLファイルと同じ場所に lib フォルダがあり、その中に必要な js ファイルがあるか確認してください。');
    console.error('読み込めていないライブラリ:', missing);
    return false;
  }
  return true;
}

function isBoxplotLibraryLoaded() {
  if (typeof Chart === 'undefined') return false;
  try {
    if (Chart.registry && typeof Chart.registry.getController === 'function' && Chart.registry.getController('boxplot')) return true;
  } catch (e) {}
  try {
    if (Chart.registry && Chart.registry.controllers && typeof Chart.registry.controllers.get === 'function' && Chart.registry.controllers.get('boxplot')) return true;
  } catch (e) {}
  const globals = ['ChartBoxPlot', 'ChartBoxplot', 'chartjsChartBoxplot', 'ChartBoxPlotChart', 'BoxPlotChart', 'BoxPlotController', 'BoxAndWiskers'];
  return globals.some(k => typeof window[k] !== 'undefined');
}

function getBoxplotLibraryStatusText() {
  return isBoxplotLibraryLoaded() ? '読み込み済み' : '未読み込み';
}

/* =========================================================
   3. 文字列・数値・タイトル・整形ユーティリティ
   ========================================================= */
function cleanText(v) {
  return v == null ? '' : String(v).replace(/\u00A0/g, ' ').trim();
}

function compactText(v) {
  return cleanText(v).replace(/[\s\u00A0\u3000]+/g, '');
}

function escapeHtml(v) {
  if (v == null) return '';
  return String(v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function normalizeHeaderText(v) {
  return compactText(v).replace(/[Ａ-Ｚａ-ｚ０-９]/g, s =>
    String.fromCharCode(s.charCodeAt(0) - 0xFEE0)
  );
}

function getCellValue(row, names) {
  if (!row) return '';
  const r = {};
  Object.keys(row).forEach(k => {
    if (!k.startsWith('__')) r[normalizeHeaderText(k)] = row[k];
  });
  for (const n of names) {
    const k = normalizeHeaderText(n);
    if (r[k] !== undefined && r[k] !== null) return r[k];
  }
  for (const n of names) {
    const k = normalizeHeaderText(n);
    const hk = Object.keys(r).find(x => x.startsWith(k));
    if (hk && r[hk] !== undefined && r[hk] !== null) return r[hk];
  }
  return '';
}

function normalizeQuestionId(v) {
  let t = compactText(v)
    .replace(/[Ａ-Ｚａ-ｚ０-９]/g, s => String.fromCharCode(s.charCodeAt(0) - 0xFEE0))
    .replace(/^q/i, 'Q');
  const m = t.match(/^Q0*(\d+)$/);
  if (m) t = 'Q' + parseInt(m[1], 10);
  return t;
}

function parseNumber(v, f = 0) {
  const t = compactText(v);
  if (t === '') return f;
  const n = Number(t.replace(/,/g, ''));
  return Number.isFinite(n) ? n : f;
}

function flagOn(v, def = true) {
  const t = compactText(v);
  if (t === '') return def;
  return !(t === '0' || t.toLowerCase() === 'false' || t === '除外' || t === '非表示');
}

function normalizeCsvType(v) {
  const t = compactText(v);
  if (t.includes('質問')) return '質問';
  if (t.includes('教科')) return '教科';
  return t;
}

function normalizeAggregationUnit(v) {
  const t = compactText(v);
  if (!t) return '問題単位';
  if (t.includes('除外')) return '除外';
  if (t.includes('表示のみ') || t.includes('解答欄表示')) return '解答欄表示のみ';
  if (t.includes('質問項目')) return '質問項目';
  if (t.includes('問題単位')) return '問題単位';
  return t;
}

function normalizeStudentNumber(v) {
  const t = cleanText(v);
  return /^\d+$/.test(t) && t.length < 3 ? t.padStart(3, '0') : t;
}

function formatGroupLabel(g) {
  const t = cleanText(g);
  return !t ? '-' : /組$/.test(t) ? t : t + '組';
}

function naturalGroupCompare(a, b) {
  return String(a).localeCompare(String(b), 'ja', { numeric: true, sensitivity: 'base' });
}

function buildConfiguredSurveyTitle() {
  if (!masterConfig || !masterConfig.hasSettings) return '';
  const base = cleanText(masterConfig.surveyName);
  const subject = cleanText(masterConfig.targetSubjectName);
  if (!base) return subject || '';
  if (subject && base.indexOf(subject) === -1) return base + '　' + subject;
  return base;
}

function getSurveyTitle() {
  return buildConfiguredSurveyTitle() || cleanText(prefStats && prefStats.surveyTitle) || '学力調査 個人帳票・指導支援ダッシュボード';
}

function updateDashboardTitle() {
  const t = getSurveyTitle();
  const el = document.getElementById('dashboardTitle');
  if (el) el.textContent = t;
  document.title = t;
}

/* =========================================================
   4. MathJax（数式表示）ユーティリティ
   ========================================================= */
function isDelimitedLatexMath(v) {
  const t = cleanText(v);
  return /^\\\(.+\\\)$/.test(t) || /^\\\[.+\\\]$/.test(t) || /^\$\$.+\$\$$/.test(t);
}

function stripMathDelimiters(v) {
  const t = cleanText(v);
  if (/^\\\(.+\\\)$/.test(t)) return t.slice(2, -2);
  if (/^\\\[.+\\\]$/.test(t)) return t.slice(2, -2);
  if (/^\$\$.+\$\$$/.test(t)) return t.slice(2, -2);
  return t;
}

function looksLikeLatexMath(v) {
  const t = cleanText(v);
  if (!t || /^choice_\d+$/.test(t)) return false;
  return isDelimitedLatexMath(t) || /\\(frac|dfrac|sqrt|times|div|pi|left|right|cdot|leq|geq|neq|pm|mp|approx)|[\^_]|[÷×]/.test(t);
}

function mathHtml(value) {
  const t = cleanText(value);
  if (!t) return '';
  if (!looksLikeLatexMath(t)) return escapeHtml(t);
  try {
    if (window.MathJax && typeof MathJax.tex2chtml === 'function' && typeof MathJax.getMetricsFor === 'function') {
      const h = document.createElement('span');
      document.body.appendChild(h);
      const opt = MathJax.getMetricsFor(h);
      opt.display = false;
      const node = MathJax.tex2chtml(stripMathDelimiters(t), opt);
      h.remove();
      return node.outerHTML;
    }
  } catch (e) {}
  return escapeHtml(t);
}

function printMathHtml(value) {
  const t = cleanText(value);
  if (!t) return '';
  if (!looksLikeLatexMath(t)) return escapeHtml(t);
  const latex = stripMathDelimiters(t);
  return `<span class="print-math">\\(${escapeHtml(latex)}\\)</span>`;
}

function appendMaybeMathToElement(el, value) {
  el.innerHTML = mathHtml(value);
}

function finalizePersonalMathDocument() {
  try {
    if (window.MathJax && MathJax.startup && MathJax.startup.document) {
      MathJax.startup.document.clear();
      MathJax.startup.document.updateDocument && MathJax.startup.document.updateDocument();
    }
  } catch (e) {}
}

/* =========================================================
   5. スコア・四分位・集計共通ユーティリティ
   ========================================================= */
function scoreRate(score, max) {
  return !max ? 0 : score / max * 100;
}

function quartile(sorted, q) {
  if (!sorted.length) return 0;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  return sorted[base + 1] !== undefined
    ? sorted[base] + rest * (sorted[base + 1] - sorted[base])
    : sorted[base];
}

function formatDiagnosticNumber(v, digits = 3) {
  return Number.isFinite(v) ? Number(v).toFixed(digits) : '-';
}

function classifyScoreByPrefQuartile(score, q1, med, q3) {
  if (!Number.isFinite(q1) || !Number.isFinite(med) || !Number.isFinite(q3)) return null;
  if (score > q3) return 'A';
  if (score > med) return 'B';
  if (score > q1) return 'C';
  return 'D';
}