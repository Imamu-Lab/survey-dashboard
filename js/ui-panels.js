/* =========================================================
   1. ファイル読み込みガイドUI・ドロップゾーン表示制御
   ========================================================= */
function getSelectedCsvFileLetter() {
  return masterConfig && masterConfig.targetSubjectSlot === '教科2' ? 'D' : 'C';
}

function updateCsvFileIdentity() {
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
  const message = document.getElementById('statusMessage');
  if (message) {
    message.style.borderLeftColor = '#27ae60';
    message.style.background = '#effaf3';
  }
}

function failFileLoading(kind) {
  const u = getFileUiIds(kind);
  const zone = document.getElementById(u.zone);
  const input = document.getElementById(u.input);
  const message = document.getElementById('statusMessage');

  if (zone) {
    zone.removeAttribute('aria-busy');
    delete zone.dataset.loading;
  }
  updateGuidedLoadState();
  setStepVisual(u.zone, 'error', u.step + '　読み込みエラー');
  setLoadedFileName(kind, '読み込みエラー。ファイルを確認して再度選択してください。', false);
  if (input) input.disabled = false;
  if (message) {
    message.textContent = u.label + 'の読み込みに失敗しました。ファイルを確認して再度選択してください。';
    message.style.borderLeftColor = '#c0392b';
    message.style.background = '#fff0ef';
  }
}

function updateGuidedLoadState() {
  updateCsvFileIdentity();
  const csvLetter = getSelectedCsvFileLetter();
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

/* =========================================================
   2. 対象教科選択・確認ハンドラ
   ========================================================= */
function handleGuidedSubjectChange() {
  isSubjectConfirmed = false;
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
  isRosterGroupAvailable = false;
  rosterGroupStats = { totalRows: 0, matchedRows: 0, groups: new Set() };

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
    finalRows: 0,
    nonFinalRows: 0,
    analysisRows: 0,
    usedSchoolCodes: new Set(),
    matchedRows: 0,
    unmatchedRows: 0,
    unmatchedCodes: new Set(),
    matchedSamples: []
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
   3. タブ切り替え・全体更新・リセット
   ========================================================= */
function resetDashboard() {
  Object.values(charts).forEach(c => {
    if (c) c.destroy();
  });
  charts = {};
  ['participantCount', 'averageRate', 'overallMaxScore'].forEach(id => {
    const e = document.getElementById(id);
    if (e) e.textContent = '-';
  });
  populateRegionTargetSelect();
  renderPrefExportTable();
  clearRegionExport();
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
  if (id === 'status' && !(masterConfig && masterConfig.maintenanceTabVisible)) {
    id = isMasterLoaded ? 'overall' : 'files';
  }
  const button = document.querySelector(`button[onclick="switchTab('${id}')"]`);
  const view = document.getElementById(id);
  if (!button || !view) return;

  document.querySelectorAll('.tab-button').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.view-section').forEach(s => s.classList.remove('active'));
  button.classList.add('active');
  view.classList.add('active');

  if (id === 'timeCross') renderTimeCross();
  if (typeof refreshAiDrawer === 'function') refreshAiDrawer();
}

function updateDashboard() {
  updateFilePanel();
  updateCsvPanel();
  updateCodePanel();
  updateScopePanel();
  updateMasterPanel();
  updatePrefPanel();
  populateCompareTargetSelects();
  populateChoiceTargetSelect();
  updateComparePanel();
  updateStatusMessage();

  if (isCsvLoaded && isRosterLoaded && isMasterLoaded && analysisRows.length) {
    drawOverallDashboard();
    initializeDefaultReports();
    renderChoiceAnalysis();
  } else {
    resetDashboard();
  }
}

function initializeDefaultReports() {
  if (defaultReportsInitialized || !isCsvLoaded || !isRosterLoaded || !isMasterLoaded || !analysisRows.length) return;
  updateOfficeUnitAvailability();

  let defaultLocalUnit = 'office';
  if (isSingleSchoolScope()) {
    defaultLocalUnit = isClassUnitAvailable() ? 'class' : 'school';
  } else if (isSingleMunicipalityScope()) {
    defaultLocalUnit = 'municipality';
  }
  const unit = document.getElementById('regionUnitSelect');
  if (unit) unit.value = defaultLocalUnit;
  populateRegionTargetSelect(true);

  const lu = document.getElementById('compareLeftUnitSelect');
  const ru = document.getElementById('compareRightUnitSelect');
  if (lu) lu.value = 'pref';
  populateCompareTargetSelect('left');
  if (ru) ru.value = 'csv-all';
  populateCompareTargetSelect('right');

  const cu = document.getElementById('choiceUnitSelect');
  if (cu) cu.value = 'csv-all';
  populateChoiceTargetSelect();
  populateChoiceQuestionSelect();

  defaultReportsInitialized = true;
  if (document.getElementById('regionTargetSelect')?.value) drawRegionDashboard();
  drawCompareDashboard();
  renderChoiceAnalysis();
}

/* =========================================================
   4. メンテナンスタブ各パネル・ステータス表示更新
   ========================================================= */
function updateFilePanel() {
  document.getElementById('fileSummary').innerHTML =
    `<span>CSV：${isCsvLoaded ? '読み込み済み' : '未読み込み'}</span>` +
    `<span>名簿・答案番号Excel：${isRosterLoaded ? '読み込み済み' : '未読み込み'}</span>` +
    `<span>名簿クラス情報：${isRosterGroupAvailable ? 'あり（' + rosterGroupStats.groups.size + 'クラス：学校モード）' : 'なし（委員会モード）'}</span>` +
    `<span>共通マスタ：${isMasterLoaded ? '読み込み済み' : '未読み込み'}</span>` +
    `<span>箱ひげ図ライブラリ：${isBoxplotLibraryLoaded() ? '読み込み済み' : '未読み込み'}</span>`;

  document.getElementById('fileDetail').innerHTML =
    `共通マスタ読み込み元：${escapeHtml(masterSource)}<br>` +
    `調査名：${escapeHtml(getSurveyTitle())}<br>` +
    `${getMasterConfigStatusHtml()}`;
}

function updateCsvPanel() {
  document.getElementById('csvSummary').innerHTML =
    `<span>CSV総行数：${csvStats.rawRows}</span>` +
    `<span>最終回受検フラグあり：${csvStats.finalRows}</span>` +
    `<span>最終回受検フラグなし（集計対象外）：${csvStats.nonFinalRows}</span>` +
    `<span>分析対象行：${csvStats.analysisRows}</span>` +
    `<span>CSV内学校コード数：${csvStats.usedSchoolCodes.size}</span>` +
    `<span>対応済み：${csvStats.matchedRows}</span>` +
    `<span>未対応：${csvStats.unmatchedRows}</span>`;

  document.getElementById('csvDetail').innerHTML =
    `<strong>集計対象仕様</strong><br>` +
    `「最終回受検フラグ」が「○」の行だけを分析・集計対象とし、空欄の行は対象外とします。<br><br>` +
    `<strong>学校コード取得仕様</strong><br>` +
    `CSVの「学校コード」列は使用しません。CSVの「調査用児童生徒番号_調査用児童生徒番号」列の左6桁を県独自の学校コードとして使用します。<br><br>` +
    `<strong>対応済みサンプル</strong><br>` +
    `${csvStats.matchedSamples.map(x => `・${escapeHtml(x.code)} / ${escapeHtml(x.office)} / ${escapeHtml(x.municipality)} / ${escapeHtml(x.schoolName)}`).join('<br>') || 'なし'}<br><br>` +
    `<strong>未対応コード</strong><br>` +
    `${[...csvStats.unmatchedCodes].map(x => `× ${escapeHtml(x)}`).join('<br>') || '未対応コードはありません。'}`;
}

function updateCodePanel() {
  document.getElementById('codeSummary').innerHTML =
    `<span>小学校コード：${codeStats.elementary}</span>` +
    `<span>中学校コード：${codeStats.junior}</span>` +
    `<span>総コード：${codeStats.total}</span>` +
    `<span>教育事務所数：${codeStats.offices.size}</span>` +
    `<span>市町村数：${codeStats.municipalities.size}</span>` +
    `<span>学校数：${codeStats.schools.size}</span>`;

  document.getElementById('codeDetail').innerHTML =
    codeStats.samples.map(x =>
      `・${escapeHtml(x.code)} / ${escapeHtml(x.office)} / ${escapeHtml(x.municipality)} / ${escapeHtml(x.schoolName)} / ${escapeHtml(x.type)}`
    ).join('<br>') || '学校コード対応Excelはまだ読み込まれていません。';
}

function updateScopePanel() {
  document.getElementById('scopeSummary').innerHTML =
    `<span>CSV内教育事務所：${scopeStats.offices.size}</span>` +
    `<span>CSV内市町村：${scopeStats.municipalities.size}</span>` +
    `<span>CSV内学校：${scopeStats.schools.size}</span>` +
    `<span>CSV内学校コード：${scopeStats.schoolCodes.size}</span>`;

  document.getElementById('scopeDetail').innerHTML =
    `<strong>教育事務所</strong><br>${[...scopeStats.offices].sort().map(escapeHtml).join('、') || '-'}<br><br>` +
    `<strong>市町村教育委員会</strong><br>${[...scopeStats.municipalities].sort().map(escapeHtml).join('、') || '-'}<br><br>` +
    `<strong>学校</strong><br>${[...scopeStats.schools].sort().slice(0, 80).map(escapeHtml).join('<br>') || '-'}`;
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

function updateMasterPanel() {
  document.getElementById('masterSummary').innerHTML =
    `<span>総行数：${masterStats.total}</span>` +
    `<span>分析対象：${masterStats.enabled}</span>` +
    `<span>問題単位：${masterStats.scoreTargets}</span>` +
    `<span>表示のみ：${masterStats.displayOnly}</span>` +
    `<span>除外：${masterStats.excluded}</span>` +
    `<span>CSVキー未設定：${masterStats.missingCsvKey}</span>` +
    `<span>CSV項目一致：${masterStats.csvHeaderTotal ? masterStats.csvHeaderMatched + ' / ' + masterStats.csvHeaderTotal : '-'}</span>`;

  const detail = masterStats.samples.map(q =>
    `・${escapeHtml(q.questionId)} ${escapeHtml(q.displayName)} / ${escapeHtml(q.area)} / 観点=${escapeHtml(q.aspect || '-')} / ${escapeHtml(q.csvItemKey)} / ${escapeHtml(q.aggregationUnit)} / 採点ルール=${escapeHtml(getEffectiveScoringRule(q) || '-')} / 満点${q.maxScore}`
  ).join('<br>') || '問題マスタはまだ読み込まれていません。';

  document.getElementById('masterDetail').innerHTML =
    getMasterConfigStatusHtml() +
    '<br><br><strong>CSV項目キー一致チェック</strong><br>' +
    getCsvHeaderMatchHtml() +
    '<br><br>' +
    detail;
}

function updatePrefPanel() {
  document.getElementById('prefSummary').innerHTML =
    `<span>県データ：${prefStats.loaded ? '読み込み済み' : '未読み込み'}</span>` +
    `<span>summary：${prefStats.counts.summary}</span>` +
    `<span>question：${prefStats.counts.question}</span>` +
    `<span>choice：${prefStats.counts.choice}</span>` +
    `<span>score_dist：${prefStats.counts.scoreDist}</span>` +
    `<span>title：${prefStats.counts.title}</span>`;

  document.getElementById('prefDetail').innerHTML = prefStats.loaded
    ? `読み込みシート：${escapeHtml(prefStats.sourceSheet || '-')}<br>` +
      `調査名：${escapeHtml(getSurveyTitle())}<br>` +
      `解答者数=${escapeHtml(prefStats.summary.participantCount ?? '')} / 平均点=${escapeHtml(prefStats.summary.averageScore ?? '')} / 満点=${escapeHtml(prefStats.summary.fullScore ?? '')}<br><br>` +
      `${prefStats.samples.map(x => `・${escapeHtml(x.q)} / ${escapeHtml(x.area)} / 正答率=${escapeHtml(x.rate)}%`).join('<br>')}`
    : '県データシートはまだ読み込まれていません。';
}

function updateComparePanel() {
  const f = info => !info
    ? '-'
    : `${escapeHtml(info.label)} / コード表:${info.existsInMaster ? 'あり' : 'なし'} / CSV:${info.existsInCsv ? 'あり' : 'なし'}`;

  document.getElementById('compareSummary').innerHTML =
    `<span>A：${escapeHtml(comparisonState.leftCode || '-')}</span>` +
    `<span>B：${escapeHtml(comparisonState.rightCode || '-')}</span>`;

  document.getElementById('compareDetail').innerHTML =
    `特別コード：pref=県データ、csv-all=読み込んだCSV全体<br>` +
    `学校コード一覧の90040岩手県は使用しません。<br><br>` +
    `A：${f(comparisonState.leftInfo)}<br>` +
    `B：${f(comparisonState.rightInfo)}`;
}

function updateStatusMessage() {
  const e = document.getElementById('statusMessage');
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