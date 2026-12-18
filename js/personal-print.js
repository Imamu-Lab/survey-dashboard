/* =========================================================
   個人レポート印刷プレビュー生成（単票・クラス全員一括）
   ========================================================= */
function getPrintGeneratedAt() {
  const now = new Date();
  return `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function getSortedStudentsByGroup(group) {
  return analysisRows
    .filter(st => st.group === group)
    .sort((a, b) => parseInt(a.number || '9999', 10) - parseInt(b.number || '9999', 10) || String(a.name).localeCompare(String(b.name), 'ja'));
}

function buildPrintPersonalRowHtml(st, q) {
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

  return `<tr><td>${escapeHtml(r.displayName)}</td><td>${escapeHtml(r.questionType)}</td><td>${printMathHtml(r.answerText)}</td><td class="text-center ${cls}">${mark}</td><td>${escapeHtml(`${r.score}/${r.maxScore}`)}</td><td class="${correctCls}">${printMathHtml(correct)}</td><td><div class="rate-container"><span class="rate-text">${rate}${hasPrefRate ? '%' : ''}</span><div class="rate-bar-bg"><div class="rate-bar-fill" style="width:${barWidth}%;"></div></div></div></td></tr>`;
}

function buildPrintPersonalTable(st) {
  return `<table class="personal-table"><thead><tr><th>問題</th><th>形式</th><th>自分の解答内容</th><th class="text-center">判定</th><th>得点</th><th>正答（間違えた場合）</th><th class="text-right">県の正答率</th></tr></thead><tbody>${questionList.map(q => buildPrintPersonalRowHtml(st, q)).join('')}</tbody></table>`;
}

function buildPrintAreaBars(st) {
  const personalArea = getPersonalAreaRateData(st) || [];
  const prefArea = getPrefAreaRateData() || [];
  if (!areasList.length) return '<div class="print-note">領域別データがありません。</div>';

  const n = areasList.length;
  const width = 290, height = 245, cx = 145, cy = 112, r = 72;
  const clamp = v => Math.max(0, Math.min(100, Number.isFinite(Number(v)) ? Number(v) : 0));
  const point = (i, val) => {
    const angle = (-Math.PI / 2) + (2 * Math.PI * i / n);
    const rr = r * clamp(val) / 100;
    return [cx + Math.cos(angle) * rr, cy + Math.sin(angle) * rr];
  };
  const axisPoint = i => {
    const angle = (-Math.PI / 2) + (2 * Math.PI * i / n);
    return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r];
  };
  const labelPoint = i => {
    const angle = (-Math.PI / 2) + (2 * Math.PI * i / n);
    return [cx + Math.cos(angle) * (r + 24), cy + Math.sin(angle) * (r + 24)];
  };
  const polygonPoints = (values, scale = 1) => areasList.map((_, i) => {
    const angle = (-Math.PI / 2) + (2 * Math.PI * i / n);
    const rr = r * scale * (values ? clamp(values[i]) / 100 : 1);
    return `${(cx + Math.cos(angle) * rr).toFixed(1)},${(cy + Math.sin(angle) * rr).toFixed(1)}`;
  }).join(' ');

  const grid = [0.25, 0.5, 0.75, 1].map(s => `<polygon points="${polygonPoints(null, s)}" fill="none" stroke="#d7dde2" stroke-width="0.7"/>`).join('');
  const axes = areasList.map((_, i) => {
    const [x, y] = axisPoint(i);
    return `<line x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="#d7dde2" stroke-width="0.7"/>`;
  }).join('');
  const labels = areasList.map((a, i) => {
    const [x, y] = labelPoint(i);
    let anchor = 'middle';
    if (x < cx - 8) anchor = 'end';
    else if (x > cx + 8) anchor = 'start';
    const label = cleanText(a).length > 12 ? cleanText(a).slice(0, 12) + '…' : cleanText(a);
    return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}" dominant-baseline="middle" font-size="9" fill="#2c3e50">${escapeHtml(label)}</text>`;
  }).join('');

  const personalPts = polygonPoints(personalArea);
  const prefPts = polygonPoints(prefArea);
  const valueDots = areasList.map((_, i) => {
    const [px, py] = point(i, personalArea[i]);
    const [vx, vy] = point(i, prefArea[i]);
    return `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="2.3" fill="#8e44ad"/><circle cx="${vx.toFixed(1)}" cy="${vy.toFixed(1)}" r="2.0" fill="#7f8c8d"/>`;
  }).join('');

  // 各ドットの外側に個人の得点率（%）を白フチ付きで鮮明に表示
  const valueLabels = areasList.map((_, i) => {
    const val = Number.isFinite(Number(personalArea[i])) ? Number(personalArea[i]) : 0;
    const angle = (-Math.PI / 2) + (2 * Math.PI * i / n);
    const rr = r * clamp(val) / 100;
    const textRr = Math.max(13, rr + 9);
    const tx = cx + Math.cos(angle) * textRr;
    const ty = cy + Math.sin(angle) * textRr;
    const textVal = val.toFixed(val % 1 ? 1 : 0) + '%';
    return `<text x="${tx.toFixed(1)}" y="${ty.toFixed(1)}" text-anchor="middle" dominant-baseline="middle" font-size="8" font-weight="bold" fill="#8e44ad" paint-order="stroke" stroke="#ffffff" stroke-width="2.5">${textVal}</text>`;
  }).join('');

  const ticks = `<text x="${cx + 4}" y="${(cy - r * 0.5).toFixed(1)}" font-size="8" fill="#95a5a6">50</text><text x="${cx + 4}" y="${(cy - r).toFixed(1)}" font-size="8" fill="#95a5a6">100</text>`;
  const legend = `<g transform="translate(48,222)"><rect x="0" y="-8" width="12" height="8" fill="#8e44ad" opacity="0.25" stroke="#8e44ad"/><text x="17" y="-1" font-size="9" fill="#2c3e50">個人</text><rect x="70" y="-8" width="12" height="8" fill="#7f8c8d" opacity="0.18" stroke="#7f8c8d"/><text x="87" y="-1" font-size="9" fill="#2c3e50">県</text></g>`;

  return `<svg class="print-radar" viewBox="0 0 ${width} ${height}" role="img" aria-label="領域別状況（個人・県比較）"><rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff"/>${grid}${axes}${ticks}<polygon points="${prefPts}" fill="#7f8c8d" fill-opacity="0.16" stroke="#7f8c8d" stroke-width="2"/><polygon points="${personalPts}" fill="#8e44ad" fill-opacity="0.24" stroke="#8e44ad" stroke-width="2.2"/>${valueDots}${valueLabels}${labels}${legend}</svg>`;
}

function buildPrintScoreDistSvg(st) {
  if (!prefStats.loaded || !prefStats.scoreDist || !prefStats.scoreDist.length) {
    return '<div class="print-note">県全体得点分布データがありません。</div>';
  }
  const dist = createOnePointPrefScoreDist(st);
  const width = 290, height = 155, padL = 28, padR = 8, padT = 12, padB = 24;
  const plotW = width - padL - padR, plotH = height - padT - padB;
  const maxRate = Math.max(1, ...dist.rates);
  const barGap = 3;
  const barW = Math.max(5, (plotW - (dist.labels.length - 1) * barGap) / dist.labels.length);
  const studentIndex = Math.max(0, Math.min(dist.maxScore, Math.round(parseNumber(st.totalScore, 0))));

  const bars = dist.rates.map((rate, i) => {
    const h = plotH * (rate / maxRate);
    const x = padL + i * (barW + barGap);
    const y = padT + plotH - h;
    const isSelf = i === studentIndex;
    return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" fill="${isSelf ? '#3498db' : '#9ecae1'}" stroke="#3498db" stroke-width="0.5"/><text x="${(x + barW / 2).toFixed(1)}" y="${height - 8}" text-anchor="middle" font-size="8" fill="#2c3e50">${i}</text>`;
  }).join('');

  const sx = padL + studentIndex * (barW + barGap) + barW / 2;
  const sy = padT + plotH - (plotH * (dist.rates[studentIndex] / maxRate));
  const selfPoint = `<circle cx="${sx.toFixed(1)}" cy="${Math.max(padT + 5, sy - 5).toFixed(1)}" r="4.2" fill="#e74c3c"/><text x="${sx.toFixed(1)}" y="${Math.max(10, sy - 12).toFixed(1)}" text-anchor="middle" font-size="8" fill="#e74c3c" font-weight="bold">あなた</text>`;
  const axis = `<line x1="${padL}" y1="${padT + plotH}" x2="${width - padR}" y2="${padT + plotH}" stroke="#95a5a6" stroke-width="0.8"/><line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + plotH}" stroke="#95a5a6" stroke-width="0.8"/><text x="4" y="${padT + 4}" font-size="8" fill="#7f8c8d">${maxRate.toFixed(1)}%</text><text x="7" y="${padT + plotH}" font-size="8" fill="#7f8c8d">0%</text><text x="${width / 2}" y="${height - 1}" text-anchor="middle" font-size="8" fill="#7f8c8d">得点</text>`;

  return `<svg class="print-score-dist" viewBox="0 0 ${width} ${height}" role="img" aria-label="県全体得点分布"><rect x="0" y="0" width="${width}" height="${height}" fill="#fff"/>${axis}${bars}${selfPoint}</svg>`;
}

function buildPrintReportPageHtml(st, generatedAt) {
  const tableHtml = buildPrintPersonalTable(st);
  const areaBarsHtml = buildPrintAreaBars(st);
  const scoreDistHtml = buildPrintScoreDistSvg(st);
  const surveyTitle = getSurveyTitle();
  const scoreSubText = getPersonalScoreSubText(st);

  return `
    <main class="print-page">
      <section class="print-header">
        <div>
          <div class="print-title">${escapeHtml(surveyTitle)}</div>
          <div class="print-sub">個人レポート / A4横印刷プレビュー</div>
        </div>
        <div class="print-meta">生成日時：${generatedAt}<br>県データ：${prefStats.loaded ? '読み込み済み' : '未読み込み'}</div>
      </section>
      <section class="print-summary">
        <div class="print-card print-person-card">
          <h4>氏名・得点</h4>
          <div class="print-name-top">${escapeHtml(st.group ? st.group + '組 ' : '')}${escapeHtml(st.number ? st.number + '番' : '')}</div>
          <div class="print-name-gap"></div>
          <div class="print-name-student">${escapeHtml(st.name)} さん</div>
          <div class="print-score-main">${escapeHtml(st.totalScore)} 点</div>
          <div class="print-score-sub">${escapeHtml(scoreSubText)}</div>
        </div>
        <div class="print-area-box">
          <h3>領域別状況（個人・県比較）</h3>
          ${areaBarsHtml}
        </div>
        <div class="print-dist-box">
          <h3>県全体得点分布</h3>
          ${scoreDistHtml}
        </div>
      </section>
      <section class="print-main">
        <div class="print-table-box">
          <h3>設問別解答一覧</h3>
          ${tableHtml}
        </div>
      </section>
    </main>`;
}

function buildPrintPreviewDocument(students, previewTitle) {
  const baseHref = location.href.replace(/[^\/]*$/, '');
  const generatedAt = getPrintGeneratedAt();
  const pages = students.map(st => buildPrintReportPageHtml(st, generatedAt)).join('');

  const printStyle = `
    @page { size: A4 landscape; margin: 8mm; }
    * { box-sizing: border-box; }
    html, body {
      height: auto !important;
      overflow: visible !important;
      background: #fff !important;
      margin: 0 !important;
      padding: 0 !important;
      color: #2c3e50;
      font-family: sans-serif;
    }
    .print-toolbar {
      position: sticky;
      top: 0;
      background: #fff;
      border-bottom: 1px solid #ddd;
      padding: 8px 0;
      margin-bottom: 8px;
      z-index: 10;
      text-align: right;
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
    .print-toolbar button:disabled {
      background: #95a5a6;
      cursor: not-allowed;
    }
    .print-page {
      box-sizing: border-box;
      width: 100%;
      padding: 0;
      background: #fff;
      break-after: page;
      page-break-after: always;
    }
    .print-page:last-child {
      break-after: auto;
      page-break-after: auto;
    }
    .print-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 3px solid #2c3e50;
      padding-bottom: 6px;
      margin-bottom: 8px;
    }
    .print-title { font-size: 20px; font-weight: bold; }
    .print-sub { font-size: 11px; color: #666; margin-top: 3px; }
    .print-meta { font-size: 10px; color: #666; text-align: right; line-height: 1.5; }
    .print-summary {
      display: grid;
      grid-template-columns: 2fr 4fr 4fr;
      gap: 8px;
      margin-bottom: 8px;
      align-items: stretch;
    }
    .print-card {
      border: 1px solid #d7dde2;
      border-radius: 8px;
      padding: 7px 9px;
      background: #f8f9fa;
      min-height: 42px;
    }
    .print-person-card {
      text-align: center;
      display: flex;
      flex-direction: column;
      justify-content: center;
    }
    .print-name-top {
      text-align: center;
      font-size: 14px;
      font-weight: bold;
      line-height: 1.2;
    }
    .print-name-gap { height: 9px; }
    .print-name-student {
      text-align: center;
      font-size: 18px;
      font-weight: bold;
      color: #2c3e50;
      line-height: 1.25;
      word-break: keep-all;
    }
    .print-score-main {
      text-align: center;
      font-size: 20px;
      font-weight: bold;
      color: #2c3e50;
      margin-top: 7px;
    }
    .print-score-sub {
      text-align: center;
      font-size: 11px;
      color: #666;
      margin-top: 3px;
    }
    .print-card h4 { margin: 0 0 4px; font-size: 10px; color: #666; }
    .print-main { display: block; }
    .print-area-box, .print-dist-box {
      border: 1px solid #d7dde2;
      border-radius: 8px;
      padding: 8px;
      min-height: 0;
    }
    .print-score-dist { width: 100%; height: 155px; display: block; }
    .print-area-box h3, .print-dist-box h3 { font-size: 13px; margin: 0 0 6px; }
    .print-radar { width: 100%; height: 245px; display: block; }
    .print-note { font-size: 10px; color: #666; line-height: 1.5; margin-top: 6px; }
    .print-table-box {
      border: 1px solid #d7dde2;
      border-radius: 8px;
      padding: 8px;
      overflow: visible;
    }
    .print-table-box h3 { font-size: 13px; margin: 0 0 6px; }
    .personal-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 9px;
      margin-top: 0;
    }
    .personal-table th, .personal-table td {
      font-size: 9px;
      padding: 3px 4px;
      border-bottom: 1px solid #ddd;
      line-height: 1.25;
      text-align: left;
      vertical-align: middle;
    }
    .personal-table th {
      position: static !important;
      background: #edf2f7 !important;
      color: #555;
      font-weight: bold;
    }
    .personal-table .text-center { text-align: center !important; }
    .personal-table .text-right { text-align: right !important; }
    .badge-correct { color: #2ecc71; font-weight: bold; }
    .badge-incorrect { color: #e74c3c; font-weight: bold; }
    .badge-noanswer { color: #7f8c8d; font-weight: bold; }
    .rate-bar-bg {
      width: 54px;
      height: 7px;
      background: #e2e8f0;
      border-radius: 4px;
      overflow: hidden;
      display: inline-block;
    }
    .rate-bar-fill {
      background: #3498db;
      height: 100%;
      border-radius: 4px;
    }
    .rate-text {
      min-width: 34px;
      text-align: right;
      font-weight: bold;
    }
    .rate-container {
      display: flex;
      align-items: center;
      gap: 5px;
      justify-content: flex-end;
    }
    .correct-ans-cell {
      color: #b85c00;
      font-weight: bold;
    }
    .personal-table th:nth-child(1) { width: 72px; }
    .personal-table th:nth-child(2) { width: 48px; }
    .personal-table th:nth-child(3) { width: 170px; }
    .personal-table th:nth-child(4) { width: 35px; }
    .personal-table th:nth-child(5) { width: 38px; }
    .personal-table th:nth-child(6) { width: 150px; }
    .personal-table th:nth-child(7) { width: 76px; }
    mjx-container { font-size: 100% !important; }
    @media print {
      .print-toolbar { display: none !important; }
      .print-card, .print-area-box, .print-dist-box, .print-table-box { break-inside: avoid; }
      .personal-table tr { break-inside: avoid; }
    }
  `;

  return `<!DOCTYPE html><html lang="ja"><head><meta charset="UTF-8"><title>${escapeHtml(previewTitle)}</title><base href="${escapeHtml(baseHref)}"><style>${printStyle}</style></head><body><div class="print-toolbar"><button id="printBtn" onclick="window.print()" disabled>数式を準備中...</button></div>${pages}</body></html>`;
}

function writePersonalPrintPreviewHtml(html) {
  const w = window.open('', '_blank');
  if (!w) {
    alert('ポップアップがブロックされました。ブラウザの設定を確認してください。');
    return;
  }
  w.document.open();
  w.document.write(html);
  w.document.close();

  try {
    w.MathJax = {
      tex: {
        inlineMath: [['\\(', '\\)']],
        displayMath: [['\\[', '\\]']]
      },
      options: {
        skipHtmlTags: ['script', 'noscript', 'style', 'textarea', 'pre', 'code']
      }
    };
    const script = w.document.createElement('script');
    script.src = new URL('./lib/mathjax/tex-chtml.js', location.href).href;
    script.onload = function() {
      const enablePrint = function(label) {
        const b = w.document.getElementById('printBtn');
        if (b) {
          b.disabled = false;
          b.textContent = label || '印刷する';
        }
      };
      let enabled = false;
      const safeEnable = function(label) {
        if (enabled) return;
        enabled = true;
        enablePrint(label);
      };
      const doTypeset = function() {
        try {
          if (w.MathJax && typeof w.MathJax.typesetPromise === 'function') {
            w.MathJax.typesetPromise().then(function() {
              safeEnable('印刷する');
            }).catch(function() {
              safeEnable('印刷する');
            });
          } else {
            safeEnable('印刷する');
          }
        } catch (e) {
          safeEnable('印刷する');
        }
      };
      try {
        if (w.MathJax && w.MathJax.startup && w.MathJax.startup.promise) {
          w.MathJax.startup.promise.then(doTypeset).catch(function() {
            safeEnable('印刷する');
          });
        } else {
          w.setTimeout(doTypeset, 300);
        }
      } catch (e) {
        safeEnable('印刷する');
      }
      w.setTimeout(function() { safeEnable('印刷する'); }, 3000);
    };
    script.onerror = function() {
      const b = w.document.getElementById('printBtn');
      if (b) {
        b.disabled = false;
        b.textContent = '印刷する（数式未変換）';
      }
      const warn = w.document.createElement('div');
      warn.style.cssText = 'color:#c0392b;font-size:12px;margin:6px 0;';
      warn.textContent = 'MathJaxライブラリを読み込めませんでした。lib/mathjax/tex-chtml.js の配置を確認してください。';
      w.document.body.insertBefore(warn, w.document.body.firstChild);
    };
    w.document.head.appendChild(script);
  } catch (e) {
    const b = w.document.getElementById('printBtn');
    if (b) {
      b.disabled = false;
      b.textContent = '印刷する（数式未変換）';
    }
  }
}

function openPrintPreviewTab() {
  if (!hasStudentNames) {
    alert('氏名入り名簿（Aのファイル）が読み込まれていないため、個人レポートは印刷できません。');
    return;
  }
  const selectedId = document.getElementById('userSelect')?.value;
  if (!selectedId) {
    alert('個人レポートで参加者を選択してから印刷用ページを開いてください。');
    return;
  }
  const st = analysisRows.find(x => x.answerId === selectedId);
  if (!st) {
    alert('選択中の参加者データが見つかりません。');
    return;
  }
  drawPersonalDashboard();
  writePersonalPrintPreviewHtml(buildPrintPreviewDocument([st], `${getSurveyTitle()} 個人レポート`));
}

function openPrintPreviewClassTab() {
  if (!hasStudentNames) {
    alert('氏名入り名簿（Aのファイル）が読み込まれていないため、個人レポートは印刷できません。');
    return;
  }
  const group = document.getElementById('personalGroupSelect')?.value;
  if (!group) {
    alert('個人レポートでクラスを選択してから、クラス全員の印刷用ページを開いてください。');
    return;
  }
  const students = getSortedStudentsByGroup(group);
  if (!students.length) {
    alert('選択したクラスの参加者データが見つかりません。');
    return;
  }
  writePersonalPrintPreviewHtml(buildPrintPreviewDocument(students, `${getSurveyTitle()} ${formatGroupLabel(group)} 全員 個人レポート`));
}