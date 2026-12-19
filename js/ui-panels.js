/* =========================================================
   1. ファイル読み込みガイドUI・ドロップゾーン表示制御
   ========================================================= */
function getSelectedCsvFileLetter() {
  if (isQuestionMode()) return 'E';
  return masterConfig && masterConfig.targetSubjectSlot === '教科2' ? 'D' : 'C';
}

function updateCsvFileIdentity() {
  if (isQuestionMode()) return;
  const letter = getSelectedCsvFileLetter();
  const letterEl = document.getElementById('csvFileLetter');
  const aliasEl = document.getElementById('csvFileAlias');
  const helpEl = document.getElementById('csvDropHelp');

  if (letterEl) letterEl.textContent = isMasterLoaded ? letter : 'C / D';
  if (aliasEl) aliasEl.textContent = isMasterLoaded ? letter + 'のファイル' : 'C / D のファイル';
  if (helpEl) {
    helpEl.innerHTML = isMasterLoaded
      ? letter + 'から始まる .csv ファイル<br>ここへドロップ、または下から選択'
      : '対象教科の確認後に、CまたはDの .csv ファイルを読み込みます<br>ここへドロップ、または下から選択';
  }
}

function setStepVisual(id, state, text) {
  const e = document.getElementById(id);
  if (!e) return;
  e.classList.remove('current', 'loaded', 'loading', 'error', 'disabled', 'dragover');
  e.classList.add(state);
  const sid = id === 'masterDropZone'
    ? 'masterStepStatus'
    : id === 'subjectStep'
      ? 'subjectStepStatus'
      : id === 'csvDropZone'
        ? 'csvStepStatus'
        : 'rosterStepStatus';
  const x = document.getElementById(sid);
  if (x) x.textContent = text;
}

function getFileUiIds(kind) {
  if (isQuestionMode()) {
    if (kind === 'master') {
      return { zone: 'masterDropZone', input: 'masterFileInput', name: 'masterFileName', step: '手順1', label: 'Bの共通マスタExcel' };
    }
    if (kind === 'csv') {
      return { zone: 'csvDropZone', input: 'csvFileInput', name: 'csvFileName', step: '手順2', label: 'Eの質問調査CSV' };
    }
    return { zone: 'rosterDropZone', input: 'rosterFileInput', name: 'rosterFileName', step: '手順3', label: 'Aの名簿・答案番号Excel' };
  }
  if (kind === 'master') {
    return { zone: 'masterDropZone', input: 'masterFileInput', name: 'masterFileName', step: '手順1', label: 'Bの共通マスタExcel' };
  }
  if (kind === 'csv') {
    return { zone: 'csvDropZone', input: 'csvFileInput', name: 'csvFileName', step: '手順3', label: 'CまたはDの解答CSV' };
  }
  return { zone: 'rosterDropZone', input: 'rosterFileInput', name: 'rosterFileName', step: '手順4', label: 'Aの名簿・答案番号Excel' };
}

function beginFileLoading(kind, file) {
  const u = getFileUiIds(kind);
  const input = document.getElementById(u.input);
  const zone = document.getElementById(u.zone);
  const message = document.getElementById('statusMessage');

  setStepVisual(u.zone, 'loading', u.step + '　読み込み中…');
  if (zone) {
    zone.setAttribute('aria-busy', 'true');
    zone.dataset.loading = 'true';
  }
  if (input) input.disabled = true;
  setLoadedFileName(kind, file.name + ' を読み込み中…', false);
  if (message) {
    message.textContent = u.label + 'を読み込み、データを解析・集計しています。しばらくお待ちください。';
    message.style.borderLeftColor = '#e67e22';
    message.style.background = '#fff7e8';
  }
}

function finishFileLoading(kind, file) {
  const u = getFileUiIds(kind);
  const zone = document.getElementById(u.zone);
  if (zone) {
    zone.removeAttribute('aria-busy');
    delete zone.dataset.loading;
  }
  setLoadedFileName(kind, file.name, true);
  updateGuidedLoadState();
  if (isQuestionMode()) {
    updateStatusMessage();
  } else {
    const message = document.getElementById('statusMessage');
    if (message) {
      message.style.borderLeftColor = '#27ae60';
      message.style.background = '#effaf3';
    }
  }
  if (typeof onDashboardFileLoaded === 'function') {
    onDashboardFileLoaded(kind, file);
  }
}

function failFileLoading(kind, statusText = '読み込みエラー', detailText = '') {
  const u = getFileUiIds(kind);
  const zone = document.getElementById(u.zone);
  const input = document.getElementById(u.input);
  const message = document.getElementById('statusMessage');

  if (zone) {
    zone.removeAttribute('aria-busy');
    delete zone.dataset.loading;
  }
  updateGuidedLoadState();
  setStepVisual(u.zone, 'error', u.step + '　' + (statusText || '読み込みエラー'));
  setLoadedFileName(kind, detailText || '読み込みエラー。ファイルを確認して再度選択してください。', false);
  if (input) input.disabled = false;
  if (message) {
    message.textContent = isQuestionMode()
      ? (u.label + 'の読み込みを完了できませんでした。ファイルを確認して再度選択してください。')
      : (u.label + 'の読み込みに失敗しました。ファイルを確認して再度選択してください。');
    message.style.borderLeftColor = '#c0392b';
    message.style.background = '#fff0ef';
  }
  if (typeof onDashboardFileLoadFailed === 'function') {
    onDashboardFileLoadFailed(kind, statusText, detailText);
  }
}

function updateGuidedLoadState() {
  if (isQuestionMode()) {
    const csv = document.getElementById('csvFileInput');
    const roster = document.getElementById('rosterFileInput');
    if (!isMasterLoaded) {
      setStepVisual('masterDropZone', 'current', '手順1　ここを読み込み');
      setStepVisual('csvDropZone', 'disabled', '手順2　Bの読み込み後に読み込み');
      setStepVisual('rosterDropZone', 'disabled', '手順3　Eの読み込み後に読み込み');
      if (csv) csv.disabled = true;
      if (roster) roster.disabled = true;
      return;
    }
    setStepVisual('masterDropZone', 'loaded', '✓ 手順1　読み込み済み');
    if (!isCsvLoaded) {
      setStepVisual('csvDropZone', 'current', '手順2　ここを読み込み');
      setStepVisual('rosterDropZone', 'disabled', '手順3　Eの読み込み後に読み込み');
      if (csv) csv.disabled = false;
      if (roster) roster.disabled = true;
      return;
    }
    setStepVisual('csvDropZone', 'loaded', '✓ 手順2　読み込み済み');
    if (csv) csv.disabled = false;
    if (!isRosterLoaded) {
      setStepVisual('rosterDropZone', 'current', '手順3　ここを読み込み');
      if (roster) roster.disabled = false;
      return;
    }
    setStepVisual('rosterDropZone', 'loaded', '✓ 手順3　読み込み済み');
    if (roster) roster.disabled = false;
    return;
  }

  updateCsvFileIdentity();
  const sub = document.getElementById('subjectSlotSelect');
  const btn = document.getElementById('confirmSubjectButton');
  const csv = document.getElementById('csvFileInput');
  const ros = document.getElementById('rosterFileInput');

  if (!isMasterLoaded) {
    setStepVisual('masterDropZone', 'current', '手順1　ここを読み込み');
    setStepVisual('subjectStep', 'disabled', '手順2　Bの読み込み後に確認');
    setStepVisual('csvDropZone', 'disabled', '手順3　教科確認後に読み込み');
    setStepVisual('rosterDropZone', 'disabled', '手順4　CまたはDの読み込み後に読み込み');
    if (sub) sub.disabled = true;
    if (btn) btn.disabled = true;
    if (csv) csv.disabled = true;
    if (ros) ros.disabled = true;
    return;
  }

  setStepVisual('masterDropZone', 'loaded', '✓ 手順1　読み込み済み');

  if (!isSubjectConfirmed) {
    setStepVisual('subjectStep', 'current', '手順2　ここを確認');
    setStepVisual('csvDropZone', 'disabled', '手順3　教科確認後に読み込み');
    setStepVisual('rosterDropZone', 'disabled', '手順4　CまたはDの読み込み後に読み込み');
    if (sub) sub.disabled = false;
    if (btn) {
      btn.disabled = false;
      btn.textContent = 'この教科で確認済み';
    }
    if (csv) csv.disabled = true;
    if (ros) ros.disabled = true;
    return;
  }

  setStepVisual('subjectStep', 'loaded', '✓ 手順2　確認済み');
  if (sub) sub.disabled = false;
  if (btn) {
    btn.disabled = false;
    btn.textContent = 'この教科で確認済み';
  }

  if (!isCsvLoaded) {
    setStepVisual('csvDropZone', 'current', '手順3　ここを読み込み');
    setStepVisual('rosterDropZone', 'disabled', '手順4　CまたはDの読み込み後に読み込み');
    if (csv) csv.disabled = false;
    if (ros) ros.disabled = true;
    return;
  }

  setStepVisual('csvDropZone', 'loaded', '✓ 手順3　読み込み済み');
  if (csv) csv.disabled = false;

  if (!isRosterLoaded) {
    setStepVisual('rosterDropZone', 'current', '手順4　ここを読み込み');
    if (ros) ros.disabled = false;
    return;
  }

  setStepVisual('rosterDropZone', 'loaded', '✓ 手順4　読み込み済み');
  if (ros) ros.disabled = false;
}

function setDropZoneEnabled(id, enabled) {
  const z = document.getElementById(id);
  if (z && !enabled) z.classList.remove('dragover');
}

function setLoadedFileName(kind, text, loaded) {
  const id = kind === 'master' ? 'masterFileName' : kind === 'csv' ? 'csvFileName' : 'rosterFileName';
  const zid = kind === 'master' ? 'masterDropZone' : kind === 'csv' ? 'csvDropZone' : 'rosterDropZone';
  const el = document.getElementById(id);
  const z = document.getElementById(zid);
  if (el) el.textContent = text || '未読み込み';
  if (z) z.classList.toggle('loaded', !!loaded);
}

function setDataInputsEnabled(enabled) {
  const csv = document.getElementById('csvFileInput');
  const roster = document.getElementById('rosterFileInput');
  if (csv) csv.disabled = !enabled;
  if (roster) roster.disabled = !(enabled && isCsvLoaded);
  updateGuidedLoadState();
}

/* =========================================================
   2. 対象教科選択・確認ハンドラ
   ========================================================= */
function handleGuidedSubjectChange() {
  isSubjectConfirmed = false;
  const btn = document.getElementById('confirmSubjectButton');
  if (btn) btn.textContent = 'この教科で進む';
  handleSubjectSlotChange();
  updateGuidedLoadState();
}

function confirmGuidedSubject() {
  if (!isMasterLoaded || !document.getElementById('subjectSlotSelect')?.value) return;
  isSubjectConfirmed = true;
  updateGuidedLoadState();
  updateStatusMessage();
}

function updateCsvFileInputLabel() {
  const label = document.getElementById('csvFileInputLabel');
  const title = document.getElementById('csvDropTitle');
  let name = '解答CSV';
  if (masterConfig && masterConfig.hasSettings) {
    if (masterConfig.targetSubjectSlot === '教科2') {
      name = cleanText(masterConfig.subject2CsvLabel) || ((cleanText(masterConfig.subject2Name) || '教科2') + 'CSV');
    } else {
      name = cleanText(masterConfig.subject1CsvLabel) || ((cleanText(masterConfig.subject1Name) || '教科1') + 'CSV');
    }
  }
  if (label) label.textContent = name + '：';
  if (title) title.textContent = name;
  updateCsvFileIdentity();
}

function setDependentFileInputsEnabled(enabled) {
  const csv = document.getElementById('csvFileInput');
  const roster = document.getElementById('rosterFileInput');
  if (csv) csv.disabled = !(enabled && isSubjectConfirmed);
  if (roster) roster.disabled = !(enabled && isSubjectConfirmed && isCsvLoaded);
  updateGuidedLoadState();
}

function updateSubjectSelectUI() {
  const sel = document.getElementById('subjectSlotSelect');
  if (!sel) return;
  sel.innerHTML = '';

  if (!isMasterLoaded) {
    sel.disabled = true;
    sel.innerHTML = '<option value="">共通マスタを読み込んでください</option>';
    setDependentFileInputsEnabled(false);
    updateCsvFileInputLabel();
    return;
  }

  const opts = buildSubjectOptionsFromConfig();
  opts.forEach(o => {
    const opt = document.createElement('option');
    opt.value = o.slot;
    opt.textContent = o.name;
    sel.appendChild(opt);
  });

  const target = (masterConfig && masterConfig.targetSubjectSlot) || currentSubjectSlotOverride || '教科1';
  sel.value = opts.some(o => o.slot === target) ? target : (opts[0]?.slot || '');
  sel.disabled = opts.length === 0;
  setDependentFileInputsEnabled(!!sel.value);
  updateCsvFileInputLabel();
  updateDashboardTitle();
}

function resetCsvDerivedStateForSubjectChange() {
  defaultReportsInitialized = false;
  allRows = [];
  analysisRows = [];
  csvHeaders = [];
  isCsvLoaded = false;
  isRosterLoaded = false;
  schoolCodeMap = {};
  studentGroupMap = {};
  studentInfoMap = {};
  hasStudentNames = false;
  isRosterGroupAvailable = false;
  rosterGroupStats = { totalRows: 0, matchedRows: 0, groups: new Set() };
  matchStats = { csvCount: 0, memberCount: 0, matchedCount: 0, unmatchedCount: 0, unmatchedIds: [], matchedSamples: [] };
  normalizedStats = { rawRows: 0, finalRows: 0, nonFinalRows: 0, analysisRows: 0, samples: [], scoreDiagnostics: null };

  codeStats = {
    elementary: 0,
    junior: 0,
    total: 0,
    offices: new Set(),
    municipalities: new Set(),
    schools: new Set(),
    samples: []
  };
  csvStats = {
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
  scopeStats = {
    offices: new Set(),
    municipalities: new Set(),
    schools: new Set(),
    schoolCodes: new Set(),
    groups: new Set()
  };

  updateOfficeUnitAvailability();
  const csv = document.getElementById('csvFileInput');
  const roster = document.getElementById('rosterFileInput');
  if (csv) csv.value = '';
  if (roster) roster.value = '';
  setLoadedFileName('csv', '未読み込み', false);
  setLoadedFileName('roster', 'CまたはDのファイルを先に読み込んでください', false);
  resetDashboard();
  updateCsvPanel();
  updateCodePanel();
  updateScopePanel();
  if (typeof updateMatchCheckPanel === 'function') updateMatchCheckPanel();
  if (typeof updateNormalizedPanel === 'function') updateNormalizedPanel();
}

function handleSubjectSlotChange() {
  const sel = document.getElementById('subjectSlotSelect');
  if (!sel || !sel.value || !currentMasterWorkbook) return;
  currentSubjectSlotOverride = sel.value;
  try {
    resetCsvDerivedStateForSubjectChange();
    readQuestionMasterWorkbook(currentMasterWorkbook, '共通マスタExcel（対象教科変更）');
    isMasterLoaded = true;
    updateSubjectSelectUI();
    updateFilePanel();
    updateMasterPanel();
    updatePrefPanel();
    updateStatusMessage();
  } catch (err) {
    console.error('対象教科変更エラー:', err);
    alert('対象教科の切り替え中にエラーが発生しました。\n\n' + (err && err.message ? err.message : String(err)));
  }
}

/* =========================================================
   3. タブ切り替え・Advanced Mode・AIガード・全体更新
   ========================================================= */
function isAdvancedModeEnabled() {
  const toggle = document.getElementById('advancedModeToggle');
  return !!(toggle && toggle.checked);
}

function applyAdvancedTabVisibility() {
  const enabled = isAdvancedModeEnabled();
  const advButtons = document.querySelectorAll('.tab-button[data-advanced-tab="true"]');
  advButtons.forEach(btn => {
    btn.hidden = !enabled;
  });

  if (!enabled) {
    const activeView = document.querySelector('.view-section.active');
    if (activeView && (activeView.id === 'dotplot' || activeView.id === 'spTable')) {
      switchTab(isMasterLoaded ? 'overall' : 'files');
    }
  }
}

function toggleAdvancedMode() {
  applyAdvancedTabVisibility();
  if (isAdvancedModeEnabled() && isCsvLoaded && isRosterLoaded && isMasterLoaded && analysisRows.length && hasStudentNames) {
    if (typeof setupDotplotView === 'function') setupDotplotView();
    if (typeof setupSpTableView === 'function') setupSpTableView();
  }
}

function isPersonalRestrictedTab(id) {
  return id === 'personal' || id === 'dotplot' || id === 'spTable';
}

function updateAiButtonVisibilityForTab(id) {
  const btn = document.getElementById('aiDrawerToggleBtn');
  if (!btn) return;
  const restricted = isPersonalRestrictedTab(id);
  btn.hidden = false;
  if (restricted) {
    btn.disabled = true;
    btn.title = '個人情報保護のため個人分析系タブでは使用できません';
    if (typeof closeAiDrawer === 'function') {
      closeAiDrawer();
    }
  }
}

function resetPersonalAreaDisplay(message) {
  const ps = document.getElementById('personalScore');
  const pn = document.getElementById('personalName');
  const psub = document.getElementById('personalScoreSubText');
  const pg = document.getElementById('personalGroupSelect');
  const u = document.getElementById('userSelect');
  const tb = document.getElementById('personalTableBody');
  const msg = message || 'クラスを選択し、その後に参加者を選択するとデータが表示されます';

  if (ps) ps.textContent = '- 点';
  if (pn) pn.textContent = '氏名：-';
  if (psub) psub.textContent = overallMaxScore ? `（${overallMaxScore}点満点）` : '（-点満点）';
  if (pg) {
    pg.innerHTML = '<option value="">-- クラスを選択 --</option>';
    pg.disabled = !hasStudentNames;
  }
  if (u) {
    u.innerHTML = `<option value="">${hasStudentNames ? '-- 先にクラスを選択してください --' : '-- 氏名入り名簿が必要です --'}</option>`;
    u.disabled = true;
  }
  if (typeof updatePersonalNavigationButtons === 'function') updatePersonalNavigationButtons();
  if (tb) {
    tb.innerHTML = `<tr><td colspan="7" style="text-align:center;color:#999;padding:40px 0">${escapeHtml(msg)}</td></tr>`;
  }
  const dotArea = document.getElementById('dotplotContentArea');
  if (dotArea) {
    dotArea.innerHTML = `<div class="card status-note"><p>${escapeHtml(message || 'ファイルを読み込むとドットプロットが表示されます。')}</p></div>`;
  }
  const spArea = document.getElementById('spTableArea');
  if (spArea) {
    spArea.innerHTML = `<div class="card status-note"><p>${escapeHtml(message || 'ファイルを読み込むとS-P表が表示されます。')}</p></div>`;
  }
  ['personalAreaChart', 'personalPrefScoreDistChart'].forEach(cid => {
    if (charts[cid]) {
      charts[cid].destroy();
      charts[cid] = null;
    }
  });
}

function resetDashboard() {
  if (isQuestionMode() && typeof resetQuestionDashboard === 'function') {
    return resetQuestionDashboard();
  }
  Object.values(charts).forEach(c => {
    if (c) c.destroy();
  });
  charts = {};
  ['participantCount', 'averageRate', 'overallMaxScore'].forEach(id => {
    const e = document.getElementById(id);
    if (e) e.textContent = '-';
  });
  populateRegionTargetSelect();
  if (typeof renderPrefExportTable === 'function') renderPrefExportTable();
  if (typeof clearRegionExport === 'function') clearRegionExport();
  if (isSchoolRole()) resetPersonalAreaDisplay();
  if (typeof refreshAiDrawer === 'function') refreshAiDrawer();
}

function applyMaintenanceTabVisibility() {
  const button = document.getElementById('maintenanceTabButton');
  const view = document.getElementById('status');
  const visible = !!(masterConfig && masterConfig.maintenanceTabVisible);
  if (button) button.hidden = !visible;
  if (!visible && view && view.classList.contains('active')) {
    switchTab(isMasterLoaded ? 'overall' : 'files');
  }
}

function switchTab(id) {
  if (id === 'cross' && typeof isCrossAnalysisReady === 'function' && !isCrossAnalysisReady()) return;
  if (id === 'status' && !(masterConfig && masterConfig.maintenanceTabVisible)) {
    id = isMasterLoaded ? 'overall' : 'files';
  }
  if ((id === 'dotplot' || id === 'spTable') && !isAdvancedModeEnabled()) {
    id = isMasterLoaded ? 'overall' : 'files';
  }
  const button = document.querySelector(`button[onclick="switchTab('${id}')"]`);
  const view = document.getElementById(id);
  if (!button || !view) return;

  document.querySelectorAll('.tab-button').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.view-section').forEach(s => s.classList.remove('active'));
  button.classList.add('active');
  view.classList.add('active');

  updateAiButtonVisibilityForTab(id);

  if (id === 'cross' && typeof onCrossTabActivated === 'function') setTimeout(onCrossTabActivated, 0);
  if (id === 'status' && typeof renderSubjectJoinSummary === 'function') setTimeout(() => renderSubjectJoinSummary(), 0);
  if (id === 'timeCross' && typeof renderTimeCross === 'function') renderTimeCross();
  if (id === 'dotplot' && typeof drawDotplotDashboard === 'function') drawDotplotDashboard();
  if (id === 'spTable' && typeof drawSpTableDashboard === 'function') drawSpTableDashboard();
  if (typeof refreshAiDrawer === 'function') refreshAiDrawer();
}

function updateDashboard() {
  if (isQuestionMode() && typeof updateQuestionDashboard === 'function') {
    return updateQuestionDashboard();
  }
  updateFilePanel();
  updateCsvPanel();
  updateCodePanel();
  updateScopePanel();
  updateMasterPanel();
  updatePrefPanel();
  if (typeof updateMatchCheckPanel === 'function') updateMatchCheckPanel();
  if (typeof updateNormalizedPanel === 'function') updateNormalizedPanel();
  populateCompareTargetSelects();
  populateChoiceTargetSelect();
  updateComparePanel();
  updateStatusMessage();

  if (isCsvLoaded && isRosterLoaded && isMasterLoaded && analysisRows.length) {
    drawOverallDashboard();
    initializeDefaultReports();
    renderChoiceAnalysis();

    if (isSchoolRole()) {
      if (hasStudentNames) {
        if (typeof setupPersonalView === 'function') setupPersonalView();
        if (typeof setupDotplotView === 'function') setupDotplotView();
        if (typeof setupSpTableView === 'function') setupSpTableView();
      } else {
        resetPersonalAreaDisplay('読み込まれたAのファイルには氏名情報が含まれていないため、個人レポート・ドットプロット・S-P表は利用できません。（全体・選択などの集計機能はそのままご利用いただけます）');
      }
    }
  } else {
    resetDashboard();
  }
}

function initializeDefaultReports() {
  if (isQuestionMode() && typeof initializeQuestionDefaultReports === 'function') {
    return initializeQuestionDefaultReports();
  }
  if (defaultReportsInitialized || !isCsvLoaded || !isRosterLoaded || !isMasterLoaded || !analysisRows.length) return;
  updateOfficeUnitAvailability();

  let defaultLocalUnit = 'office';
  if (isSchoolRole()) {
    defaultLocalUnit = isClassUnitAvailable() ? 'class' : 'school';
  } else {
    if (isSingleSchoolScope()) defaultLocalUnit = 'school';
    else if (isSingleMunicipalityScope()) defaultLocalUnit = 'municipality';
  }

  const unit = document.getElementById('regionUnitSelect');
  if (unit) unit.value = defaultLocalUnit;
  populateRegionTargetSelect(true);

  const lu = document.getElementById('compareLeftUnitSelect');
  const ru = document.getElementById('compareRightUnitSelect');
  const cu = document.getElementById('choiceUnitSelect');
  const tu = document.getElementById('timeUnitSelect');

  if (isSchoolRole()) {
    if (lu) lu.value = 'pref';
    populateCompareTargetSelect('left');
    if (ru) ru.value = 'school';
    populateCompareTargetSelect('right');

    if (cu) cu.value = 'school';
    populateChoiceTargetSelect();
    populateChoiceQuestionSelect();

    if (tu) tu.value = 'school';
    if (typeof populateTimeTargets === 'function') populateTimeTargets();
  } else {
    if (lu) lu.value = 'pref';
    populateCompareTargetSelect('left');
    if (ru) ru.value = 'csv-all';
    populateCompareTargetSelect('right');

    if (cu) cu.value = 'csv-all';
    populateChoiceTargetSelect();
    populateChoiceQuestionSelect();

    if (tu) tu.value = 'csv-all';
    if (typeof populateTimeTargets === 'function') populateTimeTargets();
  }

  defaultReportsInitialized = true;
  if (document.getElementById('regionTargetSelect')?.value) drawRegionDashboard();
  drawCompareDashboard();
  renderChoiceAnalysis();
}

/* =========================================================
   4. メンテナンスタブ各パネル・ステータス表示更新
   ========================================================= */
function updateFilePanel() {
  if (isQuestionMode() && typeof updateQuestionFilePanel === 'function') {
    return updateQuestionFilePanel();
  }
  const sumEl = document.getElementById('fileSummary');
  const detEl = document.getElementById('fileDetail');
  if (!sumEl || !detEl) return;

  sumEl.innerHTML =
    `<span>CSV：${isCsvLoaded ? '読み込み済み' : '未読み込み'}</span>` +
    `<span>名簿・答案番号Excel：${isRosterLoaded ? '読み込み済み' : '未読み込み'}</span>` +
    `<span>名簿クラス情報：${isRosterGroupAvailable ? 'あり（' + rosterGroupStats.groups.size + 'クラス）' : 'なし'}</span>` +
    `<span>個人氏名情報：${hasStudentNames ? 'あり（' + Object.keys(studentInfoMap).length + '名）' : 'なし'}</span>` +
    `<span>共通マスタ：${isMasterLoaded ? '読み込み済み' : '未読み込み'}</span>` +
    `<span>箱ひげ図ライブラリ：${getBoxplotLibraryStatusText()}</span>`;

  detEl.innerHTML =
    `動作ロール：${isSchoolRole() ? '学校用（school）' : '教育委員会用（admin）'}<br>` +
    `共通マスタ読み込み元：${escapeHtml(masterSource)}<br>` +
    `調査名：${escapeHtml(getSurveyTitle())}<br>` +
    `${getMasterConfigStatusHtml()}`;
}

function updateCsvPanel() {
  if (isQuestionMode() && typeof updateQuestionCsvPanel === 'function') {
    return updateQuestionCsvPanel();
  }
  const sumEl = document.getElementById('csvSummary');
  const detEl = document.getElementById('csvDetail');
  if (!sumEl || !detEl) return;

  sumEl.innerHTML =
    `<span>CSV総行数：${csvStats.rawRows}</span>` +
    `<span>最終回受検フラグあり：${csvStats.finalRows}</span>` +
    `<span>最終回受検フラグなし（集計対象外）：${csvStats.nonFinalRows}</span>` +
    `<span>分析対象行：${csvStats.analysisRows}</span>` +
    `<span>CSV内学校コード数：${csvStats.usedSchoolCodes.size}</span>` +
    `<span>対応済み：${csvStats.matchedRows}</span>` +
    `<span>未対応：${csvStats.unmatchedRows}</span>`;

  detEl.innerHTML =
    `<strong>集計対象仕様</strong><br>` +
    `「最終回受検フラグ」が「○」の行だけを分析・集計対象とし、空欄の行は対象外とします。<br><br>` +
    `<strong>学校コード取得仕様</strong><br>` +
    `CSVの「学校コード」列は使用しません。CSVの答案番号列の左6桁を県独自の学校コードとして使用します。<br><br>` +
    `<strong>対応済みサンプル</strong><br>` +
    `${csvStats.matchedSamples.map(x => `・${escapeHtml(x.code)} / ${escapeHtml(x.office)} / ${escapeHtml(x.municipality)} / ${escapeHtml(x.schoolName)}`).join('<br>') || 'なし'}<br><br>` +
    `<strong>未対応コード</strong><br>` +
    `${[...csvStats.unmatchedCodes].map(x => `× ${escapeHtml(x)}`).join('<br>') || '未対応コードはありません。'}`;
}

function updateCodePanel() {
  const sumEl = document.getElementById('codeSummary');
  const detEl = document.getElementById('codeDetail');
  if (!sumEl || !detEl) return;

  sumEl.innerHTML =
    `<span>小学校コード：${codeStats.elementary}</span>` +
    `<span>中学校コード：${codeStats.junior}</span>` +
    `<span>総コード：${codeStats.total}</span>` +
    `<span>教育事務所数：${codeStats.offices.size}</span>` +
    `<span>市町村数：${codeStats.municipalities.size}</span>` +
    `<span>学校数：${codeStats.schools.size}</span>`;

  detEl.innerHTML =
    codeStats.samples.map(x =>
      `・${escapeHtml(x.code)} / ${escapeHtml(x.office)} / ${escapeHtml(x.municipality)} / ${escapeHtml(x.schoolName)} / ${escapeHtml(x.type)}`
    ).join('<br>') || '学校コード対応Excelはまだ読み込まれていません。';
}

function updateScopePanel() {
  const sumEl = document.getElementById('scopeSummary');
  const detEl = document.getElementById('scopeDetail');
  if (!sumEl || !detEl) return;

  sumEl.innerHTML =
    `<span>CSV内教育事務所：${scopeStats.offices.size}</span>` +
    `<span>CSV内市町村：${scopeStats.municipalities.size}</span>` +
    `<span>CSV内学校：${scopeStats.schools.size}</span>` +
    `<span>CSV内学校コード：${scopeStats.schoolCodes.size}</span>` +
    ((isQuestionMode() && !isSchoolRole()) ? '' : `<span>クラス数：${scopeStats.groups ? scopeStats.groups.size : 0}</span>`);

  detEl.innerHTML =
    `<strong>教育事務所</strong><br>${[...scopeStats.offices].sort().map(escapeHtml).join('、') || '-'}<br><br>` +
    `<strong>市町村教育委員会</strong><br>${[...scopeStats.municipalities].sort().map(escapeHtml).join('、') || '-'}<br><br>` +
    `<strong>学校</strong><br>${[...scopeStats.schools].sort().slice(0, 80).map(escapeHtml).join('<br>') || '-'}` +
    ((isQuestionMode() && !isSchoolRole()) ? '' : `<br><br><strong>クラス</strong><br>${scopeStats.groups ? [...scopeStats.groups].sort(naturalGroupCompare).map(x => escapeHtml(formatGroupLabel(x))).join('、') || '-' : '-'}`);
}

function getCsvHeaderMatchHtml() {
  if (!masterStats.csvHeaderTotal) return '解答CSV未読み込み、または照合対象がありません。';
  const level = getCsvHeaderMatchLevel();
  let html = '一致：' + masterStats.csvHeaderMatched + ' / ' + masterStats.csvHeaderTotal;
  if (level === 'warn') html += ' <span style="color:#e67e22;font-weight:bold">一部不一致</span>';
  if (level === 'danger') html += ' <span style="color:#c0392b;font-weight:bold">要確認</span>';
  if (masterStats.csvHeaderMissing.length) {
    html += '<br>未一致サンプル：<br>' + masterStats.csvHeaderMissing.map(x => '× ' + escapeHtml(x)).join('<br>');
  }
  return html;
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

function getOverallAspectDiagnostics() {
  const rows = analysisRows || [];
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

function updateMasterPanel() {
  if (isQuestionMode() && typeof updateQuestionMasterPanel === 'function') {
    return updateQuestionMasterPanel();
  }
  const sumEl = document.getElementById('masterSummary');
  const detEl = document.getElementById('masterDetail');
  if (!sumEl || !detEl) return;

  const ad = getAspectDiagnostics();
  sumEl.innerHTML =
    `<span>総行数：${masterStats.total}</span>` +
    `<span>分析対象：${masterStats.enabled}</span>` +
    `<span>問題単位：${masterStats.scoreTargets}</span>` +
    `<span>表示のみ：${masterStats.displayOnly}</span>` +
    `<span>除外：${masterStats.excluded}</span>` +
    `<span>CSVキー未設定：${masterStats.missingCsvKey}</span>` +
    `<span>CSV項目一致：${masterStats.csvHeaderTotal ? masterStats.csvHeaderMatched + ' / ' + masterStats.csvHeaderTotal : '-'}</span>` +
    `<span>観点設定済み：${ad.configured}問</span>`;

  const detail = masterStats.samples.map(q =>
    `・${escapeHtml(q.questionId)} ${escapeHtml(q.displayName)} / ${escapeHtml(q.area)} / 観点=${escapeHtml(q.aspect || '-')} / ${escapeHtml(q.csvItemKey)} / ${escapeHtml(q.aggregationUnit)} / 採点ルール=${escapeHtml(getEffectiveScoringRule(q) || '-')} / 満点${q.maxScore}`
  ).join('<br>') || '問題マスタはまだ読み込まれていません。';

  detEl.innerHTML =
    getMasterConfigStatusHtml() +
    '<br><br><strong>CSV項目キー一致チェック</strong><br>' +
    getCsvHeaderMatchHtml() +
    '<br><br><strong>問題マスタサンプル</strong><br>' +
    detail;
}

function updatePrefPanel() {
  if (isQuestionMode() && typeof updateQuestionPrefPanel === 'function') {
    return updateQuestionPrefPanel();
  }
  const sumEl = document.getElementById('prefSummary');
  const detEl = document.getElementById('prefDetail');
  if (!sumEl || !detEl) return;

  sumEl.innerHTML =
    `<span>県データ：${prefStats.loaded ? '読み込み済み' : '未読み込み'}</span>` +
    `<span>summary：${prefStats.counts.summary}</span>` +
    `<span>question：${prefStats.counts.question}</span>` +
    `<span>choice：${prefStats.counts.choice}</span>` +
    `<span>score_dist：${prefStats.counts.scoreDist}</span>` +
    `<span>title：${prefStats.counts.title}</span>` +
    `<span>問題一致：${prefStats.matchedQuestions}</span>` +
    `<span>領域不一致：${prefStats.areaMismatches.length}</span>`;

  detEl.innerHTML = prefStats.loaded
    ? `読み込みシート：${escapeHtml(prefStats.sourceSheet || '-')}<br>` +
      `調査名：${escapeHtml(getSurveyTitle())}<br>` +
      `解答者数=${escapeHtml(prefStats.summary.participantCount ?? '')} / 平均点=${escapeHtml(prefStats.summary.averageScore ?? '')} / 満点=${escapeHtml(prefStats.summary.fullScore ?? '')}<br><br>` +
      `${prefStats.samples.map(x => `・${escapeHtml(x.q)} / ${escapeHtml(x.area)} / 正答率=${escapeHtml(x.rate)}%`).join('<br>')}` +
      `<br><br><strong>問題番号不一致</strong><br>${prefStats.missingQuestions.length ? prefStats.missingQuestions.map(x => `× ${escapeHtml(x)}`).join('<br>') : 'なし'}` +
      `<br><br><strong>領域不一致</strong><br>${prefStats.areaMismatches.length ? prefStats.areaMismatches.map(x => `△ ${escapeHtml(x)}`).join('<br>') : 'なし'}`
    : '県データシートはまだ読み込まれていません。';
}

function updateComparePanel() {
  if (isQuestionMode() && typeof updateQuestionComparePanel === 'function') {
    return updateQuestionComparePanel();
  }
  const sumEl = document.getElementById('compareSummary');
  const detEl = document.getElementById('compareDetail');
  if (!sumEl || !detEl) return;

  const f = info => !info
    ? '-'
    : `${escapeHtml(info.label)} / コード表:${info.existsInMaster ? 'あり' : 'なし'} / CSV:${info.existsInCsv ? 'あり' : 'なし'}`;

  sumEl.innerHTML =
    `<span>A：${escapeHtml(comparisonState.leftCode || '-')}</span>` +
    `<span>B：${escapeHtml(comparisonState.rightCode || '-')}</span>`;

  detEl.innerHTML =
    `特別コード：pref=県データ、csv-all=読み込んだCSV全体<br>` +
    `学校コード一覧の90040岩手県は使用しません。<br><br>` +
    `A：${f(comparisonState.leftInfo)}<br>` +
    `B：${f(comparisonState.rightInfo)}`;
}

function updateMatchCheckPanel() {
  const sumEl = document.getElementById('matchSummary');
  const detEl = document.getElementById('matchDetail');
  if (!sumEl || !detEl) return;

  sumEl.innerHTML =
    `<span>最終回受検行：${matchStats.csvCount}</span>` +
    `<span>名簿氏名件数：${matchStats.memberCount}</span>` +
    `<span>突合済み：${matchStats.matchedCount}</span>` +
    `<span>未突合：${matchStats.unmatchedCount}</span>`;

  detEl.innerHTML =
    (matchStats.matchedSamples.map(s =>
      `○ ${escapeHtml(s.answerId)}：${escapeHtml(s.group)}組 ${escapeHtml(s.number)}番 ${escapeHtml(s.name)}`
    ).join('<br>') || '突合済みサンプルはまだありません。') +
    '<br><br>' +
    (matchStats.unmatchedIds.map(id => `× ${escapeHtml(id)}`).join('<br>') || '未突合IDのサンプルはありません。');
}

function updateNormalizedPanel() {
  const sumEl = document.getElementById('normalizedSummary');
  const detEl = document.getElementById('normalizedDetail');
  if (!sumEl || !detEl) return;

  sumEl.innerHTML =
    `<span>CSV総行数：${normalizedStats.rawRows}</span>` +
    `<span>最終回受検フラグあり：${normalizedStats.finalRows}</span>` +
    `<span>最終回受検フラグなし（集計対象外）：${normalizedStats.nonFinalRows}</span>` +
    `<span>分析対象行：${normalizedStats.analysisRows}</span>` +
    `<span>問題単位：${questionList.length}問</span>`;

  const sampleHtml = normalizedStats.samples.length
    ? normalizedStats.samples.map(s => `・${escapeHtml(s.answerId)} / ${escapeHtml(s.group)}組 ${escapeHtml(s.number)}番 / ${s.totalScore}/${s.maxScore}点`).join('<br>')
    : '標準化データはまだ作成されていません。';

  const d = normalizedStats.scoreDiagnostics;
  if (!d) {
    detEl.innerHTML = sampleHtml;
    return;
  }

  const mismatchHtml = d.samples.length
    ? d.samples.map(x => `・${escapeHtml(x.answerId)} / ${escapeHtml(x.group)}組 ${escapeHtml(x.number)}番 / 再構成 ${x.reconstructed}点 / CSV ${x.csv}点 / 差 ${x.diff > 0 ? '+' : ''}${x.diff}点${x.causes?.length ? `<br>　原因：${x.causes.map(escapeHtml).join('、')}` : ''}`).join('<br>')
    : '得点不一致サンプルはありません。';

  const ad = getOverallAspectDiagnostics();
  const aspectHtml = ad.details.length
    ? ad.details.map(x =>
        `<strong>${escapeHtml(x.name)}</strong><br>` +
        `対象問題：${x.questionCount}問 / 1人当たり配点：${formatDiagnosticNumber(x.perPersonMax)}点<br>` +
        `得点合計：${formatDiagnosticNumber(x.schoolScore)}点 / 満点合計：${formatDiagnosticNumber(x.schoolMax)}点 / 正答率：${formatDiagnosticNumber(x.schoolRate)}%`
      ).join('<br><br>')
    : '観点別に集計する情報はありません。';

  detEl.innerHTML =
    `<strong>集計対象サンプル</strong><br>${sampleHtml}<br><br>` +
    `<strong>再構成得点診断</strong><br>比較可能：${d.scoreCompared}人 / 一致：${d.scoreMatched}人 / 不一致：${d.scoreMismatched}人 / CSV合計得点なし：${d.scoreMissing}人<br>` +
    `再構成得点合計：${d.reconstructedTotal}点 / CSV合計得点合計：${d.csvTotal}点 / 差の合計：${d.differenceTotal > 0 ? '+' : ''}${d.differenceTotal}点<br><br>` +
    `<strong>得点不一致サンプル（最大5件）</strong><br>${mismatchHtml}<br><br>` +
    `<strong>観点別集計確認</strong><br>${aspectHtml}`;
}

function updateStatusMessage() {
  if (isQuestionMode() && typeof updateQuestionStatusMessage === 'function') {
    return updateQuestionStatusMessage();
  }
  const e = document.getElementById('statusMessage');
  if (!e) return;
  if (isMasterLoaded && isSubjectConfirmed && isCsvLoaded && isRosterLoaded) {
    e.style.borderLeftColor = '#27ae60';
    e.style.background = '#f0fff5';
    e.textContent = 'すべての準備が完了しました。上部のタブからレポートを確認できます。';
  } else {
    e.style.borderLeftColor = '#d63031';
    e.style.background = '#fff2f2';
    e.textContent = !isMasterLoaded
      ? '手順1：赤く表示された「Bのファイル」を読み込んでください。'
      : !isSubjectConfirmed
        ? '手順2：対象教科を確認し、「この教科で確認済み」を押してください。'
        : !isCsvLoaded
          ? '手順3：赤く表示された「' + getSelectedCsvFileLetter() + 'のファイル」を読み込んでください。'
          : '手順4：赤く表示された「Aのファイル」を読み込んでください。';
  }
}