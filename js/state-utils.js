/* =========================================================
   1. ロール・全体共有データ・状態変数
   ========================================================= */
const DASHBOARD_VERSION = 'Ver_3.1.0';

function getDashboardRole() {
  const r = (typeof window !== 'undefined' && window.DASHBOARD_ROLE)
    ? String(window.DASHBOARD_ROLE)
    : 'admin';
  if (r === 'school' || r === 'admin-q' || r === 'school-q') return r;
  return 'admin';
}

function isSchoolRole() {
  const r = getDashboardRole();
  return r === 'school' || r === 'school-q';
}

function isAdminRole() {
  return !isSchoolRole();
}

function isQuestionMode() {
  const r = getDashboardRole();
  return r === 'admin-q' || r === 'school-q';
}

function isSubjectMode() {
  return !isQuestionMode();
}

let charts = {};
let allRows = [];
let analysisRows = [];
let csvHeaders = [];

/* 教科調査用マスタ・集計状態 */
let questionMasterList = [];
let scoreMasters = [];
let questionList = [];
let questionMasterMap = {};

let choiceMasterList = [];
let choiceMasterMap = {};
let choiceDisplayMap = {};
let choiceDisplayMapNoResp = {};
let choiceCorrectMap = {};
let choiceStats = { total: 0, withDisplay: 0, withCorrect: 0, samples: [] };

let answerTypeMasterList = [];
let answerTypeMasterMap = {};
let answerTypeStats = { total: 0, correct: 0, blank: 0, samples: [] };

let areaMap = {};
let aspectMap = {};
let aspectsList = [];
let overallAspectRates = [];
let correctAnswersMaster = {};
let answerDisplayMap = {};
let overallMaxScore = 0;
let areasList = [];

/* 質問調査用マスタ・クロス分析準備状態 */
let questionItems = [];
let questionItemMap = {};
let questionChoiceMeta = {};
let subjectMasterConfig = { subjectCount: 2, subjects: [] };
let subjectMasters = { subject1: null, subject2: null };
let subjectMasterStats = { loaded: 0, warnings: [] };

let isCsvLoaded = false;
let isRosterLoaded = false;
let isMasterLoaded = false;
let masterSource = '未読み込み';
let currentMasterWorkbook = null;
let currentSubjectSlotOverride = '';
let masterConfig = createDefaultMasterConfig();
let isSubjectConfirmed = false;

let schoolCodeMap = {};
let codeStats = {
  elementary: 0,
  junior: 0,
  total: 0,
  offices: new Set(),
  municipalities: new Set(),
  schools: new Set(),
  samples: []
};

let csvStats = {
  rawRows: 0,
  initialRows: 0,
  nonInitialRows: 0,
  finalRows: 0,
  nonFinalRows: 0,
  analysisRows: 0,
  selectionMode: 'none',
  emptyAnswerIdRows: 0,
  duplicateIds: 0,
  usedSchoolCodes: new Set(),
  matchedRows: 0,
  unmatchedRows: 0,
  unmatchedCodes: new Set(),
  matchedSamples: [],
  headerCheck: {
    level: 'none',
    matched: 0,
    total: 0,
    missing: [],
    hasInitial: false,
    hasAnswerId: false,
    message: ''
  }
};

let scopeStats = {
  offices: new Set(),
  municipalities: new Set(),
  schools: new Set(),
  schoolCodes: new Set(),
  groups: new Set()
};

let masterStats = {
  total: 0,
  enabled: 0,
  scoreTargets: 0,
  displayOnly: 0,
  questionItems: 0,
  excluded: 0,
  missingCsvKey: 0,
  single: 0,
  multi: 0,
  free: 0,
  csvHeaderTotal: 0,
  csvHeaderMatched: 0,
  csvHeaderMissing: [],
  samples: [],
  issues: []
};

let prefStats = {
  loaded: false,
  targetCode: 'pref',
  targetName: '県全体',
  surveyTitle: '',
  sourceSheet: '',
  prefSheetName: '',
  participantCount: null,
  summary: {},
  questionRates: {},
  questionAreas: {},
  choiceRates: {},
  choiceCounts: {},
  choiceDenoms: {},
  scoreDist: [],
  questionnaireDist: {},
  counts: {
    summary: 0,
    question: 0,
    choice: 0,
    scoreDist: 0,
    questionnaire: 0,
    title: 0
  },
  issues: [],
  samples: [],
  matchedQuestions: 0,
  missingQuestions: [],
  areaMismatches: [],
  invalidRates: []
};

let comparisonState = {
  leftCode: '',
  rightCode: '',
  questionId: '',
  leftInfo: null,
  rightInfo: null
};

let defaultReportsInitialized = false;

/* 名簿・クラス・個人診断状態 */
let studentGroupMap = {};
let studentInfoMap = {};
let hasStudentNames = false;
let isRosterGroupAvailable = false;
let rosterGroupStats = {
  totalRows: 0,
  matchedRows: 0,
  groups: new Set()
};

let matchStats = {
  csvCount: 0,
  memberCount: 0,
  matchedCount: 0,
  unmatchedCount: 0,
  unmatchedIds: [],
  matchedSamples: []
};

let normalizedStats = {
  rawRows: 0,
  finalRows: 0,
  nonFinalRows: 0,
  analysisRows: 0,
  samples: [],
  scoreDiagnostics: null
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
    questionEnabled: null,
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
  const m = [];
  if (typeof Papa === 'undefined') m.push('PapaParse（papaparse.min.js）');
  if (typeof XLSX === 'undefined') m.push('SheetJS（xlsx.full.min.js）');
  if (typeof Chart === 'undefined') m.push('Chart.js（chart.umd.min.js）');
  if (m.length) {
    alert('必要なライブラリが読み込めていません。\n\n' + m.join('\n') + '\n\nHTMLファイルと同じ場所に lib フォルダがあり、その中に必要な js ファイルがあるか確認してください。');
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
   3. 文字列・数値・HTML・ID整形ユーティリティ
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

function parseNumber(v, f = 0) {
  const t = compactText(v);
  if (t === '') return f;
  const n = Number(t.replace(/,/g, ''));
  return Number.isFinite(n) ? n : f;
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

function normalizeQuestionId(v, forcePrefix = '') {
  let t = compactText(v)
    .replace(/[Ａ-Ｚａ-ｚ０-９]/g, s => String.fromCharCode(s.charCodeAt(0) - 0xFEE0));
  const useQuestionPrefix = forcePrefix === 'S' || (!forcePrefix && isQuestionMode());
  if (useQuestionPrefix) {
    const m = t.match(/^S0*(\d+)$/i);
    return m ? 'S' + parseInt(m[1], 10) : t;
  }
  t = t.replace(/^q/i, 'Q');
  const m = t.match(/^Q0*(\d+)$/);
  if (m) t = 'Q' + parseInt(m[1], 10);
  return t;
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

function normalizeItemType(v) {
  const t = compactText(v);
  if (t.includes('自由記述')) return '自由記述';
  if (t.includes('複数選択')) return '複数選択';
  if (t.includes('単一選択')) return '単一選択';
  return t || '単一選択';
}

function getSurveyTitle() {
  if (isQuestionMode()) {
    const defaultTitle = isSchoolRole()
      ? '質問調査 学校用ダッシュボード'
      : '質問調査 管理用ダッシュボード';
    return (typeof buildConfiguredSurveyTitle === 'function' ? buildConfiguredSurveyTitle() : '') ||
      cleanText(prefStats.surveyTitle) ||
      defaultTitle;
  }
  const defaultTitle = isSchoolRole()
    ? '学力調査 学校用ダッシュボード'
    : '学力調査 教科調査用ダッシュボード';
  return (typeof buildConfiguredSurveyTitle === 'function' ? buildConfiguredSurveyTitle() : '') ||
    cleanText(prefStats.surveyTitle) ||
    defaultTitle;
}

function updateDashboardTitle() {
  const t = getSurveyTitle();
  const el = document.getElementById('dashboardTitle');
  if (el) el.textContent = t;
  document.title = t;
}

/* =========================================================
   4. CSV行・児童生徒番号・集計共通計算ユーティリティ
   ========================================================= */
function makeCsvRowObject(headers, cells) {
  const row = { __headers: headers, __cells: cells };
  const seen = {};
  headers.forEach((h, i) => {
    const key = h || `__EMPTY_${i}`;
    seen[key] = (seen[key] || 0) + 1;
    if (seen[key] === 1) row[key] = cells[i] ?? '';
    row[`${key}__occ${seen[key]}`] = cells[i] ?? '';
  });
  return row;
}

function getOccurrenceValue(row, headerName, occ = 1) {
  if (!row || !row.__headers) return '';
  const target = normalizeHeaderText(headerName);
  let c = 0;
  for (let i = 0; i < row.__headers.length; i++) {
    if (normalizeHeaderText(row.__headers[i]) === target) {
      c++;
      if (c === occ) return row.__cells[i] ?? '';
    }
  }
  return '';
}

function getCsvAnswerId(row) {
  return cleanText(getCellValue(row, ['調査用児童生徒番号_調査用児童生徒番号', '調査用児童生徒番号', '児童・生徒答案番号', '答案番号', '答案No', 'ID']));
}

function getSchoolCodeFromAnswerId(id) {
  const t = compactText(id);
  const m = t.match(/^(\d{6})/);
  return m ? m[1] : '';
}

function scoreRate(score, max) {
  return !max ? 0 : score / max * 100;
}

function createScoreHistogram(scores, maxScore) {
  const max = Math.max(0, Math.ceil(parseNumber(maxScore, 0)));
  const bins = [];
  for (let i = 0; i <= max; i++) bins.push({ label: String(i), count: 0 });
  scores.forEach(v => {
    let n = Math.round(parseNumber(v, 0));
    if (n < 0) n = 0;
    if (n > max) n = max;
    bins[n].count++;
  });
  return {
    labels: bins.map(b => b.label),
    data: bins.map(b => b.count)
  };
}

function fmt1(v) {
  const n = Number(v);
  return Number.isFinite(n) ? n.toFixed(1) : '';
}

function fmtCalc(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '';
  return String(Number(n.toFixed(12)));
}

function formatDiagnosticNumber(v, digits = 3) {
  return Number.isFinite(v) ? Number(v).toFixed(digits) : '-';
}

function quartileValue(sorted, q) {
  if (!sorted.length) return NaN;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  return sorted[base + 1] !== undefined
    ? sorted[base] + rest * (sorted[base + 1] - sorted[base])
    : sorted[base];
}

function quartile(sorted, q) {
  const v = quartileValue(sorted, q);
  return Number.isFinite(v) ? v : 0;
}

function classifyScoreByPrefQuartile(score, q1, med, q3) {
  if (!Number.isFinite(q1) || !Number.isFinite(med) || !Number.isFinite(q3)) return null;
  if (score > q3) return 'A';
  if (score > med) return 'B';
  if (score > q1) return 'C';
  return 'D';
}

function makeChoiceKey(csvKey, occ, resp, val) {
  return `${cleanText(csvKey)}|${parseNumber(occ, 1)}|${cleanText(resp)}|${cleanText(val)}`;
}

function makeChoiceKeyNoResp(csvKey, occ, val) {
  return `${cleanText(csvKey)}|${parseNumber(occ, 1)}|${cleanText(val)}`;
}

/* =========================================================
   5. クラス（名簿グループ）整形・比較ユーティリティ
   ========================================================= */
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

/* =========================================================
   6. MathJax（数式表示）ユーティリティ（学校個人票等で使用）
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