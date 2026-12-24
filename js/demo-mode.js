/* =========================================================
   体験版（デモモード）制御モジュール（全4ツール共用）
   ========================================================= */
let isDemoMode = false;
let isDemoLoading = false;
let demoTimers = [];

function cancelDemoTimers() {
  demoTimers.forEach(id => clearTimeout(id));
  demoTimers = [];
  isDemoLoading = false;
}

function getDemoToggleEl() {
  return document.getElementById('demoModeToggle');
}

function updateDemoBadgeVisibility() {
  const badge = document.getElementById('demoModeBadge');
  if (badge) badge.hidden = !isDemoMode;
}

function hasAnyLoadedRealData() {
  return !!(
    isMasterLoaded ||
    isCsvLoaded ||
    isRosterLoaded ||
    (Array.isArray(allRows) && allRows.length > 0) ||
    (Array.isArray(analysisRows) && analysisRows.length > 0)
  );
}

function clearFileInputValues() {
  ['masterFileInput', 'csvFileInput', 'rosterFileInput', 'subjectCsvFiles'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
}

function setDemoStepMessage(text, tone = 'loading') {
  const message = document.getElementById('statusMessage');
  if (!message) return;
  message.textContent = text;
  if (tone === 'done') {
    message.style.borderLeftColor = '#27ae60';
    message.style.background = '#effaf3';
  } else if (tone === 'warn') {
    message.style.borderLeftColor = '#d63031';
    message.style.background = '#fff2f2';
  } else {
    message.style.borderLeftColor = '#e67e22';
    message.style.background = '#fff7e8';
  }
}

function resetAllDashboardState() {
  cancelDemoTimers();

  if (typeof charts === 'object' && charts) {
    Object.values(charts).forEach(c => {
      if (c && typeof c.destroy === 'function') c.destroy();
    });
  }
  charts = {};

  allRows = [];
  analysisRows = [];
  csvHeaders = [];
  isMasterLoaded = false;
  isCsvLoaded = false;
  isRosterLoaded = false;
  isSubjectConfirmed = false;
  currentMasterWorkbook = null;
  currentSubjectSlotOverride = '';
  masterSource = '未読み込み';
  masterConfig = createDefaultMasterConfig();
  defaultReportsInitialized = false;

  schoolCodeMap = {};
  studentGroupMap = {};
  studentInfoMap = {};
  hasStudentNames = false;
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

  matchStats = {
    csvCount: 0,
    memberCount: 0,
    matchedCount: 0,
    unmatchedCount: 0,
    unmatchedIds: [],
    matchedSamples: []
  };

  normalizedStats = {
    rawRows: 0,
    finalRows: 0,
    nonFinalRows: 0,
    analysisRows: 0,
    samples: [],
    scoreDiagnostics: null
  };

  comparisonState = {
    leftCode: '',
    rightCode: '',
    questionId: '',
    leftInfo: null,
    rightInfo: null
  };

  if (typeof resetMasterData === 'function') resetMasterData();

  if (isQuestionMode()) {
    questionItems = [];
    questionItemMap = {};
    questionChoiceMeta = {};
    if (typeof resetSubjectMasterData === 'function') resetSubjectMasterData();
    if (typeof clearSubjectCsvState === 'function') clearSubjectCsvState(true);
  }

  clearFileInputValues();

  setLoadedFileName('master', '未読み込み', false);
  setLoadedFileName('csv', isQuestionMode() ? 'Bのファイルを先に読み込んでください' : '対象教科を確認してください', false);
  setLoadedFileName('roster', isQuestionMode() ? 'Eのファイルを先に読み込んでください' : 'CまたはDのファイルを先に読み込んでください', false);

  const subSel = document.getElementById('subjectSlotSelect');
  if (subSel) {
    subSel.innerHTML = '<option value="">共通マスタを読み込んでください</option>';
    subSel.disabled = true;
  }

  ['masterDropZone', 'subjectStep', 'csvDropZone', 'rosterDropZone'].forEach(id => {
    const z = document.getElementById(id);
    if (z) {
      z.removeAttribute('aria-busy');
      delete z.dataset.loading;
      z.classList.remove('loading', 'loaded', 'error', 'dragover');
    }
  });

  if (typeof applyMaintenanceTabVisibility === 'function') applyMaintenanceTabVisibility();
  if (typeof updateOfficeUnitAvailability === 'function') updateOfficeUnitAvailability();
  if (typeof updateGuidedLoadState === 'function') updateGuidedLoadState();
  if (typeof updateDashboard === 'function') updateDashboard();
  if (typeof closeAiDrawer === 'function') closeAiDrawer();
  if (typeof refreshAiDrawer === 'function') refreshAiDrawer();
  updateDashboardTitle();
}

function setDemoModeControlsLocked(locked) {
  ['masterFileInput', 'csvFileInput', 'rosterFileInput', 'subjectSlotSelect', 'confirmSubjectButton', 'subjectCsvFiles', 'clearSubjectCsvButton'].forEach(id => {
    const el = document.getElementById(id);
    if (el && locked) el.disabled = true;
  });
}

function startDemoModeSequence() {
  resetAllDashboardState();
  isDemoMode = true;
  isDemoLoading = true;
  updateDemoBadgeVisibility();
  setDemoModeControlsLocked(true);

  const steps = isQuestionMode()
    ? [
        { zone: 'masterDropZone', nameKind: 'master', step: '手順1', loadingText: '体験版データを準備中…', doneText: '✓ 手順1　体験版読み込み済み', fileLabel: '【体験版】M_共通マスタ（架空）', msg: '体験版データを準備しています（1/4）：Bの共通マスタ…' },
        { zone: 'csvDropZone', nameKind: 'csv', step: '手順2', loadingText: '体験版データを準備中…', doneText: '✓ 手順2　体験版読み込み済み', fileLabel: '【体験版】E_質問調査データ（架空）', msg: '体験版データを準備しています（2/4）：Eの質問調査CSV…' },
        { zone: 'rosterDropZone', nameKind: 'roster', step: '手順3', loadingText: '体験版データを準備中…', doneText: '✓ 手順3　体験版読み込み済み', fileLabel: '【体験版】A_名簿・学校コード（架空）', msg: '体験版データを準備しています（3/4）：Aの名簿・答案番号…' },
        { zone: 'crossSubjectStep3', nameKind: null, step: 'オプション', loadingText: '', doneText: '', fileLabel: '', msg: '体験版データを準備しています（4/4）：クロス分析用教科データ…' }
      ]
    : [
        { zone: 'masterDropZone', nameKind: 'master', step: '手順1', loadingText: '体験版データを準備中…', doneText: '✓ 手順1　体験版読み込み済み', fileLabel: '【体験版】B_共通マスタ（架空）', msg: '体験版データを準備しています（1/4）：Bの共通マスタ…' },
        { zone: 'subjectStep', nameKind: null, step: '手順2', loadingText: '体験版教科を確認中…', doneText: '✓ 手順2　体験版確認済み', fileLabel: '', msg: '体験版データを準備しています（2/4）：対象教科の確認…' },
        { zone: 'csvDropZone', nameKind: 'csv', step: '手順3', loadingText: '体験版データを準備中…', doneText: '✓ 手順3　体験版読み込み済み', fileLabel: '【体験版】C_解答データ（架空）', msg: '体験版データを準備しています（3/4）：Cの解答CSV…' },
        { zone: 'rosterDropZone', nameKind: 'roster', step: '手順4', loadingText: '体験版データを準備中…', doneText: '✓ 手順4　体験版読み込み済み', fileLabel: '【体験版】A_名簿・学校コード（架空）', msg: '体験版データを準備しています（4/4）：Aの名簿・答案番号…' }
      ];

  const loadingMs = 420;
  const stepGapMs = 520;
  let elapsed = 0;

  steps.forEach((s, idx) => {
    const startAt = elapsed;
    const doneAt = startAt + loadingMs;

    demoTimers.push(setTimeout(() => {
      if (!isDemoMode) return;
      setDemoStepMessage(s.msg, 'loading');
      if (s.zone === 'crossSubjectStep3') {
        const opt = document.getElementById('crossSubjectStep3');
        if (opt) opt.classList.add('option-loading');
        return;
      }
      setStepVisual(s.zone, 'loading', s.step + '　' + s.loadingText);
      if (s.nameKind) setLoadedFileName(s.nameKind, '体験版データを読み込み中…', false);
    }, startAt));

    demoTimers.push(setTimeout(() => {
      if (!isDemoMode) return;
      if (s.zone === 'crossSubjectStep3') {
        const opt = document.getElementById('crossSubjectStep3');
        if (opt) {
          opt.classList.remove('option-loading');
          opt.classList.add('option-loaded');
        }
        return;
      }
      setStepVisual(s.zone, 'loaded', s.doneText);
      if (s.nameKind) setLoadedFileName(s.nameKind, s.fileLabel, true);
      if (s.zone === 'subjectStep') {
        const subSel = document.getElementById('subjectSlotSelect');
        if (subSel) {
          subSel.innerHTML = '<option value="教科1">算数（体験版）</option>';
          subSel.value = '教科1';
          subSel.disabled = true;
        }
        const btn = document.getElementById('confirmSubjectButton');
        if (btn) {
          btn.disabled = true;
          btn.textContent = '体験版で確認済み';
        }
      }
    }, doneAt));

    elapsed = doneAt + (idx < steps.length - 1 ? stepGapMs : 220);
  });

  demoTimers.push(setTimeout(() => {
    if (!isDemoMode) return;
    isDemoLoading = false;

    let applied = false;
    try {
      if (isQuestionMode() && typeof applyQuestionDemoData === 'function') {
        applied = applyQuestionDemoData();
      } else if (!isQuestionMode() && typeof applySubjectDemoData === 'function') {
        applied = applySubjectDemoData();
      }
    } catch (err) {
      console.error('体験版データ読み込みエラー:', err);
      exitDemoMode(false);
      alert('体験版データの準備中にエラーが発生しました。\n' + (err && err.message ? err.message : String(err)));
      return;
    }

    if (applied) {
      // 体験版完了後にファイル選択枠を有効にしておき、通常ファイル投入で終了確認できるようにする
      ['masterFileInput', 'csvFileInput', 'rosterFileInput'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.disabled = false;
      });
      setDemoStepMessage('体験版の準備が完了しました。上部のタブからすべての機能をお試しいただけます。（右上の赤い「体験版」表示中は架空データです）', 'done');
    } else {
      // Phase 1 仮動作（サンプルデータモジュール未接続時）
      ['masterFileInput', 'csvFileInput', 'rosterFileInput'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.disabled = false;
      });
      setDemoStepMessage('【Phase 1 確認中】体験版の演出・切替UIが動作しました。（サンプルデータは次フェーズで接続します）', 'done');
    }
  }, elapsed));
}

function exitDemoMode(showDoneMessage = true) {
  isDemoMode = false;
  updateDemoBadgeVisibility();
  const toggle = getDemoToggleEl();
  if (toggle) toggle.checked = false;

  const opt = document.getElementById('crossSubjectStep3');
  if (opt) opt.classList.remove('option-loading', 'option-loaded');

  resetAllDashboardState();
  const activeView = document.querySelector('.view-section.active');
  if (activeView && activeView.id !== 'files' && typeof switchTab === 'function') {
    switchTab('files');
  }
  if (showDoneMessage) {
    setDemoStepMessage('体験版を終了し、通常版に戻りました。手順1から実ファイルを読み込んでください。', 'warn');
  }
}

function handleDemoModeToggle() {
  const toggle = getDemoToggleEl();
  if (!toggle) return;

  if (toggle.checked) {
    if (isDemoMode) return;
    if (hasAnyLoadedRealData()) {
      const ok = confirm('現在読み込んでいるデータをクリアして、体験版（サンプルデータ）に切り替えますか？');
      if (!ok) {
        toggle.checked = false;
        return;
      }
    }
    startDemoModeSequence();
  } else {
    if (!isDemoMode) return;
    const msg = isDemoLoading
      ? '体験版の準備を中止し、通常版に戻りますか？'
      : '体験版を終了し、サンプルデータをクリアして通常版に戻りますか？';
    const ok = confirm(msg);
    if (!ok) {
      toggle.checked = true;
      return;
    }
    exitDemoMode(true);
  }
}

function guardDemoModeBeforeFileLoad(kind, file) {
  if (!isDemoMode) return true;
  const label = kind === 'master'
    ? '共通マスタExcel（B）'
    : kind === 'csv'
      ? (isQuestionMode() ? '質問調査CSV（E）' : '解答CSV（C/D）')
      : kind === 'subjectCsv'
        ? '追加の教科CSV（C/D）'
        : '名簿・答案番号Excel（A）';
  const ok = confirm(`体験版を終了し、サンプルデータをクリアして「${file ? file.name : label}」の読み込みへ進みますか？`);
  if (!ok) {
    clearFileInputValues();
    return false;
  }
  exitDemoMode(false);
  if (kind !== 'master') {
    clearFileInputValues();
    alert('体験版を終了しました。\n通常版では、まず手順1の「Bのファイル（共通マスタExcel）」から読み込んでください。');
    setDemoStepMessage('体験版を終了しました。手順1：赤く表示された「Bのファイル」から読み込んでください。', 'warn');
    return false;
  }
  return true;
}