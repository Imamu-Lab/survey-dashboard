/* =========================================================
   学校用（school-q）：個人回答タブ
   ========================================================= */
function isPersonalDataReady() {
  return !!(
    isCsvLoaded &&
    isRosterLoaded &&
    isMasterLoaded &&
    Array.isArray(analysisRows) &&
    analysisRows.length > 0 &&
    Array.isArray(questionItems) &&
    questionItems.length > 0
  );
}

function getPersonalStudentDisplayName(st) {
  if (!st) return '-';
  const numPrefix = st.number ? `${st.number}番 ` : '';
  const nameText = st.name || (st.answerId ? `番号:${st.answerId}` : '-');
  return `${numPrefix}${nameText}`;
}

function getPersonalStudentOptionLabel(st) {
  if (!st) return '';
  const numPrefix = st.number ? `${st.number}番 - ` : '';
  const nameText = st.name || (st.answerId ? `番号:${st.answerId}` : '');
  return `${numPrefix}${nameText}`;
}

function comparePersonalStudents(a, b) {
  const na = parseInt(a.number, 10);
  const nb = parseInt(b.number, 10);
  if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
  const nStr = String(a.number || '').localeCompare(String(b.number || ''), 'ja', { numeric: true });
  if (nStr !== 0) return nStr;
  const nameCmp = String(a.name || '').localeCompare(String(b.name || ''), 'ja', { numeric: true });
  if (nameCmp !== 0) return nameCmp;
  return String(a.answerId || '').localeCompare(String(b.answerId || ''), 'ja', { numeric: true });
}

function hasPersonalGroups() {
  return (analysisRows || []).some(x => !!x.group);
}

function getCurrentPersonalStudents() {
  if (!isPersonalDataReady()) return [];
  const g = document.getElementById('personalGroupSelect')?.value || '';
  if (!hasPersonalGroups()) {
    return [...analysisRows].sort(comparePersonalStudents);
  }
  if (!g) return [];
  return analysisRows.filter(x => x.group === g).sort(comparePersonalStudents);
}

function resetPersonalView(message = '3ファイルを読み込むと表示されます。') {
  const gs = document.getElementById('personalGroupSelect');
  const sel = document.getElementById('studentSelect');
  const nameEl = document.getElementById('personalStudentName');
  const metaEl = document.getElementById('personalStudentMeta');
  const bodyEl = document.getElementById('personalAnswerBody');

  if (gs) {
    gs.innerHTML = '<option value="">-- クラスを選択 --</option>';
    gs.disabled = true;
  }
  if (sel) {
    sel.innerHTML = '<option value="">-- 先にクラスを選択 --</option>';
    sel.disabled = true;
  }
  if (nameEl) nameEl.textContent = '-';
  if (metaEl) metaEl.textContent = message;
  if (bodyEl) {
    bodyEl.innerHTML = `<tr><td colspan="2">${escapeHtml(message)}</td></tr>`;
  }
  updatePersonalNavigationButtons();
}

function setupPersonalView() {
  if (!isSchoolRole()) return;
  const gs = document.getElementById('personalGroupSelect');
  if (!gs) return;

  if (!isPersonalDataReady()) {
    resetPersonalView('3ファイルを読み込むと表示されます。');
    return;
  }

  const old = gs.value;
  if (!hasPersonalGroups()) {
    gs.innerHTML = '<option value="__ALL__">全生徒（クラス情報なし）</option>';
    gs.value = '__ALL__';
    gs.disabled = true;
    updatePersonalStudentSelect();
    return;
  }

  const groups = [...new Set(analysisRows.map(x => x.group).filter(Boolean))].sort(naturalGroupCompare);
  gs.innerHTML =
    '<option value="">-- クラスを選択 --</option>' +
    groups.map(g => `<option value="${escapeHtml(g)}">${escapeHtml(formatGroupLabel(g))}</option>`).join('');
  gs.disabled = false;
  gs.value = groups.includes(old) ? old : (groups[0] || '');
  updatePersonalStudentSelect();
}

function updatePersonalStudentSelect() {
  const sel = document.getElementById('studentSelect');
  if (!sel) return;
  const students = getCurrentPersonalStudents();
  const old = sel.value || '';

  sel.innerHTML =
    '<option value="">-- 生徒を選択 --</option>' +
    students.map(st =>
      `<option value="${escapeHtml(st.answerId)}">${escapeHtml(getPersonalStudentOptionLabel(st))}</option>`
    ).join('');
  sel.disabled = !students.length;
  sel.value = students.some(x => x.answerId === old) ? old : (students[0]?.answerId || '');
  drawPersonalAnswers();
  updatePersonalNavigationButtons();
}

function displayPersonalQuestionAnswer(st, m) {
  const raw = cleanText(getQuestionAnswer(st.raw, m));
  if (!raw) return '<span class="personal-empty">未回答</span>';
  if (m.questionItemType === '自由記述') return escapeHtml(raw);
  const values = m.questionItemType === '複数選択'
    ? parseQuestionChoices(raw)
    : parseQuestionChoices(raw).slice(0, 1);
  if (!values.length) return escapeHtml(raw);
  return values.map(v => escapeHtml(getQuestionChoiceDisplay(m.questionId, v))).join('、');
}

function drawPersonalAnswers() {
  const nameEl = document.getElementById('personalStudentName');
  const metaEl = document.getElementById('personalStudentMeta');
  const bodyEl = document.getElementById('personalAnswerBody');
  const id = document.getElementById('studentSelect')?.value || '';
  const st = isPersonalDataReady() ? analysisRows.find(x => x.answerId === id) : null;

  if (!st) {
    if (nameEl) nameEl.textContent = '-';
    if (metaEl) metaEl.textContent = isPersonalDataReady() ? 'クラスと生徒を選択してください。' : '3ファイルを読み込むと表示されます。';
    if (bodyEl) {
      const msg = isPersonalDataReady() ? 'クラスと生徒を選択してください。' : '3ファイルを読み込むと表示されます。';
      bodyEl.innerHTML = `<tr><td colspan="2">${escapeHtml(msg)}</td></tr>`;
    }
    updatePersonalNavigationButtons();
    return;
  }

  if (nameEl) nameEl.textContent = getPersonalStudentDisplayName(st);
  if (metaEl) {
    const groupText = st.group ? formatGroupLabel(st.group) : 'クラス情報なし';
    metaEl.textContent = hasStudentNames ? groupText : `${groupText}（氏名なし名簿）`;
  }
  if (bodyEl) {
    bodyEl.innerHTML = questionItems.map(m =>
      `<tr><td><strong>${escapeHtml(m.questionId)}</strong><br>${escapeHtml(m.displayName)}</td><td class="personal-answer-text">${displayPersonalQuestionAnswer(st, m)}</td></tr>`
    ).join('');
  }
  updatePersonalNavigationButtons();
}

function updatePersonalNavigationButtons() {
  const students = getCurrentPersonalStudents();
  const id = document.getElementById('studentSelect')?.value || '';
  const idx = students.findIndex(x => x.answerId === id);
  const prevBtn = document.getElementById('prevStudentButton');
  const nextBtn = document.getElementById('nextStudentButton');
  if (prevBtn) prevBtn.disabled = idx <= 0;
  if (nextBtn) nextBtn.disabled = idx < 0 || idx >= students.length - 1;
}

function handlePersonalStudentChange() {
  drawPersonalAnswers();
}

function movePersonalStudent(delta) {
  const sel = document.getElementById('studentSelect');
  if (!sel) return;
  const students = getCurrentPersonalStudents();
  const idx = students.findIndex(x => x.answerId === sel.value);
  const nextIdx = idx + delta;
  if (nextIdx < 0 || nextIdx >= students.length) return;
  sel.value = students[nextIdx].answerId;
  drawPersonalAnswers();
}