/* =========================================================
   1. ファイル読み込みガイドUI・ドロップゾーン表示制御
   ========================================================= */
function setDependentFileInputsEnabled(enabled) {
  const csv = document.getElementById('csvFileInput');
  const roster = document.getElementById('rosterFileInput');
  if (csv) csv.disabled = !(enabled && isSubjectConfirmed);
  if (roster) roster.disabled = !(enabled && isSubjectConfirmed && isCsvLoaded);
  updateGuidedLoadState();
}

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

function setStepVisual(id, state, statusText) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove('current', 'loaded', 'disabled', 'error', 'dragover');
  el.classList.add(state);
  const statusId = id === 'masterDropZone'
    ? 'masterStepStatus'
    : id === 'subjectStep'
      ? 'subjectStepStatus'
      : id === 'csvDropZone'
        ? 'csvStepStatus'
        : 'rosterStepStatus';
  const status = document.getElementById(statusId);
  if (status) status.textContent = statusText;
}

function updateGuidedLoadState() {
  updateCsvFileIdentity();
  const subject = document.getElementById('subjectSlotSelect');
  const confirmBtn = document.getElementById('confirmSubjectButton');
  const csv = document.getElementById('csvFileInput');
  const roster = document.getElementById('rosterFileInput');

  if (!isMasterLoaded) {
    setStepVisual('masterDropZone', 'current', '手順1　ここを読み込み');
    setStepVisual('subjectStep', 'disabled', '手順2　Bの読み込み後に確認');
    setStepVisual('csvDropZone', 'disabled', '手順3　教科確認後に読み込み');
    setStepVisual('rosterDropZone', 'disabled', '手順4　CまたはDの読み込み後に読み込み');
    if (subject) subject.disabled = true;
    if (confirmBtn) confirmBtn.disabled = true;
    if (csv) csv.disabled = true;
    if (roster) roster.disabled = true;
    return;
  }

  setStepVisual('masterDropZone', 'loaded', '✓ 手順1　読み込み済み');
  if (!isSubjectConfirmed) {
    setStepVisual('subjectStep', 'current', '手順2　ここを確認');
    setStepVisual('csvDropZone', 'disabled', '手順3　教科確認後に読み込み');
    setStepVisual('rosterDropZone', 'disabled', '手順4　CまたはDの読み込み後に読み込み');
    if (subject) subject.disabled = false;
    if (confirmBtn) confirmBtn.disabled = false;
    if (csv) csv.disabled = true;
    if (roster) roster.disabled = true;
    return;
  }

  setStepVisual('subjectStep', 'loaded', '✓ 手順2　確認済み');
  if (subject) subject.disabled = false;
  if (confirmBtn) {
    confirmBtn.disabled = false;
    confirmBtn.textContent = 'この教科で確認済み';
  }

  if (!isCsvLoaded) {
    setStepVisual('csvDropZone', 'current', '手順3　ここを読み込み');
    setStepVisual('rosterDropZone', 'disabled', '手順4　CまたはDの読み込み後に読み込み');
    if (csv) csv.disabled = false;
    if (roster) roster.disabled = true;
    return;
  }

  setStepVisual('csvDropZone', 'loaded', '✓ 手順3　読み込み済み');
  if (csv) csv.disabled = false;

  if (!isRosterLoaded) {
    setStepVisual('rosterDropZone', 'current', '手順4　ここを読み込み');
    if (roster) roster.disabled = false;
    return;
  }

  setStepVisual('rosterDropZone', 'loaded', '✓ 手順4　読み込み済み');
  if (roster) roster.disabled = false;
}

function handleGuidedSubjectChange() {
  isSubjectConfirmed = false;
  const b = document.getElementById('confirmSubjectButton');
  if (b) b.textContent = 'この教科で進む';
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
  if (!label) return;
  let name = '解答CSV';
  if (masterConfig && masterConfig.hasSettings) {
    if (masterConfig.targetSubjectSlot === '教科2') {
      name = cleanText(masterConfig.subject2CsvLabel) || ((cleanText(masterConfig.subject2Name) || '教科2') + 'CSV');
    } else {
      name = cleanText(masterConfig.subject1CsvLabel) || ((cleanText(masterConfig.subject1Name) || '教科1') + 'CSV');
    }
  }
  label.textContent = name + '：';
  const title = document.getElementById('csvDropZoneTitle');
  if (title) title.textContent = name;
  updateCsvFileIdentity();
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
  allData = [];
  analysisData = [];
  csvHeaders = [];
  isCsvLoaded = false;
  normalizedStats = { rawRows: 0, finalRows: 0, nonFinalRows: 0, analysisRows: 0, samples: [], scoreDiagnostics: null };
  matchStats = { csvCount: 0, memberCount: Object.keys(studentInfoMap).length, matchedCount: 0, unmatchedCount: 0, unmatchedIds: [], matchedSamples: [] };
  const csv = document.getElementById('csvFileInput');
  if (csv) csv.value = '';
  setLoadedFileName('csv', '未読み込み', false);
  resetDashboardDisplay();
  updateMatchCheckPanel();
  updateNormalizedPanel();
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
    updateStatusMessage();
    updateAllDashboards();
  } catch (err) {
    console.error('対象教科変更エラー:', err);
    alert('対象教科の切り替え中にエラーが発生しました。共通マスタの設定シートと対象シートを確認してください。');
  }
}

function setDropZoneEnabled(id, enabled) {
  const z = document.getElementById(id);
  if (!z) return;
  if (!enabled) z.classList.remove('dragover');
}

function setLoadedFileName(kind, text, loaded) {
  const id = kind === 'master' ? 'masterFileName' : kind === 'csv' ? 'csvFileName' : 'rosterFileName';
  const zoneId = kind === 'master' ? 'masterDropZone' : kind === 'csv' ? 'csvDropZone' : 'rosterDropZone';
  const el = document.getElementById(id);
  const zone = document.getElementById(zoneId);
  if (el) el.textContent = text || '未読み込み';
  if (zone) zone.classList.toggle('loaded', !!loaded);
}

/* =========================================================
   2. タブ切り替え・全体更新・リセット
   ========================================================= */
function applyMaintenanceTabVisibility() {
  const button = document.getElementById('maintenanceTabButton');
  const view = document.getElementById('status');
  const visible = !!(masterConfig && masterConfig.maintenanceTabVisible);
  if (button) button.hidden = !visible;
  if (!visible && view && view.classList.contains('active')) {
    switchTab(isMasterLoaded ? 'personal' : 'files');
  }
}

function switchTab(id) {
  if (id === 'status' && !(masterConfig && masterConfig.maintenanceTabVisible)) {
    id = isMasterLoaded ? 'personal' : 'files';
  }
  const button = document.querySelector(`button[onclick="switchTab('${id}')"]`);
  const view = document.getElementById(id);
  if (!button || !view) return;
  document.querySelectorAll('.tab-button').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.view-section').forEach(s => s.classList.remove('active'));
  button.classList.add('active');
  view.classList.add('active');

  if (id === 'dotplot' && typeof drawDotplotDashboard === 'function') drawDotplotDashboard();
  if (id === 'spTable' && typeof drawSpTableDashboard === 'function') drawSpTableDashboard();
}

function resetDashboardDisplay() {
  const ps = document.getElementById('personalScore');
  const pn = document.getElementById('personalName');
  const psub = document.getElementById('personalScoreSubText');
  const pg = document.getElementById('personalGroupSelect');
  const u = document.getElementById('userSelect');
  const tb = document.getElementById('personalTableBody');

  if (ps) ps.textContent = '- 点';
  if (pn) pn.textContent = '氏名：-';
  if (psub) psub.textContent = '（-点満点）';
  if (pg) pg.innerHTML = '<option value="">-- クラスを選択 --</option>';
  if (u) {
    u.innerHTML = '<option value="">-- 先にクラスを選択してください --</option>';
    u.disabled = true;
  }
  updatePersonalNavigationButtons();
  if (tb) {
    tb.innerHTML = '<tr><td colspan="7" style="text-align:center;color:#999;padding:40px 0">クラスを選択し、その後に参加者を選択するとデータが表示されます</td></tr>';
  }
  Object.keys(charts).forEach(id => {
    if (charts[id]) {
      charts[id].destroy();
      charts[id] = null;
    }
  });
}

function updateAllDashboards() {
  if (!isCsvLoaded || !isRosterLoaded || !isMasterLoaded || !allData.length) {
    resetDashboardDisplay();
    updateFilePanel();
    updatePrefPanel();
    updateChoicePanel();
    updateStatusMessage();
    return;
  }
  buildAnalysisData();
  calculateAreaStats();
  setupPersonalView();
  if (typeof setupDotplotView === 'function') setupDotplotView();
  if (typeof setupSpTableView === 'function') setupSpTableView();
  updateFilePanel();
  updatePrefPanel();
  updateChoicePanel();
  updateStatusMessage();
}

/* =========================================================
   3. メンテナンスタブ各パネル・ステータス表示更新
   ========================================================= */
function updateFilePanel() {
  document.getElementById('fileSummary').innerHTML =
    `<span>CSV：${isCsvLoaded ? '読み込み済み' : '未読み込み'}</span>` +
    `<span>名簿：${isRosterLoaded ? '読み込み済み' : '未読み込み'}</span>` +
    `<span>問題マスタ：${isMasterLoaded ? '読み込み済み' : '未読み込み'}</span>` +
    `<span>県データ：${prefStats.loaded ? '読み込み済み' : '未読み込み'}</span>` +
    `<span>箱ひげ図ライブラリ：${getBoxplotLibraryStatusText()}</span>`;

  document.getElementById('fileDetail').innerHTML =
    `共通マスタ読み込み元：${escapeHtml(masterSource)}<br>` +
    `調査名：${escapeHtml(getSurveyTitle())}<br>` +
    `${getMasterConfigStatusHtml()}<br>` +
    `箱ひげ図ライブラリ：${getBoxplotLibraryStatusText()}<br>` +
    `参照ファイル：./lib/chartjs-chart-boxplot.umd.min.js`;
}

function updateMatchCheckPanel() {
  document.getElementById('matchSummary').innerHTML =
    `<span>初回受検行：${matchStats.csvCount}</span>` +
    `<span>名簿件数：${matchStats.memberCount}</span>` +
    `<span>突合済み：${matchStats.matchedCount}</span>` +
    `<span>未突合：${matchStats.unmatchedCount}</span>`;

  document.getElementById('matchDetail').innerHTML =
    (matchStats.matchedSamples.map(s =>
      `○ ${escapeHtml(s.answerId)}：${escapeHtml(s.group)}組 ${escapeHtml(s.number)}番 ${escapeHtml(s.name)}`
    ).join('<br>') || '突合済みサンプルはまだありません。') +
    '<br><br>' +
    (matchStats.unmatchedIds.map(id => `× ${escapeHtml(id)}`).join('<br>') || '未突合IDのサンプルはありません。');
}

function getCsvHeaderMatchHtml() {
  if (!masterStats.csvHeaderTotal) return '解答CSV未読み込み、または照合対象がありません。';
  let html = '一致：' + masterStats.csvHeaderMatched + ' / ' + masterStats.csvHeaderTotal;
  if (masterStats.csvHeaderMissing.length) {
    html += '<br>未一致サンプル：<br>' + masterStats.csvHeaderMissing.map(x => '× ' + escapeHtml(x)).join('<br>');
  }
  return html;
}

function updateMasterPanel() {
  const ad = getAspectDiagnostics();
  document.getElementById('masterSummary').innerHTML =
    `<span>総行数：${masterStats.total}</span>` +
    `<span>分析対象：${masterStats.enabled}</span>` +
    `<span>問題単位：${masterStats.scoreTargets}</span>` +
    `<span>表示のみ：${masterStats.displayOnly}</span>` +
    `<span>除外：${masterStats.excluded}</span>` +
    `<span>CSVキー未設定：${masterStats.missingCsvKey}</span>` +
    `<span>CSV項目一致：${masterStats.csvHeaderTotal ? masterStats.csvHeaderMatched + ' / ' + masterStats.csvHeaderTotal : '-'}</span>` +
    `<span>観点設定済み：${ad.configured}問</span>` +
    `<span>観点未設定：${ad.missing}問</span>` +
    `<span>観点数：${ad.count}</span>`;

  const sampleHtml = masterStats.samples.length
    ? masterStats.samples.map(q =>
        `・${escapeHtml(q.questionId)} ${escapeHtml(q.displayName)} / CSV種別=${escapeHtml(q.csvType || '-')} / 領域=${escapeHtml(q.area || '-')} / 観点=${escapeHtml(q.aspect || '-')} / ${escapeHtml(q.questionType)} / ${escapeHtml(q.csvItemKey)} / 集計単位=${escapeHtml(q.aggregationUnit)} / 満点${q.maxScore} / ${escapeHtml(getMasterJudgeMemo(q))}`
      ).join('<br>')
    : '問題マスタはまだ読み込まれていません。';

  const aspectHtml = ad.count
    ? ad.details.map(x =>
        `・${escapeHtml(x.name)}：${x.count}問 / 配点合計${x.maxScore}点 / 県正答率取得${x.prefAvailable}問${x.prefMissing.length ? ` / 県正答率なし：${x.prefMissing.map(escapeHtml).join('、')}` : ''}`
      ).join('<br>')
    : '観点設定はありません。';

  const missingHtml = ad.missingQuestions.length
    ? ad.missingQuestions.map(q => `・${escapeHtml(q)} ${escapeHtml(getQuestionMaster(q)?.displayName || '')}`).join('<br>')
    : '観点未設定問題はありません。';

  document.getElementById('masterDetail').innerHTML =
    getMasterConfigStatusHtml() +
    '<br><br><strong>CSV項目キー一致チェック</strong><br>' + getCsvHeaderMatchHtml() +
    '<br><br><strong>観点設定診断</strong><br>観点一覧：' + (ad.aspects.length ? ad.aspects.map(escapeHtml).join(' / ') : '-') +
    '<br>県正答率取得可能：' + ad.prefAvailable + '問 / 県正答率なし：' + ad.prefMissing.length + '問<br>' + aspectHtml +
    '<br><br><strong>観点未設定問題</strong><br>' + missingHtml +
    '<br><br><strong>問題マスタサンプル</strong><br>' + sampleHtml;
}

function updateChoicePanel() {
  const summary = document.getElementById('choiceSummary');
  const detail = document.getElementById('choiceDetail');
  if (!summary || !detail) return;

  const d = getSchoolChoiceDiagnostics();
  const c = d.counts;
  summary.innerHTML =
    `<span>選択式：${c['選択式'] || 0}問</span>` +
    `<span>複数選択式：${c['複数選択式'] || 0}問</span>` +
    `<span>記述式・手動採点：${c['記述式・手動採点'] || 0}問</span>` +
    `<span>短答式・自動採点：${c['短答式・自動採点'] || 0}問</span>` +
    `<span>現在の教科で使用する選択肢：${d.usedChoiceRows}件</span>` +
    `<span>現在の教科で使用する解答類型：${d.usedAnswerTypeRows}件</span>` +
    `<span>診断警告：${d.issues.length + d.warnings.length}件</span>`;

  const status = d.issues.length
    ? '<strong style="color:#c0392b">要確認</strong>'
    : d.warnings.length
      ? '<strong style="color:#b26a00">注意事項あり</strong>'
      : '<strong style="color:#1e8449">重大な設定不整合はありません。</strong>';
  const issues = d.issues.length ? d.issues.map(x => '× ' + escapeHtml(x)).join('<br>') : '× 該当なし';
  const warnings = d.warnings.length ? d.warnings.map(x => '△ ' + escapeHtml(x)).join('<br>') : '△ 該当なし';
  const unclassified = d.unclassified.length ? d.unclassified.map(escapeHtml).join('、') : 'なし';

  detail.innerHTML =
    `${status}<br><br><strong>分析対象問題</strong><br>` +
    `合計：${d.questions}問 / 県比較データ登録問題：${d.prefQuestions}問<br>` +
    `選択式：${c['選択式'] || 0}問 / 複数選択式：${c['複数選択式'] || 0}問 / 記述式・手動採点：${c['記述式・手動採点'] || 0}問 / 短答式・自動採点：${c['短答式・自動採点'] || 0}問<br><br>` +
    `<strong>マスタ読込</strong><br>` +
    `共通マスタ全体：選択肢 ${d.choiceRows}件 / 解答類型 ${d.answerTypeRows}件<br>` +
    `現在の教科で使用：選択肢 ${d.usedChoiceRows}件 / 解答類型 ${d.usedAnswerTypeRows}件（正答類型 ${d.usedAnswerTypeCorrect}件 / 無解答類型 ${d.usedAnswerTypeBlank}件）<br>` +
    `<small>他教科・質問調査で使用するマスタ行は、現在の教科の警告判定から除外しています。</small><br><br>` +
    `<strong>実データ診断</strong><br>` +
    `マスタ外選択肢：${d.outsideChoice}件 / マスタ外解答類型：${d.outsideTypes}件<br>` +
    `CSV正誤と解答類型マスタの比較：${d.manualCompared}件 / 不一致：${d.manualMismatch}件<br><br>` +
    `<strong>要確認</strong><br>${issues}<br><br><strong>注意事項</strong><br>${warnings}<br><br>` +
    `<strong>分析対象外の問題単位</strong><br>${unclassified}`;
}

function updatePrefPanel() {
  const s = document.getElementById('prefSummary');
  const d = document.getElementById('prefDetail');
  if (!s) return;

  s.innerHTML =
    `<span>県データ：${prefStats.loaded ? '読み込み済み' : '未読み込み'}</span>` +
    `<span>summary：${prefStats.counts.summary}</span>` +
    `<span>question：${prefStats.counts.question}</span>` +
    `<span>choice：${prefStats.counts.choice || 0}</span>` +
    `<span>score_dist：${prefStats.counts.scoreDist}</span>` +
    `<span>title：${prefStats.counts.title || 0}</span>` +
    `<span>問題一致：${prefStats.matchedQuestions}</span>` +
    `<span>問題不一致：${prefStats.missingQuestions.length}</span>` +
    `<span>領域不一致：${prefStats.areaMismatches.length}</span>`;

  if (!d) return;
  if (!prefStats.loaded) {
    d.innerHTML = '県データシートはまだ読み込まれていません。';
    return;
  }

  const sum = prefStats.summary;
  d.innerHTML =
    `<strong>県サマリー</strong><br>` +
    `読み込みシート：${escapeHtml(prefStats.sourceSheet || '-')}<br>` +
    `調査名：${escapeHtml(getSurveyTitle())}<br>` +
    `対象：${escapeHtml(prefStats.targetName || '県全体')} / 解答者数=${escapeHtml(sum.participantCount ?? '')} / 平均点=${escapeHtml(sum.averageScore ?? '')} / Q1=${escapeHtml(sum.q1 ?? '')} / 中央値=${escapeHtml(sum.median ?? '')} / Q3=${escapeHtml(sum.q3 ?? '')} / 満点=${escapeHtml(sum.fullScore ?? '')}<br><br>` +
    `<strong>問題別正答率サンプル</strong><br>${prefStats.samples.map(x => `・${escapeHtml(x.q)} / ${escapeHtml(x.area)} / 正答率=${escapeHtml(x.rate)}%`).join('<br>')}<br><br>` +
    `<strong>問題番号不一致</strong><br>${prefStats.missingQuestions.length ? prefStats.missingQuestions.map(x => `× ${escapeHtml(x)}`).join('<br>') : '問題番号不一致はありません。'}<br><br>` +
    `<strong>領域不一致</strong><br>${prefStats.areaMismatches.length ? prefStats.areaMismatches.map(x => `△ ${escapeHtml(x)}`).join('<br>') : '領域不一致はありません。'}<br><br>` +
    `<strong>正答率チェック</strong><br>${prefStats.invalidRates.length ? prefStats.invalidRates.map(x => `! ${escapeHtml(x)}`).join('<br>') : '正答率の範囲外・不正値はありません。'}`;
}

function updateNormalizedPanel() {
  document.getElementById('normalizedSummary').innerHTML =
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
    document.getElementById('normalizedDetail').innerHTML = sampleHtml;
    return;
  }

  const mismatchHtml = d.samples.length
    ? d.samples.map(x => `・${escapeHtml(x.answerId)} / ${escapeHtml(x.group)}組 ${escapeHtml(x.number)}番 / 再構成 ${x.reconstructed}点 / CSV ${x.csv}点 / 差 ${x.diff > 0 ? '+' : ''}${x.diff}点${x.causes?.length ? `<br>　原因：${x.causes.map(escapeHtml).join('、')}` : ''}`).join('<br>')
    : '得点不一致サンプルはありません。';

  const issueHtml = d.questionIssueList.length
    ? d.questionIssueList.map(x => {
        const parts = [];
        if (x.correctLow) parts.push(`正答だがCSV得点が再構成得点より低い：${x.correctLow}件`);
        if (x.correctHigh) parts.push(`正答だがCSV得点が再構成得点より高い：${x.correctHigh}件`);
        if (x.incorrectPositive) parts.push(`誤答だがCSV得点が0より高い：${x.incorrectPositive}件`);
        if (x.scoreMissing) parts.push(`CSV問題別得点なし：${x.scoreMissing}件`);
        if (x.maxMismatch) parts.push(`CSV問題別満点とマスタ配点が不一致：${x.maxMismatch}件`);
        if (x.maxMissing) parts.push(`CSV問題別満点なし：${x.maxMissing}件`);
        return `・${escapeHtml(x.questionId)} ${escapeHtml(x.label)}：${x.total}人<br>　${parts.join(' / ')}`;
      }).join('<br>')
    : '問題別不一致はありません。';

  const ad = getOverallAspectDiagnostics();
  const aspectHtml = ad.details.length
    ? ad.details.map(x =>
        `<strong>${escapeHtml(x.name)}</strong><br>` +
        `対象問題：${x.questionCount}問 / 1人当たり配点：${formatDiagnosticNumber(x.perPersonMax)}点<br>` +
        `問題一覧：${x.questionLabels.map(escapeHtml).join('、')}<br>` +
        `学校得点合計：${formatDiagnosticNumber(x.schoolScore)}点 / 学校満点合計：${formatDiagnosticNumber(x.schoolMax)}点 / 学校正答率：${formatDiagnosticNumber(x.schoolRate)}%<br>` +
        `県正答率：${formatDiagnosticNumber(x.prefRate)}% / 県正答率取得：${x.prefAvailable} / ${x.questionCount}問${x.prefMissing.length ? ` / 県正答率なし：${x.prefMissing.map(escapeHtml).join('、')}` : ''}`
      ).join('<br><br>')
    : '観点別に集計する情報はありません。';

  let consistencyHtml = `観点設定済み問題の配点合計：${formatDiagnosticNumber(ad.aspectPerPersonMax)}点 / 設定済み問題配点合計：${formatDiagnosticNumber(ad.configuredPerPersonMax)}点 / 判定：${ad.perPersonMatch ? '一致' : '不一致'}`;
  if (ad.complete) {
    consistencyHtml +=
      `<br>観点別配点合計：${formatDiagnosticNumber(ad.aspectPerPersonMax)}点 / 全体満点：${formatDiagnosticNumber(ad.overallPerPersonMax)}点 / 判定：${ad.overallPerPersonMatch ? '一致' : '不一致'}` +
      `<br>観点別学校得点合計：${formatDiagnosticNumber(ad.aspectSchoolScore)}点 / 全体再構成得点：${formatDiagnosticNumber(ad.overallSchoolScore)}点 / 判定：${ad.schoolScoreMatch ? '一致' : '不一致'}` +
      `<br>観点別学校満点合計：${formatDiagnosticNumber(ad.aspectSchoolMax)}点 / 全体再構成満点：${formatDiagnosticNumber(ad.overallSchoolMax)}点 / 判定：${ad.schoolMaxMatch ? '一致' : '不一致'}`;
  } else {
    consistencyHtml += `<br>観点未設定問題があるため、観点別合計と全体合計の完全一致判定は行いません。<br>観点未設定：${ad.missingQuestions.map(escapeHtml).join('、')}`;
  }

  document.getElementById('normalizedDetail').innerHTML =
    `<strong>集計対象サンプル</strong><br>${sampleHtml}<br><br>` +
    `<strong>再構成得点診断</strong><br>比較可能：${d.scoreCompared}人 / 一致：${d.scoreMatched}人 / 不一致：${d.scoreMismatched}人 / CSV合計得点なし：${d.scoreMissing}人<br>` +
    `再構成得点合計：${d.reconstructedTotal}点 / CSV合計得点合計：${d.csvTotal}点 / 差の合計：${d.differenceTotal > 0 ? '+' : ''}${d.differenceTotal}点<br>` +
    `満点比較可能：${d.maxCompared}人 / 一致：${d.maxMatched}人 / 不一致：${d.maxMismatched}人 / CSV満点なし：${d.maxMissing}人<br>` +
    `再構成満点合計：${d.reconstructedMaxTotal}点 / CSV満点合計：${d.csvMaxTotal}点<br><br>` +
    `<strong>問題別不一致原因</strong><br>${issueHtml}<br><br>` +
    `<strong>得点不一致サンプル（最大5件）</strong><br>${mismatchHtml}<br><br>` +
    `<strong>観点別集計確認（学校全体）</strong><br>${aspectHtml}<br><br>` +
    `<strong>観点別整合性チェック</strong><br>${consistencyHtml}<br><br>` +
    `<small>県観点別正答率＝Σ（問題別県正答率×問題マスタ配点）÷県正答率を取得できた問題の配点合計。診断表示は小数第3位、内部計算は丸め前の値を使用します。</small>`;
}

function updateStatusMessage() {
  const el = document.getElementById('statusMessage');
  if (isCsvLoaded && isRosterLoaded && isMasterLoaded && isSubjectConfirmed) {
    el.style.display = 'block';
    el.className = 'status-message file-load-status ready';
    el.textContent = 'すべての準備が完了しました。上部のタブから個人レポートや指導支援機能を確認できます。';
  } else {
    el.style.display = 'block';
    el.className = 'status-message file-load-status waiting';
    if (!isMasterLoaded) el.textContent = '手順1：赤く表示された「Bのファイル」を読み込んでください。';
    else if (!isSubjectConfirmed) el.textContent = '手順2：対象教科を確認し、「この教科で進む」を押してください。';
    else if (!isCsvLoaded) el.textContent = '手順3：赤く表示された「' + getSelectedCsvFileLetter() + 'のファイル」を読み込んでください。';
    else el.textContent = '手順4：赤く表示された「Aのファイル」を読み込んでください。';
  }
}