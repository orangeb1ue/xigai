import { $, state, nav, saveProgress, showToast, applyTheme, toggleTheme } from './js/state.js';
import { renderArchitecture } from './js/graph.js';
import { renderEssays, handleEssayKeydown } from './js/essays.js';
import { renderDrill } from './js/drill.js';
import { buildMcqQueue, renderMcq, openSheet, handleMcqKeydown } from './js/mcq.js';
import { renderConcepts } from './js/concepts.js';
import { loadReaderChapter, runGlobalSearch } from './js/reader.js';

function switchView(viewName) {
  state.currentView = viewName;
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  document.querySelectorAll('#mainNav .nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === viewName));
  const target = $(`view-${viewName}`);
  if (target) target.classList.add('active');

  if (viewName === 'architecture') renderArchitecture();
  if (viewName === 'essays') renderEssays();
  if (viewName === 'drill') renderDrill();
  if (viewName === 'mcq') {
    const reset = Boolean(state._mcqResetOnSwitch);
    state._mcqResetOnSwitch = false;
    buildMcqQueue(reset);
  }
  if (viewName === 'concepts') renderConcepts();
  if (viewName === 'reader') loadReaderChapter(state.currentReaderChapter);
  window.scrollTo({ top: 0, behavior: 'instant' });
}

// Wire unified 5-way bidirectional navigation bus
nav.switchView = switchView;
nav.jumpToEssay = (qid) => {
  state.essayMod = 'ALL';
  state.essayCh = 'ALL';
  state.essayTier = 'ALL';
  state.essayQuery = '';
  if ($('essaySearchInput')) $('essaySearchInput').value = '';
  state.essayTargetId = qid;
  switchView('essays');
};
nav.jumpToChapterEssays = (chId) => {
  state.essayMod = 'ALL';
  state.essayCh = chId;
  state.essayTier = 'ALL';
  state.essayQuery = '';
  state.essayTargetId = null;
  if ($('essaySearchInput')) $('essaySearchInput').value = '';
  switchView('essays');
};
nav.jumpToMcq = (mcqId) => {
  state.mcqMode = 'seq';
  state.mcqChapter = 'all';
  state.currentView = 'mcq';
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  document.querySelectorAll('#mainNav .nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === 'mcq'));
  $('view-mcq').classList.add('active');
  buildMcqQueue(false, mcqId);
};
nav.jumpToReader = (chId) => {
  state.currentReaderChapter = chId;
  switchView('reader');
};
nav.jumpToSearch = (keyword) => {
  state.currentView = 'reader';
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  document.querySelectorAll('#mainNav .nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === 'reader'));
  $('view-reader').classList.add('active');
  $('globalSearchInput').value = keyword;
  runGlobalSearch();
};
nav.jumpToConcept = (name) => {
  if ($('conceptSearch')) $('conceptSearch').value = name;
  switchView('concepts');
};

async function bootstrap() {
  // Apply saved theme immediately
  const savedTheme = localStorage.getItem('xigai_theme');
  if (savedTheme) applyTheme(savedTheme);

  const res = await fetch('/api/bootstrap');
  const payload = await res.json();
  state.data = payload;
  state.progress = payload.progress;

  // Restore user preferences
  const prefs = state.progress.preferences || {};
  if (!savedTheme && prefs.theme) applyTheme(prefs.theme);
  if (prefs.recallLevel) state.recallLevel = prefs.recallLevel;
  if (typeof prefs.focusMode === 'boolean') state.focusMode = prefs.focusMode;

  // Top nav & utilities
  document.querySelectorAll('#mainNav .nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });
  $('btnThemeToggle').addEventListener('click', toggleTheme);
  $('btnShortcuts').addEventListener('click', () => $('shortcutsModal').classList.remove('hidden'));
  $('btnCloseShortcuts').addEventListener('click', () => $('shortcutsModal').classList.add('hidden'));
  $('shortcutsModal').addEventListener('click', (e) => {
    if (e.target === $('shortcutsModal')) $('shortcutsModal').classList.add('hidden');
  });

  // Architecture drawer
  $('btnToggleSprintPlan').addEventListener('click', () => $('sprintDrawer').classList.toggle('hidden'));

  // Essays filters & 3-level active recall controls
  const eSel = $('essayChapterSelect');
  eSel.innerHTML = `<option value="ALL">全部章节（18单元）</option>`;
  state.data.syllabusToc.filter((u) => u.id !== 'ch18' && u.id !== 'ch19').forEach((u) => {
    const cnt = state.data.textbookReviewBank.questions.filter((q) => q.chapterId === u.id).length;
    const opt = document.createElement('option');
    opt.value = u.id;
    opt.textContent = `${u.fullTitle}（${cnt}题）`;
    eSel.appendChild(opt);
  });
  eSel.addEventListener('change', () => { state.essayCh = eSel.value; state.focusCursor = 0; renderEssays(); });

  document.querySelectorAll('#essayModuleTabs .chip').forEach((b) => {
    b.addEventListener('click', () => {
      state.essayMod = b.dataset.mod;
      state.essayCh = 'ALL';
      state.focusCursor = 0;
      renderEssays();
    });
  });
  $('essayTierSelect').addEventListener('change', (e) => { state.essayTier = e.target.value; state.focusCursor = 0; renderEssays(); });
  $('essaySearchInput').addEventListener('input', (e) => { state.essayQuery = e.target.value.trim(); state.focusCursor = 0; renderEssays(); });

  document.querySelectorAll('#recallLevelGroup .recall-btn').forEach((b) => {
    b.addEventListener('click', () => {
      state.recallLevel = Number(b.dataset.level);
      state.progress.preferences = state.progress.preferences || {};
      state.progress.preferences.recallLevel = state.recallLevel;
      saveProgress();
      renderEssays();
    });
  });
  $('chkShowMindMap').addEventListener('change', (e) => { state.showMindMap = e.target.checked; renderEssays(); });
  $('chkFocusMode').addEventListener('change', (e) => {
    state.focusMode = e.target.checked;
    state.progress.preferences = state.progress.preferences || {};
    state.progress.preferences.focusMode = state.focusMode;
    saveProgress();
    renderEssays();
  });
  $('btnShowTemplate').addEventListener('click', () => $('essayTemplateBox').classList.toggle('hidden'));
  $('btnHideTemplate').addEventListener('click', () => $('essayTemplateBox').classList.add('hidden'));

  // Exam Drill filter
  document.querySelectorAll('#drillTypeFilter .chip').forEach((b) => {
    b.addEventListener('click', () => {
      state.drillType = b.dataset.type;
      renderDrill();
    });
  });

  // MCQ controls
  const mSel = $('mcqChapterFilter');
  mSel.innerHTML = `<option value="all">全部章节（151题）</option>`;
  const dist = state.data.mcqBank.chapterDistribution || {};
  state.data.syllabusToc.forEach((u) => {
    if (dist[u.id]) {
      const opt = document.createElement('option');
      opt.value = u.id;
      opt.textContent = `${u.fullTitle}（${dist[u.id]}题）`;
      mSel.appendChild(opt);
    }
  });
  mSel.addEventListener('change', () => { state.mcqChapter = mSel.value; buildMcqQueue(true); });
  document.querySelectorAll('#mcqModes .chip').forEach((b) => {
    b.addEventListener('click', () => { state.mcqMode = b.dataset.mode; buildMcqQueue(true); });
  });
  $('btnMcqPrev').addEventListener('click', () => { if (state.mcqCursor > 0) { clearTimeout(state.autoNextTimer); state.mcqCursor--; renderMcq(); } });
  $('btnMcqNext').addEventListener('click', () => { if (state.mcqCursor < state.mcqQueue.length - 1) { clearTimeout(state.autoNextTimer); state.mcqCursor++; renderMcq(); } });
  $('btnMcqStar').addEventListener('click', () => {
    const id = state.mcqQueue[state.mcqCursor];
    const i = state.progress.mcq.starIds.indexOf(id);
    if (i >= 0) { state.progress.mcq.starIds.splice(i, 1); showToast('已取消收藏'); }
    else { state.progress.mcq.starIds.push(id); showToast('已加入收藏夹'); }
    saveProgress();
    renderMcq();
  });
  $('btnMcqRmWrong').addEventListener('click', () => {
    const id = state.mcqQueue[state.mcqCursor];
    state.progress.mcq.wrongIds = state.progress.mcq.wrongIds.filter((x) => x !== id);
    saveProgress();
    showToast('已移出错题本');
    if (state.mcqMode === 'wrong') buildMcqQueue(false); else renderMcq();
  });
  $('btnMcqBackSeq').addEventListener('click', () => { state.mcqMode = 'seq'; state.mcqChapter = 'all'; buildMcqQueue(true); });
  $('btnMcqSheet').addEventListener('click', openSheet);
  $('btnCloseSheet').addEventListener('click', () => $('sheetModal').classList.add('hidden'));
  $('sheetModal').addEventListener('click', (e) => { if (e.target === $('sheetModal')) $('sheetModal').classList.add('hidden'); });
  $('btnMcqNewRound').addEventListener('click', () => {
    state.progress.mcq.round = (state.progress.mcq.round || 1) + 1;
    state.progress.mcq.answered = {};
    saveProgress();
    showToast(`已开启第 ${state.progress.mcq.round} 轮冲刺（错题本已保留）`);
    buildMcqQueue(true);
  });

  // Concepts search
  $('conceptSearch').addEventListener('input', renderConcepts);

  // Reader TOC & Search
  const tocEl = $('readerToc');
  state.data.syllabusToc.forEach((u) => {
    const b = document.createElement('button');
    b.className = 'toc-btn';
    b.dataset.id = u.id;
    b.textContent = u.fullTitle;
    b.addEventListener('click', () => loadReaderChapter(u.id));
    tocEl.appendChild(b);
  });
  $('btnGlobalSearch').addEventListener('click', runGlobalSearch);
  $('globalSearchInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') runGlobalSearch(); });
  $('btnClearSearch').addEventListener('click', () => { $('globalSearchInput').value = ''; loadReaderChapter(state.currentReaderChapter); });

  // Global keyboard shortcuts
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      $('sheetModal').classList.add('hidden');
      $('shortcutsModal').classList.add('hidden');
      return;
    }
    const inInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName);
    if (!inInput && e.key === '/') {
      e.preventDefault();
      switchView('reader');
      setTimeout(() => $('globalSearchInput')?.focus(), 40);
      return;
    }
    if (!inInput && e.key === '?') {
      e.preventDefault();
      $('shortcutsModal').classList.toggle('hidden');
      return;
    }
    if (!inInput && e.key.toLowerCase() === 't' && !e.ctrlKey && !e.metaKey) {
      toggleTheme();
      return;
    }
    handleEssayKeydown(e);
    handleMcqKeydown(e);
  });

  buildMcqQueue(true);
  renderArchitecture();
}

bootstrap();
