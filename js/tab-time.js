/* =========================================================
   滞在時間クロスタブ（timeCross）
   ========================================================= */
let timeCrossLast = null;
let timeBoxAxisMaxApplied = null;

function timeQuestionMasters() {
  return questionMasterList.filter(m => m.enabled && m.csvItemKey && m.questionId).sort((a, b) => a.order - b.order);
}

function populateTimeQuestions() {
  const e = document.getElementById('timeQuestionSelect');
  if (!e) return;
  const cur = e.value;
  const ms = timeQuestionMasters();
  e.innerHTML = ms.length
    ? ms.map(m => `<option value="${escapeHtml(m.questionId)}">${escapeHtml(m.questionId)}：${escapeHtml(m.displayName || m.questionId)}</option>`).join('')
    : '<option value="">-- 問題なし --</option>';
  e.value = ms.some(m => m.questionId === cur) ? cur : (ms[0]?.questionId || '');
}

function timeTargets(unit) {
  if (unit === 'office') return [...new Set(analysisRows.map(x => x.office).filter(Boolean))].sort();
  if (unit === 'municipality') return [...new Set(analysisRows.map(x => x.municipality).filter(Boolean))].sort();
  if (unit === 'school') return [...new Set(analysisRows.map(x => x.schoolName).filter(Boolean))].sort();
  if (unit === 'class') return [...new Set(analysisRows.map(x => x.group).filter(Boolean))].sort(naturalGroupCompare);
  return ['csv-all'];
}

function populateTimeTargets() {
  const u = document.getElementById('timeUnitSelect')?.value || 'csv-all';
  const e = document.getElementById('timeTargetSelect');
  if (!e) return;
  const cur = e.value;
  const vals = timeTargets(u);
  e.innerHTML = u === 'csv-all'
    ? '<option value="csv-all">読み込んだCSV全体</option>'
    : vals.map(v => `<option value="${escapeHtml(v)}">${escapeHtml(u === 'class' ? formatGroupLabel(v) : v)}</option>`).join('');
  e.value = vals.includes(cur) ? cur : (vals[0] || '');
}

function handleTimeUnitChange() {
  populateTimeTargets();
  renderTimeCross();
}

function toggleTimeBoundaryInputs() {
  const e = document.getElementById('timeBoundaryInputs');
  if (e) e.style.display = document.getElementById('timeModeSelect')?.value === 'quartile' ? 'none' : 'block';
}

function timeRows() {
  const unit = document.getElementById('timeUnitSelect')?.value || 'csv-all';
  const target = document.getElementById('timeTargetSelect')?.value || '';
  return unit === 'csv-all' ? analysisRows : getRowsForRegionSelection(unit, target);
}

function timeQuantile(a, q) {
  if (!a.length) return NaN;
  const s = [...a].sort((x, y) => x - y);
  const p = (s.length - 1) * q;
  const b = Math.floor(p);
  const r = p - b;
  return s[b + 1] !== undefined ? s[b] + r * (s[b + 1] - s[b]) : s[b];
}

function timeUnanswered(st, m) {
  const raw = cleanText(st.responses?.[m.questionId]?.response ?? getQuestionResponseValue(st.raw, m));
  const typ = compactText(getQuestionCsvValue(st.raw, m, '解答類型'));
  if (!raw || typ === '0') return true;
  const item = getAnswerTypeItemsForMaster(m).find(x => compactText(x.code) === typ);
  return !!item?.isBlank;
}

function collectTimeData(rows, m) {
  let missing = 0;
  let zeroExcluded = 0;
  const data = [];

  rows.forEach(st => {
    const v = parseNumber(getQuestionCsvValue(st.raw, m, 'ページ滞在時間累計(秒数)'), NaN);
    if (!Number.isFinite(v) || v < 0) {
      missing++;
      return;
    }
    if (v === 0) {
      zeroExcluded++;
      return;
    }
    const r = st.responses[m.questionId] || {};
    data.push({ time: v, correct: r.isCorrect === true, unanswered: timeUnanswered(st, m) });
  });

  return { data, missing, zeroExcluded };
}

function makeTimeBins(data, mode, bounds) {
  let specs;
  if (mode === 'quartile') {
    const a = data.map(x => x.time);
    const q1 = timeQuantile(a, .25);
    const med = timeQuantile(a, .5);
    const q3 = timeQuantile(a, .75);
    specs = [
      { label: `Q1以下（${q1.toFixed(1)}秒以下）`, lo: 0, hi: q1 },
      { label: `Q1超～中央値以下（${med.toFixed(1)}秒以下）`, lo: q1, hi: med },
      { label: `中央値超～Q3以下（${q3.toFixed(1)}秒以下）`, lo: med, hi: q3 },
      { label: `Q3超（${q3.toFixed(1)}秒超）`, lo: q3, hi: null }
    ];
    return { specs, quartiles: { q1, med, q3 } };
  }
  const [a, b, c, d] = bounds;
  specs = [
    { label: `0秒超～${a}秒`, lo: 0, hi: a },
    { label: `${a}秒超～${b}秒`, lo: a, hi: b },
    { label: `${b}秒超～${c}秒`, lo: b, hi: c },
    { label: `${c}秒超～${d}秒`, lo: c, hi: d },
    { label: `${d}秒超`, lo: d, hi: null }
  ];
  return { specs, quartiles: null };
}

function aggregateTimeBins(data, specs) {
  return specs.map((sp, i) => {
    const vals = data.filter(x => sp.zero ? x.time === 0 : (x.time > sp.lo && (sp.hi == null || x.time <= sp.hi)));
    const correct = vals.filter(x => x.correct).length;
    const unanswered = vals.filter(x => x.unanswered).length;
    return {
      ...sp,
      count: vals.length,
      correct,
      nonCorrect: vals.length - correct,
      unanswered,
      rate: vals.length ? correct / vals.length * 100 : 0
    };
  });
}

function applyTimeBoxAxisMax() {
  const e = document.getElementById('timeBoxAxisMax');
  const msg = document.getElementById('timeBoxAxisError');
  const raw = cleanText(e?.value);
  if (!raw) {
    timeBoxAxisMaxApplied = null;
    if (msg) msg.textContent = '';
    renderTimeCross();
    return;
  }
  const v = Number(raw);
  if (!Number.isFinite(v) || v <= 0) {
    if (msg) msg.textContent = '縦軸最大値は0より大きい数値を入力してください。';
    return;
  }
  timeBoxAxisMaxApplied = v;
  if (msg) msg.textContent = '';
  renderTimeCross();
}

function resetTimeBoxAxisMax() {
  const e = document.getElementById('timeBoxAxisMax');
  const msg = document.getElementById('timeBoxAxisError');
  if (e) e.value = '';
  timeBoxAxisMaxApplied = null;
  if (msg) msg.textContent = '';
  renderTimeCross();
}

function updateTimeQuestionNavButtons() {
  const sel = document.getElementById('timeQuestionSelect');
  const prevBtn = document.getElementById('prevTimeQuestionButton');
  const nextBtn = document.getElementById('nextTimeQuestionButton');
  if (!prevBtn && !nextBtn) return;
  const validValues = sel ? [...sel.options].filter(o => o.value !== '').map(o => o.value) : [];
  const idx = sel ? validValues.indexOf(sel.value) : -1;
  if (prevBtn) prevBtn.disabled = idx <= 0;
  if (nextBtn) nextBtn.disabled = idx < 0 || idx >= validValues.length - 1;
}

function moveTimeQuestion(delta) {
  const sel = document.getElementById('timeQuestionSelect');
  if (!sel) return;
  const validValues = [...sel.options].filter(o => o.value !== '').map(o => o.value);
  const idx = validValues.indexOf(sel.value);
  const nextIdx = idx + delta;
  if (idx < 0 || nextIdx < 0 || nextIdx >= validValues.length) return;
  sel.value = validValues[nextIdx];
  renderTimeCross();
}

function renderTimeCross() {
  populateTimeQuestions();
  populateTimeTargets();
  updateTimeQuestionNavButtons();
  const err = document.getElementById('timeCrossError');
  const m = questionMasterList.find(x => x.questionId === document.getElementById('timeQuestionSelect')?.value);
  const rows = timeRows();
  if (err) err.textContent = '';

  if (!m || !rows.length) {
    document.getElementById('timeCrossMeta').innerHTML = '<div class="time-stat">分析対象データがありません。</div>';
    return;
  }

  const mode = document.getElementById('timeModeSelect')?.value || 'fixed';
  const bounds = ['timeB1', 'timeB2', 'timeB3', 'timeB4'].map(id => Number(document.getElementById(id)?.value));
  if (mode === 'fixed' && (!bounds.every(Number.isFinite) || bounds.some(x => x < 0) || !(bounds[0] < bounds[1] && bounds[1] < bounds[2] && bounds[2] < bounds[3]))) {
    err.textContent = '固定境界は0以上の数値を小さい順に入力してください。';
    return;
  }

  const col = collectTimeData(rows, m);
  const times = col.data.map(x => x.time);
  const mean = times.length ? times.reduce((a, b) => a + b, 0) / times.length : NaN;
  const q1 = timeQuantile(times, .25);
  const med = timeQuantile(times, .5);
  const q3 = timeQuantile(times, .75);
  const long = times.filter(x => x >= 600).length;
  const binDef = makeTimeBins(col.data, mode, bounds);
  const bins = aggregateTimeBins(col.data, binDef.specs);
  const unit = document.getElementById('timeUnitSelect')?.value || 'csv-all';
  const target = document.getElementById('timeTargetSelect')?.value || 'csv-all';
  const label = unit === 'csv-all' ? '読み込んだCSV全体' : unit === 'class' ? formatGroupLabel(target) : target;

  document.getElementById('timeCrossMeta').innerHTML = [
    ['対象', label],
    ['問題', `${m.questionId} ${m.displayName || ''}`],
    ['問題形式', m.questionType || '-'],
    ['対象人数', rows.length + '人'],
    ['時間有効', col.data.length + '人'],
    ['0秒除外', col.zeroExcluded + '人'],
    ['時間欠損', col.missing + '人'],
    ['平均', Number.isFinite(mean) ? mean.toFixed(1) + '秒' : '-'],
    ['中央値', Number.isFinite(med) ? med.toFixed(1) + '秒' : '-'],
    ['Q1', Number.isFinite(q1) ? q1.toFixed(1) + '秒' : '-'],
    ['Q3', Number.isFinite(q3) ? q3.toFixed(1) + '秒' : '-']
  ].map(x => `<div class="time-stat"><span>${escapeHtml(x[0])}</span><b>${escapeHtml(String(x[1]))}</b></div>`).join('');

  const w = document.getElementById('timeLongWarning');
  w.style.display = long ? 'block' : 'none';
  w.textContent = long ? `600秒以上の長時間値：${long}人（分析からは除外していません）` : '';

  document.getElementById('timeCrossTable').innerHTML = bins.map(b =>
    `<tr><td>${escapeHtml(b.label)}</td><td>${b.count}</td><td>${b.correct}</td><td>${b.nonCorrect}</td><td>${b.unanswered}</td><td>${b.rate.toFixed(1)}%</td></tr>`
  ).join('');

  if (charts.timeCross) charts.timeCross.destroy();
  const c = document.getElementById('timeCrossChart');
  if (c) {
    charts.timeCross = new Chart(c, {
      data: {
        labels: bins.map(x => x.label),
        datasets: [
          { type: 'bar', label: '人数', data: bins.map(x => x.count), backgroundColor: 'rgba(52,152,219,.65)', yAxisID: 'y' },
          { type: 'line', label: '正答率', data: bins.map(x => Number(x.rate.toFixed(1))), borderColor: '#d63031', backgroundColor: '#d63031', pointRadius: 4, yAxisID: 'y1' }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        scales: {
          y: { beginAtZero: true, title: { display: true, text: '人数' } },
          y1: { beginAtZero: true, max: 100, position: 'right', grid: { drawOnChartArea: false }, ticks: { callback: v => v + '%' }, title: { display: true, text: '正答率' } }
        }
      }
    });
  }

  if (charts.timeBox) charts.timeBox.destroy();
  const box = document.getElementById('timeBoxChart');
  const correctTimes = col.data.filter(x => x.correct).map(x => x.time);
  const nonTimes = col.data.filter(x => !x.correct).map(x => x.time);
  const boxYScale = { beginAtZero: true, title: { display: true, text: '秒' } };
  if (Number.isFinite(timeBoxAxisMaxApplied) && timeBoxAxisMaxApplied > 0) {
    boxYScale.max = timeBoxAxisMaxApplied;
  }

  const overCorrect = Number.isFinite(timeBoxAxisMaxApplied) ? correctTimes.filter(x => x > timeBoxAxisMaxApplied).length : 0;
  const overNon = Number.isFinite(timeBoxAxisMaxApplied) ? nonTimes.filter(x => x > timeBoxAxisMaxApplied).length : 0;
  const axisInfo = document.getElementById('timeBoxAxisInfo');
  if (axisInfo) {
    axisInfo.style.display = Number.isFinite(timeBoxAxisMaxApplied) ? 'block' : 'none';
    axisInfo.textContent = Number.isFinite(timeBoxAxisMaxApplied)
      ? `表示上限：${timeBoxAxisMaxApplied.toFixed(1)}秒／上限超過：${overCorrect + overNon}人（正答 ${overCorrect}人、非正答 ${overNon}人）※表示範囲のみを制限し、集計からは除外していません。`
      : '';
  }

  if (box && typeof Chart !== 'undefined') {
    charts.timeBox = new Chart(box, {
      type: 'boxplot',
      data: {
        labels: ['正答', '非正答'],
        datasets: [{
          label: 'ページ滞在時間（秒）',
          data: [correctTimes, nonTimes],
          backgroundColor: ['rgba(214,48,49,.35)', 'rgba(52,152,219,.35)'],
          borderColor: ['#d63031', '#2980b9']
        }]
      },
      options: { responsive: true, maintainAspectRatio: false, animation: false, scales: { y: boxYScale } }
    });
  }

  const headers = ['集計単位', '対象名', '問題番号', '表示名', '問題形式', '採点形式', '区分方式', '時間区分', '下限秒', '上限秒', '人数', '正答人数', '非正答人数', '無解答人数', '正答率', '時間データ有効人数', '0秒除外人数', '時間データ欠損人数', '600秒以上人数', '平均', '中央値', 'Q1', 'Q3'];
  const rowsOut = bins.map(b => [
    getRegionUnitLabel(unit),
    label,
    m.questionId,
    m.displayName || '',
    m.questionType || '',
    m.scoringType || '',
    mode === 'fixed' ? '固定区分' : '四分位区分',
    b.label,
    b.lo,
    b.hi == null ? '' : b.hi,
    b.count,
    b.correct,
    b.nonCorrect,
    b.unanswered,
    b.rate.toFixed(1),
    col.data.length,
    col.zeroExcluded,
    col.missing,
    long,
    Number.isFinite(mean) ? mean.toFixed(1) : '',
    Number.isFinite(med) ? med.toFixed(1) : '',
    Number.isFinite(q1) ? q1.toFixed(1) : '',
    Number.isFinite(q3) ? q3.toFixed(1) : ''
  ]);
  const text = [headers, ...rowsOut].map(r => r.join('\t')).join('\n');
  document.getElementById('timeCrossExport').value = text;
  timeCrossLast = text;
}

function copyTimeCrossData() {
  const t = document.getElementById('timeCrossExport');
  if (!t) return;
  t.select();
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(t.value);
  else document.execCommand('copy');
}