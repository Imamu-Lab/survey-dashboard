(function(){
  const aiDrawerState = {
    open: false,
    wide: false,
    isManuallyEdited: false,
    lastContextKey: '',
    lastGeneratedText: '',
    presetByTab: {},
    defaultIncludeChildLabel: '',
    defaultIncludeAllChoicesLabel: ''
  };

  function isQuestionModeActive() {
    return typeof isQuestionMode === 'function' && isQuestionMode();
  }

  function getActivePromptConfig() {
    if (isQuestionModeActive() && typeof AI_QUESTION_PROMPT_CONFIG !== 'undefined') {
      return AI_QUESTION_PROMPT_CONFIG;
    }
    return AI_PROMPT_CONFIG;
  }

  function getActiveTabId() {
    const activeView = document.querySelector('.view-section.active');
    return activeView ? activeView.id : 'files';
  }

  function isRestrictedTab(tabId) {
    return typeof isPersonalRestrictedTab === 'function'
      ? isPersonalRestrictedTab(tabId)
      : (tabId === 'personal' || tabId === 'dotplot' || tabId === 'spTable');
  }

  function isTriggerDisabledTab(tabId) {
    return tabId === 'files' || tabId === 'status' || isRestrictedTab(tabId);
  }

  function formatSignedDiff(val, unit = 'pt') {
    if (!Number.isFinite(val)) return '-';
    const rounded = Number(val.toFixed(1));
    const prefix = rounded > 0 ? '+' : '';
    return `${prefix}${rounded.toFixed(1)}${unit}`;
  }

  function formatPctValue(val) {
    return Number.isFinite(val) ? Number(val).toFixed(1) + '%' : '-';
  }

  function formatNumValue(val, digits = 1, unit = '') {
    return Number.isFinite(val) ? Number(val).toFixed(digits) + unit : '-';
  }

  function mdCell(v) {
    return String(v ?? '').replace(/\|/g, '｜').replace(/\r?\n/g, ' ');
  }

  function getAnonUnitName(unit) {
    if (unit === 'pref') return '県データ';
    if (unit === 'csv-all') return isSchoolRole() ? '学校全体' : '読み込んだCSV全体';
    if (unit === 'office') return '対象教育事務所';
    if (unit === 'school') return '対象学校';
    if (unit === 'class') return '対象クラス';
    return '対象市町村';
  }

  function getParentBelongingText(unit, target, sampleRows) {
    if (!target || unit === 'pref' || unit === 'csv-all' || unit === 'office') return '';
    let rows = sampleRows && sampleRows.length ? sampleRows : [];
    if (!rows.length) {
      if (isQuestionModeActive() && typeof filterQuestionRowsByUnit === 'function') {
        rows = filterQuestionRowsByUnit(unit, target) || [];
      } else if (typeof getRowsForRegionSelection === 'function') {
        rows = getRowsForRegionSelection(unit, target) || [];
      }
    }
    const first = rows && rows[0] ? rows[0] : {};
    const info = first.schoolCode && schoolCodeMap ? (schoolCodeMap[first.schoolCode] || {}) : {};
    const office = first.office || info.office || '';
    const muni = first.municipality || info.municipality || '';
    const school = first.schoolName || info.schoolName || '';
    if (unit === 'municipality') return office ? `所属教育事務所: ${office}` : '';
    if (unit === 'school') {
      const joined = [office, muni].filter(Boolean).join(' / ');
      return joined ? `所属: ${joined}` : '';
    }
    if (unit === 'class') {
      const joined = [office, muni, school].filter(Boolean).join(' / ');
      return joined ? `所属: ${joined}` : '';
    }
    return '';
  }

  /* =========================================================
     教科調査用 AIデータビルダー（admin / school）
     ========================================================= */
  function getPrefSummaryMetricsForAi() {
    if (!prefStats || !prefStats.loaded) {
      return { loaded: false, count: NaN, avgScore: NaN, fullScore: NaN, avgRate: NaN };
    }
    const count = parseNumber(prefStats.summary.participantCount, NaN);
    const avgScore = parseNumber(prefStats.summary.averageScore, NaN);
    const fullScore = parseNumber(prefStats.summary.fullScore, NaN);
    const storedRate = parseNumber(prefStats.summary.averageRate, NaN);
    const denom = Number.isFinite(fullScore) && fullScore > 0 ? fullScore : parseNumber(overallMaxScore, NaN);
    const avgRate = Number.isFinite(storedRate)
      ? storedRate
      : (Number.isFinite(avgScore) && Number.isFinite(denom) && denom > 0 ? avgScore / denom * 100 : NaN);
    return { loaded: true, count, avgScore, fullScore: denom, avgRate };
  }

  function buildScoreDistSummaryLines(rows, maxScoreInput) {
    const max = Math.max(0, Math.ceil(parseNumber(maxScoreInput, 0) || parseNumber(prefStats.summary.fullScore, 0) || 0));
    if (!rows || !rows.length || max <= 0) return [];
    const dist = buildRegionScoreDistributionData(rows);
    const hasPref = !!(prefStats.loaded && prefStats.scoreDist.length && Array.isArray(dist.prefData));
    const lines = [];
    if (max <= 15) {
      lines.push(hasPref ? '| 得点 | 対象割合 | 県割合 | 県差 |' : '| 得点 | 対象割合 |');
      lines.push(hasPref ? '| --- | ---: | ---: | ---: |' : '| --- | ---: |');
      for (let i = 0; i < dist.labels.length; i++) {
        const localV = Number(dist.regionData[i]);
        const prefV = hasPref && dist.prefData[i] != null ? Number(dist.prefData[i]) : NaN;
        if (hasPref) {
          lines.push(`| ${dist.labels[i]}点 | ${formatPctValue(localV)} | ${formatPctValue(prefV)} | ${Number.isFinite(prefV) ? formatSignedDiff(localV - prefV) : '-'} |`);
        } else {
          lines.push(`| ${dist.labels[i]}点 | ${formatPctValue(localV)} |`);
        }
      }
      return lines;
    }
    const step = max <= 30 ? 3 : max <= 60 ? 5 : 10;
    lines.push(hasPref ? '| 得点帯 | 対象割合 | 県割合 | 県差 |' : '| 得点帯 | 対象割合 |');
    lines.push(hasPref ? '| --- | ---: | ---: | ---: |' : '| --- | ---: |');
    for (let start = 0; start <= max; start += step) {
      const end = Math.min(max, start + step - 1);
      let localSum = 0;
      let prefSum = 0;
      let prefCount = 0;
      for (let pt = start; pt <= end; pt++) {
        localSum += Number(dist.regionData[pt] || 0);
        if (hasPref && dist.prefData[pt] != null) {
          prefSum += Number(dist.prefData[pt]);
          prefCount++;
        }
      }
      const bandLabel = start === end ? `${start}点` : `${start}〜${end}点`;
      if (hasPref) {
        const prefBand = prefCount > 0 ? prefSum : NaN;
        lines.push(`| ${bandLabel} | ${formatPctValue(localSum)} | ${formatPctValue(prefBand)} | ${Number.isFinite(prefBand) ? formatSignedDiff(localSum - prefBand) : '-'} |`);
      } else {
        lines.push(`| ${bandLabel} | ${formatPctValue(localSum)} |`);
      }
    }
    return lines;
  }

  function buildBoxAndLayerSectionLines(rows) {
    const lines = [];
    const localBox = computeBoxStatsFromRows(rows);
    const prefBox = getPrefBoxStatsAdmin();
    if (localBox || prefBox) {
      lines.push('### 得点分布の要約（箱ひげ図・五数要約）');
      lines.push('| 区分 | 最小値 | Q1 | 中央値 | Q3 | 最大値 | 四分位範囲(IQR) |');
      lines.push('| --- | ---: | ---: | ---: | ---: | ---: | ---: |');
      if (localBox) {
        const iqr = Number(localBox.q3) - Number(localBox.q1);
        lines.push(`| 表示対象 | ${formatNumValue(localBox.min)} | ${formatNumValue(localBox.q1)} | ${formatNumValue(localBox.median)} | ${formatNumValue(localBox.q3)} | ${formatNumValue(localBox.max)} | ${formatNumValue(iqr)} |`);
      }
      if (prefBox) {
        const iqr = Number(prefBox.q3) - Number(prefBox.q1);
        lines.push(`| 県データ | ${formatNumValue(prefBox.min)} | ${formatNumValue(prefBox.q1)} | ${formatNumValue(prefBox.median)} | ${formatNumValue(prefBox.q3)} | ${formatNumValue(prefBox.max)} | ${formatNumValue(iqr)} |`);
      }
      lines.push('');
    }

    const layerData = buildRegionScoreLayerData(rows);
    if (layerData && layerData.valid) {
      lines.push('### 得点層分布（県四分位基準：A層=上位 〜 D層=下位）');
      const hasPrefLayer = Array.isArray(layerData.prefData);
      lines.push(hasPrefLayer ? '| 得点層 | 対象割合 | 県割合 | 県差 |' : '| 得点層 | 対象割合 |');
      lines.push(hasPrefLayer ? '| --- | ---: | ---: | ---: |' : '| --- | ---: |');
      for (let i = 0; i < layerData.labels.length; i++) {
        const lv = Number(layerData.regionData[i]);
        const pv = hasPrefLayer ? Number(layerData.prefData[i]) : NaN;
        if (hasPrefLayer) {
          lines.push(`| ${layerData.labels[i]} | ${formatPctValue(lv)} | ${formatPctValue(pv)} | ${Number.isFinite(pv) ? formatSignedDiff(lv - pv) : '-'} |`);
        } else {
          lines.push(`| ${layerData.labels[i]} | ${formatPctValue(lv)} |`);
        }
      }
      lines.push('');
    }

    const distLines = buildScoreDistSummaryLines(rows, overallMaxScore);
    if (distLines.length) {
      lines.push('### 得点帯別の人数割合（得点分布）');
      lines.push(...distLines);
      lines.push('');
    }
    return lines;
  }

  function buildAspectSectionLines(rows) {
    const aspectValidation = getAspectValidation();
    const aspectLabels = getAspectLabels();
    const lines = ['### 観点別平均正答率'];
    if (!aspectLabels.length) {
      if (aspectValidation.unexpected.length) {
        lines.push(`- 観点別の想定外値があるため未集計（${aspectValidation.unexpected.join('、')}）`);
      } else {
        lines.push('- この教科では観点別の情報は設定されていません。');
      }
      lines.push('');
      return lines;
    }
    const localAspect = getCsvAspectRateData(rows, aspectLabels);
    const prefAspect = getPrefAspectRateData(aspectLabels);
    const hasPref = Array.isArray(prefAspect);
    lines.push(hasPref ? '| 観点 | 対象正答率 | 県正答率 | 県差 |' : '| 観点 | 対象正答率 |');
    lines.push(hasPref ? '| --- | ---: | ---: | ---: |' : '| --- | ---: |');
    aspectLabels.forEach((label, i) => {
      const lv = localAspect[i] == null ? NaN : Number(localAspect[i]);
      const pv = hasPref && prefAspect[i] != null ? Number(prefAspect[i]) : NaN;
      if (hasPref) {
        lines.push(`| ${label} | ${formatPctValue(lv)} | ${formatPctValue(pv)} | ${Number.isFinite(lv) && Number.isFinite(pv) ? formatSignedDiff(lv - pv) : '-'} |`);
      } else {
        lines.push(`| ${label} | ${formatPctValue(lv)} |`);
      }
    });
    lines.push('');
    return lines;
  }

  function buildAreaSectionLines(areaLabels, localRates, prefRates) {
    const lines = ['### 領域別平均正答率'];
    if (!areaLabels.length) {
      lines.push('- 領域別の情報は設定されていません。', '');
      return lines;
    }
    const hasPref = Array.isArray(prefRates);
    lines.push(hasPref ? '| 領域 | 対象平均正答率 | 県平均正答率 | 県差 |' : '| 領域 | 対象平均正答率 |');
    lines.push(hasPref ? '| --- | ---: | ---: | ---: |' : '| --- | ---: |');
    areaLabels.forEach((area, i) => {
      const lv = localRates[i] == null ? NaN : Number(localRates[i]);
      const pv = hasPref && prefRates[i] != null ? Number(prefRates[i]) : NaN;
      if (hasPref) {
        lines.push(`| ${mdCell(area)} | ${formatPctValue(lv)} | ${formatPctValue(pv)} | ${Number.isFinite(lv) && Number.isFinite(pv) ? formatSignedDiff(lv - pv) : '-'} |`);
      } else {
        lines.push(`| ${mdCell(area)} | ${formatPctValue(lv)} |`);
      }
    });
    lines.push('');
    return lines;
  }

  function buildQuestionSectionLines(localRates, prefRates) {
    const lines = ['### 問題別正答率'];
    if (!questionList.length) {
      lines.push('- 集計対象の問題がありません。', '');
      return lines;
    }
    const hasPref = Array.isArray(prefRates);
    const hasAspect = getAspectLabels().length > 0;
    const cols = ['問題番号', '表示名', '領域'];
    if (hasAspect) cols.push('観点');
    cols.push('問題形式', '満点', '対象正答率');
    if (hasPref) cols.push('県正答率', '県差');

    lines.push('| ' + cols.join(' | ') + ' |');
    lines.push('| ' + cols.map(c => (c === '満点' || c.includes('正答率') || c === '県差') ? '---:' : '---').join(' | ') + ' |');

    questionList.forEach((q, i) => {
      const m = questionMasterMap[q] || {};
      const lv = localRates[i] == null ? NaN : Number(localRates[i]);
      const pv = hasPref && prefRates[i] != null ? Number(prefRates[i]) : NaN;
      const row = [
        mdCell(q),
        mdCell(cleanText(m.displayName) || q),
        mdCell(cleanText(m.area) || '-')
      ];
      if (hasAspect) row.push(mdCell(cleanText(m.aspect) || '-'));
      row.push(mdCell(cleanText(m.questionType) || '-'));
      row.push(String(getQuestionMaxScore(m)));
      row.push(formatPctValue(lv));
      if (hasPref) {
        row.push(formatPctValue(pv));
        row.push(Number.isFinite(lv) && Number.isFinite(pv) ? formatSignedDiff(lv - pv) : '-');
      }
      lines.push('| ' + row.join(' | ') + ' |');
    });
    lines.push('');
    return lines;
  }

  function buildChildSummarySectionLines(title, groupItems, prefAvgRate, anonymize, anonPrefix) {
    if (!groupItems || !groupItems.length) return [];
    const lines = [`### ${title}`];
    if (anonymize) {
      lines.push(`- ※匿名化ON：グラフ・一覧の表示順に合わせて「${anonPrefix}1, ${anonPrefix}2…」の仮名に置換しています。`);
    }
    const avgs = groupItems.map(g => g.avgRate).filter(Number.isFinite);
    if (avgs.length) {
      const minA = Math.min(...avgs);
      const maxA = Math.max(...avgs);
      lines.push(`- 対象数: ${groupItems.length}件 / 平均正答率の範囲: ${minA.toFixed(1)}% 〜 ${maxA.toFixed(1)}%（最大・最小差 ${(maxA - minA).toFixed(1)}pt）`);
    }
    const qValid = getPrefQuartileValues().valid;
    const hasPrefAvg = Number.isFinite(prefAvgRate);
    const headers = ['対象名', '人数', '平均正答率'];
    if (hasPrefAvg) headers.push('県平均との差');
    if (qValid) headers.push('A層', 'B層', 'C層', 'D層');
    lines.push('| ' + headers.join(' | ') + ' |');
    lines.push('| ' + headers.map(h => h === '対象名' ? '---' : '---:').join(' | ') + ' |');

    groupItems.forEach((g, idx) => {
      const displayName = anonymize ? `${anonPrefix}${idx + 1}` : mdCell(g.name);
      const cells = [displayName, `${g.count}人`, formatPctValue(g.avgRate)];
      if (hasPrefAvg) {
        cells.push(Number.isFinite(g.avgRate) ? formatSignedDiff(g.avgRate - prefAvgRate) : '-');
      }
      if (qValid) {
        const layers = g.layers || [NaN, NaN, NaN, NaN];
        cells.push(...layers.map(v => formatPctValue(v)));
      }
      lines.push('| ' + cells.join(' | ') + ' |');
    });
    lines.push('');
    return lines;
  }

  function buildOverallAiData(options) {
    if (!isCsvLoaded || !isRosterLoaded || !isMasterLoaded || !analysisRows.length) {
      return { ready: false, reason: 'not_loaded', contextLabel: '全体レポート（未読み込み）', count: 0 };
    }
    const count = analysisRows.length;
    const rates = analysisRows.map(x => scoreRate(x.totalScore, x.maxScore));
    const scores = analysisRows.map(x => parseNumber(x.totalScore, 0));
    const avgRate = count ? rates.reduce((a, b) => a + b, 0) / count : NaN;
    const avgScore = count ? scores.reduce((a, b) => a + b, 0) / count : NaN;
    const pref = getPrefSummaryMetricsForAi();

    const qCorrect = Array(questionList.length).fill(0);
    analysisRows.forEach(st => questionList.forEach((q, i) => {
      if (st.responses[q]?.isCorrect) qCorrect[i]++;
    }));
    const qRates = qCorrect.map(c => count ? Number((c / count * 100).toFixed(1)) : null);
    const prefQRates = getOverallPrefQuestionRates();

    const areaLabels = [...new Set(questionList.map(q => areaMap[q]).filter(Boolean))];
    const areaScores = {}, areaMax = {};
    areaLabels.forEach(a => { areaScores[a] = 0; areaMax[a] = 0; });
    analysisRows.forEach(st => questionList.forEach(q => {
      const a = areaMap[q];
      const r = st.responses[q];
      if (!a || !r || areaScores[a] === undefined) return;
      const sc = parseNumber(r.score, NaN);
      const mx = parseNumber(r.maxScore, NaN);
      if (Number.isFinite(sc) && Number.isFinite(mx) && mx > 0) {
        areaScores[a] += sc;
        areaMax[a] += mx;
      }
    }));
    const areaRates = areaLabels.map(a => areaMax[a] > 0 ? Number((areaScores[a] / areaMax[a] * 100).toFixed(1)) : null);
    const prefAreaRates = getOverallPrefAreaRates(areaLabels);

    const lines = [
      '### 基本情報',
      `- 調査名: ${getSurveyTitle()}`,
      ...(masterConfig?.hasSettings ? [
        `- 校種／年度: ${masterConfig.schoolType || '-'} / ${masterConfig.surveyYear || '-'}`,
        `- 対象教科: ${masterConfig.targetSubjectName || '-'}`
      ] : []),
      `- レポート種別: 全体レポート（${isSchoolRole() ? '学校全体' : '読み込んだ解答CSV全体'}）`,
      `- 受検者数(N): ${count}人`,
      `- 全体平均正答率: ${formatPctValue(avgRate)}（平均点 ${formatNumValue(avgScore)}点 / 満点 ${overallMaxScore}点）`
    ];
    if (pref.loaded) {
      const diffStr = Number.isFinite(avgRate) && Number.isFinite(pref.avgRate) ? ` / 県との差 ${formatSignedDiff(avgRate - pref.avgRate)}` : '';
      lines.push(`- 県データ基準: 県受検者数 ${Number.isFinite(pref.count) ? pref.count + '人' : '-'} / 県平均正答率 ${formatPctValue(pref.avgRate)}（県平均点 ${formatNumValue(pref.avgScore)}点）${diffStr}`);
    } else {
      lines.push('- 県データ基準: 未読み込み（CSV内集計のみ）');
    }
    if (count < 15) {
      lines.push(`- ※留意事項: 分析対象が${count}人と少人数のため、割合の解釈にはばらつきの影響を考慮してください。`);
    }
    lines.push('');

    lines.push(...buildBoxAndLayerSectionLines(analysisRows));
    lines.push(...buildAspectSectionLines(analysisRows));
    lines.push(...buildAreaSectionLines(areaLabels, areaRates, prefAreaRates));
    lines.push(...buildQuestionSectionLines(qRates, prefQRates));

    const isClassMode = isSchoolRole() && isClassUnitAvailable();
    const isSchoolUnit = !isClassMode && scopeStats.municipalities.size <= 1;
    const groups = {};
    analysisRows.forEach(st => {
      const key = isClassMode
        ? (st.group || '')
        : isSchoolUnit
          ? (st.schoolName || st.schoolCode)
          : (st.municipality || '未設定');
      if (!key) return;
      if (!groups[key]) groups[key] = [];
      groups[key].push(st);
    });
    const sortedLabels = Object.keys(groups).sort((a, b) =>
      isClassMode ? naturalGroupCompare(a, b) : String(a).localeCompare(String(b), 'ja')
    );
    const hasChildGroups = sortedLabels.length > 0;
    if (options.includeChildren && hasChildGroups) {
      const groupItems = sortedLabels.map(key => {
        const rows = groups[key];
        const ld = buildRegionScoreLayerData(rows);
        return {
          name: isClassMode ? formatGroupLabel(key) : key,
          count: rows.length,
          avgRate: calcRowsAverageRate(rows),
          layers: ld.valid ? ld.regionData : null
        };
      });
      const title = isClassMode ? 'クラス別サマリー' : isSchoolUnit ? '学校別サマリー' : '市町村教育委員会別サマリー';
      const prefix = isClassMode ? 'クラス' : isSchoolUnit ? '学校' : '市町村';
      lines.push(...buildChildSummarySectionLines(title, groupItems, pref.avgRate, options.anonymize, prefix));
    }

    return {
      ready: true,
      contextLabel: `全体レポート（${isSchoolRole() ? '学校全体' : '読み込んだCSV全体'}）`,
      contextKeyExtra: `overall::${count}`,
      count,
      hasChildren: hasChildGroups,
      dataText: lines.join('\n').trim()
    };
  }

  function buildRegionAiData(options) {
    if (!isCsvLoaded || !isRosterLoaded || !isMasterLoaded || !analysisRows.length) {
      return { ready: false, reason: 'not_loaded', contextLabel: '選択レポート（未読み込み）', count: 0 };
    }
    const unit = document.getElementById('regionUnitSelect')?.value || 'municipality';
    const target = document.getElementById('regionTargetSelect')?.value || '';
    if (!target) {
      return { ready: false, reason: 'no_target', contextLabel: '選択レポート（対象未選択）', count: 0 };
    }
    const rows = getRowsForRegionSelection(unit, target);
    if (!rows.length) {
      return { ready: false, reason: 'empty_rows', contextLabel: `選択レポート（${getRegionUnitLabel(unit)}：データなし）`, count: 0 };
    }

    const unitLabel = getRegionUnitLabel(unit);
    const rawDisplayTarget = unit === 'class' ? formatGroupLabel(target) : target;
    const displayTargetName = options.anonymize ? getAnonUnitName(unit) : rawDisplayTarget;
    const count = rows.length;
    const avgRate = calcRowsAverageRate(rows);
    const scores = rows.map(st => parseNumber(st.totalScore, 0));
    const avgScore = count ? scores.reduce((a, b) => a + b, 0) / count : NaN;
    const pref = getPrefSummaryMetricsForAi();
    const belongingText = !options.anonymize ? getParentBelongingText(unit, target, rows) : '';

    const qRates = getRegionQuestionRateData(rows);
    const prefQRates = getPrefQuestionRateDataForAdmin();
    const areaLabels = [...new Set(questionList.map(q => areaMap[q]).filter(Boolean))];
    const areaRates = getRegionAreaRateData(rows);
    const prefAreaRates = getPrefAreaRateDataForAdmin();

    const lines = [
      '### 基本情報',
      `- 調査名: ${getSurveyTitle()}`,
      ...(masterConfig?.hasSettings ? [
        `- 校種／年度: ${masterConfig.schoolType || '-'} / ${masterConfig.surveyYear || '-'}`,
        `- 対象教科: ${masterConfig.targetSubjectName || '-'}`
      ] : []),
      `- レポート種別: 選択レポート（集計単位：${unitLabel}）`,
      `- 選択対象: ${displayTargetName}${options.anonymize ? '（匿名化済み）' : ''}`
    ];
    if (belongingText) lines.push(`- ${belongingText}`);
    lines.push(
      `- 受検者数(N): ${count}人`,
      `- 平均正答率: ${formatPctValue(avgRate)}（平均点 ${formatNumValue(avgScore)}点 / 満点 ${overallMaxScore}点）`
    );
    if (pref.loaded) {
      const diffStr = Number.isFinite(avgRate) && Number.isFinite(pref.avgRate) ? ` / 県との差 ${formatSignedDiff(avgRate - pref.avgRate)}` : '';
      lines.push(`- 県データ基準: 県受検者数 ${Number.isFinite(pref.count) ? pref.count + '人' : '-'} / 県平均正答率 ${formatPctValue(pref.avgRate)}（県平均点 ${formatNumValue(pref.avgScore)}点）${diffStr}`);
    } else {
      lines.push('- 県データ基準: 未読み込み（CSV内集計のみ）');
    }
    if (count < 15) {
      lines.push(`- ※留意事項: 選択対象の受検者数が${count}人と少人数のため、数名の解答で正答率が大きく変動します。`);
    }
    lines.push('');

    lines.push(...buildBoxAndLayerSectionLines(rows));
    lines.push(...buildAspectSectionLines(rows));
    lines.push(...buildAreaSectionLines(areaLabels, areaRates, prefAreaRates));
    lines.push(...buildQuestionSectionLines(qRates, prefQRates));

    const childTargets = (unit === 'office' || unit === 'municipality' || (unit === 'school' && isClassUnitAvailable()))
      ? getRegionExportTargets(unit, target)
      : [];
    const hasChildren = childTargets.length > 0;
    if (options.includeChildren && hasChildren) {
      const childItems = childTargets.map(t => {
        const ld = buildRegionScoreLayerData(t.rows);
        return {
          name: unit === 'office'
            ? (t.municipality || '未設定')
            : unit === 'school'
              ? formatGroupLabel(t.group || t.schoolName || '未設定')
              : (t.schoolName || t.schoolCode || '未設定'),
          count: t.rows.length,
          avgRate: t.rows.length ? calcRowsAverageRate(t.rows) : NaN,
          layers: ld.valid ? ld.regionData : null
        };
      });
      if (unit !== 'school') {
        childItems.sort((a, b) => String(a.name).localeCompare(String(b.name), 'ja'));
      }
      const title = unit === 'office'
        ? '管内市町村教育委員会別サマリー'
        : unit === 'school'
          ? '配下クラス別サマリー'
          : '配下学校別サマリー';
      const prefix = unit === 'office' ? '市町村' : unit === 'school' ? 'クラス' : '学校';
      lines.push(...buildChildSummarySectionLines(title, childItems, pref.avgRate, options.anonymize, prefix));
    }

    return {
      ready: true,
      contextLabel: `選択レポート（${unitLabel}：${displayTargetName}）`,
      contextKeyExtra: `region::${unit}::${target}`,
      count,
      hasChildren,
      dataText: lines.join('\n').trim()
    };
  }

  function getCompareAvgScoreForAi(unit, target) {
    if (unit === 'pref') {
      return getPrefSummaryMetricsForAi().avgScore;
    }
    const rows = getRowsForCompareSelection(unit, target) || [];
    if (!rows.length) return NaN;
    return rows.reduce((a, b) => a + parseNumber(b.totalScore, 0), 0) / rows.length;
  }

  function buildCompareAiData(options) {
    if (!isCsvLoaded || !isRosterLoaded || !isMasterLoaded || !analysisRows.length) {
      return { ready: false, reason: 'not_loaded', contextLabel: '比較レポート（未読み込み）', count: 0 };
    }
    const leftUnit = document.getElementById('compareLeftUnitSelect')?.value || 'pref';
    const leftTarget = document.getElementById('compareLeftTargetSelect')?.value || '';
    const rightUnit = document.getElementById('compareRightUnitSelect')?.value || 'csv-all';
    const rightTarget = document.getElementById('compareRightTargetSelect')?.value || '';
    const leftSummary = getCompareSummary(leftUnit, leftTarget);
    const rightSummary = getCompareSummary(rightUnit, rightTarget);

    if (!leftTarget || !rightTarget || !leftSummary.exists || !rightSummary.exists) {
      return { ready: false, reason: 'no_target', contextLabel: '比較レポート（対象未設定またはデータなし）', count: 0 };
    }

    const isSameTarget = (leftUnit === rightUnit && leftTarget === rightTarget);
    let leftName = leftSummary.label;
    let rightName = rightSummary.label;
    if (options.anonymize) {
      const leftFixed = (leftUnit === 'pref' || leftUnit === 'csv-all');
      const rightFixed = (rightUnit === 'pref' || rightUnit === 'csv-all');
      const leftBase = getAnonUnitName(leftUnit);
      const rightBase = getAnonUnitName(rightUnit);
      if (isSameTarget) {
        leftName = leftBase;
        rightName = rightBase;
      } else if (!leftFixed && !rightFixed && leftUnit === rightUnit) {
        leftName = leftBase + 'A';
        rightName = rightBase + 'B';
      } else {
        leftName = leftBase;
        rightName = rightBase;
      }
    }

    const leftCol = `左:${mdCell(leftName)}`;
    const rightCol = `右:${mdCell(rightName)}`;
    const leftAvgScore = getCompareAvgScoreForAi(leftUnit, leftTarget);
    const rightAvgScore = getCompareAvgScoreForAi(rightUnit, rightTarget);
    const fullScore = parseNumber(overallMaxScore, 0) || parseNumber(prefStats.summary.fullScore, 0) || 0;
    const minCount = Math.min(leftSummary.count || 0, rightSummary.count || 0);

    const lines = [
      '### 基本情報',
      `- 調査名: ${getSurveyTitle()}`,
      ...(masterConfig?.hasSettings ? [
        `- 校種／年度: ${masterConfig.schoolType || '-'} / ${masterConfig.surveyYear || '-'}`,
        `- 対象教科: ${masterConfig.targetSubjectName || '-'}`
      ] : []),
      '- レポート種別: 比較レポート（差はすべて「右対象 − 左対象」）',
      `- 満点: ${fullScore}点`
    ];
    if (isSameTarget) {
      lines.push('- ※補足: 左対象と右対象には同一の対象が選択されています。');
    }
    if (minCount > 0 && minCount < 15) {
      lines.push(`- ※留意事項: 比較対象の最小受検者数が${minCount}人と少人数のため、数名の回答で数値が大きく変動します。`);
    }
    lines.push('');

    lines.push('### 対象サマリー比較');
    lines.push('| 項目 | ' + leftCol + ' | ' + rightCol + ' | 差(右−左) |');
    lines.push('| --- | ---: | ---: | ---: |');
    lines.push(`| 集計単位 | ${mdCell(leftSummary.unitLabel)} | ${mdCell(rightSummary.unitLabel)} | - |`);
    if (!options.anonymize) {
      const lb = getParentBelongingText(leftUnit, leftTarget, getRowsForCompareSelection(leftUnit, leftTarget));
      const rb = getParentBelongingText(rightUnit, rightTarget, getRowsForCompareSelection(rightUnit, rightTarget));
      if (lb || rb) {
        lines.push(`| 所属 | ${mdCell(lb.replace(/^所属(?:教育事務所)?:\s*/, '') || '-')} | ${mdCell(rb.replace(/^所属(?:教育事務所)?:\s*/, '') || '-')} | - |`);
      }
    }
    lines.push(`| 受検者数(N) | ${leftSummary.count || 0}人 | ${rightSummary.count || 0}人 | ${formatSignedDiff((rightSummary.count || 0) - (leftSummary.count || 0), '人').replace(/\.0人$/, '人')} |`);
    lines.push(`| 平均正答率 | ${formatPctValue(leftSummary.avgRate)} | ${formatPctValue(rightSummary.avgRate)} | ${Number.isFinite(leftSummary.avgRate) && Number.isFinite(rightSummary.avgRate) ? formatSignedDiff(rightSummary.avgRate - leftSummary.avgRate) : '-'} |`);
    lines.push(`| 平均点 | ${formatNumValue(leftAvgScore, 1, '点')} | ${formatNumValue(rightAvgScore, 1, '点')} | ${Number.isFinite(leftAvgScore) && Number.isFinite(rightAvgScore) ? formatSignedDiff(rightAvgScore - leftAvgScore, '点') : '-'} |`);
    lines.push('');

    const leftBox = getCompareRowsOrPrefStats(leftUnit, leftTarget);
    const rightBox = getCompareRowsOrPrefStats(rightUnit, rightTarget);
    if (leftBox || rightBox) {
      const leftIqr = leftBox ? Number(leftBox.q3) - Number(leftBox.q1) : NaN;
      const rightIqr = rightBox ? Number(rightBox.q3) - Number(rightBox.q1) : NaN;
      const boxMetrics = [
        ['最小値', leftBox ? Number(leftBox.min) : NaN, rightBox ? Number(rightBox.min) : NaN],
        ['Q1', leftBox ? Number(leftBox.q1) : NaN, rightBox ? Number(rightBox.q1) : NaN],
        ['中央値', leftBox ? Number(leftBox.median) : NaN, rightBox ? Number(rightBox.median) : NaN],
        ['Q3', leftBox ? Number(leftBox.q3) : NaN, rightBox ? Number(rightBox.q3) : NaN],
        ['最大値', leftBox ? Number(leftBox.max) : NaN, rightBox ? Number(rightBox.max) : NaN],
        ['四分位範囲(IQR)', leftIqr, rightIqr]
      ];
      lines.push('### 得点分布の要約比較（箱ひげ図・五数要約）');
      lines.push('| 指標 | ' + leftCol + ' | ' + rightCol + ' | 差(右−左) |');
      lines.push('| --- | ---: | ---: | ---: |');
      boxMetrics.forEach(([label, lv, rv]) => {
        lines.push(`| ${label} | ${formatNumValue(lv)} | ${formatNumValue(rv)} | ${Number.isFinite(lv) && Number.isFinite(rv) ? formatSignedDiff(rv - lv, '点') : '-'} |`);
      });
      lines.push('');
    }

    const leftLayer = getCompareScoreLayerSeries(leftUnit, leftTarget);
    const rightLayer = getCompareScoreLayerSeries(rightUnit, rightTarget);
    if (leftLayer.valid && rightLayer.valid) {
      lines.push('### 得点層分布比較（県四分位基準：A層=上位 〜 D層=下位）');
      lines.push('| 得点層 | ' + leftCol + ' | ' + rightCol + ' | 差(右−左) |');
      lines.push('| --- | ---: | ---: | ---: |');
      for (let i = 0; i < rightLayer.labels.length; i++) {
        const lv = leftLayer.data && leftLayer.data[i] != null ? Number(leftLayer.data[i]) : NaN;
        const rv = rightLayer.data && rightLayer.data[i] != null ? Number(rightLayer.data[i]) : NaN;
        lines.push(`| ${rightLayer.labels[i]} | ${formatPctValue(lv)} | ${formatPctValue(rv)} | ${Number.isFinite(lv) && Number.isFinite(rv) ? formatSignedDiff(rv - lv) : '-'} |`);
      }
      lines.push('');
    }

    const leftDist = getCompareScoreDistData(leftUnit, leftTarget);
    const rightDist = getCompareScoreDistData(rightUnit, rightTarget);
    const maxPt = Math.max(0, Math.ceil(fullScore));
    if (maxPt > 0 && ((leftDist.data && leftDist.data.length) || (rightDist.data && rightDist.data.length))) {
      lines.push('### 得点帯別の人数割合比較（得点分布）');
      lines.push('| 得点帯 | ' + leftCol + ' | ' + rightCol + ' | 差(右−左) |');
      lines.push('| --- | ---: | ---: | ---: |');
      const step = maxPt <= 15 ? 1 : maxPt <= 30 ? 3 : maxPt <= 60 ? 5 : 10;
      for (let start = 0; start <= maxPt; start += step) {
        const end = Math.min(maxPt, start + step - 1);
        let lSum = 0, lCnt = 0, rSum = 0, rCnt = 0;
        for (let pt = start; pt <= end; pt++) {
          if (leftDist.data && leftDist.data[pt] != null && Number.isFinite(Number(leftDist.data[pt]))) {
            lSum += Number(leftDist.data[pt]);
            lCnt++;
          }
          if (rightDist.data && rightDist.data[pt] != null && Number.isFinite(Number(rightDist.data[pt]))) {
            rSum += Number(rightDist.data[pt]);
            rCnt++;
          }
        }
        const lv = lCnt > 0 ? lSum : NaN;
        const rv = rCnt > 0 ? rSum : NaN;
        const band = start === end ? `${start}点` : `${start}〜${end}点`;
        lines.push(`| ${band} | ${formatPctValue(lv)} | ${formatPctValue(rv)} | ${Number.isFinite(lv) && Number.isFinite(rv) ? formatSignedDiff(rv - lv) : '-'} |`);
      }
      lines.push('');
    }

    const aspectLabels = getAspectLabels();
    lines.push('### 観点別平均正答率比較');
    if (!aspectLabels.length) {
      const av = getAspectValidation();
      lines.push(av.unexpected.length ? `- 観点別の想定外値があるため未集計（${av.unexpected.join('、')}）` : '- この教科では観点別の情報は設定されていません。', '');
    } else {
      const leftAspect = getCompareAspectRateData(leftUnit, leftTarget, aspectLabels) || [];
      const rightAspect = getCompareAspectRateData(rightUnit, rightTarget, aspectLabels) || [];
      lines.push('| 観点 | ' + leftCol + ' | ' + rightCol + ' | 差(右−左) |');
      lines.push('| --- | ---: | ---: | ---: |');
      aspectLabels.forEach((lbl, i) => {
        const lv = leftAspect[i] != null ? Number(leftAspect[i]) : NaN;
        const rv = rightAspect[i] != null ? Number(rightAspect[i]) : NaN;
        lines.push(`| ${lbl} | ${formatPctValue(lv)} | ${formatPctValue(rv)} | ${Number.isFinite(lv) && Number.isFinite(rv) ? formatSignedDiff(rv - lv) : '-'} |`);
      });
      lines.push('');
    }

    const areaLabels = [...new Set(questionList.map(q => areaMap[q]).filter(Boolean))];
    lines.push('### 領域別平均正答率比較');
    if (!areaLabels.length) {
      lines.push('- 領域別の情報は設定されていません。', '');
    } else {
      const leftArea = getCompareAreaRateData(leftUnit, leftTarget) || [];
      const rightArea = getCompareAreaRateData(rightUnit, rightTarget) || [];
      lines.push('| 領域 | ' + leftCol + ' | ' + rightCol + ' | 差(右−左) |');
      lines.push('| --- | ---: | ---: | ---: |');
      areaLabels.forEach((area, i) => {
        const lv = leftArea[i] != null ? Number(leftArea[i]) : NaN;
        const rv = rightArea[i] != null ? Number(rightArea[i]) : NaN;
        lines.push(`| ${mdCell(area)} | ${formatPctValue(lv)} | ${formatPctValue(rv)} | ${Number.isFinite(lv) && Number.isFinite(rv) ? formatSignedDiff(rv - lv) : '-'} |`);
      });
      lines.push('');
    }

    lines.push('### 問題別正答率比較');
    if (!questionList.length) {
      lines.push('- 集計対象の問題がありません。', '');
    } else {
      const leftQ = getCompareQuestionRateData(leftUnit, leftTarget) || [];
      const rightQ = getCompareQuestionRateData(rightUnit, rightTarget) || [];
      const hasAspect = aspectLabels.length > 0;
      const cols = ['問題番号', '表示名', '領域'];
      if (hasAspect) cols.push('観点');
      cols.push('問題形式', '満点', leftCol, rightCol, '差(右−左)');
      lines.push('| ' + cols.join(' | ') + ' |');
      lines.push('| ' + cols.map(c => (c === '満点' || c === leftCol || c === rightCol || c === '差(右−左)') ? '---:' : '---').join(' | ') + ' |');
      questionList.forEach((q, i) => {
        const m = questionMasterMap[q] || {};
        const lv = leftQ[i] != null ? Number(leftQ[i]) : NaN;
        const rv = rightQ[i] != null ? Number(rightQ[i]) : NaN;
        const row = [
          mdCell(q),
          mdCell(cleanText(m.displayName) || q),
          mdCell(cleanText(m.area) || '-')
        ];
        if (hasAspect) row.push(mdCell(cleanText(m.aspect) || '-'));
        row.push(mdCell(cleanText(m.questionType) || '-'));
        row.push(String(getQuestionMaxScore(m)));
        row.push(formatPctValue(lv));
        row.push(formatPctValue(rv));
        row.push(Number.isFinite(lv) && Number.isFinite(rv) ? formatSignedDiff(rv - lv) : '-');
        lines.push('| ' + row.join(' | ') + ' |');
      });
      lines.push('');
    }

    return {
      ready: true,
      contextLabel: `比較レポート（左：${leftName} vs 右：${rightName}）`,
      contextKeyExtra: `compare::${leftUnit}::${leftTarget}::${rightUnit}::${rightTarget}`,
      count: minCount,
      hasChildren: false,
      dataText: lines.join('\n').trim()
    };
  }

  function getPrefCorrectRateWithFallback(m, isShort) {
    const direct = getPrefQuestionCorrectRate(m);
    if (direct !== null) return direct;
    if (isShort && prefStats && prefStats.loaded && m) {
      const v = Number(prefStats.choiceRates[m.questionId + '||__correct__']);
      if (Number.isFinite(v)) return Number(v.toFixed(1));
    }
    return null;
  }

  function buildChoiceAiData(options) {
    if (!isCsvLoaded || !isRosterLoaded || !isMasterLoaded || !analysisRows.length) {
      return { ready: false, reason: 'not_loaded', contextLabel: '選択肢・解答類型分析（未読み込み）', count: 0 };
    }
    const unit = document.getElementById('choiceUnitSelect')?.value || 'csv-all';
    const target = document.getElementById('choiceTargetSelect')?.value || '';
    const qid = document.getElementById('choiceQuestionSelect')?.value || '';
    const m = questionMasterList.find(x => x.questionId === qid);
    const rows = getChoiceRowsForSelection(unit, target);

    if (!m || !target || !rows.length) {
      return { ready: false, reason: 'no_target', contextLabel: '選択肢・解答類型分析（対象または問題なし）', count: 0 };
    }

    const unitLabel = unit === 'csv-all' ? (isSchoolRole() ? '学校全体' : '読み込んだCSV全体') : getRegionUnitLabel(unit);
    const rawTarget = unit === 'class' ? formatGroupLabel(target) : target;
    const displayTargetName = unit === 'csv-all'
      ? (isSchoolRole() ? '学校全体' : '読み込んだCSV全体')
      : (options.anonymize ? getAnonUnitName(unit) : rawTarget);
    const belongingText = !options.anonymize ? getParentBelongingText(unit, target, rows) : '';

    const agg = aggregateChoiceQuestion(rows, m);
    const isShort = !!agg.isShortAnswer;
    const isAnsType = isAnswerTypeMaster(m);
    const isMultiChoice = !isShort && !isAnsType && (compactText(m.questionType).includes('複数') || agg.scoringRule === 'exact' || agg.total > agg.denom);
    const blankCount = agg.data.find(x => x.isBlank)?.count || 0;
    const answeredCount = Math.max(0, agg.denom - blankCount);
    const blankRate = agg.denom ? (blankCount / agg.denom * 100) : 0;
    const prefChoiceData = getPrefChoiceRateData(m, agg.data);
    const prefCorrect = getPrefCorrectRateWithFallback(m, isShort);
    const ruleLabel = isShort ? '自動採点（短答式）' : getScoringRuleLabel(agg.scoringRule);

    const lines = [
      '### 基本情報',
      `- 調査名: ${getSurveyTitle()}`,
      ...(masterConfig?.hasSettings ? [
        `- 校種／年度: ${masterConfig.schoolType || '-'} / ${masterConfig.surveyYear || '-'}`,
        `- 対象教科: ${masterConfig.targetSubjectName || '-'}`
      ] : []),
      '- レポート種別: 選択肢・解答類型分析',
      `- 集計対象: ${displayTargetName}（集計単位：${unitLabel}）${options.anonymize && unit !== 'csv-all' ? '（匿名化済み）' : ''}`
    ];
    if (belongingText) lines.push(`- ${belongingText}`);
    lines.push(
      `- 選択中の問題: ${m.questionId}（表示名：${cleanText(m.displayName) || m.questionId}）`,
      `- 領域／観点: ${cleanText(m.area) || '-'} / ${cleanText(m.aspect) || '-'}`,
      `- 問題形式／採点ルール: ${cleanText(m.questionType) || (isAnsType ? '解答類型' : '選択式')} / ${ruleLabel}`,
      `- 対象人数(母数): ${agg.denom}人（解答者 ${answeredCount}人 / 無解答 ${blankCount}人・無解答率 ${blankRate.toFixed(1)}%）`
    );

    if (agg.scoringRule === 'exact') {
      const prefStr = prefCorrect !== null
        ? ` / 県完全解率 ${prefCorrect.toFixed(1)}%（県差 ${formatSignedDiff(agg.correctnessRate - prefCorrect)}）`
        : '';
      lines.push(`- 完全解率: ${agg.correctnessRate.toFixed(1)}%（正 ${agg.csvCorrect}人 / 誤 ${agg.csvIncorrect}人 / 対象 ${agg.denom}人）${prefStr}`);
    } else {
      const prefStr = prefCorrect !== null
        ? ` / 県正答率 ${prefCorrect.toFixed(1)}%（県差 ${formatSignedDiff(agg.correctnessRate - prefCorrect)}）`
        : '';
      lines.push(`- ${agg.correctnessLabel}: ${agg.correctnessRate.toFixed(1)}%（正 ${agg.csvCorrect}人 / 誤 ${agg.csvIncorrect}人 / 対象 ${agg.denom}人）${prefStr}`);
    }

    if (agg.denom < 15) {
      lines.push(`- ※留意事項: 対象人数が${agg.denom}人と少人数のため、1人の回答で割合が大きく変動します。`);
    }
    lines.push('');

    lines.push(`### 選択中問題の詳細分布（${m.questionId}：${cleanText(m.displayName) || m.questionId}）`);
    if (isMultiChoice) {
      lines.push(`- ※複数選択式（延べ選択数 ${agg.total}件 / 母数 ${agg.denom}人）のため、各選択肢の選択率合計は100%を超える場合があります。`);
    }
    if (isAnsType) {
      lines.push('- ※解答類型問題のため、「類型1・類型2…」の具体的な誤答内容（採点基準）は本データに含まれていません。分析後は採点基準表・実際の解答例と照合してください。');
    }
    if (isShort) {
      lines.push('- ※短答式（自動採点）のため、「正答」「解答のある誤答」「無解答」の3区分で集計しています。');
    }

    const hasPrefChoice = Array.isArray(prefChoiceData);
    lines.push(hasPrefChoice ? '| 区分・選択肢 | 判定 | 人数 | 自群割合 | 県割合 | 県差 |' : '| 区分・選択肢 | 判定 | 人数 | 自群割合 |');
    lines.push(hasPrefChoice ? '| --- | --- | ---: | ---: | ---: | ---: |' : '| --- | --- | ---: | ---: |');

    agg.data.forEach((x, idx) => {
      const judge = x.correct ? '正答' : x.isUnknown ? 'マスタ外' : x.isBlank ? '無解答' : '誤答';
      const lv = Number(x.rate);
      if (hasPrefChoice) {
        const pv = prefChoiceData[idx] != null ? Number(prefChoiceData[idx]) : NaN;
        lines.push(`| ${mdCell(x.label)} | ${judge} | ${x.count}人 | ${formatPctValue(lv)} | ${formatPctValue(pv)} | ${Number.isFinite(pv) ? formatSignedDiff(lv - pv) : '-'} |`);
      } else {
        lines.push(`| ${mdCell(x.label)} | ${judge} | ${x.count}人 | ${formatPctValue(lv)} |`);
      }
    });

    if (agg.unknownTotal > 0 && Array.isArray(agg.unknown) && agg.unknown.length) {
      const detail = agg.unknown.map(u => `${u.value}=${u.count}件`).join('、');
      lines.push(`- ※マスタ外解答の内訳（合計${agg.unknownTotal}件）: ${detail}`);
    }
    lines.push('');

    if (options.includeAllChoices) {
      const allQs = getChoiceQuestions();
      if (allQs.length) {
        lines.push(`### 全対象問題のサマリー（全${allQs.length}問）`);
        lines.push('| 問題番号 | 表示名 | 種別 | 自群正答(完全解)率 | 県正答率 | 県差 | 無解答率 | 最多誤答区分(割合) |');
        lines.push('| --- | --- | --- | ---: | ---: | ---: | ---: | --- |');
        allQs.forEach(qm => {
          const qa = aggregateChoiceQuestion(rows, qm);
          const qIsShort = !!qa.isShortAnswer;
          const qIsAns = isAnswerTypeMaster(qm);
          const kind = qIsShort ? '短答式(自動)' : qIsAns ? '解答類型' : (qa.scoringRule === 'exact' ? '複数選択(完全解)' : (cleanText(qm.questionType) || '選択式'));
          const qBlank = qa.data.find(x => x.isBlank)?.count || 0;
          const qBlankRate = qa.denom ? (qBlank / qa.denom * 100) : NaN;
          const qPref = getPrefCorrectRateWithFallback(qm, qIsShort);
          const wrongItems = qa.data.filter(x => !x.correct && !x.isBlank && Number(x.count) > 0);
          let topWrongStr = '-';
          if (wrongItems.length) {
            const maxCnt = Math.max(...wrongItems.map(x => x.count));
            const topWrong = wrongItems.filter(x => x.count === maxCnt);
            topWrongStr = topWrong.slice(0, 2).map(x => `${mdCell(x.label)}(${formatPctValue(x.rate)})`).join('、') + (topWrong.length > 2 ? ' ほか' : '');
          }
          lines.push(`| ${mdCell(qm.questionId)} | ${mdCell(cleanText(qm.displayName) || qm.questionId)} | ${mdCell(kind)} | ${formatPctValue(qa.correctnessRate)} | ${formatPctValue(qPref)} | ${qPref !== null ? formatSignedDiff(qa.correctnessRate - qPref) : '-'} | ${formatPctValue(qBlankRate)} | ${topWrongStr} |`);
        });
        lines.push('');
      }
    }

    return {
      ready: true,
      contextLabel: `選択肢・解答類型分析（${displayTargetName} / ${m.questionId}）`,
      contextKeyExtra: `choice::${unit}::${target}::${m.questionId}::${!!options.includeAllChoices}`,
      count: agg.denom,
      hasChildren: false,
      dataText: lines.join('\n').trim()
    };
  }

  function calcTimeGroupSummary(sortedTimes) {
    const n = sortedTimes.length;
    if (!n) {
      return { n: 0, mean: NaN, min: NaN, q1: NaN, med: NaN, q3: NaN, max: NaN, iqr: NaN };
    }
    const mean = sortedTimes.reduce((a, b) => a + b, 0) / n;
    const min = sortedTimes[0];
    const q1 = timeQuantile(sortedTimes, 0.25);
    const med = timeQuantile(sortedTimes, 0.5);
    const q3 = timeQuantile(sortedTimes, 0.75);
    const max = sortedTimes[n - 1];
    return { n, mean, min, q1, med, q3, max, iqr: q3 - q1 };
  }

  function buildTimeCrossAiData(options) {
    if (!isCsvLoaded || !isRosterLoaded || !isMasterLoaded || !analysisRows.length) {
      return { ready: false, reason: 'not_loaded', contextLabel: '滞在時間クロス（未読み込み）', count: 0 };
    }
    const unit = document.getElementById('timeUnitSelect')?.value || 'csv-all';
    const target = document.getElementById('timeTargetSelect')?.value || '';
    const qid = document.getElementById('timeQuestionSelect')?.value || '';
    const m = questionMasterList.find(x => x.questionId === qid);
    const rows = timeRows();

    if (!m || !rows.length || (unit !== 'csv-all' && !target)) {
      return { ready: false, reason: 'no_target', contextLabel: '滞在時間クロス（対象または問題なし）', count: 0 };
    }

    const mode = document.getElementById('timeModeSelect')?.value || 'fixed';
    const bounds = ['timeB1', 'timeB2', 'timeB3', 'timeB4'].map(id => Number(document.getElementById(id)?.value));
    if (mode === 'fixed' && (!bounds.every(Number.isFinite) || bounds.some(x => x < 0) || !(bounds[0] < bounds[1] && bounds[1] < bounds[2] && bounds[2] < bounds[3]))) {
      return { ready: false, reason: 'invalid_bounds', contextLabel: '滞在時間クロス（固定境界エラー）', count: 0 };
    }

    const col = collectTimeData(rows, m);
    const times = col.data.map(x => x.time);
    const validCount = col.data.length;
    const totalCount = rows.length;
    const zeroPct = totalCount ? (col.zeroExcluded / totalCount * 100) : NaN;
    const missingPct = totalCount ? (col.missing / totalCount * 100) : NaN;
    const longCount = times.filter(x => x >= 600).length;
    const longPct = validCount ? (longCount / validCount * 100) : NaN;
    const overallCorrectInValid = col.data.filter(x => x.correct).length;
    const overallValidRate = validCount ? (overallCorrectInValid / validCount * 100) : NaN;

    const sortedAll = [...times].sort((a, b) => a - b);
    const allStats = calcTimeGroupSummary(sortedAll);

    const unitLabel = unit === 'csv-all' ? (isSchoolRole() ? '学校全体' : '読み込んだCSV全体') : getRegionUnitLabel(unit);
    const rawTarget = unit === 'class' ? formatGroupLabel(target) : target;
    const displayTargetName = unit === 'csv-all'
      ? (isSchoolRole() ? '学校全体' : '読み込んだCSV全体')
      : (options.anonymize ? getAnonUnitName(unit) : rawTarget);
    const belongingText = !options.anonymize ? getParentBelongingText(unit, target, rows) : '';
    const modeLabel = mode === 'fixed' ? `固定区分（境界：${bounds.join(' / ')}秒）` : '四分位区分';

    const lines = [
      '### 基本情報',
      `- 調査名: ${getSurveyTitle()}`,
      ...(masterConfig?.hasSettings ? [
        `- 校種／年度: ${masterConfig.schoolType || '-'} / ${masterConfig.surveyYear || '-'}`,
        `- 対象教科: ${masterConfig.targetSubjectName || '-'}`
      ] : []),
      '- レポート種別: 滞在時間クロス',
      `- 集計対象: ${displayTargetName}（集計単位：${unitLabel}）${options.anonymize && unit !== 'csv-all' ? '（匿名化済み）' : ''}`
    ];
    if (belongingText) lines.push(`- ${belongingText}`);
    lines.push(
      `- 選択中の問題: ${m.questionId}（表示名：${cleanText(m.displayName) || m.questionId}）`,
      `- 領域／観点: ${cleanText(m.area) || '-'} / ${cleanText(m.aspect) || '-'}`,
      `- 問題形式／採点形式: ${cleanText(m.questionType) || '-'} / ${cleanText(m.scoringType) || '-'}`,
      `- 区分方式: ${modeLabel}`,
      `- 対象人数: ${totalCount}人（時間有効: ${validCount}人 / 0秒除外: ${col.zeroExcluded}人[${formatPctValue(zeroPct)}] / 時間欠損: ${col.missing}人[${formatPctValue(missingPct)}]）`,
      `- 600秒以上の長時間値: ${longCount}人（時間有効人数の${formatPctValue(longPct)} ※除外せず分析対象に含む）`,
      `- 時間有効群の全体指標: 正答率 ${formatPctValue(overallValidRate)} / 平均 ${formatNumValue(allStats.mean, 1, '秒')} / 中央値 ${formatNumValue(allStats.med, 1, '秒')} / Q1 ${formatNumValue(allStats.q1, 1, '秒')} / Q3 ${formatNumValue(allStats.q3, 1, '秒')}`
    );
    if (validCount > 0 && validCount < 15) {
      lines.push(`- ※留意事項: 時間有効人数が${validCount}人と少人数のため、区分ごとの数値のばらつきにご注意ください。`);
    }
    lines.push('');

    if (validCount === 0) {
      lines.push('### 時間区分別集計', '- 時間有効データが0人のため、区分別集計および分布統計を算出できません。', '');
    } else {
      const binDef = makeTimeBins(col.data, mode, bounds);
      const bins = aggregateTimeBins(col.data, binDef.specs);

      lines.push('### 時間区分別集計（構成比の分母は時間有効人数）');
      lines.push('| 時間区分 | 人数 | 構成比 | 正答 | 非正答 | 無解答 | 正答率 |');
      lines.push('| --- | ---: | ---: | ---: | ---: | ---: | ---: |');
      bins.forEach(b => {
        const compPct = validCount ? (b.count / validCount * 100) : NaN;
        lines.push(`| ${mdCell(b.label)} | ${b.count}人 | ${formatPctValue(compPct)} | ${b.correct}人 | ${b.nonCorrect}人 | ${b.unanswered}人 | ${formatPctValue(b.rate)} |`);
      });
      lines.push('');

      const correctTimes = col.data.filter(x => x.correct).map(x => x.time).sort((a, b) => a - b);
      const nonTimes = col.data.filter(x => !x.correct).map(x => x.time).sort((a, b) => a - b);
      const nonUnansweredCount = col.data.filter(x => !x.correct && x.unanswered).length;
      const cs = calcTimeGroupSummary(correctTimes);
      const ns = calcTimeGroupSummary(nonTimes);

      lines.push('### 正答群・非正答群のページ滞在時間（箱ひげ図の数値要約・実測値）');
      lines.push('| 群 | 人数 | 平均 | 最小値 | Q1 | 中央値 | Q3 | 最大値 | 四分位範囲(IQR) |');
      lines.push('| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |');
      [
        ['正答群', cs],
        ['非正答群（誤答＋無解答）', ns]
      ].forEach(([lbl, s]) => {
        lines.push(`| ${lbl} | ${s.n}人 | ${formatNumValue(s.mean, 1, '秒')} | ${formatNumValue(s.min, 1, '秒')} | ${formatNumValue(s.q1, 1, '秒')} | ${formatNumValue(s.med, 1, '秒')} | ${formatNumValue(s.q3, 1, '秒')} | ${formatNumValue(s.max, 1, '秒')} | ${formatNumValue(s.iqr, 1, '秒')} |`);
      });
      if (cs.n > 0 && ns.n > 0) {
        lines.push(`- 群間差（正答群 − 非正答群）: 中央値差 ${formatSignedDiff(cs.med - ns.med, '秒')} / 平均差 ${formatSignedDiff(cs.mean - ns.mean, '秒')}`);
      }
      if (ns.n > 0) {
        lines.push(`- 非正答群の内訳: 無解答 ${nonUnansweredCount}人（非正答群の${formatPctValue(nonUnansweredCount / ns.n * 100)}） / 解答のある誤答 ${ns.n - nonUnansweredCount}人`);
      }
      if (typeof timeBoxAxisMaxApplied !== 'undefined' && Number.isFinite(timeBoxAxisMaxApplied) && timeBoxAxisMaxApplied > 0) {
        lines.push(`- ※注記: 画面上の箱ひげ図は縦軸最大値 ${timeBoxAxisMaxApplied.toFixed(1)}秒で表示制限中ですが、上記表は表示制限前の実測値です。`);
      }
      lines.push('');
    }

    return {
      ready: true,
      contextLabel: `滞在時間クロス（${displayTargetName} / ${m.questionId}）`,
      contextKeyExtra: `time::${unit}::${target}::${m.questionId}::${mode}::${mode === 'fixed' ? bounds.join(',') : 'q'}`,
      count: validCount,
      hasChildren: false,
      dataText: lines.join('\n').trim()
    };
  }

  /* =========================================================
     質問調査用 AIデータビルダー（admin-q / school-q）
     ========================================================= */
  function getQuestionUnitLabel(unit) {
    if (unit === 'pref') return '県全体';
    if (unit === 'csv-all') return isSchoolRole() ? '学校全体' : '読み込んだCSV全体';
    if (unit === 'office') return '教育事務所';
    if (unit === 'school') return '学校';
    if (unit === 'class') return 'クラス';
    return '市町村教育委員会';
  }

  function formatQuestionCompactSummaryRow(summary, label, includePref = true) {
    const qid = summary.item.questionId;
    const prompt = getQuestionPrompt(qid);
    const title = cleanText(summary.item.displayName) || qid;
    const category = cleanText(summary.item.questionCategory || summary.item.area) || '-';
    const type = cleanText(summary.item.questionItemType) || '-';
    const choices = getChoiceSet(summary, includePref);
    const pref = includePref ? getPrefDist(qid) : {};
    const hasPref = includePref && Object.keys(pref).length > 0;

    let distStr = '';
    if (!choices.length) {
      distStr = '回答なし';
    } else {
      distStr = choices.map(v => {
        const cLabel = mdCell(getQuestionChoiceDisplay(qid, v));
        const r = percent(summary.counts[v] || 0, questionRateDenom(summary));
        if (hasPref) {
          const pr = getPrefResponseRate(qid, v);
          const diffStr = pr != null ? `（県差${formatSignedDiff(r - pr)}）` : '';
          return `${cLabel}: ${r.toFixed(1)}%${diffStr}`;
        }
        return `${cLabel}: ${r.toFixed(1)}%`;
      }).join(' / ');
    }
    return `| ${mdCell(qid)} | ${mdCell(category)} | ${mdCell(title)}${prompt ? '（' + mdCell(prompt) + '）' : ''} | ${mdCell(type)} | ${summary.answered}人 | ${distStr} |`;
  }

  function buildQuestionOverallAiData(options) {
    if (!isCsvLoaded || !isRosterLoaded || !isMasterLoaded || !analysisRows.length || !questionItems.length) {
      return { ready: false, reason: 'not_loaded', contextLabel: '全体レポート（未読み込み）', count: 0 };
    }
    const count = analysisRows.length;
    const singleCount = questionItems.filter(x => x.questionItemType === '単一選択').length;
    const multiCount = questionItems.filter(x => x.questionItemType === '複数選択').length;
    const freeCount = questionItems.filter(x => x.questionItemType === '自由記述').length;
    const wholeLabel = isSchoolRole() ? '学校全体' : '読み込んだ質問調査CSV全体';

    const lines = [
      '### 基本情報',
      `- 調査名: ${getSurveyTitle()}`,
      ...(masterConfig?.hasSettings ? [
        `- 校種／年度: ${masterConfig.schoolType || '-'} / ${masterConfig.surveyYear || '-'}`
      ] : []),
      `- レポート種別: 全体レポート（${wholeLabel}）`,
      `- 総回答者数(N): ${count}人`,
      `- 質問項目数: ${questionItems.length}問（単一選択 ${singleCount}問 / 複数選択 ${multiCount}問 / 自由記述 ${freeCount}問）`,
      `- 県データ基準: ${prefStats.loaded ? `読み込み済み${prefStats.participantCount ? '（県回答者数 ' + prefStats.participantCount + '人）' : ''}` : '未読み込み（CSV内集計のみ）'}`
    ];
    if (count < 15) {
      lines.push(`- ※留意事項: 回答者数が${count}人と少人数のため、割合の解釈にはばらつきの影響を考慮してください。`);
    }
    lines.push('', '### 質問項目別 集計結果（自由記述は回答有無のみ）');

    questionItems.forEach(m => {
      const s = aggregateQuestion(analysisRows, m);
      const prompt = getQuestionPrompt(m.questionId);
      const cat = cleanText(m.questionCategory || m.area) || '-';
      lines.push(`#### ${m.questionId} ${cleanText(m.displayName) || m.questionId}`);
      lines.push(`- カテゴリ／種別: ${cat} / ${m.questionItemType}（分析対象 ${s.denom}人・回答あり ${s.answered}人・未回答 ${s.missing}人）`);
      if (prompt) lines.push(`- 質問文: ${mdCell(prompt)}`);

      if (s.isFree) {
        const ansRate = percent(s.answered, s.denom).toFixed(1);
        const misRate = percent(s.missing, s.denom).toFixed(1);
        lines.push(`- ※自由記述項目のため回答本文は出力対象外です（回答あり ${s.answered}人 [${ansRate}%] / 未回答 ${s.missing}人 [${misRate}%]）。`);
        lines.push('');
        return;
      }

      const choices = getChoiceSet(s, true);
      const pref = getPrefDist(m.questionId);
      const hasPref = Object.keys(pref).length > 0;
      if (!choices.length) {
        lines.push('- 回答データがありません。', '');
        return;
      }
      lines.push(hasPref ? '| 回答項目 | 人数 | 割合 | 県割合 | 県差 |' : '| 回答項目 | 人数 | 割合 |');
      lines.push(hasPref ? '| --- | ---: | ---: | ---: | ---: |' : '| --- | ---: | ---: |');
      choices.forEach(v => {
        const cLabel = mdCell(getQuestionChoiceDisplay(m.questionId, v));
        const cnt = s.counts[v] || 0;
        const rate = percent(cnt, questionRateDenom(s));
        if (hasPref) {
          const pr = getPrefResponseRate(m.questionId, v);
          lines.push(`| ${cLabel} | ${cnt}人 | ${rate.toFixed(1)}% | ${pr == null ? '-' : pr.toFixed(1) + '%'} | ${pr == null ? '-' : formatSignedDiff(rate - pr)} |`);
        } else {
          lines.push(`| ${cLabel} | ${cnt}人 | ${rate.toFixed(1)}% |`);
        }
      });
      lines.push('');
    });

    return {
      ready: true,
      contextLabel: `全体レポート（${wholeLabel}）`,
      contextKeyExtra: `q-overall::${count}::${questionItems.length}`,
      count,
      hasChildren: false,
      dataText: lines.join('\n').trim()
    };
  }

  function getQuestionRegionChildGroups(unit, target) {
    if (unit === 'office') {
      const munis = [...new Set(analysisRows.filter(st => st.office === target && st.municipality).map(st => st.municipality))]
        .sort((a, b) => String(a).localeCompare(String(b), 'ja', { numeric: true }));
      return {
        title: '管内市町村教育委員会別サマリー（選択中質問の比較）',
        prefix: '市町村',
        items: munis.map(m => ({ name: m, rows: analysisRows.filter(st => st.office === target && st.municipality === m) }))
      };
    }
    if (unit === 'municipality') {
      const schools = [...new Set(analysisRows.filter(st => st.municipality === target && (st.schoolName || st.schoolCode)).map(st => st.schoolName || st.schoolCode))]
        .sort((a, b) => String(a).localeCompare(String(b), 'ja', { numeric: true }));
      return {
        title: '配下学校別サマリー（選択中質問の比較）',
        prefix: '学校',
        items: schools.map(s => ({ name: s, rows: analysisRows.filter(st => st.municipality === target && (st.schoolName === s || st.schoolCode === s)) }))
      };
    }
    if (unit === 'school' && typeof isClassUnitAvailable === 'function' && isClassUnitAvailable()) {
      const baseRows = filterQuestionRowsByUnit('school', target) || [];
      const groups = [...new Set(baseRows.map(st => st.group).filter(Boolean))].sort(naturalGroupCompare);
      return {
        title: '配下クラス別サマリー（選択中質問の比較）',
        prefix: 'クラス',
        items: groups.map(g => ({ name: formatGroupLabel(g), rows: baseRows.filter(st => st.group === g) }))
      };
    }
    return { title: '', prefix: '', items: [] };
  }

  function buildQuestionRegionAiData(options) {
    if (!isCsvLoaded || !isRosterLoaded || !isMasterLoaded || !analysisRows.length || !questionItems.length) {
      return { ready: false, reason: 'not_loaded', contextLabel: '選択レポート（未読み込み）', count: 0 };
    }
    const unit = document.getElementById('regionUnitSelect')?.value || (isSchoolRole() ? 'class' : 'office');
    const target = document.getElementById('regionTargetSelect')?.value || '';
    const qid = document.getElementById('regionQuestionSelect')?.value || '';
    const item = questionItemMap[qid];
    if (!item || (unit !== 'pref' && !target)) {
      return { ready: false, reason: 'no_target', contextLabel: '選択レポート（対象または質問未選択）', count: 0 };
    }

    const isPrefOnly = unit === 'pref';
    const rows = isPrefOnly ? null : (filterQuestionRowsByUnit(unit, target) || []);
    if (!isPrefOnly && !rows.length) {
      return { ready: false, reason: 'empty_rows', contextLabel: `選択レポート（${getQuestionUnitLabel(unit)}：データなし）`, count: 0 };
    }

    const summary = isPrefOnly ? makePrefQuestionSummary(item) : aggregateQuestion(rows, item);
    const unitLabel = getQuestionUnitLabel(unit);
    const rawTarget = isPrefOnly
      ? '県全体'
      : unit === 'class'
        ? formatGroupLabel(target)
        : (unit === 'school' && isSchoolRole())
          ? (analysisRows[0]?.schoolName || target || '自校')
          : target;
    const displayTargetName = isPrefOnly ? '県全体' : (options.anonymize ? getAnonUnitName(unit) : rawTarget);
    const belongingText = (!options.anonymize && !isPrefOnly) ? getParentBelongingText(unit, target, rows) : '';
    const count = isPrefOnly ? (summary.denom || 0) : rows.length;
    const prompt = getQuestionPrompt(item.questionId);

    const lines = [
      '### 基本情報',
      `- 調査名: ${getSurveyTitle()}`,
      ...(masterConfig?.hasSettings ? [
        `- 校種／年度: ${masterConfig.schoolType || '-'} / ${masterConfig.surveyYear || '-'}`
      ] : []),
      `- レポート種別: 選択レポート（集計単位：${unitLabel}）`,
      `- 選択対象: ${displayTargetName}${!isPrefOnly && options.anonymize ? '（匿名化済み）' : ''}`
    ];
    if (belongingText) lines.push(`- ${belongingText}`);
    lines.push(
      `- 回答者数(N): ${count}人`,
      `- 選択中の質問: ${item.questionId}（表示名：${cleanText(item.displayName) || item.questionId} / 種別：${item.questionItemType}）`,
      ...(prompt ? [`- 質問文: ${mdCell(prompt)}`] : []),
      `- 回答状況: 回答あり ${summary.answered}人 / 未回答 ${summary.missing}人`
    );
    if (!isPrefOnly && count < 15) {
      lines.push(`- ※留意事項: 選択対象の回答者数が${count}人と少人数のため、割合の解釈にはばらつきの影響を考慮してください。`);
    }
    lines.push('', `### 選択中質問の回答分布（${item.questionId}）`);

    if (summary.isFree) {
      const ansRate = percent(summary.answered, summary.denom).toFixed(1);
      const misRate = percent(summary.missing, summary.denom).toFixed(1);
      lines.push(`- ※自由記述項目のため回答本文は出力対象外です（回答あり ${summary.answered}人 [${ansRate}%] / 未回答 ${summary.missing}人 [${misRate}%]）。`, '');
    } else {
      const pref = getPrefDist(item.questionId);
      const choices = isPrefOnly
        ? sortChoicesForQuestion(item.questionId, Object.keys(pref))
        : getChoiceSet(summary, true);
      if (!choices.length) {
        lines.push('- 回答データがありません。', '');
      } else if (isPrefOnly) {
        lines.push('| 回答項目 | 県人数 | 県割合 |', '| --- | ---: | ---: |');
        choices.forEach(v => {
          const pc = pref[v] || {};
          const pr = getPrefResponseRate(item.questionId, v);
          lines.push(`| ${mdCell(getQuestionChoiceDisplay(item.questionId, v))} | ${pc.count == null ? '-' : pc.count + '人'} | ${pr == null ? '-' : pr.toFixed(1) + '%'} |`);
        });
        lines.push('');
      } else {
        const hasPref = Object.keys(pref).length > 0;
        lines.push(hasPref ? '| 回答項目 | 対象人数 | 対象割合 | 県人数 | 県割合 | 県差 |' : '| 回答項目 | 対象人数 | 対象割合 |');
        lines.push(hasPref ? '| --- | ---: | ---: | ---: | ---: | ---: |' : '| --- | ---: | ---: |');
        choices.forEach(v => {
          const cnt = summary.counts[v] || 0;
          const rate = percent(cnt, questionRateDenom(summary));
          if (hasPref) {
            const pc = pref[v] || {};
            const pr = getPrefResponseRate(item.questionId, v);
            lines.push(`| ${mdCell(getQuestionChoiceDisplay(item.questionId, v))} | ${cnt}人 | ${rate.toFixed(1)}% | ${pc.count == null ? '-' : pc.count + '人'} | ${pr == null ? '-' : pr.toFixed(1) + '%'} | ${pr == null ? '-' : formatSignedDiff(rate - pr)} |`);
          } else {
            lines.push(`| ${mdCell(getQuestionChoiceDisplay(item.questionId, v))} | ${cnt}人 | ${rate.toFixed(1)}% |`);
          }
        });
        lines.push('');
      }
    }

    const childGroup = !isPrefOnly ? getQuestionRegionChildGroups(unit, target) : { title: '', prefix: '', items: [] };
    const hasChildren = childGroup.items.length > 0;
    if (options.includeChildren && hasChildren && !summary.isFree) {
      const choices = getChoiceSet(summary, true);
      if (choices.length) {
        lines.push(`### ${childGroup.title}`);
        if (options.anonymize) {
          lines.push(`- ※匿名化ON：表示順に合わせて「${childGroup.prefix}1, ${childGroup.prefix}2…」の仮名に置換しています。`);
        }
        const headers = ['対象名', '回答あり', ...choices.map(v => mdCell(getQuestionChoiceDisplay(item.questionId, v)))];
        lines.push('| ' + headers.join(' | ') + ' |');
        lines.push('| ' + headers.map(h => h === '対象名' ? '---' : '---:').join(' | ') + ' |');
        childGroup.items.forEach((g, idx) => {
          const s = aggregateQuestion(g.rows, item);
          const dName = options.anonymize ? `${childGroup.prefix}${idx + 1}` : mdCell(g.name);
          const cells = [dName, `${s.answered}人`, ...choices.map(v => percent(s.counts[v] || 0, questionRateDenom(s)).toFixed(1) + '%')];
          lines.push('| ' + cells.join(' | ') + ' |');
        });
        lines.push('');
      }
    }

    if (options.includeAllChoices) {
      const selectQs = questionItems.filter(m => m.questionItemType !== '自由記述');
      if (selectQs.length) {
        lines.push(`### 全質問のサマリー一覧（選択式 全${selectQs.length}問）`);
        lines.push('| 問題番号 | カテゴリ | 質問（表示名・質問文） | 種別 | 回答あり | 回答分布（県比較あり時は県差を併記） |');
        lines.push('| --- | --- | --- | --- | ---: | --- |');
        selectQs.forEach(m => {
          const s = isPrefOnly ? makePrefQuestionSummary(m) : aggregateQuestion(rows, m);
          lines.push(formatQuestionCompactSummaryRow(s, displayTargetName, !isPrefOnly));
        });
        lines.push('');
      }
    }

    return {
      ready: true,
      contextLabel: `選択レポート（${unitLabel}：${displayTargetName} / ${item.questionId}）`,
      contextKeyExtra: `q-region::${unit}::${target}::${item.questionId}::${!!options.includeChildren}::${!!options.includeAllChoices}`,
      count,
      hasChildren,
      dataText: lines.join('\n').trim()
    };
  }

  function buildQuestionCompareAiData(options) {
    if (!isCsvLoaded || !isRosterLoaded || !isMasterLoaded || !analysisRows.length || !questionItems.length) {
      return { ready: false, reason: 'not_loaded', contextLabel: '比較レポート（未読み込み）', count: 0 };
    }
    const lu = document.getElementById('compareLeftUnitSelect')?.value || 'pref';
    const lt = document.getElementById('compareLeftTargetSelect')?.value || '';
    const ru = document.getElementById('compareRightUnitSelect')?.value || (isSchoolRole() ? 'school' : 'office');
    const rt = document.getElementById('compareRightTargetSelect')?.value || '';
    const qid = document.getElementById('compareQuestionSelect')?.value || '';
    const item = questionItemMap[qid];

    if (!item || !lu || !lt || !ru || !rt) {
      return { ready: false, reason: 'no_target', contextLabel: '比較レポート（対象または質問未選択）', count: 0 };
    }

    const leftSummary = getSummaryForCompare(lu, lt, qid);
    const rightSummary = getSummaryForCompare(ru, rt, qid);
    const leftCount = lu === 'pref' ? (leftSummary.denom || 0) : leftSummary.denom;
    const rightCount = ru === 'pref' ? (rightSummary.denom || 0) : rightSummary.denom;
    if ((lu !== 'pref' && !leftCount) || (ru !== 'pref' && !rightCount)) {
      return { ready: false, reason: 'no_target', contextLabel: '比較レポート（対象データなし）', count: 0 };
    }

    const isSameTarget = (lu === ru && lt === rt);
    let leftName = leftSummary.label;
    let rightName = rightSummary.label;
    if (options.anonymize) {
      const leftFixed = (lu === 'pref' || lu === 'csv-all');
      const rightFixed = (ru === 'pref' || ru === 'csv-all');
      const leftBase = getAnonUnitName(lu);
      const rightBase = getAnonUnitName(ru);
      if (isSameTarget) {
        leftName = leftBase;
        rightName = rightBase;
      } else if (!leftFixed && !rightFixed && lu === ru) {
        leftName = leftBase + 'A';
        rightName = rightBase + 'B';
      } else {
        leftName = leftBase;
        rightName = rightBase;
      }
    }

    const leftCol = `左:${mdCell(leftName)}`;
    const rightCol = `右:${mdCell(rightName)}`;
    const prompt = getQuestionPrompt(item.questionId);
    const minCount = Math.min(leftCount || 0, rightCount || 0);

    const lines = [
      '### 基本情報',
      `- 調査名: ${getSurveyTitle()}`,
      ...(masterConfig?.hasSettings ? [
        `- 校種／年度: ${masterConfig.schoolType || '-'} / ${masterConfig.surveyYear || '-'}`
      ] : []),
      '- レポート種別: 比較レポート（差はすべて「右対象 − 左対象」）',
      `- 左対象: ${leftName}（${getQuestionUnitLabel(lu)} / 回答者数 ${leftCount}人）`,
      `- 右対象: ${rightName}（${getQuestionUnitLabel(ru)} / 回答者数 ${rightCount}人）`
    ];
    if (!options.anonymize) {
      const lb = getParentBelongingText(lu, lt, filterQuestionRowsByUnit(lu, lt));
      const rb = getParentBelongingText(ru, rt, filterQuestionRowsByUnit(ru, rt));
      if (lb) lines.push(`- 左所属: ${lb.replace(/^所属(?:教育事務所)?:\s*/, '')}`);
      if (rb) lines.push(`- 右所属: ${rb.replace(/^所属(?:教育事務所)?:\s*/, '')}`);
    }
    lines.push(
      `- 比較中の質問: ${item.questionId}（表示名：${cleanText(item.displayName) || item.questionId} / 種別：${item.questionItemType}）`,
      ...(prompt ? [`- 質問文: ${mdCell(prompt)}`] : [])
    );
    if (isSameTarget) {
      lines.push('- ※補足: 左対象と右対象には同一の対象が選択されています。');
    }
    if (minCount > 0 && minCount < 15) {
      lines.push(`- ※留意事項: 比較対象の最小回答者数が${minCount}人と少人数のため、割合の変動にご注意ください。`);
    }
    lines.push('', `### 比較中質問の回答分布比較（${item.questionId}）`);

    if (leftSummary.isFree || rightSummary.isFree) {
      lines.push('- ※自由記述項目のためグラフ比較・本文出力の対象外です。');
      if (lu !== 'pref') {
        const ls = aggregateQuestion(filterQuestionRowsByUnit(lu, lt) || [], item);
        lines.push(`- 左対象 回答状況: 回答あり ${ls.answered}人 (${percent(ls.answered, ls.denom).toFixed(1)}%) / 未回答 ${ls.missing}人`);
      }
      if (ru !== 'pref') {
        const rs = aggregateQuestion(filterQuestionRowsByUnit(ru, rt) || [], item);
        lines.push(`- 右対象 回答状況: 回答あり ${rs.answered}人 (${percent(rs.answered, rs.denom).toFixed(1)}%) / 未回答 ${rs.missing}人`);
      }
      lines.push('');
    } else {
      const choices = sortChoicesForQuestion(item.questionId, [...new Set([...leftSummary.choices, ...rightSummary.choices])]);
      lines.push(`| 回答項目 | ${leftCol}人数 | ${leftCol}割合 | ${rightCol}人数 | ${rightCol}割合 | 差(右−左) |`);
      lines.push('| --- | ---: | ---: | ---: | ---: | ---: |');
      choices.forEach(v => {
        const lc = leftSummary.counts[v] || 0;
        const rc = rightSummary.counts[v] || 0;
        const lp = percent(lc, questionRateDenom(leftSummary));
        const rp = percent(rc, questionRateDenom(rightSummary));
        lines.push(`| ${mdCell(getQuestionChoiceDisplay(item.questionId, v))} | ${lc}人 | ${lp.toFixed(1)}% | ${rc}人 | ${rp.toFixed(1)}% | ${formatSignedDiff(rp - lp)} |`);
      });
      lines.push('');
    }

    if (options.includeAllChoices) {
      const selectQs = questionItems.filter(m => m.questionItemType !== '自由記述');
      if (selectQs.length) {
        lines.push(`### 全質問のサマリー比較一覧（選択式 全${selectQs.length}問）`);
        lines.push(`| 問題番号 | 質問（表示名・質問文） | ${leftCol} 回答分布 | ${rightCol} 回答分布 | 主な差(右−左) |`);
        lines.push('| --- | --- | --- | --- | --- |');
        selectQs.forEach(m => {
          const ls = getSummaryForCompare(lu, lt, m.questionId);
          const rs = getSummaryForCompare(ru, rt, m.questionId);
          const choices = sortChoicesForQuestion(m.questionId, [...new Set([...ls.choices, ...rs.choices])]);
          const qPrompt = getQuestionPrompt(m.questionId);
          const qLabel = `${mdCell(cleanText(m.displayName) || m.questionId)}${qPrompt ? '（' + mdCell(qPrompt) + '）' : ''}`;
          const lDist = choices.map(v => `${mdCell(getQuestionChoiceDisplay(m.questionId, v))}:${percent(ls.counts[v] || 0, questionRateDenom(ls)).toFixed(1)}%`).join(' / ') || '-';
          const rDist = choices.map(v => `${mdCell(getQuestionChoiceDisplay(m.questionId, v))}:${percent(rs.counts[v] || 0, questionRateDenom(rs)).toFixed(1)}%`).join(' / ') || '-';
          const diffs = choices.map(v => {
            const lp = percent(ls.counts[v] || 0, questionRateDenom(ls));
            const rp = percent(rs.counts[v] || 0, questionRateDenom(rs));
            return { label: getQuestionChoiceDisplay(m.questionId, v), diff: rp - lp };
          }).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
          const topDiff = diffs.slice(0, 2).map(d => `${mdCell(d.label)} ${formatSignedDiff(d.diff)}`).join('、') || '-';
          lines.push(`| ${mdCell(m.questionId)} | ${qLabel} | ${lDist} | ${rDist} | ${topDiff} |`);
        });
        lines.push('');
      }
    }

    return {
      ready: true,
      contextLabel: `比較レポート（${leftName} vs ${rightName} / ${item.questionId}）`,
      contextKeyExtra: `q-compare::${lu}::${lt}::${ru}::${rt}::${item.questionId}::${!!options.includeAllChoices}`,
      count: minCount,
      hasChildren: false,
      dataText: lines.join('\n').trim()
    };
  }

  function buildQuestionCrossAiData(options) {
    if (!isCsvLoaded || !isMasterLoaded) {
      return { ready: false, reason: 'not_loaded', contextLabel: 'クロス分析（未読み込み）', count: 0 };
    }
    if (typeof isCrossAnalysisReady !== 'function' || !isCrossAnalysisReady()) {
      return { ready: false, reason: 'no_cross', contextLabel: 'クロス分析（追加教科CSV未読み込み）', count: 0 };
    }
    const sel = document.getElementById('step5QuestionSelect');
    const qid = sel ? sel.value : '';
    if (!qid) {
      return { ready: false, reason: 'no_target', contextLabel: 'クロス分析（質問未選択）', count: 0 };
    }
    const x = typeof buildStep5Aggregation === 'function' ? buildStep5Aggregation(qid) : null;
    if (!x) {
      return { ready: false, reason: 'no_target', contextLabel: 'クロス分析（質問未選択）', count: 0 };
    }

    const wholeLabel = isSchoolRole() ? '学校全体' : '読み込んだCSV全体';
    const c = x.correlation || {};
    const corrText = c.value === null
      ? `計算不可（${c.reason || '対象外'}）`
      : `${c.value.toFixed(2)}`;

    const validRows = (x.rows || []).filter(r => Number.isFinite(r.average));
    const maxAvgRow = validRows.length ? validRows.reduce((a, b) => b.average > a.average ? b : a) : null;
    const minAvgRow = validRows.length ? validRows.reduce((a, b) => b.average < a.average ? b : a) : null;

    const lines = [
      '### 基本情報',
      `- 調査名: ${getSurveyTitle()}`,
      `- レポート種別: 質問回答と教科得点のクロス分析（${wholeLabel}）`,
      `- 対象教科: ${x.subjectName || '-'}（使用問題 ${subjectJoinStats?.questionCount ?? '-'}問 / 満点 ${subjectJoinStats?.maxScore ?? '-'}点）`,
      `- 結合状況: 質問調査対象 ${x.totalSurvey.toLocaleString()}名 / 教科CSV結合・得点計算対象 ${x.totalJoined.toLocaleString()}名`,
      `- 選択中の質問: ${x.question.questionId}（${mdCell(x.prompt)}）`,
      `- スピアマン順位相関係数: ${corrText}（相関計算対象 ${c.n ?? 0}名 / 除外 ${c.excluded ?? 0}名：無回答 ${c.noAnswer ?? 0}名、回答スコア取得不可 ${c.noScore ?? 0}名、正答率なし ${c.noRate ?? 0}名）`
    ];
    if (maxAvgRow && minAvgRow && validRows.length >= 2) {
      lines.push(`- 回答群間の平均得点率差: 最高「${mdCell(maxAvgRow.label)}」${maxAvgRow.average.toFixed(1)}% vs 最低「${mdCell(minAvgRow.label)}」${minAvgRow.average.toFixed(1)}%（差 ${(maxAvgRow.average - minAvgRow.average).toFixed(1)}pt）`);
    }
    if (x.totalJoined < 15) {
      lines.push(`- ※留意事項: 得点計算対象者が${x.totalJoined}名と少人数のため、平均値や相関係数の解釈には十分ご注意ください。`);
    }
    lines.push('', `### 回答項目別の平均得点率（${x.question.questionId} × ${x.subjectName}）`);
    lines.push('| 回答項目 | 質問回答者数 | 得点計算対象 | 対象外 | 平均得点率 |');
    lines.push('| --- | ---: | ---: | ---: | ---: |');
    (x.rows || []).forEach(r => {
      lines.push(`| ${mdCell(r.label)} | ${r.respondents.toLocaleString()}人 | ${r.joined.toLocaleString()}人 | ${r.excluded.toLocaleString()}人 | ${r.average === null ? '－' : r.average.toFixed(1) + '%'} |`);
    });
lines.push(`| 無回答 | ${x.unansweredAll.toLocaleString()}人 | ${x.unansweredJoined.toLocaleString()}人 | ${(x.unansweredAll - x.unansweredJoined).toLocaleString()}人 | － |`);
    lines.push('');

    const isAdminBreakdown = typeof isAdminRole === 'function' && isAdminRole() &&
      !!document.getElementById('step5GroupBreakdownPanel') &&
      typeof buildStep5GroupBreakdown === 'function';
    const breakdownUnit = document.getElementById('step5BreakdownUnitSelect')?.value || 'school';
    const breakdownFilter = document.getElementById('step5BreakdownFilterSelect')?.value || '';
    const breakdownSort = document.getElementById('step5BreakdownSortSelect')?.value || 'scoreRateDesc';
    const breakdown = isAdminBreakdown
      ? buildStep5GroupBreakdown(qid, breakdownUnit, breakdownFilter, breakdownSort)
      : null;
    const hasBreakdown = !!(breakdown && breakdown.items && breakdown.items.length > 0);

    if (options.includeChildren && hasBreakdown) {
      const unitLabel = breakdownUnit === 'office'
        ? '教育事務所'
        : breakdownUnit === 'municipality'
          ? '市町村教育委員会'
          : '学校';
      const sortLabel = breakdownSort === 'corrDesc'
        ? '相関係数(ρ)高い順'
        : breakdownSort === 'corrAbsDesc'
          ? '相関係数(|ρ|)大きい順'
          : breakdownSort === 'answerAvgDesc'
            ? '質問平均スコア高い順'
            : breakdownSort === 'nameAsc'
              ? '対象名順'
              : '教科平均正答率高い順';
      lines.push(`### ${unitLabel}別クロス分析一覧（${x.question.questionId} × ${x.subjectName}｜並び順：${sortLabel}｜全${breakdown.items.length}件）`);
      if (options.anonymize) {
        lines.push(`- ※匿名化ON：教育事務所・市町村・学校名を仮名（${unitLabel}1, ${unitLabel}2…）に置換しています（同一の所属地域・市町村には同一の仮名を割り当てています）。`);
      }
      lines.push('- ※解釈留意：教科平均正答率と質問平均スコアの両方が高い対象は、取組の浸透により回答が上位に偏る（天井効果）ため校内相関係数(ρ)が低く出る場合があります。また、N<15の対象は少人数によるばらつきにご注意ください。');

      const officeMap = new Map();
      const muniMap = new Map();
      const anonOffice = o => {
        if (!o) return '-';
        if (!officeMap.has(o)) officeMap.set(o, `教育事務所${officeMap.size + 1}`);
        return officeMap.get(o);
      };
      const anonMuni = m => {
        if (!m) return '-';
        if (!muniMap.has(m)) muniMap.set(m, `市町村${muniMap.size + 1}`);
        return muniMap.get(m);
      };

      const belongCol = breakdownUnit === 'office'
        ? '区分'
        : breakdownUnit === 'municipality'
          ? '所属(教育事務所)'
          : '所属(地域/市町村)';
      lines.push(`| ${belongCol} | 対象名 | 結合N | ${mdCell(x.subjectName)}平均正答率 | 質問平均スコア | 相関対象n | 相関係数(ρ) | 備考 |`);
      lines.push('| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |');

      breakdown.items.forEach((item, idx) => {
        let belongStr = item.belonging || '-';
        let nameStr = item.name || '-';
        if (options.anonymize) {
          if (breakdownUnit === 'office') {
            belongStr = '教育事務所';
            nameStr = anonOffice(item.name);
          } else if (breakdownUnit === 'municipality') {
            belongStr = anonOffice(item.office);
            nameStr = anonMuni(item.name);
          } else {
            const ao = item.office ? anonOffice(item.office) : '';
            const am = item.municipality ? anonMuni(item.municipality) : '';
            belongStr = [ao, am].filter(Boolean).join(' / ') || '-';
            nameStr = `学校${idx + 1}`;
          }
        } else if (breakdownUnit === 'office') {
          belongStr = '教育事務所';
        }
        const rateStr = item.avgScoreRate === null ? '－' : item.avgScoreRate.toFixed(1) + '%';
        const ansAvgStr = item.avgAnswerScore === null ? '－' : item.avgAnswerScore.toFixed(2);
        const corrStr = item.corrValue === null ? '計算不可' : item.corrValue.toFixed(2);
        lines.push(`| ${mdCell(belongStr)} | ${mdCell(nameStr)} | ${item.totalJoined}人 | ${rateStr} | ${ansAvgStr} | ${item.corrN}人 | ${corrStr} | ${mdCell(item.noteText || '-')} |`);
      });
      lines.push('');
    }

    if (options.includeAllChoices && typeof step5EligibleQuestions === 'function') {
      const allQs = step5EligibleQuestions();
      if (allQs.length) {
        const summaries = allQs.map(qm => buildStep5Aggregation(qm.questionId)).filter(Boolean);
        summaries.sort((a, b) => {
          const av = a.correlation?.value;
          const bv = b.correlation?.value;
          if (av !== null && bv !== null) return Math.abs(bv) - Math.abs(av);
          if (av !== null && bv === null) return -1;
          if (av === null && bv !== null) return 1;
          return 0;
        });

        lines.push(`### 全選択式質問と${x.subjectName}正答率の相関一覧（相関係数の絶対値順・全${summaries.length}問）`);
        lines.push('| 問題番号 | 質問（質問文） | 相関係数(ρ) | 相関対象N | 最高正答率の回答群 | 最低正答率の回答群 | 群間差 |');
        lines.push('| --- | --- | ---: | ---: | --- | --- | ---: |');
        summaries.forEach(s => {
          const sc = s.correlation?.value;
          const vRows = (s.rows || []).filter(r => Number.isFinite(r.average));
          const hi = vRows.length ? vRows.reduce((p, q) => q.average > p.average ? q : p) : null;
          const lo = vRows.length ? vRows.reduce((p, q) => q.average < p.average ? q : p) : null;
          const hiStr = hi ? `${mdCell(hi.label)}(${hi.average.toFixed(1)}%)` : '-';
          const loStr = lo ? `${mdCell(lo.label)}(${lo.average.toFixed(1)}%)` : '-';
          const gap = hi && lo && vRows.length >= 2 ? `${(hi.average - lo.average).toFixed(1)}pt` : '-';
          lines.push(`| ${mdCell(s.question.questionId)} | ${mdCell(s.prompt)} | ${sc === null ? '計算不可' : sc.toFixed(2)} | ${s.correlation?.n ?? 0}人 | ${hiStr} | ${loStr} | ${gap} |`);
        });
        lines.push('');
      }
    }

    return {
      ready: true,
      contextLabel: `クロス分析（${x.subjectName} / ${x.question.questionId}）`,
      contextKeyExtra: `q-cross::${x.subjectName}::${x.question.questionId}::${x.totalJoined}::${!!options.includeAllChoices}::${!!(options.includeChildren && hasBreakdown)}::${breakdownUnit}::${breakdownFilter}::${breakdownSort}`,
      count: x.totalJoined,
      hasChildren: hasBreakdown,
      dataText: lines.join('\n').trim()
    };
  }

  /* =========================================================
     共通プロンプト組み立て・UI制御
     ========================================================= */
  function buildPromptText(cfg, tabCfg, preset, userComment, dataText) {
    if (preset && preset.dataOnly) {
      return dataText;
    }
    const commonRulesText = (cfg.commonRules || []).map(x => `- ${x}`).join('\n');
    const tabGuidanceText = (tabCfg.tabGuidance || []).map(x => `- ${x}`).join('\n');
    const presetBody = (preset?.instruction || []).join('\n');
    const trimmedComment = cleanText(userComment);
    const userCommentBlock = trimmedComment
      ? `\n## 利用者からの追加コメント・評価の視点\n${trimmedComment}\n`
      : '';

    return cfg.template
      .replace('{{ROLE}}', () => cfg.role || '')
      .replace('{{PRESET_BODY}}', () => presetBody)
      .replace('{{USER_COMMENT_BLOCK}}', () => userCommentBlock)
      .replace('{{COMMON_RULES}}', () => commonRulesText)
      .replace('{{TAB_GUIDANCE}}', () => tabGuidanceText)
      .replace('{{DATA_TEXT}}', () => dataText)
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function populatePresetSelect(tabId, tabCfg) {
    const sel = document.getElementById('aiPresetSelect');
    if (!sel) return null;
    const presets = (tabCfg && Array.isArray(tabCfg.presets)) ? tabCfg.presets : [];
    const currentVal = aiDrawerState.presetByTab[tabId] || sel.value;
    sel.innerHTML = '';
    if (!presets.length) {
      sel.innerHTML = '<option value="">-- このタブのテンプレートはありません --</option>';
      sel.disabled = true;
      return null;
    }
    presets.forEach(p => {
      const o = document.createElement('option');
      o.value = p.id;
      o.textContent = p.label;
      sel.appendChild(o);
    });
    sel.disabled = false;
    const chosen = presets.some(p => p.id === currentVal) ? currentVal : presets[0].id;
    sel.value = chosen;
    aiDrawerState.presetByTab[tabId] = chosen;
    return presets.find(p => p.id === chosen) || presets[0];
  }

  function renderQuickCommentChips() {
    const wrap = document.getElementById('aiQuickCommentChips');
    if (!wrap) return;
    const cfg = getActivePromptConfig();
    wrap.innerHTML = '';
    (cfg.quickComments || []).forEach(item => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ai-chip-btn';
      btn.textContent = item.label;
      btn.addEventListener('click', () => {
        const box = document.getElementById('aiUserComment');
        if (!box) return;
        const cur = cleanText(box.value);
        if (cur.includes(item.text)) return;
        box.value = cur ? `${cur}\n${item.text}` : item.text;
        handleAiUserCommentInput();
      });
      wrap.appendChild(btn);
    });
  }

  function updateCharCountAndEditedUi() {
    const out = document.getElementById('aiOutputTextarea');
    const countEl = document.getElementById('aiCharCount');
    const badgeEl = document.getElementById('aiEditedBadge');
    const copyBtn = document.getElementById('aiCopyBtn');
    const regenBtn = document.getElementById('aiRegenerateBtn');
    const textVal = out ? out.value : '';
    if (countEl) countEl.textContent = `約 ${textVal.length.toLocaleString('ja-JP')} 文字`;
    if (badgeEl) badgeEl.hidden = !aiDrawerState.isManuallyEdited;
    if (copyBtn) copyBtn.disabled = !textVal.trim();
    if (regenBtn) regenBtn.disabled = !aiDrawerState.lastGeneratedText;
  }

  function updateTriggerButtonVisual(tabId, tabCfg) {
    const btn = document.getElementById('aiDrawerToggleBtn');
    const label = document.getElementById('aiDrawerToggleText');
    if (!btn || !label) return;
    btn.hidden = false;

    const disabledForTab = isTriggerDisabledTab(tabId);
    btn.disabled = disabledForTab;
    if (disabledForTab) {
      btn.classList.remove('active');
      btn.setAttribute('aria-expanded', 'false');
      btn.title = isRestrictedTab(tabId)
        ? '個人情報保護のため個人分析系タブでは使用できません'
        : 'レポート・分析タブを表示すると使用できます';
      label.textContent = 'AI分析用プロンプト';
      return;
    }

    btn.title = '';
    btn.classList.toggle('active', aiDrawerState.open);
    btn.setAttribute('aria-expanded', aiDrawerState.open ? 'true' : 'false');

    const isReady = isQuestionModeActive()
      ? (tabId === 'cross'
        ? (typeof isCrossAnalysisReady === 'function' && isCrossAnalysisReady())
        : (isCsvLoaded && isRosterLoaded && isMasterLoaded && analysisRows.length > 0))
      : (isCsvLoaded && isRosterLoaded && isMasterLoaded && analysisRows.length > 0);

    if (tabCfg && tabCfg.supported && isReady) {
      label.textContent = `AI分析用プロンプト（${tabCfg.tabLabel}）`;
    } else {
      label.textContent = 'AI分析用プロンプト';
    }
  }

  function updateOptionCheckboxLabels(tabId) {
    const childSpan = document.querySelector('#aiIncludeChildWrap span');
    const allSpan = document.querySelector('#aiIncludeAllChoicesWrap span');
    if (childSpan && !aiDrawerState.defaultIncludeChildLabel) {
      aiDrawerState.defaultIncludeChildLabel = childSpan.textContent;
    }
    if (allSpan && !aiDrawerState.defaultIncludeAllChoicesLabel) {
      aiDrawerState.defaultIncludeAllChoicesLabel = allSpan.textContent;
    }

    if (isQuestionModeActive()) {
      if (childSpan) {
        childSpan.textContent = tabId === 'region'
          ? '配下対象別サマリーも含める（選択中質問の比較）'
          : tabId === 'cross'
            ? '地域・市町村・学校別の一覧も含める（選択中の質問）'
            : (aiDrawerState.defaultIncludeChildLabel || '配下対象サマリーを含める');
      }
      if (allSpan) {
        allSpan.textContent = tabId === 'cross'
          ? '全選択式質問と教科得点の相関一覧も含める'
          : '全質問のサマリー一覧も含める（選択式質問の一覧）';
      }
    } else {
      if (childSpan && aiDrawerState.defaultIncludeChildLabel) {
        childSpan.textContent = aiDrawerState.defaultIncludeChildLabel;
      }
      if (allSpan && aiDrawerState.defaultIncludeAllChoicesLabel) {
        allSpan.textContent = aiDrawerState.defaultIncludeAllChoicesLabel;
      }
    }
  }

  function renderAiDrawer(forceRegenerate = false) {
    const tabId = getActiveTabId();
    if (isTriggerDisabledTab(tabId)) {
      if (aiDrawerState.open) window.closeAiDrawer();
      updateTriggerButtonVisual(tabId, null);
      return;
    }

    const cfg = getActivePromptConfig();
    const tabCfg = (cfg.tabs && cfg.tabs[tabId]) || { tabLabel: tabId, supported: false };
    updateTriggerButtonVisual(tabId, tabCfg);
    updateOptionCheckboxLabels(tabId);

    const contextEl = document.getElementById('aiDrawerContextText');
    const anonBadge = document.getElementById('aiDrawerAnonBadge');
    const noticeEl = document.getElementById('aiDrawerNotice');
    const anonCheck = document.getElementById('aiAnonymizeCheck');
    const includeChildWrap = document.getElementById('aiIncludeChildWrap');
    const includeChildCheck = document.getElementById('aiIncludeChildCheck');
    const includeAllChoicesWrap = document.getElementById('aiIncludeAllChoicesWrap');
    const includeAllChoicesCheck = document.getElementById('aiIncludeAllChoicesCheck');
    const commentBox = document.getElementById('aiUserComment');
    const outBox = document.getElementById('aiOutputTextarea');
    const copyStatus = document.getElementById('aiCopyStatus');

    const anonymize = !!(anonCheck && anonCheck.checked);
    const includeChildren = !!(includeChildCheck && includeChildCheck.checked);
    const includeAllChoices = !!(includeAllChoicesCheck && includeAllChoicesCheck.checked);

    if (anonBadge) {
      anonBadge.textContent = anonymize ? '匿名化 ON' : '実名表示';
      anonBadge.classList.toggle('raw', !anonymize);
    }

    const preset = populatePresetSelect(tabId, tabCfg);
    if (commentBox) commentBox.disabled = !!(preset && preset.dataOnly);

    if (!tabCfg.supported) {
      if (contextEl) contextEl.textContent = `現在表示中：${tabCfg.tabLabel || 'ファイル読み込み'}`;
      if (includeChildWrap) includeChildWrap.style.display = 'none';
      if (includeAllChoicesWrap) includeAllChoicesWrap.style.display = 'none';
      if (noticeEl) {
        noticeEl.className = 'ai-drawer-notice';
        noticeEl.textContent = '必要なファイルを読み込み、各レポート・分析タブを開くとAI分析用のプロンプトとデータを自動生成します。';
      }
      if (outBox) outBox.value = '';
      aiDrawerState.lastGeneratedText = '';
      aiDrawerState.isManuallyEdited = false;
      if (copyStatus) copyStatus.textContent = '';
      updateCharCountAndEditedUi();
      return;
    }

    const options = { anonymize, includeChildren, includeAllChoices };
    let result;
    if (isQuestionModeActive()) {
      if (tabId === 'overall') result = buildQuestionOverallAiData(options);
      else if (tabId === 'region') result = buildQuestionRegionAiData(options);
      else if (tabId === 'compare') result = buildQuestionCompareAiData(options);
      else result = buildQuestionCrossAiData(options);
    } else {
      if (tabId === 'overall') result = buildOverallAiData(options);
      else if (tabId === 'region') result = buildRegionAiData(options);
      else if (tabId === 'compare') result = buildCompareAiData(options);
      else if (tabId === 'choiceAnalysis') result = buildChoiceAiData(options);
      else result = buildTimeCrossAiData(options);
    }

    if (contextEl) contextEl.textContent = `現在表示中：${result.contextLabel}`;
    if (includeChildWrap) {
      const showChild = isQuestionModeActive()
        ? ((tabId === 'region' || tabId === 'cross') && result.hasChildren)
        : ((tabId === 'overall' || tabId === 'region') && result.hasChildren);
      includeChildWrap.style.display = showChild ? 'flex' : 'none';
    }
    if (includeAllChoicesWrap) {
      const showAll = isQuestionModeActive()
        ? (tabId === 'region' || tabId === 'compare' || tabId === 'cross')
        : (tabId === 'choiceAnalysis');
      includeAllChoicesWrap.style.display = showAll ? 'flex' : 'none';
    }

    const nextContextKey = `${isQuestionModeActive() ? 'q' : 's'}::${tabId}::${result.contextKeyExtra || result.contextLabel}::${anonymize}::${includeChildren}::${includeAllChoices}::${preset ? preset.id : ''}`;
    const contextChanged = aiDrawerState.lastContextKey !== nextContextKey;

    if (!result.ready) {
      if (noticeEl) {
        noticeEl.className = 'ai-drawer-notice warn';
        if (result.reason === 'invalid_bounds') {
          noticeEl.textContent = '滞在時間クロスの固定境界（秒）に不正な値があります。0以上の数値を小さい順に入力してください。';
        } else if (result.reason === 'no_cross') {
          noticeEl.textContent = '「ファイル読み込み」のオプション枠から追加の教科CSV（CまたはD）を読み込むと、クロス分析用のデータとプロンプトを自動生成します。';
        } else if (result.reason === 'no_target') {
          noticeEl.textContent = '表示対象や質問項目を選択すると、AI分析用のプロンプトとデータを自動生成します。';
        } else {
          noticeEl.textContent = isQuestionModeActive()
            ? '「ファイル読み込み」でB・E・Aの3ファイルを読み込むと、表示データとプロンプトを自動生成します。'
            : '「ファイル読み込み」でB・C/D・Aの3ファイルを読み込むと、表示データとプロンプトを自動生成します。';
        }
      }
      if (outBox) outBox.value = '';
      aiDrawerState.lastGeneratedText = '';
      aiDrawerState.isManuallyEdited = false;
      aiDrawerState.lastContextKey = nextContextKey;
      if (copyStatus) copyStatus.textContent = '';
      updateCharCountAndEditedUi();
      return;
    }

    const generated = buildPromptText(cfg, tabCfg, preset, commentBox ? commentBox.value : '', result.dataText);
    aiDrawerState.lastGeneratedText = generated;

    if (forceRegenerate || contextChanged || !aiDrawerState.isManuallyEdited) {
      if (outBox) outBox.value = generated;
      aiDrawerState.isManuallyEdited = false;
      aiDrawerState.lastContextKey = nextContextKey;
      if (copyStatus) copyStatus.textContent = '';
    }

    if (noticeEl) {
      if (aiDrawerState.isManuallyEdited) {
        noticeEl.className = 'ai-drawer-notice warn';
        noticeEl.textContent = '出力欄を手動編集中のため、コメント変更の自動反映を保留しています。「最新表示で再生成」を押すと反映されます。';
      } else if (preset && preset.dataOnly) {
        noticeEl.className = 'ai-drawer-notice';
        noticeEl.textContent = 'プロンプト文を含めず、整理された表示データのみを出力しています。';
      } else if (result.count > 0 && result.count < 15) {
        noticeEl.className = 'ai-drawer-notice warn';
        noticeEl.textContent = `表示対象は ${result.count} 人と少人数のため、プロンプト内に解釈上の注意を含めています。`;
      } else {
        noticeEl.className = 'ai-drawer-notice';
        noticeEl.textContent = 'コピーして各自の生成AI（ChatGPT / Gemini / Copilot 等）にそのまま貼り付けてご活用ください。';
      }
    }
    updateCharCountAndEditedUi();
  }

  function attachSafeAiRefreshHook(fnName, targetTabId) {
    const orig = window[fnName];
    if (typeof orig !== 'function' || orig.__aiRefreshWrapped) return;
    const wrapped = function(...args) {
      const res = orig.apply(this, args);
      try {
        if (getActiveTabId() === targetTabId) {
          renderAiDrawer(false);
        }
      } catch (err) {
        console.error(`AIドロワー連動更新エラー (${fnName}):`, err);
      }
      return res;
    };
    wrapped.__aiRefreshWrapped = true;
    window[fnName] = wrapped;
  }

  attachSafeAiRefreshHook('drawCompareDashboard', 'compare');
  attachSafeAiRefreshHook('renderChoiceAnalysis', 'choiceAnalysis');
  attachSafeAiRefreshHook('renderTimeCross', 'timeCross');

  window.refreshAiDrawer = function() {
    renderAiDrawer(false);
  };

  window.openAiDrawer = function() {
    const tabId = getActiveTabId();
    if (isTriggerDisabledTab(tabId)) return;
    const drawer = document.getElementById('aiAnalysisDrawer');
    if (!drawer) return;
    aiDrawerState.open = true;
    drawer.classList.add('open');
    drawer.setAttribute('aria-hidden', 'false');
    renderAiDrawer(false);
  };

  window.closeAiDrawer = function() {
    const drawer = document.getElementById('aiAnalysisDrawer');
    if (!drawer) return;
    aiDrawerState.open = false;
    drawer.classList.remove('open');
    drawer.setAttribute('aria-hidden', 'true');
    const tabId = getActiveTabId();
    const cfg = getActivePromptConfig();
    updateTriggerButtonVisual(tabId, cfg.tabs ? cfg.tabs[tabId] : null);
  };

  window.toggleAiDrawer = function() {
    if (aiDrawerState.open) window.closeAiDrawer();
    else window.openAiDrawer();
  };

  window.toggleAiDrawerWidth = function() {
    const drawer = document.getElementById('aiAnalysisDrawer');
    const btn = document.getElementById('aiDrawerWidthBtn');
    if (!drawer) return;
    aiDrawerState.wide = !aiDrawerState.wide;
    drawer.classList.toggle('wide', aiDrawerState.wide);
    if (btn) btn.textContent = aiDrawerState.wide ? '標準幅に戻す' : '幅を広げる';
  };

  window.handleAiOptionChange = function() {
    const tabId = getActiveTabId();
    const sel = document.getElementById('aiPresetSelect');
    if (sel && sel.value) aiDrawerState.presetByTab[tabId] = sel.value;
    renderAiDrawer(true);
  };

  window.handleAiUserCommentInput = function() {
    renderAiDrawer(false);
  };

  window.handleAiOutputManualEdit = function() {
    const outBox = document.getElementById('aiOutputTextarea');
    aiDrawerState.isManuallyEdited = !!outBox && outBox.value !== aiDrawerState.lastGeneratedText;
    updateCharCountAndEditedUi();
  };

  window.regenerateAiOutput = function() {
    aiDrawerState.isManuallyEdited = false;
    renderAiDrawer(true);
  };

  window.copyAiOutputText = async function() {
    const outBox = document.getElementById('aiOutputTextarea');
    const status = document.getElementById('aiCopyStatus');
    if (!outBox || !outBox.value.trim()) return;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(outBox.value);
      } else {
        outBox.focus();
        outBox.select();
        if (!document.execCommand('copy')) throw new Error('copy failed');
        outBox.setSelectionRange(0, 0);
      }
      if (status) {
        status.className = 'ai-copy-status';
        status.textContent = `コピーしました（${outBox.value.length.toLocaleString('ja-JP')}文字）。各自の生成AIに貼り付けてください。`;
      }
    } catch (e) {
      console.error(e);
      if (status) {
        status.className = 'ai-copy-status error';
        status.textContent = '自動コピーできませんでした。テキスト欄内を選択（Ctrl+A → Ctrl+C）してコピーしてください。';
      }
    }
  };

  renderQuickCommentChips();
  renderAiDrawer(false);
})();