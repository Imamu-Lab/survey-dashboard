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
    else if (key === '質問調査あり') {
      cfg.questionnaireEnabled = flagOn(value, false);
      cfg.questionEnabled = cfg.questionnaireEnabled;
    }
    else if (key === '教科1表示名') cfg.subject1Name = value;
    else if (key === '教科2表示名') cfg.subject2Name = value;
    else if (key === '教科1CSV表示名') cfg.subject1CsvLabel = value;
    else if (key === '教科2CSV表示名') cfg.subject2CsvLabel = value;
    else if (key === '質問CSV表示名') cfg.questionCsvLabel = value;
    else if (key === '教科1マスタシート' || key === '教科1問題マスタシート') cfg.subject1MasterSheet = value || cfg.subject1MasterSheet;
    else if (key === '教科2マスタシート' || key === '教科2問題マスタシート') cfg.subject2MasterSheet = value || cfg.subject2MasterSheet;
    else if (key === '質問マスタシート') cfg.questionMasterSheet = value || cfg.questionMasterSheet;
    else if (key === '選択肢マスタシート') cfg.choiceMasterSheet = value || cfg.choiceMasterSheet;
    else if (key === '解答類型マスタシート') cfg.answerTypeMasterSheet = value || cfg.answerTypeMasterSheet;
    else if (key === '教科1県データシート') cfg.subject1PrefSheet = value || cfg.subject1PrefSheet;
    else if (key === '教科2県データシート') cfg.subject2PrefSheet = value || cfg.subject2PrefSheet;
    else if (key === '質問県データシート') cfg.questionPrefSheet = value || cfg.questionPrefSheet;
    else if (key === '既定教科スロット') cfg.defaultSubjectSlot = value || cfg.defaultSubjectSlot;
    else if (key === 'メンテナンスタブ表示設定') {
      cfg.maintenanceTabVisible = isQuestionMode() ? flagOn(value, false) : (String(value).trim() === '1');
    }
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
  throw new Error('問題マスタシートが見つかりません。設定シートを確認してください。');
}

function buildConfiguredSurveyTitle() {
  if (!masterConfig || !masterConfig.hasSettings) return '';
  const base = cleanText(masterConfig.surveyName);
  if (isQuestionMode()) return base;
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
   2. 学校コード表・名簿（名簿・答案番号Excel）読み込み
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

function readRosterSheetData(wb) {
  studentGroupMap = {};
  studentInfoMap = {};
  hasStudentNames = false;
  isRosterGroupAvailable = false;
  rosterGroupStats = { totalRows: 0, matchedRows: 0, groups: new Set() };

  const sh = wb.Sheets['名簿'] || wb.Sheets['受験者名簿'];
  if (!sh) return;

  XLSX.utils.sheet_to_json(sh, { defval: '', range: 5 }).forEach(row => {
    let id = cleanText(getCellValue(row, ['児童・生徒答案番号', '答案番号', '答案No', 'ID']));
    if (!id || id.startsWith('=')) id = buildAnswerIdFromMemberRow(row);
    if (!id) return;

    const name = cleanText(getCellValue(row, ['氏名', '名前']));
    const group = cleanText(getCellValue(row, ['組', '所属グループ', 'クラス']));
    const number = cleanText(getCellValue(row, ['番号', '出席番号']));
    const grade = cleanText(getCellValue(row, ['学年']));
    const schoolCode = cleanText(getCellValue(row, ['学校コード']));

    if (group) {
      studentGroupMap[id] = { answerId: id, group };
      rosterGroupStats.totalRows++;
      rosterGroupStats.groups.add(group);
    }
    if (name) {
      studentInfoMap[id] = { answerId: id, name, group, number, grade, schoolCode };
    }
  });

  isRosterGroupAvailable = Object.keys(studentGroupMap).length > 0;
  hasStudentNames = Object.keys(studentInfoMap).length > 0;
}

function readCodeWorkbook(wb) {
  if (isQuestionMode()) {
    const hasElem = !!wb.Sheets['小学校コード一覧表'];
    const hasJunior = !!wb.Sheets['中学校コード一覧表'];
    if (!hasElem && !hasJunior) {
      throw new Error('小学校コード一覧表または中学校コード一覧表が見つかりません。Aのファイルを確認してください。');
    }
  }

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

  if (isQuestionMode() && codeStats.total === 0) {
    throw new Error('有効な6桁の学校コードを読み取れませんでした。Aのファイルを確認してください。');
  }

  readRosterSheetData(wb);

  updateCodePanel();
  updateScopePanel();
  if (isSubjectMode()) {
    updateComparePanel();
    if (typeof updateMatchCheckPanel === 'function') updateMatchCheckPanel();
  }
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
  choiceDisplayMap = {};
  choiceDisplayMapNoResp = {};
  choiceCorrectMap = {};
  choiceStats = { total: 0, withDisplay: 0, withCorrect: 0, samples: [] };

  answerTypeMasterList = [];
  answerTypeMasterMap = {};
  answerTypeStats = { total: 0, correct: 0, blank: 0, samples: [] };

  areaMap = {};
  aspectMap = {};
  aspectsList = [];
  overallAspectRates = [];
  correctAnswersMaster = {};
  answerDisplayMap = {};
  overallMaxScore = 0;

  masterStats = {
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

  prefStats = {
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
    counts: { summary: 0, question: 0, choice: 0, scoreDist: 0, questionnaire: 0, title: 0 },
    issues: [],
    samples: [],
    matchedQuestions: 0,
    missingQuestions: [],
    areaMismatches: [],
    invalidRates: []
  };
  updateDashboardTitle();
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
  choiceDisplayMap = {};
  choiceDisplayMapNoResp = {};
  choiceCorrectMap = {};
  choiceStats = { total: 0, withDisplay: 0, withCorrect: 0, samples: [] };

  let sheetName = '';
  let sh = null;
  const names = [];
  if (masterConfig && masterConfig.choiceMasterSheet) names.push(masterConfig.choiceMasterSheet);
  names.push('選択肢マスタ', '回答表示マスタ');

  for (const n of names) {
    if (n && wb.Sheets[n]) {
      sh = wb.Sheets[n];
      sheetName = n;
      break;
    }
  }
  if (masterConfig) masterConfig.selectedChoiceSheet = sheetName;
  if (!sh) return;

  XLSX.utils.sheet_to_json(sh, { defval: '' }).forEach((row, idx) => {
    const qid = normalizeQuestionId(getCellValue(row, ['問題番号', '問番号', '設問番号']));
    const csvItemKey = cleanText(getCellValue(row, ['CSV項目キー', 'CSVキー', '項目キー']));
    const csvItemOccurrence = parseNumber(getCellValue(row, ['CSV項目出現順', '項目出現順']), 1);
    const responseKey = cleanText(getCellValue(row, ['RESPONSEキー', 'レスポンスキー', '回答キー'])) || 'RESPONSE';
    const rawRespKey = cleanText(getCellValue(row, ['RESPONSEキー', 'レスポンスキー', '回答キー']));
    const code = cleanText(getCellValue(row, ['回答値', '選択肢コード', '選択肢', '解答値', '値', 'コード']));
    if (!csvItemKey && !code) return;

    const rawDisplay = cleanText(getCellValue(row, ['表示値', '表示文言', '表示', '選択肢表示', '表示名', '選択肢ラベル', '内容', '選択肢内容']));
    const label = rawDisplay || code;
    const correct = choiceFlag(getCellValue(row, ['正答フラグ', '正答', '正解', '正解フラグ', '判定']));
    const order = parseNumber(getCellValue(row, ['表示順', '選択肢順', '順序']), idx + 1);
    const note = cleanText(getCellValue(row, ['備考']));

    choiceStats.total++;
    if (rawDisplay) choiceStats.withDisplay++;
    if (correct) choiceStats.withCorrect++;

    const rec = {
      questionId: qid,
      csvItemKey,
      csvItemOccurrence,
      responseKey,
      code,
      label,
      correct,
      order,
      note,
      answerValue: code,
      displayValue: rawDisplay,
      displayOrder: order,
      isCorrect: correct
    };

    if (qid && csvItemKey && code) {
      choiceMasterList.push(rec);
      const key = choiceCompositeKey(csvItemKey, csvItemOccurrence, responseKey);
      (choiceMasterMap[key] || (choiceMasterMap[key] = [])).push(rec);
    }

    if (csvItemKey && code && rawDisplay) {
      choiceDisplayMap[makeChoiceKey(csvItemKey, csvItemOccurrence, rawRespKey, code)] = rawDisplay;
      if (rawRespKey !== responseKey) {
        choiceDisplayMap[makeChoiceKey(csvItemKey, csvItemOccurrence, responseKey, code)] = rawDisplay;
      }
      choiceDisplayMapNoResp[makeChoiceKeyNoResp(csvItemKey, csvItemOccurrence, code)] = rawDisplay;
      if (correct) {
        choiceCorrectMap[`${csvItemKey}|${csvItemOccurrence}|${rawRespKey}`] = rawDisplay;
        if (rawRespKey !== responseKey) {
          choiceCorrectMap[`${csvItemKey}|${csvItemOccurrence}|${responseKey}`] = rawDisplay;
        }
        if (!choiceCorrectMap[`${csvItemKey}|${csvItemOccurrence}|`]) {
          choiceCorrectMap[`${csvItemKey}|${csvItemOccurrence}|`] = rawDisplay;
        }
      }
    }

    if (choiceStats.samples.length < 10) choiceStats.samples.push(rec);
  });

  Object.values(choiceMasterMap).forEach(a => a.sort((x, y) => x.order - y.order));
}

function answerTypeCorrect(v) {
  return compactText(v) === '正';
}

function readAnswerTypeMasterSheet(wb) {
  answerTypeMasterList = [];
  answerTypeMasterMap = {};
  answerTypeStats = { total: 0, correct: 0, blank: 0, samples: [] };

  let sheetName = '';
  const preferred = (masterConfig && masterConfig.answerTypeMasterSheet) || '解答類型マスタ';
  let sh = null;
  if (preferred && wb.Sheets[preferred]) {
    sh = wb.Sheets[preferred];
    sheetName = preferred;
  } else if (wb.Sheets['解答類型マスタ']) {
    sh = wb.Sheets['解答類型マスタ'];
    sheetName = '解答類型マスタ';
  }
  if (masterConfig) masterConfig.selectedAnswerTypeSheet = sheetName;
  if (!sh) return;

  XLSX.utils.sheet_to_json(sh, { defval: '' }).forEach((row, idx) => {
    const csvItemKey = cleanText(getCellValue(row, ['問題識別子', 'CSV項目キー', '項目キー']));
    const code = compactText(getCellValue(row, ['解答類型番号', '類型番号', '解答値', '回答値', 'コード']));
    if (!csvItemKey || !code) return;
    if (!/^\d+$/.test(code)) return;

    const displayClass = cleanText(getCellValue(row, ['表示区分', '区分']));
    const isBlank = code === '0' || displayClass.includes('無解答') || displayClass.includes('無回答');
    const customLabel = cleanText(getCellValue(row, ['表示値', '表示文言', '類型名', '内容']));
    const label = isBlank ? '無解答' : (customLabel || ('類型' + code));

    const rec = {
      csvItemKey,
      code,
      label,
      correct: answerTypeCorrect(getCellValue(row, ['正誤', '判定'])),
      order: parseNumber(getCellValue(row, ['表示順', '順序']), idx + 1),
      isAnswerType: true,
      isBlank
    };
    answerTypeMasterList.push(rec);
    (answerTypeMasterMap[csvItemKey] || (answerTypeMasterMap[csvItemKey] = [])).push(rec);
    answerTypeStats.total++;
    if (rec.correct) answerTypeStats.correct++;
    if (rec.isBlank) answerTypeStats.blank++;
    if (answerTypeStats.samples.length < 10) answerTypeStats.samples.push(rec);
  });

  Object.values(answerTypeMasterMap).forEach(a => a.sort((x, y) => x.order - y.order));
}

function getAnswerTypeItemsForMaster(m) {
  if (!m) return [];
  return (answerTypeMasterMap[cleanText(m.csvItemKey)] || []).map(x => ({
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

function getQuestionMaster(q) {
  return questionMasterMap[q] || null;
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
  if (isQuestionMode() && typeof readQuestionSurveyMasterWorkbook === 'function') {
    return readQuestionSurveyMasterWorkbook(wb, sourceLabel);
  }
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
      subject: cleanText(getCellValue(row, ['教科'])),
      area: cleanText(getCellValue(row, ['領域', 'カテゴリ', '分野'])),
      aspect: cleanText(getCellValue(row, ['観点', '評価の観点'])),
      questionType: cleanText(getCellValue(row, ['問題形式'])),
      scoringType: cleanText(getCellValue(row, ['採点形式'])),
      scoringRule: normalizeScoringRule(getCellValue(row, ['採点ルール'])),
      csvType: normalizeCsvType(getCellValue(row, ['CSV種別'])),
      csvItemKey: cleanText(getCellValue(row, ['CSV項目キー', 'CSVキー'])),
      csvItemOccurrence: Math.max(1, parseInt(compactText(getCellValue(row, ['CSV項目出現順'])) || '1', 10) || 1),
      responseKey: cleanText(getCellValue(row, ['RESPONSEキー', 'レスポンスキー'])) || 'RESPONSE',
      responseNumber: cleanText(getCellValue(row, ['RESPONSE番号'])),
      aggregationUnit: normalizeAggregationUnit(getCellValue(row, ['集計単位'])),
      maxScore: parseNumber(getCellValue(row, ['満点']), 1),
      correctAnswer: getCellValue(row, ['正答', '正解', '答え', '解答']),
      showCorrectAnswer: flagOn(getCellValue(row, ['正答表示', '表示', '正答を表示']), false),
      answerLabel: cleanText(getCellValue(row, ['解答欄表示名']))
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
  scoreMasters = questionMasterList.filter(isScoreTargetMaster).sort((a, b) => a.order - b.order);
  questionList = scoreMasters.map(x => x.questionId);
  aspectsList = [...new Set(scoreMasters.map(q => q.aspect).filter(Boolean))];
  areasList = [...new Set(scoreMasters.map(q => q.area).filter(Boolean))];
  overallMaxScore = scoreMasters.reduce((s, m) => s + parseNumber(m.maxScore, 1), 0);

  readPrefDataSheet(wb, masterConfig.targetPrefSheet);
  computeCsvHeaderMatchStats();
  updateMasterPanel();
  updatePrefPanel();
  updateDashboard();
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
    const targetCode = cleanText(getCellValue(row, ['対象コード']));
    if (targetCode && targetCode !== 'pref') return;
    const targetName = cleanText(getCellValue(row, ['対象名']));
    if (targetName) prefStats.targetName = targetName;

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
        if (!Number.isFinite(rate) || rate < 0 || rate > 100) {
          prefStats.invalidRates.push(`${q}: ${cleanText(value)}`);
        }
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
  checkPrefQuestionConsistency();
  updateDashboardTitle();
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

function getRawAnswerText(row, q) {
  const m = getQuestionMaster(q);
  return m ? getQuestionResponseValue(row, m) : '';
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

function getAnswerType(row, q, precomputedCorrect = null) {
  const m = getQuestionMaster(q);
  if (!m) return 0;
  const correct = precomputedCorrect === null ? isCorrect(row, q) : precomputedCorrect;
  if (correct) return 1;

  const typ = compactText(getQuestionCsvValue(row, m, '解答類型'));
  const raw = compactText(getQuestionResponseValue(row, m));
  const cor = getQuestionCorrectness(row, m);

  if (typ === '0' || (!raw && !typ)) return 0;
  if (typ) {
    const item = getAnswerTypeItemsForMaster(m).find(x => compactText(x.code) === typ);
    if (item && item.isBlank) return 0;
    const n = parseInt(typ, 10);
    if (Number.isFinite(n) && n !== 0) return n;
  }
  if (!raw && cor !== '誤') return 0;
  return 2;
}

function isFinalAttemptRow(row) {
  return compactText(getCellValue(row, ['最終回受検フラグ', '最終受検フラグ', '最終受験フラグ'])) === '○';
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

function reconcileCsvWithMembers(targetRows) {
  const rows = targetRows || chooseAnalysisRows(allRows);
  matchStats = {
    csvCount: rows.length,
    memberCount: Object.keys(studentInfoMap).length,
    matchedCount: 0,
    unmatchedCount: 0,
    unmatchedIds: [],
    matchedSamples: []
  };
  rows.forEach(row => {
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
  if (typeof updateMatchCheckPanel === 'function') updateMatchCheckPanel();
}

function buildAnalysisRows() {
  if (isQuestionMode() && typeof buildQuestionAnalysisRows === 'function') {
    return buildQuestionAnalysisRows();
  }
  const source = chooseAnalysisRows(allRows);
  analysisRows = source.map(row => {
    const id = getCsvAnswerId(row);
    const code = getSchoolCodeFromAnswerId(id);
    const info = schoolCodeMap[code] || {};
    const groupInfo = studentGroupMap[id] || {};
    const student = studentInfoMap[id] || {};
    const responses = {};
    let reconstructedTotal = 0;
    let reconstructedMax = 0;

    questionList.forEach(q => {
      const m = questionMasterMap[q];
      const qmax = getQuestionMaxScore(m);
      const correct = isCorrect(row, q);
      const score = correct ? qmax : 0;
      const typ = getAnswerType(row, q, correct);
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
        csvIsCorrect: getQuestionCorrectness(row, m) === '正',
        correctness: getQuestionCorrectness(row, m),
        response: getQuestionResponseValue(row, m),
        scoringRule: getEffectiveScoringRule(m),
        area: m?.area || '',
        aspect: m?.aspect || ''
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
      name: student.name || `番号:${id}`,
      group: student.group || groupInfo.group || '',
      number: student.number || '',
      grade: student.grade || '',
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

  reconcileCsvWithMembers(source);
  normalizedStats = {
    rawRows: allRows.length,
    finalRows: source.length,
    nonFinalRows: allRows.length - source.length,
    analysisRows: analysisRows.length,
    samples: analysisRows.slice(0, 5),
    scoreDiagnostics: calculateScoreDiagnostics(analysisRows)
  };
  if (typeof updateNormalizedPanel === 'function') updateNormalizedPanel();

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

function applyRoleUnitVisibility() {
  if (isQuestionMode() && typeof updateQuestionOfficeUnitAvailability === 'function') {
    return updateQuestionOfficeUnitAvailability();
  }
  const schoolRole = isSchoolRole();
  const enableClass = schoolRole && isClassUnitAvailable();
  const disableOffice = schoolRole || isSingleMunicipalityScope();
  const disableMunicipality = schoolRole || isSingleSchoolScope();

  ['regionUnitSelect', 'compareLeftUnitSelect', 'compareRightUnitSelect', 'choiceUnitSelect', 'timeUnitSelect'].forEach(id => {
    const sel = document.getElementById(id);
    if (!sel) return;
    const officeOpt = Array.from(sel.options).find(o => o.value === 'office');
    const muniOpt = Array.from(sel.options).find(o => o.value === 'municipality');
    const schoolOpt = Array.from(sel.options).find(o => o.value === 'school');
    const classOpt = Array.from(sel.options).find(o => o.value === 'class');

    if (officeOpt) {
      officeOpt.hidden = schoolRole;
      officeOpt.disabled = disableOffice;
    }
    if (muniOpt) {
      muniOpt.hidden = schoolRole;
      muniOpt.disabled = disableMunicipality;
    }
    if (schoolOpt) {
      schoolOpt.hidden = false;
      schoolOpt.disabled = false;
    }
    if (classOpt) {
      classOpt.hidden = !schoolRole;
      classOpt.disabled = !enableClass;
    }

    if (schoolRole) {
      if (sel.value === 'office' || sel.value === 'municipality') {
        sel.value = (id === 'regionUnitSelect' && enableClass) ? 'class' : 'school';
      } else if (!enableClass && sel.value === 'class') {
        sel.value = 'school';
      }
    } else {
      if (sel.value === 'class') {
        sel.value = disableMunicipality ? 'school' : (disableOffice ? 'municipality' : 'office');
      } else if (disableMunicipality && (sel.value === 'office' || sel.value === 'municipality')) {
        sel.value = 'school';
      } else if (disableOffice && sel.value === 'office') {
        sel.value = 'municipality';
      }
    }
  });
}

function updateOfficeUnitAvailability() {
  applyRoleUnitVisibility();
}

function updateCsvRelations() {
  if (isQuestionMode() && typeof updateQuestionCsvRelations === 'function') {
    return updateQuestionCsvRelations();
  }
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
  if (typeof guardDemoModeBeforeFileLoad === 'function' && !guardDemoModeBeforeFileLoad('csv', file)) return;
  if (isQuestionMode() && typeof processQuestionCsvFile === 'function') {
    return processQuestionCsvFile(file);
  }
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
  if (typeof guardDemoModeBeforeFileLoad === 'function' && !guardDemoModeBeforeFileLoad('roster', file)) return;
  if (isQuestionMode() && typeof processQuestionRosterFile === 'function') {
    return processQuestionRosterFile(file);
  }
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
  if (typeof guardDemoModeBeforeFileLoad === 'function' && !guardDemoModeBeforeFileLoad('master', file)) return;
  if (isQuestionMode() && typeof processQuestionMasterFile === 'function') {
    return processQuestionMasterFile(file);
  }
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