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
  if (masterConfig.hasSettings) {
    if (!masterConfig.targetMasterSheet) {
      throw new Error('設定シートに対象問題マスタシート名が設定されていません。');
    }
    const sh = getSheetByConfiguredName(wb, masterConfig.targetMasterSheet);
    if (!sh) {
      throw new Error(
        `設定シートで指定された問題マスタシート「${masterConfig.targetMasterSheet}」が見つかりません。新形式共通マスタでは旧形式シートへの自動フォールバックは行いません。`
      );
    }
    masterConfig.selectedMasterSheet = masterConfig.targetMasterSheet;
    return { sheet: sh, name: masterConfig.targetMasterSheet, mode: 'new' };
  }

  const legacy = wb.Sheets['問題マスタ'] || wb.Sheets['問題カテゴリ'];
  if (legacy) {
    masterConfig.selectedMasterSheet = wb.Sheets['問題マスタ'] ? '問題マスタ' : '問題カテゴリ';
    return { sheet: legacy, name: masterConfig.selectedMasterSheet, mode: 'legacy' };
  }
  throw new Error('問題マスタシートが見つかりません。設定シート、または旧形式の問題マスタシートを確認してください。');
}

function buildConfiguredSurveyTitle() {
  if (!masterConfig || !masterConfig.hasSettings) return '';
  const base = cleanText(masterConfig.surveyName);
  const subject = cleanText(masterConfig.targetSubjectName);
  if (!base) return subject || '';
  if (subject && base.indexOf(subject) === -1) return base + '　' + subject;
  return base;
}

function getMasterConfigStatusHtml() {
  if (!masterConfig || !masterConfig.hasSettings) {
    return '<strong>マスタ設定</strong><br>形式：旧形式（設定シートなし）';
  }
  const q = masterConfig.questionnaireEnabled ? 'あり' : 'なし';
  const issues = (masterConfig.issues && masterConfig.issues.length)
    ? '<br><strong>設定警告</strong><br>' + masterConfig.issues.map(x => '△ ' + escapeHtml(x)).join('<br>')
    : '';
  return `<strong>マスタ設定</strong><br>形式：新形式（設定シートあり）<br>校種：${escapeHtml(masterConfig.schoolType || '-')} / 年度：${escapeHtml(masterConfig.surveyYear || '-')}<br>調査名：${escapeHtml(masterConfig.surveyName || '-')}<br>実施教科数：${escapeHtml(masterConfig.subjectCount ?? '-')} / 質問調査：${q}<br>対象教科：${escapeHtml(masterConfig.targetSubjectSlot || '-')}（${escapeHtml(masterConfig.targetSubjectName || '-')}）<br>問題マスタシート：${escapeHtml(masterConfig.selectedMasterSheet || masterConfig.targetMasterSheet || '-')}<br>県データシート：${escapeHtml(prefStats.sourceSheet || masterConfig.targetPrefSheet || '-')}${issues}`;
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
   2. 学校コード表（名簿・答案番号Excel）読み込み
   ========================================================= */
function recordCode(code, office, muni, schoolName, type) {
  code = compactText(code);
  if (!/^\d{6}$/.test(code)) return;
  if (code === '90040') return;

  const rec = {
    code,
    office: cleanText(office),
    municipality: cleanText(muni),
    schoolName: cleanText(schoolName),
    type
  };
  schoolCodeMap[code] = rec;
  codeStats.total++;
  if (type === '小学校') codeStats.elementary++;
  if (type === '中学校') codeStats.junior++;
  if (rec.office) codeStats.offices.add(rec.office);
  if (rec.municipality) codeStats.municipalities.add(rec.municipality);
  if (rec.schoolName) codeStats.schools.add(rec.schoolName);
  if (codeStats.samples.length < 12) codeStats.samples.push(rec);
}

function readCodeListSheet(wb, sheetName, type) {
  const sh = wb.Sheets[sheetName];
  if (!sh) return;
  const rows = XLSX.utils.sheet_to_json(sh, { header: 1, defval: '' });
  let headerIndex = -1;
  const idx = {};

  for (let r = 0; r < rows.length; r++) {
    const norm = rows[r].map(normalizeHeaderText);
    const ci = norm.indexOf('コード番号');
    if (ci >= 0) {
      headerIndex = r;
      idx.code = ci;
      idx.office = norm.findIndex(x => x.includes('事務所名'));
      idx.muni = norm.findIndex(x => x.includes('教育委員会名'));
      idx.school = norm.findIndex(x => x.includes(type === '小学校' ? '小学校名' : '中学校名'));
      break;
    }
  }
  if (headerIndex < 0) return;

  for (let r = headerIndex + 1; r < rows.length; r++) {
    const row = rows[r];
    const code = row[idx.code];
    if (!code) continue;
    recordCode(code, row[idx.office], row[idx.muni], row[idx.school], type);
  }
}

function buildAnswerIdFromMemberRow(row) {
  const sc = cleanText(getCellValue(row, ['学校コード']));
  const num = normalizeStudentNumber(getCellValue(row, ['数字']));
  const sym = cleanText(getCellValue(row, ['記号2']));
  return sc && num && sym ? `${sc}${num}${sym}` : '';
}

function readRosterGroupSheet(wb) {
  studentGroupMap = {};
  isRosterGroupAvailable = false;
  rosterGroupStats = { totalRows: 0, matchedRows: 0, groups: new Set() };
  const sh = wb.Sheets['名簿'] || wb.Sheets['受験者名簿'];
  if (!sh) return;

  XLSX.utils.sheet_to_json(sh, { defval: '', range: 5 }).forEach(row => {
    let id = cleanText(getCellValue(row, ['児童・生徒答案番号', '答案番号', '答案No', 'ID']));
    if (!id || id.startsWith('=')) id = buildAnswerIdFromMemberRow(row);
    const group = cleanText(getCellValue(row, ['組', '所属グループ', 'クラス']));
    if (!id || !group) return;
    studentGroupMap[id] = { answerId: id, group };
    rosterGroupStats.totalRows++;
    rosterGroupStats.groups.add(group);
  });

  isRosterGroupAvailable = Object.keys(studentGroupMap).length > 0;
}

function readCodeWorkbook(wb) {
  schoolCodeMap = {};
  codeStats = {
    elementary: 0,
    junior: 0,
    total: 0,
    offices: new Set(),
    municipalities: new Set(),
    schools: new Set(),
    samples: []
  };
  readCodeListSheet(wb, '小学校コード一覧表', '小学校');
  readCodeListSheet(wb, '中学校コード一覧表', '中学校');
  readRosterGroupSheet(wb);
  updateCodePanel();
  updateScopePanel();
  updateComparePanel();
}
/* =========================================================
   3. 問題マスタ・選択肢マスタ・解答類型マスタ・県データ読み込み
   ========================================================= */
function resetMasterData() {
  questionMasterList = [];
  scoreMasters = [];
  questionList = [];
  questionMasterMap = {};
  choiceMasterList = [];
  choiceMasterMap = {};
  answerTypeMasterList = [];
  answerTypeMasterMap = {};
  areaMap = {};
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
    samples: []
  };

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
    choiceCounts: {},
    choiceDenoms: {},
    scoreDist: [],
    counts: { summary: 0, question: 0, choice: 0, scoreDist: 0, title: 0 },
    samples: []
  };
  updateDashboardTitle();
}

function isScoreTargetMaster(m) {
  if (!m || !m.enabled) return false;
  const unit = normalizeAggregationUnit(m.aggregationUnit);
  if (unit === '除外' || unit === '解答欄表示のみ') return false;
  if (unit === '問題単位') return true;
  if (m.csvItemKey && parseNumber(m.maxScore, 0) > 0 && /^Q/i.test(String(m.questionId || ''))) return true;
  return false;
}

function choiceFlag(v) {
  const t = compactText(v).toLowerCase();
  return ['1', 'true', '○', '〇', '正', '正答', 'correct'].includes(t);
}

function choiceCompositeKey(csvItemKey, occ, responseKey) {
  return [
    compactText(csvItemKey),
    String(parseNumber(occ, 1)),
    compactText(responseKey || 'RESPONSE')
  ].join('||');
}

function readChoiceMasterSheet(wb) {
  choiceMasterList = [];
  choiceMasterMap = {};
  const names = [];
  if (masterConfig && masterConfig.choiceMasterSheet) names.push(masterConfig.choiceMasterSheet);
  names.push('選択肢マスタ');

  let sh = null;
  for (const n of names) {
    if (n && wb.Sheets[n]) {
      sh = wb.Sheets[n];
      break;
    }
  }
  if (!sh) return;

  XLSX.utils.sheet_to_json(sh, { defval: '' }).forEach((row, idx) => {
    const qid = normalizeQuestionId(getCellValue(row, ['問題番号', '問番号', '設問番号']));
    const csvItemKey = cleanText(getCellValue(row, ['CSV項目キー', '項目キー']));
    const csvItemOccurrence = parseNumber(getCellValue(row, ['CSV項目出現順', '項目出現順']), 1);
    const responseKey = cleanText(getCellValue(row, ['RESPONSEキー', '回答キー'])) || 'RESPONSE';
    const code = cleanText(getCellValue(row, ['回答値', '選択肢コード', '選択肢', '解答値', '値', 'コード']));
    if (!qid || !csvItemKey || !code) return;

    const label = cleanText(getCellValue(row, ['表示値', '選択肢表示', '表示名', '選択肢ラベル', '内容', '選択肢内容'])) || code;
    const correct = choiceFlag(getCellValue(row, ['正答フラグ', '正答', '正解', '正解フラグ', '判定']));
    const rec = {
      questionId: qid,
      csvItemKey,
      csvItemOccurrence,
      responseKey,
      code,
      label,
      correct,
      order: parseNumber(getCellValue(row, ['表示順', '順序']), idx + 1),
      note: cleanText(getCellValue(row, ['備考']))
    };
    choiceMasterList.push(rec);
    const key = choiceCompositeKey(csvItemKey, csvItemOccurrence, responseKey);
    (choiceMasterMap[key] || (choiceMasterMap[key] = [])).push(rec);
  });

  Object.values(choiceMasterMap).forEach(a => a.sort((x, y) => x.order - y.order));
}

function answerTypeCorrect(v) {
  return compactText(v) === '正';
}

function readAnswerTypeMasterSheet(wb) {
  answerTypeMasterList = [];
  answerTypeMasterMap = {};
  const sheetName = (masterConfig && masterConfig.answerTypeMasterSheet) || '解答類型マスタ';
  const sh = wb.Sheets[sheetName] || wb.Sheets['解答類型マスタ'];
  if (!sh) return;

  XLSX.utils.sheet_to_json(sh, { defval: '' }).forEach((row, idx) => {
    const csvItemKey = cleanText(getCellValue(row, ['問題識別子', 'CSV項目キー', '項目キー']));
    const code = compactText(getCellValue(row, ['解答類型番号', '類型番号', '回答値', 'コード']));
    if (!csvItemKey || !code) return;
    if (!/^[0-9]$/.test(code)) return;

    const displayClass = cleanText(getCellValue(row, ['表示区分', '区分']));
    const isBlank = code === '0' || displayClass.includes('無回答');
    const rec = {
      csvItemKey,
      code,
      label: isBlank ? '無回答' : '類型' + code,
      correct: answerTypeCorrect(getCellValue(row, ['正誤', '判定'])),
      order: parseNumber(getCellValue(row, ['表示順', '順序']), idx + 1),
      isAnswerType: true,
      isBlank
    };
    answerTypeMasterList.push(rec);
    (answerTypeMasterMap[csvItemKey] || (answerTypeMasterMap[csvItemKey] = [])).push(rec);
  });

  Object.values(answerTypeMasterMap).forEach(a => a.sort((x, y) => x.order - y.order));
}

function getAnswerTypeItemsForMaster(m) {
  if (!m) return [];
  return (answerTypeMasterMap[m.csvItemKey] || []).map(x => ({
    ...x,
    questionId: m.questionId,
    responseKey: m.responseKey || 'RESPONSE'
  }));
}

function getChoiceItemsForMaster(m) {
  if (!m) return [];
  const choices = (choiceMasterMap[choiceCompositeKey(m.csvItemKey, m.csvItemOccurrence, m.responseKey)] || [])
    .filter(x => x.questionId === m.questionId)
    .map(x => ({ ...x }));
  return choices.length ? choices : getAnswerTypeItemsForMaster(m);
}

function isAnswerTypeMaster(m) {
  return getAnswerTypeItemsForMaster(m).length > 0;
}

function getAnalysisResponseValue(row, m) {
  if (isAnswerTypeMaster(m)) return cleanText(getQuestionCsvValue(row, m, '解答類型'));
  return getQuestionResponseValue(row, m);
}

function isSingleChoiceMaster(m) {
  const t = compactText(m?.questionType).toLowerCase();
  if (t.includes('記述') || t.includes('短答') || t.includes('自由')) return false;
  return getChoiceItemsForMaster(m).length > 0;
}

function isAutoScoredShortAnswerMaster(m) {
  return compactText(m?.questionType) === '短答式' && compactText(m?.scoringType) === '自動採点';
}

function getChoiceQuestions() {
  return questionMasterList
    .filter(m => m.enabled && m.csvItemKey && (isSingleChoiceMaster(m) || isAnswerTypeMaster(m) || isAutoScoredShortAnswerMaster(m)))
    .sort((a, b) => a.order - b.order);
}

function getQuestionResponseValue(row, m) {
  if (!m) return '';
  const occ = m.csvItemOccurrence || 1;
  const responseKey = m.responseKey || 'RESPONSE';
  const bases = [
    `${m.csvItemKey}_${responseKey}-解答内容`,
    `${m.csvItemKey}_${responseKey}-回答内容`,
    `${m.csvItemKey}_${responseKey}-回答`,
    `${m.csvItemKey}_${responseKey}-解答`,
    `${m.csvItemKey}_${responseKey}-値`
  ];
  for (const h of bases) {
    const v = getOccurrenceValue(row, h, occ);
    if (v !== undefined && v !== null && String(v).trim() !== '') return cleanText(v);
  }
  return '';
}

function splitChoiceResponse(v) {
  const raw = cleanText(v);
  if (!raw) return [];
  let inner = raw;
  if (inner.startsWith('[') && inner.endsWith(']')) inner = inner.slice(1, -1);
  const parts = inner
    .split(';')
    .map(x => cleanText(x).replace(/^['\"]|['\"]$/g, '').trim())
    .filter(Boolean);
  if (parts.length) return [...new Set(parts.map(compactText).filter(Boolean))];
  const one = compactText(inner.replace(/^['\"]|['\"]$/g, ''));
  return one ? [one] : [];
}

function normalizeScoringRule(v) {
  const t = compactText(v).toLowerCase();
  return ['single', 'any', 'exact'].includes(t) ? t : '';
}

function getEffectiveScoringRule(m) {
  const explicit = normalizeScoringRule(m?.scoringRule);
  if (explicit) return explicit;
  const correct = getChoiceItemsForMaster(m).filter(x => x.correct);
  return correct.length === 1 ? 'single' : '';
}

function getChoiceCorrectnessLabel(m) {
  return getEffectiveScoringRule(m) === 'exact' ? '完全解率' : '正答率';
}

function getScoringRuleLabel(rule) {
  if (rule === 'single') return '単一正答';
  if (rule === 'any') return 'いずれか正答';
  if (rule === 'exact') return '完全一致';
  return '未設定';
}

function judgeChoiceByMaster(row, m) {
  const items = getChoiceItemsForMaster(m);
  const rule = getEffectiveScoringRule(m);
  if (!items.length || !rule) return null;

  const selected = splitChoiceResponse(getAnalysisResponseValue(row, m));
  if (!selected.length) return false;

  const correct = [...new Set(items.filter(x => x.correct).map(x => compactText(x.code)))];
  const chosen = [...new Set(selected.map(compactText))];

  if (rule === 'single') return correct.length === 1 && chosen.length === 1 && chosen[0] === correct[0];
  if (rule === 'any') return chosen.length === 1 && correct.includes(chosen[0]);
  if (rule === 'exact') return chosen.length === correct.length && chosen.every(x => correct.includes(x));
  return null;
}

function inferChoiceItems(rows, m) {
  return getChoiceItemsForMaster(m);
}

function readQuestionMasterWorkbook(wb, sourceLabel) {
  resetMasterData();
  const sel = selectConfiguredQuestionMasterSheet(wb);
  applyMaintenanceTabVisibility();
  readChoiceMasterSheet(wb);
  readAnswerTypeMasterSheet(wb);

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
      area: cleanText(getCellValue(row, ['領域', 'カテゴリ', '分野'])),
      aspect: cleanText(getCellValue(row, ['観点'])),
      questionType: cleanText(getCellValue(row, ['問題形式'])),
      scoringType: cleanText(getCellValue(row, ['採点形式'])),
      scoringRule: normalizeScoringRule(getCellValue(row, ['採点ルール'])),
      csvItemKey: cleanText(getCellValue(row, ['CSV項目キー', 'CSVキー'])),
      csvItemOccurrence: Math.max(1, parseInt(compactText(getCellValue(row, ['CSV項目出現順'])) || '1', 10) || 1),
      responseKey: cleanText(getCellValue(row, ['RESPONSEキー', 'レスポンスキー'])) || 'RESPONSE',
      aggregationUnit: normalizeAggregationUnit(getCellValue(row, ['集計単位'])),
      maxScore: parseNumber(getCellValue(row, ['満点']), 1)
    };

    questionMasterList.push(m);
    masterStats.total++;
    m.enabled ? masterStats.enabled++ : masterStats.excluded++;
    if (!m.csvItemKey) masterStats.missingCsvKey++;

    if (isScoreTargetMaster(m)) {
      masterStats.scoreTargets++;
      questionMasterMap[m.questionId] = m;
      areaMap[m.questionId] = m.area;
    } else if (m.enabled && normalizeAggregationUnit(m.aggregationUnit) === '解答欄表示のみ') {
      masterStats.displayOnly++;
    }

    if (masterStats.samples.length < 12) masterStats.samples.push(m);
  });

  questionMasterList.sort((a, b) => a.order - b.order);
  scoreMasters = questionMasterList.filter(isScoreTargetMaster).sort((a, b) => a.order - b.order);
  questionList = scoreMasters.map(x => x.questionId);
  overallMaxScore = scoreMasters.reduce((s, m) => s + parseNumber(m.maxScore, 1), 0);

  readPrefDataSheet(wb, masterConfig.targetPrefSheet);
  computeCsvHeaderMatchStats();
  updateMasterPanel();
  updatePrefPanel();
  updateDashboard();
}

function normalizePrefItem(v) {
  const t = compactText(v).toLowerCase();
  if (['参加人数', '回答者数', '人数', '母数', 'n'].includes(t)) return 'participantCount';
  if (['平均点', '合計得点平均', '平均'].includes(t)) return 'averageScore';
  if (['平均正答率', '全体平均正答率', 'averageRate'].includes(t)) return 'averageRate';
  if (['最高点', '最大値', '合計得点最大値'].includes(t)) return 'maxScore';
  if (['最低点', '最小値', '合計得点最小値'].includes(t)) return 'minScore';
  if (['q1', '第1四分位', '第一四分位'].includes(t)) return 'q1';
  if (['中央値', 'median', 'q2'].includes(t)) return 'median';
  if (['q3', '第3四分位', '第三四分位'].includes(t)) return 'q3';
  if (['満点', '合計得点満点'].includes(t)) return 'fullScore';
  return cleanText(v);
}

function readPrefDataSheet(wb, preferredSheetName) {
  let sheetName = '';
  let sh = null;

  if (masterConfig && masterConfig.hasSettings) {
    sheetName = cleanText(preferredSheetName);
    if (!sheetName) {
      masterConfig.issues.push('設定シートに対象県データシート名が設定されていません。');
    } else {
      sh = wb.Sheets[sheetName];
      if (!sh) {
        masterConfig.issues.push(
          `設定シートで指定された県データシート「${sheetName}」が見つかりません。新形式共通マスタでは旧形式県データへの自動フォールバックは行いません。`
        );
      }
    }
  } else {
    if (preferredSheetName) {
      sheetName = cleanText(preferredSheetName);
      sh = sheetName ? wb.Sheets[sheetName] : null;
    }
    if (!sh) {
      const fb = (masterConfig && masterConfig.fallbackPrefSheet) || '県データ';
      if (wb.Sheets[fb]) {
        sh = wb.Sheets[fb];
        sheetName = fb;
      } else if (wb.Sheets['県データ']) {
        sh = wb.Sheets['県データ'];
        sheetName = '県データ';
      } else if (wb.Sheets['全県データ']) {
        sh = wb.Sheets['全県データ'];
        sheetName = '全県データ';
      }
    }
  }

  prefStats.sourceSheet = sheetName;
  if (masterConfig) masterConfig.selectedPrefSheet = sheetName;
  if (!sh) {
    prefStats.loaded = false;
    updateDashboardTitle();
    return;
  }

  XLSX.utils.sheet_to_json(sh, { defval: '' }).forEach(row => {
    const type = compactText(getCellValue(row, ['データ種別', '種別'])).toLowerCase();
    const item = cleanText(getCellValue(row, ['項目']));
    const value = getCellValue(row, ['値']);
    const count = getCellValue(row, ['人数']);
    const denom = getCellValue(row, ['母数']);

    if (['title', '表題', 'property', 'meta'].includes(type)) {
      if (masterConfig && masterConfig.hasSettings) return;
      prefStats.counts.title++;
      const key = compactText(item).toLowerCase();
      if (!key || key.includes('調査名') || key.includes('表題') || key.includes('title') || key.includes('survey')) {
        prefStats.surveyTitle = cleanText(value) || prefStats.surveyTitle;
      }
      return;
    }

    if (type === 'summary') {
      prefStats.counts.summary++;
      prefStats.summary[normalizePrefItem(item)] = cleanText(value) === '' ? parseNumber(count, null) : parseNumber(value, null);
      return;
    }

    if (type === 'question') {
      prefStats.counts.question++;
      const q = normalizeQuestionId(getCellValue(row, ['問題番号', '設問番号']));
      const area = cleanText(getCellValue(row, ['領域']));
      const rate = parseNumber(value, NaN);
      if (q) {
        prefStats.questionRates[q] = rate;
        prefStats.questionAreas[q] = area;
        if (prefStats.samples.length < 8) prefStats.samples.push({ q, area, rate });
      }
      return;
    }

    if (type === 'choice' || type === 'short_answer') {
      prefStats.counts.choice++;
      const q = normalizeQuestionId(getCellValue(row, ['問題番号', '設問番号']));
      const code = compactText(getCellValue(row, ['備考', '選択肢コード', '回答値']));
      const rate = parseNumber(value, NaN);
      if (q && code && Number.isFinite(rate)) {
        const key = q + '||' + code;
        prefStats.choiceRates[key] = rate;
        prefStats.choiceCounts[key] = parseNumber(count, NaN);
        prefStats.choiceDenoms[key] = parseNumber(denom, NaN);
      }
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

  prefStats.loaded = (
    prefStats.counts.summary +
    prefStats.counts.question +
    prefStats.counts.choice +
    prefStats.counts.scoreDist +
    prefStats.counts.title
  ) > 0;
  updateDashboardTitle();
}

/* =========================================================
   4. 解答CSVの解析・分析対象行構築・整合性チェック
   ========================================================= */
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
  const judged = judgeChoiceByMaster(row, m);
  const correct = judged === null ? getQuestionCorrectness(row, m) === '正' : judged;
  return correct ? getQuestionMaxScore(m) : 0;
}

function isCorrect(row, q) {
  const m = questionMasterMap[q];
  if (!m) return false;
  const judged = judgeChoiceByMaster(row, m);
  return judged === null ? getQuestionCorrectness(row, m) === '正' : judged;
}

function isFinalAttemptRow(row) {
  return compactText(getCellValue(row, ['最終回受検フラグ', '最終受検フラグ', '最終受験フラグ'])) === '○';
}

function chooseAnalysisRows(rows) {
  return (rows || []).filter(isFinalAttemptRow);
}

function buildAnalysisRows() {
  const source = chooseAnalysisRows(allRows);
  analysisRows = source.map(row => {
    const id = getCsvAnswerId(row);
    const code = getSchoolCodeFromAnswerId(id);
    const info = schoolCodeMap[code] || {};
    const groupInfo = studentGroupMap[id] || {};
    const responses = {};
    let reconstructedTotal = 0;
    let reconstructedMax = 0;

    questionList.forEach(q => {
      const m = questionMasterMap[q];
      const qmax = getQuestionMaxScore(m);
      const correct = isCorrect(row, q);
      const score = correct ? qmax : 0;
      reconstructedTotal += score;
      reconstructedMax += qmax;
      responses[q] = {
        score,
        maxScore: qmax,
        isCorrect: correct,
        csvIsCorrect: getQuestionCorrectness(row, m) === '正',
        correctness: getQuestionCorrectness(row, m),
        response: getQuestionResponseValue(row, m),
        scoringRule: getEffectiveScoringRule(m),
        area: m?.area || ''
      };
    });

    const csvTotal = parseNumber(getCellValue(row, ['問題の合計得点']), NaN);
    const csvMax = parseNumber(getCellValue(row, ['問題の満点']), NaN);

    return {
      raw: row,
      answerId: id,
      schoolCode: code,
      schoolInfo: info,
      office: info.office || '',
      municipality: info.municipality || '',
      schoolName: info.schoolName || '',
      group: groupInfo.group || '',
      totalScore: reconstructedTotal,
      maxScore: reconstructedMax,
      responses,
      csvTotalScore: csvTotal,
      csvMaxScore: csvMax
    };
  });

  csvStats.finalRows = source.length;
  csvStats.nonFinalRows = allRows.length - source.length;
  csvStats.analysisRows = analysisRows.length;
  updateCsvRelations();
  updateDashboard();
}
function computeCsvHeaderMatchStats() {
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
    else if (masterStats.csvHeaderMissing.length < 20) {
      masterStats.csvHeaderMissing.push(`${m.questionId}: ${m.csvItemKey}`);
    }
  });
}

function getCsvHeaderMatchLevel() {
  if (!masterStats.csvHeaderTotal) return 'none';
  const ratio = masterStats.csvHeaderMatched / masterStats.csvHeaderTotal;
  if (ratio === 1) return 'ok';
  if (ratio >= 0.8) return 'warn';
  return 'danger';
}

function showCsvHeaderMatchWarningIfNeeded() {
  const level = getCsvHeaderMatchLevel();
  if (level === 'none' || level === 'ok') return;

  const matched = masterStats.csvHeaderMatched;
  const total = masterStats.csvHeaderTotal;
  const subject = masterConfig && masterConfig.targetSubjectName ? masterConfig.targetSubjectName : '選択中の教科';
  const sample = masterStats.csvHeaderMissing.length
    ? '\n\n未一致サンプル:\n' + masterStats.csvHeaderMissing.slice(0, 8).join('\n')
    : '';
  const prefix = level === 'danger'
    ? '選択した教科と読み込んだ解答CSVが一致していない可能性が高いです。'
    : '選択した教科と読み込んだ解答CSVに一部不一致があります。';

  alert(`${prefix}\n\n対象教科：${subject}\nCSV項目一致：${matched} / ${total}${sample}\n\n対象教科または解答CSVを確認してください。`);
}

function isSingleMunicipalityScope() {
  return scopeStats && scopeStats.municipalities instanceof Set && scopeStats.municipalities.size === 1;
}

function isSingleSchoolScope() {
  if (!scopeStats || !(scopeStats.municipalities instanceof Set) || scopeStats.municipalities.size > 1) return false;
  const schoolCount = scopeStats.schools instanceof Set ? scopeStats.schools.size : 0;
  const codeCount = scopeStats.schoolCodes instanceof Set ? scopeStats.schoolCodes.size : 0;
  return schoolCount === 1 || (schoolCount === 0 && codeCount === 1);
}

function isClassUnitAvailable() {
  return !!(isRosterGroupAvailable && isRosterLoaded && scopeStats && scopeStats.groups instanceof Set && scopeStats.groups.size > 0);
}

function updateOfficeUnitAvailability() {
  const disableOffice = isSingleMunicipalityScope();
  const disableMunicipality = isSingleSchoolScope();
  const enableClass = isClassUnitAvailable();

  ['regionUnitSelect', 'compareLeftUnitSelect', 'compareRightUnitSelect', 'choiceUnitSelect', 'timeUnitSelect'].forEach(id => {
    const sel = document.getElementById(id);
    if (!sel) return;
    const officeOpt = Array.from(sel.options).find(o => o.value === 'office');
    const muniOpt = Array.from(sel.options).find(o => o.value === 'municipality');
    const classOpt = Array.from(sel.options).find(o => o.value === 'class');

    if (officeOpt) officeOpt.disabled = disableOffice;
    if (muniOpt) muniOpt.disabled = disableMunicipality;
    if (classOpt) classOpt.disabled = !enableClass;

    if (disableMunicipality && (sel.value === 'office' || sel.value === 'municipality')) {
      sel.value = (id === 'regionUnitSelect' && enableClass) ? 'class' : 'school';
    } else if (disableOffice && sel.value === 'office') {
      sel.value = 'municipality';
    } else if (!enableClass && sel.value === 'class') {
      sel.value = disableMunicipality ? 'school' : (disableOffice ? 'municipality' : 'office');
    }
  });
}

function updateCsvRelations() {
  csvStats.usedSchoolCodes = new Set();
  csvStats.matchedRows = 0;
  csvStats.unmatchedRows = 0;
  csvStats.unmatchedCodes = new Set();
  csvStats.matchedSamples = [];
  rosterGroupStats.matchedRows = 0;
  scopeStats = {
    offices: new Set(),
    municipalities: new Set(),
    schools: new Set(),
    schoolCodes: new Set(),
    groups: new Set()
  };

  analysisRows.forEach(st => {
    if (st.schoolCode) csvStats.usedSchoolCodes.add(st.schoolCode);
    if (st.group) {
      scopeStats.groups.add(st.group);
      rosterGroupStats.matchedRows++;
    }
    if (st.schoolCode && schoolCodeMap[st.schoolCode]) {
      csvStats.matchedRows++;
      if (csvStats.matchedSamples.length < 10) {
        csvStats.matchedSamples.push({ code: st.schoolCode, ...schoolCodeMap[st.schoolCode] });
      }
      scopeStats.schoolCodes.add(st.schoolCode);
      if (st.office) scopeStats.offices.add(st.office);
      if (st.municipality) scopeStats.municipalities.add(st.municipality);
      if (st.schoolName) scopeStats.schools.add(st.schoolName);
    } else {
      csvStats.unmatchedRows++;
      if (st.schoolCode) csvStats.unmatchedCodes.add(st.schoolCode);
    }
  });

  updateOfficeUnitAvailability();
  populateRegionTargetSelect();
  populateCompareTargetSelects();
  populateChoiceTargetSelect();
  renderChoiceAnalysis();
  populateTimeQuestions();
  populateTimeTargets();
  renderTimeCross();
  updateCsvPanel();
  updateScopePanel();
  updateComparePanel();
}
/* =========================================================
   5. ファイル選択・読み込み入口（CSV / 名簿 / マスタ）
   ========================================================= */
function validateInputFile(file, kind) {
  if (!file) return false;
  const n = String(file.name || '').toLowerCase();
  const ok = kind === 'csv' ? n.endsWith('.csv') : n.endsWith('.xlsx');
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
  if (!validateInputFile(file, 'csv') || !checkLibraries()) return;
  if (!isMasterLoaded) {
    alert('先に共通マスタExcelを読み込み、対象教科を選択してください。');
    return;
  }

  defaultReportsInitialized = false;
  beginFileLoading('csv', file);

  setTimeout(() => Papa.parse(file, {
    header: false,
    skipEmptyLines: true,
    complete: r => {
      try {
        const data = r.data || [];
        csvHeaders = (data[0] || []).map(v => cleanText(v));
        allRows = data.slice(1).map(c => makeCsvRowObject(csvHeaders, c));
        csvStats.rawRows = allRows.length;
        isCsvLoaded = true;
        computeCsvHeaderMatchStats();
        updateMasterPanel();
        showCsvHeaderMatchWarningIfNeeded();
        buildAnalysisRows();
        updateDashboard();
        finishFileLoading('csv', file);
      } catch (err) {
        console.error(err);
        isCsvLoaded = false;
        failFileLoading('csv');
        alert('CSVの解析・集計中にエラーが発生しました。');
      }
    },
    error: err => {
      console.error(err);
      isCsvLoaded = false;
      failFileLoading('csv');
      alert('CSVの読み込み中にエラーが発生しました。');
    }
  }), 20);
}

function processRosterFile(file) {
  if (!validateInputFile(file, 'roster') || !checkLibraries()) return;
  if (!isMasterLoaded) {
    alert('先に共通マスタExcelを読み込み、対象教科を選択してください。');
    return;
  }

  defaultReportsInitialized = false;
  beginFileLoading('roster', file);

  const reader = new FileReader();
  reader.onerror = () => {
    isRosterLoaded = false;
    failFileLoading('roster');
    alert('名簿・答案番号Excelの読み込み中にエラーが発生しました。');
  };
  reader.onload = evt => {
    try {
      const wb = XLSX.read(new Uint8Array(evt.target.result), { type: 'array', cellDates: false });
      readCodeWorkbook(wb);
      isRosterLoaded = true;
      if (allRows.length) buildAnalysisRows();
      updateDashboard();
      finishFileLoading('roster', file);
    } catch (err) {
      console.error('名簿・答案番号Excel解析エラー:', err);
      isRosterLoaded = false;
      failFileLoading('roster');
      alert('名簿・答案番号Excelの解析・画面更新中にエラーが発生しました。ファイルのシート構成を確認してください。');
    }
  };
  reader.readAsArrayBuffer(file);
}

function processMasterFile(file) {
  if (!validateInputFile(file, 'master') || !checkLibraries()) return;

  defaultReportsInitialized = false;
  beginFileLoading('master', file);

  const reader = new FileReader();
  reader.onerror = () => {
    isMasterLoaded = false;
    currentMasterWorkbook = null;
    masterConfig = createDefaultMasterConfig();
    applyMaintenanceTabVisibility();
    failFileLoading('master');
    setDependentFileInputsEnabled(false);
    alert('共通マスタExcelの読み込み中にエラーが発生しました。');
  };
  reader.onload = evt => {
    try {
      const wb = XLSX.read(new Uint8Array(evt.target.result), { type: 'array', cellDates: false });
      currentMasterWorkbook = wb;
      currentSubjectSlotOverride = '';
      isSubjectConfirmed = false;
      resetCsvDerivedStateForSubjectChange();
      readQuestionMasterWorkbook(wb, '別ファイルの共通マスタ');
      isMasterLoaded = true;
      updateSubjectSelectUI();
      if (allRows.length) buildAnalysisRows();
      updateDashboard();
      finishFileLoading('master', file);
    } catch (err) {
      console.error(err);
      isMasterLoaded = false;
      currentMasterWorkbook = null;
      masterConfig = createDefaultMasterConfig();
      applyMaintenanceTabVisibility();
      failFileLoading('master');
      setDependentFileInputsEnabled(false);
      alert('共通マスタExcelの解析・画面更新中にエラーが発生しました。\n\n' + (err && err.message ? err.message : String(err)));
    }
  };
  reader.readAsArrayBuffer(file);
}