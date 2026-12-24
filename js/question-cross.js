/* =========================================================
   質問調査用 クロス分析（STEP 3〜5：追加教科CSV〜相関・グラフ）
   ========================================================= */

// =========================================================
// STEP 3: additional subject CSV loading and two-stage subject validation
// =========================================================
let additionalSubjectCsvFiles = [];

function setOptionalStatusMessage(message) {
  const el = document.getElementById('subjectCsvStatus');
  if (el) el.textContent = message || '';
}

function normalizeSubjectToken(v) {
  return String(v == null ? '' : v)
    .normalize('NFKC')
    .replace(/[\s_\-‐‑‒–—―・･（）()【】\[\]]/g, '')
    .toLowerCase();
}

function getSubjectCandidates() {
  return Object.values(subjectMasters || {}).filter(x => x && x.loaded).map(x => {
    const keys = new Set();
    (x.items || []).filter(i => i.enabled).forEach(i => {
      [i.csvItemKey, i.questionId, i.displayName].forEach(v => {
        const n = normalizeSubjectToken(v);
        if (n) keys.add(n);
      });
    });
    return {
      id: x.id,
      index: x.index,
      displayName: x.displayName || ('教科' + x.index),
      csvDisplayName: x.csvDisplayName || x.displayName || '',
      keys
    };
  });
}

function subjectFromFileName(fileName, candidates) {
  const n = normalizeSubjectToken(fileName);
  const hit = candidates.filter(c => [c.displayName, c.csvDisplayName].some(v => {
    const t = normalizeSubjectToken(v);
    return t && n.includes(t);
  }));
  return hit.length === 1 ? hit[0] : null;
}

function subjectFromHeaders(headers, candidates) {
  const hs = (headers || []).map(normalizeSubjectToken).filter(Boolean);
  const scored = candidates.map(c => {
    let count = 0;
    const matched = [];
    c.keys.forEach(k => {
      if (hs.some(h => h === k || h.includes(k) || k.includes(h))) {
        count++;
        matched.push(k);
      }
    });
    return { subject: c, count, matched };
  }).sort((a, b) => b.count - a.count);

  if (!scored.length || scored[0].count === 0) {
    return { subject: null, count: 0, tie: false, scores: scored };
  }
  const tie = scored.length > 1 && scored[1].count === scored[0].count;
  return { subject: tie ? null : scored[0].subject, count: scored[0].count, tie, scores: scored };
}

function renderAdditionalSubjectCsvStatus() {
  const list = document.getElementById('subjectCsvLoadList');
  const status = document.getElementById('subjectCsvStatus');
  const clear = document.getElementById('clearSubjectCsvButton');
  const zone = document.getElementById('crossSubjectStep3');
  if (!list || !status) return;

  const item = additionalSubjectCsvFiles[0] || null;
  if (clear) clear.disabled = !item;
  if (zone) {
    zone.classList.toggle('drop-enabled', !!isMasterLoaded);
    zone.classList.toggle('option-loaded', !!(item && item.ok));
    zone.classList.toggle('option-error', !!(item && !item.ok));
  }
  if (!item) {
    list.innerHTML = '';
    status.textContent = isMasterLoaded ? '任意・未読み込み：CまたはDの教科CSVをここへドロップ、または下から選択してください。' : '';
    return;
  }
  status.textContent = item.ok ? '読み込み完了' : '読み込みエラー';
  list.innerHTML = `<div class="subject-load-item ${item.ok ? 'ok' : 'error'}"><div class="subject-load-title">${escapeHtml(item.fileName)}　${item.ok ? '✓ ' + escapeHtml(item.subject.displayName) : '読み込み対象外'}</div><div class="subject-load-detail">${escapeHtml(item.message)}${item.ok ? `<br>行数：${item.rowCount.toLocaleString()} / マスタ一致項目：${item.matchCount}` : ''}</div></div>`;
}

function processAdditionalSubjectCsv(file) {
  return new Promise(resolve => {
    if (!file || !/\.csv$/i.test(file.name)) {
      resolve({ ok: false, fileName: file ? file.name : '', message: 'CSVファイルではありません。' });
      return;
    }
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: r => {
        try {
          const candidates = getSubjectCandidates();
          if (!candidates.length) {
            throw new Error('問題マスタ_教科1・教科2を確認できません。先に共通マスタExcelを読み込んでください。');
          }
          const headers = (r.meta && r.meta.fields) || Object.keys((r.data && r.data[0]) || {});
          const byName = subjectFromFileName(file.name, candidates);
          const byHeader = subjectFromHeaders(headers, candidates);
          if (byHeader.tie) throw new Error('問題アイテム名の一致数が同数となり、教科を一意に判定できません。');
          if (!byHeader.subject) throw new Error('問題マスタの問題アイテム名と一致するCSV列を確認できません。');
          if (byName && byName.id !== byHeader.subject.id) {
            throw new Error(`ファイル名では「${byName.displayName}」、問題アイテム名では「${byHeader.subject.displayName}」と判定されました。判定が一致しないため読み込みを中止しました。`);
          }
          if (additionalSubjectCsvFiles.some(x => x.ok && x.subject.id === byHeader.subject.id)) {
            throw new Error(`「${byHeader.subject.displayName}」のCSVはすでに追加されています。`);
          }
          resolve({
            ok: true,
            fileName: file.name,
            file,
            subject: byHeader.subject,
            rowCount: (r.data || []).length,
            headers,
            rows: r.data || [],
            matchCount: byHeader.count,
            message: byName ? 'ファイル名と問題アイテム名の判定が一致しました。' : 'ファイル名では判定できなかったため、問題アイテム名の一致により教科を判定しました。'
          });
        } catch (e) {
          resolve({ ok: false, fileName: file.name, message: e.message || String(e) });
        }
      },
      error: e => resolve({
        ok: false,
        fileName: file.name,
        message: 'CSVの解析に失敗しました。 ' + (e && e.message ? e.message : '')
      })
    });
  });
}

async function handleAdditionalSubjectCsvFiles(files) {
  const file = [...(files || [])][0];
  if (!file) return;
  if (typeof guardDemoModeBeforeFileLoad === 'function' && !guardDemoModeBeforeFileLoad('subjectCsv', file)) return;
  additionalSubjectCsvFiles = [];
  subjectCrossData = [];
  subjectJoinStats = null;
  renderSubjectJoinSummary();
  const zone = document.getElementById('crossSubjectStep3');
  const status = document.getElementById('subjectCsvStatus');
  if (zone) {
    zone.classList.remove('option-loaded', 'option-error');
    zone.classList.add('option-loading');
    zone.setAttribute('aria-busy', 'true');
  }
  if (status) status.textContent = '読み込み中';
  const result = await processAdditionalSubjectCsv(file);
  additionalSubjectCsvFiles = [result];
  if (zone) {
    zone.classList.remove('option-loading');
    zone.removeAttribute('aria-busy');
  }
  renderAdditionalSubjectCsvStatus();
  buildSubjectCrossData();
  updateCrossTabAvailability();
}

function enableAdditionalSubjectCsvInput() {
  const input = document.getElementById('subjectCsvFiles');
  if (input) input.disabled = !isMasterLoaded;
  renderAdditionalSubjectCsvStatus();
}

// =========================================================
// STEP 4: join final-attempt survey rows and subject rows, then calculate score rates.
// =========================================================
const STEP4_JOIN_KEY = '調査用児童生徒番号_調査用児童生徒番号';
const STEP4_FINAL_FLAG = '最終回受検フラグ';
let subjectCrossData = [];
let subjectJoinStats = null;

function step4Text(v) {
  return cleanText(v);
}

function step4Cell(row, name) {
  if (!row) return '';
  if (Object.prototype.hasOwnProperty.call(row, name)) return row[name];
  const target = normalizeHeaderText(name);
  const key = Object.keys(row).find(k => normalizeHeaderText(k) === target);
  return key ? row[key] : '';
}

function step4IsFinal(row) {
  return flagOn(step4Cell(row, STEP4_FINAL_FLAG), false);
}

function step4FindCorrectnessHeader(headers, item) {
  const key = normalizeHeaderText(item.csvItemKey || item.questionId || item.displayName || '');
  if (!key) return '';
  const hits = (headers || []).filter(h => {
    const n = normalizeHeaderText(h);
    return n.includes(key) && n.includes('正誤');
  });
  return hits.length === 1 ? hits[0] : '';
}

function renderSubjectJoinSummary() {
  const el = document.getElementById('subjectJoinSummary');
  const details = document.getElementById('optionCheckDetails');
  const examples = document.getElementById('optionCheckKeyExamples');
  if (!el) return;
  if (!subjectJoinStats) {
    el.className = 'subject-join-summary';
    el.innerHTML = '';
    if (details) details.classList.remove('show');
    if (examples) examples.textContent = '';
    return;
  }
  const x = subjectJoinStats;
  el.className = 'subject-join-summary show' + (x.blocked ? ' error' : '');
  el.innerHTML = `<div class="subject-join-title">結合・得点計算の確認</div><div class="subject-join-grid"><div>判定教科：<strong>${escapeHtml(x.subjectName)}</strong></div><div>教科CSV総行数：<strong>${x.rawRows.toLocaleString()}</strong></div><div>質問調査の最終回対象：<strong>${x.surveyRows.toLocaleString()}</strong></div><div>教科CSVの最終回対象：<strong>${x.subjectFinalRows.toLocaleString()}</strong></div><div>結合成功：<strong>${x.joined.toLocaleString()}</strong></div><div>得点計算成功：<strong>${x.scored.toLocaleString()}</strong></div><div>質問調査側のみ：<strong>${x.surveyOnly.toLocaleString()}</strong></div><div>教科CSV側のみ：<strong>${x.subjectOnly.toLocaleString()}</strong></div><div>使用問題数：<strong>${x.questionCount.toLocaleString()}</strong></div><div>満点：<strong>${x.maxScore}</strong></div><div>正誤欄の空欄：<strong>${x.blankCorrectness.toLocaleString()}</strong></div><div>重複キー：<strong>${x.duplicateKeys.toLocaleString()}</strong></div></div>${x.warning ? `<div class="subject-join-warning">${escapeHtml(x.warning)}</div>` : ''}${x.error ? `<div class="subject-join-error">${escapeHtml(x.error)}</div>` : ''}`;
  const keys = [
    ...(x.surveyOnlyKeys || []).slice(0, 10).map(k => '質問調査側のみ：' + k),
    ...(x.subjectOnlyKeys || []).slice(0, 10).map(k => '教科CSV側のみ：' + k),
    ...(x.duplicateKeyExamples || []).slice(0, 10).map(k => '重複キー：' + k)
  ];
  if (details) details.classList.toggle('show', keys.length > 0);
  if (examples) examples.textContent = keys.join('\n');
}

function buildSubjectCrossData() {
  subjectCrossData = [];
  subjectJoinStats = null;
  const item = additionalSubjectCsvFiles[0];
  if (!item || !item.ok || !isCsvLoaded) {
    renderSubjectJoinSummary();
    if (typeof renderStudentRowExport === 'function') renderStudentRowExport();
    setTimeout(() => {
      populateStep5Questions();
      renderStep5Aggregation();
    }, 0);
    return;
  }
  try {
    const subjectMaster = subjectMasters[item.subject.id];
    if (!subjectMaster || !subjectMaster.loaded) throw new Error('判定された教科の問題マスタを確認できません。');
    const rows = item.rows || [];
    const headers = item.headers || [];
    if (!headers.some(h => normalizeHeaderText(h) === normalizeHeaderText(STEP4_JOIN_KEY))) {
      throw new Error(`教科CSVに結合キー「${STEP4_JOIN_KEY}」がありません。`);
    }
    if (!headers.some(h => normalizeHeaderText(h) === normalizeHeaderText(STEP4_FINAL_FLAG))) {
      throw new Error(`教科CSVに「${STEP4_FINAL_FLAG}」がありません。`);
    }
    const selected = rows.filter(step4IsFinal);
    const map = new Map();
    const empty = [];
    selected.forEach(r => {
      const id = step4Text(step4Cell(r, STEP4_JOIN_KEY));
      if (!id) {
        empty.push(r);
        return;
      }
      if (!map.has(id)) map.set(id, []);
      map.get(id).push(r);
    });
    const duplicates = [...map.entries()].filter(([, v]) => v.length > 1);
    if (duplicates.length) {
      throw new Error(`教科CSVの最終回対象に重複した結合キーが${duplicates.length}件あります。処理を停止しました。例：${duplicates.slice(0, 5).map(([k]) => k).join('、')}`);
    }
    const questions = (subjectMaster.items || []).filter(q => q.enabled).map(q => ({
      ...q,
      correctHeader: step4FindCorrectnessHeader(headers, q)
    }));
    const usable = questions.filter(q => q.correctHeader && Number(q.maxScore) > 0);
    const missing = questions.filter(q => !q.correctHeader);
    const maxScore = usable.reduce((a, q) => a + Number(q.maxScore || 0), 0);
    if (!usable.length || maxScore <= 0) {
      throw new Error('問題マスタと一致する「正誤」列、または有効な配点を確認できません。');
    }

    const surveyMap = new Map((analysisRows || []).map(x => [step4Text(step4Cell(x.raw, STEP4_JOIN_KEY) || x.answerId), x]).filter(([k]) => k));
    let blank = 0;
    let scored = 0;
    for (const [id, survey] of surveyMap) {
      const arr = map.get(id);
      if (!arr) continue;
      const row = arr[0];
      let score = 0;
      usable.forEach(q => {
        const mark = step4Text(step4Cell(row, q.correctHeader));
        if (mark === '正') score += Number(q.maxScore || 0);
        else if (mark === '') blank++;
      });
      const rate = maxScore ? score / maxScore * 100 : null;
      subjectCrossData.push({
        id,
        survey,
        subjectRow: row,
        score,
        maxScore,
        scoreRate: rate,
        subjectId: item.subject.id,
        subjectName: item.subject.displayName
      });
      if (rate !== null) scored++;
    }
    const joined = subjectCrossData.length;
    const subjectOnlyKeyList = [...map.keys()].filter(k => !surveyMap.has(k));
    const subjectOnly = subjectOnlyKeyList.length;
    const surveyOnlyKeyList = [...surveyMap.keys()].filter(k => !map.has(k));
    subjectJoinStats = {
      subjectName: item.subject.displayName,
      rawRows: rows.length,
      surveyRows: surveyMap.size,
      subjectFinalRows: selected.length,
      joined,
      scored,
      surveyOnly: surveyMap.size - joined,
      subjectOnly,
      surveyOnlyKeys: surveyOnlyKeyList,
      subjectOnlyKeys: subjectOnlyKeyList,
      duplicateKeyExamples: [],
      duplicateKeys: 0,
      questionCount: usable.length,
      maxScore,
      blankCorrectness: blank,
      blocked: false,
      warning: [
        empty.length ? `教科CSVの最終回対象に結合キー空欄が${empty.length}行あります。` : '',
        missing.length ? `正誤列を特定できない問題が${missing.length}問あり、満点計算から除外しました。` : '',
        blank ? `正誤欄の空欄は0点として計算しました。` : ''
      ].filter(Boolean).join(' '),
      error: ''
    };
    renderSubjectJoinSummary();
    updateCrossTabAvailability();
  } catch (e) {
    subjectCrossData = [];
    subjectJoinStats = {
      subjectName: item.subject && item.subject.displayName || '',
      rawRows: (item.rows || []).length,
      surveyRows: (analysisRows || []).length,
      subjectFinalRows: 0,
      joined: 0,
      scored: 0,
      surveyOnly: 0,
      subjectOnly: 0,
      duplicateKeyExamples: [],
      surveyOnlyKeys: [],
      subjectOnlyKeys: [],
      duplicateKeys: /重複/.test(e.message) ? 1 : 0,
      questionCount: 0,
      maxScore: 0,
      blankCorrectness: 0,
      blocked: true,
      warning: '',
      error: e.message || String(e)
    };
    renderSubjectJoinSummary();
    updateCrossTabAvailability();
  }
  if (typeof renderStudentRowExport === 'function') renderStudentRowExport();
  setTimeout(() => {
    populateStep5Questions();
    renderStep5Aggregation();
  }, 0);
}

// =========================================================
// STEP 5: aggregate subject score rates by questionnaire response.
// =========================================================
let step5QuestionStats = null;

function step5EligibleQuestions() {
  return (questionItems || [])
    .filter(q => q && q.csvItemKey && q.questionItemType !== '自由記述')
    .sort((a, b) => (a.order || 9999) - (b.order || 9999) || String(a.questionId).localeCompare(String(b.questionId), 'ja', { numeric: true }));
}

function step5QuestionLabel(q) {
  const prompt = getQuestionPrompt(q.questionId);
  return `${q.questionId}　${prompt || q.displayName || q.questionId}`;
}

function populateStep5Questions() {
  const sel = document.getElementById('step5QuestionSelect');
  if (!sel) return;
  const keep = sel.value;
  sel.innerHTML = '<option value="">質問を選択してください</option>' +
    step5EligibleQuestions().map(q => `<option value="${escapeHtml(q.questionId)}">${escapeHtml(step5QuestionLabel(q))}</option>`).join('');
  if (keep && step5EligibleQuestions().some(q => q.questionId === keep)) sel.value = keep;
  else sel.value = '';
  renderStep5Aggregation();
}

function step5LeadingScore(label) {
  const t = String(label ?? '').trim().replace(/[０-９]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xFEE0));
  const m = t.match(/^(\d+)/);
  return m ? Number(m[1]) : null;
}

function step5AverageRanks(values) {
  const indexed = values.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const ranks = Array(values.length);
  let p = 0;
  while (p < indexed.length) {
    let q = p + 1;
    while (q < indexed.length && indexed[q].v === indexed[p].v) q++;
    const rank = ((p + 1) + q) / 2;
    for (let k = p; k < q; k++) ranks[indexed[k].i] = rank;
    p = q;
  }
  return ranks;
}

function step5Pearson(xs, ys) {
  const n = xs.length;
  if (n < 2) return null;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i++) {
    const a = xs[i] - mx;
    const b = ys[i] - my;
    num += a * b;
    dx += a * a;
    dy += b * b;
  }
  return dx > 0 && dy > 0 ? num / Math.sqrt(dx * dy) : null;
}

function step5Spearman(pairs) {
  if (pairs.length < 2) {
    return { value: null, reason: '相関計算の対象者が2名未満です。' };
  }
  const xs = pairs.map(p => p.score);
  const ys = pairs.map(p => p.rate);
  if (new Set(xs).size < 2) {
    return { value: null, reason: '回答スコアにばらつきがないため計算できません。' };
  }
  if (new Set(ys).size < 2) {
    return { value: null, reason: '教科正答率にばらつきがないため計算できません。' };
  }
  return { value: step5Pearson(step5AverageRanks(xs), step5AverageRanks(ys)), reason: '' };
}

function buildStep5Aggregation(qid, surveyRows = analysisRows, crossRows = subjectCrossData) {
  const q = questionItemMap[qid];
  if (!q) return null;
  const groups = new Map();
  let unansweredAll = 0;
  let unansweredJoined = 0;
  const answerCounts = new Map();
  const answerScores = [];

  (surveyRows || []).forEach(x => {
    const v = cleanText(getQuestionAnswer(x.raw, q));
    if (v) {
      answerCounts.set(v, (answerCounts.get(v) || 0) + 1);
      const display = getQuestionChoiceDisplay(q.questionId, v) || v;
      const ansScore = step5LeadingScore(display);
      if (ansScore !== null && Number.isFinite(ansScore)) {
        answerScores.push(ansScore);
      }
    } else {
      unansweredAll++;
    }
  });

  const correlationPairs = [];
  let correlationNoAnswer = 0;
  let correlationNoScore = 0;
  let correlationNoRate = 0;
  const validRates = [];

  (crossRows || []).forEach(x => {
    const rawRate = Number(x.scoreRate);
    if (Number.isFinite(rawRate)) validRates.push(rawRate);

    const v = cleanText(getQuestionAnswer(x.survey.raw, q));
    if (!v) {
      unansweredJoined++;
      correlationNoAnswer++;
      return;
    }
    if (!groups.has(v)) groups.set(v, { value: v, joined: 0, sum: 0 });
    const g = groups.get(v);
    g.joined++;
    g.sum += Number(x.scoreRate || 0);
    const display = getQuestionChoiceDisplay(q.questionId, v) || v;
    const answerScore = step5LeadingScore(display);
    if (answerScore === null || !Number.isFinite(answerScore)) {
      correlationNoScore++;
      return;
    }
    if (!Number.isFinite(rawRate)) {
      correlationNoRate++;
      return;
    }
    correlationPairs.push({ score: answerScore, rate: rawRate });
  });

  const values = sortChoicesForQuestion(q.questionId, [...answerCounts.keys()]);
  const rows = values.map(v => {
    const g = groups.get(v) || { joined: 0, sum: 0 };
    return {
      value: v,
      label: getQuestionChoiceDisplay(q.questionId, v) || ('回答' + v),
      respondents: answerCounts.get(v) || 0,
      joined: g.joined,
      excluded: (answerCounts.get(v) || 0) - g.joined,
      average: g.joined ? g.sum / g.joined : null
    };
  });

  const correlation = step5Spearman(correlationPairs);
  const avgScoreRate = validRates.length
    ? validRates.reduce((a, b) => a + b, 0) / validRates.length
    : null;
  const avgAnswerScore = answerScores.length
    ? answerScores.reduce((a, b) => a + b, 0) / answerScores.length
    : null;

  return {
    question: q,
    prompt: getQuestionPrompt(q.questionId) || q.displayName || q.questionId,
    subjectName: subjectJoinStats?.subjectName || (crossRows && crossRows[0]?.subjectName) || subjectCrossData[0]?.subjectName || '',
    rows,
    unansweredAll,
    unansweredJoined,
    totalSurvey: (surveyRows || []).length,
    totalJoined: (crossRows || []).length,
    avgScoreRate,
    avgAnswerScore,
    validAnswerScoreCount: answerScores.length,
    correlation: {
      ...correlation,
      n: correlationPairs.length,
      excluded: correlationNoAnswer + correlationNoScore + correlationNoRate,
      noAnswer: correlationNoAnswer,
      noScore: correlationNoScore,
      noRate: correlationNoRate
    }
  };
}

function getStep5GroupKey(st, unit) {
  if (!st) return '';
  if (unit === 'office') return cleanText(st.office) || '未設定';
  if (unit === 'municipality') return cleanText(st.municipality) || '未設定';
  return cleanText(st.schoolName || st.schoolCode) || '未設定';
}

function getStep5BreakdownFilterOptions(unit) {
  const rows = subjectCrossData || [];
  const opts = [{ value: '', label: 'すべて' }];
  if (unit === 'office') return opts;

  const offices = [...new Set(rows.map(x => cleanText(x.survey?.office)).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, 'ja', { numeric: true }));
  offices.forEach(o => opts.push({ value: 'office::' + o, label: '教育事務所：' + o }));

  if (unit === 'school') {
    const munis = [...new Set(rows.map(x => cleanText(x.survey?.municipality)).filter(Boolean))]
      .sort((a, b) => a.localeCompare(b, 'ja', { numeric: true }));
    munis.forEach(m => opts.push({ value: 'muni::' + m, label: '市町村：' + m }));
  }
  return opts;
}

function buildStep5GroupBreakdown(qid, unit = 'school', parentFilter = '', sortBy = 'scoreRateDesc') {
  const q = questionItemMap[qid];
  if (!q || !(subjectCrossData || []).length) return null;

  const filterMatches = st => {
    if (!parentFilter) return true;
    if (parentFilter.startsWith('office::')) {
      return cleanText(st.office) === parentFilter.slice('office::'.length);
    }
    if (parentFilter.startsWith('muni::')) {
      return cleanText(st.municipality) === parentFilter.slice('muni::'.length);
    }
    return true;
  };

  const surveyByGroup = new Map();
  (analysisRows || []).forEach(st => {
    if (!filterMatches(st)) return;
    const key = getStep5GroupKey(st, unit);
    if (!surveyByGroup.has(key)) surveyByGroup.set(key, []);
    surveyByGroup.get(key).push(st);
  });

  const crossByGroup = new Map();
  (subjectCrossData || []).forEach(x => {
    const st = x.survey || {};
    if (!filterMatches(st)) return;
    const key = getStep5GroupKey(st, unit);
    if (!crossByGroup.has(key)) crossByGroup.set(key, []);
    crossByGroup.get(key).push(x);
  });

  const keys = [...crossByGroup.keys()];
  const items = keys.map(key => {
    const sRows = surveyByGroup.get(key) || [];
    const cRows = crossByGroup.get(key) || [];
    const agg = buildStep5Aggregation(qid, sRows, cRows);
    const first = cRows[0]?.survey || sRows[0] || {};
    const office = cleanText(first.office);
    const municipality = cleanText(first.municipality);
    const corr = agg?.correlation || { value: null, n: 0, reason: '' };
    const notes = [];
    if (cRows.length < 15) notes.push('少人数(N<15)');
    if (corr.value === null && corr.reason) notes.push(corr.reason);

    return {
      key,
      name: key,
      office,
      municipality,
      belonging: unit === 'office'
        ? '-'
        : unit === 'municipality'
          ? (office || '-')
          : ([office, municipality].filter(Boolean).join(' / ') || '-'),
      totalSurvey: sRows.length,
      totalJoined: cRows.length,
      avgScoreRate: agg ? agg.avgScoreRate : null,
      avgAnswerScore: agg ? agg.avgAnswerScore : null,
      corrValue: corr.value,
      corrN: corr.n || 0,
      corrReason: corr.reason || '',
      noteText: notes.join(' / ')
    };
  });

  items.sort((a, b) => {
    if (sortBy === 'corrDesc') {
      const av = a.corrValue ?? -999;
      const bv = b.corrValue ?? -999;
      if (bv !== av) return bv - av;
    } else if (sortBy === 'corrAbsDesc') {
      const av = a.corrValue === null ? -1 : Math.abs(a.corrValue);
      const bv = b.corrValue === null ? -1 : Math.abs(b.corrValue);
      if (bv !== av) return bv - av;
    } else if (sortBy === 'answerAvgDesc') {
      const av = a.avgAnswerScore ?? -999;
      const bv = b.avgAnswerScore ?? -999;
      if (bv !== av) return bv - av;
    } else if (sortBy === 'nameAsc') {
      return String(a.name).localeCompare(String(b.name), 'ja', { numeric: true });
    } else {
      const av = a.avgScoreRate ?? -999;
      const bv = b.avgScoreRate ?? -999;
      if (bv !== av) return bv - av;
    }
    return String(a.name).localeCompare(String(b.name), 'ja', { numeric: true });
  });

  return {
    question: q,
    prompt: getQuestionPrompt(q.questionId) || q.displayName || q.questionId,
    subjectName: subjectJoinStats?.subjectName || subjectCrossData[0]?.subjectName || '',
    unit,
    parentFilter,
    sortBy,
    items
  };
}

const step5PercentLabel = {
  id: 'step5PercentLabel',
  afterDatasetsDraw(chart) {
    const { ctx } = chart;
    chart.data.datasets.forEach((ds, di) => {
      const meta = chart.getDatasetMeta(di);
      if (meta.hidden) return;
      meta.data.forEach((bar, i) => {
        const v = Number(ds.data[i]);
        if (!Number.isFinite(v)) return;
        ctx.save();
        ctx.fillStyle = '#3f3260';
        ctx.font = 'bold 12px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(v.toFixed(1) + '%', bar.x, bar.y - 5);
        ctx.restore();
      });
    });
  }
};

function step5WrapAxisLabel(text, maxChars = 12, maxLines = 3) {
  const source = String(text || '').trim();
  if (!source) return [''];
  const lines = [];
  let rest = source;
  while (rest.length && lines.length < maxLines) {
    if (rest.length <= maxChars) {
      lines.push(rest);
      rest = '';
      break;
    }
    let cut = maxChars;
    const chunk = rest.slice(0, maxChars + 1);
    const spaces = ['　', ' '];
    for (const sp of spaces) {
      const at = chunk.lastIndexOf(sp);
      if (at >= 4) cut = Math.min(cut, at);
    }
    lines.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest && lines.length) {
    const last = lines.length - 1;
    lines[last] = (lines[last].slice(0, Math.max(1, maxChars - 1)) + '…');
  }
  return lines;
}

function resetStep5Chart() {
  if (charts.step5AnswerScoreChart) {
    charts.step5AnswerScoreChart.destroy();
    charts.step5AnswerScoreChart = null;
  }
  const box = document.getElementById('step5ChartBox');
  const empty = document.getElementById('step5ChartEmpty');
  const scroller = document.getElementById('step5ChartScroller');
  if (box) box.hidden = true;
  if (empty) empty.hidden = true;
  if (scroller) scroller.hidden = false;
}

function drawStep5AnswerScoreChart(x) {
  const box = document.getElementById('step5ChartBox');
  const empty = document.getElementById('step5ChartEmpty');
  const scroller = document.getElementById('step5ChartScroller');
  const wrap = document.getElementById('step5ChartCanvasWrap');
  const canvas = document.getElementById('step5AnswerScoreChart');
  if (!box || !empty || !scroller || !wrap || !canvas) return;

  if (charts.step5AnswerScoreChart) {
    charts.step5AnswerScoreChart.destroy();
    charts.step5AnswerScoreChart = null;
  }
  box.hidden = false;
  const rows = (x.rows || []).filter(r => Number.isFinite(r.average)).slice().sort((a, b) => {
    const av = step5LeadingScore(a.label);
    const bv = step5LeadingScore(b.label);
    if (av !== null && bv !== null && av !== bv) return av - bv;
    if (av !== null && bv === null) return -1;
    if (av === null && bv !== null) return 1;
    return 0;
  });
  if (!rows.length || typeof Chart === 'undefined') {
    scroller.hidden = true;
    empty.hidden = false;
    return;
  }
  empty.hidden = true;
  scroller.hidden = false;
  wrap.style.minWidth = Math.max(640, rows.length * 150) + 'px';
  const fullLabels = rows.map(r => r.label);
  const axisLabels = fullLabels.map(v => step5WrapAxisLabel(v));

  charts.step5AnswerScoreChart = new Chart(canvas.getContext('2d'), {
    type: 'bar',
    data: {
      labels: axisLabels,
      datasets: [{
        label: x.subjectName + ' 平均正答率（％）',
        data: rows.map(r => Number(r.average.toFixed(1))),
        backgroundColor: 'rgba(111,75,184,.72)',
        borderColor: '#6f4bb8',
        borderWidth: 1.5,
        borderRadius: 5,
        maxBarThickness: 92
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      layout: { padding: { top: 24, right: 16, left: 8, bottom: 4 } },
      plugins: {
        legend: { display: false },
        title: {
          display: true,
          text: '回答項目別　' + x.subjectName + 'の平均正答率',
          color: '#342650',
          font: { size: 16, weight: 'bold' },
          padding: { bottom: 14 }
        },
        tooltip: {
          callbacks: {
            title(items) {
              const i = items && items.length ? items[0].dataIndex : 0;
              return fullLabels[i] || '';
            },
            label(ctx) {
              const r = rows[ctx.dataIndex];
              return [
                '平均正答率：' + r.average.toFixed(1) + '%',
                '質問回答者数：' + r.respondents.toLocaleString() + '名',
                '正答率計算対象：' + r.joined.toLocaleString() + '名',
                '対象外：' + r.excluded.toLocaleString() + '名'
              ];
            }
          }
        }
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { autoSkip: false, maxRotation: 0, minRotation: 0, color: '#473d59', font: { size: 11 } }
        },
        y: {
          beginAtZero: true,
          min: 0,
          max: 100,
          ticks: { stepSize: 10, callback: v => v + '%' },
          title: { display: true, text: '平均正答率（％）' },
          grid: { color: 'rgba(80,65,110,.12)' }
        }
      }
    },
    plugins: [step5PercentLabel]
  });
}

function populateStep5BreakdownFilterSelect() {
  const unitSel = document.getElementById('step5BreakdownUnitSelect');
  const filterSel = document.getElementById('step5BreakdownFilterSelect');
  if (!unitSel || !filterSel) return;

  const unit = unitSel.value || 'school';
  const prev = filterSel.value || '';
  const opts = getStep5BreakdownFilterOptions(unit);

  filterSel.innerHTML = opts.map(o =>
    `<option value="${escapeHtml(o.value)}">${escapeHtml(o.label)}</option>`
  ).join('');
  filterSel.disabled = unit === 'office' || opts.length <= 1;
  filterSel.value = opts.some(o => o.value === prev) ? prev : '';
}

function makeStep5BreakdownExportText(data) {
  if (!data || !data.items || !data.items.length) return '';
  const unitLabel = data.unit === 'office' ? '教育事務所' : data.unit === 'municipality' ? '市町村教育委員会' : '学校';
  const headers = [
    '問題番号',
    '質問',
    '集計単位',
    '所属（地域・市町村）',
    '対象名',
    '結合対象(N)',
    '教科平均正答率(%)',
    '質問平均スコア',
    '相関対象(n)',
    '相関係数(ρ)',
    '備考'
  ];
  const rows = data.items.map(item => [
    data.question.questionId || '',
    data.prompt || '',
    unitLabel,
    item.belonging || '-',
    item.name || '',
    String(item.totalJoined || 0),
    item.avgScoreRate === null ? '' : item.avgScoreRate.toFixed(1),
    item.avgAnswerScore === null ? '' : item.avgAnswerScore.toFixed(2),
    String(item.corrN || 0),
    item.corrValue === null ? '計算不可' : item.corrValue.toFixed(2),
    item.noteText || ''
  ]);
  const tab = String.fromCharCode(9);
  const nl = String.fromCharCode(10);
  return [headers, ...rows].map(r => r.join(tab)).join(nl);
}

function renderStep5Breakdown() {
  const panel = document.getElementById('step5GroupBreakdownPanel');
  if (!panel || !isAdminRole()) return;

  const qSel = document.getElementById('step5QuestionSelect');
  const unitSel = document.getElementById('step5BreakdownUnitSelect');
  const filterSel = document.getElementById('step5BreakdownFilterSelect');
  const sortSel = document.getElementById('step5BreakdownSortSelect');
  const summaryEl = document.getElementById('step5BreakdownSummary');
  const headEl = document.getElementById('step5BreakdownHead');
  const bodyEl = document.getElementById('step5BreakdownBody');
  const textEl = document.getElementById('step5BreakdownExportText');
  const copyBtn = document.getElementById('copyStep5BreakdownButton');
  const copyStatus = document.getElementById('step5BreakdownCopyStatus');

  const qid = qSel ? qSel.value : '';
  if (!isCsvLoaded || !subjectCrossData.length || !qid) {
    panel.hidden = true;
    if (summaryEl) summaryEl.innerHTML = '';
    if (bodyEl) bodyEl.innerHTML = '<tr><td colspan="8">質問項目を選択すると表示されます。</td></tr>';
    if (textEl) textEl.value = '';
    if (copyBtn) copyBtn.disabled = true;
    if (copyStatus) copyStatus.textContent = '';
    return;
  }

  populateStep5BreakdownFilterSelect();
  const unit = unitSel ? unitSel.value : 'school';
  const filter = filterSel ? filterSel.value : '';
  const sortBy = sortSel ? sortSel.value : 'scoreRateDesc';
  const data = buildStep5GroupBreakdown(qid, unit, filter, sortBy);

  if (!data) {
    panel.hidden = true;
    return;
  }
  panel.hidden = false;

  const validCorrCount = data.items.filter(x => x.corrValue !== null).length;
  const smallCount = data.items.filter(x => x.totalJoined < 15).length;
  const unitLabel = unit === 'office' ? '教育事務所' : unit === 'municipality' ? '市町村教育委員会' : '学校';

  if (summaryEl) {
    summaryEl.innerHTML =
      `<span class="cross-meta-pill">${escapeHtml(unitLabel)}数：${data.items.length}件</span>` +
      `<span class="cross-meta-pill">相関算出可能：${validCorrCount}件</span>` +
      `<span class="cross-meta-pill">少人数(N<15)：${smallCount}件</span>`;
  }

  if (headEl) {
    const belongHeader = unit === 'office' ? '区分' : unit === 'municipality' ? '所属（教育事務所）' : '所属（教育事務所 / 市町村）';
    headEl.innerHTML =
      `<th>${belongHeader}</th>` +
      `<th>対象名</th>` +
      `<th class="text-right">結合対象(N)</th>` +
      `<th class="text-right">${escapeHtml(data.subjectName || '教科')}平均正答率</th>` +
      `<th class="text-right">質問平均スコア</th>` +
      `<th class="text-right">相関対象(n)</th>` +
      `<th class="text-right">相関係数(ρ)</th>` +
      `<th>備考</th>`;
  }

  if (bodyEl) {
    bodyEl.innerHTML = data.items.length
      ? data.items.map(item => {
          const belongText = unit === 'office' ? '教育事務所' : item.belonging;
          const rateText = item.avgScoreRate === null ? '－' : item.avgScoreRate.toFixed(1) + '%';
          const ansAvgText = item.avgAnswerScore === null ? '－' : item.avgAnswerScore.toFixed(2);
          const corrText = item.corrValue === null ? '計算不可' : item.corrValue.toFixed(2);
          const corrClass = item.corrValue === null ? 'text-right corr-na' : 'text-right';
          return `<tr>` +
            `<td>${escapeHtml(belongText)}</td>` +
            `<td><strong>${escapeHtml(item.name)}</strong></td>` +
            `<td class="text-right">${item.totalJoined.toLocaleString()}人</td>` +
            `<td class="text-right">${rateText}</td>` +
            `<td class="text-right">${ansAvgText}</td>` +
            `<td class="text-right">${item.corrN.toLocaleString()}人</td>` +
            `<td class="${corrClass}"><strong>${corrText}</strong></td>` +
            `<td class="muted">${escapeHtml(item.noteText || '-')}</td>` +
            `</tr>`;
        }).join('')
      : '<tr><td colspan="8">該当する対象データがありません。</td></tr>';
  }

  if (textEl) textEl.value = makeStep5BreakdownExportText(data);
  if (copyBtn) copyBtn.disabled = !(textEl && textEl.value);
  if (copyStatus) copyStatus.textContent = '';
  if (typeof refreshAiDrawer === 'function') refreshAiDrawer();
}

async function copyStep5BreakdownText() {
  return copyTextareaToClipboard('step5BreakdownExportText', 'step5BreakdownCopyStatus', 'コピーしました。');
}

function renderStep5Aggregation() {
  const sel = document.getElementById('step5QuestionSelect');
  const status = document.getElementById('step5Status');
  const info = document.getElementById('step5QuestionInfo');
  const correlationBox = document.getElementById('step5Correlation');
  const result = document.getElementById('step5Result');
  if (!sel || !status || !info || !correlationBox || !result) return;

  resetStep5Chart();
  info.innerHTML = '';
  correlationBox.innerHTML = '';
  result.innerHTML = '';
  correlationBox.classList.remove('has-content');

  if (!isCsvLoaded) {
    status.textContent = '質問調査CSVが読み込まれていません。';
    renderStep5Breakdown();
    if (typeof refreshAiDrawer === 'function') refreshAiDrawer();
    return;
  }
  if (!subjectCrossData.length) {
    status.textContent = '結合・得点計算済みの教科データがありません。';
    renderStep5Breakdown();
    if (typeof refreshAiDrawer === 'function') refreshAiDrawer();
    return;
  }
  if (!sel.value) {
    status.textContent = '質問項目を選択すると集計結果を確認できます。';
    renderStep5Breakdown();
    if (typeof refreshAiDrawer === 'function') refreshAiDrawer();
    return;
  }
  const x = buildStep5Aggregation(sel.value);
  step5QuestionStats = x;
  if (!x) {
    status.textContent = '選択した質問を確認できません。';
    renderStep5Breakdown();
    if (typeof refreshAiDrawer === 'function') refreshAiDrawer();
    return;
  }

  status.textContent = `集計完了：${x.question.questionId}／${x.subjectName}／教科得点計算対象 ${x.totalJoined.toLocaleString()}名`;
  info.innerHTML = `<div class="step5-question"><strong>選択質問：</strong>${escapeHtml(x.question.questionId)}　${escapeHtml(x.prompt)}</div>`;

  const c = x.correlation;
  correlationBox.classList.add('has-content');
  correlationBox.innerHTML = c.value === null
    ? `<div class="step5-correlation unavailable"><strong>回答スコアと${escapeHtml(x.subjectName)}正答率のスピアマン順位相関係数：</strong>計算不可<br><span>${escapeHtml(c.reason)} 相関計算対象：${c.n.toLocaleString()}名／除外：${c.excluded.toLocaleString()}名（無回答 ${c.noAnswer.toLocaleString()}名、回答スコア取得不可 ${c.noScore.toLocaleString()}名、正答率なし ${c.noRate.toLocaleString()}名）</span></div>`
    : `<div class="step5-correlation"><strong>回答スコアと${escapeHtml(x.subjectName)}正答率のスピアマン順位相関係数：</strong><span class="correlation-value">${c.value.toFixed(2)}</span><br><span>相関計算対象：${c.n.toLocaleString()}名／除外：${c.excluded.toLocaleString()}名（無回答 ${c.noAnswer.toLocaleString()}名、回答スコア取得不可 ${c.noScore.toLocaleString()}名、正答率なし ${c.noRate.toLocaleString()}名）</span></div>`;

  drawStep5AnswerScoreChart(x);
  result.innerHTML = `<table class="step5-table"><thead><tr><th>回答</th><th>質問回答者数</th><th>得点計算対象</th><th>対象外</th><th>平均得点率</th></tr></thead><tbody>${x.rows.map(r => `<tr><td>${escapeHtml(r.label)}</td><td>${r.respondents.toLocaleString()}</td><td>${r.joined.toLocaleString()}</td><td>${r.excluded.toLocaleString()}</td><td>${r.average === null ? '－' : r.average.toFixed(1) + '%'}</td></tr>`).join('')}<tr><td>無回答</td><td>${x.unansweredAll.toLocaleString()}</td><td>${x.unansweredJoined.toLocaleString()}</td><td>${(x.unansweredAll - x.unansweredJoined).toLocaleString()}</td><td>－</td></tr></tbody></table><div class="step5-note">平均得点率は、質問調査と教科CSVが結合され、教科得点率を計算できた生徒のみで算出しています。対象外の生徒を0点として含めていません。</div>`;
  renderStep5Breakdown();
  if (typeof refreshAiDrawer === 'function') refreshAiDrawer();
}

// =========================================================
// Cross-analysis tab availability & lifecycle hooks
// =========================================================
function isCrossAnalysisReady() {
  return !!(isMasterLoaded && isCsvLoaded && subjectJoinStats && !subjectJoinStats.blocked && subjectJoinStats.scored > 0 && subjectCrossData.length > 0);
}

function updateCrossTabAvailability() {
  const btn = document.getElementById('crossTabButton');
  if (!btn) return;
  const ready = isCrossAnalysisReady();
  btn.disabled = !ready;
  btn.setAttribute('aria-disabled', ready ? 'false' : 'true');
  btn.title = ready ? '質問回答と教科得点のクロス分析を表示' : '追加教科CSVの結合・得点計算が完了すると使用できます';
  const meta = document.getElementById('crossAnalysisMeta');
  if (meta) {
    meta.innerHTML = ready
      ? `<span class="cross-meta-pill">対象教科：${escapeHtml(subjectJoinStats.subjectName)}</span><span class="cross-meta-pill">得点計算対象：${subjectJoinStats.scored.toLocaleString()}名</span><span class="cross-meta-pill">使用問題：${subjectJoinStats.questionCount.toLocaleString()}問</span><span class="cross-meta-pill">満点：${subjectJoinStats.maxScore}点</span>`
      : '';
  }
  if (!ready && document.getElementById('cross')?.classList.contains('active')) {
    switchTab(isMasterLoaded ? 'overall' : 'files');
  }
}

function onDashboardFileLoaded(kind, file) {
  if (!isQuestionMode()) return;
  if (kind === 'master') enableAdditionalSubjectCsvInput();
}

function onDashboardFileLoadFailed(kind, statusText, detailText) {
  if (!isQuestionMode()) return;
  if (kind === 'master') {
    additionalSubjectCsvFiles = [];
    subjectCrossData = [];
    subjectJoinStats = null;
    enableAdditionalSubjectCsvInput();
    renderSubjectJoinSummary();
    updateCrossTabAvailability();
  }
}

function onQuestionMasterLoaded() {
  setTimeout(populateStep5Questions, 0);
}

function onQuestionAnalysisRowsBuilt() {
  buildSubjectCrossData();
}

function onCrossTabActivated() {
  populateStep5Questions();
  renderStep5Aggregation();
}

function clearSubjectCsvState() {
  additionalSubjectCsvFiles = [];
  subjectCrossData = [];
  subjectJoinStats = null;
  renderAdditionalSubjectCsvStatus();
  renderSubjectJoinSummary();
  updateCrossTabAvailability();
  if (typeof renderStudentRowExport === 'function') renderStudentRowExport();
}

function initQuestionCrossModule() {
  const subjectCsvInput = document.getElementById('subjectCsvFiles');
  if (subjectCsvInput) {
    subjectCsvInput.addEventListener('change', async e => {
      await handleAdditionalSubjectCsvFiles(e.target.files);
      e.target.value = '';
    });
  }

  const subjectCsvDropZone = document.getElementById('crossSubjectStep3');
  if (subjectCsvDropZone) {
    ['dragenter', 'dragover'].forEach(type => subjectCsvDropZone.addEventListener(type, e => {
      e.preventDefault();
      e.stopPropagation();
      if (!isMasterLoaded) return;
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      subjectCsvDropZone.classList.add('drag-over');
    }));
    ['dragleave', 'drop'].forEach(type => subjectCsvDropZone.addEventListener(type, e => {
      e.preventDefault();
      e.stopPropagation();
      subjectCsvDropZone.classList.remove('drag-over');
    }));
    subjectCsvDropZone.addEventListener('drop', async e => {
      if (!isMasterLoaded) return;
      const files = e.dataTransfer && e.dataTransfer.files;
      if (files && files.length) await handleAdditionalSubjectCsvFiles(files);
    });
    subjectCsvDropZone.addEventListener('click', e => {
      if (!isMasterLoaded || !subjectCsvInput) return;
      if (e.target.closest('button,input,label')) return;
      subjectCsvInput.click();
    });
    subjectCsvDropZone.addEventListener('keydown', e => {
      if ((e.key === 'Enter' || e.key === ' ') && isMasterLoaded && subjectCsvInput) {
        e.preventDefault();
        subjectCsvInput.click();
      }
    });
    subjectCsvDropZone.tabIndex = 0;
    subjectCsvDropZone.setAttribute('role', 'button');
    subjectCsvDropZone.setAttribute('aria-label', 'CまたはDの教科CSVをドロップ、または選択して読み込む');
  }

  const clearSubjectCsvButton = document.getElementById('clearSubjectCsvButton');
  if (clearSubjectCsvButton) {
    clearSubjectCsvButton.addEventListener('click', clearSubjectCsvState);
  }
  
  const step5Select = document.getElementById('step5QuestionSelect');
  if (step5Select) step5Select.addEventListener('change', renderStep5Aggregation);

  const unitSel = document.getElementById('step5BreakdownUnitSelect');
  if (unitSel) {
    unitSel.addEventListener('change', () => {
      populateStep5BreakdownFilterSelect();
      renderStep5Breakdown();
    });
  }
  const filterSel = document.getElementById('step5BreakdownFilterSelect');
  if (filterSel) filterSel.addEventListener('change', renderStep5Breakdown);
  const sortSel = document.getElementById('step5BreakdownSortSelect');
  if (sortSel) sortSel.addEventListener('change', renderStep5Breakdown);

  enableAdditionalSubjectCsvInput();
  updateCrossTabAvailability();
}