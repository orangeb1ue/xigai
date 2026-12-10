export const SPRINT_TASKS = [
  { id: 'd1_map', day: 'Day 1 · 搭骨架', text: '在「交互知识图谱」中通览“总→魂→体→保”与 6 条跨章桥梁，建立全书整体坐标' },
  { id: 'd1_m1_m2', day: 'Day 1 · 搭骨架', text: '开启专注单题模式 + 三级主动回忆，攻克 M1、M2 核心必背大题（导论–第5章）' },
  { id: 'd1_mcq1', day: 'Day 1 · 搭骨架', text: '151道必考选择题顺序通刷第 1 轮，睡前清空错题本' },
  { id: 'd2_m3', day: 'Day 2 · 破核心', text: '集中攻克 M3「五位一体+科教人才」核心必背大题（第6–12章）' },
  { id: 'd2_m4', day: 'Day 2 · 破核心', text: '攻克 M4「国安/强军/一国两制/外交/自我革命」核心必背大题（第13–17章）' },
  { id: 'd2_drill', day: 'Day 2 · 破核心', text: '完成「应试实战演练」前 5 套，训练跨章审题拆解与采分点组装' },
  { id: 'd3_recall', day: 'Day 3 · 稳输出', text: '筛选「优先复习」，用①一级骨架盲背逐题口述 30 秒答题提纲' },
  { id: 'd3_drill2', day: 'Day 3 · 稳输出', text: '完成剩余 5 套实战演练 + 速览 33 个核心概念双向矩阵' },
  { id: 'd3_mcq3', day: 'Day 3 · 稳输出', text: '151道选择题乱序模拟（目标 ≥ 95%）+ 考前 1 小时背题速刷清零易混题' },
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
