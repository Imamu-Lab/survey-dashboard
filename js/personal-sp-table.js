/* =========================================================
   生徒名表示あり S-P表（学校用統合版）
   ========================================================= */
let currentSpData = null;

function setupSpTableView() {
  const sel = document.getElementById('spGroupSelect');
  if (!sel) return;
  const currentVal = sel.value;
  sel.innerHTML = '<option value="__all__">学校全体（学年全体）</option>';

  const groups = [...new Set(analysisRows.map(r => r.group).filter(Boolean))].sort(naturalGroupCompare);
  groups.forEach(g => {
    const o = document.createElement('option');
    o.value = g;
    o.textContent = formatGroupLabel(g);
    sel.appendChild(o);
  });
  if (groups.length) {
    sel.value = groups.includes(currentVal) ? currentVal : groups[0];
  }

  drawSpTableDashboard();
}

function handleSpTableChange() {
  drawSpTableDashboard();
}

// 共分散計算ユーティリティ
function calcCovariance(xArr, yArr) {
  const n = xArr.length;
  if (n <= 1) return 0;
  const xMean = xArr.reduce((a, b) => a + b, 0) / n;
  const yMean = yArr.reduce((a, b) => a + b, 0) / n;
  let sum = 0;
  for (let i = 0; i < n; i++) {
    sum += (xArr[i] - xMean) * (yArr[i] - yMean);
  }
  return sum / n;
}

// S-P表のデータ構造・ソート・注意係数(Cs, Cp)の計算
function buildSpTableMatrix(targetGroup) {
  const students = targetGroup === '__all__'
    ? [...analysisRows]
    : analysisRows.filter(st => st.group === targetGroup);

  if (!students.length || !questionList.length) return null;

  const N = students.length;
  const M = questionList.length;

  // 1. 各問題の正答数をカウント
  const qCorrectCounts = {};
  questionList.forEach(q => { qCorrectCounts[q] = 0; });
  students.forEach(st => {
    questionList.forEach(q => {
      if (st.responses?.[q]?.isCorrect) qCorrectCounts[q]++;
    });
  });

  // 2. 問題の並び替え（Pソート：正答数 降順 → 同点はID順）
  const sortedQuestions = [...questionList].map(q => {
    const m = getQuestionMaster(q);
    const count = qCorrectCounts[q] || 0;
    const rate = N ? (count / N * 100) : 0;
    const prefRate = parseNumber(prefStats.questionRates?.[q], NaN);
    return {
      q,
      displayName: m?.displayName || q,
      area: m?.area || '',
      count,
      rate,
      prefRate: Number.isFinite(prefRate) ? prefRate : null
    };
  }).sort((a, b) => b.count - a.count || String(a.q).localeCompare(String(b.q), 'ja', { numeric: true }));

  // 3. 各生徒の正答数をカウント
  students.forEach(st => {
    let sc = 0;
    questionList.forEach(q => {
      if (st.responses?.[q]?.isCorrect) sc++;
    });
    st.__spScore = sc;
  });

  // 4. 生徒の並び替え（Sソート：正答数 降順 → 同点は出席番号順）
  const sortedStudents = [...students].sort((a, b) => {
    if (b.__spScore !== a.__spScore) return b.__spScore - a.__spScore;
    return parseInt(a.number || '999', 10) - parseInt(b.number || '999', 10) || String(a.name).localeCompare(String(b.name), 'ja');
  });

  // 5. ソート済みマトリクス（0/1）の作成
  const P = sortedQuestions.map(x => x.count);
  const S = sortedStudents.map(st => st.__spScore);

  const matrix = sortedStudents.map(st => {
    return sortedQuestions.map(item => {
      const r = st.responses?.[item.q];
      const isCorrect = !!r?.isCorrect;
      const isBlank = r?.answerType === 0;
      return { isCorrect, isBlank, val: isCorrect ? 1 : 0 };
    });
  });

  // 6. 生徒注意係数 Cs の計算
  const csValues = sortedStudents.map((st, i) => {
    const s_i = st.__spScore;
    if (s_i === 0 || s_i === M) return { value: 0, text: '-' };

    const actualRow = matrix[i].map(c => c.val);
    const idealRow = Array.from({ length: M }, (_, k) => (k < s_i ? 1 : 0));

    const covActual = calcCovariance(actualRow, P);
    const covIdeal = calcCovariance(idealRow, P);

    if (covIdeal <= 0) return { value: 0, text: '0.00' };
    const cs = Math.max(0, 1 - (covActual / covIdeal));
    return { value: cs, text: cs.toFixed(2), warn: cs >= 0.5 };
  });

  // 7. 問題注意係数 Cp の計算
  const cpValues = sortedQuestions.map((item, k) => {
    const p_k = item.count;
    if (p_k === 0 || p_k === N) return { value: 0, text: '-' };

    const actualCol = matrix.map(row => row[k].val);
    const idealCol = Array.from({ length: N }, (_, i) => (i < p_k ? 1 : 0));

    const covActual = calcCovariance(actualCol, S);
    const covIdeal = calcCovariance(idealCol, S);

    if (covIdeal <= 0) return { value: 0, text: '0.00' };
    const cp = Math.max(0, 1 - (covActual / covIdeal));
    return { value: cp, text: cp.toFixed(2), warn: cp >= 0.5 };
  });

  return {
    isAll: targetGroup === '__all__',
    N,
    M,
    students: sortedStudents,
    questions: sortedQuestions,
    matrix,
    S,
    P,
    csValues,
    cpValues
  };
}

function drawSpTableDashboard() {
  const container = document.getElementById('spTableArea');
  if (!container) return;
  if (!isCsvLoaded || !isRosterLoaded || !isMasterLoaded || !analysisRows.length) {
    container.innerHTML = '<div class="card status-note"><p>ファイルを読み込むとS-P表が表示されます。</p></div>';
    return;
  }
  if (!hasStudentNames) {
    container.innerHTML = '<div class="card status-note"><p>読み込まれたAのファイルには氏名情報が含まれていないため、S-P表は利用できません。</p></div>';
    return;
  }

  const targetGroup = document.getElementById('spGroupSelect')?.value || '__all__';
  const showS = document.getElementById('spShowSLine')?.checked ?? true;
  const showP = document.getElementById('spShowPLine')?.checked ?? true;
  const showCaution = document.getElementById('spShowCaution')?.checked ?? true;

  const data = buildSpTableMatrix(targetGroup);
  currentSpData = data;
  if (!data) {
    container.innerHTML = '<div class="card status-note"><p>該当する参加者または設問データがありません。</p></div>';
    return;
  }

  const { isAll, N, M, students, questions, matrix, S, P, csValues, cpValues } = data;

  // 1. 列ヘッダー（問題情報・正答率・Cp）
  let theadHtml = `
    <thead>
      <tr>
        <th class="sticky-col" style="min-width:36px;">No</th>
        ${isAll ? '<th class="sticky-col" style="min-width:44px; left:36px;">組</th>' : ''}
        <th class="sticky-col" style="min-width:110px; left:${isAll ? 80 : 36}px;">氏名</th>
        <th class="sticky-col" style="min-width:54px; left:${isAll ? 190 : 146}px;">得点</th>
        ${showCaution ? `<th class="sticky-col" style="min-width:54px; left:${isAll ? 244 : 200}px;">注意Cs</th>` : ''}
        ${questions.map(qItem => `<th title="${escapeHtml(qItem.displayName)} (${escapeHtml(qItem.area)})">${escapeHtml(qItem.displayName || qItem.q)}</th>`).join('')}
      </tr>
      <tr>
        <th class="sticky-col" colspan="${showCaution ? (isAll ? 5 : 4) : (isAll ? 4 : 3)}" style="text-align:right;">自群正答率 (%)</th>
        ${questions.map(qItem => `<th>${qItem.rate.toFixed(0)}%</th>`).join('')}
      </tr>
      <tr>
        <th class="sticky-col" colspan="${showCaution ? (isAll ? 5 : 4) : (isAll ? 4 : 3)}" style="text-align:right;">県正答率 (%)</th>
        ${questions.map(qItem => `<th>${qItem.prefRate !== null ? qItem.prefRate.toFixed(0) + '%' : '-'}</th>`).join('')}
      </tr>
      ${showCaution ? `
      <tr>
        <th class="sticky-col" colspan="${isAll ? 5 : 4}" style="text-align:right;">問題注意係数 Cp</th>
        ${cpValues.map(cp => `<th>${cp.warn ? `<span class="caution-badge warn" title="上位層の誤答が多く、難易度の逆転が見られます">${cp.text}</span>` : cp.text}</th>`).join('')}
      </tr>` : ''}
    </thead>`;

  // 2. 行（生徒ごとの解答マトリクス・S/P曲線境界線）
  let tbodyHtml = '<tbody>';
  for (let i = 0; i < N; i++) {
    const st = students[i];
    const s_i = S[i];
    const cs = csValues[i];
    const num = st.number ? String(st.number).padStart(2, '0') : '-';

    tbodyHtml += `<tr>
      <td class="sticky-col">${num}</td>
      ${isAll ? `<td class="sticky-col" style="left:36px;">${escapeHtml(st.group || '-')}</td>` : ''}
      <td class="sticky-col" style="left:${isAll ? 80 : 36}px;">
        <button type="button" class="student-name-btn" title="クリックで個人票を表示" onclick="jumpToPersonalStudent('${escapeHtml(st.answerId)}')">${escapeHtml(st.name)}</button>
      </td>
      <td class="sticky-col" style="left:${isAll ? 190 : 146}px; font-weight:bold;">${st.totalScore}点</td>
      ${showCaution ? `
      <td class="sticky-col" style="left:${isAll ? 244 : 200}px;">
        ${cs.warn ? `<span class="caution-badge warn" title="易しい問題での誤答が多く、得点パターンにムラがあります">${cs.text}</span>` : cs.text}
      </td>` : ''}
    `;

    for (let k = 0; k < M; k++) {
      const cell = matrix[i][k];
      const p_k = P[k];
      const classes = ['sp-cell'];

      if (cell.isCorrect) classes.push('correct');
      else if (cell.isBlank) classes.push('blank');
      else classes.push('incorrect');

      if (showS) {
        if (s_i > 0 && k === s_i - 1) classes.push('s-right');
        if (i < N - 1) {
          const s_next = S[i + 1];
          const minS = Math.min(s_i, s_next);
          const maxS = Math.max(s_i, s_next);
          if (k >= minS && k < maxS) classes.push('s-bottom');
        }
      }

      if (showP) {
        if (p_k > 0 && i === p_k - 1) classes.push('p-bottom');
        if (k < M - 1) {
          const p_next = P[k + 1];
          const minP = Math.min(p_k, p_next);
          const maxP = Math.max(p_k, p_next);
          if (i >= minP && i < maxP) classes.push('p-right');
        }
      }

      const displayChar = cell.isCorrect ? '1' : cell.isBlank ? '無' : '0';
      tbodyHtml += `<td class="${classes.join(' ')}">${displayChar}</td>`;
    }
    tbodyHtml += '</tr>';
  }
  tbodyHtml += '</tbody>';

  const warnCsCount = csValues.filter(x => x.warn).length;
  const warnCpCount = cpValues.filter(x => x.warn).length;

  container.innerHTML = `
    <div class="sptable-wrap">
      <div class="sptable-scroll">
        <table class="sp-matrix">
          ${theadHtml}
          ${tbodyHtml}
        </table>
      </div>
      <div class="sptable-guide-card">
        <strong>【S-P表の見方と指導のヒント】</strong><br>
        ・<strong>S曲線（青実線）</strong>：各生徒の正答数境界線です。この線の左側にある「0（誤答）」やつまずきに着目してください。<br>
        ・<strong>P曲線（赤破線）</strong>：各問題の正答者数境界線です。この線の上側にある「0」は、その生徒が落とすべきでない問題を落としているサインです。<br>
        ・<strong>注意係数 Cs（生徒）</strong>：0.50以上（赤バッジ：該当 <strong>${warnCsCount}名</strong>）は、基礎的な問題を落として難問に正答しているなど、ケアレスミスや学習のムラが疑われる生徒です。<br>
        ・<strong>注意係数 Cp（問題）</strong>：0.50以上（赤バッジ：該当 <strong>${warnCpCount}問</strong>）は、上位層の誤答が多く下位層が正答しているなど、設問の引っ掛けや指導の偏りが疑われる問題です。
      </div>
    </div>`;
}

// Excel貼り付け用（TSV）コピー機能
async function copySpTableTsv() {
  if (!currentSpData) {
    alert('コピーできるS-P表データがありません。');
    return;
  }
  const { isAll, students, questions, matrix, csValues, cpValues } = currentSpData;

  const headerRow = [
    '出席番号',
    ...(isAll ? ['組'] : []),
    '氏名',
    '正答数',
    '生徒注意係数Cs',
    ...questions.map(q => q.displayName || q.q)
  ];
  const rateRow = [
    '正答率(%)',
    ...(isAll ? [''] : []),
    '',
    '',
    '',
    ...questions.map(q => q.rate.toFixed(1))
  ];
  const cpRow = [
    '問題注意係数Cp',
    ...(isAll ? [''] : []),
    '',
    '',
    '',
    ...cpValues.map(cp => cp.text)
  ];

  const studentRows = students.map((st, i) => [
    st.number || '',
    ...(isAll ? [st.group || ''] : []),
    st.name || '',
    st.__spScore,
    csValues[i].text,
    ...matrix[i].map(c => c.val)
  ]);

  const tsv = [headerRow, rateRow, cpRow, ...studentRows].map(r => r.join('\t')).join('\n');
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(tsv);
    } else {
      const ta = document.createElement('textarea');
      ta.value = tsv;
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      if (!document.execCommand('copy')) throw new Error('copy failed');
      ta.remove();
    }
    alert('S-P表データをクリップボードにコピーしました！\nExcelにそのまま貼り付け（Ctrl+V）できます。');
  } catch (e) {
    alert('自動コピーに失敗しました。');
  }
}

// S-P表 A4横印刷プレビュー
function openSpTablePrintPreview() {
  const tableEl = document.querySelector('.sp-matrix');
  if (!tableEl || !hasStudentNames) {
    alert('印刷するS-P表データがありません。');
    return;
  }
  const surveyTitle = getSurveyTitle();
  const generatedAt = getPrintGeneratedAt();
  const targetGroup = document.getElementById('spGroupSelect')?.value || '__all__';
  const groupLabel = targetGroup === '__all__' ? '学校全体（学年全体）' : formatGroupLabel(targetGroup);

  const html = `<!DOCTYPE html><html lang="ja"><head><meta charset="UTF-8"><title>${escapeHtml(surveyTitle)} ${escapeHtml(groupLabel)} S-P表</title>
  <style>
    @page { size: A4 landscape; margin: 8mm; }
    * { box-sizing: border-box; }
    html, body { background: #fff; margin: 0; padding: 0; color: #2c3e50; font-family: sans-serif; }
    .print-toolbar { position: sticky; top: 0; background: #fff; border-bottom: 1px solid #ddd; padding: 8px; text-align: right; z-index: 100; }
    .print-toolbar button { background: #2c3e50; color: #fff; border: none; border-radius: 6px; padding: 8px 14px; font-weight: bold; cursor: pointer; }
    .print-header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #2c3e50; padding-bottom: 6px; margin-bottom: 10px; }
    .print-title { font-size: 19px; font-weight: bold; }
    .print-sub { font-size: 11px; color: #666; margin-top: 3px; }
    .print-meta { font-size: 10px; color: #666; text-align: right; }
    .sp-matrix { border-collapse: collapse; font-size: 9px; width: 100%; text-align: center; }
    .sp-matrix th, .sp-matrix td { padding: 2px 3px; border: 1px solid #94a3b8; }
    .sp-matrix thead th { background: #e2e8f0; font-weight: bold; }
    .sp-matrix .sticky-col { text-align: left; }
    .sp-matrix .student-name-btn { background: none; border: none; padding: 0; font-size: 9px; font-weight: bold; color: #1e293b; text-decoration: none; }
    .sp-cell.correct { background: #f0fdf4; color: #166534; font-weight: bold; }
    .sp-cell.incorrect { background: #fef2f2; color: #991b1b; font-weight: bold; }
    .sp-cell.blank { background: #f1f5f9; color: #64748b; }
    .sp-matrix td.s-right { border-right: 2px solid #2563eb !important; }
    .sp-matrix td.s-bottom { border-bottom: 2.5px solid #2563eb !important; }
    .sp-matrix td.p-bottom { border-bottom: 2px dashed #dc2626 !important; }
    .sp-matrix td.p-right { border-right: 2px dashed #dc2626 !important; }
    .caution-badge.warn { color: #b91c1c; font-weight: bold; }
    @media print { .print-toolbar { display: none !important; } }
  </style></head><body>
  <div class="print-toolbar"><button onclick="window.print()">印刷する</button></div>
  <div style="padding: 6px;">
    <div class="print-header">
      <div>
        <div class="print-title">${escapeHtml(surveyTitle)} S-P表</div>
        <div class="print-sub">${escapeHtml(groupLabel)} / A4横印刷プレビュー</div>
      </div>
      <div class="print-meta">生成日時：${generatedAt}</div>
    </div>
    <table class="sp-matrix">
      ${tableEl.innerHTML}
    </table>
  </div></body></html>`;

  const w = window.open('', '_blank');
  if (!w) { alert('ポップアップがブロックされました。'); return; }
  w.document.open();
  w.document.write(html);
  w.document.close();
}