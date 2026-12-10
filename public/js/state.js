export const SPRINT_TASKS = [
  { id: 'd1_map', day: 'Day 1 · 搭骨架', text: '全屏通览「🧱 原子核骨干网（29核）」，看清总→魂→体→保如何相连', actionLabel: '开全屏网', action: { type: 'graph_atoms_fs' } },
  { id: 'd1_m1_m2', day: 'Day 1 · 搭骨架', text: '专注模式啃透 M1 + M2 的 10 道底层原子核（导论–第5章）', actionLabel: '去啃核', action: { type: 'essays', mod: 'M1', layer: 'atom', focus: true } },
  { id: 'd1_mcq1', day: 'Day 1 · 搭骨架', text: '151道必考选择题顺序通刷第 1 轮，睡前清空错题本', actionLabel: '刷选择', action: { type: 'mcq', mode: 'seq' } },
  { id: 'd2_m3', day: 'Day 2 · 破核心', text: '集中攻克 M3「五位一体+科教人才」12 道底层原子核（第6–12章）', actionLabel: '啃M3核', action: { type: 'essays', mod: 'M3', layer: 'atom', focus: true } },
  { id: 'd2_m4', day: 'Day 2 · 破核心', text: '攻克 M4「安全/强军/统一/外交/自我革命」7 道底层原子核（第13–17章）', actionLabel: '啃M4核', action: { type: 'essays', mod: 'M4', layer: 'atom', focus: true } },
  { id: 'd2_drill', day: 'Day 2 · 破核心', text: '完成「应试实战演练」前 5 套，练习用原子核拼装大题与材料题', actionLabel: '去演练', action: { type: 'drill' } },
  { id: 'd3_recall', day: 'Day 3 · 稳输出', text: '速览 40 道「上层拼装题」配方 + 用①骨架盲背口述优先复习题', actionLabel: '看配方', action: { type: 'essays', mod: 'ALL', layer: 'composite', level: 1 } },
  { id: 'd3_drill2', day: 'Day 3 · 稳输出', text: '完成剩余实战演练 + 速览 33 个核心概念防混淆', actionLabel: '看概念', action: { type: 'concepts' } },
  { id: 'd3_mcq3', day: 'Day 3 · 稳输出', text: '151道选择题乱序模拟（≥95%）+ 考前 1 小时背题速刷清零错题', actionLabel: '乱序冲刺', action: { type: 'mcq', mode: 'shuffle' } },
];

export const MOD_COLORS = {
  M1: '#c81e1e',
  M2: '#d95d16',
  M3: '#1d4ed8',
  M4: '#047857',
};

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
};

export const $ = (id) => document.getElementById(id);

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

export async function saveProgress() {
  try {
    await fetch('/api/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(state.progress),
    });
  } catch (e) {
    console.error('Failed to save progress:', e);
  }
}

export function applyTheme(theme) {
  const t = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', t);
  localStorage.setItem('xigai_theme', t);
  const btn = $('btnThemeToggle');
  if (btn) btn.textContent = t === 'dark' ? '☀️' : '🌙';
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
  showToast(next === 'dark' ? '已切换至深色护眼模式' : '已切换至暖纸浅色模式');
}

// Navigation bus populated by app.js
export const nav = {
  switchView: () => {},
  jumpToEssay: () => {},
  jumpToChapterEssays: () => {},
  jumpToMcq: () => {},
  jumpToReader: () => {},
  jumpToSearch: () => {},
  jumpToConcept: () => {},
  openTextbook: () => {},
  syncUrl: () => {},
};
