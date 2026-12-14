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

const radarLabel = {
  id: 'radarLabel',
  afterDatasetsDraw(c) {
    const { ctx } = c;
    c.data.datasets.forEach((ds, di) => {
      const meta = c.getDatasetMeta(di);
      if (meta.hidden) return;
      meta.data.forEach((p, i) => {
        const v = ds.data[i];
        if (v == null) return;
        ctx.fillStyle = '#2c3e50';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(v + '%', p.x, p.y - 7);
      });
    });
  }
};

const barLabel = {
  id: 'barLabel',
  afterDatasetsDraw(c) {
    const { ctx } = c;
    c.data.datasets.forEach((ds, di) => {
      const meta = c.getDatasetMeta(di);
      if (meta.hidden) return;
      meta.data.forEach((b, i) => {
        const v = ds.data[i];
        if (v == null || v === '') return;
        ctx.save();
        ctx.fillStyle = '#2c3e50';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(v, b.x, b.y - 5);
        ctx.restore();
      });
    });
  }
};

/* =========================================================
   2. 個人レポートタブ（選択・前後ナビ・表・グラフ描画）
   ========================================================= */
function setupPersonalView() {
  const pg = document.getElementById('personalGroupSelect');
  const u = document.getElementById('userSelect');
  pg.innerHTML = '<option value="">-- クラスを選択 --</option>';
  u.innerHTML = '<option value="">-- 先にクラスを選択してください --</option>';
  u.disabled = true;
  document.getElementById('personalScoreSubText').textContent = overallMaxScore ? `（${overallMaxScore}点満点）` : '（-点満点）';

  const groups = [...new Set(analysisData.map(r => r.group).filter(Boolean))].sort(naturalGroupCompare);
  groups.forEach(g => {
    const o = document.createElement('option');
    o.value = g;
    o.textContent = formatGroupLabel(g);
    pg.appendChild(o);
  });
  if (groups.length) {
    pg.value = groups[0];
    updatePersonalUserSelectByGroup();
  }
}

function compareStudentsForInitialDisplay(a, b) {
  const an = parseInt(a.number, 10);
  const bn = parseInt(b.number, 10);
  const av = Number.isFinite(an) ? an : Number.MAX_SAFE_INTEGER;
  const bv = Number.isFinite(bn) ? bn : Number.MAX_SAFE_INTEGER;
  return av - bv || String(a.name || '').localeCompare(String(b.name || ''), 'ja', { numeric: true, sensitivity: 'base' });
}

function updatePersonalUserSelectByGroup() {
  const g = document.getElementById('personalGroupSelect').value;
  const u = document.getElementById('userSelect');
  u.innerHTML = '';
  document.getElementById('personalScore').textContent = '- 点';
  document.getElementById('personalName').textContent = '氏名：-';
  if (!g) {
    u.disabled = true;
    u.innerHTML = '<option value="">-- 先にクラスを選択してください --</option>';
    updatePersonalNavigationButtons();
    return;
  }
  u.disabled = false;
  u.innerHTML = '<option value="">-- 参加者を選択してください --</option>';
  const students = analysisData.filter(x => x.group === g).sort(compareStudentsForInitialDisplay);
  students.forEach(st => {
    const o = document.createElement('option');
    o.value = st.answerId;
    o.textContent = `${st.number ? st.number + '番 - ' : ''}${st.name}`;
    u.appendChild(o);
  });
  if (students.length) {
    u.value = students[0].answerId;
    drawPersonalDashboard();
  }
  updatePersonalNavigationButtons();
}

function getCurrentPersonalStudents() {
  const group = document.getElementById('personalGroupSelect')?.value || '';
  return group ? analysisData.filter(x => x.group === group).sort(compareStudentsForInitialDisplay) : [];
}

function updatePersonalNavigationButtons() {
  const userSelect = document.getElementById('userSelect');
  const prev = document.getElementById('prevStudentButton');
  const next = document.getElementById('nextStudentButton');
  if (!prev || !next) return;
  const students = getCurrentPersonalStudents();
  const currentId = userSelect?.value || '';
  const index = students.findIndex(st => st.answerId === currentId);
  prev.disabled = !students.length || index <= 0;
  next.disabled = !students.length || index < 0 || index >= students.length - 1;
}

function handlePersonalStudentChange() {
  drawPersonalDashboard();
  updatePersonalNavigationButtons();
}

function movePersonalStudent(direction) {
  const userSelect = document.getElementById('userSelect');
  const students = getCurrentPersonalStudents();
  if (!userSelect || !students.length) return;
  const currentIndex = students.findIndex(st => st.answerId === userSelect.value);
  const nextIndex = currentIndex + direction;
  if (currentIndex < 0 || nextIndex < 0 || nextIndex >= students.length) {
    updatePersonalNavigationButtons();
    return;
  }
  userSelect.value = students[nextIndex].answerId;
  drawPersonalDashboard();
  updatePersonalNavigationButtons();
}

function getPersonalAreaRateData(st) {
  if (!areasList.length) return null;
  const score = {};
  const max = {};
  areasList.forEach(a => { score[a] = 0; max[a] = 0; });
  questionList.forEach(q => {
    const a = areaMap[q];
    const r = st.responses[q];
    if (a && r && score[a] !== undefined) {
      score[a] += parseNumber(r.score, 0);
      max[a] += parseNumber(r.maxScore, 0);
    }
  });
  return areasList.map(a => max[a] ? Number((score[a] / max[a] * 100).toFixed(1)) : 0);
}

function buildPersonalRowHtml(st, q) {
  const r = st.responses[q];
  const typ = r.answerType;
  let mark = '未判定';
  let cls = 'badge-noanswer';
  let correct = getCorrectAnswerText(q);
  let correctCls = '';

  if (typ === 1) {
    mark = '〇';
    cls = 'badge-correct';
    correct = '-';
  } else if (typ === 0) {
    mark = '無解答';
  } else {
    mark = '×';
    cls = 'badge-incorrect';
    correctCls = 'correct-ans-cell';
  }

  const prefRate = prefStats.questionRates[q];
  const hasPrefRate = Number.isFinite(prefRate);
  const rate = hasPrefRate ? Number(prefRate).toFixed(1) : '-';
  const barWidth = hasPrefRate ? Math.max(0, Math.min(100, Number(prefRate))) : 0;

  return `<tr><td>${escapeHtml(r.displayName)}</td><td>${escapeHtml(r.questionType)}</td><td>${mathHtml(r.answerText)}</td><td class="text-center ${cls}">${mark}</td><td>${escapeHtml(`${r.score}/${r.maxScore}`)}</td><td class="${correctCls}">${mathHtml(correct)}</td><td><div class="rate-container"><span class="rate-text">${rate}${hasPrefRate ? '%' : ''}</span><div class="rate-bar-bg"><div class="rate-bar-fill" style="width:${barWidth}%;"></div></div></div></td></tr>`;
}

function getPersonalScoreSubText(st) {
  const prefAvg = parseNumber(prefStats.summary.averageScore, NaN);
  if (Number.isFinite(prefAvg)) return `（${st.maxScore}点満点・県平均${prefAvg.toFixed(1)}点）`;
  return `（${st.maxScore}点満点）`;
}

function createOnePointPrefScoreDist(st) {
  const raw = prefStats.scoreDist || [];
  let maxScore = parseNumber(st && st.maxScore, NaN);
  if (!Number.isFinite(maxScore) || maxScore <= 0) maxScore = parseNumber(overallMaxScore, NaN);
  if (!Number.isFinite(maxScore) || maxScore <= 0) maxScore = parseNumber(prefStats.summary.fullScore, NaN);
  if (!Number.isFinite(maxScore) || maxScore <= 0) maxScore = Math.max(0, ...raw.map(x => parseNumber(x.end, 0)));
  maxScore = Math.max(0, Math.ceil(maxScore));

  const labels = [];
  const counts = [];
  for (let i = 0; i <= maxScore; i++) {
    labels.push(`${i}点`);
    counts.push(0);
  }
  raw.forEach(x => {
    let start = Math.ceil(parseNumber(x.start, 0));
    let end = Math.floor(parseNumber(x.end, start));
    const count = parseNumber(x.count, 0);
    start = Math.max(0, start);
    end = Math.min(maxScore, end);
    if (end < start) return;
    const n = end - start + 1;
    for (let k = start; k <= end; k++) counts[k] += count / n;
  });

  const denom = parseNumber(prefStats.summary.participantCount, 0) ||
    raw.reduce((s, x) => s + parseNumber(x.count, 0), 0) ||
    counts.reduce((s, x) => s + x, 0);
  const rates = counts.map(c => denom ? Number((c / denom * 100).toFixed(1)) : 0);
  return { labels, counts, rates, denom, maxScore };
}

function drawPersonalPrefScoreDistChart(st) {
  const id = 'personalPrefScoreDistChart';
  const c = document.getElementById(id);
  if (!c || typeof Chart === 'undefined') return;
  if (charts[id]) {
    charts[id].destroy();
    charts[id] = null;
  }

  if (!prefStats.loaded || !prefStats.scoreDist || !prefStats.scoreDist.length) {
    charts[id] = new Chart(c.getContext('2d'), {
      type: 'bar',
      data: { labels: ['データなし'], datasets: [{ label: '県割合 (%)', data: [0], backgroundColor: 'rgba(127,140,141,.35)' }] },
      options: { responsive: true, maintainAspectRatio: false, animation: false, plugins: { title: { display: true, text: '県全体得点分布データなし' }, legend: { display: false } }, scales: { y: { beginAtZero: true, max: 100 } } }
    });
    return;
  }

  const dist = createOnePointPrefScoreDist(st);
  const pointData = dist.rates.map(() => null);
  let studentIndex = Math.round(parseNumber(st.totalScore, 0));
  studentIndex = Math.max(0, Math.min(dist.maxScore, studentIndex));
  pointData[studentIndex] = dist.rates[studentIndex];

  charts[id] = new Chart(c.getContext('2d'), {
    type: 'bar',
    data: {
      labels: dist.labels,
      datasets: [
        { type: 'bar', label: '県割合 (%)', data: dist.rates, backgroundColor: 'rgba(52,152,219,.55)', borderColor: '#3498db', borderWidth: 1 },
        { type: 'line', label: 'あなたの得点', data: pointData, showLine: false, pointRadius: 7, pointHoverRadius: 8, pointStyle: 'circle', borderColor: '#e74c3c', backgroundColor: '#e74c3c' }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      plugins: {
        title: { display: true, text: '県全体得点分布' },
        tooltip: {
          callbacks: {
            label: function(ctx) {
              if (ctx.dataset.label === 'あなたの得点') return `あなた：${st.totalScore}点`;
              const idx = ctx.dataIndex;
              return `県割合：${dist.rates[idx].toFixed(1)}%（${Math.round(dist.counts[idx])}人）`;
            }
          }
        }
      },
      scales: {
        y: { beginAtZero: true, grace: '15%', title: { display: true, text: '割合 (%)' } },
        x: { title: { display: true, text: '得点' } }
      }
    }
  });
}

function drawPersonalDashboard() {
  const id = document.getElementById('userSelect').value;
  if (!id) {
    updatePersonalNavigationButtons();
    return;
  }
  const st = analysisData.find(x => x.answerId === id);
  if (!st) {
    updatePersonalNavigationButtons();
    return;
  }

  document.getElementById('personalName').textContent = `${st.group ? st.group + '組 ' : ''}${st.number ? st.number + '番 ' : ''}${st.name} さん`;
  document.getElementById('personalScore').textContent = st.totalScore + ' 点';
  document.getElementById('personalScoreSubText').textContent = getPersonalScoreSubText(st);

  const personalArea = getPersonalAreaRateData(st);
  const prefArea = getPrefAreaRateData();
  if (personalArea && areasList.length) {
    const ds = [{ label: '個人 領域別得点率 (%)', data: personalArea, borderColor: 'rgba(155,89,182,.9)', backgroundColor: 'rgba(155,89,182,.22)', borderWidth: 2, pointBackgroundColor: '#8e44ad' }];
    if (prefArea) {
      ds.push({ label: '県 領域別平均正答率 (%)', data: prefArea, borderColor: 'rgba(127,140,141,.9)', backgroundColor: 'rgba(127,140,141,.10)', borderWidth: 2, pointBackgroundColor: '#7f8c8d' });
    }
    drawChart('personalAreaChart', 'radar', areasList, ds, prefArea ? '領域別状況（個人・県比較）' : '領域別状況（個人）', [radarLabel]);
  }

  drawPersonalPrefScoreDistChart(st);
  document.getElementById('personalTableBody').innerHTML = questionList.map(q => buildPersonalRowHtml(st, q)).join('');
  finalizePersonalMathDocument();
  updatePersonalNavigationButtons();
}

function getPrefScoreLayer(score) {
  const q1 = parseNumber(prefStats.summary.q1, NaN);
  const med = parseNumber(prefStats.summary.median, NaN);
  const q3 = parseNumber(prefStats.summary.q3, NaN);
  if (!Number.isFinite(q1) || !Number.isFinite(med) || !Number.isFinite(q3)) return '判定不可';
  if (score > q3) return `A層（県Q3 ${q3}点超）`;
  if (score > med) return `B層（県中央値 ${med}点超〜Q3 ${q3}点）`;
  if (score > q1) return `C層（県Q1 ${q1}点超〜中央値 ${med}点）`;
  return `D層（県Q1 ${q1}点以下）`;
}