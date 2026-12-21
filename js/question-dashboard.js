/* =========================================================
   1. 質問調査用 チャート共通・プラグイン
   ========================================================= */
const questionBarLabel = {
  id: 'questionBarLabel',
  afterDatasetsDraw(c) {
    const { ctx } = c;
    c.data.datasets.forEach((ds, di) => {
      const meta = c.getDatasetMeta(di);
      if (meta.hidden) return;
      meta.data.forEach((b, i) => {
        const v = ds.data[i];
        if (v == null) return;
        ctx.save();
        ctx.fillStyle = '#2c3e50';
        ctx.font = 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(v, b.x, b.y - 5);
        ctx.restore();
      });
    });
  }
};

function drawQuestionChart(id, type, labels, datasets, title, plugins = []) {
  const c = document.getElementById(id);
  if (!c || typeof Chart === 'undefined') return;
  if (charts[id]) charts[id].destroy();
  charts[id] = new Chart(c.getContext('2d'), {
    type,
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: { title: { display: true, text: title } },
      scales: type === 'bar' ? { y: { beginAtZero: true, grace: '15%' } } : {}
    },
    plugins
  });
}

function drawAnswerBarChart(id, title, summary) {
  const questionId = summary.item.questionId;
  if (!summary || summary.isFree) {
    if (charts[id]) {
      charts[id].destroy();
      charts[id] = null;
    }
    return;
  }
  const choices = getChoiceSet(summary, true);
  const labels = choices.map(v => shortChoiceLabel(summary.item.questionId, v, 4));
  const fullLabels = choices.map(v => getQuestionChoiceDisplay(summary.item.questionId, v));
  const schoolData = choices.map(v => percent(summary.counts[v] || 0, summary.denom));
  const datasets = [{
    type: 'bar',
    label: 'CSV全体割合 (%)',
    data: schoolData,
    backgroundColor: 'rgba(52,152,219,.65)',
    borderColor: '#3498db',
    borderWidth: 1,
    order: 2
  }];
  const pref = getPrefDist(summary.item.questionId);
  if (Object.keys(pref).length) {
    datasets.push({
      type: 'line',
      label: '県割合 (%)',
      data: choices.map(v => getPrefResponseRate(questionId, v)),
      borderColor: '#7f8c8d',
      backgroundColor: '#7f8c8d',
      borderWidth: 3,
      pointRadius: 4,
      pointHoverRadius: 5,
      tension: .2,
      fill: false,
      order: 1
    });
  }
  const c = document.getElementById(id);
  if (!c || typeof Chart === 'undefined') return;
  if (charts[id]) charts[id].destroy();
  const prompt = getQuestionPrompt(summary.item.questionId);
  charts[id] = new Chart(c.getContext('2d'), {
    type: 'bar',
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: {
        title: { display: true, text: title },
        subtitle: {
          display: !!prompt,
          text: wrapTextForSubtitle(prompt, 42, 2),
          color: '#555',
          font: { size: 11 },
          padding: { bottom: 8 }
        },
        tooltip: {
          callbacks: {
            title(items) {
              const i = items && items.length ? items[0].dataIndex : 0;
              return fullLabels[i] || labels[i] || '';
            },
            label(ctx) {
              const raw = ctx.raw;
              return `${ctx.dataset.label}: ${raw == null ? '-' : Number(raw).toFixed(1) + '%'}`;
            }
          }
        }
      },
      scales: {
        y: { beginAtZero: true, grace: '15%', title: { display: true, text: '割合 (%)' } },
        x: { ticks: { autoSkip: false, maxRotation: 0, minRotation: 0 } }
      }
    },
    plugins: [questionBarLabel]
  });
}

function formatSummaryContent(s) {
  const prompt = getQuestionPrompt(s.item.questionId);
  let inner = '';
  if (s.isFree) {
    inner = s.samples.length
      ? `<div class="free-samples">${s.samples.map(x => `<div>・${escapeHtml(x)}</div>`).join('')}</div>`
      : '<span class="muted">回答サンプルはありません。</span>';
  } else {
    const choices = getChoiceSet(s, true);
    if (!choices.length) {
      inner = '<span class="muted">回答はありません。</span>';
    } else {
      inner = choices.slice(0, 12).map(v => {
        const label = getQuestionChoiceDisplay(s.item.questionId, v);
        const keyPart = label === v ? '' : ` <span class="muted">（${escapeHtml(v)}）</span>`;
        return `${escapeHtml(label)}${keyPart}：${s.counts[v] || 0}人（${percent(s.counts[v] || 0, questionRateDenom(s)).toFixed(1)}%）`;
      }).join('<br>');
    }
  }
  return `${prompt ? `<div style="margin-bottom:6px"><strong>質問文：</strong>${escapeHtml(prompt)}</div>` : ''}${inner}`;
}

/* =========================================================
   2. セレクトボックス・レポート連動・ステータス制御
   ========================================================= */
function populateQuestionSelects() {
  ['regionQuestionSelect', 'compareQuestionSelect'].forEach(id => {
    const sel = document.getElementById(id);
    if (!sel) return;
    const cur = sel.value;
    sel.innerHTML = '<option value="">-- 質問を選択 --</option>';
    questionItems.forEach(m => {
      const o = document.createElement('option');
      o.value = m.questionId;
      o.textContent = `${m.questionId} ${m.displayName}`;
      sel.appendChild(o);
    });
    if (cur && questionItemMap[cur]) sel.value = cur;
  });
}

function populateRegionTargetSelect(selectFirstIfNeeded = true) {
  const sel = document.getElementById('regionTargetSelect');
  if (!sel) return;
  const unit = document.getElementById('regionUnitSelect')?.value || (isSchoolRole() ? 'school' : 'office');
  const previous = sel.value;
  if (unit === 'pref') {
    sel.innerHTML = '<option value="pref">県全体</option>';
    sel.disabled = true;
    sel.value = 'pref';
    return;
  }
  sel.disabled = false;
  let values = [];
  if (unit === 'office') values = [...scopeStats.offices];
  else if (unit === 'class') values = scopeStats && scopeStats.groups ? [...scopeStats.groups] : [];
  else if (unit === 'school') {
    values = [...scopeStats.schools];
    if (!values.length && isSchoolRole() && analysisRows.length) {
      values = [analysisRows[0]?.schoolName || analysisRows[0]?.schoolCode || '自校'];
    }
  } else {
    values = [...scopeStats.municipalities];
  }

  if (unit === 'class') values.sort(naturalGroupCompare);
  else values.sort((a, b) => String(a).localeCompare(String(b), 'ja', { numeric: true }));

  sel.innerHTML = '';
  values.forEach(v => {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = unit === 'class' ? formatGroupLabel(v) : v;
    sel.appendChild(o);
  });
  if (previous && values.includes(previous)) sel.value = previous;
  else if (selectFirstIfNeeded && values.length) sel.value = values[0];
  else sel.value = '';
}

function resetRegionQuestionSelect() {
  const sel = document.getElementById('regionQuestionSelect');
  if (sel) sel.value = '';
}

function clearRegionReportView(message = '対象と質問を選択してください。') {
  if (charts.regionQuestionChart) {
    charts.regionQuestionChart.destroy();
    charts.regionQuestionChart = null;
  }
  const name = document.getElementById('regionCurrentName');
  if (name) name.textContent = '-';
  const meta = document.getElementById('regionCurrentMeta');
  if (meta) meta.textContent = message;
  const count = document.getElementById('regionParticipantCount');
  if (count) count.textContent = '- 人';
  const questionCount = document.getElementById('regionQuestionCount');
  if (questionCount) questionCount.textContent = '- 問';
  const prompt = document.getElementById('regionTablePrompt');
  if (prompt) prompt.innerHTML = '';
  const head = document.getElementById('regionTableHead');
  if (head) head.innerHTML = '<th>回答値</th><th>選択対象人数</th><th>回答割合</th><th>県人数</th><th>県割合</th>';
  const body = document.getElementById('regionTableBody');
  if (body) body.innerHTML = '<tr><td colspan="5">' + escapeHtml(message) + '</td></tr>';
}

function ensureRegionQuestionSelected() {
  const sel = document.getElementById('regionQuestionSelect');
  if (!sel) return '';
  if (sel.value && questionItemMap[sel.value]) return sel.value;
  const first = questionItems[0]?.questionId || '';
  if (first) sel.value = first;
  return first;
}

function ensureRegionAutoReport() {
  if (!isCsvLoaded || !isRosterLoaded || !isMasterLoaded || !questionItems.length) return;
  const unit = document.getElementById('regionUnitSelect')?.value || (isSchoolRole() ? 'school' : 'office');
  const target = document.getElementById('regionTargetSelect')?.value || '';
  const qid = ensureRegionQuestionSelected();
  if (!qid) return;
  if (unit === 'pref' || target) {
    drawRegionDashboard();
    return;
  }
  clearRegionReportView('対象データがありません。');
}

function handleRegionUnitChange() {
  populateRegionTargetSelect(true);
  ensureRegionQuestionSelected();
  ensureRegionAutoReport();
}

function handleRegionTargetChange() {
  ensureRegionQuestionSelected();
  ensureRegionAutoReport();
}

function handleRegionQuestionChange() {
  const qid = document.getElementById('regionQuestionSelect')?.value || '';
  if (!qid) {
    clearRegionReportView('質問を選択してください。');
    return;
  }
  ensureRegionAutoReport();
}

function populateCompareTargetSelect(side, selectFirstIfNeeded = true) {
  const unitEl = document.getElementById(side === 'left' ? 'compareLeftUnitSelect' : 'compareRightUnitSelect');
  const targetEl = document.getElementById(side === 'left' ? 'compareLeftTargetSelect' : 'compareRightTargetSelect');
  if (!unitEl || !targetEl) return;
  const unit = unitEl.value;
  const previous = targetEl.value;
  targetEl.innerHTML = '';
  const add = (v, t) => {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = t;
    targetEl.appendChild(o);
  };
  if (unit === 'pref') {
    add('pref', '県データ');
    targetEl.value = 'pref';
    return;
  }
  if (unit === 'csv-all') {
    add('csv-all', isSchoolRole() ? '学校全体' : '読み込んだCSV全体');
    targetEl.value = 'csv-all';
    return;
  }
  let values = [];
  if (unit === 'office') values = [...scopeStats.offices];
  else if (unit === 'class') values = scopeStats && scopeStats.groups ? [...scopeStats.groups] : [];
  else if (unit === 'school') {
    values = [...scopeStats.schools];
    if (!values.length && isSchoolRole() && analysisRows.length) {
      values = [analysisRows[0]?.schoolName || analysisRows[0]?.schoolCode || '自校'];
    }
  } else {
    values = [...scopeStats.municipalities];
  }

  if (unit === 'class') values.sort(naturalGroupCompare);
  else values.sort((a, b) => String(a).localeCompare(String(b), 'ja', { numeric: true }));

  values.forEach(v => add(v, unit === 'class' ? formatGroupLabel(v) : v));
  if (previous && values.includes(previous)) targetEl.value = previous;
  else if (selectFirstIfNeeded && values.length) targetEl.value = values[0];
  else if (!values.length) add('', '-- 対象なし --');
}

function populateCompareTargetSelects() {
  populateCompareTargetSelect('left', true);
  populateCompareTargetSelect('right', true);
}

function ensureCompareQuestionSelected() {
  const sel = document.getElementById('compareQuestionSelect');
  if (!sel) return '';
  if (sel.value && questionItemMap[sel.value]) return sel.value;
  const first = questionItems[0]?.questionId || '';
  if (first) sel.value = first;
  return first;
}

function ensureCompareAutoReport() {
  if (!isCsvLoaded || !isRosterLoaded || !isMasterLoaded || !questionItems.length) return;
  const qid = ensureCompareQuestionSelected();
  const lu = document.getElementById('compareLeftUnitSelect')?.value || '';
  const lt = document.getElementById('compareLeftTargetSelect')?.value || '';
  const ru = document.getElementById('compareRightUnitSelect')?.value || '';
  const rt = document.getElementById('compareRightTargetSelect')?.value || '';
  if (!qid || !lu || !ru || !lt || !rt) return;
  drawCompareDashboard();
}

function handleCompareUnitChange(side) {
  populateCompareTargetSelect(side, true);
  ensureCompareQuestionSelected();
  ensureCompareAutoReport();
}

function handleCompareTargetChange() {
  ensureCompareQuestionSelected();
  ensureCompareAutoReport();
}

function handleCompareQuestionChange() {
  ensureCompareAutoReport();
}

function initializeQuestionDefaultReports() {
  if (defaultReportsInitialized || !isCsvLoaded || !isRosterLoaded || !isMasterLoaded || !questionItems.length) return;
  updateQuestionOfficeUnitAvailability();
  const first = questionItems[0].questionId;
  const defaultLocalUnit = isSchoolRole()
    ? 'school'
    : (isSingleMunicipalityScope() ? 'municipality' : 'office');

  const ru = document.getElementById('regionUnitSelect');
  const rq = document.getElementById('regionQuestionSelect');
  if (ru) ru.value = defaultLocalUnit;
  populateRegionTargetSelect(true);
  if (rq) rq.value = first;

  const lu = document.getElementById('compareLeftUnitSelect');
  const lt = document.getElementById('compareLeftTargetSelect');
  const cu = document.getElementById('compareRightUnitSelect');
  const cq = document.getElementById('compareQuestionSelect');
  if (lu) lu.value = 'pref';
  populateCompareTargetSelect('left', true);
  if (lt) lt.value = 'pref';
  if (cu) cu.value = isSchoolRole() ? 'school' : defaultLocalUnit;
  populateCompareTargetSelect('right', true);
  if (cq) cq.value = first;

  defaultReportsInitialized = true;
  ensureRegionAutoReport();
  ensureCompareAutoReport();
}

function updateQuestionStatusMessage() {
  const message = document.getElementById('statusMessage');
  if (!message) return;
  const loadingZone = document.querySelector('.load-step.loading');
  const errorZone = document.querySelector('.load-step.error');
  if (loadingZone || errorZone) return;

  if (!isMasterLoaded) {
    message.textContent = '手順1：赤く表示された「Bのファイル」を読み込んでください。';
    message.style.borderLeftColor = '#3498db';
    message.style.background = '#eef7fd';
    return;
  }
  if (!isCsvLoaded) {
    message.textContent = '手順2：赤く表示された「Eのファイル」を読み込んでください。';
    message.style.borderLeftColor = '#3498db';
    message.style.background = '#eef7fd';
    return;
  }
  if (!isRosterLoaded) {
    message.textContent = '手順3：赤く表示された「Aのファイル」を読み込んでください。';
    message.style.borderLeftColor = '#3498db';
    message.style.background = '#eef7fd';
    return;
  }
  message.textContent = 'すべてのファイルを読み込みました。各レポートを確認できます。';
  message.style.borderLeftColor = '#27ae60';
  message.style.background = '#effaf3';
}

function updateQuestionDashboard() {
  updateFilePanel();
  updateCsvPanel();
  updateCodePanel();
  updateScopePanel();
  updateMasterPanel();
  updatePrefPanel();
  populateQuestionSelects();
  populateCompareTargetSelects();
  updateComparePanel();
  updateStatusMessage();
  if (isCsvLoaded && isRosterLoaded && isMasterLoaded && analysisRows.length && questionItems.length) {
    drawOverallDashboard();
    initializeDefaultReports();
    if (typeof setupPersonalView === 'function') setupPersonalView();
  } else {
    resetDashboard();
  }
}

function resetQuestionDashboard() {
  Object.values(charts).forEach(c => {
    if (c) c.destroy();
  });
  charts = {};
  updateQuestionOfficeUnitAvailability();
  ['participantCount', 'questionItemCount'].forEach(id => {
    const e = document.getElementById(id);
    if (e) e.textContent = '-';
  });
  const body = document.getElementById('overallSummaryBody');
  if (body) body.innerHTML = '<div class="small-note">3ファイルを読み込むと表示されます。</div>';
  const t = document.getElementById('overallExportCsvText');
  if (t) t.value = '';
  const ht = document.getElementById('horizontalQuestionExportText');
  if (ht) ht.value = '';
  const hb = document.getElementById('copyHorizontalExportButton');
  if (hb) hb.disabled = true;
  const hs = document.getElementById('horizontalExportCopyStatus');
  if (hs) hs.textContent = '';

  if (typeof renderStudentRowExport === 'function') renderStudentRowExport();
  if (typeof resetPersonalView === 'function') resetPersonalView();
  if (typeof refreshAiDrawer === 'function') refreshAiDrawer();
}

function initQuestionDashboard() {
  setDataInputsEnabled(false);
  applyMaintenanceTabVisibility();
  updateGuidedLoadState();
  updateDashboard();
  if (typeof initQuestionCrossModule === 'function') initQuestionCrossModule();
}

/* =========================================================
   3. 全体レポート・選択レポート・横置きデータ出力
   ========================================================= */
function renderQuestionSummaryBlock(s) {
  const m = s.item;
  const prompt = getQuestionPrompt(m.questionId);
  let rows = '';
  if (s.isFree) {
    rows = `<tr><td>回答あり</td><td>${s.answered}人</td><td>${percent(s.answered, s.denom).toFixed(1)}%</td></tr><tr><td>未回答</td><td>${s.missing}人</td><td>${percent(s.missing, s.denom).toFixed(1)}%</td></tr>`;
    const samples = s.samples.length
      ? `<div class="question-summary-prompt"><strong>回答サンプル</strong><br>${s.samples.map(x => `・${escapeHtml(x)}`).join('<br>')}</div>`
      : '<div class="question-summary-prompt muted">回答サンプルはありません。</div>';
    return `<div class="question-summary-block"><div class="question-summary-head"><div class="question-summary-title">${escapeHtml(m.questionId)} ${escapeHtml(m.displayName)}</div><div class="question-summary-meta">種別：${escapeHtml(m.questionItemType)}　分析対象人数：${s.denom}人　回答あり：${s.answered}人　未回答：${s.missing}人</div>${prompt ? `<div class="question-summary-prompt">質問文：${escapeHtml(prompt)}</div>` : ''}${samples}</div><div class="table-wrap"><table class="data-table"><thead><tr><th>区分</th><th>人数</th><th>割合</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
  }
  const choices = getChoiceSet(s, true);
  rows = choices.length
    ? choices.map(v => `<tr><td>${escapeHtml(getQuestionChoiceDisplay(m.questionId, v))}</td><td>${s.counts[v] || 0}人</td><td>${percent(s.counts[v] || 0, questionRateDenom(s)).toFixed(1)}%</td></tr>`).join('')
    : '<tr><td colspan="3">回答はありません。</td></tr>';
  return `<div class="question-summary-block"><div class="question-summary-head"><div class="question-summary-title">${escapeHtml(m.questionId)} ${escapeHtml(m.displayName)}</div><div class="question-summary-meta">種別：${escapeHtml(m.questionItemType)}　分析対象人数：${s.denom}人　回答あり：${s.answered}人　未回答：${s.missing}人</div>${prompt ? `<div class="question-summary-prompt">質問文：${escapeHtml(prompt)}</div>` : ''}</div><div class="table-wrap"><table class="data-table"><thead><tr><th>回答項目</th><th>人数</th><th>割合</th></tr></thead><tbody>${rows}</tbody></table></div></div>`;
}

function makeHorizontalQuestionExportText(summaries, targetContext = null) {
  const targets = (summaries || []).filter(s => s && !s.isFree);
  if (!targets.length) return '';
  const choiceLists = targets.map(s => getChoiceSet(s, true));
  const maxChoices = choiceLists.reduce((m, list) => Math.max(m, list.length), 0);
  const headers = [];
  if (targetContext) headers.push('集計単位', '対象名');
  headers.push('問題番号', '表示名', '質問カテゴリ', '質問項目種別', '質問文の原文', '分析対象人数', '回答あり', '未回答');
  for (let i = 1; i <= maxChoices; i++) headers.push(`選択項目${i}`, `人数${i}`, `割合${i}`);

  const rows = targets.map((s, index) => {
    const m = s.item || {};
    const row = [];
    if (targetContext) row.push(targetContext.unitLabel || '', targetContext.targetName || '');
    row.push(
      m.questionId || '',
      m.displayName || '',
      m.questionCategory || m.area || '',
      m.questionItemType || '',
      getQuestionPrompt(m.questionId) || '',
      String(s.denom || 0),
      String(s.answered || 0),
      String(s.missing || 0)
    );
    const choices = choiceLists[index];
    for (let i = 0; i < maxChoices; i++) {
      const key = choices[i];
      if (key == null) {
        row.push('', '', '');
        continue;
      }
      const count = s.counts[key] || 0;
      row.push(getQuestionChoiceDisplay(m.questionId, key), String(count), percent(count, questionRateDenom(s)).toFixed(1));
    }
    return row;
  });
  const tab = String.fromCharCode(9);
  const nl = String.fromCharCode(10);
  return [headers, ...rows].map(r => r.join(tab)).join(nl);
}

function renderHorizontalQuestionExport(summaries) {
  const ta = document.getElementById('horizontalQuestionExportText');
  const button = document.getElementById('copyHorizontalExportButton');
  const status = document.getElementById('horizontalExportCopyStatus');
  if (!ta) return;
  ta.value = makeHorizontalQuestionExportText(summaries);
  if (button) button.disabled = !ta.value;
  if (status) status.textContent = '';
}

async function copyHorizontalQuestionExportText() {
  return copyTextareaToClipboard('horizontalQuestionExportText', 'horizontalExportCopyStatus', 'コピーしました。');
}

function getRegionHorizontalExportContext() {
  const unit = document.getElementById('regionUnitSelect')?.value || 'pref';
  const target = document.getElementById('regionTargetSelect')?.value || '';
  if (unit === 'pref') {
    return {
      unit,
      target: 'pref',
      unitLabel: '県全体',
      targetName: '県全体',
      summaries: questionItems.map(m => makePrefQuestionSummary(m))
    };
  }
  if (!target) return null;
  const rows = filterQuestionRowsByUnit(unit, target) || [];
  const unitLabel = unit === 'office'
    ? '教育事務所'
    : unit === 'school'
      ? '学校'
      : unit === 'class'
        ? 'クラス'
        : '市町村教育委員会';
  const targetName = unit === 'class'
    ? formatGroupLabel(target)
    : (unit === 'school' && isSchoolRole())
      ? (analysisRows[0]?.schoolName || target || '自校')
      : target;
  return {
    unit,
    target,
    unitLabel,
    targetName,
    summaries: questionItems.map(m => aggregateQuestion(rows, m))
  };
}

function renderRegionHorizontalQuestionExport() {
  const ta = document.getElementById('regionHorizontalQuestionExportText');
  const button = document.getElementById('copyRegionHorizontalExportButton');
  const status = document.getElementById('regionHorizontalExportCopyStatus');
  if (!ta) return;
  const ctx = getRegionHorizontalExportContext();
  ta.value = ctx ? makeHorizontalQuestionExportText(ctx.summaries, ctx) : '';
  if (button) button.disabled = !ta.value;
  if (status) status.textContent = '';
}

async function copyRegionHorizontalQuestionExportText() {
  return copyTextareaToClipboard('regionHorizontalQuestionExportText', 'regionHorizontalExportCopyStatus', 'コピーしました。');
}

function drawOverallDashboard() {
  document.getElementById('participantCount').textContent = analysisRows.length + ' 人';
  document.getElementById('questionItemCount').textContent = questionItems.length;
  const summaries = questionItems.map(m => aggregateQuestion(analysisRows, m));
  const body = document.getElementById('overallSummaryBody');
  if (body) {
    body.innerHTML = summaries.length
      ? summaries.map(renderQuestionSummaryBlock).join('')
      : '<div class="small-note">質問項目がありません。</div>';
  }
  renderHorizontalQuestionExport(summaries);
  renderStudentRowExport();
  renderOverallExportCsvText();
  if (typeof refreshAiDrawer === 'function') refreshAiDrawer();
}

function drawRegionDashboard() {
  const unit = document.getElementById('regionUnitSelect')?.value || 'pref';
  const target = document.getElementById('regionTargetSelect').value;
  const qid = document.getElementById('regionQuestionSelect').value;
  if (!qid || (unit !== 'pref' && !target)) {
    alert('対象と質問を選択してください。');
    return;
  }
  const item = questionItemMap[qid];
  if (!item) {
    alert('質問項目が見つかりません。');
    return;
  }
  if (unit === 'pref') {
    const prefSummary = makePrefQuestionSummary(item);
    document.getElementById('regionCurrentName').textContent = '県全体';
    document.getElementById('regionCurrentMeta').textContent = '県データ';
    document.getElementById('regionParticipantCount').textContent = (prefSummary.denom || 0) + ' 人';
    document.getElementById('regionQuestionCount').textContent = questionItems.length + ' 問';
    drawRegionCharts(prefSummary, null, true);
    renderRegionTable(prefSummary, null, true);
    renderRegionHorizontalQuestionExport();
    if (typeof refreshAiDrawer === 'function') refreshAiDrawer();
    return;
  }
  const rows = filterQuestionRowsByUnit(unit, target) || [];
  const regionSummary = aggregateQuestion(rows, item);
  const displayLabel = unit === 'class'
    ? formatGroupLabel(target)
    : (unit === 'school' && isSchoolRole())
      ? (analysisRows[0]?.schoolName || target || '自校')
      : target;
  const metaLabel = unit === 'office'
    ? '教育事務所'
    : unit === 'school'
      ? '学校'
      : unit === 'class'
        ? 'クラス'
        : '市町村教育委員会';

  document.getElementById('regionCurrentName').textContent = displayLabel;
  document.getElementById('regionCurrentMeta').textContent = metaLabel;
  document.getElementById('regionParticipantCount').textContent = rows.length + ' 人';
  document.getElementById('regionQuestionCount').textContent = questionItems.length + ' 問';
  drawRegionCharts(regionSummary, null, false);
  renderRegionTable(regionSummary, null, false);
  renderRegionHorizontalQuestionExport();
  if (typeof refreshAiDrawer === 'function') refreshAiDrawer();
}

function drawRegionCharts(regionSummary, allSummary, isPrefOnly = false) {
  const questionId = regionSummary.item.questionId;
  if (regionSummary.isFree) {
    if (charts.regionQuestionChart) {
      charts.regionQuestionChart.destroy();
      charts.regionQuestionChart = null;
    }
    return;
  }
  const pref = getPrefDist(regionSummary.item.questionId);
  const baseChoices = isPrefOnly
    ? Object.keys(pref)
    : [...new Set([...getChoiceSet(regionSummary, false), ...Object.keys(pref)])];
  const sortedChoices = sortChoicesForQuestion(regionSummary.item.questionId, baseChoices);
  const labels = sortedChoices.map(v => shortChoiceLabel(regionSummary.item.questionId, v, 4));
  const fullLabels = sortedChoices.map(v => getQuestionChoiceDisplay(regionSummary.item.questionId, v));
  const datasets = [];

  if (isPrefOnly) {
    datasets.push({
      type: 'bar',
      label: '県全体 (%)',
      data: sortedChoices.map(v => getPrefResponseRate(questionId, v) ?? 0),
      backgroundColor: 'rgba(52,152,219,.65)',
      borderColor: '#3498db',
      borderWidth: 1,
      order: 2
    });
  } else {
    datasets.push({
      type: 'bar',
      label: '回答割合 (%)',
      data: sortedChoices.map(v => percent(regionSummary.counts[v] || 0, questionRateDenom(regionSummary))),
      backgroundColor: 'rgba(52,152,219,.65)',
      borderColor: '#3498db',
      borderWidth: 1,
      order: 2
    });
    if (Object.keys(pref).length) {
      datasets.push({
        type: 'line',
        label: '県全体 (%)',
        data: sortedChoices.map(v => getPrefResponseRate(questionId, v)),
        borderColor: '#7f8c8d',
        backgroundColor: '#7f8c8d',
        borderWidth: 3,
        pointRadius: 4,
        pointHoverRadius: 5,
        tension: .2,
        fill: false,
        order: 1
      });
    }
  }
  const c = document.getElementById('regionQuestionChart');
  if (!c || typeof Chart === 'undefined') return;
  if (charts.regionQuestionChart) charts.regionQuestionChart.destroy();
  const prompt = getQuestionPrompt(regionSummary.item.questionId);
  charts.regionQuestionChart = new Chart(c.getContext('2d'), {
    type: 'bar',
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: {
        title: { display: true, text: `${regionSummary.item.displayName} 回答分布` },
        subtitle: {
          display: !!prompt,
          text: wrapTextForSubtitle(prompt, 42, 2),
          color: '#555',
          font: { size: 11 },
          padding: { bottom: 8 }
        },
        tooltip: {
          callbacks: {
            title(items) {
              const i = items && items.length ? items[0].dataIndex : 0;
              return fullLabels[i] || labels[i] || '';
            },
            label(ctx) {
              const raw = ctx.raw;
              return `${ctx.dataset.label}: ${raw == null ? '-' : Number(raw).toFixed(1) + '%'}`;
            }
          }
        }
      },
      scales: {
        y: { beginAtZero: true, grace: '15%', title: { display: true, text: '割合 (%)' } },
        x: { ticks: { autoSkip: false, maxRotation: 0, minRotation: 0 } }
      }
    },
    plugins: [questionBarLabel]
  });
}

function renderRegionTable(regionSummary, allSummary, isPrefOnly = false) {
  const questionId = regionSummary.item.questionId;
  const body = document.getElementById('regionTableBody');
  const head = document.getElementById('regionTableHead');
  const promptBox = document.getElementById('regionTablePrompt');
  if (promptBox) {
    const prompt = getQuestionPrompt(regionSummary.item.questionId);
    promptBox.innerHTML = prompt ? `質問文：${escapeHtml(prompt)}` : '';
  }
  if (regionSummary.isFree) {
    if (head) head.innerHTML = '<th>項目</th><th>内容</th>';
    const list = regionSummary.samples.length
      ? `<div class="region-free-responses">${regionSummary.samples.map((x, i) => `<div class="region-free-response"><b>${i + 1}.</b> ${escapeHtml(x)}</div>`).join('')}</div>`
      : '<span class="muted">自由記述の回答はありません。</span>';
    body.innerHTML = `<tr><td>自由記述回答一覧<br>全${regionSummary.samples.length}件</td><td>${isPrefOnly ? '県全体の自由記述本文は表示対象外です。' : list}</td></tr>`;
    return;
  }
  const pref = getPrefDist(regionSummary.item.questionId);
  if (isPrefOnly) {
    if (head) head.innerHTML = '<th>回答値</th><th>県人数</th><th>県割合</th>';
    const choices = sortChoicesForQuestion(regionSummary.item.questionId, Object.keys(pref));
    body.innerHTML = choices.map(v => {
      const pc = pref[v] || {};
      const pr = getPrefResponseRate(questionId, v);
      return `<tr><td>${escapeHtml(getQuestionChoiceDisplay(regionSummary.item.questionId, v))}</td><td>${pc.count == null ? '-' : pc.count + '人'}</td><td>${pr == null ? '-' : pr.toFixed(1) + '%'}</td></tr>`;
    }).join('') || '<tr><td colspan="3">県データがありません。</td></tr>';
    return;
  }
  if (head) head.innerHTML = '<th>回答値</th><th>選択対象人数</th><th>回答割合</th><th>県人数</th><th>県割合</th>';
  const choices = sortChoicesForQuestion(regionSummary.item.questionId, [...new Set([...getChoiceSet(regionSummary, false), ...Object.keys(pref)])]);
  body.innerHTML = choices.map(v => {
    const pc = pref[v] || {};
    const pr = getPrefResponseRate(questionId, v);
    return `<tr><td>${escapeHtml(getQuestionChoiceDisplay(regionSummary.item.questionId, v))}</td><td>${regionSummary.counts[v] || 0}人</td><td>${percent(regionSummary.counts[v] || 0, questionRateDenom(regionSummary)).toFixed(1)}%</td><td>${pc.count == null ? '-' : pc.count + '人'}</td><td>${pr == null ? '-' : pr.toFixed(1) + '%'}</td></tr>`;
  }).join('');
}

/* =========================================================
   4. 比較レポート
   ========================================================= */
function drawCompareDashboard() {
  const qid = document.getElementById('compareQuestionSelect').value;
  if (!qid) {
    alert('質問を選択してください。');
    return;
  }
  const lu = document.getElementById('compareLeftUnitSelect').value;
  const lt = document.getElementById('compareLeftTargetSelect').value;
  const ru = document.getElementById('compareRightUnitSelect').value;
  const rt = document.getElementById('compareRightTargetSelect').value;
  const leftSummary = getSummaryForCompare(lu, lt, qid);
  const rightSummary = getSummaryForCompare(ru, rt, qid);
  renderCompareTable(leftSummary, rightSummary);
  drawCompareChart(leftSummary, rightSummary);
  comparisonState = { leftCode: lt, rightCode: rt, questionId: qid };
  updateComparePanel();
}

function getSummaryForCompare(unit, target, qid) {
  const m = questionItemMap[qid];
  if (unit === 'pref') {
    const pref = getPrefDist(qid);
    const counts = {};
    const denoms = [];
    Object.keys(pref).forEach(k => {
      counts[k] = pref[k].count || 0;
      if (pref[k].denom) denoms.push(pref[k].denom);
    });
    return {
      label: '県データ',
      item: m,
      denom: denoms[0] || 0,
      counts,
      choices: Object.keys(counts),
      isFree: m.questionItemType === '自由記述',
      answered: 0,
      missing: 0,
      samples: []
    };
  }
  const rows = filterQuestionRowsByUnit(unit, target) || [];
  const s = aggregateQuestion(rows, m);
  s.label = (unit === 'csv-all' || (unit === 'school' && isSchoolRole()))
    ? (analysisRows[0]?.schoolName || target || (unit === 'csv-all' ? '読み込んだCSV全体' : '自校'))
    : unit === 'class'
      ? formatGroupLabel(target)
      : target;
  return s;
}

function drawCompareChart(left, right) {
  if (left.isFree || right.isFree) {
    if (charts.compareQuestionChart) {
      charts.compareQuestionChart.destroy();
      charts.compareQuestionChart = null;
    }
    return;
  }
  const qid = left.item?.questionId || right.item?.questionId || '';
  const choices = sortChoicesForQuestion(qid, [...new Set([...left.choices, ...right.choices])]);
  const labels = choices.map(v => shortChoiceLabel(qid, v, 4));
  const fullLabels = choices.map(v => getQuestionChoiceDisplay(qid, v));
  const c = document.getElementById('compareQuestionChart');
  if (!c || typeof Chart === 'undefined') return;
  if (charts.compareQuestionChart) charts.compareQuestionChart.destroy();
  charts.compareQuestionChart = new Chart(c.getContext('2d'), {
    type: 'bar',
    data: {
      labels,
      datasets: [
        {
          label: left.label || '左対象',
          data: choices.map(v => percent(left.counts[v] || 0, questionRateDenom(left))),
          backgroundColor: 'rgba(127,140,141,.55)'
        },
        {
          label: right.label || '右対象',
          data: choices.map(v => percent(right.counts[v] || 0, questionRateDenom(right))),
          backgroundColor: 'rgba(52,152,219,.65)'
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: {
        title: { display: true, text: `${left.item.displayName} 回答分布比較` },
        tooltip: {
          callbacks: {
            title(items) {
              const i = items && items.length ? items[0].dataIndex : 0;
              return fullLabels[i] || labels[i] || '';
            },
            label(ctx) {
              const raw = ctx.raw;
              return `${ctx.dataset.label}: ${raw == null ? '-' : Number(raw).toFixed(1) + '%'}`;
            }
          }
        }
      },
      scales: {
        y: { beginAtZero: true, grace: '15%' },
        x: { ticks: { autoSkip: false, maxRotation: 0, minRotation: 0 } }
      }
    },
    plugins: [questionBarLabel]
  });
}

function renderCompareTable(left, right) {
  const body = document.getElementById('compareTableBody');
  if (left.isFree || right.isFree) {
    body.innerHTML = '<tr><td colspan="6">自由記述項目はグラフ比較の対象外です。</td></tr>';
    return;
  }
  const qid = left.item?.questionId || right.item?.questionId || '';
  const choices = sortChoicesForQuestion(qid, [...new Set([...left.choices, ...right.choices])]);
  body.innerHTML = choices.map(v => {
    const lp = percent(left.counts[v] || 0, questionRateDenom(left));
    const rp = percent(right.counts[v] || 0, questionRateDenom(right));
    const label = getQuestionChoiceDisplay(qid, v);
    return `<tr><td>${escapeHtml(label)}</td><td>${left.counts[v] || 0}人</td><td>${lp.toFixed(1)}%</td><td>${right.counts[v] || 0}人</td><td>${rp.toFixed(1)}%</td><td>${(rp - lp).toFixed(1)}pt</td></tr>`;
  }).join('');
}

/* =========================================================
   5. CSV全体テキスト出力・質問版メンテナンスパネル更新
   ========================================================= */
const questionExportHeaders = ['データ種別', '項目', '対象コード', '対象名', '問題番号', '領域', '得点帯下限', '得点帯上限', '値', '人数', '母数', '備考'];

function makeQuestionnaireExportRows() {
  const rows = [];
  if (!analysisRows.length || !questionItems.length) return rows;
  const add = (type, item, qid = '', area = '', lower = '', upper = '', value = '', num = '', denom = '', note = '') =>
    rows.push([type, item, '', '', qid, area, lower, upper, value, num, denom, note]);
  add('summary', '参加人数', '', '', '', '', String(analysisRows.length), '', '', '');
  add('summary', '質問項目数', '', '', '', '', String(questionItems.length), '', '', '');
  add('summary', '単一選択項目数', '', '', '', '', String(questionItems.filter(x => x.questionItemType === '単一選択').length), '', '', '');
  add('summary', '複数選択項目数', '', '', '', '', String(questionItems.filter(x => x.questionItemType === '複数選択').length), '', '', '');
  add('summary', '自由記述項目数', '', '', '', '', String(questionItems.filter(x => x.questionItemType === '自由記述').length), '', '', '');
  questionItems.forEach(m => {
    const s = aggregateQuestion(analysisRows, m);
    const area = m.questionCategory || m.area || '';
    if (s.isFree) {
      add('questionnaire_dist', '回答度数', m.questionId, area, '回答あり', m.questionItemType, '', String(s.answered), '', '自由記述は本文を出力しない');
      add('questionnaire_dist', '回答度数', m.questionId, area, '未回答', m.questionItemType, '', String(s.missing), '', '');
      return;
    }
    getChoiceSet(s, false).forEach(v => add('questionnaire_dist', '回答度数', m.questionId, area, v, m.questionItemType, '', String(s.counts[v] || 0), String(s.answered || 0), ''));
  });
  return rows;
}

function renderOverallExportCsvText() {
  const ta = document.getElementById('overallExportCsvText');
  if (!ta) return;
  const rows = makeQuestionnaireExportRows();
  if (!rows.length) {
    ta.value = '';
    return;
  }
  const tab = String.fromCharCode(9);
  const nl = String.fromCharCode(10);
  ta.value = [questionExportHeaders, ...rows].map(r => r.join(tab)).join(nl);
}

function updateQuestionFilePanel() {
  document.getElementById('fileSummary').innerHTML =
    `<span>質問CSV：${isCsvLoaded ? '読み込み済み' : '未読み込み'}</span>` +
    `<span>名簿・答案番号Excel：${isRosterLoaded ? '読み込み済み' : '未読み込み'}</span>` +
    (isSchoolRole()
      ? `<span>名簿クラス情報：${isRosterGroupAvailable ? 'あり（' + rosterGroupStats.groups.size + 'クラス）' : 'なし'}</span>` +
        `<span>個人氏名情報：${hasStudentNames ? 'あり（' + Object.keys(studentInfoMap).length + '名）' : 'なし'}</span>`
      : '') +
    `<span>共通マスタ：${isMasterLoaded ? '読み込み済み' : '未読み込み'}</span>`;

  document.getElementById('fileDetail').innerHTML =
    (isSchoolRole() ? '動作ロール：学校用（school-q）<br>' : '動作ロール：管理用（admin-q）<br>') +
    `共通マスタ読み込み元：${escapeHtml(masterSource)}<br>` +
    `調査名：${escapeHtml(getSurveyTitle())}<br>` +
    `質問調査あり：${masterConfig.hasSettings ? (masterConfig.questionEnabled ? '1' : '0') : '設定シートなし'}<br>` +
    `質問マスタシート：${escapeHtml(masterConfig.questionMasterSheet || '-')}<br>` +
    `質問県データシート：${escapeHtml(masterConfig.questionPrefSheet || '-')}<br>` +
    `選択肢マスタシート：${escapeHtml(masterConfig.choiceMasterSheet || '-')}`;
}

function updateQuestionCsvPanel() {
  const hc = csvStats.headerCheck || { level: 'none', matched: 0, total: 0, missing: [] };
  const mode = csvStats.selectionMode === 'final'
    ? '最終回受検フラグ'
    : csvStats.selectionMode === 'initial-fallback'
      ? '初回受検フラグ（旧形式互換）'
      : '-';

  document.getElementById('csvSummary').innerHTML =
    `<span>質問項目一致：${hc.total ? hc.matched + ' / ' + hc.total : '-'}</span>` +
    `<span>CSV総行数：${csvStats.rawRows}</span>` +
    `<span>採用方式：${mode}</span>` +
    `<span>採用フラグ行：${csvStats.selectionMode === 'final' ? csvStats.finalRows : csvStats.initialRows}</span>` +
    `<span>採用対象外行：${csvStats.selectionMode === 'final' ? csvStats.nonFinalRows : csvStats.nonInitialRows}</span>` +
    `<span>答案番号空欄：${csvStats.emptyAnswerIdRows}</span>` +
    `<span>分析対象行：${csvStats.analysisRows}</span>` +
    `<span>CSV内学校コード数：${csvStats.usedSchoolCodes.size}</span>` +
    `<span>対応済み：${csvStats.matchedRows}</span>` +
    `<span>未対応：${csvStats.unmatchedRows}</span>`;

  document.getElementById('csvDetail').innerHTML =
    `<strong>集計対象仕様</strong><br>原則として「最終回受検フラグ」が「○」の行だけを分析・集計対象とします。最終回列がない旧形式CSVに限り、「初回受検フラグ」が「○」の行を使用します。最終回列があるのに対象行がない場合、または採用対象の答案番号が重複する場合は読み込みを停止します。<br><br>` +
    `<strong>学校コード取得仕様</strong><br>質問CSVの答案番号列の左6桁を県独自の学校コードとして使用します。<br><br>` +
    `<strong>対応済みサンプル</strong><br>${csvStats.matchedSamples.map(x => `・${escapeHtml(x.code)} / ${escapeHtml(x.office)} / ${escapeHtml(x.municipality)} / ${escapeHtml(x.schoolName)}`).join('<br>') || 'なし'}<br><br>` +
    `<strong>未対応コード</strong><br>${[...csvStats.unmatchedCodes].map(x => `× ${escapeHtml(x)}`).join('<br>') || '未対応コードはありません。'}`;
}

function updateQuestionMasterPanel() {
  document.getElementById('masterSummary').innerHTML =
    `<span>総行数：${masterStats.total}</span>` +
    `<span>分析対象：${masterStats.enabled}</span>` +
    `<span>質問項目：${masterStats.questionItems}</span>` +
    `<span>単一：${masterStats.single}</span>` +
    `<span>複数：${masterStats.multi}</span>` +
    `<span>自由記述：${masterStats.free}</span>` +
    `<span>CSVキー未設定：${masterStats.missingCsvKey}</span>`;

  const detailEl = document.getElementById('masterDetail');
  detailEl.innerHTML =
    (masterStats.samples.map(q =>
      `・${escapeHtml(q.questionId)} ${escapeHtml(q.displayName)} / ${escapeHtml(q.questionItemType)} / ${escapeHtml(q.csvItemKey)}_${escapeHtml(q.responseKey)} / ${escapeHtml(q.questionCategory || q.area)}`
    ).join('<br>') || '質問項目マスタはまだ読み込まれていません。') +
    subjectMasterMaintenanceHtml();
}

function updateQuestionPrefPanel() {
  document.getElementById('prefSummary').innerHTML =
    `<span>県データ：${prefStats.loaded ? '読み込み済み' : '未読み込み'}</span>` +
    `<span>questionnaire_dist：${prefStats.counts.questionnaire}</span>` +
    `<span>title：${prefStats.counts.title}</span>`;

  document.getElementById('prefDetail').innerHTML = prefStats.loaded
    ? `調査名：${escapeHtml(getSurveyTitle())}<br><br>${prefStats.samples.map(x => `・${escapeHtml(x.q)} / ${escapeHtml(x.ans)} / ${escapeHtml(x.count)}人 / 母数${escapeHtml(x.denom)}`).join('<br>')}`
    : '県データシートはまだ読み込まれていません。';
}

function updateQuestionComparePanel() {
  document.getElementById('compareSummary').innerHTML =
    `<span>左：${escapeHtml(document.getElementById('compareLeftTargetSelect')?.value || '-')}</span>` +
    `<span>右：${escapeHtml(document.getElementById('compareRightTargetSelect')?.value || '-')}</span>` +
    `<span>質問：${escapeHtml(comparisonState.questionId || '-')}</span>`;

  document.getElementById('compareDetail').innerHTML =
    '特別対象：pref=県データ、csv-all=読み込んだCSV全体。県データは共通マスタExcel内の県データシート questionnaire_dist を参照します。';
}

/* =========================================================
   6. 学校用（school-q）：生徒別1人1行エクセルコピー用データ出力
   ========================================================= */
function sanitizeTsvCell(v) {
  return String(v == null ? '' : v).replace(/[\r\n\t]+/g, ' ').trim();
}

function formatQuestionAnswerForStudentExport(st, m) {
  const raw = cleanText(getQuestionAnswer(st.raw, m));
  if (!raw) return '';
  if (m.questionItemType === '自由記述') return sanitizeTsvCell(raw);
  const vals = m.questionItemType === '複数選択'
    ? parseQuestionChoices(raw)
    : parseQuestionChoices(raw).slice(0, 1);
  if (!vals.length) return sanitizeTsvCell(raw);
  return vals.map(v => sanitizeTsvCell(getQuestionChoiceDisplay(m.questionId, v))).join('；');
}

function getSortedStudentRowsForExport() {
  return [...(analysisRows || [])].sort((a, b) => {
    const g = naturalGroupCompare(a.group || '', b.group || '');
    if (g !== 0) return g;
    const na = parseInt(a.number, 10);
    const nb = parseInt(b.number, 10);
    if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
    const nStr = String(a.number || '').localeCompare(String(b.number || ''), 'ja', { numeric: true });
    if (nStr !== 0) return nStr;
    return String(a.answerId || '').localeCompare(String(b.answerId || ''), 'ja', { numeric: true });
  });
}

function makeStudentRowExportData() {
  if (!isSchoolRole() || !analysisRows.length || !questionItems.length) {
    return { text: '', rowCount: 0, questionCount: 0, includeName: false, hasSubjectCross: false, subjectName: '', joinedCount: 0 };
  }

  const nameCheck = document.getElementById('studentExportIncludeName');
  const includeName = !!(nameCheck && nameCheck.checked && hasStudentNames);
  const hasSubjectCross = !!(
    typeof subjectJoinStats !== 'undefined' &&
    subjectJoinStats &&
    !subjectJoinStats.blocked &&
    typeof subjectCrossData !== 'undefined' &&
    subjectCrossData.length > 0
  );
  const crossMap = hasSubjectCross ? new Map(subjectCrossData.map(x => [x.survey, x])) : null;
  const subjectPrefix = hasSubjectCross ? sanitizeTsvCell(subjectJoinStats.subjectName || '教科') : '';

  const headers = ['クラス', '出席番号'];
  if (includeName) headers.push('氏名');
  headers.push('答案番号');
  questionItems.forEach(m => {
    const title = m.displayName && m.displayName !== m.questionId
      ? `${m.questionId}_${m.displayName}`
      : m.questionId;
    headers.push(sanitizeTsvCell(title));
  });
  if (hasSubjectCross) {
    headers.push(`${subjectPrefix}_得点`, `${subjectPrefix}_満点`, `${subjectPrefix}_正答率(%)`);
  }

  const sortedRows = getSortedStudentRowsForExport();
  const bodyRows = sortedRows.map(st => {
    const row = [
      st.group ? formatGroupLabel(st.group) : '',
      sanitizeTsvCell(st.number || '')
    ];
    if (includeName) row.push(sanitizeTsvCell(st.name || ''));
    row.push(sanitizeTsvCell(st.answerId || ''));
    questionItems.forEach(m => {
      row.push(formatQuestionAnswerForStudentExport(st, m));
    });
    if (hasSubjectCross) {
      const cross = crossMap.get(st);
      row.push(
        cross ? String(cross.score) : '',
        cross ? String(cross.maxScore) : '',
        cross && cross.scoreRate != null && Number.isFinite(cross.scoreRate) ? cross.scoreRate.toFixed(1) : ''
      );
    }
    return row;
  });

  const tab = String.fromCharCode(9);
  const nl = String.fromCharCode(10);
  return {
    text: [headers, ...bodyRows].map(r => r.join(tab)).join(nl),
    rowCount: sortedRows.length,
    questionCount: questionItems.length,
    includeName,
    hasSubjectCross,
    subjectName: subjectPrefix,
    joinedCount: hasSubjectCross ? subjectCrossData.length : 0
  };
}

function renderStudentRowExport() {
  const ta = document.getElementById('studentRowExportText');
  const button = document.getElementById('copyStudentRowExportButton');
  const status = document.getElementById('studentRowExportCopyStatus');
  const summary = document.getElementById('studentRowExportSummary');
  const nameCheck = document.getElementById('studentExportIncludeName');
  const nameNote = document.getElementById('studentExportNameNote');
  if (!ta) return;

  if (nameCheck) {
    if (isRosterLoaded && !hasStudentNames) {
      nameCheck.checked = false;
      nameCheck.disabled = true;
    } else {
      nameCheck.disabled = false;
    }
  }
  if (nameNote) {
    nameNote.textContent = (isRosterLoaded && !hasStudentNames)
      ? '（読み込んだAのファイルに氏名情報がないため無効）'
      : '';
  }

  const data = makeStudentRowExportData();
  ta.value = data.text;
  if (button) button.disabled = !data.text;
  if (status) status.textContent = '';
  if (summary) {
    summary.innerHTML = data.text
      ? `<span>対象生徒：${data.rowCount}人</span><span>質問項目：${data.questionCount}問</span><span>氏名列：${data.includeName ? '含む' : '含めない'}</span><span>追加教科列：${data.hasSubjectCross ? escapeHtml(data.subjectName) + '（結合' + data.joinedCount + '人）' : 'なし'}</span>`
      : '<span>3ファイルを読み込むとデータを作成します。</span>';
  }
}

function handleStudentExportOptionChange() {
  renderStudentRowExport();
}

async function copyStudentRowExportText() {
  return copyTextareaToClipboard('studentRowExportText', 'studentRowExportCopyStatus', 'コピーしました。');
}