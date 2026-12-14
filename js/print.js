/* =========================================================
   印刷プレビュー生成（比較レポート / 選択レポート）
   ========================================================= */
function getAdminPrintGeneratedAt() {
  const now = new Date();
  return `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function getChartPrintImage(id) {
  const c = charts[id];
  if (!c) return '';
  try {
    c.resize();
    c.update('none');
    return c.toBase64Image('image/png', 1);
  } catch (e) {
    console.error('印刷用グラフ画像生成エラー:', id, e);
    return '';
  }
}

function buildRegionPrintChartBox(title, chartId, extraClass = '') {
  const src = getChartPrintImage(chartId);
  return `<div class="report-box ${extraClass}"><h3>${escapeHtml(title)}</h3>${src ? `<img class="chart-image" src="${src}" alt="${escapeHtml(title)}">` : '<div class="print-message">表示できるグラフデータがありません。</div>'}</div>`;
}

function openComparePrintPreview() {
  const leftUnit = document.getElementById('compareLeftUnitSelect')?.value || 'pref';
  const leftTarget = document.getElementById('compareLeftTargetSelect')?.value || leftUnit;
  const rightUnit = document.getElementById('compareRightUnitSelect')?.value || 'csv-all';
  const rightTarget = document.getElementById('compareRightTargetSelect')?.value || rightUnit;
  const leftSummary = getCompareSummary(leftUnit, leftTarget);
  const rightSummary = getCompareSummary(rightUnit, rightTarget);

  if (!leftSummary.exists) { alert('左対象の集計データがありません。'); return; }
  if (!rightSummary.exists) { alert('右対象の集計データがありません。'); return; }

  drawCompareDashboard();
  const generatedAt = getAdminPrintGeneratedAt();
  const surveyTitle = getSurveyTitle();
  const page1Question = buildRegionPrintChartBox('問題別正答率', 'compareQuestionRateChart', 'compare-large-box');
  const page1Area = buildRegionPrintChartBox('領域別平均正答率', 'compareAreaRateChart', 'compare-large-box');
  const page1Layer = buildRegionPrintChartBox('得点層分布（D層→A層）', 'compareScoreLayerChart', 'compare-layer-box');
  const page1Aspect = buildRegionPrintChartBox('観点別平均正答率', 'compareAspectRateChart', 'compare-layer-box');
  const page2Dist = buildRegionPrintChartBox('得点分布', 'compareScoreDistChart', 'compare-distribution-box');
  const page2Box = buildRegionPrintChartBox('箱ひげ図（左対象・右対象）', 'compareBoxplotChart', 'compare-distribution-box');
  const formatAvg = v => Number.isFinite(v) ? v.toFixed(1) + ' %' : '- %';

  const summaryHtml = (side, summary) => `
    <div class="compare-summary-stack">
      <div class="compare-summary-card">
        <h4>${side}：表示中の対象</h4>
        <div class="target-name">${escapeHtml(summary.label || '-')}</div>
        <div class="target-unit">${escapeHtml(summary.unitLabel || '-')}</div>
      </div>
      <div class="compare-summary-card">
        <h4>${side}：受検者数</h4>
        <div class="big">${summary.count || 0} 人</div>
      </div>
      <div class="compare-summary-card">
        <h4>${side}：平均正答率</h4>
        <div class="big">${formatAvg(summary.avgRate)}</div>
      </div>
    </div>`;

  const printStyle = `
    @page { size: A4 landscape; margin: 8mm; }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; background: #fff; color: #2c3e50; font-family: sans-serif; }
    .print-toolbar { position: sticky; top: 0; z-index: 10; background: #fff; border-bottom: 1px solid #ddd; padding: 8px; text-align: right; }
    .print-toolbar button { background: #2c3e50; color: #fff; border: 0; border-radius: 6px; padding: 8px 14px; font-weight: bold; cursor: pointer; }
    .compare-print-page { width: 100%; break-after: page; page-break-after: always; }
    .compare-print-page:last-child { break-after: auto; page-break-after: auto; }
    .compare-print-header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #2c3e50; padding-bottom: 6px; margin-bottom: 8px; }
    .compare-print-title { font-size: 20px; font-weight: bold; }
    .compare-print-sub { font-size: 11px; color: #666; margin-top: 3px; }
    .compare-print-meta { font-size: 10px; color: #666; text-align: right; line-height: 1.5; }
    .compare-print-top { display: grid; grid-template-columns: 1fr 4fr 4fr 1fr; gap: 8px; align-items: stretch; }
    .compare-summary-stack { display: flex; flex-direction: column; gap: 8px; }
    .compare-summary-card { border: 1px solid #d7dde2; border-radius: 8px; background: #f8f9fa; padding: 7px; flex: 1; display: flex; flex-direction: column; justify-content: center; text-align: center; min-width: 0; }
    .compare-summary-card h4 { margin: 0 0 4px; font-size: 9px; color: #666; }
    .compare-summary-card .big { font-size: 16px; font-weight: bold; }
    .target-name { font-size: 14px; font-weight: bold; line-height: 1.25; word-break: break-word; }
    .target-unit { font-size: 9px; color: #777; margin-top: 4px; }
    .report-box { border: 1px solid #d7dde2; border-radius: 8px; padding: 7px; height: 250px; overflow: hidden; }
    .compare-large-box { height: 300px; }
    .report-box h3 { font-size: 13px; margin: 0 0 4px; }
    .chart-image { display: block; width: 100%; height: calc(100% - 22px); object-fit: contain; }
    .print-message { font-size: 11px; color: #777; padding: 20px; text-align: center; }
    .compare-layer-wrap { width: 100%; margin: 8px auto 0; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; align-items: stretch; }
    .compare-layer-box { width: 100%; height: 200px; }
    .compare-second-note { font-size: 10px; color: #666; margin: 0 auto 6px; width: 66.666%; line-height: 1.35; }
    .compare-second { width: 66.666%; margin: 0 auto; display: grid; grid-template-columns: 1fr; grid-template-rows: 200px 200px; gap: 8px; }
    .compare-distribution-box { width: 100%; height: 200px; }
    .print-footer { font-size: 9px; color: #888; text-align: right; margin-top: 5px; }
    @media print {
      .print-toolbar { display: none !important; }
      .report-box, .compare-summary-card { break-inside: avoid; }
      .compare-print-page { height: auto; }
    }
  `;

  const html = `<!DOCTYPE html><html lang="ja"><head><meta charset="UTF-8"><title>${escapeHtml(surveyTitle)} 比較レポート</title><style>${printStyle}</style></head><body><div class="print-toolbar"><button onclick="window.print()">印刷する</button></div>
<main class="compare-print-page"><section class="compare-print-header"><div><div class="compare-print-title">${escapeHtml(surveyTitle)}</div><div class="compare-print-sub">比較レポート / A4横印刷プレビュー</div></div><div class="compare-print-meta">生成日時：${generatedAt}<br>左：${escapeHtml(leftSummary.unitLabel || '-')} / 右：${escapeHtml(rightSummary.unitLabel || '-')}</div></section><section class="compare-print-top">${summaryHtml('左', leftSummary)}${page1Question}${page1Area}${summaryHtml('右', rightSummary)}</section><section class="compare-layer-wrap">${page1Layer}${page1Aspect}</section><div class="print-footer">1 / 2</div></main>
<main class="compare-print-page"><section class="compare-print-header"><div><div class="compare-print-title">${escapeHtml(surveyTitle)}</div><div class="compare-print-sub">比較レポート / 分布概要</div></div><div class="compare-print-meta">生成日時：${generatedAt}<br>${escapeHtml(leftSummary.label)} と ${escapeHtml(rightSummary.label)} の比較</div></section><div class="compare-second-note">得点分布と箱ひげ図は、左対象と右対象を同じ得点軸で比較しています。県データは左右の対象として選択された場合のみ表示されます。</div><section class="compare-second">${page2Dist}${page2Box}</section><div class="print-footer">2 / 2</div></main></body></html>`;

  const w = window.open('', '_blank');
  if (!w) { alert('ポップアップがブロックされました。ブラウザの設定を確認してください。'); return; }
  w.document.open();
  w.document.write(html);
  w.document.close();
}

function openRegionPrintPreview() {
  const unit = document.getElementById('regionUnitSelect')?.value || 'office';
  const target = document.getElementById('regionTargetSelect')?.value || '';
  if (!target) { alert('印刷する対象を選択してください。'); return; }

  const rows = getRowsForRegionSelection(unit, target);
  if (!rows.length) { alert('選択した対象の集計データがありません。'); return; }

  drawRegionDashboard();
  const displayLabel = unit === 'class' ? formatGroupLabel(target) : target;
  const avg = calcRowsAverageRate(rows);
  const generatedAt = getAdminPrintGeneratedAt();
  const surveyTitle = getSurveyTitle();
  const unitLabel = getRegionUnitLabel(unit);

  const page1Charts = [
    buildRegionPrintChartBox('問題別正答率', 'regionQuestionRateChart', 'large-box question-box'),
    buildRegionPrintChartBox('領域別平均正答率', 'regionAreaRateChart', 'large-box area-box'),
    buildRegionPrintChartBox('観点別平均正答率', 'regionAspectRateChart', 'large-box aspect-box')
  ].join('');
  const page1Bottom = [
    buildRegionPrintChartBox('得点層分布（D層→A層）', 'regionScoreLayerChart'),
    buildRegionPrintChartBox(
      unit === 'class' ? 'クラス別平均正答率（比較）' : (unit === 'school' && isClassUnitAvailable()) ? '配下クラス別平均正答率' : '配下対象別平均正答率',
      'regionChildAvgChart'
    )
  ].join('');
  const page2Charts = [
    buildRegionPrintChartBox('得点分布', 'regionScoreDistChart', 'distribution-box'),
    buildRegionPrintChartBox(
      unit === 'class' ? '箱ひげ図（県・学校全体・選択クラス）' : '箱ひげ図（県・選択対象）',
      'regionBoxplotChart',
      'distribution-box'
    )
  ].join('');
  const secondNote = unit === 'class'
    ? '箱ひげ図は県データ・学校全体・選択クラスの五数要約を比較しています。データ出力用テーブルとコピー欄は印刷対象に含めていません。'
    : '箱ひげ図は県データと選択対象の五数要約を比較しています。データ出力用テーブルとコピー欄は印刷対象に含めていません。';

  const printStyle = `
    @page { size: A4 landscape; margin: 8mm; }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; background: #fff; color: #2c3e50; font-family: sans-serif; }
    .print-toolbar { position: sticky; top: 0; z-index: 10; background: #fff; border-bottom: 1px solid #ddd; padding: 8px; text-align: right; }
    .print-toolbar button { background: #2c3e50; color: #fff; border: 0; border-radius: 6px; padding: 8px 14px; font-weight: bold; cursor: pointer; }
    .print-page { width: 100%; background: #fff; break-after: page; page-break-after: always; }
    .print-page:last-child { break-after: auto; page-break-after: auto; }
    .report-header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #2c3e50; padding-bottom: 6px; margin-bottom: 8px; }
    .report-title { font-size: 20px; font-weight: bold; }
    .report-sub { font-size: 11px; color: #666; margin-top: 3px; }
    .report-meta { font-size: 10px; color: #666; text-align: right; line-height: 1.5; }
    .report-top { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 4fr) minmax(0, 3fr) minmax(0, 2fr); gap: 8px; margin-bottom: 8px; }
    .summary-stack { display: flex; flex-direction: column; gap: 8px; }
    .summary-card { border: 1px solid #d7dde2; border-radius: 8px; background: #f8f9fa; padding: 7px 9px; flex: 1; text-align: center; display: flex; flex-direction: column; justify-content: center; }
    .summary-card h4 { margin: 0 0 4px; font-size: 10px; color: #666; }
    .summary-card .big { font-size: 17px; font-weight: bold; overflow-wrap: anywhere; }
    .report-bottom { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .report-second { width: 66.666%; margin: 0 auto; display: grid; grid-template-columns: 1fr; grid-template-rows: 200px 200px; gap: 8px; }
    .report-box { border: 1px solid #d7dde2; border-radius: 8px; padding: 7px; height: 250px; overflow: hidden; }
    .large-box { height: 301px; }
    .report-second .distribution-box { width: 100%; height: 200px; }
    .report-box h3 { font-size: 13px; margin: 0 0 4px; }
    .chart-image { display: block; width: 100%; height: calc(100% - 22px); object-fit: contain; }
    .print-message { font-size: 11px; color: #777; padding: 20px; text-align: center; }
    .second-page-note { font-size: 10px; color: #666; margin: 0 auto 6px; width: 66.666%; line-height: 1.35; }
    .print-footer { font-size: 9px; color: #888; text-align: right; margin-top: 5px; }
    @media print {
      .print-toolbar { display: none !important; }
      .report-box, .summary-card { break-inside: avoid; }
      .print-page { height: auto; }
    }
  `;

  const html = `<!DOCTYPE html><html lang="ja"><head><meta charset="UTF-8"><title>${escapeHtml(surveyTitle)} ${escapeHtml(displayLabel)} 選択レポート</title><style>${printStyle}</style></head><body><div class="print-toolbar"><button onclick="window.print()">印刷する</button></div><main class="print-page"><section class="report-header"><div><div class="report-title">${escapeHtml(surveyTitle)}</div><div class="report-sub">${escapeHtml(displayLabel)} 選択レポート / A4横印刷プレビュー</div></div><div class="report-meta">生成日時：${generatedAt}<br>集計単位：${escapeHtml(unitLabel)}</div></section><section class="report-top"><div class="summary-stack"><div class="summary-card"><h4>表示中の対象</h4><div class="big">${escapeHtml(displayLabel)}</div></div><div class="summary-card"><h4>受検者数</h4><div class="big">${rows.length} 人</div></div><div class="summary-card"><h4>平均正答率</h4><div class="big">${Number.isFinite(avg) ? avg.toFixed(1) : '-'} %</div></div></div>${page1Charts}</section><section class="report-bottom">${page1Bottom}</section><div class="print-footer">1 / 2</div></main><main class="print-page"><section class="report-header"><div><div class="report-title">${escapeHtml(surveyTitle)}</div><div class="report-sub">${escapeHtml(displayLabel)} 選択レポート / 分布概要</div></div><div class="report-meta">生成日時：${generatedAt}<br>集計単位：${escapeHtml(unitLabel)}</div></section><div class="second-page-note">${secondNote}</div><section class="report-second">${page2Charts}</section><div class="print-footer">2 / 2</div></main></body></html>`;

  const w = window.open('', '_blank');
  if (!w) { alert('ポップアップがブロックされました。ブラウザの設定を確認してください。'); return; }
  w.document.open();
  w.document.write(html);
  w.document.close();
}

function openClassPrintPreview() {
  const target = document.getElementById('classTargetSelect')?.value || '';
  if (!target) {
    alert('印刷するクラスを選択してください。');
    return;
  }
  const rows = getRowsForClassSelection(target);
  if (!rows.length) {
    alert('選択したクラスの集計データがありません。');
    return;
  }

  drawClassDashboard();
  const groupLabel = formatGroupLabel(target);
  const avg = calcRowsAverageRate(rows);
  const generatedAt = getAdminPrintGeneratedAt();
  const surveyTitle = getSurveyTitle();

  const page1Charts = [
    buildRegionPrintChartBox('問題別正答率', 'classQuestionRateChart', 'large-box question-box'),
    buildRegionPrintChartBox('領域別平均正答率', 'classAreaRateChart', 'large-box area-box'),
    buildRegionPrintChartBox('観点別平均正答率', 'classAspectRateChart', 'large-box aspect-box')
  ].join('');
  const page1Bottom = [
    buildRegionPrintChartBox('得点層分布（D層→A層）', 'classScoreLayerChart'),
    buildRegionPrintChartBox('クラス別平均正答率', 'classAllAvgChart')
  ].join('');
  const page2Charts = [
    buildRegionPrintChartBox('得点分布', 'classScoreDistChart', 'distribution-box'),
    buildRegionPrintChartBox('箱ひげ図（県・学校全体・選択クラス）', 'classBoxplotChart', 'distribution-box')
  ].join('');

  const printStyle = `
    @page { size: A4 landscape; margin: 8mm; }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; background: #fff; color: #2c3e50; font-family: sans-serif; }
    .print-toolbar { position: sticky; top: 0; z-index: 10; background: #fff; border-bottom: 1px solid #ddd; padding: 8px; text-align: right; }
    .print-toolbar button { background: #2c3e50; color: #fff; border: 0; border-radius: 6px; padding: 8px 14px; font-weight: bold; cursor: pointer; }
    .print-page { width: 100%; background: #fff; break-after: page; page-break-after: always; }
    .print-page:last-child { break-after: auto; page-break-after: auto; }
    .report-header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #2c3e50; padding-bottom: 6px; margin-bottom: 8px; }
    .report-title { font-size: 20px; font-weight: bold; }
    .report-sub { font-size: 11px; color: #666; margin-top: 3px; }
    .report-meta { font-size: 10px; color: #666; text-align: right; line-height: 1.5; }
    .report-top { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 4fr) minmax(0, 3fr) minmax(0, 2fr); gap: 8px; margin-bottom: 8px; }
    .summary-stack { display: flex; flex-direction: column; gap: 8px; }
    .summary-card { border: 1px solid #d7dde2; border-radius: 8px; background: #f8f9fa; padding: 7px 9px; flex: 1; text-align: center; display: flex; flex-direction: column; justify-content: center; }
    .summary-card h4 { margin: 0 0 4px; font-size: 10px; color: #666; }
    .summary-card .big { font-size: 17px; font-weight: bold; overflow-wrap: anywhere; }
    .report-bottom { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .report-second { width: 66.666%; margin: 0 auto; display: grid; grid-template-columns: 1fr; grid-template-rows: 200px 200px; gap: 8px; }
    .report-box { border: 1px solid #d7dde2; border-radius: 8px; padding: 7px; height: 250px; overflow: hidden; }
    .large-box { height: 301px; }
    .report-second .distribution-box { width: 100%; height: 200px; }
    .report-box h3 { font-size: 13px; margin: 0 0 4px; }
    .chart-image { display: block; width: 100%; height: calc(100% - 22px); object-fit: contain; }
    .print-message { font-size: 11px; color: #777; padding: 20px; text-align: center; }
    .second-page-note { font-size: 10px; color: #666; margin: 0 auto 6px; width: 66.666%; line-height: 1.35; }
    .print-footer { font-size: 9px; color: #888; text-align: right; margin-top: 5px; }
    @media print {
      .print-toolbar { display: none !important; }
      .report-box, .summary-card { break-inside: avoid; }
      .print-page { height: auto; }
    }
  `;

  const html = `<!DOCTYPE html><html lang="ja"><head><meta charset="UTF-8"><title>${escapeHtml(surveyTitle)} ${escapeHtml(groupLabel)} クラスレポート</title><style>${printStyle}</style></head><body><div class="print-toolbar"><button onclick="window.print()">印刷する</button></div><main class="print-page"><section class="report-header"><div><div class="report-title">${escapeHtml(surveyTitle)}</div><div class="report-sub">${escapeHtml(groupLabel)} クラスレポート / A4横印刷プレビュー</div></div><div class="report-meta">生成日時：${generatedAt}<br>集計単位：クラス</div></section><section class="report-top"><div class="summary-stack"><div class="summary-card"><h4>表示中のクラス</h4><div class="big">${escapeHtml(groupLabel)}</div></div><div class="summary-card"><h4>クラス人数</h4><div class="big">${rows.length} 人</div></div><div class="summary-card"><h4>平均正答率</h4><div class="big">${Number.isFinite(avg) ? avg.toFixed(1) : '-'} %</div></div></div>${page1Charts}</section><section class="report-bottom">${page1Bottom}</section><div class="print-footer">1 / 2</div></main><main class="print-page"><section class="report-header"><div><div class="report-title">${escapeHtml(surveyTitle)}</div><div class="report-sub">${escapeHtml(groupLabel)} クラスレポート / 分布概要</div></div><div class="report-meta">生成日時：${generatedAt}<br>集計単位：クラス</div></section><div class="second-page-note">箱ひげ図は県データ・学校全体・選択クラスの五数要約を比較しています。</div><section class="report-second">${page2Charts}</section><div class="print-footer">2 / 2</div></main></body></html>`;

  const w = window.open('', '_blank');
  if (!w) {
    alert('ポップアップがブロックされました。ブラウザの設定を確認してください。');
    return;
  }
  w.document.open();
  w.document.write(html);
  w.document.close();
}