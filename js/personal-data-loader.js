/* =========================================================
   1. 共通マスタ「設定」シート読み込み・対象教科解決
   ========================================================= */
function readMasterConfigSheet(wb) {
  const cfg = createDefaultMasterConfig();
  const sh = wb.Sheets['設定'];
  if (!sh) return cfg;
  cfg.hasSettings = true;

  XLSX.utils.sheet_to_json(sh, { defval: '' }).forEach(row => {
    const key = compactText(getCellValue(row, ['設定キー', 'キー', '項目']));
    const value = cleanText(getCellValue(row, ['値', '設定値']));
    if (!key) return;

    if (key.includes('マスタ形式バージョン')) cfg.formatVersion = value;
    else if (key === '校種') cfg.schoolType = value;
    else if (key === '調査年度') cfg.surveyYear = value;
    else if (key === '調査名') cfg.surveyName = value;
    else if (key === '実施教科数') cfg.subjectCount = parseNumber(value, null);
    else if (key === '質問調査あり') cfg.questionnaireEnabled = flagOn(value, false);
    else if (key === '教科1表示名') cfg.subject1Name = value;
    else if (key === '教科2表示名') cfg.subject2Name = value;
    else if (key === '教科1CSV表示名') cfg.subject1CsvLabel = value;
    else if (key === '教科2CSV表示名') cfg.subject2CsvLabel = value;
    else if (key === '質問CSV表示名') cfg.questionCsvLabel = value;
    else if (key === '教科1マスタシート') cfg.subject1MasterSheet = value || cfg.subject1MasterSheet;
    else if (key === '教科2マスタシート') cfg.subject2MasterSheet = value || cfg.subject2MasterSheet;
    else if (key === '質問マスタシート') cfg.questionMasterSheet = value || cfg.questionMasterSheet;
    else if (key === '選択肢マスタシート') cfg.choiceMasterSheet = value || cfg.choiceMasterSheet;
    else if (key === '解答類型マスタシート') cfg.answerTypeMasterSheet = value || cfg.answerTypeMasterSheet;
    else if (key === '教科1県データシート') cfg.subject1PrefSheet = value || cfg.subject1PrefSheet;
    else if (key === '教科2県データシート') cfg.subject2PrefSheet = value || cfg.subject2PrefSheet;
    else if (key === '質問県データシート') cfg.questionPrefSheet = value || cfg.questionPrefSheet;
    else if (key === '既定教科スロット') cfg.defaultSubjectSlot = value || cfg.defaultSubjectSlot;
    else if (key === 'メンテナンスタブ表示設定') cfg.maintenanceTabVisible = String(value).trim() === '1';
    else if (key === '旧形式問題マスタシート') cfg.fallbackMasterSheet = value || cfg.fallbackMasterSheet;
    else if (key === '旧形式県データシート') cfg.fallbackPrefSheet = value || cfg.fallbackPrefSheet;
  });

  if (currentSubjectSlotOverride) cfg.defaultSubjectSlot = currentSubjectSlotOverride;
  return resolveMasterConfigTarget(cfg);
}

function resolveMasterConfigTarget(cfg) {
  let slot = compactText(cfg.defaultSubjectSlot) || '教科1';
  if (slot.includes('2')) slot = '教科2';
  else slot = '教科1';
  cfg.targetSubjectSlot = slot;

  if (slot === '教科2') {
    cfg.targetSubjectName = cfg.subject2Name || '教科2';
    cfg.targetMasterSheet = cfg.subject2MasterSheet || '問題マスタ_教科2';
    cfg.targetPrefSheet = cfg.subject2PrefSheet || '県データ_教科2';
    if (cfg.subjectCount != null && cfg.subjectCount < 2) {
      cfg.issues.push('既定教科スロットは教科2ですが、実施教科数が2未満です。');
    }
  } else {
    cfg.targetSubjectName = cfg.subject1Name || '教科1';
    cfg.targetMasterSheet = cfg.subject1MasterSheet || '問題マスタ_教科1';
    cfg.targetPrefSheet = cfg.subject1PrefSheet || '県データ_教科1';
    if (cfg.subjectCount != null && cfg.subjectCount < 1) {
      cfg.issues.push('実施教科数が0のため、単一教科ダッシュボード用の教科マスタは使用できません。');
    }
  }
  return cfg;
}

function getSheetByConfiguredName(wb, name) {
  const n = cleanText(name);
  return n && wb.Sheets[n] ? wb.Sheets[n] : null;
}

function selectConfiguredQuestionMasterSheet(wb) {
  masterConfig = readMasterConfigSheet(wb);
  const tried = [];
  if (masterConfig.hasSettings) {
    if (masterConfig.targetMasterSheet) {
      tried.push(masterConfig.targetMasterSheet);
      const sh = getSheetByConfiguredName(wb, masterConfig.targetMasterSheet);
      if (sh) {
        masterConfig.selectedMasterSheet = masterConfig.targetMasterSheet;
        return { sheet: sh, name: masterConfig.targetMasterSheet, mode: 'new' };
      }
      masterConfig.issues.push(`設定シートで指定された問題マスタシート「${masterConfig.targetMasterSheet}」が見つかりません。`);
    }
    const fb = masterConfig.fallbackMasterSheet || '問題マスタ';
    tried.push(fb);
    if (wb.Sheets[fb]) {
      masterConfig.selectedMasterSheet = fb;
      return { sheet: wb.Sheets[fb], name: fb, mode: 'fallback' };
    }
  }
  const legacy = wb.Sheets['問題マスタ'] || wb.Sheets['問題カテゴリ'];
  if (legacy) {
    masterConfig.selectedMasterSheet = wb.Sheets['問題マスタ'] ? '問題マスタ' : '問題カテゴリ';
    return { sheet: legacy, name: masterConfig.selectedMasterSheet, mode: 'legacy' };
  }
  throw new Error('問題マスタシートが見つかりません。確認したシート：' + tried.join('、'));
}

function getMasterConfigStatusHtml() {
  if (!masterConfig || !masterConfig.hasSettings) {
    return '<strong>マスタ設定</strong><br>形式：旧形式（設定シートなし）';
  }
  const q = masterConfig.questionnaireEnabled ? 'あり' : 'なし';
  const issues = (masterConfig.issues && masterConfig.issues.length)
    ? '<br><strong>設定警告</strong><br>' + masterConfig.issues.map(x => '△ ' + escapeHtml(x)).join('<br>')
    : '';
  return `<strong>マスタ設定</strong><br>形式：新形式（設定シートあり）<br>校種：${escapeHtml(masterConfig.schoolType || '-')} / 年度：${escapeHtml(masterConfig.surveyYear || '-')}<br>調査名：${escapeHtml(masterConfig.surveyName || '-')}<br>実施教科数：${escapeHtml(masterConfig.subjectCount ?? '-')} / 質問調査：${q}<br>対象教科：${escapeHtml(masterConfig.targetSubjectSlot || '-')}（${escapeHtml(masterConfig.targetSubjectName || '-')}）<br>問題マスタシート：${escapeHtml(masterConfig.selectedMasterSheet || masterConfig.targetMasterSheet || '-')}<br>県データシート：${escapeHtml(prefStats.sourceSheet || masterConfig.targetPrefSheet || '-')}<br>選択肢マスタシート：${escapeHtml(masterConfig.selectedChoiceSheet || masterConfig.choiceMasterSheet || '-')}<br>解答類型マスタシート：${escapeHtml(masterConfig.selectedAnswerTypeSheet || masterConfig.answerTypeMasterSheet || '-')}${issues}`;
}

function buildSubjectOptionsFromConfig() {
  const opts = [];
  if (masterConfig && masterConfig.hasSettings) {
    const count = masterConfig.subjectCount == null ? 1 : parseNumber(masterConfig.subjectCount, 1);
    if (count >= 1) opts.push({ slot: '教科1', name: masterConfig.subject1Name || '教科1' });
    if (count >= 2) opts.push({ slot: '教科2', name: masterConfig.subject2Name || '教科2' });
  } else {
    opts.push({ slot: '教科1', name: '教科' });
  }
  return opts;
}

/* =========================================================
   2. 県データ読み込み・参照用計算
   ========================================================= */
function resetPrefStats() {
  prefStats = {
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
  updateDashboardTitle();
}

function normalizePrefItem(v) {
  const t = compactText(v).toLowerCase();
  if (['参加人数', '解答者数', '回答者数', '人数', '母数', 'n'].includes(t)) return 'participantCount';
  if (['平均点', '合計得点平均', '平均'].includes(t)) return 'averageScore';
  if (['平均正答率', '全体平均正答率', 'averagerate'].includes(t)) return 'averageRate';
  if (['最高点', '最大値', '合計得点最大値'].includes(t)) return 'maxScore';
  if (['最低点', '最小値', '合計得点最小値'].includes(t)) return 'minScore';
  if (['q1', '第1四分位', '第一四分位'].includes(t)) return 'q1';
  if (['中央値', 'median', 'q2'].includes(t)) return 'median';
  if (['q3', '第3四分位', '第三四分位'].includes(t)) return 'q3';
  if (['満点', '合計得点満点'].includes(t)) return 'fullScore';
  return cleanText(v);
}

function readPrefDataSheet(wb, preferredSheetName) {
  resetPrefStats();
  let sheetName = '';
  let sh = null;
  if (preferredSheetName) {
    sheetName = cleanText(preferredSheetName);
    sh = sheetName ? wb.Sheets[sheetName] : null;
    if (!sh && masterConfig && masterConfig.issues) {
      masterConfig.issues.push(`設定シートで指定された県データシート「${sheetName}」が見つかりません。`);
    }
  }
  if (!sh) {
    const fb = (masterConfig && masterConfig.fallbackPrefSheet) || '県データ';
    if (wb.Sheets[fb]) { sh = wb.Sheets[fb]; sheetName = fb; }
    else if (wb.Sheets['県データ']) { sh = wb.Sheets['県データ']; sheetName = '県データ'; }
    else if (wb.Sheets['全県データ']) { sh = wb.Sheets['全県データ']; sheetName = '全県データ'; }
  }

  prefStats.sourceSheet = sheetName;
  if (masterConfig) masterConfig.selectedPrefSheet = sheetName;
  if (!sh) {
    updatePrefPanel();
    return;
  }

  XLSX.utils.sheet_to_json(sh, { defval: '' }).forEach(() => {});
  XLSX.utils.sheet_to_json(sh, { defval: '' }).forEach(row => {
    const type = compactText(getCellValue(row, ['データ種別', '種別'])).toLowerCase();
    const item = cleanText(getCellValue(row, ['項目']));
    const targetCode = cleanText(getCellValue(row, ['対象コード']));
    if (targetCode && targetCode !== 'pref') return;
    const targetName = cleanText(getCellValue(row, ['対象名']));
    if (targetName) prefStats.targetName = targetName;

    const value = getCellValue(row, ['値']);
    const count = getCellValue(row, ['人数']);
    const denom = getCellValue(row, ['母数']);

    if (type === 'title' || type === '表題' || type === 'property' || type === 'meta') {
      prefStats.counts.title = (prefStats.counts.title || 0) + 1;
      const key = compactText(item).toLowerCase();
      if (!key || key.includes('調査名') || key.includes('表題') || key.includes('title') || key.includes('survey')) {
        prefStats.surveyTitle = cleanText(value) || cleanText(count) || cleanText(denom) || prefStats.surveyTitle;
      }
      return;
    }
    if (type === 'summary') {
      prefStats.counts.summary++;
      const key = normalizePrefItem(item);
      prefStats.summary[key] = cleanText(value) === '' ? parseNumber(count, null) : parseNumber(value, null);
      return;
    }
    if (type === 'question') {
      prefStats.counts.question++;
      const q = normalizeQuestionId(getCellValue(row, ['問題番号', '設問番号']));
      const area = cleanText(getCellValue(row, ['領域']));
      const rate = parseNumber(value, NaN);
      if (!q) return;
      prefStats.questionRates[q] = rate;
      prefStats.questionAreas[q] = area;
      if (prefStats.samples.length < 8) prefStats.samples.push({ q, area, rate });
      if (!Number.isFinite(rate) || rate < 0 || rate > 100) prefStats.invalidRates.push(`${q}: ${cleanText(value)}`);
      return;
    }
    if (type === 'choice' || type === 'short_answer') {
      prefStats.counts.choice++;
      const q = normalizeQuestionId(getCellValue(row, ['問題番号', '設問番号']));
      const code = compactText(getCellValue(row, ['備考', '選択肢コード', '回答値']));
      const rate = parseNumber(value, NaN);
      if (q && code && Number.isFinite(rate)) prefStats.choiceRates[q + '||' + code] = rate;
      return;
    }
    if (type === 'score_dist') {
      prefStats.counts.scoreDist++;
      prefStats.scoreDist.push({
        start: parseNumber(getCellValue(row, ['得点帯下限']), 0),
        end: parseNumber(getCellValue(row, ['得点帯上限']), 0),
        count: parseNumber(count, 0),
        denom: parseNumber(denom, 0)
      });
    }
  });

  prefStats.loaded = (prefStats.counts.summary + prefStats.counts.question + prefStats.counts.choice + prefStats.counts.scoreDist + (prefStats.counts.title || 0)) > 0;
  updateDashboardTitle();
  checkPrefQuestionConsistency();
  updatePrefPanel();
}

function checkPrefQuestionConsistency() {
  prefStats.matchedQuestions = 0;
  prefStats.missingQuestions = [];
  prefStats.areaMismatches = [];
  Object.keys(prefStats.questionRates).forEach(q => {
    const m = questionMasterMap[q] || questionMasterList.find(x => x.questionId === q);
    if (!m) {
      prefStats.missingQuestions.push(q);
      return;
    }
    prefStats.matchedQuestions++;
    const pa = compactText(prefStats.questionAreas[q]);
    const ma = compactText(m.area);
    if (pa && ma && pa !== ma) {
      prefStats.areaMismatches.push(`${q}: 県データ=${cleanText(prefStats.questionAreas[q])} / 問題マスタ=${cleanText(m.area)}`);
    }
  });
}

function getPrefAreaRateData() {
  if (!prefStats.loaded || !areasList.length) return null;
  const weighted = {};
  const weights = {};
  areasList.forEach(a => { weighted[a] = 0; weights[a] = 0; });
  questionList.forEach(q => {
    const a = areaMap[q];
    const v = prefStats.questionRates[q];
    const m = getQuestionMaster(q);
    const w = getQuestionMaxScore(m);
    if (a && Number.isFinite(v) && weighted[a] !== undefined && w > 0) {
      weighted[a] += Number(v) * w;
      weights[a] += w;
    }
  });
  const data = areasList.map(a => weights[a] ? Number((weighted[a] / weights[a]).toFixed(1)) : null);
  return data.some(v => v !== null) ? data : null;
}

function getPrefAspectRateData() {
  if (!prefStats.loaded || !aspectsList.length) return null;
  const weighted = {};
  const weights = {};
  aspectsList.forEach(a => { weighted[a] = 0; weights[a] = 0; });
  questionList.forEach(q => {
    const a = aspectMap[q];
    const v = prefStats.questionRates[q];
    const m = getQuestionMaster(q);
    const w = getQuestionMaxScore(m);
    if (a && Number.isFinite(v) && weighted[a] !== undefined && w > 0) {
      weighted[a] += Number(v) * w;
      weights[a] += w;
    }
  });
  const data = aspectsList.map(a => weights[a] ? Number((weighted[a] / weights[a]).toFixed(1)) : null);
  return data.some(v => v !== null) ? data : null;
}

/* =========================================================
   3. 名簿・CSV・問題/選択肢/解答類型マスタ読み込み
   ========================================================= */
function makeChoiceKey(csvKey, occ, resp, val) {
  return `${cleanText(csvKey)}|${parseNumber(occ, 1)}|${cleanText(resp)}|${cleanText(val)}`;
}

function makeChoiceKeyNoResp(csvKey, occ, val) {
  return `${cleanText(csvKey)}|${parseNumber(occ, 1)}|${cleanText(val)}`;
}

function buildAnswerIdFromMemberRow(row) {
  const sc = cleanText(getCellValue(row, ['学校コード']));
  const num = normalizeStudentNumber(getCellValue(row, ['数字']));
  const sym = cleanText(getCellValue(row, ['記号2']));
  return sc && num && sym ? `${sc}${num}${sym}` : '';
}

function getCsvAnswerId(row) {
  return cleanText(getCellValue(row, ['調査用児童生徒番号_調査用児童生徒番号', '調査用児童生徒番号', '児童・生徒答案番号', '答案番号', '答案No', 'ID']));
}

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

function getQuestionMaster(q) {
  return questionMasterMap[q] || null;
}

function getQuestionCsvValue(row, m, field) {
  if (!m) return '';
  const occ = m.csvItemOccurrence || 1;
  if (['得点', '満点', '採点形式', 'ページ滞在時間累計(秒数)'].includes(field)) {
    return getOccurrenceValue(row, `${m.csvItemKey}-${field}`, occ);
  }
  return getOccurrenceValue(row, `${m.csvItemKey}_${m.responseKey}-${field}`, 1);
}

function getQuestionMaxScore(m) {
  return parseNumber(m ? m.maxScore : 1, 1);
}

function getQuestionCorrectness(row, m) {
  return compactText(getQuestionCsvValue(row, m, '正誤'));
}

function getQuestionScore(row, m) {
  return getQuestionCorrectness(row, m) === '正' ? getQuestionMaxScore(m) : 0;
}

function getAnswerType(row, q) {
  const m = getQuestionMaster(q);
  if (m) {
    const typ = compactText(getQuestionCsvValue(row, m, '解答類型'));
    const cor = getQuestionCorrectness(row, m);
    if (cor === '正') return 1;
    const n = parseInt(typ, 10);
    if (Number.isFinite(n)) return n;
    if (cor === '誤') return 2;
    return 0;
  }
  return 0;
}

function isCorrect(row, q) {
  return getAnswerType(row, q) === 1;
}

function getRawAnswerText(row, q) {
  const m = getQuestionMaster(q);
  return m ? getQuestionCsvValue(row, m, '解答内容') : '';
}

function getChoiceDisplay(m, value) {
  if (!m) return '';
  const raw = cleanText(value);
  if (!raw) return '';
  return choiceDisplayMap[makeChoiceKey(m.csvItemKey, m.csvItemOccurrence, m.responseKey, raw)] ||
    choiceDisplayMapNoResp[makeChoiceKeyNoResp(m.csvItemKey, m.csvItemOccurrence, raw)] || '';
}

function displayAnswerText(row, q) {
  const m = getQuestionMaster(q);
  const raw = cleanText(getRawAnswerText(row, q));
  if (!m || !raw) return raw;
  const exact = getChoiceDisplay(m, raw);
  if (exact) return exact;
  const matches = [...raw.matchAll(/choice_\d+/g)].map(x => x[0]);
  return matches.length ? matches.map(v => getChoiceDisplay(m, v) || v).join('、') : raw;
}

function getCorrectAnswerText(q) {
  const m = getQuestionMaster(q);
  if (m) {
    const cs = choiceCorrectMap[`${cleanText(m.csvItemKey)}|${parseNumber(m.csvItemOccurrence, 1)}|${cleanText(m.responseKey)}`] ||
      choiceCorrectMap[`${cleanText(m.csvItemKey)}|${parseNumber(m.csvItemOccurrence, 1)}|`];
    if (cs) return cs;
  }
  const a = correctAnswersMaster[q];
  if (a != null && cleanText(a) !== '') {
    if (m) {
      const converted = getChoiceDisplay(m, a);
      if (converted) return converted;
    }
    return cleanText(a);
  }
  if (answerDisplayMap[q] === false) return '別途資料参照';
  return '不明';
}

function isScoreTargetMaster(m) {
  if (!m || !m.enabled) return false;
  const csvType = normalizeCsvType(m.csvType);
  if (csvType === '質問') return false;
  const unit = normalizeAggregationUnit(m.aggregationUnit);
  if (unit === '除外' || unit === '解答欄表示のみ' || unit === '質問項目') return false;
  if (unit === '問題単位') return true;
  if (m.csvItemKey && parseNumber(m.maxScore, 0) > 0 && /^Q/i.test(String(m.questionId || ''))) return true;
  return false;
}

function getMasterJudgeMemo(m) {
  if (!m) return '';
  if (!m.enabled) return '除外：分析対象=0/除外扱い';
  const unit = normalizeAggregationUnit(m.aggregationUnit);
  if (unit === '除外') return '除外：集計単位=除外';
  if (unit === '解答欄表示のみ') return '表示のみ：集計には不使用';
  if (unit === '質問項目') return '質問項目：教科得点集計には不使用';
  if (unit === '問題単位') return '問題単位として集計';
  return '未集計';
}

function readRosterSheet(wb) {
  const sh = wb.Sheets['名簿'] || wb.Sheets['受験者名簿'];
  studentInfoMap = {};
  if (!sh) throw new Error('名簿シートまたは受験者名簿シートが見つかりません。');

  XLSX.utils.sheet_to_json(sh, { defval: '', range: 5 }).forEach(row => {
    let id = cleanText(getCellValue(row, ['児童・生徒答案番号', '答案番号', '答案No', 'ID']));
    if (!id || id.startsWith('=')) id = buildAnswerIdFromMemberRow(row);
    const name = cleanText(getCellValue(row, ['氏名', '名前']));
    const group = cleanText(getCellValue(row, ['組', '所属グループ', 'クラス']));
    const number = cleanText(getCellValue(row, ['番号', '出席番号']));
    const grade = cleanText(getCellValue(row, ['学年']));
    const schoolCode = cleanText(getCellValue(row, ['学校コード']));
    if (id && name) {
      studentInfoMap[id] = { answerId: id, name, group, number, grade, schoolCode };
    }
  });
}

function resetMasterData() {
  questionMasterList = [];
  questionList = [];
  areaMap = {};
  aspectMap = {};
  aspectsList = [];
  overallAspectRates = [];
  correctAnswersMaster = {};
  answerDisplayMap = {};
  questionMasterMap = {};
  scoreMasters = [];
  overallMaxScore = 0;

  masterStats = {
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

  choiceMasterList = [];
  choiceDisplayMap = {};
  choiceDisplayMapNoResp = {};
  choiceCorrectMap = {};
  choiceStats = { total: 0, withDisplay: 0, withCorrect: 0, samples: [] };

  answerTypeMasterList = [];
  answerTypeMasterMap = {};
  answerTypeStats = { total: 0, correct: 0, blank: 0, samples: [] };
  resetPrefStats();
}

function readChoiceMasterSheet(wb, preferredSheetName) {
  let sheetName = cleanText(preferredSheetName || '');
  let sh = sheetName ? wb.Sheets[sheetName] : null;
  if (!sh) {
    sh = wb.Sheets['選択肢マスタ'] || wb.Sheets['回答表示マスタ'];
    sheetName = wb.Sheets['選択肢マスタ'] ? '選択肢マスタ' : (wb.Sheets['回答表示マスタ'] ? '回答表示マスタ' : '');
  }
  if (masterConfig) masterConfig.selectedChoiceSheet = sheetName;

  choiceMasterList = [];
  choiceDisplayMap = {};
  choiceDisplayMapNoResp = {};
  choiceCorrectMap = {};
  choiceStats = { total: 0, withDisplay: 0, withCorrect: 0, samples: [] };
  if (!sh) {
    updateChoicePanel();
    return;
  }

  XLSX.utils.sheet_to_json(sh, { defval: '' }).forEach((row, idx) => {
    const csvKey = cleanText(getCellValue(row, ['CSV項目キー', 'CSVキー']));
    const occ = parseNumber(getCellValue(row, ['CSV項目出現順']), 1);
    const resp = cleanText(getCellValue(row, ['RESPONSEキー', 'レスポンスキー']));
    const answer = cleanText(getCellValue(row, ['回答値', '解答値', '値']));
    const display = cleanText(getCellValue(row, ['表示値', '表示文言', '表示']));
    if (!csvKey && !answer) return;

    const rec = {
      questionId: normalizeQuestionId(getCellValue(row, ['問題番号', '設問番号'])),
      csvItemKey: csvKey,
      csvItemOccurrence: occ,
      responseKey: resp,
      answerValue: answer,
      displayValue: display,
      displayOrder: parseNumber(getCellValue(row, ['表示順', '選択肢順']), idx + 1),
      isCorrect: flagOn(getCellValue(row, ['正答フラグ', '正答']), false)
    };
    choiceMasterList.push(rec);
    choiceStats.total++;
    if (display) choiceStats.withDisplay++;
    if (rec.isCorrect) choiceStats.withCorrect++;
    if (csvKey && answer && display) {
      choiceDisplayMap[makeChoiceKey(csvKey, occ, resp, answer)] = display;
      choiceDisplayMapNoResp[makeChoiceKeyNoResp(csvKey, occ, answer)] = display;
      if (rec.isCorrect) {
        choiceCorrectMap[`${csvKey}|${occ}|${resp}`] = display;
        if (!choiceCorrectMap[`${csvKey}|${occ}|`]) choiceCorrectMap[`${csvKey}|${occ}|`] = display;
      }
    }
    if (choiceStats.samples.length < 10) choiceStats.samples.push(rec);
  });
  updateChoicePanel();
}

function answerTypeMasterKey(csvItemKey) {
  return cleanText(csvItemKey);
}

function answerTypeCorrect(v) {
  return compactText(v) === '正';
}

function readAnswerTypeMasterSheet(wb, preferredSheetName) {
  answerTypeMasterList = [];
  answerTypeMasterMap = {};
  answerTypeStats = { total: 0, correct: 0, blank: 0, samples: [] };
  let sheetName = cleanText(preferredSheetName || '');
  let sh = sheetName ? wb.Sheets[sheetName] : null;
  if (!sh) {
    sh = wb.Sheets['解答類型マスタ'];
    sheetName = sh ? '解答類型マスタ' : '';
  }
  if (masterConfig) masterConfig.selectedAnswerTypeSheet = sheetName;
  if (!sh) return;

  XLSX.utils.sheet_to_json(sh, { defval: '' }).forEach((row, idx) => {
    const csvItemKey = cleanText(getCellValue(row, ['問題識別子', 'CSV項目キー', '項目キー']));
    const code = compactText(getCellValue(row, ['解答類型番号', '類型番号', '解答値', '回答値', 'コード']));
    if (!csvItemKey || !code || !/^\d+$/.test(code)) return;
    const displayClass = cleanText(getCellValue(row, ['表示区分', '区分']));
    const isBlank = code === '0' || displayClass.includes('無解答') || displayClass.includes('無回答');
    const label = cleanText(getCellValue(row, ['表示値', '表示文言', '類型名', '内容'])) || (isBlank ? '無解答' : '類型' + code);
    const rec = {
      csvItemKey,
      code,
      label: isBlank ? '無解答' : label,
      correct: answerTypeCorrect(getCellValue(row, ['正誤', '判定'])),
      order: parseNumber(getCellValue(row, ['表示順', '順序']), idx + 1),
      isAnswerType: true,
      isBlank
    };
    answerTypeMasterList.push(rec);
    (answerTypeMasterMap[answerTypeMasterKey(csvItemKey)] || (answerTypeMasterMap[answerTypeMasterKey(csvItemKey)] = [])).push(rec);
    answerTypeStats.total++;
    if (rec.correct) answerTypeStats.correct++;
    if (rec.isBlank) answerTypeStats.blank++;
    if (answerTypeStats.samples.length < 10) answerTypeStats.samples.push(rec);
  });
  Object.values(answerTypeMasterMap).forEach(a => a.sort((x, y) => x.order - y.order));
}

function getAnswerTypeItemsForMaster(m) {
  return m ? (answerTypeMasterMap[answerTypeMasterKey(m.csvItemKey)] || []) : [];
}

function isAnswerTypeAnalysisMaster(m) {
  return getAnswerTypeItemsForMaster(m).length > 0;
}

function isAutoScoredShortAnswerMaster(m) {
  return compactText(m?.questionType) === '短答式' && compactText(m?.scoringType) === '自動採点';
}

function schoolChoiceCompositeMatch(m, c) {
  if (!m || !c) return false;
  const masterKey = cleanText(m.csvItemKey);
  const choiceKey = cleanText(c.csvItemKey);
  if (!masterKey || !choiceKey || masterKey !== choiceKey) return false;
  if (parseNumber(m.csvItemOccurrence, 1) !== parseNumber(c.csvItemOccurrence, 1)) return false;
  const masterResponse = cleanText(m.responseKey);
  const choiceResponse = cleanText(c.responseKey);
  return masterResponse ? choiceResponse === masterResponse : true;
}

function getSchoolChoiceItems(m) {
  return choiceMasterList.filter(c => schoolChoiceCompositeMatch(m, c)).sort((a, b) => a.displayOrder - b.displayOrder);
}

function getSchoolScoringRule(m, items) {
  const raw = compactText(m.scoringRule || m.scoringType || '').toLowerCase();
  if (raw.includes('exact') || raw.includes('完全') || raw.includes('一致')) return 'exact';
  if (raw.includes('any') || raw.includes('いずれ')) return 'any';
  return items.filter(x => x.isCorrect).length > 1 ? 'exact' : 'single';
}

function splitSchoolChoice(raw) {
  const text = cleanText(raw);
  if (!text) return [];
  const codes = [...text.matchAll(/choice_\d+/g)].map(x => x[0]);
  if (codes.length) return [...new Set(codes)];
  return [...new Set(text.replace(/^\[|\]$/g, '').split(/[;,、，|\s]+/).map(compactText).filter(Boolean))];
}

function classifyAnalysisQuestion(m) {
  if (!m || !m.enabled || !m.csvItemKey) return '対象外';
  const choiceItems = choiceMasterList.filter(c => schoolChoiceCompositeMatch(m, c));
  if (choiceItems.length) return choiceItems.filter(x => x.isCorrect).length > 1 ? '複数選択式' : '選択式';
  if (isAnswerTypeAnalysisMaster(m)) return '記述式・手動採点';
  if (isAutoScoredShortAnswerMaster(m)) return '短答式・自動採点';
  return '対象外';
}

function getAnalysisTargetQuestions() {
  return questionMasterList.filter(m => classifyAnalysisQuestion(m) !== '対象外').sort((a, b) => a.order - b.order);
}

function readQuestionMasterWorkbook(wb, sourceLabel) {
  resetMasterData();
  const sel = selectConfiguredQuestionMasterSheet(wb);
  applyMaintenanceTabVisibility();
  const sh = sel.sheet;
  masterSource = `${sourceLabel} / ${sel.name}`;

  XLSX.utils.sheet_to_json(sh, { defval: '' }).forEach((row, idx) => {
    const qid = normalizeQuestionId(getCellValue(row, ['問題番号', '問番号', '設問番号']));
    if (!qid) return;

    const m = {
      order: parseNumber(getCellValue(row, ['表示順']), idx + 1),
      enabled: flagOn(getCellValue(row, ['分析対象']), true),
      questionId: qid,
      displayName: cleanText(getCellValue(row, ['表示名', '問題名'])) || qid,
      subject: cleanText(getCellValue(row, ['教科'])),
      area: cleanText(getCellValue(row, ['領域', 'カテゴリ', '分野'])),
      aspect: cleanText(getCellValue(row, ['観点', '評価の観点'])),
      questionType: cleanText(getCellValue(row, ['問題形式'])),
      scoringType: cleanText(getCellValue(row, ['採点形式'])),
      scoringRule: cleanText(getCellValue(row, ['採点ルール'])),
      csvType: normalizeCsvType(getCellValue(row, ['CSV種別'])),
      csvItemKey: cleanText(getCellValue(row, ['CSV項目キー', 'CSVキー'])),
      csvItemOccurrence: Math.max(1, parseInt(compactText(getCellValue(row, ['CSV項目出現順'])) || '1', 10) || 1),
      responseKey: cleanText(getCellValue(row, ['RESPONSEキー', 'レスポンスキー'])) || 'RESPONSE',
      responseNumber: cleanText(getCellValue(row, ['RESPONSE番号'])),
      aggregationUnit: normalizeAggregationUnit(getCellValue(row, ['集計単位'])),
      maxScore: parseNumber(getCellValue(row, ['満点']), 1),
      correctAnswer: getCellValue(row, ['正答', '正解', '答え', '解答']),
      showCorrectAnswer: flagOn(getCellValue(row, ['正答表示', '表示', '正答を表示']), false),
      answerLabel: cleanText(getCellValue(row, ['解答欄表示名'])),
      questionItemType: cleanText(getCellValue(row, ['質問項目種別'])),
      questionCategory: cleanText(getCellValue(row, ['質問カテゴリ'])),
      positiveAnswers: cleanText(getCellValue(row, ['肯定的回答', '肯定的解答'])),
      scoreMap: cleanText(getCellValue(row, ['数値化スコア']))
    };

    questionMasterList.push(m);
    masterStats.total++;
    m.enabled ? masterStats.enabled++ : masterStats.excluded++;
    if (!m.csvItemKey) masterStats.missingCsvKey++;
    if (isScoreTargetMaster(m)) {
      masterStats.scoreTargets++;
      questionMasterMap[m.questionId] = m;
      areaMap[m.questionId] = m.area;
      aspectMap[m.questionId] = m.aspect;
      correctAnswersMaster[m.questionId] = m.correctAnswer;
      answerDisplayMap[m.questionId] = m.showCorrectAnswer;
    } else if (m.enabled && normalizeAggregationUnit(m.aggregationUnit) === '解答欄表示のみ') {
      masterStats.displayOnly++;
    }
    if (masterStats.samples.length < 12) masterStats.samples.push(m);
  });

  questionMasterList.sort((a, b) => a.order - b.order);
  scoreMasters = questionMasterList.filter(q => isScoreTargetMaster(q)).sort((a, b) => a.order - b.order);
  questionList = scoreMasters.map(q => q.questionId);
  aspectsList = [...new Set(scoreMasters.map(q => q.aspect).filter(Boolean))];
  overallMaxScore = scoreMasters.reduce((s, m) => s + parseNumber(m.maxScore, 1), 0);

  readChoiceMasterSheet(wb, masterConfig.choiceMasterSheet);
  readAnswerTypeMasterSheet(wb, masterConfig.answerTypeMasterSheet);
  readPrefDataSheet(wb, masterConfig.targetPrefSheet);
  computeCsvHeaderMatchStats();
  updateMasterPanel();
}

/* =========================================================
   4. 標準化データ構築・突合・診断
   ========================================================= */
function isFinalAttemptRow(row) {
  return compactText(getCellValue(row, ['最終回受検フラグ'])) === '○';
}

function chooseAnalysisRows(rows) {
  return (rows || []).filter(isFinalAttemptRow);
}

function calculateScoreDiagnostics(rows) {
  const d = {
    scoreCompared: 0, scoreMatched: 0, scoreMismatched: 0, scoreMissing: 0,
    reconstructedTotal: 0, csvTotal: 0, differenceTotal: 0,
    maxCompared: 0, maxMatched: 0, maxMismatched: 0, maxMissing: 0,
    reconstructedMaxTotal: 0, csvMaxTotal: 0,
    samples: [], questionIssues: {}, questionScoreMissing: 0, questionMaxMissing: 0
  };
  const ensureIssue = q => {
    if (!d.questionIssues[q]) {
      d.questionIssues[q] = {
        questionId: q,
        label: getQuestionMaster(q)?.displayName || q,
        total: 0, correctLow: 0, correctHigh: 0, incorrectPositive: 0,
        scoreMissing: 0, maxMismatch: 0, maxMissing: 0
      };
    }
    return d.questionIssues[q];
  };

  (rows || []).forEach(st => {
    d.reconstructedTotal += parseNumber(st.totalScore, 0);
    d.reconstructedMaxTotal += parseNumber(st.maxScore, 0);
    const personCauses = [];

    questionList.forEach(q => {
      const m = getQuestionMaster(q);
      const r = st.responses[q];
      const csvScore = parseNumber(getQuestionCsvValue(st.raw, m, '得点'), NaN);
      const csvMax = parseNumber(getQuestionCsvValue(st.raw, m, '満点'), NaN);
      const expected = parseNumber(r?.score, 0);
      const masterMax = parseNumber(r?.maxScore, 0);
      const correct = !!r?.isCorrect;
      let issue = null;

      if (!Number.isFinite(csvScore)) {
        issue = ensureIssue(q);
        issue.scoreMissing++;
        d.questionScoreMissing++;
        personCauses.push(`${q}［正誤=${correct ? '正' : '誤'}、CSV得点なし、マスタ配点=${masterMax}］`);
      } else if (Math.abs(csvScore - expected) >= 1e-9) {
        issue = ensureIssue(q);
        if (correct && csvScore < expected) issue.correctLow++;
        else if (correct && csvScore > expected) issue.correctHigh++;
        else if (!correct && csvScore > 0) issue.incorrectPositive++;
        personCauses.push(`${q}［正誤=${correct ? '正' : '誤'}、CSV得点=${csvScore}、マスタ配点=${masterMax}］`);
      }
      if (!Number.isFinite(csvMax)) {
        issue = issue || ensureIssue(q);
        issue.maxMissing++;
        d.questionMaxMissing++;
      } else if (Math.abs(csvMax - masterMax) >= 1e-9) {
        issue = issue || ensureIssue(q);
        issue.maxMismatch++;
        personCauses.push(`${q}［CSV満点=${csvMax}、マスタ配点=${masterMax}］`);
      }
      if (issue) issue.total++;
    });

    if (Number.isFinite(st.csvTotalScore)) {
      d.scoreCompared++;
      d.csvTotal += st.csvTotalScore;
      const diff = st.totalScore - st.csvTotalScore;
      d.differenceTotal += diff;
      if (Math.abs(diff) < 1e-9) d.scoreMatched++;
      else {
        d.scoreMismatched++;
        if (d.samples.length < 5) {
          d.samples.push({
            answerId: st.answerId, group: st.group, number: st.number,
            reconstructed: st.totalScore, csv: st.csvTotalScore, diff, causes: personCauses
          });
        }
      }
    } else d.scoreMissing++;

    if (Number.isFinite(st.csvMaxScore)) {
      d.maxCompared++;
      d.csvMaxTotal += st.csvMaxScore;
      if (Math.abs(st.maxScore - st.csvMaxScore) < 1e-9) d.maxMatched++;
      else d.maxMismatched++;
    } else d.maxMissing++;
  });

  d.questionIssueList = questionList.map(q => d.questionIssues[q]).filter(Boolean);
  return d;
}

function buildAnalysisData() {
  const source = chooseAnalysisRows(allData);
  analysisData = source.map(row => {
    const id = getCsvAnswerId(row);
    const student = studentInfoMap[id] || {};
    const responses = {};
    let reconstructedTotal = 0;
    let reconstructedMax = 0;

    questionList.forEach(q => {
      const m = getQuestionMaster(q);
      const qmax = getQuestionMaxScore(m);
      const correct = getQuestionCorrectness(row, m) === '正';
      const score = correct ? qmax : 0;
      const typ = getAnswerType(row, q);
      reconstructedTotal += score;
      reconstructedMax += qmax;
      responses[q] = {
        questionId: q,
        displayName: m?.displayName || q,
        questionType: m?.questionType || '',
        answerText: displayAnswerText(row, q),
        score,
        maxScore: qmax,
        answerType: typ,
        isCorrect: correct,
        area: m?.area || '',
        aspect: m?.aspect || ''
      };
    });

    const csvTotalScore = parseNumber(getCellValue(row, ['問題の合計得点']), NaN);
    const csvMaxScore = parseNumber(getCellValue(row, ['問題の満点']), NaN);

    return {
      raw: row,
      answerId: id,
      name: student.name || `番号:${id}`,
      group: student.group || '',
      number: student.number || '',
      grade: student.grade || '',
      totalScore: reconstructedTotal,
      maxScore: reconstructedMax,
      csvTotalScore,
      csvMaxScore,
      responses
    };
  });

  normalizedStats = {
    rawRows: allData.length,
    finalRows: source.length,
    nonFinalRows: allData.length - source.length,
    analysisRows: analysisData.length,
    samples: analysisData.slice(0, 5),
    scoreDiagnostics: calculateScoreDiagnostics(analysisData)
  };
  updateNormalizedPanel();
}

function reconcileCsvWithMembers() {
  const targetRows = chooseAnalysisRows(allData);
  matchStats = {
    csvCount: targetRows.length,
    memberCount: Object.keys(studentInfoMap).length,
    matchedCount: 0,
    unmatchedCount: 0,
    unmatchedIds: [],
    matchedSamples: []
  };
  targetRows.forEach(row => {
    const id = getCsvAnswerId(row);
    const s = studentInfoMap[id];
    if (s) {
      matchStats.matchedCount++;
      if (matchStats.matchedSamples.length < 10) {
        matchStats.matchedSamples.push({ answerId: id, name: s.name, group: s.group, number: s.number });
      }
    } else {
      matchStats.unmatchedCount++;
      if (id && matchStats.unmatchedIds.length < 20) matchStats.unmatchedIds.push(id);
    }
  });
  updateMatchCheckPanel();
}

function computeCsvHeaderMatchStats() {
  if (!masterStats) return;
  masterStats.csvHeaderTotal = 0;
  masterStats.csvHeaderMatched = 0;
  masterStats.csvHeaderMissing = [];
  if (!csvHeaders || !csvHeaders.length || !scoreMasters || !scoreMasters.length) return;
  const hs = (csvHeaders || []).map(h => normalizeHeaderText(h));
  scoreMasters.forEach(m => {
    const key = normalizeHeaderText(m.csvItemKey);
    if (!key) return;
    masterStats.csvHeaderTotal++;
    const ok = hs.some(h => h === key || h.startsWith(key + '-') || h.startsWith(key + '_'));
    if (ok) masterStats.csvHeaderMatched++;
    else if (masterStats.csvHeaderMissing.length < 20) masterStats.csvHeaderMissing.push(`${m.questionId}: ${m.csvItemKey}`);
  });
}

function calculateAreaStats() {
  if (!Object.keys(areaMap).length || !questionList.length) {
    areasList = [];
    overallAreaRates = [];
    return;
  }
  areasList = [...new Set(questionList.map(q => areaMap[q]).filter(Boolean))];
  const scores = {};
  const maxScores = {};
  areasList.forEach(a => { scores[a] = 0; maxScores[a] = 0; });
  analysisData.forEach(st => questionList.forEach(q => {
    const a = areaMap[q];
    const r = st.responses[q];
    if (a && r) {
      scores[a] += parseNumber(r.score, 0);
      maxScores[a] += parseNumber(r.maxScore, 0);
    }
  }));
  overallAreaRates = areasList.map(a => maxScores[a] ? Number((scores[a] / maxScores[a] * 100).toFixed(1)) : 0);
  calculateOverallAspectStats();
}

function calculateAspectRateData(rows) {
  if (!aspectsList.length) return null;
  const scores = {};
  const maxScores = {};
  aspectsList.forEach(a => { scores[a] = 0; maxScores[a] = 0; });
  (rows || []).forEach(st => questionList.forEach(q => {
    const a = aspectMap[q];
    const r = st.responses[q];
    if (a && scores[a] !== undefined && r) {
      scores[a] += parseNumber(r.score, 0);
      maxScores[a] += parseNumber(r.maxScore, 0);
    }
  }));
  return aspectsList.map(a => maxScores[a] ? Number((scores[a] / maxScores[a] * 100).toFixed(1)) : null);
}

function calculateOverallAspectStats() {
  overallAspectRates = calculateAspectRateData(analysisData) || [];
  return overallAspectRates;
}

function getOverallAspectDiagnostics() {
  const rows = analysisData || [];
  const details = aspectsList.map(a => {
    const questions = questionList.filter(q => aspectMap[q] === a);
    const perPersonMax = questions.reduce((sum, q) => sum + getQuestionMaxScore(getQuestionMaster(q)), 0);
    let schoolScore = 0;
    let schoolMax = 0;
    let prefWeighted = 0;
    let prefWeight = 0;
    const prefMissing = [];

    rows.forEach(st => questions.forEach(q => {
      const r = st.responses[q];
      if (r) {
        schoolScore += parseNumber(r.score, 0);
        schoolMax += parseNumber(r.maxScore, 0);
      }
    }));
    questions.forEach(q => {
      const v = prefStats.questionRates[q];
      const w = getQuestionMaxScore(getQuestionMaster(q));
      if (Number.isFinite(v) && w > 0) {
        prefWeighted += Number(v) * w;
        prefWeight += w;
      } else prefMissing.push(q);
    });

    return {
      name: a,
      questions,
      questionLabels: questions.map(q => `${q} ${getQuestionMaster(q)?.displayName || q}`),
      questionCount: questions.length,
      perPersonMax,
      schoolScore,
      schoolMax,
      schoolRate: schoolMax > 0 ? schoolScore / schoolMax * 100 : NaN,
      prefRate: prefWeight > 0 ? prefWeighted / prefWeight : NaN,
      prefAvailable: questions.length - prefMissing.length,
      prefMissing
    };
  });

  const configuredQuestions = questionList.filter(q => aspectMap[q]);
  const missingQuestions = questionList.filter(q => !aspectMap[q]);
  const aspectPerPersonMax = details.reduce((sum, x) => sum + x.perPersonMax, 0);
  const configuredPerPersonMax = configuredQuestions.reduce((sum, q) => sum + getQuestionMaxScore(getQuestionMaster(q)), 0);
  const overallPerPersonMax = questionList.reduce((sum, q) => sum + getQuestionMaxScore(getQuestionMaster(q)), 0);
  const aspectSchoolScore = details.reduce((sum, x) => sum + x.schoolScore, 0);
  const aspectSchoolMax = details.reduce((sum, x) => sum + x.schoolMax, 0);
  const overallSchoolScore = rows.reduce((sum, st) => sum + parseNumber(st.totalScore, 0), 0);
  const overallSchoolMax = rows.reduce((sum, st) => sum + parseNumber(st.maxScore, 0), 0);
  const complete = missingQuestions.length === 0;

  return {
    details, configuredQuestions, missingQuestions,
    aspectPerPersonMax, configuredPerPersonMax, overallPerPersonMax,
    aspectSchoolScore, aspectSchoolMax, overallSchoolScore, overallSchoolMax, complete,
    perPersonMatch: Math.abs(aspectPerPersonMax - configuredPerPersonMax) < 1e-9,
    overallPerPersonMatch: complete && Math.abs(aspectPerPersonMax - overallPerPersonMax) < 1e-9,
    schoolScoreMatch: complete && Math.abs(aspectSchoolScore - overallSchoolScore) < 1e-9,
    schoolMaxMatch: complete && Math.abs(aspectSchoolMax - overallSchoolMax) < 1e-9
  };
}

function getAspectDiagnostics() {
  const configured = questionList.filter(q => aspectMap[q]);
  const missing = questionList.filter(q => !aspectMap[q]);
  const details = aspectsList.map(a => {
    const qs = questionList.filter(q => aspectMap[q] === a);
    return {
      name: a,
      questions: qs,
      count: qs.length,
      maxScore: qs.reduce((sum, q) => sum + getQuestionMaxScore(getQuestionMaster(q)), 0),
      prefAvailable: qs.filter(q => Number.isFinite(prefStats.questionRates[q])).length,
      prefMissing: qs.filter(q => !Number.isFinite(prefStats.questionRates[q]))
    };
  });
  return {
    configured: configured.length,
    missing: missing.length,
    missingQuestions: missing,
    count: aspectsList.length,
    aspects: [...aspectsList],
    details,
    prefAvailable: configured.filter(q => Number.isFinite(prefStats.questionRates[q])).length,
    prefMissing: configured.filter(q => !Number.isFinite(prefStats.questionRates[q]))
  };
}

function getSchoolChoiceDiagnostics() {
  const targets = getAnalysisTargetQuestions();
  const counts = { '選択式': 0, '複数選択式': 0, '記述式・手動採点': 0, '短答式・自動採点': 0 };
  const issues = [];
  const warnings = [];

  targets.forEach(m => {
    const kind = classifyAnalysisQuestion(m);
    counts[kind] = (counts[kind] || 0) + 1;
    if (kind === '選択式' || kind === '複数選択式') {
      const items = getSchoolChoiceItems(m);
      const corrects = items.filter(x => x.isCorrect).length;
      const rule = getSchoolScoringRule(m, items);
      if (!items.length) issues.push(`${m.questionId}: 一致する選択肢マスタがありません。`);
      if (!corrects) issues.push(`${m.questionId}: 正答フラグが設定されていません。`);
      if (rule === 'single' && corrects > 1) issues.push(`${m.questionId}: 単一正答の設定ですが正答フラグが複数あります。`);
    } else if (kind === '記述式・手動採点') {
      const items = getAnswerTypeItemsForMaster(m);
      const corrects = items.filter(x => x.correct && !x.isBlank).length;
      if (!items.length) issues.push(`${m.questionId}: 一致する解答類型マスタがありません。`);
      if (!corrects) issues.push(`${m.questionId}: 正答に設定された解答類型がありません。`);
      if (!items.some(x => x.isBlank)) warnings.push(`${m.questionId}: 無解答類型が明示されていません。`);
    } else if (kind === '短答式・自動採点') {
      const required = ['__correct__', '__incorrect__', '__blank__'];
      const missing = required.filter(code => !Number.isFinite(Number(prefStats.choiceRates?.[m.questionId + '||' + code])));
      if (missing.length) warnings.push(`${m.questionId}: 県short_answer不足（${missing.join('、')}）`);
    }
  });

  const usedChoiceRows = targets.filter(m => { const k = classifyAnalysisQuestion(m); return k === '選択式' || k === '複数選択式'; }).reduce((sum, m) => sum + getSchoolChoiceItems(m).length, 0);
  const usedAnswerTypeRows = targets.filter(m => classifyAnalysisQuestion(m) === '記述式・手動採点').reduce((sum, m) => sum + getAnswerTypeItemsForMaster(m).length, 0);
  const usedAnswerTypeCorrect = targets.filter(m => classifyAnalysisQuestion(m) === '記述式・手動採点').reduce((sum, m) => sum + getAnswerTypeItemsForMaster(m).filter(x => x.correct && !x.isBlank).length, 0);
  const usedAnswerTypeBlank = targets.filter(m => classifyAnalysisQuestion(m) === '記述式・手動採点').reduce((sum, m) => sum + getAnswerTypeItemsForMaster(m).filter(x => x.isBlank).length, 0);
  const unclassified = questionMasterList.filter(m => isScoreTargetMaster(m) && classifyAnalysisQuestion(m) === '対象外');

  let outsideChoice = 0;
  let outsideTypes = 0;
  let manualMismatch = 0;
  let manualCompared = 0;

  if (analysisData.length) {
    analysisData.forEach(st => targets.forEach(m => {
      const kind = classifyAnalysisQuestion(m);
      if (kind === '選択式' || kind === '複数選択式') {
        const known = new Set(getSchoolChoiceItems(m).map(x => compactText(x.answerValue)));
        splitSchoolChoice(getRawAnswerText(st.raw, m.questionId)).forEach(x => {
          if (!known.has(compactText(x))) outsideChoice++;
        });
      } else if (kind === '記述式・手動採点') {
        const code = compactText(getQuestionCsvValue(st.raw, m, '解答類型'));
        if (code && code !== '0') {
          const item = getAnswerTypeItemsForMaster(m).find(x => compactText(x.code) === code);
          if (!item) outsideTypes++;
          else {
            manualCompared++;
            const csvCorrect = st.responses[m.questionId]?.isCorrect === true;
            if (csvCorrect !== !!item.correct) manualMismatch++;
          }
        }
      }
    }));
  }

  if (outsideChoice) issues.push(`マスタ外選択肢：${outsideChoice}件`);
  if (outsideTypes) issues.push(`マスタ外解答類型：${outsideTypes}件`);
  if (manualMismatch) issues.push(`CSV正誤と解答類型マスタの判定不一致：${manualMismatch}件`);

  return {
    questions: targets.length,
    counts,
    choiceRows: choiceStats.total,
    answerTypeRows: answerTypeStats.total,
    usedChoiceRows,
    usedAnswerTypeRows,
    usedAnswerTypeCorrect,
    usedAnswerTypeBlank,
    prefQuestions: new Set(Object.keys(prefStats.choiceRates || {}).map(k => k.split('||')[0])).size,
    issues, warnings, outsideChoice, outsideTypes, manualMismatch, manualCompared,
    unclassified: unclassified.map(m => m.questionId)
  };
}

/* =========================================================
   5. ファイル選択・読み込み入口（CSV / 名簿 / マスタ）
   ========================================================= */
function validateDroppedFile(file, kind) {
  if (!file) return false;
  const name = String(file.name || '').toLowerCase();
  const ok = kind === 'csv' ? name.endsWith('.csv') : name.endsWith('.xlsx');
  if (!ok) {
    alert(
      kind === 'csv'
        ? 'この領域にはCSVファイル（.csv）を指定してください。'
        : 'この領域にはExcelファイル（.xlsx）を指定してください。'
    );
    return false;
  }
  return true;
}

function processCsvFile(file) {
  if (!file || !validateDroppedFile(file, 'csv')) return;
  if (!checkLibraries()) return;
  if (!isMasterLoaded) {
    alert('先に共通マスタExcelを読み込み、対象教科を選択してください。');
    return;
  }
  Papa.parse(file, {
    header: false,
    skipEmptyLines: true,
    complete: r => {
      const data = r.data || [];
      csvHeaders = (data[0] || []).map(v => cleanText(v));
      allData = data.slice(1).map(c => makeCsvRowObject(csvHeaders, c));
      isCsvLoaded = true;
      setLoadedFileName('csv', file.name, true);
      updateGuidedLoadState();
      computeCsvHeaderMatchStats();
      updateMasterPanel();
      if (isRosterLoaded) reconcileCsvWithMembers();
      updateFilePanel();
      updateStatusMessage();
      updateAllDashboards();
    },
    error: () => {
      isCsvLoaded = false;
      setLoadedFileName('csv', '読み込みエラー', false);
      updateGuidedLoadState();
      alert('CSVの読み込み中にエラーが発生しました。');
    }
  });
}

function processRosterFile(file) {
  if (!file || !validateDroppedFile(file, 'roster')) return;
  if (!checkLibraries()) return;
  if (!isMasterLoaded) {
    alert('先に共通マスタExcelを読み込み、対象教科を選択してください。');
    return;
  }
  const reader = new FileReader();
  reader.onload = evt => {
    try {
      const wb = XLSX.read(new Uint8Array(evt.target.result), { type: 'array', cellDates: false });
      readRosterSheet(wb);
      isRosterLoaded = true;
      setLoadedFileName('roster', file.name, true);
      updateGuidedLoadState();
      if (isCsvLoaded) reconcileCsvWithMembers();
      updateFilePanel();
      updateStatusMessage();
      try {
        updateAllDashboards();
      } catch (drawErr) {
        console.error('名簿・答案番号Excel読み込み後の画面更新エラー:', drawErr);
        alert('名簿・答案番号Excelは読み込まれましたが、画面更新中にエラーが発生しました。メンテナンスタブとブラウザのコンソールを確認してください。');
      }
    } catch (err) {
      isRosterLoaded = false;
      setLoadedFileName('roster', '読み込みエラー', false);
      updateGuidedLoadState();
      alert('名簿・答案番号Excelの読み込み中にエラーが発生しました。');
    }
  };
  reader.readAsArrayBuffer(file);
}

function processMasterFile(file) {
  if (!file || !validateDroppedFile(file, 'master')) return;
  if (!checkLibraries()) return;
  const reader = new FileReader();
  reader.onload = evt => {
    let wb = null;
    try {
      wb = XLSX.read(new Uint8Array(evt.target.result), { type: 'array', cellDates: false });
      currentMasterWorkbook = wb;
      currentSubjectSlotOverride = '';
      isSubjectConfirmed = false;
      resetCsvDerivedStateForSubjectChange();
      readQuestionMasterWorkbook(wb, '別ファイルの共通マスタ');
      isMasterLoaded = true;
      setLoadedFileName('master', file.name, true);
      updateSubjectSelectUI();
      updateGuidedLoadState();
    } catch (err) {
      console.error('共通マスタExcel読み込みエラー:', err);
      isMasterLoaded = false;
      currentMasterWorkbook = null;
      masterConfig = createDefaultMasterConfig();
      applyMaintenanceTabVisibility();
      setLoadedFileName('master', '読み込みエラー', false);
      updateSubjectSelectUI();
      updateGuidedLoadState();
      alert('共通マスタExcelの読み込み中にエラーが発生しました。');
      updateFilePanel();
      updateStatusMessage();
      return;
    }
    updateFilePanel();
    updateStatusMessage();
    try {
      updateAllDashboards();
    } catch (err) {
      console.error('問題マスタ読み込み後の画面更新エラー:', err);
      alert('共通マスタExcelは読み込まれましたが、画面更新中にエラーが発生しました。メンテナンスタブとブラウザのコンソールを確認してください。');
    }
  };
  reader.readAsArrayBuffer(file);
}