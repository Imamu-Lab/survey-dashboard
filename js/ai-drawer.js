(function(){
  const aiDrawerState = {
    open: false,
    wide: false,
    isManuallyEdited: false,
    lastContextKey: '',
    lastGeneratedText: '',
    presetByTab: {}
  };

  function getActiveTabId() {
    const activeView = document.querySelector('.view-section.active');
    return activeView ? activeView.id : 'files';
  }

  function isRestrictedTab(tabId) {
    return typeof isPersonalRestrictedTab === 'function'
      ? isPersonalRestrictedTab(tabId)
      : (tabId === 'personal' || tabId === 'dotplot' || tabId === 'spTable');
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
    const rows = sampleRows && sampleRows.length ? sampleRows : getRowsForRegionSelection(unit, target);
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

    /* 領域別平均正答率（配点ベースに統一） */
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

  function buildPromptText(tabCfg, preset, userComment, dataText) {
    if (preset && preset.dataOnly) {
      return dataText;
    }
    const commonRulesText = (AI_PROMPT_CONFIG.commonRules || []).map(x => `- ${x}`).join('\n');
    const tabGuidanceText = (tabCfg.tabGuidance || []).map(x => `- ${x}`).join('\n');
    const presetBody = (preset?.instruction || []).join('\n');
    const trimmedComment = cleanText(userComment);
    const userCommentBlock = trimmedComment
      ? `\n## 利用者からの追加コメント・評価の視点\n${trimmedComment}\n`
      : '';

    return AI_PROMPT_CONFIG.template
      .replace('{{ROLE}}', () => AI_PROMPT_CONFIG.role || '')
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
    wrap.innerHTML = '';
    (AI_PROMPT_CONFIG.quickComments || []).forEach(item => {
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
    if (isRestrictedTab(tabId)) {
      btn.hidden = true;
      return;
    }
    btn.hidden = false;
    btn.classList.toggle('active', aiDrawerState.open);
    btn.setAttribute('aria-expanded', aiDrawerState.open ? 'true' : 'false');
    if (tabCfg && tabCfg.supported && isCsvLoaded && isRosterLoaded && isMasterLoaded && analysisRows.length) {
      label.textContent = `AI分析用プロンプト（${tabCfg.tabLabel}）`;
    } else {
      label.textContent = 'AI分析用プロンプト';
    }
  }

  function renderAiDrawer(forceRegenerate = false) {
    const tabId = getActiveTabId();
    if (isRestrictedTab(tabId)) {
      if (aiDrawerState.open) window.closeAiDrawer();
      updateTriggerButtonVisual(tabId, null);
      return;
    }

    const tabCfg = (AI_PROMPT_CONFIG.tabs && AI_PROMPT_CONFIG.tabs[tabId]) || { tabLabel: tabId, supported: false };
    updateTriggerButtonVisual(tabId, tabCfg);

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
        noticeEl.textContent = 'B・C/D・Aファイルを読み込み、各レポート・分析タブを開くとAI分析用のプロンプトとデータを自動生成します。';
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
    if (tabId === 'overall') result = buildOverallAiData(options);
    else if (tabId === 'region') result = buildRegionAiData(options);
    else if (tabId === 'compare') result = buildCompareAiData(options);
    else if (tabId === 'choiceAnalysis') result = buildChoiceAiData(options);
    else result = buildTimeCrossAiData(options);

    if (contextEl) contextEl.textContent = `現在表示中：${result.contextLabel}`;
    if (includeChildWrap) includeChildWrap.style.display = (tabId === 'overall' || tabId === 'region') && result.hasChildren ? 'flex' : 'none';
    if (includeAllChoicesWrap) includeAllChoicesWrap.style.display = tabId === 'choiceAnalysis' ? 'flex' : 'none';

    const nextContextKey = `${tabId}::${result.contextKeyExtra || result.contextLabel}::${anonymize}::${includeChildren}::${includeAllChoices}::${preset ? preset.id : ''}`;
    const contextChanged = aiDrawerState.lastContextKey !== nextContextKey;

    if (!result.ready) {
      if (noticeEl) {
        noticeEl.className = 'ai-drawer-notice warn';
        if (result.reason === 'invalid_bounds') {
          noticeEl.textContent = '滞在時間クロスの固定境界（秒）に不正な値があります。0以上の数値を小さい順に入力してください。';
        } else if (result.reason === 'no_target') {
          noticeEl.textContent = '表示対象を選択すると、AI分析用のプロンプトとデータを自動生成します。';
        } else {
          noticeEl.textContent = '「ファイル読み込み」でB・C/D・Aの3ファイルを読み込むと、表示データとプロンプトを自動生成します。';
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

    const generated = buildPromptText(tabCfg, preset, commentBox ? commentBox.value : '', result.dataText);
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
    if (isRestrictedTab(getActiveTabId())) return;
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
    updateTriggerButtonVisual(tabId, AI_PROMPT_CONFIG.tabs[tabId]);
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