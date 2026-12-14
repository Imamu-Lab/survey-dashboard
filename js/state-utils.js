/* =========================================================
   1. 全体共有データ・状態変数
   ========================================================= */
let charts = {};
let allRows = [];
let analysisRows = [];
let csvHeaders = [];

let questionMasterList = [];
let scoreMasters = [];
let questionList = [];
let questionMasterMap = {};

let choiceMasterList = [];
let choiceMasterMap = {};
let answerTypeMasterList = [];
let answerTypeMasterMap = {};

let areaMap = {};
let overallMaxScore = 0;
let areasList = [];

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
  finalRows: 0,
  nonFinalRows: 0,
  analysisRows: 0,
  usedSchoolCodes: new Set(),
  matchedRows: 0,
  unmatchedRows: 0,
  unmatchedCodes: new Set(),
  matchedSamples: []
};

let scopeStats = {
  offices: new Set(),
  municipalities: new Set(),
  schools: new Set(),
  schoolCodes: new Set()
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
  samples: []
};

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
  choiceCounts: {},
  choiceDenoms: {},
  scoreDist: [],
  counts: {
    summary: 0,
    question: 0,
    choice: 0,
    scoreDist: 0,
    title: 0
  },
  samples: []
};

let comparisonState = {
  leftCode: '',
  rightCode: '',
  leftInfo: null,
  rightInfo: null
};

let defaultReportsInitialized = false;

let studentGroupMap = {};
let isRosterGroupAvailable = false;
let rosterGroupStats = {
  totalRows: 0,
  matchedRows: 0,
  groups: new Set()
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
    issues: []
  };
}

function checkLibraries() {
  const m = [];
  if (typeof Papa === 'undefined') m.push('PapaParse');
  if (typeof XLSX === 'undefined') m.push('SheetJS');
  if (typeof Chart === 'undefined') m.push('Chart.js');
  if (m.length) {
    alert('必要なライブラリが読み込めていません。\n' + m.join('\n'));
    return false;
  }
  return true;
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

function flagOn(v, def = true) {
  const t = compactText(v);
  if (t === '') return def;
  return !(t === '0' || t.toLowerCase() === 'false' || t === '除外' || t === '非表示');
}

function normalizeAggregationUnit(v) {
  const t = compactText(v);
  if (!t) return '問題単位';
  if (t.includes('除外')) return '除外';
  if (t.includes('表示のみ') || t.includes('解答欄表示')) return '解答欄表示のみ';
  if (t.includes('問題単位')) return '問題単位';
  return t;
}

function getSurveyTitle() {
  return buildConfiguredSurveyTitle() || cleanText(prefStats.surveyTitle) || '学力調査 教科調査用ダッシュボード';
}

function updateDashboardTitle() {
  document.getElementById('dashboardTitle').textContent = getSurveyTitle();
  document.title = getSurveyTitle();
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
  const target = normalizeHeaderText(headerName);
  let c = 0;
  for (let i = 0; i < (row.__headers || []).length; i++) {
    if (normalizeHeaderText(row.__headers[i]) === target) {
      c++;
      if (c === occ) return row.__cells[i] ?? '';
    }
  }
  return '';
}

function getCsvAnswerId(row) {
  return cleanText(getCellValue(row, ['調査用児童生徒番号_調査用児童生徒番号']));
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

function quartileValue(sorted, q) {
  if (!sorted.length) return NaN;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  return sorted[base + 1] !== undefined
    ? sorted[base] + rest * (sorted[base + 1] - sorted[base])
    : sorted[base];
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