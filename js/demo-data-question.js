/* =========================================================
   質問調査版（admin-q / school-q）体験版サンプルデータ生成モジュール
   ※完全オリジナルの架空データ（外部通信・個人情報なし）
   ========================================================= */
function createQuestionDemoRng(seed) {
  let a = seed >>> 0;
  return function() {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getQuestionDemoSchools() {
  if (typeof getDemoElementarySchools === 'function') return getDemoElementarySchools();
  return [
    { idx: 1, code: '990001', office: '第1教育事務所', municipality: 'A市', schoolName: 'A小学校', classes: [15, 15, 15], bias: 0.45 },
    { idx: 2, code: '990002', office: '第1教育事務所', municipality: 'A市', schoolName: 'B小学校', classes: [14, 14], bias: 0.12 },
    { idx: 3, code: '990003', office: '第1教育事務所', municipality: 'B市', schoolName: 'C小学校', classes: [14, 14], bias: -0.05 },
    { idx: 4, code: '990004', office: '第1教育事務所', municipality: 'B市', schoolName: 'D小学校', classes: [14, 14], bias: -0.40 },
    { idx: 5, code: '990005', office: '第2教育事務所', municipality: 'C市', schoolName: 'E小学校', classes: [14, 14], bias: 0.25 },
    { idx: 6, code: '990006', office: '第2教育事務所', municipality: 'C市', schoolName: 'F小学校', classes: [14, 14], bias: 0.00 },
    { idx: 7, code: '990007', office: '第2教育事務所', municipality: 'D市', schoolName: 'G小学校', classes: [14, 14], bias: -0.20 },
    { idx: 8, code: '990008', office: '第2教育事務所', municipality: 'D市', schoolName: 'H小学校', classes: [14, 13], bias: -0.14 }
  ];
}

function getQuestionDemoSpecs() {
  const likertChoices = [
    { code: 'choice_1', label: '4 当てはまる' },
    { code: 'choice_2', label: '3 やや当てはまる' },
    { code: 'choice_3', label: '2 あまり当てはまらない' },
    { code: 'choice_4', label: '1 当てはまらない' }
  ];
  return [
    {
      questionId: 'S1', displayName: '算数の学習への興味', category: '学習意欲', type: '単一選択',
      prompt: '算数の勉強は好きですか。',
      corrWeight: 0.95, choices: likertChoices,
      prefRates: { choice_1: 31.5, choice_2: 38.2, choice_3: 20.1, choice_4: 10.2 }
    },
    {
      questionId: 'S2', displayName: '考えを理由つきで説明', category: '授業での学び方', type: '単一選択',
      prompt: '授業で自分の考えを理由をつけて説明していますか。',
      corrWeight: 0.80, choices: likertChoices,
      prefRates: { choice_1: 24.8, choice_2: 39.6, choice_3: 24.2, choice_4: 11.4 }
    },
    {
      questionId: 'S3', displayName: '家庭での学習時間', category: '学習習慣', type: '単一選択',
      prompt: '学校以外で、1日にどのくらい勉強しますか。',
      corrWeight: 1.05,
      choices: [
        { code: 'choice_1', label: '4 1時間以上' },
        { code: 'choice_2', label: '3 30分～1時間くらい' },
        { code: 'choice_3', label: '2 30分未満' },
        { code: 'choice_4', label: '1 ほとんどしない' }
      ],
      prefRates: { choice_1: 22.4, choice_2: 37.8, choice_3: 26.5, choice_4: 13.3 }
    },
    {
      questionId: 'S4', displayName: '規則正しい起床時刻', category: '生活習慣', type: '単一選択',
      prompt: '毎日、ほぼ同じ時刻に起きていますか。',
      corrWeight: 0.42, choices: likertChoices,
      prefRates: { choice_1: 52.1, choice_2: 28.4, choice_3: 12.9, choice_4: 6.6 }
    },
    {
      questionId: 'S5', displayName: '平日メディア視聴時間', category: '生活習慣', type: '単一選択',
      prompt: '平日に、ゲームや動画を1日に2時間以上見ますか。',
      corrWeight: -0.58,
      choices: [
        { code: 'choice_1', label: '4 毎日2時間以上' },
        { code: 'choice_2', label: '3 週に数日ある' },
        { code: 'choice_3', label: '2 たまにある' },
        { code: 'choice_4', label: '1 ほとんどない' }
      ],
      prefRates: { choice_1: 18.6, choice_2: 26.4, choice_3: 31.2, choice_4: 23.8 }
    },
    {
      questionId: 'S6', displayName: '端末の主体的な活用', category: 'ICT活用', type: '単一選択',
      prompt: '学習の中で、タブレット端末を自分で工夫して使っていますか。',
      corrWeight: 0.65, choices: likertChoices,
      prefRates: { choice_1: 28.2, choice_2: 41.5, choice_3: 21.3, choice_4: 9.0 }
    },
    {
      questionId: 'S7', displayName: '困ったときの対処法', category: '学習方略', type: '複数選択',
      prompt: '分からない問題があったとき、どのようにしますか。（あてはまるものすべて）',
      corrWeight: 0,
      choices: [
        { code: 'choice_1', label: '教科書やノートを見直す' },
        { code: 'choice_2', label: '友だちと相談する' },
        { code: 'choice_3', label: '先生に質問する' },
        { code: 'choice_4', label: '図や表をかいて考える' },
        { code: 'choice_5', label: 'あとでもう一度取り組む' }
      ],
      prefRates: { choice_1: 64.2, choice_2: 51.8, choice_3: 58.4, choice_4: 34.6, choice_5: 29.5 }
    },
    {
      questionId: 'S8', displayName: 'これからがんばりたいこと', category: '振り返り', type: '自由記述',
      prompt: 'これからの学習で、がんばりたいことや工夫したいことを書いてください。',
      corrWeight: 0,
      freeSamples: [
        '計算を早く正確にできるように、毎日少しずつ練習したいです。',
        'グループで友だちの考えを聞きながら、理由をわかりやすく説明したいです。',
        'グラフや表から分かったことを、数字を使って書けるようになりたいです。',
        'まちがえた問題をそのままにせず、もう一度ノートに解き直したいです。',
        '文章題で聞かれていることに線を引いて、落ち着いて考えるようにします。',
        'タブレットで自分の考えを整理してから発表できるようにしたいです。',
        '家での勉強時間を毎日30分以上続けることを目標にします。',
        '分からないときに先生や友だちに質問して、最後まであきらめずに取り組みたいです。'
      ],
      prefRates: { '回答あり': 89.2, '未回答': 10.8 }
    }
  ];
}

function pickWeightedChoiceIndex(rng, probs) {
  const total = probs.reduce((a, b) => a + b, 0) || 1;
  let r = rng() * total;
  for (let i = 0; i < probs.length; i++) {
    r -= probs[i];
    if (r <= 0) return i;
  }
  return probs.length - 1;
}

function applyQuestionDemoData() {
  const rng = createQuestionDemoRng(20260402);
  const schoolRole = isSchoolRole();
  const schools = getQuestionDemoSchools();
  const targetSchools = schoolRole ? [schools[0]] : schools;
  const qSpecs = getQuestionDemoSpecs();

  // 1. マスタ設定
  masterConfig = createDefaultMasterConfig();
  masterConfig.hasSettings = true;
  masterConfig.formatVersion = '1';
  masterConfig.schoolType = '小学校';
  masterConfig.surveyYear = 'R8';
  masterConfig.surveyName = '【体験版】令和8年度 小学校質問調査';
  masterConfig.questionEnabled = true;
  masterConfig.questionnaireEnabled = true;
  masterConfig.maintenanceTabVisible = false;
  masterConfig.subjectCount = 1;
  masterConfig.subject1Name = '算数';
  masterConfig.subject1CsvLabel = '算数CSV（体験版）';
  masterConfig.questionMasterSheet = '質問マスタ（体験版）';
  masterConfig.questionPrefSheet = '県データ_質問（体験版）';
  masterConfig.choiceMasterSheet = '選択肢マスタ（体験版）';
  masterSource = '体験版サンプルデータ / 質問マスタ（体験版）';

  // 2. 質問マスタ・選択肢マスタ
  resetMasterData();
  questionItems = [];
  questionItemMap = {};
  questionChoiceMeta = {};

  qSpecs.forEach((sp, idx) => {
    const m = {
      order: idx + 1,
      questionId: sp.questionId,
      displayName: sp.displayName,
      subject: '',
      area: sp.category,
      csvType: '質問',
      aggregationUnit: '質問項目',
      csvItemKey: `DEMO_SURVEY_${sp.questionId}`,
      csvItemOccurrence: 1,
      responseKey: 'RESPONSE',
      responseNumber: '1',
      questionItemType: sp.type,
      questionCategory: sp.category
    };
    questionItems.push(m);
    questionItemMap[m.questionId] = m;
    masterStats.total++;
    masterStats.enabled++;
    masterStats.questionItems++;
    if (sp.type === '単一選択') masterStats.single++;
    else if (sp.type === '複数選択') masterStats.multi++;
    else if (sp.type === '自由記述') masterStats.free++;
    if (masterStats.samples.length < 12) masterStats.samples.push(m);

    questionChoiceMeta[m.questionId] = { prompt: sp.prompt, choices: {}, order: {} };
    if (sp.choices) {
      sp.choices.forEach((ch, ci) => {
        questionChoiceMeta[m.questionId].choices[ch.code] = ch.label;
        questionChoiceMeta[m.questionId].order[ch.code] = ci + 1;
      });
    }
  });

  // 3. クロス分析用 教科問題マスタ（Q01〜Q10のゼロ埋めキーで部分一致を防止）
  const crossQuestions = Array.from({ length: 10 }, (_, i) => {
    const qid = `Q${String(i + 1).padStart(2, '0')}`;
    return {
      order: i + 1,
      enabled: true,
      questionId: qid,
      displayName: `算数問題${i + 1}`,
      subject: '算数',
      csvItemKey: `DEMO_CROSS_${qid}`,
      csvItemOccurrence: 1,
      responseKey: 'RESPONSE',
      responseNumber: 1,
      questionType: '選択式',
      scoringType: '自動採点',
      scoringRule: 'single',
      maxScore: 1,
      diff: -0.9 + i * 0.22
    };
  });

  subjectMasterConfig = {
    subjectCount: 1,
    subjects: [
      { id: 'subject1', index: 1, displayName: '算数', csvDisplayName: '算数', sheetName: '問題マスタ_教科1（体験版）' }
    ]
  };
  subjectMasters = {
    subject1: {
      id: 'subject1',
      index: 1,
      displayName: '算数',
      csvDisplayName: '算数',
      sheetName: '問題マスタ_教科1（体験版）',
      loaded: true,
      items: crossQuestions,
      activeItems: crossQuestions,
      questionMap: Object.fromEntries(crossQuestions.map(x => [x.questionId, x])),
      stats: { total: 10, enabled: 10, maxScore: 10, csvKeys: 10, responseKeys: 10, warnings: 0 },
      warnings: []
    },
    subject2: null
  };
  subjectMasterStats = { loaded: 1, warnings: [] };

  // 4. 学校コード表・名簿
  schoolCodeMap = {};
  studentGroupMap = {};
  studentInfoMap = {};
  codeStats = { elementary: 0, junior: 0, total: 0, offices: new Set(), municipalities: new Set(), schools: new Set(), samples: [] };
  rosterGroupStats = { totalRows: 0, matchedRows: 0, groups: new Set() };

  targetSchools.forEach(sc => {
    const rec = { code: sc.code, office: sc.office, municipality: sc.municipality, schoolName: sc.schoolName, type: '小学校' };
    schoolCodeMap[sc.code] = rec;
    codeStats.elementary++;
    codeStats.total++;
    codeStats.offices.add(sc.office);
    codeStats.municipalities.add(sc.municipality);
    codeStats.schools.add(sc.schoolName);
    if (codeStats.samples.length < 12) codeStats.samples.push(rec);
  });

  // 5. 質問CSV + 追加教科CSV を同時生成（同一答案番号・自然な相関）
  csvHeaders = ['調査用児童生徒番号_調査用児童生徒番号', '最終回受検フラグ'];
  questionItems.forEach(m => {
    csvHeaders.push(`${m.csvItemKey}_${m.responseKey}-解答内容`);
  });

  const subjectCsvHeaders = ['調査用児童生徒番号_調査用児童生徒番号', '最終回受検フラグ'];
  crossQuestions.forEach(q => {
    subjectCsvHeaders.push(`${q.csvItemKey}_${q.responseKey}-正誤`);
  });

  allRows = [];
  const subjectRows = [];

  targetSchools.forEach(sc => {
    let schoolSeq = 0;
    sc.classes.forEach((clsSize, clsIdx) => {
      const groupName = String(clsIdx + 1);
      const classBias = clsIdx === 0 ? 0.14 : clsIdx === 1 ? 0.0 : -0.16;

      for (let num = 1; num <= clsSize; num++) {
        schoolSeq++;
        const answerId = `${sc.code}${String(schoolSeq).padStart(3, '0')}A`;
        const studentName = `生徒${sc.idx}-${String(schoolSeq).padStart(2, '0')}`;
        studentInfoMap[answerId] = { answerId, name: studentName, group: groupName, number: String(num), grade: '5', schoolCode: sc.code };
        studentGroupMap[answerId] = { answerId, group: groupName };
        rosterGroupStats.totalRows++;
        rosterGroupStats.groups.add(groupName);

        const latent = sc.bias + classBias + (rng() + rng() + rng() - 1.5) * 1.9;
        const surveyCells = [answerId, '○'];

        qSpecs.forEach(sp => {
          if (sp.type === '単一選択') {
            if (rng() < 0.025) {
              surveyCells.push('');
              return;
            }
            const t = latent * sp.corrWeight;
            const probs = [
              Math.exp(1.15 * t + 0.05),
              Math.exp(0.35 * t + 0.55),
              Math.exp(-0.40 * t + 0.15),
              Math.exp(-1.10 * t - 0.55)
            ];
            surveyCells.push(sp.choices[pickWeightedChoiceIndex(rng, probs)].code);
          } else if (sp.type === '複数選択') {
            if (rng() < 0.03) {
              surveyCells.push('');
              return;
            }
            const picked = [];
            sp.choices.forEach((ch, ci) => {
              const p = Math.min(0.88, Math.max(0.18, (sp.prefRates[ch.code] || 40) / 100 + latent * (ci === 3 ? 0.09 : 0.03)));
              if (rng() < p) picked.push(ch.code);
            });
            if (!picked.length) picked.push(sp.choices[0].code);
            surveyCells.push(picked.join(';'));
          } else {
            // 自由記述（完全架空短文）
            if (rng() < 0.10) {
              surveyCells.push('');
            } else {
              const text = sp.freeSamples[Math.floor(rng() * sp.freeSamples.length)];
              surveyCells.push(text);
            }
          }
        });

        allRows.push(makeCsvRowObject(csvHeaders, surveyCells));

        const subRow = {
          '調査用児童生徒番号_調査用児童生徒番号': answerId,
          '最終回受検フラグ': '○'
        };
        crossQuestions.forEach(q => {
          const p = 1 / (1 + Math.exp(-(latent - q.diff)));
          subRow[`${q.csvItemKey}_${q.responseKey}-正誤`] = rng() < p ? '正' : '誤';
        });
        subjectRows.push(subRow);
      }
    });
  });

  hasStudentNames = Object.keys(studentInfoMap).length > 0;
  isRosterGroupAvailable = Object.keys(studentGroupMap).length > 0;

  // 6. 県基準データ（体験版）
  const prefN = 1200;
  const questionnaireDist = {};
  const prefSamples = [];
  let qDistCount = 0;

  qSpecs.forEach(sp => {
    questionnaireDist[sp.questionId] = {};
    Object.entries(sp.prefRates).forEach(([ansKey, rate]) => {
      const cnt = Math.round(prefN * rate / 100);
      questionnaireDist[sp.questionId][ansKey] = {
        count: cnt,
        denom: prefN,
        item: '回答度数',
        itemType: sp.type,
        area: sp.category,
        note: ''
      };
      qDistCount++;
      if (prefSamples.length < 8) prefSamples.push({ q: sp.questionId, ans: ansKey, count: cnt, denom: prefN });
    });
  });

  prefStats = {
    loaded: true,
    targetCode: 'pref',
    targetName: '県全体（体験版基準）',
    surveyTitle: masterConfig.surveyName,
    sourceSheet: '県データ_質問（体験版）',
    prefSheetName: '県データ_質問（体験版）',
    participantCount: prefN,
    summary: {},
    questionRates: {},
    questionAreas: {},
    choiceRates: {},
    choiceCounts: {},
    choiceDenoms: {},
    scoreDist: [],
    questionnaireDist,
    counts: { summary: 1, question: 0, choice: 0, scoreDist: 0, questionnaire: qDistCount, title: 1 },
    issues: [],
    samples: prefSamples,
    matchedQuestions: 0,
    missingQuestions: [],
    areaMismatches: [],
    invalidRates: []
  };

  // 7. クロス分析用の追加教科CSV状態を事前セット（buildQuestionAnalysisRows内で自動結合）
  if (typeof additionalSubjectCsvFiles !== 'undefined') {
    additionalSubjectCsvFiles = [{
      ok: true,
      fileName: '【体験版】C_算数データ（架空）.csv',
      subject: { id: 'subject1', index: 1, displayName: '算数', csvDisplayName: '算数' },
      rowCount: subjectRows.length,
      headers: subjectCsvHeaders,
      rows: subjectRows,
      matchCount: crossQuestions.length,
      message: '体験版サンプルとして自動読み込み・結合済みです。'
    }];
  }

  // 8. 状態フラグを立てて既存パイプラインへ合流
  csvStats.rawRows = allRows.length;
  csvStats.headerCheck = {
    level: 'ok',
    matched: qSpecs.length,
    total: qSpecs.length,
    missing: [],
    hasFinal: true,
    hasAnswerId: true,
    message: ''
  };
  isMasterLoaded = true;
  isCsvLoaded = true;
  isRosterLoaded = true;
  defaultReportsInitialized = false;

  applyMaintenanceTabVisibility();
  updateDashboardTitle();
  populateQuestionSelects();
  buildAnalysisRows();
  if (typeof renderAdditionalSubjectCsvStatus === 'function') renderAdditionalSubjectCsvStatus();
  if (typeof enableAdditionalSubjectCsvInput === 'function') enableAdditionalSubjectCsvInput();
  if (typeof updateCrossTabAvailability === 'function') updateCrossTabAvailability();
  updateMasterPanel();
  updatePrefPanel();
  updateCodePanel();
  updateScopePanel();
  updateDashboard();
  return true;
}