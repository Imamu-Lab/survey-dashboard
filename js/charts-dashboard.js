/* =========================================================
   1. Chart.js 共通描画 & ラベルプラグイン
   ========================================================= */
function drawChart(id, type, labels, datasets, title, plugins = []) {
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
      scales: type === 'radar'
        ? { r: { min: 0, max: 100, ticks: { stepSize: 20 } } }
        : { y: { beginAtZero: true, grace: '15%' } }
    },
    plugins
  });
}

const barLabel = {
  id: 'barLabel',
  afterDatasetsDraw(c) {
    const { ctx } = c;
    c.data.datasets.forEach((ds, di) => {
      const meta = c.getDatasetMeta(di);
      if (meta.hidden || ds.type === 'line') return;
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

const radarNumLabel = {
  id: 'radarNumLabel',
  afterDatasetsDraw(c) {
    const { ctx } = c;
    c.data.datasets.forEach((ds, di) => {
      const meta = c.getDatasetMeta(di);
      if (meta.hidden) return;
      meta.data.forEach((p, i) => {
        const v = ds.data[i];
        if (v == null) return;
        ctx.save();
        ctx.fillStyle = '#2c3e50';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(String(v), p.x, p.y - 7);
        ctx.restore();
      });
    });
  }
};

const compareRadarValueLabel = {
  id: 'compareRadarValueLabel',
  afterDatasetsDraw(c) {
    const { ctx } = c;
    c.data.datasets.forEach((ds, di) => {
      const meta = c.getDatasetMeta(di);
      if (meta.hidden) return;
      meta.data.forEach((p, i) => {
        const v = ds.data[i];
        if (v == null) return;
        ctx.save();
        ctx.fillStyle = ds.borderColor || '#2c3e50';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        const yOffset = di === 0 ? -8 : 12;
        ctx.fillText(String(v), p.x, p.y + yOffset);
        ctx.restore();
      });
    });
  }
};

const regionAspectValueLabel = {
  id: 'regionAspectValueLabel',
  afterDatasetsDraw(c) {
    const { ctx } = c;
    c.data.datasets.forEach((ds, di) => {
      const meta = c.getDatasetMeta(di);
      if (meta.hidden) return;
      meta.data.forEach((p, i) => {
        const v = ds.data[i];
        if (v == null || !Number.isFinite(Number(v))) return;
        ctx.save();
        ctx.fillStyle = ds.type === 'line' ? (ds.borderColor || '#c0392b') : '#2c3e50';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        const yOffset = ds.type === 'line' ? -9 : -6;
        ctx.fillText(Number(v).toFixed(1) + '%', p.x, p.y + yOffset);
        ctx.restore();
      });
    });
  }
};

const choiceCompareLabel = {
  id: 'choiceCompareLabel',
  afterDatasetsDraw(c) {
    const { ctx } = c;
    c.data.datasets.forEach((ds, di) => {
      const meta = c.getDatasetMeta(di);
      if (meta.hidden) return;
      meta.data.forEach((p, i) => {
        const v = ds.data[i];
        if (v == null || !Number.isFinite(Number(v))) return;
        ctx.save();
        ctx.fillStyle = ds.type === 'line' ? '#6b7280' : '#2c3e50';
        ctx.font = ds.type === 'line' ? 'bold 10px sans-serif' : 'bold 11px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(Number(v).toFixed(1), p.x, p.y + (ds.type === 'line' ? 14 : -5));
        ctx.restore();
      });
    });
  }
};

/* =========================================================
   2. 箱ひげ図（Boxplot）描画共通
   ========================================================= */
function quartileForBox(sorted, q) {
  if (!sorted.length) return NaN;
  const p = (sorted.length - 1) * q;
  const b = Math.floor(p);
  const r = p - b;
  return sorted[b + 1] !== undefined ? sorted[b] + r * (sorted[b + 1] - sorted[b]) : sorted[b];
}

function makeBoxStats(min, q1, median, q3, max) {
  return {
    min,
    minStats: min,
    whiskerMin: min,
    lowerWhisker: min,
    q1,
    median,
    q3,
    max,
    maxStats: max,
    whiskerMax: max,
    upperWhisker: max,
    outliers: [],
    items: []
  };
}

function computeBoxStatsFromRows(rows) {
  const vals = (rows || []).map(x => parseNumber(x.totalScore, NaN)).filter(Number.isFinite).sort((a, b) => a - b);
  if (!vals.length) return null;
  return makeBoxStats(vals[0], quartileForBox(vals, .25), quartileForBox(vals, .5), quartileForBox(vals, .75), vals[vals.length - 1]);
}

function getPrefBoxStatsAdmin() {
  const z = prefStats && prefStats.summary ? prefStats.summary : {};
  const min = parseNumber(z.minScore, NaN);
  const q1 = parseNumber(z.q1, NaN);
  const med = parseNumber(z.median, NaN);
  const q3 = parseNumber(z.q3, NaN);
  const max = parseNumber(z.maxScore, NaN);
  return [min, q1, med, q3, max].every(Number.isFinite) ? makeBoxStats(min, q1, med, q3, max) : null;
}

function drawAdminBoxplot(id, messageId, series, title) {
  const c = document.getElementById(id);
  const msg = document.getElementById(messageId);
  if (!c || typeof Chart === 'undefined') return;
  if (charts[id]) {
    charts[id].destroy();
    charts[id] = null;
  }
  if (msg) msg.textContent = '';

  if (!isBoxplotLibraryLoaded()) {
    if (msg) msg.textContent = '箱ひげ図ライブラリが読み込まれていません。lib/chartjs-chart-boxplot.umd.min.js の配置を確認してください。';
    return;
  }
  const valid = series.filter(x => x && x.stats);
  if (!valid.length) {
    if (msg) msg.textContent = '箱ひげ図に必要なデータがありません。';
    return;
  }

  const axisBase = Math.max(1, parseNumber(overallMaxScore, 0));
  try {
    charts[id] = new Chart(c.getContext('2d'), {
      type: 'boxplot',
      data: {
        labels: valid.map(x => x.label),
        datasets: [{
          label: '得点分布',
          data: valid.map(x => x.stats),
          backgroundColor: valid.map(x => x.bg),
          borderColor: valid.map(x => x.border),
          borderWidth: 2,
          itemRadius: 0,
          minStats: 'min',
          maxStats: 'max'
        }]
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        animation: false,
        minStats: 'min',
        maxStats: 'max',
        boxplot: { minStats: 'min', maxStats: 'max' },
        plugins: {
          title: { display: true, text: title },
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: function(ctx) {
                const v = ctx.raw || {};
                const f = x => Number.isFinite(Number(x)) ? Number(x).toFixed(1) : '-';
                return [`最小値: ${f(v.min)}`, `Q1: ${f(v.q1)}`, `中央値: ${f(v.median)}`, `Q3: ${f(v.q3)}`, `最大値: ${f(v.max)}`];
              }
            }
          }
        },
        scales: {
          x: {
            min: -axisBase * .05,
            max: axisBase * 1.07,
            title: { display: true, text: '得点' },
            ticks: { callback: v => Number.isInteger(Number(v)) && v >= 0 && v <= overallMaxScore ? String(v) : '' }
          },
          y: { title: { display: false } }
        }
      }
    });
  } catch (e) {
    console.error('箱ひげ図描画エラー:', e);
    if (msg) msg.textContent = '箱ひげ図の描画に失敗しました。ライブラリまたはデータ形式を確認してください。';
  }
}

function drawOverallBoxplotAdmin() {
  const wholeLabel = isSchoolRole() ? '学校' : 'CSV全体';
  drawAdminBoxplot(
    'overallBoxplotChart',
    'overallBoxplotMessage',
    [
      { label: '県', stats: getPrefBoxStatsAdmin(), bg: 'rgba(127,140,141,.22)', border: '#7f8c8d' },
      { label: wholeLabel, stats: computeBoxStatsFromRows(analysisRows), bg: 'rgba(52,152,219,.28)', border: '#3498db' }
    ],
    `得点分布の概要（箱ひげ図：県・${wholeLabel}）`
  );
}

function drawRegionBoxplotAdmin(rows, target, unit = 'municipality') {
  const series = [
    { label: '県', stats: getPrefBoxStatsAdmin(), bg: 'rgba(127,140,141,.22)', border: '#7f8c8d' }
  ];
  let title = '得点分布の概要（箱ひげ図：県・選択対象）';

  if (unit === 'class') {
    const wholeLabel = (isSchoolRole() || (scopeStats && scopeStats.schools instanceof Set && scopeStats.schools.size === 1)) ? '学校全体' : 'CSV全体';
    series.push({ label: wholeLabel, stats: computeBoxStatsFromRows(analysisRows), bg: 'rgba(52,152,219,.24)', border: '#3498db' });
    series.push({ label: target || '選択クラス', stats: computeBoxStatsFromRows(rows), bg: 'rgba(155,89,182,.26)', border: '#8e44ad' });
    title = `得点分布の概要（箱ひげ図：県・${wholeLabel}・選択クラス）`;
  } else {
    series.push({ label: target || '選択対象', stats: computeBoxStatsFromRows(rows), bg: 'rgba(155,89,182,.26)', border: '#8e44ad' });
  }

  drawAdminBoxplot('regionBoxplotChart', 'regionBoxplotMessage', series, title);
}

function getCompareRowsOrPrefStats(unit, target) {
  return unit === 'pref' ? getPrefBoxStatsAdmin() : computeBoxStatsFromRows(getRowsForCompareSelection(unit, target) || []);
}

function drawCompareBoxplotAdmin(lu, lt, ru, rt, ls, rs) {
  drawAdminBoxplot(
    'compareBoxplotChart',
    'compareBoxplotMessage',
    [
      { label: ls.label, stats: getCompareRowsOrPrefStats(lu, lt), bg: 'rgba(127,140,141,.22)', border: '#7f8c8d' },
      { label: rs.label, stats: getCompareRowsOrPrefStats(ru, rt), bg: 'rgba(52,152,219,.28)', border: '#3498db' }
    ],
    '得点分布の概要（箱ひげ図：左対象・右対象）'
  );
}

/* =========================================================
   3. 得点層・観点別・県データ参照共通
   ========================================================= */
function getPrefQuartileValues() {
  const q1 = parseNumber(prefStats.summary.q1, NaN);
  const med = parseNumber(prefStats.summary.median, NaN);
  const q3 = parseNumber(prefStats.summary.q3, NaN);
  return { q1, med, q3, valid: Number.isFinite(q1) && Number.isFinite(med) && Number.isFinite(q3) };
}

function getScoreLayerLabels(q) {
  if (!q.valid) return ['A層', 'B層', 'C層', 'D層'];
  return [`A層（${q.q3}点超）`, `B層（${q.med}点超〜${q.q3}点）`, `C層（${q.q1}点超〜${q.med}点）`, `D層（${q.q1}点以下）`];
}

function classifyByPrefQuartile(score, q) {
  if (!q.valid) return null;
  if (score > q.q3) return 0;
  if (score > q.med) return 1;
  if (score > q.q1) return 2;
  return 3;
}

function buildOverallScoreLayerData(rows) {
  const q = getPrefQuartileValues();
  const labels = getScoreLayerLabels(q);
  const counts = [0, 0, 0, 0];
  if (q.valid) {
    (rows || []).forEach(st => {
      const i = classifyByPrefQuartile(parseNumber(st.totalScore, 0), q);
      if (i != null) counts[i]++;
    });
  }
  const total = (rows || []).length;
  return { labels, data: counts.map(c => total ? Number((c / total * 100).toFixed(1)) : 0), valid: q.valid };
}

function drawOverallScoreLayerAdmin() {
  const x = buildOverallScoreLayerData(analysisRows);
  const id = 'overallScoreLayerChart';
  if (!x.valid) {
    if (charts[id]) {
      charts[id].destroy();
      charts[id] = null;
    }
    return;
  }
  const labels = x.labels.slice().reverse();
  const data = x.data.slice().reverse();
  drawChart(
    id,
    'bar',
    labels,
    [{
      type: 'bar',
      label: isSchoolRole() ? '学校割合 (%)' : 'CSV全体割合 (%)',
      data,
      backgroundColor: ['rgba(155,89,182,.70)', 'rgba(46,204,113,.70)', 'rgba(52,152,219,.70)', 'rgba(230,126,34,.75)'],
      borderColor: ['#9b59b6', '#2ecc71', '#3498db', '#e67e22'],
      borderWidth: 1
    }],
    '得点層分布（県四分位基準：低得点側→高得点側）',
    [barLabel]
  );
}

function getCompareScoreLayerSeries(unit, target) {
  const q = getPrefQuartileValues();
  const labels = getScoreLayerLabels(q);
  const counts = [0, 0, 0, 0];
  if (!q.valid) return { labels, data: null, valid: false };

  if (unit === 'pref') {
    let total = 0;
    prefStats.scoreDist.forEach(x => {
      const start = Math.round(parseNumber(x.start, 0));
      const end = Math.round(parseNumber(x.end, start));
      const count = parseNumber(x.count, 0);
      const width = Math.max(1, end - start + 1);
      for (let pt = start; pt <= end; pt++) {
        const i = classifyByPrefQuartile(pt, q);
        if (i != null) {
          counts[i] += count / width;
          total += count / width;
        }
      }
    });
    return { labels, data: total ? counts.map(c => Number((c / total * 100).toFixed(1))) : [0, 0, 0, 0], valid: true };
  }

  const rows = getRowsForCompareSelection(unit, target) || [];
  rows.forEach(st => {
    const i = classifyByPrefQuartile(parseNumber(st.totalScore, 0), q);
    if (i != null) counts[i]++;
  });
  return { labels, data: rows.length ? counts.map(c => Number((c / rows.length * 100).toFixed(1))) : [0, 0, 0, 0], valid: true };
}

function drawCompareScoreLayerAdmin(lu, lt, ru, rt, ls, rs) {
  const left = getCompareScoreLayerSeries(lu, lt);
  const right = getCompareScoreLayerSeries(ru, rt);
  const id = 'compareScoreLayerChart';
  if (!left.valid || !right.valid) {
    if (charts[id]) {
      charts[id].destroy();
      charts[id] = null;
    }
    return;
  }
  const labels = right.labels.slice().reverse();
  const leftData = left.data.slice().reverse();
  const rightData = right.data.slice().reverse();
  const layerColors = ['rgba(155,89,182,.70)', 'rgba(46,204,113,.70)', 'rgba(52,152,219,.70)', 'rgba(230,126,34,.75)'];
  const layerBorders = ['#9b59b6', '#2ecc71', '#3498db', '#e67e22'];

  drawChart(
    id,
    'bar',
    labels,
    [
      { type: 'line', label: `${ls.label} 割合 (%)`, data: leftData, borderColor: '#7f8c8d', backgroundColor: '#7f8c8d', borderWidth: 3, pointRadius: 4, tension: .25, fill: false, order: -1 },
      { type: 'bar', label: `${rs.label} 割合 (%)`, data: rightData, backgroundColor: layerColors, borderColor: layerBorders, borderWidth: 1 }
    ],
    '得点層分布（D層→A層：左対象折れ線・右対象棒）',
    [barLabel]
  );
}

function getAspectValidation() {
  const values = [...new Set(scoreMasters.map(m => cleanText(m.aspect)).filter(Boolean))];
  const unexpected = values.filter(a => a !== '知' && a !== '思');
  return { values, unexpected, valid: unexpected.length === 0 };
}

function getAspectLabels() {
  const v = getAspectValidation();
  if (!v.valid) return [];
  return ['知', '思'].filter(a => v.values.includes(a));
}

function updateAspectChartEmptyMessage(emptyId) {
  const el = document.getElementById(emptyId);
  if (!el) return;
  const v = getAspectValidation();
  if (v.unexpected.length) {
    el.textContent = '観点別グラフを表示できません。問題マスタの観点には「知」または「思」を入力してください。想定外の値：' + v.unexpected.join('、');
    return;
  }
  el.textContent = 'この教科では、観点別の情報は設定されていません。';
}

function getCsvAspectRateData(rows, labels) {
  const totals = {};
  const maxTotals = {};
  labels.forEach(a => {
    totals[a] = 0;
    maxTotals[a] = 0;
  });
  (rows || []).forEach(st => questionList.forEach(q => {
    const m = questionMasterMap[q];
    const a = cleanText(m?.aspect);
    if (!a || totals[a] === undefined) return;
    const r = st.responses[q];
    if (!r) return;
    const score = parseNumber(r.score, NaN);
    const max = parseNumber(r.maxScore, NaN);
    if (Number.isFinite(score) && Number.isFinite(max) && max > 0) {
      totals[a] += score;
      maxTotals[a] += max;
    }
  }));
  return labels.map(a => maxTotals[a] > 0 ? Number((totals[a] / maxTotals[a] * 100).toFixed(1)) : null);
}

function getPrefAspectRateData(labels) {
  if (!prefStats.loaded) return null;
  const weighted = {};
  const weights = {};
  labels.forEach(a => {
    weighted[a] = 0;
    weights[a] = 0;
  });
  questionList.forEach(q => {
    const m = questionMasterMap[q];
    const a = cleanText(m?.aspect);
    const rate = Number(prefStats.questionRates[q]);
    const max = parseNumber(m?.maxScore, NaN);
    if (!a || weighted[a] === undefined || !Number.isFinite(rate) || !Number.isFinite(max) || max <= 0) return;
    weighted[a] += rate * max;
    weights[a] += max;
  });
  const data = labels.map(a => weights[a] > 0 ? Number((weighted[a] / weights[a]).toFixed(1)) : null);
  return data.some(v => v !== null) ? data : null;
}

function drawOverallAspectRateChart() {
  const wrap = document.getElementById('aspectRateWrap');
  const labels = getAspectLabels();
  if (!wrap) return;
  updateAspectChartEmptyMessage('aspectRateEmpty');
  if (charts.aspectRateChart) {
    charts.aspectRateChart.destroy();
    charts.aspectRateChart = null;
  }
  if (!labels.length) {
    wrap.classList.add('empty');
    return;
  }
  wrap.classList.remove('empty');

  const local = getCsvAspectRateData(analysisRows, labels);
  const datasets = [{ type: 'bar', label: (isSchoolRole() ? '学校' : 'CSV全体') + ' 平均正答率 (%)', data: local, backgroundColor: 'rgba(39,174,96,.68)', borderColor: '#1e8449', borderWidth: 1 }];
  const pref = getPrefAspectRateData(labels);
  if (pref) {
    datasets.push({ type: 'line', label: '県 平均正答率 (%)', data: pref, borderColor: '#c0392b', backgroundColor: '#c0392b', borderWidth: 3, pointRadius: 4, pointHoverRadius: 5, tension: .2, fill: false, order: -1 });
  }
  const c = document.getElementById('aspectRateChart');
  if (!c || typeof Chart === 'undefined') return;
  charts.aspectRateChart = new Chart(c.getContext('2d'), {
    type: 'bar',
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: {
        legend: { display: true },
        tooltip: { callbacks: { label: ctx => `${ctx.dataset.label}: ${ctx.raw == null ? '-' : Number(ctx.raw).toFixed(1)}%` } }
      },
      scales: { y: { beginAtZero: true, min: 0, max: 100, ticks: { callback: v => v + '%' } } }
    },
    plugins: [barLabel]
  });
}

function getPrefChoiceRateData(m, data) {
  if (!prefStats.loaded || !m) return null;
  const values = data.map(x => {
    const code = x.isBlank ? '__blank__' : x.isUnknown ? '__master_out__' : compactText(x.code);
    const v = Number(prefStats.choiceRates[m.questionId + '||' + code]);
    return Number.isFinite(v) ? Number(v.toFixed(1)) : null;
  });
  return values.some(v => v !== null) ? values : null;
}

function getPrefQuestionCorrectRate(m) {
  if (!prefStats.loaded || !m) return null;
  const v = Number(prefStats.questionRates[m.questionId]);
  return Number.isFinite(v) ? Number(v.toFixed(1)) : null;
}

/* =========================================================
   4. 全体レポートタブ（overall）描画
   ========================================================= */
function getOverallPrefQuestionRates() {
  if (!prefStats.loaded) return null;
  const data = questionList.map(q => {
    const v = Number(prefStats.questionRates[q]);
    return Number.isFinite(v) ? Number(v.toFixed(1)) : null;
  });
  return data.some(v => v !== null) ? data : null;
}

function getOverallPrefAreaRates(labels) {
  if (!prefStats.loaded || !labels.length) return null;
  const weighted = {};
  const maxTotals = {};
  labels.forEach(a => {
    weighted[a] = 0;
    maxTotals[a] = 0;
  });
  questionList.forEach(q => {
    const m = questionMasterMap[q];
    const area = cleanText(m?.area);
    const rate = Number(prefStats.questionRates[q]);
    const max = parseNumber(m?.maxScore, NaN);
    if (!area || weighted[area] === undefined || !Number.isFinite(rate) || !Number.isFinite(max) || max <= 0) return;
    weighted[area] += rate * max;
    maxTotals[area] += max;
  });
  const data = labels.map(a => maxTotals[a] > 0 ? Number((weighted[a] / maxTotals[a]).toFixed(1)) : null);
  return data.some(v => v !== null) ? data : null;
}

function drawOverallDashboard() {
  const count = analysisRows.length;
  const rates = analysisRows.map(x => scoreRate(x.totalScore, x.maxScore));
  const scores = analysisRows.map(x => x.totalScore);
  const avgRate = count ? rates.reduce((a, b) => a + b, 0) / count : 0;
  const wholeLabel = isSchoolRole() ? '学校' : 'CSV全体';

  document.getElementById('participantCount').textContent = count + ' 人';
  document.getElementById('averageRate').textContent = avgRate.toFixed(1) + '%';
  document.getElementById('overallMaxScore').textContent = overallMaxScore + ' 点';

  const qCorrect = Array(questionList.length).fill(0);
  analysisRows.forEach(st => questionList.forEach((q, i) => {
    if (st.responses[q]?.isCorrect) qCorrect[i]++;
  }));
  const qRates = qCorrect.map(c => count ? Number((c / count * 100).toFixed(1)) : 0);
  const questionDatasets = [{
    label: `${wholeLabel} 正答率 (%)`,
    data: qRates,
    borderColor: '#3498db',
    backgroundColor: 'rgba(52,152,219,.18)',
    borderWidth: 2,
    pointBackgroundColor: '#3498db'
  }];
  const prefQuestionRates = getOverallPrefQuestionRates();
  if (prefQuestionRates) {
    questionDatasets.unshift({
      label: '県 正答率 (%)',
      data: prefQuestionRates,
      borderColor: 'rgba(127,140,141,.9)',
      backgroundColor: 'rgba(127,140,141,.10)',
      borderWidth: 2,
      pointBackgroundColor: '#7f8c8d'
    });
  }
  drawChart('questionRateChart', 'radar', questionList.map(q => questionMasterMap[q]?.displayName || q), questionDatasets, `問題別正答率（${wholeLabel}・県比較）`, [radarNumLabel]);

  /* 領域別正答率（配点ベースに統一） */
  areasList = [...new Set(questionList.map(q => areaMap[q]).filter(Boolean))];
  const areaScore = {};
  const areaMax = {};
  areasList.forEach(a => {
    areaScore[a] = 0;
    areaMax[a] = 0;
  });
  analysisRows.forEach(st => questionList.forEach(q => {
    const a = areaMap[q];
    const r = st.responses[q];
    if (!a || !r || areaScore[a] === undefined) return;
    const score = parseNumber(r.score, NaN);
    const max = parseNumber(r.maxScore, NaN);
    if (Number.isFinite(score) && Number.isFinite(max) && max > 0) {
      areaScore[a] += score;
      areaMax[a] += max;
    }
  }));
  const areaRates = areasList.map(a => areaMax[a] > 0 ? Number((areaScore[a] / areaMax[a] * 100).toFixed(1)) : 0);
  const areaDatasets = [{
    label: `${wholeLabel} 領域別平均正答率 (%)`,
    data: areaRates,
    borderColor: '#e67e22',
    backgroundColor: 'rgba(230,126,34,.18)',
    borderWidth: 2,
    pointBackgroundColor: '#e67e22'
  }];
  const prefAreaRates = getOverallPrefAreaRates(areasList);
  if (prefAreaRates) {
    areaDatasets.unshift({
      label: '県 領域別平均正答率 (%)',
      data: prefAreaRates,
      borderColor: 'rgba(127,140,141,.9)',
      backgroundColor: 'rgba(127,140,141,.10)',
      borderWidth: 2,
      pointBackgroundColor: '#7f8c8d'
    });
  }
  drawChart('areaRateChart', 'radar', areasList, areaDatasets, `領域別平均正答率（${wholeLabel}・県比較）`, [radarNumLabel]);

  const hist = createScoreHistogram(scores, overallMaxScore);
  const pct = hist.data.map(v => count ? Number((v / count * 100).toFixed(1)) : 0);
  const overallDist = buildRegionScoreDistributionData(analysisRows);
  const overallDistDatasets = [{ type: 'bar', label: `${wholeLabel}割合 (%)`, data: pct, backgroundColor: 'rgba(52,152,219,.65)', borderColor: '#3498db', borderWidth: 1 }];
  if (prefStats.loaded && prefStats.scoreDist.length) {
    overallDistDatasets.push({ type: 'line', label: '県割合 (%)', data: overallDist.prefData, borderColor: '#c0392b', backgroundColor: '#c0392b', borderWidth: 3, pointRadius: 4, tension: .25, fill: false, order: -1 });
  }
  drawChart('scoreDistChart', 'bar', hist.labels, overallDistDatasets, prefStats.loaded && prefStats.scoreDist.length ? `得点分布（${wholeLabel}棒・県折れ線）` : `得点分布（${wholeLabel}）`, [barLabel]);

  drawOverallAspectRateChart();
  drawRegionAvgChart();
  drawOverallScoreLayerAdmin();
  drawOverallBoxplotAdmin();
  renderPrefExportTable();
  if (typeof refreshAiDrawer === 'function') refreshAiDrawer();
}

function drawRegionAvgChart() {
  let unit = 'municipality';
  let title = '市町村教育委員会別平均正答率';

  if (isSchoolRole() && isClassUnitAvailable()) {
    unit = 'class';
    title = 'クラス別平均正答率';
  } else if (scopeStats.municipalities.size <= 1) {
    unit = 'schoolName';
    title = '学校別平均正答率';
  }

  const groups = {};
  analysisRows.forEach(st => {
    const key = unit === 'class'
      ? (st.group || '')
      : unit === 'schoolName'
        ? (st.schoolName || st.schoolCode)
        : (st.municipality || '未設定');
    if (!key) return;
    (groups[key] || (groups[key] = { totalRate: 0, count: 0 })).totalRate += scoreRate(st.totalScore, st.maxScore);
    groups[key].count++;
  });

  const keys = Object.keys(groups).sort((a, b) =>
    unit === 'class' ? naturalGroupCompare(a, b) : String(a).localeCompare(String(b), 'ja')
  );
  const labels = unit === 'class' ? keys.map(formatGroupLabel) : keys;
  const data = keys.map(k => Number((groups[k].totalRate / groups[k].count).toFixed(1)));
  const datasets = [{ type: 'bar', label: unit === 'class' ? 'クラス平均正答率 (%)' : '平均正答率 (%)', data, backgroundColor: 'rgba(155,89,182,.70)', borderColor: '#8e44ad', borderWidth: 1 }];

  const prefStoredRate = parseNumber(prefStats.summary.averageRate, NaN);
  const prefAverageScore = parseNumber(prefStats.summary.averageScore, NaN);
  const prefFullScore = parseNumber(prefStats.summary.fullScore, NaN);
  const prefDenom = Number.isFinite(prefFullScore) && prefFullScore > 0 ? prefFullScore : parseNumber(overallMaxScore, NaN);
  const prefAverageRate = Number.isFinite(prefStoredRate)
    ? prefStoredRate
    : (Number.isFinite(prefAverageScore) && Number.isFinite(prefDenom) && prefDenom > 0 ? prefAverageScore / prefDenom * 100 : NaN);

  if (labels.length && Number.isFinite(prefAverageRate)) {
    datasets.push({ type: 'line', label: '県平均正答率 (%)', data: labels.map(() => Number(prefAverageRate.toFixed(1))), borderColor: '#c0392b', backgroundColor: '#c0392b', borderWidth: 3, pointRadius: 0, pointHoverRadius: 4, tension: 0, fill: false, order: -1 });
  }
  drawChart('regionAvgChart', 'bar', labels, datasets, Number.isFinite(prefAverageRate) ? title + '（県平均線）' : title, [barLabel]);
}

/* =========================================================
   5. 選択レポートタブ（region）描画
   ========================================================= */
function populateRegionTargetSelect(selectFirst = false) {
  const sel = document.getElementById('regionTargetSelect');
  if (!sel) return;
  const unit = document.getElementById('regionUnitSelect')?.value || 'office';
  const previous = sel.value;
  let values = [];
  if (unit === 'office') values = [...scopeStats.offices];
  else if (unit === 'school') values = [...scopeStats.schools];
  else if (unit === 'class') values = scopeStats && scopeStats.groups ? [...scopeStats.groups] : [];
  else values = [...scopeStats.municipalities];

  if (unit === 'class') values.sort(naturalGroupCompare);
  else values.sort((a, b) => String(a).localeCompare(String(b), 'ja', { numeric: true }));

  sel.innerHTML = '<option value="">-- 選択してください --</option>';
  values.forEach(v => {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = unit === 'class' ? formatGroupLabel(v) : v;
    sel.appendChild(o);
  });
  if (previous && values.includes(previous)) sel.value = previous;
  else if (selectFirst && values.length) sel.value = values[0];
}

function handleRegionUnitChange() {
  populateRegionTargetSelect(true);
  if (document.getElementById('regionTargetSelect')?.value) drawRegionDashboard();
  else if (typeof refreshAiDrawer === 'function') refreshAiDrawer();
}

function handleRegionTargetChange() {
  if (document.getElementById('regionTargetSelect')?.value) drawRegionDashboard();
  else if (typeof refreshAiDrawer === 'function') refreshAiDrawer();
}

function getRowsForRegionSelection(unit, target) {
  if (!target) return [];
  if (unit === 'office') return analysisRows.filter(st => st.office === target);
  if (unit === 'school') return analysisRows.filter(st => st.schoolName === target || st.schoolCode === target);
  if (unit === 'class') return analysisRows.filter(st => st.group === target);
  return analysisRows.filter(st => st.municipality === target);
}

function getRegionUnitLabel(unit) {
  if (unit === 'office') return '教育事務所';
  if (unit === 'school') return '学校';
  if (unit === 'class') return 'クラス';
  return '市町村教育委員会';
}

function calcRowsAverageRate(rows) {
  if (!rows.length) return NaN;
  const rates = rows.map(st => scoreRate(st.totalScore, st.maxScore)).filter(Number.isFinite);
  return rates.length ? rates.reduce((a, b) => a + b, 0) / rates.length : NaN;
}

function getRegionQuestionRateData(rows) {
  if (!rows.length) return [];
  const scores = Array(questionList.length).fill(0);
  const maxScores = Array(questionList.length).fill(0);
  rows.forEach(st => questionList.forEach((q, i) => {
    const r = st.responses[q];
    if (!r) return;
    const score = parseNumber(r.score, NaN);
    const max = parseNumber(r.maxScore, NaN);
    if (Number.isFinite(score) && Number.isFinite(max) && max > 0) {
      scores[i] += score;
      maxScores[i] += max;
    }
  }));
  return questionList.map((q, i) => maxScores[i] > 0 ? Number((scores[i] / maxScores[i] * 100).toFixed(1)) : null);
}

function getPrefQuestionRateDataForAdmin() {
  if (!prefStats.loaded) return null;
  const data = questionList.map(q => {
    const v = prefStats.questionRates[q];
    return Number.isFinite(v) ? Number(Number(v).toFixed(1)) : null;
  });
  return data.some(v => v !== null) ? data : null;
}

function drawRegionQuestionRateChart(rows, target) {
  const labels = questionList.map(q => questionMasterMap[q]?.displayName || q);
  const regionData = getRegionQuestionRateData(rows);
  if (!rows.length || !labels.length) {
    if (charts.regionQuestionRateChart) {
      charts.regionQuestionRateChart.destroy();
      charts.regionQuestionRateChart = null;
    }
    return;
  }
  const datasets = [{ label: `${target} 正答率 (%)`, data: regionData, borderColor: '#3498db', backgroundColor: 'rgba(52,152,219,.20)', borderWidth: 2, pointBackgroundColor: '#3498db' }];
  const prefData = getPrefQuestionRateDataForAdmin();
  if (prefData) {
    datasets.unshift({ label: '県平均正答率 (%)', data: prefData, borderColor: 'rgba(127,140,141,.9)', backgroundColor: 'rgba(127,140,141,.10)', borderWidth: 2, pointBackgroundColor: '#7f8c8d' });
  }
  drawChart('regionQuestionRateChart', 'radar', labels, datasets, '問題別正答率（選択対象・県比較）', [radarNumLabel]);
}

function getRegionAreaRateData(rows) {
  if (!rows.length) return [];
  const labels = [...new Set(questionList.map(q => areaMap[q]).filter(Boolean))];
  const scores = {};
  const maxScores = {};
  labels.forEach(a => {
    scores[a] = 0;
    maxScores[a] = 0;
  });
  rows.forEach(st => questionList.forEach(q => {
    const a = areaMap[q];
    const r = st.responses[q];
    if (!a || scores[a] === undefined || !r) return;
    const score = parseNumber(r.score, NaN);
    const max = parseNumber(r.maxScore, NaN);
    if (Number.isFinite(score) && Number.isFinite(max) && max > 0) {
      scores[a] += score;
      maxScores[a] += max;
    }
  }));
  return labels.map(a => maxScores[a] > 0 ? Number((scores[a] / maxScores[a] * 100).toFixed(1)) : null);
}

function getPrefAreaRateDataForAdmin() {
  const labels = [...new Set(questionList.map(q => areaMap[q]).filter(Boolean))];
  if (!prefStats.loaded || !labels.length) return null;
  const weighted = {};
  const weights = {};
  labels.forEach(a => {
    weighted[a] = 0;
    weights[a] = 0;
  });
  questionList.forEach(q => {
    const a = areaMap[q];
    const rate = Number(prefStats.questionRates[q]);
    const max = parseNumber(questionMasterMap[q]?.maxScore, NaN);
    if (!a || weighted[a] === undefined || !Number.isFinite(rate) || !Number.isFinite(max) || max <= 0) return;
    weighted[a] += rate * max;
    weights[a] += max;
  });
  const data = labels.map(a => weights[a] > 0 ? Number((weighted[a] / weights[a]).toFixed(1)) : null);
  return data.some(v => v !== null) ? data : null;
}

function drawRegionAreaRateChart(rows, target) {
  const labels = [...new Set(questionList.map(q => areaMap[q]).filter(Boolean))];
  if (!rows.length || !labels.length) {
    if (charts.regionAreaRateChart) {
      charts.regionAreaRateChart.destroy();
      charts.regionAreaRateChart = null;
    }
    return;
  }
  const regionData = getRegionAreaRateData(rows);
  const datasets = [{ label: `${target} 領域別平均正答率 (%)`, data: regionData, borderColor: '#e67e22', backgroundColor: 'rgba(230,126,34,.20)', borderWidth: 2, pointBackgroundColor: '#e67e22' }];
  const prefData = getPrefAreaRateDataForAdmin();
  if (prefData) {
    datasets.unshift({ label: '県 領域別平均正答率 (%)', data: prefData, borderColor: 'rgba(127,140,141,.9)', backgroundColor: 'rgba(127,140,141,.10)', borderWidth: 2, pointBackgroundColor: '#7f8c8d' });
  }
  drawChart('regionAreaRateChart', 'radar', labels, datasets, '領域別平均正答率（選択対象・県比較）', [radarNumLabel]);
}

function buildRegionScoreDistributionData(rows) {
  const max = Math.max(0, Math.ceil(parseNumber(overallMaxScore, 0) || parseNumber(prefStats.summary.fullScore, 0) || 0));
  const labels = [];
  for (let i = 0; i <= max; i++) labels.push(String(i));
  const counts = Array(labels.length).fill(0);
  rows.forEach(st => {
    let n = Math.round(parseNumber(st.totalScore, 0));
    if (n < 0) n = 0;
    if (n > max) n = max;
    counts[n]++;
  });
  const denom = rows.length || 1;
  const regionData = counts.map(c => Number((c / denom * 100).toFixed(1)));

  const prefMap = {};
  const prefDenom = parseNumber(prefStats.summary.participantCount, 0) || prefStats.scoreDist.reduce((s, x) => s + parseNumber(x.count, 0), 0);
  prefStats.scoreDist.forEach(x => {
    const start = Math.round(parseNumber(x.start, 0));
    const end = Math.round(parseNumber(x.end, start));
    const count = parseNumber(x.count, 0);
    const d = parseNumber(x.denom, 0) || prefDenom || 1;
    for (let pt = start; pt <= end; pt++) {
      if (pt >= 0 && pt <= max) {
        prefMap[pt] = (prefMap[pt] || 0) + count / (Math.max(1, end - start + 1)) / d * 100;
      }
    }
  });
  const prefData = labels.map((_, i) => prefMap[i] == null ? null : Number(prefMap[i].toFixed(1)));
  return { labels, regionData, prefData };
}

function drawRegionScoreDistributionChart(rows, target) {
  if (!rows.length) {
    if (charts.regionScoreDistChart) {
      charts.regionScoreDistChart.destroy();
      charts.regionScoreDistChart = null;
    }
    return;
  }
  const dist = buildRegionScoreDistributionData(rows);
  const datasets = [{ type: 'bar', label: `${target} 割合 (%)`, data: dist.regionData, backgroundColor: 'rgba(52,152,219,.65)', borderColor: '#3498db', borderWidth: 1 }];
  if (prefStats.loaded && prefStats.scoreDist.length) {
    datasets.push({ type: 'line', label: '県割合 (%)', data: dist.prefData, borderColor: '#c0392b', backgroundColor: '#c0392b', borderWidth: 3, pointRadius: 4, tension: .25, fill: false, order: -1 });
  }
  drawChart('regionScoreDistChart', 'bar', dist.labels, datasets, '得点分布（選択対象棒・県折れ線）', [barLabel]);
}

function buildRegionScoreLayerData(rows) {
  const q = getPrefQuartileValues();
  const labels = getScoreLayerLabels(q);
  const counts = [0, 0, 0, 0];
  if (q.valid) {
    rows.forEach(st => {
      const idx = classifyByPrefQuartile(parseNumber(st.totalScore, 0), q);
      if (idx != null) counts[idx]++;
    });
  }
  const denom = rows.length || 1;
  const regionData = counts.map(c => Number((c / denom * 100).toFixed(1)));

  const prefCounts = [0, 0, 0, 0];
  let totalPref = 0;
  if (q.valid && prefStats.scoreDist.length) {
    prefStats.scoreDist.forEach(x => {
      const start = Math.round(parseNumber(x.start, 0));
      const end = Math.round(parseNumber(x.end, start));
      const count = parseNumber(x.count, 0);
      const width = Math.max(1, end - start + 1);
      for (let pt = start; pt <= end; pt++) {
        const idx = classifyByPrefQuartile(pt, q);
        if (idx != null) {
          const part = count / width;
          prefCounts[idx] += part;
          totalPref += part;
        }
      }
    });
  }
  const prefData = totalPref ? prefCounts.map(c => Number((c / totalPref * 100).toFixed(1))) : null;
  return { labels, regionData, prefData, valid: q.valid };
}

function drawRegionScoreLayerChart(rows, target, unit = 'municipality') {
  const data = buildRegionScoreLayerData(rows);
  if (!rows.length || !data.valid) {
    if (charts.regionScoreLayerChart) {
      charts.regionScoreLayerChart.destroy();
      charts.regionScoreLayerChart = null;
    }
    return;
  }
  const labels = data.labels.slice().reverse();
  const regionData = data.regionData.slice().reverse();
  const layerColors = ['rgba(155,89,182,.70)', 'rgba(46,204,113,.70)', 'rgba(52,152,219,.70)', 'rgba(230,126,34,.75)'];
  const layerBorders = ['#9b59b6', '#2ecc71', '#3498db', '#e67e22'];
  const datasets = [{
    type: 'bar',
    label: `${target} 割合 (%)`,
    data: regionData,
    backgroundColor: layerColors,
    borderColor: layerBorders,
    borderWidth: 1
  }];

  let title = '得点層分布（県四分位基準：低得点側→高得点側）';
  let showLegend = false;

  if (unit === 'class') {
    const wholeLayer = buildOverallScoreLayerData(analysisRows);
    const wholeLabel = (isSchoolRole() || (scopeStats && scopeStats.schools instanceof Set && scopeStats.schools.size === 1)) ? '学校全体' : 'CSV全体';
    if (wholeLayer.valid) {
      datasets.push({
        type: 'line',
        label: `${wholeLabel} 割合 (%)`,
        data: wholeLayer.data.slice().reverse(),
        borderColor: '#3498db',
        backgroundColor: '#3498db',
        borderWidth: 3,
        pointRadius: 4,
        tension: .25,
        fill: false,
        order: -1
      });
      title = `得点層分布（県四分位基準：クラス棒・${wholeLabel}折れ線）`;
      showLegend = true;
    }
  }

  drawChart('regionScoreLayerChart', 'bar', labels, datasets, title, [barLabel]);
  if (charts.regionScoreLayerChart) {
    charts.regionScoreLayerChart.options.plugins.legend.display = showLegend;
    charts.regionScoreLayerChart.update();
  }
}

function getChildAverageGroups(rows, unit) {
  if (unit === 'office') return { title: '管内市町村教育委員会別平均正答率', keyFunc: st => st.municipality || '未設定' };
  if (unit === 'municipality') return { title: '配下学校別平均正答率', keyFunc: st => st.schoolName || st.schoolCode || '未設定' };
  if (unit === 'school' && isClassUnitAvailable()) {
    return { title: '配下クラス別平均正答率', keyFunc: st => st.group || '', isClass: true, sourceRows: rows };
  }
  if (unit === 'class') {
    return { title: 'クラス別平均正答率（比較）', keyFunc: st => st.group || '', isClass: true, sourceRows: analysisRows };
  }
  return { title: '配下別平均正答率（学校選択時は表示対象なし）', keyFunc: null };
}

function drawRegionChildAverageChart(rows, unit) {
  const cfg = getChildAverageGroups(rows, unit);
  if (!cfg.keyFunc) {
    drawChart('regionChildAvgChart', 'bar', ['表示対象なし'], [{ label: '平均正答率 (%)', data: [0], backgroundColor: 'rgba(189,195,199,.45)', borderColor: '#bdc3c7', borderWidth: 1 }], cfg.title, [barLabel]);
    return;
  }
  const sourceRows = cfg.sourceRows || rows;
  const groups = {};
  sourceRows.forEach(st => {
    const key = cfg.keyFunc(st);
    if (!key) return;
    (groups[key] || (groups[key] = { rateSum: 0, count: 0 })).rateSum += scoreRate(st.totalScore, st.maxScore);
    groups[key].count++;
  });
  const keys = Object.keys(groups).sort((a, b) =>
    cfg.isClass ? naturalGroupCompare(a, b) : String(a).localeCompare(String(b), 'ja')
  );
  const labels = cfg.isClass ? keys.map(formatGroupLabel) : keys;
  const data = keys.map(k => Number((groups[k].rateSum / groups[k].count).toFixed(1)));
  if (!keys.length) {
    drawChart('regionChildAvgChart', 'bar', ['データなし'], [{ label: '平均正答率 (%)', data: [0], backgroundColor: 'rgba(189,195,199,.45)', borderColor: '#bdc3c7', borderWidth: 1 }], cfg.title, [barLabel]);
    return;
  }

  const datasets = [{ label: '平均正答率 (%)', data, backgroundColor: 'rgba(155,89,182,.70)', borderColor: '#8e44ad', borderWidth: 1 }];
  let title = cfg.title;

  if (cfg.isClass) {
    const prefStoredRate = parseNumber(prefStats.summary.averageRate, NaN);
    const prefAverageScore = parseNumber(prefStats.summary.averageScore, NaN);
    const prefFullScore = parseNumber(prefStats.summary.fullScore, NaN);
    const prefDenom = Number.isFinite(prefFullScore) && prefFullScore > 0 ? prefFullScore : parseNumber(overallMaxScore, NaN);
    const prefAverageRate = Number.isFinite(prefStoredRate)
      ? prefStoredRate
      : (Number.isFinite(prefAverageScore) && Number.isFinite(prefDenom) && prefDenom > 0 ? prefAverageScore / prefDenom * 100 : NaN);

    if (Number.isFinite(prefAverageRate)) {
      datasets.push({
        type: 'line',
        label: '県平均正答率 (%)',
        data: labels.map(() => Number(prefAverageRate.toFixed(1))),
        borderColor: '#c0392b',
        backgroundColor: '#c0392b',
        borderWidth: 3,
        pointRadius: 0,
        pointHoverRadius: 4,
        tension: 0,
        fill: false,
        order: -1
      });
      title = cfg.title + '（県平均線）';
    }
  }
  drawChart('regionChildAvgChart', 'bar', labels, datasets, title, [barLabel]);
}

function drawRegionAspectRateChart(rows, target) {
  const wrap = document.getElementById('regionAspectRateWrap');
  const labels = getAspectLabels();
  if (!wrap) return;
  updateAspectChartEmptyMessage('regionAspectRateEmpty');
  if (charts.regionAspectRateChart) {
    charts.regionAspectRateChart.destroy();
    charts.regionAspectRateChart = null;
  }
  if (!labels.length) {
    wrap.classList.add('empty');
    return;
  }
  wrap.classList.remove('empty');

  const local = getCsvAspectRateData(rows, labels);
  const datasets = [{ type: 'bar', label: `${target} 平均正答率 (%)`, data: local, backgroundColor: 'rgba(39,174,96,.68)', borderColor: '#1e8449', borderWidth: 1 }];
  const pref = getPrefAspectRateData(labels);
  if (pref) {
    datasets.push({ type: 'line', label: '県 平均正答率 (%)', data: pref, borderColor: '#c0392b', backgroundColor: '#c0392b', borderWidth: 3, pointRadius: 4, pointHoverRadius: 5, tension: .2, fill: false, order: -1 });
  }
  const c = document.getElementById('regionAspectRateChart');
  if (!c || typeof Chart === 'undefined') return;
  charts.regionAspectRateChart = new Chart(c.getContext('2d'), {
    type: 'bar',
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      scales: { y: { beginAtZero: true, max: 100, title: { display: true, text: '正答率 (%)' } } },
      plugins: { title: { display: false }, legend: { display: true, position: 'bottom' }, datalabels: { display: false } }
    },
    plugins: [regionAspectValueLabel]
  });
}

function drawRegionDashboard() {
  const unit = document.getElementById('regionUnitSelect')?.value || 'municipality';
  const target = document.getElementById('regionTargetSelect').value;
  if (!target) {
    alert('地域または学校を選択してください。');
    return;
  }
  const displayLabel = unit === 'class' ? formatGroupLabel(target) : target;
  const rows = getRowsForRegionSelection(unit, target);
  const avg = calcRowsAverageRate(rows);

  document.getElementById('regionCurrentName').textContent = displayLabel;
  document.getElementById('regionCurrentMeta').textContent = getRegionUnitLabel(unit);
  document.getElementById('regionParticipantCount').textContent = rows.length + ' 人';
  document.getElementById('regionAverageRate').textContent = Number.isFinite(avg) ? avg.toFixed(1) + '%' : '- %';

  drawRegionQuestionRateChart(rows, displayLabel);
  drawRegionAreaRateChart(rows, displayLabel);
  drawRegionAspectRateChart(rows, displayLabel);
  drawRegionScoreDistributionChart(rows, displayLabel);
  drawRegionScoreLayerChart(rows, displayLabel, unit);
  drawRegionBoxplotAdmin(rows, displayLabel, unit);
  drawRegionChildAverageChart(rows, unit);
  renderRegionExport(unit, target);
  if (typeof refreshAiDrawer === 'function') refreshAiDrawer();
}

/* =========================================================
   6. 比較レポートタブ（compare）描画
   ========================================================= */
function getCompareUnitLabel(unit) {
  if (unit === 'pref') return '県データ';
  if (unit === 'csv-all') return isSchoolRole() ? '学校' : '読み込んだCSV全体';
  if (unit === 'office') return '教育事務所';
  if (unit === 'school') return '学校';
  if (unit === 'class') return 'クラス';
  return '市町村教育委員会';
}

function populateCompareTargetSelect(side) {
  const unitEl = document.getElementById(side === 'left' ? 'compareLeftUnitSelect' : 'compareRightUnitSelect');
  const targetEl = document.getElementById(side === 'left' ? 'compareLeftTargetSelect' : 'compareRightTargetSelect');
  if (!unitEl || !targetEl) return;
  const unit = unitEl.value;
  targetEl.innerHTML = '';
  const add = (v, t) => {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = t;
    targetEl.appendChild(o);
  };
  if (unit === 'pref') { add('pref', '県データ'); return; }
  if (unit === 'csv-all' && !isSchoolRole()) { add('csv-all', '読み込んだCSV全体'); return; }

  let values = [];
  if (unit === 'office') values = [...scopeStats.offices];
  else if (unit === 'school') {
    values = [...scopeStats.schools];
    if (!values.length && isSchoolRole()) {
      const mySchoolName = analysisRows[0]?.schoolName || analysisRows[0]?.schoolCode || '自校';
      values = [mySchoolName];
    }
  }
  else if (unit === 'class') values = scopeStats && scopeStats.groups ? [...scopeStats.groups] : [];
  else values = [...scopeStats.municipalities];

  if (!values.length) { add('', '-- 対象なし --'); return; }
  if (unit === 'class') values.sort(naturalGroupCompare);
  else values.sort((a, b) => String(a).localeCompare(String(b), 'ja'));
  values.forEach(v => add(v, unit === 'class' ? formatGroupLabel(v) : v));

  // 学校版で「学校」選択時は自校名を自動選択
  if (unit === 'school' && values.length) {
    targetEl.value = values[0];
  }
}

function populateCompareTargetSelects() {
  populateCompareTargetSelect('left');
  populateCompareTargetSelect('right');
}

function handleCompareUnitChange(side) {
  populateCompareTargetSelect(side);
  drawCompareDashboard();
}

function handleCompareTargetChange() {
  drawCompareDashboard();
}

function getRowsForCompareSelection(unit, target) {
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

function getCompareSummary(unit, target) {
  if (unit === 'pref') {
    const full = parseNumber(prefStats.summary.fullScore, overallMaxScore) || overallMaxScore;
    const storedRate = parseNumber(prefStats.summary.averageRate, NaN);
    const avgScore = parseNumber(prefStats.summary.averageScore, NaN);
    const avgRate = Number.isFinite(storedRate)
      ? storedRate
      : (Number.isFinite(avgScore) && full ? avgScore / full * 100 : NaN);
    return {
      label: '県データ',
      unitLabel: '県データ',
      count: parseNumber(prefStats.summary.participantCount, 0),
      avgRate,
      exists: prefStats.loaded
    };
  }
  const rows = getRowsForCompareSelection(unit, target) || [];
  const avg = calcRowsAverageRate(rows);
  const label = (unit === 'csv-all' || (unit === 'school' && isSchoolRole()))
    ? (analysisRows[0]?.schoolName || target || '自校')
    : unit === 'class'
      ? formatGroupLabel(target)
      : target;

  return {
    label,
    unitLabel: getCompareUnitLabel(unit),
    count: rows.length,
    avgRate: avg,
    exists: rows.length > 0
  };
}

function setCompareSummary(prefix, summary) {
  document.getElementById(prefix + 'Name').textContent = summary.label || '-';
  document.getElementById(prefix + 'Meta').textContent = summary.unitLabel || '-';
  document.getElementById(prefix + 'Count').textContent = (summary.count || 0) + ' 人';
  document.getElementById(prefix + 'Avg').textContent = Number.isFinite(summary.avgRate) ? summary.avgRate.toFixed(1) + '%' : '- %';
}

function getCompareQuestionRateData(unit, target) {
  if (unit === 'pref') return getPrefQuestionRateDataForAdmin();
  const rows = getRowsForCompareSelection(unit, target) || [];
  if (!rows.length || !questionList.length) return null;
  const correct = Array(questionList.length).fill(0);
  rows.forEach(st => questionList.forEach((q, i) => {
    if (st.responses[q]?.isCorrect) correct[i]++;
  }));
  return correct.map(c => Number((c / rows.length * 100).toFixed(1)));
}

function drawCompareQuestionRateChart(leftUnit, leftTarget, rightUnit, rightTarget, leftSummary, rightSummary) {
  const labels = questionList.map(q => questionMasterMap[q]?.displayName || q);
  const leftData = getCompareQuestionRateData(leftUnit, leftTarget);
  const rightData = getCompareQuestionRateData(rightUnit, rightTarget);
  if (!labels.length || (!leftData && !rightData)) {
    if (charts.compareQuestionRateChart) {
      charts.compareQuestionRateChart.destroy();
      charts.compareQuestionRateChart = null;
    }
    return;
  }
  const datasets = [];
  if (leftData) datasets.push({ label: `${leftSummary.label} 正答率 (%)`, data: leftData, borderColor: '#7f8c8d', backgroundColor: 'rgba(127,140,141,.10)', borderWidth: 2, pointBackgroundColor: '#7f8c8d' });
  if (rightData) datasets.push({ label: `${rightSummary.label} 正答率 (%)`, data: rightData, borderColor: '#3498db', backgroundColor: 'rgba(52,152,219,.18)', borderWidth: 2, pointBackgroundColor: '#3498db' });
  drawChart('compareQuestionRateChart', 'radar', labels, datasets, '問題別正答率（左対象・右対象比較）', [compareRadarValueLabel]);
}

function getCompareAreaRateData(unit, target) {
  if (unit === 'pref') return getPrefAreaRateDataForAdmin();
  const rows = getRowsForCompareSelection(unit, target) || [];
  if (!rows.length) return null;
  const labels = [...new Set(questionList.map(q => areaMap[q]).filter(Boolean))];
  if (!labels.length) return null;

  /* 領域別正答率（配点ベースに統一） */
  const scores = {};
  const maxScores = {};
  labels.forEach(a => {
    scores[a] = 0;
    maxScores[a] = 0;
  });
  rows.forEach(st => questionList.forEach(q => {
    const a = areaMap[q];
    const r = st.responses[q];
    if (!a || !r || scores[a] === undefined) return;
    const score = parseNumber(r.score, NaN);
    const max = parseNumber(r.maxScore, NaN);
    if (Number.isFinite(score) && Number.isFinite(max) && max > 0) {
      scores[a] += score;
      maxScores[a] += max;
    }
  }));
  return labels.map(a => maxScores[a] > 0 ? Number((scores[a] / maxScores[a] * 100).toFixed(1)) : 0);
}

function drawCompareAreaRateChart(leftUnit, leftTarget, rightUnit, rightTarget, leftSummary, rightSummary) {
  const labels = [...new Set(questionList.map(q => areaMap[q]).filter(Boolean))];
  const leftData = getCompareAreaRateData(leftUnit, leftTarget);
  const rightData = getCompareAreaRateData(rightUnit, rightTarget);
  if (!labels.length || (!leftData && !rightData)) {
    if (charts.compareAreaRateChart) {
      charts.compareAreaRateChart.destroy();
      charts.compareAreaRateChart = null;
    }
    return;
  }
  const datasets = [];
  if (leftData) datasets.push({ label: `${leftSummary.label} 領域別平均正答率 (%)`, data: leftData, borderColor: '#7f8c8d', backgroundColor: 'rgba(127,140,141,.10)', borderWidth: 2, pointBackgroundColor: '#7f8c8d' });
  if (rightData) datasets.push({ label: `${rightSummary.label} 領域別平均正答率 (%)`, data: rightData, borderColor: '#e67e22', backgroundColor: 'rgba(230,126,34,.18)', borderWidth: 2, pointBackgroundColor: '#e67e22' });
  drawChart('compareAreaRateChart', 'radar', labels, datasets, '領域別平均正答率（左対象・右対象比較）', [compareRadarValueLabel]);
}

function getCompareScoreDistData(unit, target) {
  const max = Math.max(0, Math.ceil(parseNumber(overallMaxScore, 0) || parseNumber(prefStats.summary.fullScore, 0) || 0));
  const labels = [];
  for (let i = 0; i <= max; i++) labels.push(String(i));

  if (unit === 'pref') {
    const prefMap = {};
    const prefDenom = parseNumber(prefStats.summary.participantCount, 0) || prefStats.scoreDist.reduce((s, x) => s + parseNumber(x.count, 0), 0);
    prefStats.scoreDist.forEach(x => {
      const start = Math.round(parseNumber(x.start, 0));
      const end = Math.round(parseNumber(x.end, start));
      const count = parseNumber(x.count, 0);
      const denom = parseNumber(x.denom, 0) || prefDenom || 1;
      for (let pt = start; pt <= end; pt++) {
        if (pt >= 0 && pt <= max) prefMap[pt] = (prefMap[pt] || 0) + count / (Math.max(1, end - start + 1)) / denom * 100;
      }
    });
    return { labels, data: labels.map((_, i) => prefMap[i] == null ? null : Number(prefMap[i].toFixed(1))) };
  }

  const rows = getRowsForCompareSelection(unit, target) || [];
  const counts = Array(labels.length).fill(0);
  rows.forEach(st => {
    let n = Math.round(parseNumber(st.totalScore, 0));
    if (n < 0) n = 0;
    if (n > max) n = max;
    counts[n]++;
  });
  const denom = rows.length || 1;
  return { labels, data: counts.map(c => Number((c / denom * 100).toFixed(1))) };
}

function drawCompareScoreDistributionChart(leftUnit, leftTarget, rightUnit, rightTarget, leftSummary, rightSummary) {
  const left = getCompareScoreDistData(leftUnit, leftTarget);
  const right = getCompareScoreDistData(rightUnit, rightTarget);
  const labels = right.labels.length >= left.labels.length ? right.labels : left.labels;
  const datasets = [];
  if (left.data && left.data.length) {
    datasets.push({ type: 'line', label: `${leftSummary.label} 割合 (%)`, data: left.data, borderColor: '#7f8c8d', backgroundColor: '#7f8c8d', borderWidth: 3, pointRadius: 4, tension: .25, fill: false, order: -1 });
  }
  if (right.data && right.data.length) {
    datasets.push({ type: 'bar', label: `${rightSummary.label} 割合 (%)`, data: right.data, backgroundColor: 'rgba(52,152,219,.65)', borderColor: '#3498db', borderWidth: 1 });
  }
  drawChart('compareScoreDistChart', 'bar', labels, datasets, '得点分布（左対象折れ線・右対象棒）', [barLabel]);
}

function getCompareAspectRateData(unit, target, labels) {
  if (unit === 'pref') return getPrefAspectRateData(labels);
  const rows = getRowsForCompareSelection(unit, target);
  return getCsvAspectRateData(rows, labels);
}

function drawCompareAspectRateChart(lu, lt, ru, rt, ls, rs) {
  const wrap = document.getElementById('compareAspectRateWrap');
  const labels = getAspectLabels();
  if (!wrap) return;
  updateAspectChartEmptyMessage('compareAspectRateEmpty');
  if (charts.compareAspectRateChart) {
    charts.compareAspectRateChart.destroy();
    charts.compareAspectRateChart = null;
  }
  if (!labels.length) {
    wrap.classList.add('empty');
    return;
  }
  wrap.classList.remove('empty');

  const leftData = getCompareAspectRateData(lu, lt, labels);
  const rightData = getCompareAspectRateData(ru, rt, labels);
  const datasets = [
    { type: 'line', label: ls.label, data: leftData, borderColor: '#7f8c8d', backgroundColor: '#7f8c8d', borderWidth: 3, pointRadius: 4, pointHoverRadius: 5, tension: .2, fill: false, order: -1 },
    { type: 'bar', label: rs.label, data: rightData, backgroundColor: 'rgba(52,152,219,.68)', borderColor: '#3498db', borderWidth: 1 }
  ];
  const c = document.getElementById('compareAspectRateChart');
  if (!c || typeof Chart === 'undefined') return;
  charts.compareAspectRateChart = new Chart(c.getContext('2d'), {
    type: 'bar',
    data: { labels, datasets },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      scales: { y: { beginAtZero: true, max: 100, title: { display: true, text: '正答率 (%)' } } },
      plugins: {
        title: { display: false },
        legend: { display: true, position: 'bottom' },
        datalabels: { display: true, anchor: 'end', align: 'top', formatter: v => v === null ? '' : v + '%', font: { size: 10 } }
      }
    }
  });
}

function drawCompareDashboard() {
  const leftUnit = document.getElementById('compareLeftUnitSelect')?.value || 'pref';
  const leftTarget = document.getElementById('compareLeftTargetSelect')?.value || leftUnit;
  const rightUnit = document.getElementById('compareRightUnitSelect')?.value || (isSchoolRole() ? 'school' : 'csv-all');
  const rightTarget = document.getElementById('compareRightTargetSelect')?.value || rightUnit;
  const leftSummary = getCompareSummary(leftUnit, leftTarget);
  const rightSummary = getCompareSummary(rightUnit, rightTarget);

  setCompareSummary('compareLeft', leftSummary);
  setCompareSummary('compareRight', rightSummary);
  comparisonState.leftCode = leftTarget;
  comparisonState.rightCode = rightTarget;
  comparisonState.leftInfo = {
    kind: leftUnit,
    label: leftSummary.label,
    existsInMaster: leftUnit === 'pref' ? prefStats.loaded : true,
    existsInCsv: leftUnit === 'pref' ? false : leftSummary.exists
  };
  comparisonState.rightInfo = {
    kind: rightUnit,
    label: rightSummary.label,
    existsInMaster: rightUnit === 'pref' ? prefStats.loaded : true,
    existsInCsv: rightUnit === 'pref' ? false : rightSummary.exists
  };

  drawCompareQuestionRateChart(leftUnit, leftTarget, rightUnit, rightTarget, leftSummary, rightSummary);
  drawCompareAreaRateChart(leftUnit, leftTarget, rightUnit, rightTarget, leftSummary, rightSummary);
  drawCompareScoreDistributionChart(leftUnit, leftTarget, rightUnit, rightTarget, leftSummary, rightSummary);
  drawCompareAspectRateChart(leftUnit, leftTarget, rightUnit, rightTarget, leftSummary, rightSummary);
  drawCompareScoreLayerAdmin(leftUnit, leftTarget, rightUnit, rightTarget, leftSummary, rightSummary);
  drawCompareBoxplotAdmin(leftUnit, leftTarget, rightUnit, rightTarget, leftSummary, rightSummary);
  updateComparePanel();
}

function resolveCompareCode(code) {
  const c = compactText(code);
  if (!c) return null;
  if (c === 'pref') return { kind: 'pref', label: '県データ', existsInMaster: prefStats.loaded, existsInCsv: false };
  if (c === 'csv-all') return { kind: 'csv-all', label: isSchoolRole() ? '学校全体' : '読み込んだCSV全体', existsInMaster: true, existsInCsv: analysisRows.length > 0 };
  const info = schoolCodeMap[c];
  const hasCsv = analysisRows.some(x => x.schoolCode === c);
  return { kind: 'school', code: c, label: info ? `${info.schoolName}（${c}）` : c, existsInMaster: !!info, existsInCsv: hasCsv, info };
}

function saveComparisonCodes() {
  comparisonState.leftCode = cleanText(document.getElementById('compareLeftCode').value);
  comparisonState.rightCode = cleanText(document.getElementById('compareRightCode').value);
  comparisonState.leftInfo = resolveCompareCode(comparisonState.leftCode);
  comparisonState.rightInfo = resolveCompareCode(comparisonState.rightCode);
  updateComparePanel();
  document.getElementById('comparePreview').innerHTML =
    `比較コードを保持しました。<br>A：${escapeHtml(comparisonState.leftCode)}<br>B：${escapeHtml(comparisonState.rightCode)}`;
}