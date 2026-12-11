export const SPRINT_TASKS = [
  { id: 'd1_map', day: 'Day 1 · 搭骨架', text: '全屏通览「原子核骨干网（29核）」，看清总→魂→体→保如何相连', actionLabel: '开全屏网', action: { type: 'graph_atoms_fs' } },
  { id: 'd1_m1_m2', day: 'Day 1 · 搭骨架', text: '专注模式啃透 M1 + M2 的 10 道底层原子核（导论–第5章）', actionLabel: '去啃核', action: { type: 'essays', mod: 'M1,M2', layer: 'atom', focus: true } },
  { id: 'd1_mcq1', day: 'Day 1 · 搭骨架', text: '151道必考选择题顺序通刷第 1 轮，睡前清空错题本', actionLabel: '刷选择', action: { type: 'mcq', mode: 'seq' } },
  { id: 'd2_m3', day: 'Day 2 · 破核心', text: '集中攻克 M3「五位一体+科教人才」12 道底层原子核（第6–12章）', actionLabel: '啃M3核', action: { type: 'essays', mod: 'M3', layer: 'atom', focus: true } },
  { id: 'd2_m4', day: 'Day 2 · 破核心', text: '攻克 M4「安全/强军/统一/外交/自我革命」7 道底层原子核（第13–17章）', actionLabel: '啃M4核', action: { type: 'essays', mod: 'M4', layer: 'atom', focus: true } },
  { id: 'd2_drill', day: 'Day 2 · 破核心', text: '完成「应试实战演练」前 5 套，练习用原子核拼装大题与材料题', actionLabel: '去演练', action: { type: 'drill' } },
  { id: 'd3_recall', day: 'Day 3 · 稳输出', text: '速览 40 道「上层拼装题」配方 + 用①骨架盲背口述优先复习题', actionLabel: '看配方', action: { type: 'essays', mod: 'ALL', layer: 'composite', level: 1 } },
  { id: 'd3_drill2', day: 'Day 3 · 稳输出', text: '完成剩余实战演练 + 速览 53 个核心概念防混淆', actionLabel: '看概念', action: { type: 'concepts' } },
  { id: 'd3_mcq3', day: 'Day 3 · 稳输出', text: '151道选择题乱序模拟（≥95%）+ 考前 1 小时背题速刷清零错题', actionLabel: '乱序冲刺', action: { type: 'mcq', mode: 'shuffle' } },
];

export const MOD_COLORS = {
  M1: '#B82825',
  M2: '#C2410C',
  M3: '#1D4ED8',
  M4: '#047857',
};

export const MOD_COLORS_DARK = {
  M1: '#F87171',
  M2: '#FB923C',
  M3: '#60A5FA',
  M4: '#34D399',
};

export const MOD_COLOR_VARS = {
  M1: 'var(--mod-m1)',
  M2: 'var(--mod-m2)',
  M3: 'var(--mod-m3)',
  M4: 'var(--mod-m4)',
};

export const MOD_SOFT_VARS = {
  M1: 'var(--mod-m1-soft)',
  M2: 'var(--mod-m2-soft)',
  M3: 'var(--mod-m3-soft)',
  M4: 'var(--mod-m4-soft)',
};

export function getModColor(modId) {
  const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
  const map = isDark ? MOD_COLORS_DARK : MOD_COLORS;
  return map[modId] || map.M1;
}

const ICON_SUN = '<svg class="icon-svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="3"/><path d="M8 1.6v1.6M8 12.8v1.6M1.6 8h1.6M12.8 8h1.6M3.5 3.5l1.1 1.1M11.4 11.4l1.1 1.1M12.5 3.5l-1.1 1.1M4.6 11.4l-1.1 1.1"/></svg>';
const ICON_MOON = '<svg class="icon-svg" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.2 9.8A5.6 5.6 0 0 1 6.2 2.8a5.6 5.6 0 1 0 7 7Z"/></svg>';

export const state = {
  data: null,
  progress: null,
  currentView: 'architecture',

  // Essay view state
  essayMod: 'ALL',
  essayCh: 'ALL',
  essayTier: 'ALL',
  essayLayer: 'ALL',
  essayQuery: '',
  essayTargetId: null,
  recallLevel: 2,
  showMindMap: true,
  focusMode: false,
  focusCursor: 0,

  // MCQ view state
  mcqMode: 'seq',
  mcqChapter: 'all',
  mcqQueue: [],
  mcqCursor: 0,
  autoNextTimer: null,

  // Drill state
  drillType: 'ALL',
  currentDrillId: 'drill-01',

  // Reader state
  currentReaderChapter: 'ch00',
  readerTarget: {},
};

export const $ = (id) => document.getElementById(id);

export function alignBelowHeader(el) {
  requestAnimationFrame(() => {
    if (!el?.getClientRects().length) return;
    const header = document.querySelector('.topbar');
    el.style.scrollMarginTop = ((header?.offsetHeight || 0) + 12) + 'px';
    el.scrollIntoView({ behavior: 'instant', block: 'start' });
  });
}

export function escHtml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function showToast(msg) {
  const el = $('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.add('hidden'), 1900);
}

export const PROGRESS_BACKUP_KEY = 'xigai_progress_backup_v1';

let saving = false;
let dirty = false;
let unsynced = false;
let warnedSaveFail = false;

function writeLocalBackup() {
  if (!state.progress) return;
  try {
    localStorage.setItem(PROGRESS_BACKUP_KEY, JSON.stringify(state.progress));
  } catch {
    // ignore quota errors
  }
}

export function readLocalProgressBackup() {
  try {
    const raw = localStorage.getItem(PROGRESS_BACKUP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function flushProgressBeacon() {
  if (!state.progress || (!unsynced && !dirty && !saving)) return;
  writeLocalBackup();
  const payload = JSON.stringify(state.progress);
  const blob = new Blob([payload], { type: 'application/json' });
  if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
    const sent = navigator.sendBeacon('/api/progress', blob);
    if (sent) {
      dirty = false;
      return;
    }
  }
  try {
    fetch('/api/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true,
    });
    dirty = false;
  } catch {
    // ignore during unload
  }
}

export async function saveProgress() {
  if (!state.progress) return;
  state.progress.updatedAt = Date.now();
  writeLocalBackup();
  unsynced = true;

  if (saving) {
    dirty = true;
    return;
  }
  saving = true;
  try {
    do {
      dirty = false;
      const res = await fetch('/api/progress', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(state.progress),
        keepalive: true,
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      if (!dirty) {
        unsynced = false;
        warnedSaveFail = false;
      }
    } while (dirty);
  } catch (e) {
    console.error('Failed to save progress:', e);
    unsynced = true;
    if (!warnedSaveFail) {
      warnedSaveFail = true;
      showToast('本地服务暂未响应，进度已暂存浏览器并在下次自动同步');
    }
  } finally {
    saving = false;
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('pagehide', flushProgressBeacon);
  window.addEventListener('beforeunload', flushProgressBeacon);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushProgressBeacon();
    } else if (document.visibilityState === 'visible' && unsynced) {
      saveProgress();
    }
  });
}

export function applyTheme(theme) {
  const t = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', t);
  localStorage.setItem('xigai_theme', t);
  const btn = $('btnThemeToggle');
  if (btn) {
    btn.innerHTML = t === 'dark' ? ICON_SUN : ICON_MOON;
    btn.title = t === 'dark' ? '切换至暖纸浅色模式 (T)' : '切换至墨韵深色模式 (T)';
  }
  if (state.progress) {
    state.progress.preferences = state.progress.preferences || {};
    state.progress.preferences.theme = t;
  }
}

export function toggleTheme() {
  const cur = document.documentElement.getAttribute('data-theme') || 'light';
  const next = cur === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  saveProgress();
  showToast(next === 'dark' ? '已切换至墨韵深色模式' : '已切换至暖纸浅色模式');
}

// Navigation bus populated by app.js
export const nav = {
  switchView: () => {},
  openEssays: () => {},
  jumpToEssay: () => {},
  jumpToChapterEssays: () => {},
  jumpToMcq: () => {},
  jumpToReader: () => {},
  jumpToSearch: () => {},
  jumpToConcept: () => {},
  openTextbook: () => {},
  syncUrl: () => {},
};
