/* =========================================================
   1. 選択肢・解答類型・短答式（自動採点）集計・描画
   ========================================================= */
function getChoiceRowsForSelection(unit, target) {
  if (unit === 'csv-all') return analysisRows;
  return getRowsForRegionSelection(unit, target);
}

function getChoiceSelectionLabel(unit, target) {
  if (unit === 'csv-all') return '読み込んだCSV全体';
  if (unit === 'class') return formatGroupLabel(target);
  return target;
}

function aggregateShortAnswerQuestion(rows, m) {
  let correct = 0;
  let incorrect = 0;
  let blank = 0;
  let unexpected = 0;

  rows.forEach(st => {
    const response = compactText(getQuestionResponseValue(st.raw, m));
    const correctness = getQuestionCorrectness(st.raw, m);
    if (!response) {
      blank++;
      return;
    }
    if (correctness === '正') {
      correct++;
      return;
    }
    if (correctness === '誤') {
      incorrect++;
      return;
    }
    incorrect++;
    unexpected++;
  });

  const denom = rows.length;
  const data = [
    { questionId: m.questionId, code: '__correct__', label: '正答', correct: true, count: correct, rate: denom ? correct / denom * 100 : 0, isShortAnswer: true },
    { questionId: m.questionId, code: '__incorrect__', label: '解答のある誤答', correct: false, count: incorrect, rate: denom ? incorrect / denom * 100 : 0, isShortAnswer: true, isIncorrect: true },
    { questionId: m.questionId, code: '__blank__', label: '無解答', correct: false, count: blank, rate: denom ? blank / denom * 100 : 0, isShortAnswer: true, isBlank: true }
  ];

  return {
    denom,
    data,
    unknown: [],
    unknownTotal: 0,
    csvCorrect: correct,
    csvIncorrect: incorrect + blank,
    masterCorrect: correct,
    total: correct + incorrect + blank,
    correctFlagCount: 1,
    scoringRule: 'short_answer',
    correctnessLabel: '正答率',
    correctnessRate: denom ? correct / denom * 100 : 0,
    isShortAnswer: true,
    unexpectedCorrectness: unexpected
  };
}

function aggregateChoiceQuestion(rows, m) {
  if (isAutoScoredShortAnswerMaster(m)) return aggregateShortAnswerQuestion(rows, m);

  const items = getChoiceItemsForMaster(m);
  const counts = new Map(items.map(x => [compactText(x.code), 0]));
  const unknownCounts = new Map();
  let blank = 0;

  rows.forEach(st => {
    const vals = splitChoiceResponse(getAnalysisResponseValue(st.raw, m));
    if (!vals.length) {
      blank++;
      return;
    }
    vals.forEach(val => {
      const key = compactText(val);
      if (counts.has(key)) counts.set(key, (counts.get(key) || 0) + 1);
      else unknownCounts.set(val, (unknownCounts.get(val) || 0) + 1);
    });
  });

  const denom = rows.length;
  const data = items.map(x => ({
    ...x,
    count: counts.get(compactText(x.code)) || 0,
    rate: denom ? (counts.get(compactText(x.code)) || 0) / denom * 100 : 0
  }));

  const unknown = [...unknownCounts.entries()].map(([value, count]) => ({ value, count }));
  const unknownTotal = unknown.reduce((a, x) => a + x.count, 0);

  if (unknownTotal) {
    data.push({
      questionId: m.questionId,
      code: '__MASTER_OUT__',
      label: 'マスタ外解答',
      correct: false,
      isUnknown: true,
      count: unknownTotal,
      rate: denom ? unknownTotal / denom * 100 : 0,
      unknown
    });
  }

  if (!items.some(x => x.isBlank)) {
    data.push({
      questionId: m.questionId,
      code: '__blank__',
      label: '無解答',
      correct: false,
      isBlank: true,
      count: blank,
      rate: denom ? blank / denom * 100 : 0
    });
  } else {
    const b = data.find(x => x.isBlank);
    if (b) {
      b.count += blank;
      b.rate = denom ? b.count / denom * 100 : 0;
    }
  }

  const csvCorrect = rows.filter(st => st.responses[m.questionId]?.correctness === '正').length;
  const csvIncorrect = rows.filter(st => st.responses[m.questionId]?.correctness === '誤').length;
  const masterCorrect = rows.filter(st => judgeChoiceByMaster(st.raw, m) === true).length;
  const total = data.reduce((a, x) => a + x.count, 0);

  return {
    denom,
    data,
    unknown,
    unknownTotal,
    csvCorrect,
    csvIncorrect,
    masterCorrect,
    total,
    correctFlagCount: items.filter(x => x.correct).length,
    scoringRule: getEffectiveScoringRule(m),
    correctnessLabel: getChoiceCorrectnessLabel(m),
    correctnessRate: denom ? csvCorrect / denom * 100 : 0
  };
}

function populateChoiceTargetSelect() {
  const unit = document.getElementById('choiceUnitSelect')?.value || 'csv-all';
  const sel = document.getElementById('choiceTargetSelect');
  if (!sel) return;
  const prev = sel.value;
  sel.innerHTML = '';
  const add = (v, t) => {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = t;
    sel.appendChild(o);
  };
  if (unit === 'csv-all') {
    add('csv-all', '読み込んだCSV全体');
    return;
  }
  const vals = unit === 'office'
    ? [...scopeStats.offices]
    : unit === 'municipality'
      ? [...scopeStats.municipalities]
      : unit === 'class'
        ? (scopeStats && scopeStats.groups ? [...scopeStats.groups] : [])
        : [...scopeStats.schools];

  if (unit === 'class') vals.sort(naturalGroupCompare);
  else vals.sort((a, b) => String(a).localeCompare(String(b), 'ja', { numeric: true }));

  if (!vals.length) add('', '-- 対象なし --');
  else vals.forEach(v => add(v, unit === 'class' ? formatGroupLabel(v) : v));
  if (prev && vals.includes(prev)) sel.value = prev;
}

function populateChoiceQuestionSelect() {
  const sel = document.getElementById('choiceQuestionSelect');
  if (!sel) return;
  const prev = sel.value;
  const qs = getChoiceQuestions();
  sel.innerHTML = '';
  if (!qs.length) {
    sel.innerHTML = '<option value="">-- 選択肢問題なし --</option>';
    return;
  }
  qs.forEach(m => {
    const o = document.createElement('option');
    o.value = m.questionId;
    o.textContent = `${m.questionId} ${m.displayName && m.displayName !== m.questionId ? '：' + m.displayName : ''}`;
    sel.appendChild(o);
  });
  sel.value = qs.some(x => x.questionId === prev) ? prev : qs[0].questionId;
}

function handleChoiceUnitChange() {
  populateChoiceTargetSelect();
  renderChoiceAnalysis();
}

function handleChoiceTargetChange() {
  renderChoiceAnalysis();
}

function updateChoiceQuestionNavButtons() {
  const sel = document.getElementById('choiceQuestionSelect');
  const prevBtn = document.getElementById('prevChoiceQuestionButton');
  const nextBtn = document.getElementById('nextChoiceQuestionButton');
  if (!prevBtn && !nextBtn) return;
  const validValues = sel ? [...sel.options].filter(o => o.value !== '').map(o => o.value) : [];
  const idx = sel ? validValues.indexOf(sel.value) : -1;
  if (prevBtn) prevBtn.disabled = idx <= 0;
  if (nextBtn) nextBtn.disabled = idx < 0 || idx >= validValues.length - 1;
}

function moveChoiceQuestion(delta) {
  const sel = document.getElementById('choiceQuestionSelect');
  if (!sel) return;
  const validValues = [...sel.options].filter(o => o.value !== '').map(o => o.value);
  const idx = validValues.indexOf(sel.value);
  const nextIdx = idx + delta;
  if (idx < 0 || nextIdx < 0 || nextIdx >= validValues.length) return;
  sel.value = validValues[nextIdx];
  renderChoiceAnalysis();
}

function renderChoiceAnalysis() {
  populateChoiceQuestionSelect();
  updateChoiceQuestionNavButtons();
  const unit = document.getElementById('choiceUnitSelect')?.value || 'csv-all';
  const target = document.getElementById('choiceTargetSelect')?.value || '';
  const qid = document.getElementById('choiceQuestionSelect')?.value || '';
  const m = questionMasterList.find(x => x.questionId === qid);
  const rows = getChoiceRowsForSelection(unit, target);
  const meta = document.getElementById('choiceQuestionMeta');
  const body = document.getElementById('choiceResultTableBody');
  const metricCard = document.getElementById('choiceCorrectnessCard');

  if (!m || !target || !rows.length) {
    if (meta) meta.innerHTML = '<dt>状態</dt><dd>対象データまたは選択式問題がありません。</dd>';
    if (body) body.innerHTML = '<tr><td colspan="4">分析できるデータがありません。</td></tr>';
    if (metricCard) metricCard.style.display = 'none';
    if (charts.choiceRateChart) {
      charts.choiceRateChart.destroy();
      charts.choiceRateChart = null;
    }
    renderChoiceExport();
    updateChoiceDiagnostics();
    return;
  }

  const agg = aggregateChoiceQuestion(rows, m);
  const label = getChoiceSelectionLabel(unit, target);
  const ruleLabel = getScoringRuleLabel(agg.scoringRule);

  meta.innerHTML =
    `<dt>集計対象</dt><dd>${escapeHtml(label)}</dd>` +
    `<dt>問題番号</dt><dd>${escapeHtml(m.questionId)}</dd>` +
    `<dt>表示名</dt><dd>${escapeHtml(m.displayName || m.questionId)}</dd>` +
    `<dt>問題形式</dt><dd>${escapeHtml(m.questionType || '選択式')}</dd>` +
    `<dt>採点ルール</dt><dd>${escapeHtml(ruleLabel)}</dd>` +
    `<dt>対象人数</dt><dd>${agg.denom} 人</dd>` +
    `<dt>解答者数</dt><dd>${agg.denom - (agg.data.find(x => x.isBlank)?.count || 0)} 人</dd>` +
    `<dt>無解答数</dt><dd>${agg.data.find(x => x.isBlank)?.count || 0} 人</dd>` +
    `<dt>無解答率</dt><dd>${agg.denom ? (((agg.data.find(x => x.isBlank)?.count || 0) / agg.denom) * 100).toFixed(1) : '0.0'}%</dd>`;

  if (metricCard) {
    const showCorrectness = agg.scoringRule !== 'single' && !agg.isShortAnswer;
    metricCard.style.display = showCorrectness ? 'block' : 'none';
    if (showCorrectness) {
      document.getElementById('choiceCorrectnessLabel').textContent = agg.correctnessLabel;
      document.getElementById('choiceCorrectnessValue').textContent = agg.correctnessRate.toFixed(1) + '%';
      document.getElementById('choiceCorrectnessCounts').textContent = `正 ${agg.csvCorrect}人 / 誤 ${agg.csvIncorrect}人 / 対象 ${agg.denom}人`;
      const note = document.getElementById('choiceCorrectnessNote');
      const prefCorrect = getPrefQuestionCorrectRate(m);
      if (note) {
        if (agg.scoringRule === 'exact' && prefCorrect !== null) {
          note.style.display = 'block';
          note.textContent = '県完全解率 ' + prefCorrect.toFixed(1) + '%';
        } else {
          note.style.display = 'none';
          note.textContent = '';
        }
      }
    }
  }

  body.innerHTML = agg.data.map(x =>
    `<tr><td>${escapeHtml(x.label)}</td><td class="${x.correct ? 'choice-correct' : ''}">${x.correct ? '正答' : x.isUnknown ? 'マスタ外' : x.isBlank ? '無解答' : '誤答'}</td><td>${x.count}</td><td>${x.rate.toFixed(1)}%</td></tr>`
  ).join('');

  const warning = document.getElementById('choiceAnalysisWarning');
  if (warning) {
    if (agg.unknownTotal) {
      warning.style.display = 'block';
      warning.textContent = `注意：マスタ外解答が ${agg.unknownTotal} 件あります。詳細はメンテナンスタブの事前診断で確認してください。`;
    } else {
      warning.style.display = 'none';
      warning.textContent = '';
    }
  }

  const labels = agg.data.map(x => x.label);
  const colors = agg.data.map(x =>
    x.correct ? 'rgba(214,48,49,.72)'
      : x.isUnknown ? 'rgba(243,156,18,.72)'
        : x.isBlank ? 'rgba(149,165,166,.65)'
          : 'rgba(52,152,219,.68)'
  );
  const borders = agg.data.map(x =>
    x.correct ? '#d63031'
      : x.isUnknown ? '#d68910'
        : x.isBlank ? '#7f8c8d'
          : '#2980b9'
  );

  const c = document.getElementById('choiceRateChart');
  if (charts.choiceRateChart) charts.choiceRateChart.destroy();
  const localData = agg.data.map(x => Number(x.rate.toFixed(1)));
  const prefChoiceData = getPrefChoiceRateData(m, agg.data);
  const datasets = [{
    type: 'bar',
    label: getChoiceSelectionLabel(unit, target) + (agg.isShortAnswer ? ' 解答区分率 (%)' : ' 選択率 (%)'),
    data: localData,
    backgroundColor: colors,
    borderColor: borders,
    borderWidth: 1
  }];
  if (prefChoiceData) {
    datasets.push({
      type: 'line',
      label: '県 選択率 (%)',
      data: prefChoiceData,
      borderColor: '#7f8c8d',
      backgroundColor: '#7f8c8d',
      borderWidth: 3,
      pointRadius: 4,
      pointHoverRadius: 5,
      pointBackgroundColor: '#7f8c8d',
      spanGaps: false,
      tension: .2,
      fill: false,
      order: -1
    });
  }

  if (c && typeof Chart !== 'undefined') {
    charts.choiceRateChart = new Chart(c.getContext('2d'), {
      type: 'bar',
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        plugins: {
          legend: { display: !!prefChoiceData, position: 'bottom' },
          title: { display: true, text: `${m.displayName || m.questionId} 選択肢別割合${prefChoiceData ? '（県比較）' : ''}` },
          tooltip: { callbacks: { label: ctx => `${ctx.dataset.label}: ${ctx.raw == null ? '-' : Number(ctx.raw).toFixed(1)}%` } }
        },
        scales: { y: { beginAtZero: true, max: 100, ticks: { callback: v => v + '%' } } }
      },
      plugins: [choiceCompareLabel]
    });
  }
  renderChoiceExport();
}

/* =========================================================
   2. 選択肢事前診断・全問データ出力
   ========================================================= */
function buildChoiceDiagnostics() {
  const lines = [];
  const qs = getChoiceQuestions();
  let missing = 0;
  let multi = 0;
  let zero = 0;
  let unknown = 0;
  let mismatch = 0;
  let ruleError = 0;

  questionMasterList
    .filter(m => m.enabled && compactText(m.questionType).includes('選択'))
    .forEach(m => {
      if (!getChoiceItemsForMaster(m).length) {
        missing++;
        lines.push(`選択肢マスタ未登録：${m.questionId} ${m.displayName || ''}`);
      }
    });

  qs.forEach(m => {
    const items = getChoiceItemsForMaster(m);
    const cc = items.filter(x => x.correct).length;
    const rule = getEffectiveScoringRule(m);
    const explicit = normalizeScoringRule(m.scoringRule);

    if (cc === 0) {
      zero++;
      lines.push(`正答フラグ0件：${m.questionId} ${m.displayName || ''}`);
    }
    if (cc >= 2) multi++;
    if (!rule) {
      ruleError++;
      lines.push(`採点ルール要確認：${m.questionId} 正答${cc}件ですが採点ルールが未設定です。`);
    }
    if (explicit === 'single' && cc !== 1) {
      ruleError++;
      lines.push(`採点ルール不整合：${m.questionId} single ですが正答フラグが${cc}件です。`);
    }
    if (explicit === 'any' && cc < 1) {
      ruleError++;
      lines.push(`採点ルール不整合：${m.questionId} any ですが正答フラグがありません。`);
    }
    if (explicit === 'exact' && cc < 1) {
      ruleError++;
      lines.push(`採点ルール不整合：${m.questionId} exact ですが正答フラグがありません。`);
    }
    if (compactText(m.questionType).includes('複数') && explicit && explicit !== 'exact') {
      ruleError++;
      lines.push(`採点ルール要確認：${m.questionId} は複数選択式ですが ${explicit} です。`);
    }

    if (analysisRows.length) {
      const a = aggregateChoiceQuestion(analysisRows, m);
      if (a.unknownTotal) {
        unknown += a.unknownTotal;
        lines.push(`マスタ外解答：${m.questionId} ${a.unknown.map(x => `${x.value}=${x.count}件`).join('、')}`);
      }
      if (a.csvCorrect !== a.masterCorrect) {
        mismatch++;
        lines.push(`正答人数不一致：${m.questionId} マスタ採点(${rule || '未設定'})=${a.masterCorrect}人／CSV正誤「正」=${a.csvCorrect}人`);
      }
    }
  });

  return { lines, missing, multi, zero, unknown, mismatch, ruleError, count: qs.length };
}

function updateChoiceDiagnostics() {
  const summary = document.getElementById('choiceDiagnosticSummary');
  const detail = document.getElementById('choiceDiagnosticDetail');
  if (!summary || !detail) return;
  const d = buildChoiceDiagnostics();
  summary.textContent = `分析対象 ${d.count}問／未登録 ${d.missing}問／正答0件 ${d.zero}問／複数正答 ${d.multi}問／マスタ外解答 ${d.unknown}件／採点ルール要確認 ${d.ruleError}件／正答人数不一致 ${d.mismatch}問`;
  detail.innerHTML = d.lines.length
    ? d.lines.map(x => `<div>・${escapeHtml(x)}</div>`).join('')
    : '事前診断で注意事項は検出されませんでした。';
}

const choiceExportHeaders = ['集計単位', '対象名', '問題番号', '問題名', '問題形式', '採点ルール', 'CSV項目キー', 'RESPONSEキー', '選択肢コード', '選択肢表示', '正誤区分', '人数', '選択率(%)', '母数'];

function makeChoiceExportData() {
  const unit = document.getElementById('choiceUnitSelect')?.value || 'csv-all';
  const target = document.getElementById('choiceTargetSelect')?.value || '';
  const rows = getChoiceRowsForSelection(unit, target);
  const targetLabel = getChoiceSelectionLabel(unit, target);
  const unitLabel = unit === 'csv-all' ? 'CSV全体' : getRegionUnitLabel(unit);
  const out = [];

  if (!target || !rows.length) {
    return { headers: choiceExportHeaders, rows: out, questionCount: 0, targetLabel };
  }

  const qs = getChoiceQuestions();
  qs.forEach(m => {
    const agg = aggregateChoiceQuestion(rows, m);
    agg.data.forEach(x => out.push([
      unitLabel,
      targetLabel,
      m.questionId,
      m.displayName || m.questionId,
      m.questionType || '選択式',
      getScoringRuleLabel(getEffectiveScoringRule(m)),
      m.csvItemKey,
      m.responseKey || 'RESPONSE',
      x.isBlank ? '' : x.isUnknown ? x.unknown.map(u => u.value).join(' / ') : x.code,
      x.label,
      x.correct ? '正答' : x.isUnknown ? 'マスタ外' : x.isBlank ? '無解答' : '誤答',
      String(x.count),
      Number(x.rate.toFixed(6)).toString(),
      String(agg.denom)
    ]));
  });

  return { headers: choiceExportHeaders, rows: out, questionCount: qs.length, targetLabel };
}

function renderChoiceExport() {
  const d = makeChoiceExportData();
  const head = document.getElementById('choiceExportTableHead');
  const body = document.getElementById('choiceExportTableBody');
  const text = document.getElementById('choiceExportText');
  const summary = document.getElementById('choiceExportSummary');
  const button = document.getElementById('copyChoiceExportButton');
  if (!head || !body || !text) return;

  head.innerHTML = '<tr>' + d.headers.map(x => `<th>${escapeHtml(x)}</th>`).join('') + '</tr>';
  body.innerHTML = d.rows.length
    ? d.rows.map(r => '<tr>' + r.map((c, i) => `<td class="${i === 10 && c === '正答' ? 'choice-correct' : ''}">${escapeHtml(c)}</td>`).join('') + '</tr>').join('')
    : `<tr><td colspan="${d.headers.length}">一覧データはありません。</td></tr>`;

  const tab = String.fromCharCode(9);
  const nl = String.fromCharCode(10);
  text.value = d.rows.length ? [d.headers.join(tab), ...d.rows.map(r => r.join(tab))].join(nl) : '';
  if (summary) summary.innerHTML = `<span>対象：${escapeHtml(d.targetLabel || '-')}</span><span>問題数：${d.questionCount}問</span><span>データ行数：${d.rows.length}行</span>`;
  if (button) button.disabled = !d.rows.length;
}

async function copyChoiceExportText() {
  const text = document.getElementById('choiceExportText');
  const status = document.getElementById('choiceExportCopyStatus');
  if (!text?.value) return;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text.value);
    } else {
      text.focus();
      text.select();
      if (!document.execCommand('copy')) throw new Error('copy failed');
      text.setSelectionRange(0, 0);
    }
    if (status) status.textContent = `${text.value.split(/\r?\n/).length - 1}行をコピーしました。`;
  } catch (e) {
    if (status) status.textContent = '自動コピーできません。テキスト欄を選択してコピーしてください。';
  }
}