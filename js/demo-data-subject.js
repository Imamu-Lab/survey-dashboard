/* =========================================================
   教科調査版（admin / school）体験版サンプルデータ生成モジュール
   ※完全オリジナルの架空データ（外部通信・個人情報なし）
   ========================================================= */
function createDemoRng(seed) {
  let a = seed >>> 0;
  return function() {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getDemoElementarySchools() {
  return [
    { idx: 1, code: '990001', office: '第1教育事務所', municipality: 'A市', schoolName: 'A小学校', classes: [15, 15, 15], bias: 0.48 },
    { idx: 2, code: '990002', office: '第1教育事務所', municipality: 'A市', schoolName: 'B小学校', classes: [14, 14], bias: 0.12 },
    { idx: 3, code: '990003', office: '第1教育事務所', municipality: 'B市', schoolName: 'C小学校', classes: [14, 14], bias: -0.05 },
    { idx: 4, code: '990004', office: '第1教育事務所', municipality: 'B市', schoolName: 'D小学校', classes: [14, 14], bias: -0.45 },
    { idx: 5, code: '990005', office: '第2教育事務所', municipality: 'C市', schoolName: 'E小学校', classes: [14, 14], bias: 0.28 },
    { idx: 6, code: '990006', office: '第2教育事務所', municipality: 'C市', schoolName: 'F小学校', classes: [14, 14], bias: 0.02 },
    { idx: 7, code: '990007', office: '第2教育事務所', municipality: 'D市', schoolName: 'G小学校', classes: [14, 14], bias: -0.22 },
    { idx: 8, code: '990008', office: '第2教育事務所', municipality: 'D市', schoolName: 'H小学校', classes: [14, 13], bias: -0.15 }
  ];
}

function getDemoSubjectQuestionSpecs() {
  return [
    {
      questionId: 'Q1', displayName: '整数のたし算とひき算', area: '数と計算', aspect: '知',
      questionType: '選択式', scoringType: '自動採点', scoringRule: 'single', maxScore: 1, diff: -1.15,
      choices: [
        { code: 'choice_1', label: 'ア 482', correct: false },
        { code: 'choice_2', label: 'イ 512', correct: true },
        { code: 'choice_3', label: 'ウ 522', correct: false },
        { code: 'choice_4', label: 'エ 612', correct: false }
      ],
      prefRate: 81.2, prefChoiceRates: { choice_1: 5.4, choice_2: 81.2, choice_3: 8.6, choice_4: 2.3, __blank__: 2.5 }
    },
    {
      questionId: 'Q2', displayName: '小数の大きさ比べ', area: '数と計算', aspect: '知',
      questionType: '選択式', scoringType: '自動採点', scoringRule: 'single', maxScore: 1, diff: -0.55,
      choices: [
        { code: 'choice_1', label: 'ア 0.09', correct: false },
        { code: 'choice_2', label: 'イ 0.45', correct: false },
        { code: 'choice_3', label: 'ウ 0.5', correct: true },
        { code: 'choice_4', label: 'エ 0.399', correct: false }
      ],
      prefRate: 70.4, prefChoiceRates: { choice_1: 4.1, choice_2: 11.2, choice_3: 70.4, choice_4: 11.8, __blank__: 2.5 }
    },
    {
      questionId: 'Q3', displayName: '倍数の選び出し（複数選択）', area: '数と計算', aspect: '思',
      questionType: '複数選択式', scoringType: '自動採点', scoringRule: 'exact', maxScore: 1, diff: 0.45,
      choices: [
        { code: 'choice_1', label: 'ア 12', correct: true },
        { code: 'choice_2', label: 'イ 18', correct: false },
        { code: 'choice_3', label: 'ウ 24', correct: true },
        { code: 'choice_4', label: 'エ 30', correct: false }
      ],
      prefRate: 46.8, prefChoiceRates: { choice_1: 72.5, choice_2: 24.3, choice_3: 68.1, choice_4: 28.4, __blank__: 4.8 }
    },
    {
      questionId: 'Q4', displayName: '三角形の角の和', area: '図形', aspect: '知',
      questionType: '選択式', scoringType: '自動採点', scoringRule: 'single', maxScore: 1, diff: -0.82,
      choices: [
        { code: 'choice_1', label: 'ア 45°', correct: false },
        { code: 'choice_2', label: 'イ 55°', correct: true },
        { code: 'choice_3', label: 'ウ 65°', correct: false },
        { code: 'choice_4', label: 'エ 75°', correct: false }
      ],
      prefRate: 75.6, prefChoiceRates: { choice_1: 6.2, choice_2: 75.6, choice_3: 10.9, choice_4: 4.5, __blank__: 2.8 }
    },
    {
      questionId: 'Q5', displayName: '長方形の面積の比べ方', area: '図形', aspect: '思',
      questionType: '選択式', scoringType: '自動採点', scoringRule: 'single', maxScore: 1, diff: -0.10,
      choices: [
        { code: 'choice_1', label: 'ア Aの方が広い', correct: true },
        { code: 'choice_2', label: 'イ Bの方が広い', correct: false },
        { code: 'choice_3', label: 'ウ 同じ面積', correct: false },
        { code: 'choice_4', label: 'エ 比べられない', correct: false }
      ],
      prefRate: 59.5, prefChoiceRates: { choice_1: 59.5, choice_2: 18.7, choice_3: 13.8, choice_4: 4.2, __blank__: 3.8 }
    },
    {
      questionId: 'Q6', displayName: '直方体の体積計算', area: '図形', aspect: '知',
      questionType: '短答式', scoringType: '自動採点', scoringRule: '', maxScore: 1, diff: 0.25,
      correctAnswer: '120 cm³', showCorrectAnswer: true,
      prefRate: 53.2, prefChoiceRates: { __correct__: 53.2, __incorrect__: 36.1, __blank__: 10.7 }
    },
    {
      questionId: 'Q7', displayName: '比例関係の読み取り', area: '変化と関係', aspect: '知',
      questionType: '選択式', scoringType: '自動採点', scoringRule: 'single', maxScore: 1, diff: -0.35,
      choices: [
        { code: 'choice_1', label: 'ア 2倍になる', correct: true },
        { code: 'choice_2', label: 'イ 2増える', correct: false },
        { code: 'choice_3', label: 'ウ 半分になる', correct: false },
        { code: 'choice_4', label: 'エ 変わらない', correct: false }
      ],
      prefRate: 64.8, prefChoiceRates: { choice_1: 64.8, choice_2: 20.5, choice_3: 6.4, choice_4: 4.9, __blank__: 3.4 }
    },
    {
      questionId: 'Q8', displayName: '単位量あたりの大きさ（複数選択）', area: '変化と関係', aspect: '思',
      questionType: '複数選択式', scoringType: '自動採点', scoringRule: 'exact', maxScore: 1, diff: 0.72,
      choices: [
        { code: 'choice_1', label: 'ア 式①が使える', correct: true },
        { code: 'choice_2', label: 'イ 式②が使える', correct: false },
        { code: 'choice_3', label: 'ウ 式③が使える', correct: false },
        { code: 'choice_4', label: 'エ 式④が使える', correct: true }
      ],
      prefRate: 39.4, prefChoiceRates: { choice_1: 61.3, choice_2: 33.8, choice_3: 21.5, choice_4: 55.2, __blank__: 6.4 }
    },
    {
      questionId: 'Q9', displayName: '買い物の考え方の説明', area: '変化と関係', aspect: '思',
      questionType: '記述式', scoringType: '手動採点', scoringRule: '', maxScore: 2, diff: 0.90,
      answerTypes: [
        { code: '1', label: '正答（根拠と結論あり）', correct: true, isBlank: false },
        { code: '2', label: '類型2（式のみ・説明不足）', correct: false, isBlank: false },
        { code: '3', label: '類型3（計算誤り・別基準）', correct: false, isBlank: false },
        { code: '0', label: '無解答', correct: false, isBlank: true }
      ],
      prefRate: 36.2, prefChoiceRates: { '1': 36.2, '2': 28.4, '3': 20.9, '0': 14.5 }
    },
    {
      questionId: 'Q10', displayName: '折れ線グラフの読み取り', area: 'データの活用', aspect: '知',
      questionType: '選択式', scoringType: '自動採点', scoringRule: 'single', maxScore: 1, diff: -0.65,
      choices: [
        { code: 'choice_1', label: 'ア 6月', correct: false },
        { code: 'choice_2', label: 'イ 7月', correct: false },
        { code: 'choice_3', label: 'ウ 8月', correct: true },
        { code: 'choice_4', label: 'エ 9月', correct: false }
      ],
      prefRate: 73.1, prefChoiceRates: { choice_1: 5.1, choice_2: 9.7, choice_3: 73.1, choice_4: 8.8, __blank__: 3.3 }
    },
    {
      questionId: 'Q11', displayName: '平均の求め方（短答）', area: 'データの活用', aspect: '知',
      questionType: '短答式', scoringType: '自動採点', scoringRule: '', maxScore: 1, diff: 0.05,
      correctAnswer: '14個', showCorrectAnswer: true,
      prefRate: 57.8, prefChoiceRates: { __correct__: 57.8, __incorrect__: 33.4, __blank__: 8.8 }
    },
    {
      questionId: 'Q12', displayName: '資料をもとにした判断理由', area: 'データの活用', aspect: '思',
      questionType: '記述式', scoringType: '手動採点', scoringRule: '', maxScore: 2, diff: 1.05,
      answerTypes: [
        { code: '1', label: '正答（数値比較で根拠記述）', correct: true, isBlank: false },
        { code: '2', label: '類型2（印象のみ・数値不足）', correct: false, isBlank: false },
        { code: '3', label: '類型3（誤った値の引用）', correct: false, isBlank: false },
        { code: '0', label: '無解答', correct: false, isBlank: true }
      ],
      prefRate: 32.5, prefChoiceRates: { '1': 32.5, '2': 31.8, '3': 19.2, '0': 16.5 }
    }
  ];
}

function demoSigmoid(x) {
  return 1 / (1 + Math.exp(-x));
}

function applySubjectDemoData() {
  const rng = createDemoRng(20260401);
  const schoolRole = isSchoolRole();
  const schools = getDemoElementarySchools();
  const targetSchools = schoolRole ? [schools[0]] : schools;
  const specs = getDemoSubjectQuestionSpecs();

  // 1. マスタ設定
  masterConfig = createDefaultMasterConfig();
  masterConfig.hasSettings = true;
  masterConfig.formatVersion = '1';
  masterConfig.schoolType = '小学校';
  masterConfig.surveyYear = 'R8';
  masterConfig.surveyName = '【体験版】令和8年度 小学校学力調査';
  masterConfig.subjectCount = 1;
  masterConfig.questionnaireEnabled = false;
  masterConfig.questionEnabled = false;
  masterConfig.maintenanceTabVisible = false;
  masterConfig.subject1Name = '算数';
  masterConfig.subject1CsvLabel = '算数CSV（体験版）';
  masterConfig.targetSubjectSlot = '教科1';
  masterConfig.targetSubjectName = '算数';
  masterConfig.selectedMasterSheet = '問題マスタ_教科1（体験版）';
  masterConfig.selectedPrefSheet = '県データ_教科1（体験版）';
  masterConfig.selectedChoiceSheet = '選択肢マスタ（体験版）';
  masterConfig.selectedAnswerTypeSheet = '解答類型マスタ（体験版）';
  masterSource = '体験版サンプルデータ / 問題マスタ_教科1（体験版）';

  // 2. 問題・選択肢・解答類型マスタ
  resetMasterData();
  specs.forEach((sp, idx) => {
    const csvItemKey = `DEMO_MATH_${sp.questionId}`;
    const m = {
      order: idx + 1,
      enabled: true,
      questionId: sp.questionId,
      displayName: sp.displayName,
      subject: '算数',
      area: sp.area,
      aspect: sp.aspect,
      questionType: sp.questionType,
      scoringType: sp.scoringType,
      scoringRule: sp.scoringRule || '',
      csvType: '教科',
      csvItemKey,
      csvItemOccurrence: 1,
      responseKey: 'RESPONSE',
      responseNumber: '1',
      aggregationUnit: '問題単位',
      maxScore: sp.maxScore,
      correctAnswer: sp.correctAnswer || '',
      showCorrectAnswer: !!sp.showCorrectAnswer,
      answerLabel: ''
    };
    questionMasterList.push(m);
    scoreMasters.push(m);
    questionMasterMap[m.questionId] = m;
    areaMap[m.questionId] = m.area;
    aspectMap[m.questionId] = m.aspect;
    correctAnswersMaster[m.questionId] = m.correctAnswer;
    answerDisplayMap[m.questionId] = m.showCorrectAnswer;
    masterStats.total++;
    masterStats.enabled++;
    masterStats.scoreTargets++;
    if (masterStats.samples.length < 12) masterStats.samples.push(m);

    if (sp.choices && sp.choices.length) {
      const compKey = choiceCompositeKey(csvItemKey, 1, 'RESPONSE');
      choiceMasterMap[compKey] = [];
      sp.choices.forEach((ch, ci) => {
        const rec = {
          questionId: m.questionId,
          csvItemKey,
          csvItemOccurrence: 1,
          responseKey: 'RESPONSE',
          code: ch.code,
          label: ch.label,
          correct: ch.correct,
          order: ci + 1,
          note: '',
          answerValue: ch.code,
          displayValue: ch.label,
          displayOrder: ci + 1,
          isCorrect: ch.correct
        };
        choiceMasterList.push(rec);
        choiceMasterMap[compKey].push(rec);
        choiceDisplayMap[makeChoiceKey(csvItemKey, 1, 'RESPONSE', ch.code)] = ch.label;
        choiceDisplayMapNoResp[makeChoiceKeyNoResp(csvItemKey, 1, ch.code)] = ch.label;
        if (ch.correct) {
          const ck = `${csvItemKey}|1|RESPONSE`;
          choiceCorrectMap[ck] = choiceCorrectMap[ck] ? `${choiceCorrectMap[ck]}、${ch.label}` : ch.label;
          if (!choiceCorrectMap[`${csvItemKey}|1|`]) choiceCorrectMap[`${csvItemKey}|1|`] = choiceCorrectMap[ck];
        }
        choiceStats.total++;
        choiceStats.withDisplay++;
        if (ch.correct) choiceStats.withCorrect++;
      });
    }

    if (sp.answerTypes && sp.answerTypes.length) {
      answerTypeMasterMap[csvItemKey] = [];
      sp.answerTypes.forEach((at, ai) => {
        const rec = {
          csvItemKey,
          code: at.code,
          label: at.label,
          correct: at.correct,
          order: ai + 1,
          isAnswerType: true,
          isBlank: at.isBlank
        };
        answerTypeMasterList.push(rec);
        answerTypeMasterMap[csvItemKey].push(rec);
        answerTypeStats.total++;
        if (rec.correct) answerTypeStats.correct++;
        if (rec.isBlank) answerTypeStats.blank++;
      });
    }
  });

  questionList = scoreMasters.map(x => x.questionId);
  aspectsList = [...new Set(scoreMasters.map(q => q.aspect).filter(Boolean))];
  areasList = [...new Set(scoreMasters.map(q => q.area).filter(Boolean))];
  overallMaxScore = scoreMasters.reduce((s, m) => s + parseNumber(m.maxScore, 1), 0);

  // 3. 学校コード表・名簿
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

  // 4. CSVヘッダー構築
  csvHeaders = ['調査用児童生徒番号_調査用児童生徒番号', '最終回受検フラグ', '問題の合計得点', '問題の満点'];
  scoreMasters.forEach(m => {
    csvHeaders.push(
      `${m.csvItemKey}-得点`,
      `${m.csvItemKey}-満点`,
      `${m.csvItemKey}-採点形式`,
      `${m.csvItemKey}-ページ滞在時間累計(秒数)`,
      `${m.csvItemKey}_${m.responseKey}-解答内容`,
      `${m.csvItemKey}_${m.responseKey}-正誤`,
      `${m.csvItemKey}_${m.responseKey}-解答類型`
    );
  });

  // 5. 生徒ごとの解答行を生成（決定論的）
  allRows = [];
  let globalStudentCounter = 0;

  targetSchools.forEach(sc => {
    let schoolSeq = 0;
    sc.classes.forEach((clsSize, clsIdx) => {
      const groupName = String(clsIdx + 1);
      const classBias = clsIdx === 0 ? 0.12 : clsIdx === 1 ? -0.02 : -0.18;

      for (let num = 1; num <= clsSize; num++) {
        schoolSeq++;
        globalStudentCounter++;
        const answerId = `${sc.code}${String(schoolSeq).padStart(3, '0')}A`;
        const studentName = `生徒${sc.idx}-${String(schoolSeq).padStart(2, '0')}`;
        const studentObj = { answerId, name: studentName, group: groupName, number: String(num), grade: '5', schoolCode: sc.code };
        studentInfoMap[answerId] = studentObj;
        studentGroupMap[answerId] = { answerId, group: groupName };
        rosterGroupStats.totalRows++;
        rosterGroupStats.groups.add(groupName);

        // 標準正規近似（Box-Muller代替の簡易3回和）
        const z = (rng() + rng() + rng() - 1.5) * 1.9;
        const ability = sc.bias + classBias + z;

        const qCells = [];
        let totalScore = 0;

        specs.forEach((sp, qIdx) => {
          const m = scoreMasters[qIdx];
          const pCorrect = demoSigmoid(ability - sp.diff);
          const isOk = rng() < pCorrect;
          const isBlank = !isOk && rng() < (sp.questionType === '記述式' ? 0.32 : sp.questionType === '短答式' ? 0.22 : 0.08);
          let ansText = '';
          let ansType = '1';
          let score = isOk ? sp.maxScore : 0;

          if (sp.questionType === '選択式') {
            const correctChoice = sp.choices.find(c => c.correct).code;
            const wrongChoices = sp.choices.filter(c => !c.correct).map(c => c.code);
            if (isBlank) {
              ansText = '';
              ansType = '0';
            } else if (isOk) {
              ansText = correctChoice;
              ansType = '1';
            } else {
              ansText = wrongChoices[Math.floor(rng() * wrongChoices.length)];
              ansType = '2';
            }
          } else if (sp.questionType === '複数選択式') {
            const correctCodes = sp.choices.filter(c => c.correct).map(c => c.code);
            const wrongCodes = sp.choices.filter(c => !c.correct).map(c => c.code);
            if (isBlank) {
              ansText = '';
              ansType = '0';
            } else if (isOk) {
              ansText = correctCodes.join(';');
              ansType = '1';
            } else if (rng() < 0.55) {
              ansText = correctCodes[0];
              ansType = '2';
            } else {
              ansText = `${correctCodes[0]};${wrongCodes[Math.floor(rng() * wrongCodes.length)]}`;
              ansType = '2';
            }
          } else if (sp.questionType === '短答式') {
            if (isBlank) {
              ansText = '';
              ansType = '0';
            } else if (isOk) {
              ansText = sp.correctAnswer;
              ansType = '1';
            } else {
              ansText = sp.questionId === 'Q6' ? (rng() < 0.5 ? '60 cm³' : '100 cm³') : (rng() < 0.5 ? '12個' : '16個');
              ansType = '2';
            }
          } else {
            // 記述式（解答類型あり）
            if (isBlank) {
              ansText = '';
              ansType = '0';
            } else if (isOk) {
              ansText = '（体験版：根拠を示した正答例）';
              ansType = '1';
            } else {
              ansType = rng() < 0.6 ? '2' : '3';
              ansText = ansType === '2' ? '（体験版：説明不足の記述例）' : '（体験版：誤りの記述例）';
            }
          }

          // 滞在時間：記述式・正答はやや長め、数名だけ0秒除外と600秒超のデモデータ
          let sec;
          if (globalStudentCounter % 47 === 0 && qIdx === 4) {
            sec = 0;
          } else if (globalStudentCounter === 12 && qIdx === 8) {
            sec = 628.4;
          } else if (isBlank) {
            sec = Math.max(4, Math.round((8 + rng() * 24) * 10) / 10);
          } else if (sp.questionType === '記述式') {
            sec = Math.round(((isOk ? 75 : 42) + rng() * 95) * 10) / 10;
          } else if (isOk) {
            sec = Math.round((24 + rng() * 58) * 10) / 10;
          } else {
            sec = Math.round((12 + rng() * 52) * 10) / 10;
          }

          totalScore += score;
          qCells.push(
            String(score),
            String(sp.maxScore),
            sp.scoringType,
            String(sec),
            ansText,
            isOk ? '正' : '誤',
            ansType
          );
        });

        const rowCells = [answerId, '○', String(totalScore), String(overallMaxScore), ...qCells];
        allRows.push(makeCsvRowObject(csvHeaders, rowCells));
      }
    });
  });

  hasStudentNames = Object.keys(studentInfoMap).length > 0;
  isRosterGroupAvailable = Object.keys(studentGroupMap).length > 0;

  // 6. 県基準データ（体験版）
  const prefN = 1200;
  const prefDistWeights = [0.6, 1.2, 2.3, 3.8, 5.5, 7.6, 9.8, 11.4, 12.6, 12.2, 10.6, 8.4, 6.4, 4.4, 3.2];
  const wSum = prefDistWeights.reduce((a, b) => a + b, 0);
  const prefDistCounts = prefDistWeights.map(w => Math.round(prefN * w / wSum));
  const diffCount = prefN - prefDistCounts.reduce((a, b) => a + b, 0);
  prefDistCounts[8] += diffCount;

  const prefScores = [];
  prefDistCounts.forEach((cnt, pt) => {
    for (let i = 0; i < cnt; i++) prefScores.push(pt);
  });
  const prefMean = prefScores.reduce((a, b) => a + b, 0) / prefN;

  prefStats = {
    loaded: true,
    targetCode: 'pref',
    targetName: '県全体（体験版基準）',
    surveyTitle: masterConfig.surveyName,
    sourceSheet: '県データ_教科1（体験版）',
    prefSheetName: '県データ_教科1（体験版）',
    participantCount: prefN,
    summary: {
      participantCount: prefN,
      averageScore: Number(prefMean.toFixed(1)),
      averageRate: Number((prefMean / overallMaxScore * 100).toFixed(1)),
      maxScore: overallMaxScore,
      minScore: 0,
      q1: quartile(prefScores, 0.25),
      median: quartile(prefScores, 0.5),
      q3: quartile(prefScores, 0.75),
      fullScore: overallMaxScore
    },
    questionRates: {},
    questionAreas: {},
    choiceRates: {},
    choiceCounts: {},
    choiceDenoms: {},
    scoreDist: prefDistCounts.map((count, pt) => ({ start: pt, end: pt, count, denom: prefN })),
    questionnaireDist: {},
    counts: { summary: 9, question: specs.length, choice: 0, scoreDist: prefDistCounts.length, questionnaire: 0, title: 0 },
    issues: [],
    samples: [],
    matchedQuestions: specs.length,
    missingQuestions: [],
    areaMismatches: [],
    invalidRates: []
  };

  specs.forEach(sp => {
    prefStats.questionRates[sp.questionId] = sp.prefRate;
    prefStats.questionAreas[sp.questionId] = sp.area;
    if (prefStats.samples.length < 8) prefStats.samples.push({ q: sp.questionId, area: sp.area, rate: sp.prefRate });
    if (sp.prefChoiceRates) {
      Object.entries(sp.prefChoiceRates).forEach(([code, rate]) => {
        const key = `${sp.questionId}||${code}`;
        prefStats.choiceRates[key] = rate;
        prefStats.choiceCounts[key] = Math.round(prefN * rate / 100);
        prefStats.choiceDenoms[key] = prefN;
        prefStats.counts.choice++;
      });
    }
  });

  // 7. 読み込み済みフラグを立てて既存パイプラインへ合流
  csvStats.rawRows = allRows.length;
  isMasterLoaded = true;
  isSubjectConfirmed = true;
  isCsvLoaded = true;
  isRosterLoaded = true;
  defaultReportsInitialized = false;

  computeCsvHeaderMatchStats();
  applyMaintenanceTabVisibility();
  updateDashboardTitle();
  buildAnalysisRows();
  updateMasterPanel();
  updatePrefPanel();
  updateCodePanel();
  updateScopePanel();
  updateDashboard();
  return true;
}