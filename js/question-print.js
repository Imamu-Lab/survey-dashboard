/* =========================================================
   質問調査用 選択レポート印刷プレビュー生成（単問 / 全問）
   ========================================================= */
function getPrintGeneratedAt() {
  const now = new Date();
  return `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function getQuestionPrintTargetInfo(unit, target) {
  if (unit === 'class') {
    return { targetName: formatGroupLabel(target), targetMeta: 'クラス' };
  }
  if (unit === 'school') {
    const schoolLabel = isSchoolRole() ? (analysisRows[0]?.schoolName || target || '自校') : target;
    return { targetName: schoolLabel, targetMeta: '学校' };
  }
  return {
    targetName: target,
    targetMeta: unit === 'office' ? '教育事務所' : '市町村教育委員会'
  };
}

function getRegionPrintTargetContext() {
  const unit = document.getElementById('regionUnitSelect')?.value || 'pref';
  const target = document.getElementById('regionTargetSelect')?.value || '';
  const qid = document.getElementById('regionQuestionSelect')?.value || '';
  if (!qid || !questionItemMap[qid]) return { error: '印刷する質問を選択してください。' };
  const item = questionItemMap[qid];
  if (unit === 'pref') {
    const summary = makePrefQuestionSummary(item);
    return {
      unit,
      target: 'pref',
      qid,
      item,
      summary,
      isPrefOnly: true,
      targetName: '県全体',
      targetMeta: '県データ',
      rowCount: summary.denom || 0
    };
  }
  if (!target) return { error: '印刷する対象を選択してください。' };
  const rows = filterQuestionRowsByUnit(unit, target) || [];
  const summary = aggregateQuestion(rows, item);
  const info = getQuestionPrintTargetInfo(unit, target);
  return {
    unit,
    target,
    qid,
    item,
    summary,
    isPrefOnly: false,
    targetName: info.targetName,
    targetMeta: info.targetMeta,
    rowCount: rows.length
  };
}

function getPrintChoiceRows(summary, isPrefOnly = false) {
  const questionId = summary.item.questionId;
  const pref = getPrefDist(summary.item.questionId);
  const choices = isPrefOnly
    ? sortChoicesForQuestion(summary.item.questionId, Object.keys(pref))
    : sortChoicesForQuestion(summary.item.questionId, [...new Set([...getChoiceSet(summary, false), ...Object.keys(pref)])]);

  return choices.map(v => {
    const selectedCount = summary.counts[v] || 0;
    const selectedRate = percent(selectedCount, questionRateDenom(summary));
    const pc = pref[v] || {};
    const prefRate = getPrefResponseRate(questionId, v);
    return {
      key: v,
      label: getQuestionChoiceDisplay(summary.item.questionId, v),
      selectedCount,
      selectedRate,
      prefCount: pc.count,
      prefRate
    };
  });
}

function buildRegionQuestionPrintSvg(summary, isPrefOnly = false) {
  if (!summary || summary.isFree) return '<div class="print-note">自由記述項目のため、グラフ表示はありません。</div>';
  const rows = getPrintChoiceRows(summary, isPrefOnly);
  if (!rows.length) return '<div class="print-note">回答分布データがありません。</div>';

  const width = 760;
  const height = 195;
  const padL = 46;
  const padR = 24;
  const padT = 6;
  const padB = 18;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;
  const vals = [];
  rows.forEach(r => {
    vals.push(r.selectedRate);
    if (r.prefRate != null) vals.push(r.prefRate);
  });
  const maxVal = Math.max(10, ...vals);
  const axisMax = Math.min(100, Math.max(10, Math.ceil(maxVal * 1.18 / 10) * 10));
  const groupW = plotW / rows.length;
  const barW = Math.max(12, Math.min(46, groupW * .45));
  const yOf = v => padT + plotH - plotH * (Number(v || 0) / axisMax);
  const xCenter = i => padL + i * groupW + groupW / 2;

  let bars = '';
  const linePts = [];
  let labels = '';
  rows.forEach((r, i) => {
    const x = xCenter(i) - barW / 2;
    const y = yOf(r.selectedRate);
    const h = padT + plotH - y;
    bars += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" fill="#3498db" opacity="0.68" stroke="#3498db"/>`;
    bars += `<text x="${xCenter(i).toFixed(1)}" y="${Math.max(12, y - 4).toFixed(1)}" text-anchor="middle" font-size="9" fill="#2c3e50">${r.selectedRate.toFixed(1)}</text>`;
    const short = Array.from(String(r.label || r.key).replace(/\s+/g, ''));
    const s = short.length > 8 ? short.slice(0, 8).join('') + '…' : short.join('');
    labels += `<text x="${xCenter(i).toFixed(1)}" y="${height - 4}" text-anchor="middle" font-size="9" fill="#2c3e50">${escapeHtml(s)}</text>`;
    if (!isPrefOnly && r.prefRate != null) linePts.push([xCenter(i), yOf(r.prefRate), r.prefRate]);
  });

  let line = '';
  if (!isPrefOnly && linePts.length) {
    line += `<polyline points="${linePts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ')}" fill="none" stroke="#7f8c8d" stroke-width="3"/>`;
    linePts.forEach(p => {
      line += `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="4" fill="#7f8c8d"/><text x="${p[0].toFixed(1)}" y="${Math.max(12, p[1] - 8).toFixed(1)}" text-anchor="middle" font-size="9" fill="#555">${p[2].toFixed(1)}</text>`;
    });
  }

  const grid = [0, .25, .5, .75, 1].map(s => {
    const y = padT + plotH - plotH * s;
    const val = (axisMax * s).toFixed(0);
    return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${width - padR}" y2="${y.toFixed(1)}" stroke="#edf2f7"/><text x="8" y="${(y + 3).toFixed(1)}" font-size="9" fill="#7f8c8d">${val}%</text>`;
  }).join('');

  const legend = isPrefOnly
    ? `<rect x="${padL}" y="-11" width="13" height="8" fill="#3498db" opacity="0.68"/><text x="${padL + 18}" y="-3" font-size="10" fill="#2c3e50">県全体</text>`
    : `<rect x="${padL}" y="-11" width="13" height="8" fill="#3498db" opacity="0.68"/><text x="${padL + 18}" y="-3" font-size="10" fill="#2c3e50">選択対象</text><line x1="${padL + 92}" y1="-6" x2="${padL + 110}" y2="-6" stroke="#7f8c8d" stroke-width="3"/><circle cx="${padL + 101}" cy="-6" r="3" fill="#7f8c8d"/><text x="${padL + 116}" y="-3" font-size="10" fill="#2c3e50">県全体</text>`;

  return `<svg class="print-chart-svg" viewBox="0 -18 ${width} ${height + 18}" role="img"><rect x="0" y="-18" width="${width}" height="${height + 18}" fill="#fff"/>${legend}${grid}<line x1="${padL}" y1="${padT + plotH}" x2="${width - padR}" y2="${padT + plotH}" stroke="#95a5a6"/>${bars}${line}${labels}</svg>`;
}

function buildRegionQuestionPrintTable(summary, isPrefOnly = false) {
  if (summary.isFree) {
    const answered = summary.answered || 0;
    const missing = summary.missing || 0;
    const responses = summary.samples && summary.samples.length
      ? summary.samples.map((x, i) => `<div class="print-free-response"><b>${i + 1}.</b> ${escapeHtml(x)}</div>`).join('')
      : '<span class="muted">自由記述の回答はありません。</span>';
    return `<table class="print-table"><thead><tr><th>区分</th><th>人数</th><th>割合</th></tr></thead><tbody><tr><td>回答あり</td><td>${answered}人</td><td>${percent(answered, summary.denom).toFixed(1)}%</td></tr><tr><td>未回答</td><td>${missing}人</td><td>${percent(missing, summary.denom).toFixed(1)}%</td></tr></tbody></table><div class="print-samples"><strong>自由記述回答一覧　全${summary.samples.length}件</strong>${responses}</div>`;
  }
  const rows = getPrintChoiceRows(summary, isPrefOnly);
  if (isPrefOnly) {
    return `<table class="print-table"><thead><tr><th>回答項目</th><th>県人数</th><th>県割合</th></tr></thead><tbody>${rows.map(r => `<tr><td>${escapeHtml(r.label)}</td><td>${r.prefCount == null ? '-' : r.prefCount + '人'}</td><td>${r.prefRate == null ? '-' : r.prefRate.toFixed(1) + '%'}</td></tr>`).join('')}</tbody></table>`;
  }
  return `<table class="print-table"><thead><tr><th>回答項目</th><th>選択対象人数</th><th>回答割合</th><th>県人数</th><th>県割合</th></tr></thead><tbody>${rows.map(r => `<tr><td>${escapeHtml(r.label)}</td><td>${r.selectedCount}人</td><td>${r.selectedRate.toFixed(1)}%</td><td>${r.prefCount == null ? '-' : r.prefCount + '人'}</td><td>${r.prefRate == null ? '-' : r.prefRate.toFixed(1) + '%'}</td></tr>`).join('')}</tbody></table>`;
}

function buildQuestionPrintBaseStyle(isAll = false) {
  const pageBreak = isAll ? '\n    page-break-after: always;\n    break-after: page;' : '';
  const lastChildRule = isAll ? `\n  .print-page:last-child {\n    page-break-after: auto;\n    break-after: auto;\n  }` : '';
  return `
  @page {
    size: A4 landscape;
    margin: 9mm;
  }
  html,
  body {
    margin: 0;
    padding: 0;
    background: #fff;
    color: #2c3e50;
    font-family: sans-serif;
  }
  .print-toolbar {
    position: sticky;
    top: 0;
    background: #fff;
    border-bottom: 1px solid #ddd;
    padding: 8px;
    text-align: right;
    z-index: 10;
  }
  .print-toolbar button {
    background: #2c3e50;
    color: #fff;
    border: none;
    border-radius: 6px;
    padding: 8px 14px;
    font-weight: bold;
    cursor: pointer;
  }
  .print-page {
    box-sizing: border-box;
    width: 100%;
    padding: 0;${pageBreak}
  }${lastChildRule}
  .print-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    border-bottom: 3px solid #2c3e50;
    padding-bottom: 7px;
    margin-bottom: 9px;
  }
  .print-title {
    font-size: 20px;
    font-weight: bold;
  }
  .print-sub {
    font-size: 12px;
    color: #666;
    margin-top: 3px;
  }
  .print-meta {
    font-size: 10px;
    color: #666;
    text-align: right;
    line-height: 1.5;
  }
  .print-top-grid {
    display: grid;
    grid-template-columns: 1fr 1fr 3fr;
    gap: 8px;
    margin-bottom: 8px;
    align-items: stretch;
  }
  .print-info-col {
    display: grid;
    grid-template-rows: 1fr 1fr 1fr;
    gap: 8px;
  }
  .print-card {
    border: 1px solid #d7dde2;
    border-radius: 8px;
    background: #f8f9fa;
    padding: 6px 8px;
    text-align: center;
    display: flex;
    flex-direction: column;
    justify-content: center;
  }
  .print-card h4 {
    margin: 0 0 5px;
    font-size: 11px;
    color: #666;
  }
  .print-card .big {
    font-size: 15px;
    font-weight: bold;
    line-height: 1.2;
  }
  .question-box {
    border: 1px solid #d7dde2;
    border-radius: 8px;
    background: #fff;
    padding: 7px 9px;
    box-sizing: border-box;
    overflow: hidden;
  }
  .question-box h3 {
    font-size: 12px;
    margin: 0 0 4px;
  }
  .question-text {
    font-size: 11px;
    line-height: 1.45;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .print-panel {
    border: 1px solid #d7dde2;
    border-radius: 8px;
    padding: 8px;
    box-sizing: border-box;
  }
  .chart-panel {
    min-height: 195px;
  }
  .print-panel h3 {
    font-size: 12px;
    margin: 0 0 4px;
  }
  .print-chart-svg {
    width: 100%;
    height: 180px;
    display: block;
  }
  .print-table-panel {
    width: 100%;
    margin-top: 8px;
  }
  .print-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 11px;
  }
  .print-table th,
  .print-table td {
    border-bottom: 1px solid #e2e8f0;
    padding: 5px 6px;
    text-align: left;
    vertical-align: top;
  }
  .print-table th {
    background: #edf2f7;
  }
  .print-samples {
    font-size: 11px;
    line-height: 1.5;
    margin-top: 8px;
  }
  .print-free-response {
    padding: 5px 0;
    border-bottom: 1px solid #e2e8f0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .print-free-response:last-child {
    border-bottom: none;
  }
  .print-note {
    font-size: 12px;
    color: #666;
    padding: 30px;
    text-align: center;
  }
  .muted {
    color: #7f8c8d;
  }
  @media print {
    .print-toolbar {
      display: none !important;
    }
    .print-card,
    .question-box {
      break-inside: avoid;
    }
    .print-table-panel {
      break-inside: auto;
    }
  }`;
}

function buildRegionQuestionPrintPageHtml(ctx, generatedAt) {
  const prompt = getQuestionPrompt(ctx.item.questionId);
  const chart = buildRegionQuestionPrintSvg(ctx.summary, ctx.isPrefOnly);
  const table = buildRegionQuestionPrintTable(ctx.summary, ctx.isPrefOnly);
  return `
  <main class="print-page">
    <section class="print-header">
      <div>
        <div class="print-title">${escapeHtml(getSurveyTitle())}</div>
        <div class="print-sub">選択レポート 印刷用ページ</div>
      </div>
      <div class="print-meta">生成日時：${generatedAt}<br>県データ：${prefStats.loaded ? '読み込み済み' : '未読み込み'}</div>
    </section>
    <section class="print-top-grid">
      <div class="print-info-col">
        <div class="print-card">
          <h4>対象</h4>
          <div class="big">${escapeHtml(ctx.targetName)}</div>
          <div class="print-sub">${escapeHtml(ctx.targetMeta)}</div>
        </div>
        <div class="print-card">
          <h4>回答者数</h4>
          <div class="big">${ctx.rowCount || 0} 人</div>
        </div>
        <div class="print-card">
          <h4>質問</h4>
          <div class="big">${escapeHtml(ctx.item.questionId)}</div>
          <div class="print-sub">${escapeHtml(ctx.item.questionItemType)}</div>
        </div>
      </div>
      <div class="question-box">
        <h3>${escapeHtml(ctx.item.displayName)}</h3>
        <div class="question-text">${prompt ? escapeHtml(prompt) : '質問文は設定されていません。'}</div>
      </div>
      <div class="print-panel chart-panel">
        <h3>回答分布</h3>
        ${chart}
      </div>
    </section>
    <section class="print-panel print-table-panel">
      <h3>回答項目別集計</h3>
      ${table}
    </section>
  </main>`;
}

function buildRegionQuestionPrintDocument(ctx) {
  const generatedAt = getPrintGeneratedAt();
  const title = getSurveyTitle();
  const pageHtml = buildRegionQuestionPrintPageHtml(ctx, generatedAt);
  return `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="UTF-8">
<title>${escapeHtml(title)} ${escapeHtml(ctx.item.displayName)} 印刷用ページ</title>
<style>${buildQuestionPrintBaseStyle(false)}
</style>
</head>
<body>
  <div class="print-toolbar"><button onclick="window.print()">印刷する</button></div>${pageHtml}
</body>
</html>`;
}

function getRegionPrintTargetContextForItem(item) {
  const unit = document.getElementById('regionUnitSelect')?.value || 'pref';
  const target = document.getElementById('regionTargetSelect')?.value || '';
  if (!item || !item.questionId) return { error: '印刷する質問項目が見つかりません。' };
  if (unit === 'pref') {
    const summary = makePrefQuestionSummary(item);
    return {
      unit,
      target: 'pref',
      qid: item.questionId,
      item,
      summary,
      isPrefOnly: true,
      targetName: '県全体',
      targetMeta: '県データ',
      rowCount: summary.denom || 0
    };
  }
  if (!target) return { error: '印刷する対象を選択してください。' };
  const rows = filterQuestionRowsByUnit(unit, target) || [];
  const summary = aggregateQuestion(rows, item);
  const info = getQuestionPrintTargetInfo(unit, target);
  return {
    unit,
    target,
    qid: item.questionId,
    item,
    summary,
    isPrefOnly: false,
    targetName: info.targetName,
    targetMeta: info.targetMeta,
    rowCount: rows.length
  };
}

function buildRegionQuestionPrintDocumentAll(ctxs) {
  const generatedAt = getPrintGeneratedAt();
  const title = getSurveyTitle();
  const pages = ctxs.map(ctx => buildRegionQuestionPrintPageHtml(ctx, generatedAt)).join('');
  return `<!DOCTYPE html>
<html lang="ja">
<head>
<meta charset="UTF-8">
<title>${escapeHtml(title)} 全質問 印刷用ページ</title>
<style>${buildQuestionPrintBaseStyle(true)}
</style>
</head>
<body>
  <div class="print-toolbar"><button onclick="window.print()">印刷する</button></div>${pages}
</body>
</html>`;
}

function openRegionPrintPreviewAllQuestions() {
  if (!questionItems.length) {
    alert('印刷できる質問項目がありません。');
    return;
  }
  const contexts = [];
  for (const item of questionItems) {
    const ctx = getRegionPrintTargetContextForItem(item);
    if (ctx.error) {
      alert(ctx.error);
      return;
    }
    contexts.push(ctx);
  }
  writePrintPreviewHtml(buildRegionQuestionPrintDocumentAll(contexts));
}

function writePrintPreviewHtml(html) {
  const w = window.open('', '_blank');
  if (!w) {
    alert('ポップアップがブロックされました。ブラウザの設定を確認してください。');
    return;
  }
  w.document.open();
  w.document.write(html);
  w.document.close();
}

function openRegionPrintPreviewCurrentQuestion() {
  const ctx = getRegionPrintTargetContext();
  if (ctx.error) {
    alert(ctx.error);
    return;
  }
  writePrintPreviewHtml(buildRegionQuestionPrintDocument(ctx));
}