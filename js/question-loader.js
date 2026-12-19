/* =========================================================
   1. 質問調査用 共通マスタ（設定・質問・選択肢・県・教科1/2）読み込み
   ========================================================= */
function readQuestionSettingsSheet(wb) {
  const sh = wb.Sheets['設定'];
  const cfg = createDefaultMasterConfig();
  cfg.questionEnabled = null;
  cfg.maintenanceTabVisible = true;
  cfg.subjectCount = 2;
  cfg.subject1DisplayName = '';
  cfg.subject2DisplayName = '';
  cfg.subject1CsvDisplayName = '';
  cfg.subject2CsvDisplayName = '';
  if (!sh) return cfg;

  cfg.hasSettings = true;
  XLSX.utils.sheet_to_json(sh, { header: 1, defval: '' }).forEach(row => {
    const key = compactText(row[0]);
    const val = cleanText(row[1]);
    if (!key) return;

    if (key.includes('質問調査あり')) {
      cfg.questionEnabled = flagOn(val, false);
      cfg.questionnaireEnabled = cfg.questionEnabled;
    } else if (key.includes('質問マスタシート')) {
      cfg.questionMasterSheet = val || cfg.questionMasterSheet;
    } else if (key.includes('質問県データシート')) {
      cfg.questionPrefSheet = val || cfg.questionPrefSheet;
    } else if (key.includes('選択肢マスタシート')) {
      cfg.choiceMasterSheet = val || cfg.choiceMasterSheet;
    } else if (key.includes('旧形式問題マスタシート')) {
      cfg.fallbackMasterSheet = val || cfg.fallbackMasterSheet;
    } else if (key.includes('旧形式県データシート')) {
      cfg.fallbackPrefSheet = val || cfg.fallbackPrefSheet;
    } else if (key.includes('メンテナンスタブ表示設定')) {
      cfg.maintenanceTabVisible = flagOn(val, false);
    } else if (key.includes('実施教科数')) {
      cfg.subjectCount = Math.max(0, Math.min(2, Number(val) || 2));
    } else if (key.includes('教科1表示名')) {
      cfg.subject1DisplayName = val;
      cfg.subject1Name = val;
    } else if (key.includes('教科2表示名')) {
      cfg.subject2DisplayName = val;
      cfg.subject2Name = val;
    } else if (key.includes('教科1CSV表示名')) {
      cfg.subject1CsvDisplayName = val;
      cfg.subject1CsvLabel = val;
    } else if (key.includes('教科2CSV表示名')) {
      cfg.subject2CsvDisplayName = val;
      cfg.subject2CsvLabel = val;
    } else if (key.includes('教科1問題マスタシート')) {
      cfg.subject1MasterSheet = val || cfg.subject1MasterSheet;
    } else if (key.includes('教科2問題マスタシート')) {
      cfg.subject2MasterSheet = val || cfg.subject2MasterSheet;
    } else if (key === '調査名') {
      cfg.surveyName = val;
    }
  });
  return cfg;
}

function resetQuestionSurveyMasterState() {
  questionItems = [];
  questionItemMap = {};
  questionChoiceMeta = {};
  resetMasterData();
}

function readQuestionChoiceMasterSheet(wb, sheetName) {
  questionChoiceMeta = {};
  const sh = wb.Sheets[sheetName] || wb.Sheets['選択肢マスタ'];
  if (!sh) return;
  const rows = XLSX.utils.sheet_to_json(sh, { defval: '' });
  rows.forEach(row => {
    const qid = normalizeQuestionId(getCellValue(row, ['問題番号', '問番号', '設問番号']), 'S');
    if (!qid) return;
    const ans = cleanText(getCellValue(row, ['回答値', '選択肢', '回答']));
    const display = cleanText(getCellValue(row, ['表示値', '表示名', '選択肢表示']));
    const responseKey = cleanText(getCellValue(row, ['RESPONSEキー', 'レスポンスキー']));
    const order = parseNumber(getCellValue(row, ['表示順', '順番']), 9999);
    if (!questionChoiceMeta[qid]) {
      questionChoiceMeta[qid] = { prompt: '', choices: {}, order: {} };
    }
    const lower = ans.toLowerCase();
    const isPrompt = lower === 'prompt' || lower.includes('prompt') || responseKey.toUpperCase().startsWith('PROMPT');
    if (isPrompt) {
      if (display) questionChoiceMeta[qid].prompt = display;
      return;
    }
    if (ans) {
      questionChoiceMeta[qid].choices[ans] = display || ans;
      questionChoiceMeta[qid].order[ans] = order;
    }
  });
}

function getQuestionPrompt(qid) {
  return questionChoiceMeta[qid]?.prompt || '';
}

function getQuestionChoiceDisplay(qid, value) {
  const meta = questionChoiceMeta[qid];
  return meta && meta.choices[value] ? meta.choices[value] : value;
}

function sortChoicesForQuestion(qid, choices) {
  const meta = questionChoiceMeta[qid];
  return [...choices].sort((a, b) => {
    const oa = meta?.order?.[a] ?? 9999;
    const ob = meta?.order?.[b] ?? 9999;
    if (oa !== ob) return oa - ob;
    return String(a).localeCompare(String(b), 'ja', { numeric: true });
  });
}

function shortChoiceLabel(qid, value, maxLen = 4) {
  const label = getQuestionChoiceDisplay(qid, value) || value;
  const chars = Array.from(String(label).replace(/\s+/g, ''));
  return chars.length > maxLen ? chars.slice(0, maxLen).join('') + '…' : chars.join('');
}

function wrapTextForSubtitle(text, maxLen = 42, maxLines = 2) {
  const chars = Array.from(cleanText(text));
  if (!chars.length) return '';
  const lines = [];
  for (let i = 0; i < chars.length && lines.length < maxLines; i += maxLen) {
    lines.push(chars.slice(i, i + maxLen).join(''));
  }
  if (chars.length > maxLen * maxLines) {
    lines[lines.length - 1] = lines[lines.length - 1] + '…';
  }
  return lines;
}

function resetSubjectMasterData() {
  subjectMasterConfig = { subjectCount: 2, subjects: [] };
  subjectMasters = { subject1: null, subject2: null };
  subjectMasterStats = { loaded: 0, warnings: [] };
}

function readFixedSubjectMasters(wb, cfg) {
  resetSubjectMasterData();
  const specs = [
    {
      id: 'subject1',
      index: 1,
      displayName: cfg.subject1DisplayName || '',
      csvDisplayName: cfg.subject1CsvDisplayName || cfg.subject1DisplayName || '',
      sheetName: cfg.subject1MasterSheet || '問題マスタ_教科1'
    },
    {
      id: 'subject2',
      index: 2,
      displayName: cfg.subject2DisplayName || '',
      csvDisplayName: cfg.subject2CsvDisplayName || cfg.subject2DisplayName || '',
      sheetName: cfg.subject2MasterSheet || '問題マスタ_教科2'
    }
  ];
  subjectMasterConfig = { subjectCount: 2, subjects: specs };

  specs.forEach(spec => {
    const sh = wb.Sheets[spec.sheetName];
    if (!sh) {
      subjectMasterStats.warnings.push(`${spec.sheetName}が見つかりません。`);
      subjectMasters[spec.id] = {
        ...spec,
        loaded: false,
        items: [],
        stats: { total: 0, enabled: 0, maxScore: 0, csvKeys: 0, responseKeys: 0, warnings: 1 }
      };
      return;
    }

    const rows = XLSX.utils.sheet_to_json(sh, { defval: '' });
    const items = [];
    rows.forEach((row, idx) => {
      const qid = normalizeQuestionId(getCellValue(row, ['問題番号', '問番号', '設問番号']), 'S');
      if (!qid) return;
      const enabled = flagOn(getCellValue(row, ['分析対象']), true);
      const displayName = cleanText(getCellValue(row, ['表示名'])) || qid;
      const subject = cleanText(getCellValue(row, ['教科']));
      const csvItemKey = cleanText(getCellValue(row, ['CSV項目キー']));
      const csvItemOccurrence = Math.max(1, parseInt(cleanText(getCellValue(row, ['CSV項目出現順'])), 10) || 1);
      const responseKey = cleanText(getCellValue(row, ['RESPONSEキー'])) || 'RESPONSE';
      const responseNumber = Math.max(1, parseInt(cleanText(getCellValue(row, ['RESPONSE番号'])), 10) || 1);
      const questionType = cleanText(getCellValue(row, ['問題形式']));
      const scoringType = cleanText(getCellValue(row, ['採点形式']));
      const scoringRule = cleanText(getCellValue(row, ['採点ルール']));
      const maxScore = parseNumber(getCellValue(row, ['配点', '満点', '最大得点']), enabled ? 1 : 0);

      items.push({
        order: parseNumber(getCellValue(row, ['表示順']), idx + 1),
        enabled,
        questionId: qid,
        displayName,
        subject,
        csvItemKey,
        csvItemOccurrence,
        responseKey,
        responseNumber,
        questionType,
        scoringType,
        scoringRule,
        maxScore: Number.isFinite(maxScore) ? maxScore : (enabled ? 1 : 0),
        raw: row
      });
    });

    items.sort((a, b) => a.order - b.order);
    const active = items.filter(x => x.enabled);
    const subjects = [...new Set(active.map(x => x.subject).filter(Boolean))];
    const warnings = [];
    if (!spec.displayName) warnings.push('設定シートの表示名が未設定です。');
    if (subjects.length && spec.displayName && !subjects.includes(spec.displayName)) {
      warnings.push(`設定の教科名「${spec.displayName}」と問題マスタの教科「${subjects.join('、')}」が一致しません。`);
    }
    const stats = {
      total: items.length,
      enabled: active.length,
      maxScore: active.reduce((n, x) => n + x.maxScore, 0),
      csvKeys: active.filter(x => x.csvItemKey).length,
      responseKeys: active.filter(x => x.responseKey).length,
      warnings: warnings.length
    };
    subjectMasters[spec.id] = {
      ...spec,
      loaded: true,
      items,
      activeItems: active,
      questionMap: Object.fromEntries(active.map(x => [x.questionId, x])),
      stats,
      warnings
    };
    subjectMasterStats.loaded++;
    subjectMasterStats.warnings.push(...warnings.map(x => `${spec.displayName || spec.sheetName}: ${x}`));
  });
}

function subjectMasterMaintenanceHtml() {
  const cards = subjectMasterConfig.subjects.map(spec => {
    const sm = subjectMasters[spec.id];
    const st = sm && sm.stats ? sm.stats : { total: 0, enabled: 0, maxScore: 0, csvKeys: 0, responseKeys: 0, warnings: 1 };
    return `<div class="small-note" style="margin-top:8px"><strong>教科${spec.index}：${escapeHtml(spec.displayName || '名称未設定')}</strong><br>CSV表示名：${escapeHtml(spec.csvDisplayName || '-')} / シート：${escapeHtml(spec.sheetName)}<br>総行数：${st.total} / 分析対象：${st.enabled} / 配点合計：${st.maxScore} / CSVキー：${st.csvKeys} / RESPONSEキー：${st.responseKeys} / 警告：${st.warnings}</div>`;
  }).join('');
  const warn = subjectMasterStats.warnings.length
    ? `<div class="small-note" style="margin-top:8px;color:#9a4d00"><strong>教科マスタ警告</strong><br>${subjectMasterStats.warnings.map(escapeHtml).join('<br>')}</div>`
    : '';
  return `<div style="margin-top:16px"><strong>教科問題マスタ（クロス分析準備）</strong><br>読込済み教科：${subjectMasterStats.loaded} / 2${cards}${warn}</div>`;
}

function readQuestionPrefDataSheet(wb, sheetName) {
  const sh = wb.Sheets[sheetName] || (!masterConfig.hasSettings ? (wb.Sheets['県データ'] || wb.Sheets['全県データ']) : null);
  if (!sh) {
    updateDashboardTitle();
    return;
  }
  prefStats.prefSheetName = sheetName;
  XLSX.utils.sheet_to_json(sh, { defval: '' }).forEach(row => {
    const type = compactText(getCellValue(row, ['データ種別', '種別'])).toLowerCase();
    const item = cleanText(getCellValue(row, ['項目']));
    const value = getCellValue(row, ['値']);
    const count = getCellValue(row, ['人数']);
    const denom = getCellValue(row, ['母数']);

    if (type === 'summary') {
      const n = parseNumber(value, NaN);
      const c = parseNumber(count, NaN);
      const v = Number.isFinite(n) ? n : (Number.isFinite(c) ? c : NaN);
      if (item.includes('参加人数') || item.includes('回答者数')) {
        prefStats.participantCount = Number.isFinite(v) ? v : prefStats.participantCount;
      }
      return;
    }

    if (['title', '表題', 'property', 'meta'].includes(type)) {
      prefStats.counts.title++;
      const key = compactText(item).toLowerCase();
      if (!key || key.includes('調査名') || key.includes('表題') || key.includes('title') || key.includes('survey')) {
        prefStats.surveyTitle = cleanText(value) || cleanText(count) || cleanText(denom) || prefStats.surveyTitle;
      }
      return;
    }

    if (type === 'questionnaire_dist' || type === 'questionnaire') {
      prefStats.counts.questionnaire++;
      const q = normalizeQuestionId(getCellValue(row, ['問題番号', '設問番号']), 'S');
      const ans = cleanText(getCellValue(row, ['得点帯下限', '回答値', '選択肢', '回答']));
      const itemType = normalizeItemType(getCellValue(row, ['得点帯上限', '質問項目種別', '項目種別']));
      const c = parseNumber(count, NaN);
      const d0 = parseNumber(denom, NaN);
      const d = Number.isFinite(d0) ? d0 : prefStats.participantCount;
      if (q && ans) {
        if (!prefStats.questionnaireDist[q]) prefStats.questionnaireDist[q] = {};
        prefStats.questionnaireDist[q][ans] = {
          count: Number.isFinite(c) ? c : null,
          denom: Number.isFinite(d) ? d : null,
          item,
          itemType,
          area: cleanText(getCellValue(row, ['領域'])),
          note: cleanText(getCellValue(row, ['備考']))
        };
        if (prefStats.samples.length < 8) {
          prefStats.samples.push({ q, ans, count: c, denom: d });
        }
      }
    }
  });

  prefStats.loaded = (prefStats.counts.questionnaire + prefStats.counts.title + (prefStats.participantCount ? 1 : 0)) > 0;
  updateDashboardTitle();
}

function readQuestionSurveyMasterWorkbook(wb, sourceLabel) {
  resetQuestionSurveyMasterState();
  masterSource = sourceLabel;
  masterConfig = readQuestionSettingsSheet(wb);
  readFixedSubjectMasters(wb, masterConfig);

  if (masterConfig.hasSettings) {
    if (masterConfig.surveyName) prefStats.surveyTitle = masterConfig.surveyName;
    if (masterConfig.questionEnabled !== true) {
      throw new Error('設定シートで「質問調査あり」が1になっていません。質問調査版ダッシュボードでは「質問調査あり=1」の共通マスタを使用してください。');
    }
  }

  const sheetName = masterConfig.hasSettings ? masterConfig.questionMasterSheet : masterConfig.fallbackMasterSheet;
  const sh = wb.Sheets[sheetName];
  if (!sh) throw new Error('質問マスタシートが見つかりません：' + sheetName);
  masterSource = sourceLabel + ' / ' + sheetName;

  XLSX.utils.sheet_to_json(sh, { defval: '' }).forEach((row, idx) => {
    const qid = normalizeQuestionId(getCellValue(row, ['問題番号', '問番号', '設問番号']), 'S');
    if (!qid) return;
    masterStats.total++;

    const enabled = flagOn(getCellValue(row, ['分析対象']), true);
    const csvType = normalizeCsvType(getCellValue(row, ['CSV種別']));
    const unit = normalizeAggregationUnit(getCellValue(row, ['集計単位']));
    if (!enabled) {
      masterStats.excluded++;
      return;
    }
    masterStats.enabled++;
    if (csvType && csvType !== '質問') return;
    if (unit !== '質問項目') return;

    const itemType = normalizeItemType(getCellValue(row, ['質問項目種別']));
    const m = {
      order: parseNumber(getCellValue(row, ['表示順']), idx + 1),
      questionId: qid,
      displayName: cleanText(getCellValue(row, ['表示名', '問題名'])) || qid,
      subject: cleanText(getCellValue(row, ['教科'])),
      area: cleanText(getCellValue(row, ['領域', 'カテゴリ', '分野', '質問カテゴリ'])) || cleanText(getCellValue(row, ['質問カテゴリ'])) || '質問',
      csvType: '質問',
      aggregationUnit: unit,
      csvItemKey: cleanText(getCellValue(row, ['CSV項目キー', 'CSVキー'])),
      csvItemOccurrence: Math.max(1, parseInt(compactText(getCellValue(row, ['CSV項目出現順'])) || '1', 10) || 1),
      responseKey: cleanText(getCellValue(row, ['RESPONSEキー', 'レスポンスキー'])) || 'RESPONSE',
      responseNumber: cleanText(getCellValue(row, ['RESPONSE番号'])),
      questionItemType: itemType,
      questionCategory: cleanText(getCellValue(row, ['質問カテゴリ']))
    };

    if (!m.csvItemKey) masterStats.missingCsvKey++;
    questionItems.push(m);
    questionItemMap[m.questionId] = m;
    masterStats.questionItems++;

    if (itemType === '単一選択') masterStats.single++;
    else if (itemType === '複数選択') masterStats.multi++;
    else if (itemType === '自由記述') masterStats.free++;
    if (masterStats.samples.length < 12) masterStats.samples.push(m);
  });

  questionItems.sort((a, b) => a.order - b.order);
  readQuestionPrefDataSheet(wb, masterConfig.hasSettings ? masterConfig.questionPrefSheet : masterConfig.fallbackPrefSheet);
  readQuestionChoiceMasterSheet(wb, masterConfig.choiceMasterSheet || '選択肢マスタ');
  populateQuestionSelects();
  updateMasterPanel();
  updatePrefPanel();
  updateDashboard();
  if (typeof onQuestionMasterLoaded === 'function') onQuestionMasterLoaded();
}

/* =========================================================
   2. 質問調査CSVの解析・重複検証・集計ロジック
   ========================================================= */
function parseQuestionChoices(raw) {
  const t = cleanText(raw);
  if (!t) return [];
  const found = [...t.matchAll(/choice_\d+/g)].map(x => x[0]);
  if (found.length) return [...new Set(found)];
  return t.split(/[;；,、\n]+/).map(x => cleanText(x).replace(/^[\[\]'\"]+|[\]\'\"]+$/g, '')).filter(Boolean);
}

function getQuestionAnswer(row, m) {
  if (!row || !m) return '';
  return getOccurrenceValue(row, `${m.csvItemKey}_${m.responseKey}-解答内容`, m.csvItemOccurrence || 1);
}

function isInitialAttemptRow(row) {
  return compactText(getCellValue(row, ['初回受検フラグ'])) === '○';
}

function isQuestionFinalAttemptRow(row) {
  const v = compactText(getCellValue(row, ['最終回受検フラグ', '最終受検フラグ', '最終受験フラグ']));
  return v === '○' || v === '〇';
}

function chooseQuestionAnalysisRows(rows) {
  const list = rows || [];
  return hasNormalizedHeader(['最終回受検フラグ', '最終受検フラグ', '最終受験フラグ'])
    ? list.filter(isQuestionFinalAttemptRow)
    : list.filter(isInitialAttemptRow);
}

function validateFinalAttemptDuplicates(rows) {
  const list = rows || [];
  const hasFinal = hasNormalizedHeader(['最終回受検フラグ', '最終受検フラグ', '最終受験フラグ']);
  const hasInitial = hasNormalizedHeader(['初回受検フラグ']);
  let selected = [];
  let mode = 'none';

  if (hasFinal) {
    selected = list.filter(isQuestionFinalAttemptRow);
    mode = 'final';
    if (!selected.length) {
      throw new Error('「最終回受検フラグ」が「○」の行を確認できません。最終回列が存在するため、初回受検フラグへは切り替えません。');
    }
  } else if (hasInitial) {
    selected = list.filter(isInitialAttemptRow);
    mode = 'initial-fallback';
    if (!selected.length) {
      throw new Error('旧形式CSVの「初回受検フラグ」が「○」の行を確認できません。');
    }
  } else {
    throw new Error('「最終回受検フラグ」または旧形式互換用の「初回受検フラグ」列が必要です。');
  }

  const map = new Map();
  let empty = 0;
  selected.forEach(r => {
    const id = cleanText(getCsvAnswerId(r));
    if (!id) {
      empty++;
      return;
    }
    if (!map.has(id)) map.set(id, []);
    map.get(id).push(r);
  });

  const dup = [...map.entries()].filter(([, items]) => items.length > 1);
  if (dup.length) {
    console.error('採用対象行の重複答案番号', dup);
    const examples = dup.slice(0, 10).map(([id, items]) => `${id}（${items.length}行）`).join('\n');
    throw new Error(`採用対象データに重複した答案番号が${dup.length}件あります。読み込みを停止しました。\n\n例（最大10件）\n${examples}`);
  }

  csvStats.selectionMode = mode;
  csvStats.finalRows = mode === 'final' ? selected.length : 0;
  csvStats.nonFinalRows = mode === 'final' ? list.length - selected.length : 0;
  csvStats.initialRows = mode === 'initial-fallback' ? selected.length : 0;
  csvStats.nonInitialRows = mode === 'initial-fallback' ? list.length - selected.length : 0;
  csvStats.emptyAnswerIdRows = empty;
  csvStats.duplicateIds = 0;
  return selected.filter(r => cleanText(getCsvAnswerId(r)));
}

function buildQuestionAnalysisRows() {
  const source = validateFinalAttemptDuplicates(allRows);
  analysisRows = source.map(row => {
    const id = getCsvAnswerId(row);
    const code = getSchoolCodeFromAnswerId(id);
    const info = schoolCodeMap[code] || {};
    const groupInfo = studentGroupMap[id] || {};
    const student = studentInfoMap[id] || {};
    return {
      raw: row,
      answerId: id,
      schoolCode: code,
      schoolInfo: info,
      office: info.office || '',
      municipality: info.municipality || '',
      schoolName: info.schoolName || '',
      group: student.group || groupInfo.group || '',
      number: student.number || '',
      name: student.name || ''
    };
  });
  csvStats.analysisRows = analysisRows.length;
  updateCsvRelations();
  updateDashboard();
  if (typeof onQuestionAnalysisRowsBuilt === 'function') onQuestionAnalysisRowsBuilt();
}

function updateQuestionOfficeUnitAvailability() {
  const schoolRole = isSchoolRole();
  const enableClass = schoolRole && isClassUnitAvailable();
  const disableOffice = schoolRole || isSingleMunicipalityScope();
  const selectIds = ['regionUnitSelect', 'compareLeftUnitSelect', 'compareRightUnitSelect'];

  selectIds.forEach(id => {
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
      muniOpt.disabled = schoolRole;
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
        sel.value = disableOffice ? 'municipality' : 'office';
      } else if (disableOffice && sel.value === 'office') {
        sel.value = 'municipality';
      }
    }
  });
}

function updateQuestionCsvRelations() {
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

  updateQuestionOfficeUnitAvailability();
  populateRegionTargetSelect();
  populateCompareTargetSelects();
  updateCsvPanel();
  updateScopePanel();
  updateComparePanel();
}

function filterQuestionRowsByUnit(unit, target) {
  if (unit === 'pref') return null;
  if (unit === 'csv-all') return analysisRows;
  if (unit === 'office') return analysisRows.filter(st => st.office === target);
  if (unit === 'school') {
    if (isSchoolRole()) return analysisRows;
    return analysisRows.filter(st => st.schoolName === target || st.schoolCode === target);
  }
  if (unit === 'class') return analysisRows.filter(st => st.group === target);
  return analysisRows.filter(st => st.municipality === target);
}

function aggregateQuestion(rows, m) {
  const denom = rows.length;
  const counts = {};
  const samples = [];
  let answered = 0;
  let missing = 0;
  const type = m.questionItemType;

  rows.forEach(st => {
    const raw = cleanText(getQuestionAnswer(st.raw, m));
    if (!raw) {
      missing++;
      return;
    }
    answered++;
    if (type === '自由記述') {
      samples.push(raw);
      return;
    }
    const vals = type === '複数選択' ? parseQuestionChoices(raw) : parseQuestionChoices(raw).slice(0, 1);
    if (!vals.length) {
      counts[raw] = (counts[raw] || 0) + 1;
      return;
    }
    vals.forEach(v => {
      counts[v] = (counts[v] || 0) + 1;
    });
  });

  const choices = Object.keys(counts).sort((a, b) => String(a).localeCompare(String(b), 'ja', { numeric: true }));
  return {
    item: m,
    denom,
    answered,
    missing,
    counts,
    choices,
    samples,
    isFree: type === '自由記述'
  };
}

function getPrefDist(qid) {
  return prefStats.questionnaireDist[qid] || {};
}

function makePrefQuestionSummary(m) {
  const dist = getPrefDist(m.questionId);
  const counts = {};
  let denom = prefStats.participantCount || 0;
  Object.keys(dist).forEach(k => {
    const r = dist[k] || {};
    counts[k] = Number.isFinite(Number(r.count)) ? Number(r.count) : 0;
    if (!denom && r.denom) denom = Number(r.denom) || 0;
  });
  const answered = Object.values(counts).reduce((a, b) => a + Number(b || 0), 0);
  return {
    item: m,
    denom,
    answered,
    missing: denom ? Math.max(0, denom - answered) : 0,
    counts,
    choices: Object.keys(counts),
    samples: [],
    isFree: m.questionItemType === '自由記述',
    isPref: true
  };
}

function getChoiceSet(summary, includePref = true) {
  const pref = includePref ? getPrefDist(summary.item.questionId) : {};
  return sortChoicesForQuestion(summary.item.questionId, [...new Set([...(summary.choices || []), ...Object.keys(pref)])]);
}

function percent(c, d) {
  return d ? Number((c / d * 100).toFixed(1)) : 0;
}

function questionRateDenom(summary) {
  return summary?.isFree ? Number(summary.denom || 0) : Number(summary.answered || 0);
}

function getPrefQuestionAnswered(questionId) {
  const dist = getPrefDist(questionId);
  const item = questionItems.find(x => x.questionId === questionId);
  if (item?.questionItemType === '自由記述') {
    const row = dist['回答あり'] || {};
    return Number(row.denom || prefStats.participantCount || 0);
  }
  return Object.values(dist).reduce((sum, row) => sum + Number(row?.count || 0), 0);
}

function getPrefResponseRate(questionId, answerValue) {
  const row = getPrefDist(questionId)[answerValue] || {};
  const answered = getPrefQuestionAnswered(questionId);
  return row.count != null && answered ? Number((Number(row.count) / answered * 100).toFixed(1)) : null;
}

/* =========================================================
   3. 質問調査ファイル読み込み入口（CSV / 名簿 / マスタ）
   ========================================================= */
function hasNormalizedHeader(names) {
  const hs = csvHeaders.map(normalizeHeaderText);
  return names.some(n => hs.includes(normalizeHeaderText(n)));
}

function checkQuestionCsvContent() {
  const hs = csvHeaders.map(normalizeHeaderText);
  const missing = [];
  let matched = 0;
  let total = 0;

  questionItems.forEach(m => {
    if (!m.csvItemKey) return;
    total++;
    const target = normalizeHeaderText(`${m.csvItemKey}_${m.responseKey}-解答内容`);
    let hits = 0;
    hs.forEach(h => {
      if (h === target) hits++;
    });
    if (hits >= (m.csvItemOccurrence || 1)) matched++;
    else if (missing.length < 20) missing.push(`${m.questionId}: ${m.csvItemKey}_${m.responseKey}-解答内容`);
  });

  const hasInitial = hasNormalizedHeader(['初回受検フラグ']);
  const hasFinal = hasNormalizedHeader(['最終回受検フラグ', '最終受検フラグ', '最終受験フラグ']);
  const hasAnswerId = hasNormalizedHeader(['調査用児童生徒番号_調査用児童生徒番号', '調査用児童生徒番号', '児童・生徒答案番号', '答案番号', 'ID']);
  const ratio = total ? matched / total : 0;
  let level = 'ok';
  if (!hasAnswerId || (!hasFinal && !hasInitial) || matched === 0 || ratio < 0.35) level = 'stop';
  else if (!hasFinal || ratio < 0.8) level = 'warning';

  return { level, total, matched, ratio, missing, hasInitial, hasFinal, hasAnswerId };
}

function showQuestionCsvCheckMessage(check) {
  if (check.level === 'ok') return true;
  const pct = (check.ratio * 100).toFixed(1);
  const lines = [
    `質問項目一致：${check.matched}/${check.total}（${pct}%）`,
    `最終回受検フラグ：${check.hasFinal ? 'あり' : 'なし'}`,
    `初回受検フラグ：${check.hasInitial ? 'あり' : 'なし'}`,
    `答案番号列：${check.hasAnswerId ? 'あり' : 'なし'}`
  ];
  if (check.missing.length) lines.push('未一致例：\n' + check.missing.slice(0, 8).join('\n'));
  if (check.level === 'stop') {
    alert('質問調査CSVとして必要な項目を確認できないため、読み込みを中止します。\n\n' + lines.join('\n'));
    return false;
  }
  return confirm('最終回受検フラグ列がない旧形式CSV、または質問項目に一部相違があるCSVです。読み込みを続行しますか。\n\n' + lines.join('\n'));
}

function processQuestionCsvFile(file) {
  if (!validateInputFile(file, 'csv') || !checkLibraries()) return;
  if (!isMasterLoaded) {
    alert('先にBのファイルを読み込んでください。');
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
        csvStats.selectionMode = 'none';
        csvStats.finalRows = 0;
        csvStats.nonFinalRows = 0;
        csvStats.initialRows = 0;
        csvStats.nonInitialRows = 0;
        csvStats.emptyAnswerIdRows = 0;
        csvStats.duplicateIds = 0;

        const check = checkQuestionCsvContent();
        csvStats.headerCheck = check;
        if (!showQuestionCsvCheckMessage(check)) {
          isCsvLoaded = false;
          allRows = [];
          updateDashboard();
          failFileLoading('csv', '質問CSVを確認してください', '質問項目が一致しないため読み込みを中止しました。');
          return;
        }
        isCsvLoaded = true;
        buildAnalysisRows();
        updateDashboard();
        finishFileLoading('csv', file);
      } catch (err) {
        console.error(err);
        isCsvLoaded = false;
        allRows = [];
        failFileLoading('csv', '読み込みエラー');
        alert('質問CSVの解析・集計中にエラーが発生しました。');
      }
    },
    error: err => {
      console.error(err);
      isCsvLoaded = false;
      failFileLoading('csv', '読み込みエラー');
      alert('質問CSVの読み込み中にエラーが発生しました。');
    }
  }), 20);
}

function processQuestionRosterFile(file) {
  if (!validateInputFile(file, 'roster') || !checkLibraries()) return;
  if (!isMasterLoaded) {
    alert('先に共通マスタExcelを読み込んでください。');
    return;
  }

  defaultReportsInitialized = false;
  beginFileLoading('roster', file);

  const startRead = () => {
    const reader = new FileReader();
    reader.onerror = () => {
      isRosterLoaded = false;
      failFileLoading('roster', '読み込みエラー', '名簿・答案番号Excelのファイル読み取り中にエラーが発生しました。');
      alert('名簿・答案番号Excelのファイル読み取り中にエラーが発生しました。');
    };
    reader.onload = evt => {
      requestAnimationFrame(() => setTimeout(() => {
        try {
          const wb = XLSX.read(new Uint8Array(evt.target.result), { type: 'array', cellDates: false });
          readCodeWorkbook(wb);
          isRosterLoaded = true;
          if (allRows.length) buildAnalysisRows();
          updateDashboard();
          finishFileLoading('roster', file);
        } catch (err) {
          console.error(err);
          isRosterLoaded = false;
          failFileLoading('roster', '読み込みエラー', '名簿・答案番号Excelの解析中にエラーが発生しました。');
          alert('名簿・答案番号Excelの解析・画面更新中にエラーが発生しました。\n' + (err && err.message ? err.message : ''));
        }
      }, 20));
    };
    reader.readAsArrayBuffer(file);
  };
  requestAnimationFrame(() => setTimeout(startRead, 30));
}

function processQuestionMasterFile(file) {
  if (!validateInputFile(file, 'master') || !checkLibraries()) return;
  defaultReportsInitialized = false;
  beginFileLoading('master', file);

  const reader = new FileReader();
  reader.onerror = () => {
    isMasterLoaded = false;
    masterConfig = { hasSettings: false, maintenanceTabVisible: true };
    applyMaintenanceTabVisibility();
    failFileLoading('master', '読み込みエラー');
    setDataInputsEnabled(false);
    alert('共通マスタExcelのファイル読み取り中にエラーが発生しました。');
  };
  reader.onload = evt => {
    try {
      const wb = XLSX.read(new Uint8Array(evt.target.result), { type: 'array', cellDates: false });
      isCsvLoaded = false;
      isRosterLoaded = false;
      allRows = [];
      analysisRows = [];
      csvHeaders = [];
      const ci = document.getElementById('csvFileInput');
      const ri = document.getElementById('rosterFileInput');
      if (ci) ci.value = '';
      if (ri) ri.value = '';
      setLoadedFileName('csv', 'Bのファイルを読み込んだ後、Eのファイルを選択してください', false);
      setLoadedFileName('roster', 'Eのファイルを先に読み込んでください', false);

      readQuestionMasterWorkbook(wb, '共通マスタExcel');
      isMasterLoaded = true;
      applyMaintenanceTabVisibility();
      setDataInputsEnabled(true);
      updateDashboard();
      finishFileLoading('master', file);
    } catch (err) {
      console.error(err);
      isMasterLoaded = false;
      masterConfig = { hasSettings: false, maintenanceTabVisible: true };
      applyMaintenanceTabVisibility();
      failFileLoading('master', '読み込みエラー');
      setDataInputsEnabled(false);
      alert('共通マスタExcelの解析・画面更新中にエラーが発生しました。\n' + (err && err.message ? err.message : ''));
    }
  };
  reader.readAsArrayBuffer(file);
}