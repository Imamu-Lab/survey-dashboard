/* =========================================================
   0. 共通クリップボードコピーユーティリティ
   ========================================================= */
async function copyTextareaToClipboard(textareaId, statusId, successText = 'コピーしました。') {
  const ta = document.getElementById(textareaId);
  const status = statusId ? document.getElementById(statusId) : null;
  if (!ta || !ta.value) return false;
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(ta.value);
    } else {
      ta.focus();
      ta.select();
      if (!document.execCommand('copy')) throw new Error('copy failed');
      ta.setSelectionRange(0, 0);
    }
    if (status) status.textContent = successText;
    return true;
  } catch (e) {
    console.error(e);
    if (status) status.textContent = '自動コピーできません。テキスト欄を選択してコピーしてください。';
    return false;
  }
}

/* =========================================================
   1. 県データ出力用（CSV全体再集計表）
   ========================================================= */
const prefExportHeaders = ['データ種別', '項目', '対象コード', '対象名', '問題番号', '領域', '観点', '得点帯下限', '得点帯上限', '値', '人数', '母数', '備考'];

function makePrefExportRows() {
  const rows = [];
  if (!analysisRows.length || !questionList.length) return rows;

  const isPrefOffice = !isSchoolRole() && document.getElementById('prefOfficeMode')?.checked;
  const outputCode = isPrefOffice ? 'pref' : '';
  const outputName = isPrefOffice ? '県全体' : '';
  const count = analysisRows.length;
  const scores = analysisRows.map(st => parseNumber(st.totalScore, 0));
  const sorted = [...scores].sort((a, b) => a - b);
  const avg = scores.reduce((a, b) => a + b, 0) / count;
  const maxScore = scores.length ? Math.max(...scores) : 0;
  const minScore = scores.length ? Math.min(...scores) : 0;
  const q1 = quartileValue(sorted, .25);
  const median = quartileValue(sorted, .5);
  const q3 = quartileValue(sorted, .75);

  const add = (type, item, code = outputCode, name = outputName, qid = '', area = '', start = '', end = '', value = '', num = '', denom = '', note = '') =>
    rows.push([type, item, code, name, qid, area, '', start, end, value, num, denom, note]);

  add('summary', '参加人数', undefined, undefined, '', '', '', '', String(count), '', '', '');
  add('summary', '平均点', undefined, undefined, '', '', '', '', fmtCalc(avg), '', '', '');
  add('summary', '平均正答率', undefined, undefined, '', '', '', '', fmtCalc(overallMaxScore > 0 ? avg / overallMaxScore * 100 : 0), '', '', '');
  add('summary', '最高点', undefined, undefined, '', '', '', '', fmt1(maxScore), '', '', '');
  add('summary', '最低点', undefined, undefined, '', '', '', '', fmt1(minScore), '', '', '');
  add('summary', 'Q1', undefined, undefined, '', '', '', '', fmt1(q1), '', '', '');
  add('summary', '中央値', undefined, undefined, '', '', '', '', fmt1(median), '', '', '');
  add('summary', 'Q3', undefined, undefined, '', '', '', '', fmt1(q3), '', '', '');
  add('summary', '満点', undefined, undefined, '', '', '', '', fmt1(overallMaxScore), '', '', '');

  questionList.forEach(q => {
    const m = questionMasterMap[q] || {};
    let correct = 0;
    analysisRows.forEach(st => {
      if (st.responses[q]?.isCorrect) correct++;
    });
    const rate = count ? correct / count * 100 : 0;
    add('question', '正答率', undefined, undefined, q, m.area || areaMap[q] || '', '', '', fmtCalc(rate), '', '', '');
  });

  const max = Math.max(0, Math.ceil(parseNumber(overallMaxScore, 0)));
  const dist = Array(max + 1).fill(0);
  scores.forEach(score => {
    let n = Math.round(parseNumber(score, 0));
    if (n < 0) n = 0;
    if (n > max) n = max;
    dist[n]++;
  });
  dist.forEach((c, pt) => add('score_dist', '度数', undefined, undefined, '', '', String(pt), String(pt), '', String(c), '', ''));

  getChoiceQuestions().forEach(m => {
    const agg = aggregateChoiceQuestion(analysisRows, m);
    const short = isAutoScoredShortAnswerMaster(m);
    agg.data.forEach(x => {
      const code = x.isBlank ? '__blank__' : x.isUnknown ? '__master_out__' : x.code;
      add(short ? 'short_answer' : 'choice', short ? '解答区分率' : '選択率', undefined, undefined, m.questionId, m.area || areaMap[m.questionId] || '', '', '', fmtCalc(x.rate), String(x.count), String(agg.denom), code);
    });
  });

  if (isPrefOffice) {
    rows.forEach(r => {
      r[2] = 'pref';
      r[3] = '県全体';
    });
  } else {
    rows.forEach(r => {
      r[2] = '';
      r[3] = '';
    });
  }
  return rows;
}

function renderPrefExportTable() {
  const officeModeLabel = document.querySelector('.pref-office-mode');
  if (officeModeLabel) {
    officeModeLabel.hidden = isSchoolRole();
  }

  const tbody = document.getElementById('prefExportTableBody');
  const text = document.getElementById('prefExportText');
  if (!tbody || !text) return;
  const rows = makePrefExportRows();
  if (!rows.length) {
    tbody.innerHTML = '<tr><td colspan="13">3ファイルを読み込むと、CSV全体データ出力用の再集計表が表示されます。</td></tr>';
    text.value = '';
    return;
  }
  tbody.innerHTML = rows.map(r => '<tr>' + r.map(c => `<td>${escapeHtml(c)}</td>`).join('') + '</tr>').join('');
  const tab = String.fromCharCode(9);
  const nl = String.fromCharCode(10);
  text.value = [prefExportHeaders.join(tab), ...rows.map(r => r.join(tab))].join(nl);
}

/* =========================================================
   2. 地域・学校・クラスデータ出力用（選択レポートタブ内）
   ========================================================= */
function clearRegionExport() {
  const head = document.getElementById('regionExportTableHead');
  const body = document.getElementById('regionExportTableBody');
  const text = document.getElementById('regionExportText');
  const summary = document.getElementById('regionExportSummary');
  const button = document.getElementById('copyRegionExportButton');
  const status = document.getElementById('regionExportCopyStatus');
  if (head) head.innerHTML = '<tr><th>選択レポートを表示してください。</th></tr>';
  if (body) body.innerHTML = '<tr><td>出力対象はまだ作成されていません。</td></tr>';
  if (text) text.value = '';
  if (summary) summary.innerHTML = '<span>選択レポートを表示するとデータを作成します。</span>';
  if (button) button.disabled = true;
  if (status) status.textContent = '';
}

function regionExportPct(v) {
  return Number.isFinite(v) ? Number(v).toFixed(1) : '';
}

function uniqueMasterRecords(records) {
  const seen = new Set();
  return records.filter(r => {
    const key = [r.code, r.office, r.municipality, r.schoolName].join('\u0000');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function allMasterRecords() {
  return uniqueMasterRecords(Object.values(schoolCodeMap || {}).filter(r => r && /^\d{6}$/.test(r.code || '')));
}

function getRegionExportTargets(unit, target) {
  if (unit === 'office') {
    const municipalities = [...new Set(analysisRows.filter(st => st.office === target && st.municipality).map(st => st.municipality))]
      .sort((a, b) => a.localeCompare(b, 'ja', { numeric: true }));
    return municipalities.map(name => ({
      unit: '市町村教育委員会',
      parent: target,
      office: target,
      municipality: name,
      schoolCode: '',
      schoolName: '',
      rows: analysisRows.filter(st => st.office === target && st.municipality === name)
    }));
  }
  if (unit === 'municipality') {
    const codes = [...new Set(analysisRows.filter(st => st.municipality === target && st.schoolCode).map(st => st.schoolCode))]
      .sort((a, b) => String(a).localeCompare(String(b), 'ja', { numeric: true }));
    return codes.map(code => {
      const rows = analysisRows.filter(st => st.municipality === target && st.schoolCode === code);
      const first = rows[0] || {};
      const info = schoolCodeMap[code] || {};
      return {
        unit: '学校',
        parent: target,
        office: first.office || info.office || '',
        municipality: first.municipality || info.municipality || target,
        schoolCode: code,
        schoolName: first.schoolName || info.schoolName || '',
        rows
      };
    });
  }
  if (unit === 'school' && isClassUnitAvailable()) {
    const groups = [...new Set(
      analysisRows.filter(st => (st.schoolName === target || st.schoolCode === target) && st.group).map(st => st.group)
    )].sort(naturalGroupCompare);
    if (groups.length) {
      return groups.map(grp => {
        const rows = analysisRows.filter(st => (st.schoolName === target || st.schoolCode === target) && st.group === grp);
        const first = rows[0] || {};
        const info = schoolCodeMap[first.schoolCode] || {};
        const schoolLabel = first.schoolName || info.schoolName || target;
        return {
          unit: 'クラス',
          parent: schoolLabel,
          office: first.office || info.office || '',
          municipality: first.municipality || info.municipality || '',
          schoolCode: first.schoolCode || '',
          schoolName: `${schoolLabel}（${formatGroupLabel(grp)}）`,
          group: grp,
          rows
        };
      });
    }
  }
  if (unit === 'class') {
    const rows = getRowsForRegionSelection('class', target);
    if (!rows.length) return [];
    const first = rows[0] || {};
    const info = schoolCodeMap[first.schoolCode] || {};
    const schoolLabel = first.schoolName || info.schoolName || '';
    return [{
      unit: 'クラス',
      parent: schoolLabel,
      office: first.office || info.office || '',
      municipality: first.municipality || info.municipality || '',
      schoolCode: first.schoolCode || '',
      schoolName: schoolLabel ? `${schoolLabel}（${formatGroupLabel(target)}）` : formatGroupLabel(target),
      group: target,
      rows
    }];
  }
  const rows = getRowsForRegionSelection('school', target);
  if (!rows.length) return [];
  const first = rows[0] || {};
  const info = schoolCodeMap[first.schoolCode] || {};
  return [{
    unit: '学校',
    parent: first.municipality || info.municipality || '',
    office: first.office || info.office || '',
    municipality: first.municipality || info.municipality || '',
    schoolCode: first.schoolCode || '',
    schoolName: first.schoolName || info.schoolName || target,
    rows
  }];
}

function getRegionExportQuestionRates(rows) {
  if (!rows.length) return questionList.map(() => '');
  return questionList.map(q => {
    let correct = 0;
    rows.forEach(st => {
      if (st.responses[q]?.isCorrect) correct++;
    });
    return regionExportPct(correct / rows.length * 100);
  });
}

/* 領域別正答率（配点ベースに統一） */
function getRegionExportAreaRates(rows, areas) {
  if (!rows.length) return areas.map(() => '');
  const scores = {};
  const maxScores = {};
  areas.forEach(a => {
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
  return areas.map(a => maxScores[a] > 0 ? regionExportPct(scores[a] / maxScores[a] * 100) : '');
}

function getRegionExportLayerRates(rows) {
  const q = getPrefQuartileValues();
  if (!rows.length || !q.valid) return ['', '', '', ''];
  const counts = [0, 0, 0, 0];
  rows.forEach(st => {
    const idx = classifyByPrefQuartile(parseNumber(st.totalScore, 0), q);
    if (idx != null) counts[idx]++;
  });
  return counts.map(v => regionExportPct(v / rows.length * 100));
}

function getRegionExportScoreRates(rows, max) {
  if (!rows.length) return Array(max + 1).fill('');
  const counts = Array(max + 1).fill(0);
  rows.forEach(st => {
    let n = Math.round(parseNumber(st.totalScore, 0));
    if (n < 0) n = 0;
    if (n > max) n = max;
    counts[n]++;
  });
  return counts.map(v => regionExportPct(v / rows.length * 100));
}

function makeRegionExportData(unit, target) {
  const targets = getRegionExportTargets(unit, target);
  const areas = [...new Set(questionList.map(q => areaMap[q]).filter(Boolean))];
  const max = Math.max(0, Math.ceil(parseNumber(overallMaxScore, 0)));
  const questionHeaders = questionList.map(q => {
    const m = questionMasterMap[q] || {};
    const name = cleanText(m.displayName);
    return name && name !== q ? `${q}_${name}_正答率(%)` : `${q}_正答率(%)`;
  });
  const areaHeaders = areas.map(a => `${a}_平均正答率(%)`);
  const scoreHeaders = Array.from({ length: max + 1 }, (_, i) => `${i}点割合(%)`);
  const headers = [
    '集計単位', '親対象名', '教育事務所名', '市町村教育委員会名', '学校コード', '学校名',
    '受検者数', '平均正答率(%)', '満点',
    ...questionHeaders, ...areaHeaders,
    'A層割合(%)', 'B層割合(%)', 'C層割合(%)', 'D層割合(%)',
    ...scoreHeaders
  ];

  const rows = targets.map(t => {
    const count = t.rows.length;
    const avg = count ? calcRowsAverageRate(t.rows) : NaN;
    return [
      t.unit,
      t.parent,
      t.office,
      t.municipality,
      t.schoolCode,
      t.schoolName,
      String(count),
      regionExportPct(avg),
      String(overallMaxScore),
      ...getRegionExportQuestionRates(t.rows),
      ...getRegionExportAreaRates(t.rows, areas),
      ...getRegionExportLayerRates(t.rows),
      ...getRegionExportScoreRates(t.rows, max)
    ];
  });

  const rowUnit = unit === 'office'
    ? '市町村教育委員会'
    : (unit === 'class' || (unit === 'school' && isClassUnitAvailable()))
      ? 'クラス'
      : '学校';
  return { headers, rows, rowUnit };
}

function renderRegionExport(unit, target) {
  const data = makeRegionExportData(unit, target);
  const head = document.getElementById('regionExportTableHead');
  const body = document.getElementById('regionExportTableBody');
  const text = document.getElementById('regionExportText');
  const summary = document.getElementById('regionExportSummary');
  const button = document.getElementById('copyRegionExportButton');
  const status = document.getElementById('regionExportCopyStatus');
  if (!head || !body || !text) return;

  const displayLabel = unit === 'class' ? formatGroupLabel(target) : target;

  head.innerHTML = '<tr>' + data.headers.map(x => `<th>${escapeHtml(x)}</th>`).join('') + '</tr>';
  body.innerHTML = data.rows.length
    ? data.rows.map(r => '<tr>' + r.map(c => `<td>${escapeHtml(c)}</td>`).join('') + '</tr>').join('')
    : `<tr><td colspan="${data.headers.length}">該当する対象がありません。</td></tr>`;

  const tab = String.fromCharCode(9);
  const nl = String.fromCharCode(10);
  text.value = [data.headers.join(tab), ...data.rows.map(r => r.join(tab))].join(nl);
  summary.innerHTML = `<span>選択対象：${escapeHtml(displayLabel)}</span><span>出力単位：${escapeHtml(data.rowUnit)}</span><span>行数：${data.rows.length}件</span><span>列数：${data.headers.length}列</span>`;
  button.disabled = !data.rows.length;
  if (status) status.textContent = '';
}

async function copyRegionExportText() {
  return copyTextareaToClipboard('regionExportText', 'regionExportCopyStatus', 'コピーしました。');
}