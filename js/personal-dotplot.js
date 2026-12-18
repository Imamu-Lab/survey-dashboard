/* =========================================================
   クラス別ドットプロット（学校用統合版）
   ========================================================= */
function setupDotplotView() {
  const gs = document.getElementById('dotplotGroupSelect');
  const qs = document.getElementById('dotplotQuestionSelect');
  if (!gs || !qs) return;

  const currentGroup = gs.value;
  gs.innerHTML = '<option value="__all__">全クラス一覧（縦並び）</option>';

  const groups = [...new Set(analysisRows.map(r => r.group).filter(Boolean))].sort(naturalGroupCompare);
  groups.forEach(g => {
    const o = document.createElement('option');
    o.value = g;
    o.textContent = formatGroupLabel(g);
    gs.appendChild(o);
  });
  if (groups.length) {
    gs.value = groups.includes(currentGroup) ? currentGroup : groups[0];
  }

  const currentQ = qs.value;
  qs.innerHTML = '<option value="">得点層カラー（正誤判定なし）</option>';
  questionList.forEach(q => {
    const m = getQuestionMaster(q);
    const o = document.createElement('option');
    o.value = q;
    o.textContent = `問題着目：${q} ${m?.displayName && m.displayName !== q ? '（' + m.displayName + '）' : ''}`;
    qs.appendChild(o);
  });
  if (currentQ && questionList.includes(currentQ)) qs.value = currentQ;

  drawDotplotDashboard();
}

function handleDotplotChange() {
  drawDotplotDashboard();
}

// ドットをクリックしたときに個人レポートタブへ即時ジャンプする関数
function jumpToPersonalStudent(answerId) {
  const st = analysisRows.find(x => x.answerId === answerId);
  if (!st) return;

  const pg = document.getElementById('personalGroupSelect');
  const u = document.getElementById('userSelect');
  if (pg) {
    pg.value = st.group;
    updatePersonalUserSelectByGroup();
  }
  if (u) {
    u.value = answerId;
    drawPersonalDashboard();
  }
  switchTab('personal');
}

function getDotColorClass(st, focusQ, q1, med, q3) {
  if (focusQ) {
    const r = st.responses?.[focusQ];
    if (!r) return 'color-blank';
    if (r.isCorrect) return 'color-correct';
    if (r.answerType === 0) return 'color-blank';
    return 'color-incorrect';
  }
  // 得点層（D〜A）カラー
  const k = classifyScoreByPrefQuartile(parseNumber(st.totalScore, 0), q1, med, q3);
  if (k === 'A') return 'color-a';
  if (k === 'B') return 'color-b';
  if (k === 'C') return 'color-c';
  if (k === 'D') return 'color-d';
  return 'color-default';
}

function buildSingleClassDotplotHtml(groupName, students, maxScore, focusQ, q1, med, q3) {
  const count = students.length;
  const rates = students.map(st => scoreRate(st.totalScore, st.maxScore));
  const avgRate = count ? (rates.reduce((a, b) => a + b, 0) / count).toFixed(1) : '-';
  const groupLabel = groupName === '__all__' ? '学校全体' : formatGroupLabel(groupName);

  // 得点ごとの生徒配列（0点〜maxScore点）
  const scoreBins = Array.from({ length: maxScore + 1 }, () => []);
  students.forEach(st => {
    let s = Math.round(parseNumber(st.totalScore, 0));
    s = Math.max(0, Math.min(maxScore, s));
    scoreBins[s].push(st);
  });

  // 各ビンの中を出席番号順に並べ替え
  scoreBins.forEach(bin => bin.sort((a, b) => parseInt(a.number || '999', 10) - parseInt(b.number || '999', 10)));

  // 1列あたりの幅（34px）
  const colWidth = 34;

  // A〜D層の背景帯生成
  let layerBandsHtml = '';
  if (Number.isFinite(q1) && Number.isFinite(med) && Number.isFinite(q3)) {
    const dEnd = Math.max(0, Math.min(maxScore, Math.floor(q1)));
    const cEnd = Math.max(dEnd, Math.min(maxScore, Math.floor(med)));
    const bEnd = Math.max(cEnd, Math.min(maxScore, Math.floor(q3)));

    const makeBand = (start, end, cls, label) => {
      if (end < start) return '';
      const left = start * colWidth;
      const width = (end - start + 1) * colWidth;
      return `<div class="dotplot-layer-band ${cls}" style="left:${left}px; width:${width}px;">${label}</div>`;
    };

    layerBandsHtml =
      makeBand(0, dEnd, 'layer-d', `D層（〜${q1}点）`) +
      makeBand(dEnd + 1, cEnd, 'layer-c', `C層（〜${med}点）`) +
      makeBand(cEnd + 1, bEnd, 'layer-b', `B層（〜${q3}点）`) +
      makeBand(bEnd + 1, maxScore, 'layer-a', `A層（${q3}点超〜）`);
  }

  // 各カラムとドットのHTML
  const columnsHtml = scoreBins.map((bin, score) => {
    const dotsHtml = bin.map(st => {
      const colorCls = getDotColorClass(st, focusQ, q1, med, q3);
      const numLabel = st.number ? String(st.number).padStart(2, '0') : '・';
      const tooltip = `${st.group ? st.group + '組 ' : ''}${st.number ? st.number + '番 ' : ''}${st.name}（${st.totalScore}点）クリックで個人票を表示`;
      return `<button type="button" class="dot-badge ${colorCls}" data-id="${escapeHtml(st.answerId)}" title="${escapeHtml(tooltip)}" onclick="jumpToPersonalStudent('${escapeHtml(st.answerId)}')">${numLabel}</button>`;
    }).join('');

    return `<div class="dotplot-col" style="width:${colWidth}px;">
      <div class="dotplot-col-axis">${score}</div>
      ${dotsHtml}
    </div>`;
  }).join('');

  return `
    <div class="dotplot-container-card">
      <div class="dotplot-card-header">
        <h3>${escapeHtml(groupLabel)}</h3>
        <div class="dotplot-meta">人数：${count} 人 ／ 平均正答率：${avgRate} %</div>
      </div>
      <div class="dotplot-chart-wrap">
        <div class="dotplot-grid" style="grid-template-columns: repeat(${maxScore + 1}, ${colWidth}px);">
          ${layerBandsHtml}
          ${columnsHtml}
        </div>
        <div class="dotplot-axis-label">（横軸：得点［0点〜${maxScore}点］ ／ ◯内：出席番号）</div>
      </div>
    </div>`;
}

function drawDotplotDashboard() {
  const container = document.getElementById('dotplotContentArea');
  if (!container) return;
  if (!isCsvLoaded || !isRosterLoaded || !isMasterLoaded || !analysisRows.length) {
    container.innerHTML = '<div class="card status-note"><p>ファイルを読み込むとドットプロットが表示されます。</p></div>';
    return;
  }
  if (!hasStudentNames) {
    container.innerHTML = '<div class="card status-note"><p>読み込まれたAのファイルには氏名情報が含まれていないため、ドットプロットは利用できません。</p></div>';
    return;
  }

  const selectedGroup = document.getElementById('dotplotGroupSelect')?.value || '__all__';
  const focusQ = document.getElementById('dotplotQuestionSelect')?.value || '';
  const maxScore = Math.max(1, Math.ceil(parseNumber(overallMaxScore, 30)));
  const q1 = parseNumber(prefStats.summary.q1, NaN);
  const med = parseNumber(prefStats.summary.median, NaN);
  const q3 = parseNumber(prefStats.summary.q3, NaN);

  // 凡例表示の切り替え
  const legendNormal = document.getElementById('dotplotLegendNormal');
  const legendQuestion = document.getElementById('dotplotLegendQuestion');
  if (legendNormal && legendQuestion) {
    legendNormal.style.display = focusQ ? 'none' : 'flex';
    legendQuestion.style.display = focusQ ? 'flex' : 'none';
  }

  if (selectedGroup === '__all__') {
    const groups = [...new Set(analysisRows.map(r => r.group).filter(Boolean))].sort(naturalGroupCompare);
    if (!groups.length) {
      container.innerHTML = buildSingleClassDotplotHtml('__all__', analysisRows, maxScore, focusQ, q1, med, q3);
      return;
    }
    container.innerHTML = groups.map(g => {
      const students = analysisRows.filter(st => st.group === g);
      return buildSingleClassDotplotHtml(g, students, maxScore, focusQ, q1, med, q3);
    }).join('');
  } else {
    const students = analysisRows.filter(st => st.group === selectedGroup);
    container.innerHTML = buildSingleClassDotplotHtml(selectedGroup, students, maxScore, focusQ, q1, med, q3);
  }
}

// ドットプロットA4横印刷プレビュー
function openDotplotPrintPreview() {
  const content = document.getElementById('dotplotContentArea')?.innerHTML;
  if (!content || !hasStudentNames) {
    alert('印刷するデータがありません。');
    return;
  }
  const surveyTitle = getSurveyTitle();
  const generatedAt = getPrintGeneratedAt();
  const focusQ = document.getElementById('dotplotQuestionSelect')?.value || '';
  const focusQText = focusQ ? `［着目問題：${focusQ}］` : '';

  const html = `<!DOCTYPE html><html lang="ja"><head><meta charset="UTF-8"><title>${escapeHtml(surveyTitle)} クラス別ドットプロット</title>
  <style>
    @page { size: A4 landscape; margin: 8mm; }
    * { box-sizing: border-box; }
    html, body { background: #fff; margin: 0; padding: 0; color: #2c3e50; font-family: sans-serif; }
    .print-toolbar { position: sticky; top: 0; background: #fff; border-bottom: 1px solid #ddd; padding: 8px; text-align: right; z-index: 100; }
    .print-toolbar button { background: #2c3e50; color: #fff; border: none; border-radius: 6px; padding: 8px 14px; font-weight: bold; cursor: pointer; }
    .print-header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #2c3e50; padding-bottom: 6px; margin-bottom: 12px; }
    .print-title { font-size: 20px; font-weight: bold; }
    .print-sub { font-size: 11px; color: #666; margin-top: 3px; }
    .print-meta { font-size: 10px; color: #666; text-align: right; }
    .dotplot-container-card { border: 1px solid #cbd5e1; border-radius: 8px; padding: 12px; margin-bottom: 14px; break-inside: avoid; }
    .dotplot-card-header { display: flex; justify-content: space-between; margin-bottom: 8px; border-bottom: 1px solid #e2e8f0; padding-bottom: 4px; }
    .dotplot-card-header h3 { margin: 0; font-size: 16px; }
    .dotplot-meta { font-size: 12px; color: #64748b; }
    .dotplot-chart-wrap { overflow-x: auto; width: 100%; }
    .dotplot-grid { display: grid; gap: 2px; align-items: end; position: relative; border-bottom: 2px solid #64748b; padding-top: 24px; min-width: max-content; }
    .dotplot-layer-band { position: absolute; top: 0; bottom: 0; border-right: 1px dashed rgba(100, 116, 139, .35); font-size: 10px; font-weight: bold; color: #64748b; padding-top: 2px; text-align: center; }
    .dotplot-layer-band.layer-d { background: rgba(230, 126, 34, .08); }
    .dotplot-layer-band.layer-c { background: rgba(52, 152, 219, .08); }
    .dotplot-layer-band.layer-b { background: rgba(46, 204, 113, .08); }
    .dotplot-layer-band.layer-a { background: rgba(155, 89, 182, .08); }
    .dotplot-col { display: flex; flex-direction: column-reverse; align-items: center; gap: 2px; min-height: 160px; position: relative; z-index: 1; }
    .dotplot-col-axis { position: absolute; bottom: -20px; font-size: 10px; font-weight: bold; color: #475569; }
    .dot-badge { width: 20px; height: 20px; border-radius: 50%; border: 1px solid rgba(0,0,0,.2); font-size: 9px; font-weight: bold; color: #fff; display: flex; align-items: center; justify-content: center; }
    .dot-badge.color-default { background: #3498db; }
    .dot-badge.color-d { background: #e67e22; }
    .dot-badge.color-c { background: #2980b9; }
    .dot-badge.color-b { background: #27ae60; }
    .dot-badge.color-a { background: #8e44ad; }
    .dot-badge.color-correct { background: #2ecc71; }
    .dot-badge.color-incorrect { background: #e74c3c; }
    .dot-badge.color-blank { background: #95a5a6; }
    .dotplot-axis-label { text-align: right; font-size: 10px; color: #64748b; margin-top: 22px; }
    @media print { .print-toolbar { display: none !important; } }
  </style></head><body>
  <div class="print-toolbar"><button onclick="window.print()">印刷する</button></div>
  <div style="padding: 10px;">
    <div class="print-header">
      <div>
        <div class="print-title">${escapeHtml(surveyTitle)} クラス別ドットプロット</div>
        <div class="print-sub">${escapeHtml(focusQText)} A4横印刷プレビュー</div>
      </div>
      <div class="print-meta">生成日時：${generatedAt}</div>
    </div>
    ${content}
  </div></body></html>`;

  const w = window.open('', '_blank');
  if (!w) { alert('ポップアップがブロックされました。'); return; }
  w.document.open();
  w.document.write(html);
  w.document.close();
}