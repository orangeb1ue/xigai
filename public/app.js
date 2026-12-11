import { $, state, nav, saveProgress, readLocalProgressBackup, showToast, applyTheme, toggleTheme } from './js/state.js';
import { renderArchitecture, exitGraphFullscreen } from './js/graph.js';
import { renderEssays, handleEssayKeydown } from './js/essays.js';
import { renderDrill } from './js/drill.js';
import { buildMcqQueue, renderMcq, openSheet, handleMcqKeydown } from './js/mcq.js';
import { renderConcepts } from './js/concepts.js';
import { loadReaderChapter, runGlobalSearch } from './js/reader.js';
import { openTextbookDrawer, closeTextbookDrawer, toggleDrawerWide } from './js/textbook-drawer.js';

let isRestoringRoute = false;
let lastAppliedHash = null;

function syncEssaysFocusClass() {
  $('view-essays')?.classList.toggle('essays-focus-active', Boolean(state.focusMode));
}

function buildHash() {
  const p = new URLSearchParams();
  p.set('view', state.currentView || 'architecture');

  if (state.currentView === 'essays') {
    if (state.essayMod && state.essayMod !== 'ALL') p.set('mod', state.essayMod);
    if (state.essayCh && state.essayCh !== 'ALL') p.set('ch', state.essayCh);
    if (state.essayTier && state.essayTier !== 'ALL') p.set('tier', state.essayTier);
    if (state.essayLayer && state.essayLayer !== 'ALL') p.set('layer', state.essayLayer);
    if (state.essayQuery) p.set('search', state.essayQuery);
    p.set('focus', state.focusMode ? '1' : '0');
    p.set('level', String(state.recallLevel));
    const essayQ = state.essayTargetId || state._pendingEssayScrollId;
    if (essayQ) p.set('q', essayQ);
  } else if (state.currentView === 'drill') {
    if (state.drillType && state.drillType !== 'ALL') p.set('type', state.drillType);
    if (state.currentDrillId) p.set('id', state.currentDrillId);
  } else if (state.currentView === 'mcq') {
    if (state.mcqMode && state.mcqMode !== 'seq') p.set('mode', state.mcqMode);
    if (state.mcqChapter && state.mcqChapter !== 'all') p.set('ch', state.mcqChapter);
    const curId = state.mcqQueue[state.mcqCursor];
    if (curId != null) p.set('id', String(curId));
  } else if (state.currentView === 'concepts') {
    const kw = ($('conceptSearch')?.value || '').trim();
    if (kw) p.set('q', kw);
  } else if (state.currentView === 'reader') {
    const sq = ($('globalSearchInput')?.value || '').trim();
    const inSearch = !$('searchResultsView')?.classList.contains('hidden');
    if (inSearch && sq) {
      p.set('search', sq);
    } else if (state.currentReaderChapter) {
      p.set('ch', state.currentReaderChapter);
      const { chunk, paragraph, highlight } = state.readerTarget;
      if (chunk) p.set('chunk', chunk);
      else if (paragraph != null) p.set('para', paragraph);
      if (highlight) p.set('hl', highlight);
    }
  }
  return '#' + p.toString();
}

function syncUrl(replace = false) {
  if (isRestoringRoute) return;
  const nextHash = buildHash();
  lastAppliedHash = nextHash;
  if (window.location.hash === nextHash) return;
  try {
    if (replace) window.history.replaceState(null, '', nextHash);
    else window.history.pushState(null, '', nextHash);
  } catch {
    window.location.hash = nextHash;
  }
}

function activateViewDom(viewName) {
  state.currentView = viewName;
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  document.querySelectorAll('#mainNav .nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === viewName));
  const target = $(`view-${viewName}`);
  if (target) target.classList.add('active');
}

function switchView(viewName, opts = {}) {
  if (viewName !== 'mcq') {
    clearTimeout(state.autoNextTimer);
    $('sheetModal')?.classList.add('hidden');
  }
  if (viewName !== 'architecture') {
    exitGraphFullscreen();
  }
  activateViewDom(viewName);

  if (viewName === 'architecture') renderArchitecture();
  if (viewName === 'essays') {
    syncEssaysFocusClass();
    renderEssays();
  }
  if (viewName === 'drill') renderDrill();
  if (viewName === 'mcq') {
    const reset = Boolean(state._mcqResetOnSwitch) || state.mcqQueue.length === 0;
    state._mcqResetOnSwitch = false;
    buildMcqQueue(reset, opts.targetMcqId ?? null);
  }
  if (viewName === 'concepts') renderConcepts();
  if (viewName === 'reader') loadReaderChapter(state.currentReaderChapter, opts.readerTarget || state.readerTarget);

  if (!opts.skipHistory) syncUrl(Boolean(opts.replaceHistory));
  if (!opts.preserveScroll) window.scrollTo({ top: 0, behavior: 'instant' });
}

function applyHashRoute() {
  if (!state.data) return;
  const currentHash = window.location.hash || '';
  if (currentHash === lastAppliedHash) return;
  lastAppliedHash = currentHash;

  const raw = currentHash.replace(/^#/, '');

  isRestoringRoute = true;
  exitGraphFullscreen();
  closeTextbookDrawer();

  if (!raw) {
    switchView('architecture', { skipHistory: true });
    isRestoringRoute = false;
    return;
  }

  const p = new URLSearchParams(raw);
  const view = p.get('view') || 'architecture';
  const validViews = new Set(['architecture', 'essays', 'drill', 'mcq', 'concepts', 'reader']);
  const targetView = validViews.has(view) ? view : 'architecture';

  if (targetView === 'essays') {
    state.essayMod = p.get('mod') || 'ALL';
    state.essayCh = p.get('ch') || 'ALL';
    state.essayTier = p.get('tier') || 'ALL';
    state.essayLayer = p.get('layer') || 'ALL';
    state.essayQuery = p.get('search') || '';
    if ($('essaySearchInput')) $('essaySearchInput').value = state.essayQuery;
    state.focusCursor = 0;
    state.focusMode = p.has('focus') ? p.get('focus') === '1' : Boolean(state.progress.preferences?.focusMode);
    const level = Number(p.get('level'));
    state.recallLevel = [1, 2, 3].includes(level) ? level : state.progress.preferences?.recallLevel || 2;
    state.essayTargetId = p.get('q') || null;
    state._pendingEssayScrollId = state.essayTargetId;
    switchView('essays', { skipHistory: true });
  } else if (targetView === 'drill') {
    state.drillType = p.get('type') || 'ALL';
    state.currentDrillId = p.get('id');
    switchView('drill', { skipHistory: true });
  } else if (targetView === 'mcq') {
    state.mcqMode = p.get('mode') || 'seq';
    state.mcqChapter = p.get('ch') || 'all';
    const idParam = p.get('id') ? Number(p.get('id')) : null;
    switchView('mcq', { skipHistory: true, targetMcqId: idParam });
  } else if (targetView === 'concepts') {
    if ($('conceptSearch')) $('conceptSearch').value = p.get('q') || '';
    switchView('concepts', { skipHistory: true });
  } else if (targetView === 'reader') {
    const search = p.get('search');
    if (search) {
      activateViewDom('reader');
      if ($('globalSearchInput')) $('globalSearchInput').value = search;
      runGlobalSearch();
    } else {
      state.currentReaderChapter = p.get('ch') || 'ch00';
      switchView('reader', { skipHistory: true, readerTarget: {
        chunk: p.get('chunk'), paragraph: p.get('para'), highlight: p.get('hl') || '',
      } });
    }
  } else {
    switchView('architecture', { skipHistory: true });
  }

  isRestoringRoute = false;
}

// Wire unified 5-way bidirectional navigation bus + URL History + Textbook Drawer
nav.switchView = (v) => switchView(v);
nav.syncUrl = syncUrl;
nav.openTextbook = openTextbookDrawer;

nav.openEssays = ({ mod = 'ALL', chapter = 'ALL', layer = 'ALL', qid = null, focus = state.focusMode, level = state.recallLevel } = {}) => {
  state.essayMod = mod;
  state.essayCh = chapter;
  state.essayLayer = layer;
  state.essayTier = 'ALL';
  state.essayQuery = '';
  state.focusCursor = 0;
  state.focusMode = focus;
  state.recallLevel = level;
  state.essayTargetId = qid;
  state._pendingEssayScrollId = qid;
  if ($('essaySearchInput')) $('essaySearchInput').value = '';
  switchView('essays');
};

nav.jumpToEssay = (qid) => nav.openEssays({ qid });
nav.jumpToChapterEssays = (chapter, qid) => nav.openEssays({ chapter, qid });

nav.jumpToMcq = (mcqId) => {
  state.mcqMode = 'seq';
  state.mcqChapter = 'all';
  switchView('mcq', { targetMcqId: mcqId });
};

nav.jumpToReader = (chId, readerTarget = {}) => {
  state.currentReaderChapter = chId;
  switchView('reader', { readerTarget });
};

nav.jumpToSearch = (keyword) => {
  exitGraphFullscreen();
  activateViewDom('reader');
  if ($('globalSearchInput')) $('globalSearchInput').value = keyword;
  runGlobalSearch().then(() => syncUrl(false));
};

nav.jumpToConcept = (name) => {
  if ($('conceptSearch')) $('conceptSearch').value = name;
  switchView('concepts');
};

async function bootstrap() {
  try {
    const savedTheme = localStorage.getItem('xigai_theme');
    if (savedTheme) applyTheme(savedTheme);

    const res = await fetch('/api/bootstrap');
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    const payload = await res.json();
    state.data = payload;
    const serverProgress = payload.progress || {};
    const localBackup = readLocalProgressBackup();
    const serverTs = Number(serverProgress.updatedAt || 0);
    const localTs = Number(localBackup?.updatedAt || 0);
    const serverMcqCount = Object.keys(serverProgress?.mcq?.answered || {}).length;
    const localMcqCount = Object.keys(localBackup?.mcq?.answered || {}).length;
    const sameRound = (serverProgress?.mcq?.round || 1) === (localBackup?.mcq?.round || 1);
    const useLocal = Boolean(
      localBackup &&
      (localTs > serverTs || (serverTs === 0 && sameRound && localMcqCount > serverMcqCount))
    );
    state.progress = useLocal ? localBackup : serverProgress;
    if (useLocal) {
      saveProgress();
      setTimeout(() => showToast('已自动恢复上次未同步的做题记录'), 300);
    }

    const prefs = state.progress.preferences || {};
    if (!savedTheme && prefs.theme) applyTheme(prefs.theme);
    if (prefs.recallLevel) state.recallLevel = prefs.recallLevel;
    if (typeof prefs.focusMode === 'boolean') state.focusMode = prefs.focusMode;
    syncEssaysFocusClass();

    // Top nav & browser history routing (popstate only; deduplicated via lastAppliedHash)
    document.querySelectorAll('#mainNav .nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchView(btn.dataset.view));
    });
    window.addEventListener('popstate', applyHashRoute);

    // Slide-over Textbook Drawer controls
    $('btnDrawerClose')?.addEventListener('click', closeTextbookDrawer);
    $('drawerBackdrop')?.addEventListener('click', closeTextbookDrawer);
    $('btnDrawerWide')?.addEventListener('click', toggleDrawerWide);

    // Theme & shortcuts modal
    $('btnThemeToggle')?.addEventListener('click', toggleTheme);
    $('btnShortcuts')?.addEventListener('click', () => $('shortcutsModal')?.classList.remove('hidden'));
    $('btnCloseShortcuts')?.addEventListener('click', () => $('shortcutsModal')?.classList.add('hidden'));
    $('shortcutsModal')?.addEventListener('click', (e) => {
      if (e.target === $('shortcutsModal')) $('shortcutsModal')?.classList.add('hidden');
    });

    // Architecture sprint drawer & fullscreen exit button fallback
    $('btnToggleSprintPlan')?.addEventListener('click', () => $('sprintDrawer')?.classList.toggle('hidden'));
    $('btnExitFullscreenTop')?.addEventListener('click', () => exitGraphFullscreen());

    // Essays filters & 3-level active recall controls
    const eSel = $('essayChapterSelect');
    if (eSel) {
      eSel.innerHTML = `<option value="ALL">全部章节（18单元）</option>`;
      state.data.syllabusToc.filter((u) => u.id !== 'ch18' && u.id !== 'ch19').forEach((u) => {
        const cnt = state.data.textbookReviewBank.questions.filter((q) => q.chapterId === u.id).length;
        const opt = document.createElement('option');
        opt.value = u.id;
        opt.textContent = `${u.fullTitle}（${cnt}题）`;
        eSel.appendChild(opt);
      });
      eSel.addEventListener('change', () => {
        state.essayCh = eSel.value;
        state.essayTargetId = null;
        state._pendingEssayScrollId = null;
        state.focusCursor = 0;
        syncUrl(false);
        renderEssays();
      });
    }

    document.querySelectorAll('#essayModuleTabs .chip').forEach((b) => {
      b.addEventListener('click', () => {
        state.essayMod = b.dataset.mod;
        state.essayCh = 'ALL';
        state.essayTargetId = null;
        state._pendingEssayScrollId = null;
        state.focusCursor = 0;
        syncUrl(false);
        renderEssays();
      });
    });
    $('essayTierSelect')?.addEventListener('change', (e) => {
      state.essayTier = e.target.value;
      state.essayTargetId = null;
      state._pendingEssayScrollId = null;
      state.focusCursor = 0;
      syncUrl(false);
      renderEssays();
    });
    $('essaySearchInput')?.addEventListener('input', (e) => {
      state.essayQuery = e.target.value.trim();
      state.essayTargetId = state._pendingEssayScrollId = null;
      syncUrl(true);
      state.focusCursor = 0;
      renderEssays();
    });

    document.querySelectorAll('#essayLayerGroup .recall-btn').forEach((b) => {
      b.addEventListener('click', () => {
        state.essayLayer = b.dataset.layer;
        state.essayTargetId = null;
        state._pendingEssayScrollId = null;
        state.focusCursor = 0;
        syncUrl(false);
        renderEssays();
      });
    });

    document.querySelectorAll('#recallLevelGroup .recall-btn').forEach((b) => {
      b.addEventListener('click', () => {
        state.recallLevel = Number(b.dataset.level);
        state.progress.preferences = state.progress.preferences || {};
        state.progress.preferences.recallLevel = state.recallLevel;
        syncUrl(true);
        saveProgress();
        renderEssays();
      });
    });
    $('chkShowMindMap')?.addEventListener('change', (e) => { state.showMindMap = e.target.checked; renderEssays(); });
    $('chkFocusMode')?.addEventListener('change', (e) => {
      state.focusMode = e.target.checked;
      state.progress.preferences = state.progress.preferences || {};
      state.progress.preferences.focusMode = state.focusMode;
      syncEssaysFocusClass();
      saveProgress();
      syncUrl(true);
      renderEssays();
    });
    $('btnShowTemplate')?.addEventListener('click', () => $('essayTemplateBox')?.classList.toggle('hidden'));
    $('btnHideTemplate')?.addEventListener('click', () => $('essayTemplateBox')?.classList.add('hidden'));

    // Exam Drill filter
    document.querySelectorAll('#drillTypeFilter .chip').forEach((b) => {
      b.addEventListener('click', () => {
        state.drillType = b.dataset.type;
        renderDrill();
        syncUrl(false);
      });
    });

    // MCQ controls
    const mSel = $('mcqChapterFilter');
    if (mSel) {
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
      mSel.addEventListener('change', () => { state.mcqChapter = mSel.value; buildMcqQueue(true); syncUrl(false); });
    }
    document.querySelectorAll('#mcqModes .chip').forEach((b) => {
      b.addEventListener('click', () => { state.mcqMode = b.dataset.mode; buildMcqQueue(true); syncUrl(false); });
    });
    $('btnMcqPrev')?.addEventListener('click', () => { if (state.mcqCursor > 0) { clearTimeout(state.autoNextTimer); state.mcqCursor--; renderMcq(); } });
    $('btnMcqNext')?.addEventListener('click', () => { if (state.mcqCursor < state.mcqQueue.length - 1) { clearTimeout(state.autoNextTimer); state.mcqCursor++; renderMcq(); } });
    $('btnMcqStar')?.addEventListener('click', () => {
      const id = state.mcqQueue[state.mcqCursor];
      const i = state.progress.mcq.starIds.indexOf(id);
      if (i >= 0) { state.progress.mcq.starIds.splice(i, 1); showToast('已取消收藏'); }
      else { state.progress.mcq.starIds.push(id); showToast('已加入收藏夹'); }
      saveProgress();
      renderMcq();
    });
    $('btnMcqRmWrong')?.addEventListener('click', () => {
      const id = state.mcqQueue[state.mcqCursor];
      state.progress.mcq.wrongIds = state.progress.mcq.wrongIds.filter((x) => x !== id);
      saveProgress();
      showToast('已移出错题本');
      if (state.mcqMode === 'wrong') { buildMcqQueue(false); syncUrl(true); } else renderMcq();
    });
    $('btnMcqBackSeq')?.addEventListener('click', () => { state.mcqMode = 'seq'; state.mcqChapter = 'all'; buildMcqQueue(true); syncUrl(false); });
    $('btnMcqSheet')?.addEventListener('click', openSheet);
    $('btnCloseSheet')?.addEventListener('click', () => $('sheetModal')?.classList.add('hidden'));
    $('sheetModal')?.addEventListener('click', (e) => { if (e.target === $('sheetModal')) $('sheetModal')?.classList.add('hidden'); });
    $('btnMcqNewRound')?.addEventListener('click', () => {
      state.progress.mcq.round = (state.progress.mcq.round || 1) + 1;
      state.progress.mcq.answered = {};
      saveProgress();
      showToast(`已开启第 ${state.progress.mcq.round} 轮冲刺（错题本已保留）`);
      buildMcqQueue(true);
      syncUrl(true);
    });

    // Concepts search
    $('conceptSearch')?.addEventListener('input', () => { renderConcepts(); syncUrl(true); });

    // Reader TOC & Search
    const tocEl = $('readerToc');
    if (tocEl) {
      state.data.syllabusToc.forEach((u) => {
        const b = document.createElement('button');
        b.className = 'toc-btn';
        b.dataset.id = u.id;
        b.textContent = u.fullTitle;
        b.addEventListener('click', () => { nav.jumpToReader(u.id); });
        tocEl.appendChild(b);
      });
    }
    $('btnGlobalSearch')?.addEventListener('click', () => runGlobalSearch().then(() => syncUrl(false)));
    $('globalSearchInput')?.addEventListener('keydown', (e) => { if (e.key === 'Enter') runGlobalSearch().then(() => syncUrl(false)); });
    $('btnClearSearch')?.addEventListener('click', () => {
      if ($('globalSearchInput')) $('globalSearchInput').value = '';
      nav.jumpToReader(state.currentReaderChapter);
    });

    // Global keyboard shortcuts (IME-safe, strict z-index Escape stack, overlay isolation)
    document.addEventListener('keydown', (e) => {
      if (e.isComposing) return;

      const shortcutsOpen = !$('shortcutsModal')?.classList.contains('hidden');
      const sheetOpen = !$('sheetModal')?.classList.contains('hidden');
      const drawerOpen = !$('textbookDrawer')?.classList.contains('hidden');

      if (e.key === 'Escape') {
        if (shortcutsOpen) {
          $('shortcutsModal')?.classList.add('hidden');
          return;
        }
        if (sheetOpen) {
          $('sheetModal')?.classList.add('hidden');
          return;
        }
        if (drawerOpen) {
          closeTextbookDrawer();
          return;
        }
        exitGraphFullscreen();
        return;
      }

      if (e.ctrlKey || e.metaKey || e.altKey) return;

      const activeEl = document.activeElement;
      const inInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes(activeEl?.tagName) || Boolean(activeEl?.isContentEditable);

      if (shortcutsOpen) {
        if (!inInput && e.key === '?') {
          e.preventDefault();
          $('shortcutsModal')?.classList.add('hidden');
        }
        return;
      }

      if (sheetOpen || drawerOpen) return;

      if (!inInput && e.key === '/') {
        e.preventDefault();
        switchView('reader');
        setTimeout(() => $('globalSearchInput')?.focus(), 40);
        return;
      }
      if (!inInput && e.key === '?') {
        e.preventDefault();
        $('shortcutsModal')?.classList.remove('hidden');
        return;
      }
      if (!inInput && e.key.toLowerCase() === 't') {
        toggleTheme();
        return;
      }

      if (inInput) return;
      handleEssayKeydown(e);
      handleMcqKeydown(e);
    });

    if (window.location.hash) {
      applyHashRoute();
    } else {
      renderArchitecture();
      syncUrl(true);
    }
  } catch (err) {
    console.error('Bootstrap failed:', err);
    const container = document.querySelector('.container') || document.body;
    const msg = err?.message ? String(err.message) : '无法连接到复习实验室服务';
    const card = document.createElement('div');
    card.className = 'card empty-box';
    card.innerHTML = `
      <div class="empty-emoji">⚠️</div>
      <h2 style="margin:0 0 8px;font-size:17px;">数据加载失败</h2>
      <p class="muted text-sm" style="margin:0 0 16px;"></p>
      <button type="button" class="btn btn-primary" id="btnRetryBootstrap">重新加载</button>
    `;
    card.querySelector('p').textContent = `初始化复习数据时出错：${msg}。请确认本地服务已启动后重试。`;
    card.querySelector('#btnRetryBootstrap').addEventListener('click', () => window.location.reload());
    container.prepend(card);
  }
}

bootstrap();
