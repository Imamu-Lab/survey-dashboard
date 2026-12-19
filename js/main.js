/* =========================================================
   イベント登録・ドロップゾーン設定・初回起動処理
   ========================================================= */
function setupDropZone(zoneId, processor) {
  const zone = document.getElementById(zoneId);
  if (!zone) return;

  ['dragenter', 'dragover'].forEach(t =>
    zone.addEventListener(t, e => {
      e.preventDefault();
      e.stopPropagation();
      if (!zone.classList.contains('disabled') && !zone.classList.contains('loading')) {
        zone.classList.add('dragover');
      }
    })
  );

  ['dragleave', 'drop'].forEach(t =>
    zone.addEventListener(t, e => {
      e.preventDefault();
      e.stopPropagation();
      zone.classList.remove('dragover');
    })
  );

  zone.addEventListener('drop', e => {
    if (zone.classList.contains('disabled') || zone.classList.contains('loading')) return;
    const fs = e.dataTransfer && e.dataTransfer.files;
    if (fs && fs.length) processor(fs[0]);
  });
}

window.addEventListener('dragover', e => e.preventDefault());
window.addEventListener('drop', e => {
  if (!e.target.closest || !e.target.closest('.load-step, .drop-zone')) e.preventDefault();
});

window.addEventListener('beforeprint', () => Object.values(charts).forEach(c => c && c.resize()));
window.addEventListener('afterprint', () => Object.values(charts).forEach(c => c && c.resize()));

document.getElementById('csvFileInput')?.addEventListener('change', e => {
  const f = e.target.files[0];
  if (f) processCsvFile(f);
});

document.getElementById('rosterFileInput')?.addEventListener('change', e => {
  const f = e.target.files[0];
  if (f) processRosterFile(f);
});

document.getElementById('masterFileInput')?.addEventListener('change', e => {
  const f = e.target.files[0];
  if (f) processMasterFile(f);
});

setupDropZone('masterDropZone', processMasterFile);
setupDropZone('csvDropZone', processCsvFile);
setupDropZone('rosterDropZone', processRosterFile);

updateDashboardTitle();
applyMaintenanceTabVisibility();
if (typeof applyRoleUnitVisibility === 'function') applyRoleUnitVisibility();
if (typeof applyAdvancedTabVisibility === 'function') applyAdvancedTabVisibility();

if (isQuestionMode() && typeof initQuestionDashboard === 'function') {
  initQuestionDashboard();
} else {
  updateDashboard();
  updateSubjectSelectUI();
  updateGuidedLoadState();
}