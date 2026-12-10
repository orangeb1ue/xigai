import { pastEssayIds } from './navigation.js';
import {
  $,
  escHtml,
  state,
  saveProgress,
  nav,
  SPRINT_TASKS,
  MOD_COLOR_VARS,
  MOD_SOFT_VARS,
  getModColor,
} from './state.js';

// ==================== MODULE STATE ====================
let graphLayout = 'spine'; // 'spine' | 'atoms' | 'web'
let focusModule = 'ALL'; // 'ALL' | 'M1'..'M4'
let activeBridgeId = 'ALL'; // 'ALL' | 'B1'..'B6'
let activeRelType = 'ALL';
let selectedNodeId = 'M1';
let selectedAtomId = 'ch02-q03';
let isGraphFullscreen = false;
let heatmapMode = false;
let graphSearchQuery = '';
let inspectorCollapsed = false;
let activeInspector = { kind: 'node', id: 'M1' };

// Pan & Zoom state (SVG viewBox is 1:1 with #graphViewport CSS pixels)
const MIN_SCALE = 0.28;
let panX = 0;
let panY = 0;
let scale = 1;
let isDragging = false;
let dragMoved = false;
let downClientX = 0;
let downClientY = 0;
let dragStartX = 0;
let dragStartY = 0;
let listenersBound = false;
let resizeObserver = null;
let resizeTimer = null;
let themeObserver = null;

// High-contrast solid fills for selected nodes (always >4.5:1 with #FFFFFF in both themes)
const SELECTED_MOD_FILLS = {
  M1: '#B82825',
  M2: '#C2410C',
  M3: '#1D4ED8',
  M4: '#047857',
};

const REL_COLOR_KEYS = ['mainline', 'causal', 'support', 'cross_progress', 'hierarchy', 'spine'];

const REL_COLOR_VARS = {
  mainline: '--rel-mainline',
  causal: '--rel-causal',
  support: '--rel-support',
  cross_progress: '--rel-cross',
  hierarchy: '--rel-hierarchy',
  spine: '--rel-spine',
};

const REL_COLOR_FALLBACKS = {
  light: {
    mainline: '#DC2626',
    causal: '#7C3AED',
    support: '#2563EB',
    cross_progress: '#0891B2',
    hierarchy: '#64748B',
    spine: '#475569',
  },
  dark: {
    mainline: '#F87171',
    causal: '#C084FC',
    support: '#60A5FA',
    cross_progress: '#22D3EE',
    hierarchy: '#94A3B8',
    spine: '#CBD5E1',
  },
};

const BRIDGE_DARK_COLORS = {
  B1: '#F87171',
  B2: '#C084FC',
  B3: '#FB923C',
  B4: '#34D399',
  B5: '#60A5FA',
  B6: '#22D3EE',
};

function isDarkTheme() {
  return document.documentElement.getAttribute('data-theme') === 'dark';
}

function getRelColor(type) {
  const key = REL_COLOR_VARS[type] ? type : 'hierarchy';
  const theme = isDarkTheme() ? 'dark' : 'light';
  const fallback = REL_COLOR_FALLBACKS[theme][key] || (theme === 'dark' ? '#94A3B8' : '#64748B');
  return `var(${REL_COLOR_VARS[key]}, ${fallback})`;
}

function getBridgeColor(bridgeOrId, rawColor) {
  const id = typeof bridgeOrId === 'string' ? bridgeOrId : bridgeOrId?.id;
  const base = rawColor || (typeof bridgeOrId === 'object' ? bridgeOrId?.color : null) || getRelColor('hierarchy');
  if (isDarkTheme() && id && BRIDGE_DARK_COLORS[id]) return BRIDGE_DARK_COLORS[id];
  return base;
}

const ATOM_CARD = { w: 216, h: 66, rx: 10 };
const ATOM_COL_XS = [124, 392, 660, 928, 1196];
const ATOM_MAX_ROW_STEP = 112;
const ARROW_GAP = 3;

// ==================== FULLSCREEN & VIEWPORT FIT ====================
function syncFullscreenUi() {
  $('graphShell')?.classList.toggle('fullscreen', isGraphFullscreen);
  $('btnExitFullscreenTop')?.classList.toggle('hidden', !isGraphFullscreen);
  document.body.classList.toggle('graph-fs-open', isGraphFullscreen);
}

function enterGraphFullscreen() {
  if (isGraphFullscreen) return false;
  isGraphFullscreen = true;
  if (window.innerWidth <= 1024) {
    inspectorCollapsed = true;
    $('graphShell')?.classList.toggle('inspector-collapsed', inspectorCollapsed);
  }
  syncFullscreenUi();
  renderKnowledgeGraph({ fit: true });
  return true;
}

export function exitGraphFullscreen() {
  if (!isGraphFullscreen) return false;
  isGraphFullscreen = false;
  syncFullscreenUi();
  requestAnimationFrame(() => fitToViewport(24));
  return true;
}

export function toggleGraphFullscreen() {
  if (isGraphFullscreen) {
    exitGraphFullscreen();
  } else {
    enterGraphFullscreen();
  }
}

function applyTransform() {
  const g = document.getElementById('graphZoomLayer');
  if (g) g.setAttribute('transform', `translate(${panX.toFixed(2)}, ${panY.toFixed(2)}) scale(${scale.toFixed(4)})`);
}

function syncSvgViewBox() {
  const svg = $('knowledgeGraphSvg');
  const vp = $('graphViewport');
  if (!svg || !vp) return { vw: 960, vh: 600 };
  const vw = Math.max(320, vp.clientWidth || 960);
  const vh = Math.max(320, vp.clientHeight || 600);
  svg.setAttribute('viewBox', `0 0 ${vw} ${vh}`);
  return { vw, vh };
}

function fitToViewport(padding = 24) {
  const svg = $('knowledgeGraphSvg');
  const g = document.getElementById('graphZoomLayer');
  if (!svg || !g) return;
  const { vw, vh } = syncSvgViewBox();
  let bbox;
  try {
    bbox = g.getBBox();
  } catch {
    return;
  }
  if (!bbox || bbox.width <= 0 || bbox.height <= 0) return;
  const availW = Math.max(80, vw - padding * 2);
  const availH = Math.max(80, vh - padding * 2);
  const nextScale = Math.min(1.25, Math.max(MIN_SCALE, Math.min(availW / bbox.width, availH / bbox.height)));
  scale = nextScale;
  panX = (vw - bbox.width * scale) / 2 - bbox.x * scale;
  panY = (vh - bbox.height * scale) / 2 - bbox.y * scale;
  applyTransform();
}

function zoomAtPoint(cx, cy, factor) {
  const nextScale = Math.min(2.6, Math.max(MIN_SCALE, scale * factor));
  if (Math.abs(nextScale - scale) < 1e-4) return;
  panX = cx - (cx - panX) * (nextScale / scale);
  panY = cy - (cy - panY) * (nextScale / scale);
  scale = nextScale;
  applyTransform();
}

// ==================== SHARED VISUAL HELPERS ====================
function shortChapterLabel(chapterTitle) {
  const s = String(chapterTitle || '').trim();
  const m = s.match(/^(导论|结语|第[一二三四五六七八九十百0-9]+章)/);
  return m ? m[1] : s.slice(0, 4);
}

function truncateLabel(str, maxLen = 8) {
  const s = String(str || '').trim();
  return s.length > maxLen ? s.slice(0, maxLen) + '…' : s;
}

function splitTitleLines(text, maxSingle = 13) {
  const s = String(text || '').trim();
  if (s.length <= maxSingle) return [s];
  const mid = Math.ceil(s.length / 2);
  return [s.slice(0, mid), s.slice(mid)];
}

function hideGraphTooltip() {
  $('graphTooltip')?.classList.add('hidden');
}

function clearSearchQuery() {
  if (!graphSearchQuery) return;
  graphSearchQuery = '';
  const inp = $('graphSearchInput');
  if (inp) inp.value = '';
}

function positionTooltip(tooltip, viewport, clientX, clientY) {
  if (!tooltip || !viewport) return;
  tooltip.classList.remove('hidden');
  const rect = viewport.getBoundingClientRect();
  const tw = tooltip.offsetWidth || 280;
  const th = tooltip.offsetHeight || 120;
  const px = clientX - rect.left;
  const py = clientY - rect.top;

  let left = px + 16;
  if (left + tw > rect.width - 10) left = px - tw - 16;
  left = Math.min(Math.max(10, left), Math.max(10, rect.width - tw - 10));

  let top = py + 14;
  if (top + th > rect.height - 10) top = py - th - 14;
  top = Math.min(Math.max(10, top), Math.max(10, rect.height - th - 10));

  tooltip.style.left = `${Math.round(left)}px`;
  tooltip.style.top = `${Math.round(top)}px`;
}

function syncToolbarByLayout() {
  const bSel = $('graphBridgeSelect');
  if (bSel) bSel.classList.toggle('hidden', graphLayout === 'atoms');
}

function updateSearchUi(matchedCount, totalCount) {
  const clearBtn = $('btnGraphSearchClear');
  const countEl = $('graphSearchCount');
  const hasQ = graphSearchQuery.length > 0;
  if (clearBtn) clearBtn.classList.toggle('hidden', !hasQ);
  if (!countEl) return;
  if (!hasQ) {
    countEl.classList.add('hidden');
    countEl.textContent = '';
    countEl.style.background = '';
    countEl.style.color = '';
    return;
  }
  countEl.classList.remove('hidden');
  if (matchedCount === 0) {
    countEl.textContent = '0 命中';
    countEl.style.background = 'var(--accent)';
    countEl.style.color = '#FFFEFC';
  } else {
    countEl.textContent = `命中 ${matchedCount}/${totalCount}`;
    countEl.style.background = 'var(--accent-soft)';
    countEl.style.color = 'var(--accent)';
  }
}

function clearBlockingFilters() {
  let changed = false;
  if (graphSearchQuery) {
    graphSearchQuery = '';
    const inp = $('graphSearchInput');
    if (inp) inp.value = '';
    changed = true;
  }
  if (focusModule !== 'ALL') {
    focusModule = 'ALL';
    syncFocusTabs();
    changed = true;
  }
  if (activeRelType !== 'ALL') {
    activeRelType = 'ALL';
    changed = true;
  }
  if (activeBridgeId !== 'ALL') {
    activeBridgeId = 'ALL';
    if ($('graphBridgeSelect')) $('graphBridgeSelect').value = 'ALL';
    changed = true;
  }
  return changed;
}

/**
 * 4-tier visual priority state machine:
 * selected > neighbor > context > dimmed
 */
function resolveNodeTier(id, { selectedId, neighborIds, searchActive, searchHits, filterActive, filterHits }) {
  if (id === selectedId) return 'selected';
  if (searchActive) {
    return searchHits.has(id) ? 'neighbor' : 'dimmed';
  }
  if (filterActive) {
    return filterHits.has(id) ? 'neighbor' : 'dimmed';
  }
  if (neighborIds.has(id)) return 'neighbor';
  return 'context';
}

function getHeatmapColors(pct) {
  if (pct >= 80) return { fill: 'var(--ok-soft)', stroke: 'var(--ok)' };
  if (pct > 0) return { fill: 'var(--warn-soft)', stroke: 'var(--warn)' };
  return { fill: 'var(--accent-soft)', stroke: 'var(--accent)' };
}

function getAtomHeatmapColors(st) {
  if (st === 'mastered') return { fill: 'var(--ok-soft)', stroke: 'var(--ok)' };
  if (st === 'fuzzy') return { fill: 'var(--warn-soft)', stroke: 'var(--warn)' };
  return { fill: 'var(--accent-soft)', stroke: 'var(--accent)' };
}

function formatInspectorCloze(raw, masked = true) {
  const escaped = escHtml(raw);
  const cls = masked ? 'cloze masked' : 'cloze revealed';
  const hasMustache = /\{\{[\s\S]+?\}\}/.test(escaped);
  return escaped.replace(/(\{\{[\s\S]+?\}\})|(【[^】]+】)/g, (match, mustache, bracket) => {
    if (mustache) {
      return `<span class="${cls}" title="点击切换核对">${mustache.slice(2, -2)}</span>`;
    }
    if (bracket) {
      return hasMustache
        ? `<strong>${bracket}</strong>`
        : `<span class="${cls}" title="点击切换核对">${bracket}</span>`;
    }
    return match;
  });
}

// ==================== PORT-TO-PORT BEZIER ROUTING (ATOMS) ====================
function slotOffset(index, total, span) {
  if (total <= 1) return 0;
  const maxSpan = Math.min(span, (total - 1) * 14);
  return ((index / (total - 1)) - 0.5) * maxSpan;
}

function classifyEdgePorts(p1, p2) {
  const dc = p2.col - p1.col;
  const dr = p2.row - p1.row;
  if (dc === 0 && Math.abs(dr) === 1) {
    return dr > 0
      ? { kind: 'same-adj', sSide: 'bottom', tSide: 'top' }
      : { kind: 'same-adj', sSide: 'top', tSide: 'bottom' };
  }
  if (dc === 0) {
    const side = p1.col === 4 ? 'left' : 'right';
    return { kind: 'same-skip', sSide: side, tSide: side };
  }
  if (Math.abs(dc) === 1) {
    return dc > 0
      ? { kind: 'adj-col', sSide: 'right', tSide: 'left' }
      : { kind: 'adj-col', sSide: 'left', tSide: 'right' };
  }
  return dc > 0
    ? { kind: 'multi-col', sSide: 'right', tSide: 'left' }
    : { kind: 'multi-col', sSide: 'left', tSide: 'right' };
}

function rectsOverlap(a, b) {
  return !(a.x2 <= b.x1 || a.x1 >= b.x2 || a.y2 <= b.y1 || a.y1 >= b.y2);
}

function evalCubicBezier(sp, c1, c2, tp, t) {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  const x = mt2 * mt * sp.x + 3 * mt2 * t * c1.x + 3 * mt * t2 * c2.x + t2 * t * tp.x;
  const y = mt2 * mt * sp.y + 3 * mt2 * t * c1.y + 3 * mt * t2 * c2.y + t2 * t * tp.y;
  const tx = 3 * mt2 * (c1.x - sp.x) + 6 * mt * t * (c2.x - c1.x) + 3 * t2 * (tp.x - c2.x);
  const ty = 3 * mt2 * (c1.y - sp.y) + 6 * mt * t * (c2.y - c1.y) + 3 * t2 * (tp.y - c2.y);
  const len = Math.hypot(tx, ty) || 1;
  return { x, y, nx: -ty / len, ny: tx / len };
}

function evalQuadBezier(sp, q, tp, t) {
  const mt = 1 - t;
  const x = mt * mt * sp.x + 2 * mt * t * q.x + t * t * tp.x;
  const y = mt * mt * sp.y + 2 * mt * t * q.y + t * t * tp.y;
  const tx = 2 * mt * (q.x - sp.x) + 2 * t * (tp.x - q.x);
  const ty = 2 * mt * (q.y - sp.y) + 2 * t * (tp.y - q.y);
  const len = Math.hypot(tx, ty) || 1;
  return { x, y, nx: -ty / len, ny: tx / len };
}

function placeAtomEdgeLabel(r, pillW, pillH, nodeRects, placedPills) {
  const tSamples = [0.5, 0.38, 0.62, 0.28, 0.72, 0.2, 0.8];
  const normalOffsets = [22, -22, 38, -38];
  const makeBox = (cx, cy) => ({
    x1: cx - pillW / 2 - 2,
    y1: cy - pillH / 2 - 2,
    x2: cx + pillW / 2 + 2,
    y2: cy + pillH / 2 + 2,
  });
  const countHits = (box) => {
    let nodeHits = 0;
    let pillHits = 0;
    for (let i = 0; i < nodeRects.length; i++) {
      if (rectsOverlap(box, nodeRects[i])) nodeHits++;
    }
    for (let i = 0; i < placedPills.length; i++) {
      if (rectsOverlap(box, placedPills[i])) pillHits++;
    }
    return { nodeHits, pillHits, total: nodeHits * 3 + pillHits };
  };

  let best = null;
  const tryPoint = (cx, cy) => {
    const box = makeBox(cx, cy);
    const hits = countHits(box);
    if (hits.nodeHits === 0 && hits.pillHits === 0) {
      placedPills.push(box);
      return { x: cx, y: cy };
    }
    if (!best || hits.total < best.score) {
      best = { x: cx, y: cy, box, score: hits.total };
    }
    return null;
  };

  const sampled = tSamples.map((t) => evalCubicBezier(r.sp, r.c1, r.c2, r.tp, t));
  for (let i = 0; i < sampled.length; i++) {
    const hit = tryPoint(sampled[i].x, sampled[i].y);
    if (hit) return hit;
  }
  for (let j = 0; j < normalOffsets.length; j++) {
    const off = normalOffsets[j];
    for (let i = 0; i < sampled.length; i++) {
      const pt = sampled[i];
      const hit = tryPoint(pt.x + pt.nx * off, pt.y + pt.ny * off);
      if (hit) return hit;
    }
  }
  if (best) {
    placedPills.push(best.box);
    return { x: best.x, y: best.y };
  }
  const fallbackBox = makeBox(r.midX, r.midY);
  placedPills.push(fallbackBox);
  return { x: r.midX, y: r.midY };
}

function placeBridgeEdgeLabel(sp, q, tp, idx, pillW, pillH, nodeRects, placedPills) {
  const t0 = 0.38 + (idx % 3) * 0.12;
  const tList = [t0, 0.5, 0.32, 0.68, 0.24, 0.76];
  const yOffsets = [0, -24, 24, -44, 44];
  const makeBox = (cx, cy) => ({
    x1: cx - pillW / 2 - 2,
    y1: cy - pillH / 2 - 2,
    x2: cx + pillW / 2 + 2,
    y2: cy + pillH / 2 + 2,
  });
  const countHits = (box) => {
    let nodeHits = 0;
    let pillHits = 0;
    for (let i = 0; i < nodeRects.length; i++) {
      if (rectsOverlap(box, nodeRects[i])) nodeHits++;
    }
    for (let i = 0; i < placedPills.length; i++) {
      if (rectsOverlap(box, placedPills[i])) pillHits++;
    }
    return { nodeHits, pillHits, total: pillHits * 4 + nodeHits };
  };

  let best = null;
  for (let oi = 0; oi < yOffsets.length; oi++) {
    const dy = yOffsets[oi];
    for (let ti = 0; ti < tList.length; ti++) {
      const pt = evalQuadBezier(sp, q, tp, tList[ti]);
      const cx = pt.x;
      const cy = pt.y + dy;
      const box = makeBox(cx, cy);
      const hits = countHits(box);
      if (hits.pillHits === 0 && hits.nodeHits === 0) {
        placedPills.push(box);
        return { x: cx, y: cy };
      }
      if (!best || hits.total < best.score) {
        best = { x: cx, y: cy, box, score: hits.total };
      }
    }
  }
  placedPills.push(best.box);
  return { x: best.x, y: best.y };
}

function routeAtomEdges(edges, pos, laneTop = 52) {
  // Group edges per (nodeId, side) for port fan-out
  const portBuckets = new Map();
  const addBucket = (nodeId, side, edgeIdx, isTarget) => {
    const key = `${nodeId}:${side}`;
    if (!portBuckets.has(key)) portBuckets.set(key, []);
    portBuckets.get(key).push({ edgeIdx, isTarget });
  };

  const metas = edges.map((e, idx) => {
    const p1 = pos.get(e.source);
    const p2 = pos.get(e.target);
    if (!p1 || !p2) return null;
    const cls = classifyEdgePorts(p1, p2);
    addBucket(e.source, cls.sSide, idx, false);
    addBucket(e.target, cls.tSide, idx, true);
    return { p1, p2, ...cls, idx, e };
  });

  // Sort each bucket by the opposite node's orthogonal coordinate to minimize crossings
  portBuckets.forEach((list, key) => {
    const [, side] = key.split(':');
    list.sort((a, b) => {
      const ma = metas[a.edgeIdx];
      const mb = metas[b.edgeIdx];
      const oa = a.isTarget ? ma.p1 : ma.p2;
      const ob = b.isTarget ? mb.p1 : mb.p2;
      return (side === 'left' || side === 'right') ? oa.y - ob.y : oa.x - ob.x;
    });
  });

  const getPortCoord = (nodeId, p, side, edgeIdx, isTarget, withGap) => {
    const list = portBuckets.get(`${nodeId}:${side}`) || [];
    const slotIdx = list.findIndex((item) => item.edgeIdx === edgeIdx && item.isTarget === isTarget);
    const total = list.length;
    const gap = withGap ? ARROW_GAP : 0;

    if (side === 'left') {
      const off = slotOffset(slotIdx, total, p.h - 24);
      return { x: p.x - p.w / 2 - gap, y: p.y + off, borderX: p.x - p.w / 2, borderY: p.y + off };
    }
    if (side === 'right') {
      const off = slotOffset(slotIdx, total, p.h - 24);
      return { x: p.x + p.w / 2 + gap, y: p.y + off, borderX: p.x + p.w / 2, borderY: p.y + off };
    }
    if (side === 'top') {
      const off = slotOffset(slotIdx, total, p.w - 48);
      return { x: p.x + off, y: p.y - p.h / 2 - gap, borderX: p.x + off, borderY: p.y - p.h / 2 };
    }
    const off = slotOffset(slotIdx, total, p.w - 48);
    return { x: p.x + off, y: p.y + p.h / 2 + gap, borderX: p.x + off, borderY: p.y + p.h / 2 };
  };

  return metas.map((m) => {
    if (!m) return null;
    const { p1, p2, kind, sSide, tSide, idx, e } = m;
    const sp = getPortCoord(e.source, p1, sSide, idx, false, false);
    const tp = getPortCoord(e.target, p2, tSide, idx, true, true);
    let c1x, c1y, c2x, c2y;

    if (kind === 'same-adj') {
      const dy = Math.abs(tp.y - sp.y) * 0.45;
      const dir = tp.y >= sp.y ? 1 : -1;
      c1x = sp.x;
      c1y = sp.y + dir * dy;
      c2x = tp.x;
      c2y = tp.y - dir * dy;
    } else if (kind === 'same-skip') {
      const dir = sSide === 'left' ? -1 : 1;
      const spanRows = Math.abs(p2.row - p1.row);
      const bulge = Math.min(44, 24 + (spanRows - 1) * 10);
      c1x = sp.x + dir * bulge;
      c1y = sp.y;
      c2x = tp.x + dir * bulge;
      c2y = tp.y;
    } else if (kind === 'adj-col') {
      const dir = sSide === 'right' ? 1 : -1;
      const dx = Math.max(24, Math.abs(tp.x - sp.x) * 0.48);
      c1x = sp.x + dir * dx;
      c1y = sp.y;
      c2x = tp.x - dir * dx;
      c2y = tp.y;
    } else {
      const dc = p2.col - p1.col;
      const dir = dc > 0 ? 1 : -1;
      const spanCols = Math.abs(dc);
      const dx = Math.abs(tp.x - sp.x) * 0.30;
      // Forward long edges arch upward; backward return edges arch downward
      const archMag = Math.min(118, 46 + (spanCols - 1) * 24);
      const archY = dc > 0 ? -archMag : archMag;
      const minY = laneTop + 12;
      c1x = sp.x + dir * dx;
      c1y = Math.max(minY, sp.y + archY);
      c2x = tp.x - dir * dx;
      c2y = Math.max(minY, tp.y + archY);
    }

    const d = `M ${sp.x.toFixed(1)} ${sp.y.toFixed(1)} C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${tp.x.toFixed(1)} ${tp.y.toFixed(1)}`;
    // Exact cubic Bezier midpoint at t = 0.5
    const midX = 0.125 * sp.x + 0.375 * c1x + 0.375 * c2x + 0.125 * tp.x;
    const midY = 0.125 * sp.y + 0.375 * c1y + 0.375 * c2y + 0.125 * tp.y;

    return {
      d,
      midX,
      midY,
      sp: { x: sp.x, y: sp.y },
      c1: { x: c1x, y: c1y },
      c2: { x: c2x, y: c2y },
      tp: { x: tp.x, y: tp.y },
      sourcePort: { x: sp.borderX, y: sp.borderY },
      targetPort: { x: tp.borderX, y: tp.borderY },
    };
  });
}

// ==================== ATOM NETWORK GRAPH (6-LAYER SVG) ====================
function renderAtomNetworkGraph(svg, { fit = false } = {}) {
  hideGraphTooltip();
  const net = state.data.atomNetwork;
  if (!net) return;
  syncSvgViewBox();
  syncToolbarByLayout();

  // Reset activeRelType if it does not exist in atom network before computing highlights
  const presentRelTypes = new Set((net.edges || []).map((e) => e.type));
  if (activeRelType !== 'ALL' && !presentRelTypes.has(activeRelType)) {
    activeRelType = 'ALL';
  }

  // Compute 5-column non-overlapping layout: M1 | M2 | M3a | M3b | M4
  const byMod = { M1: [], M2: [], M3: [], M4: [] };
  net.nodes.forEach((n) => byMod[n.moduleId]?.push(n));

  const columns = [
    { key: 'M1', modId: 'M1', x: ATOM_COL_XS[0], nodes: byMod.M1 },
    { key: 'M2', modId: 'M2', x: ATOM_COL_XS[1], nodes: byMod.M2 },
    { key: 'M3a', modId: 'M3', x: ATOM_COL_XS[2], nodes: byMod.M3.slice(0, 6) },
    { key: 'M3b', modId: 'M3', x: ATOM_COL_XS[3], nodes: byMod.M3.slice(6) },
    { key: 'M4', modId: 'M4', x: ATOM_COL_XS[4], nodes: byMod.M4 },
  ];

  const laneTop = 52;
  const maxRows = Math.max(...columns.map((c) => c.nodes.length), 1);
  const baseTopY = 98;
  const baseStep = Math.min(ATOM_MAX_ROW_STEP, 94);
  const totalSpanY = (maxRows - 1) * baseStep;
  const laneBottom = baseTopY + totalSpanY + ATOM_CARD.h / 2 + 22;

  const pos = new Map();
  columns.forEach((col, colIdx) => {
    const count = col.nodes.length;
    const step = count > 1 ? Math.min(ATOM_MAX_ROW_STEP, totalSpanY / (count - 1)) : 0;
    const colSpan = count > 1 ? step * (count - 1) : 0;
    const startY = baseTopY + (totalSpanY - colSpan) / 2;
    col.nodes.forEach((n, rowIdx) => {
      pos.set(n.id, {
        x: col.x,
        y: count === 1 ? baseTopY + totalSpanY / 2 : startY + rowIdx * step,
        w: ATOM_CARD.w,
        h: ATOM_CARD.h,
        col: colIdx,
        row: rowIdx,
      });
    });
  });

  // Search & filter sets
  const qLower = graphSearchQuery.toLowerCase();
  const searchActive = qLower.length > 0;
  const searchHits = new Set();
  if (searchActive) {
    net.nodes.forEach((n) => {
      const hay = `${n.short || ''} ${n.chapterTitle || ''} ${n.question || ''} ${n.role || ''} ${n.mnemonic || ''}`.toLowerCase();
      if (hay.includes(qLower)) searchHits.add(n.id);
    });
  }
  updateSearchUi(searchHits.size, net.nodes.length);

  // Direct neighbors & highlighted edges
  const selectedNeighbors = new Set();
  const hiEdges = new Set();
  const relFilterHits = new Set();
  const modFilterHits = new Set();

  if (focusModule !== 'ALL') {
    net.nodes.forEach((n) => {
      if (n.moduleId === focusModule) modFilterHits.add(n.id);
    });
  }

  // Edge highlighting logic (priority: searchActive > activeRelType > focusModule > selected-neighbors)
  const neighborEdgeColor = new Map(); // nodeId -> relation color of highlighted edge connected to selected
  net.edges.forEach((e, idx) => {
    const touchesSelected = e.source === selectedAtomId || e.target === selectedAtomId;
    if (touchesSelected) {
      selectedNeighbors.add(e.source);
      selectedNeighbors.add(e.target);
    }

    if (searchActive) {
      if (searchHits.has(e.source) && searchHits.has(e.target)) {
        hiEdges.add(idx);
        if (touchesSelected) {
          const other = e.source === selectedAtomId ? e.target : e.source;
          neighborEdgeColor.set(other, getRelColor(e.type));
        }
      }
    } else if (activeRelType !== 'ALL') {
      if (e.type === activeRelType) {
        hiEdges.add(idx);
        relFilterHits.add(e.source);
        relFilterHits.add(e.target);
        neighborEdgeColor.set(e.source, getRelColor(e.type));
        neighborEdgeColor.set(e.target, getRelColor(e.type));
      }
    } else if (focusModule !== 'ALL') {
      if (modFilterHits.has(e.source) && modFilterHits.has(e.target)) {
        hiEdges.add(idx);
        if (touchesSelected) {
          const other = e.source === selectedAtomId ? e.target : e.source;
          neighborEdgeColor.set(other, getRelColor(e.type));
        }
      }
    } else if (touchesSelected) {
      hiEdges.add(idx);
      const other = e.source === selectedAtomId ? e.target : e.source;
      neighborEdgeColor.set(other, getRelColor(e.type));
    }
  });

  const filterActive = activeRelType !== 'ALL' || focusModule !== 'ALL';
  const filterHits = activeRelType !== 'ALL' ? relFilterHits : modFilterHits;

  // Route all edges with port fan-out
  const routed = routeAtomEdges(net.edges, pos, laneTop);

  // Track highlighted port micro-dots on neighbor nodes
  const neighborPorts = new Map(); // nodeId -> Array<{x, y, color}>
  net.edges.forEach((e, idx) => {
    if (!hiEdges.has(idx) || !routed[idx]) return;
    const col = getRelColor(e.type);
    const r = routed[idx];
    if (e.source !== selectedAtomId) {
      if (!neighborPorts.has(e.source)) neighborPorts.set(e.source, []);
      neighborPorts.get(e.source).push({ x: r.sourcePort.x, y: r.sourcePort.y, color: col });
    }
    if (e.target !== selectedAtomId) {
      if (!neighborPorts.has(e.target)) neighborPorts.set(e.target, []);
      neighborPorts.get(e.target).push({ x: r.targetPort.x, y: r.targetPort.y, color: col });
    }
  });

  // <defs>: card clipPath + compact arrowheads
  let defs = `<defs>
    <clipPath id="atom-card-clip"><rect x="0" y="0" width="${ATOM_CARD.w}" height="${ATOM_CARD.h}" rx="${ATOM_CARD.rx}" /></clipPath>`;
  REL_COLOR_KEYS.forEach((k) => {
    const col = getRelColor(k);
    defs += `<marker id="atom-arr-${k}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1.5 L 9.5 5 L 1 8.5 z" fill="${col}" />
    </marker>`;
  });
  defs += `</defs>`;

  // Layer 1: layer-headers (column headers + subtle module swimlane tint)
  const swimlanes = [
    { modId: 'M1', x: ATOM_COL_XS[0] - 118, w: 236, labelX: ATOM_COL_XS[0], label: `M1 总 · 思想旗帜 (${byMod.M1.length}核)` },
    { modId: 'M2', x: ATOM_COL_XS[1] - 118, w: 236, labelX: ATOM_COL_XS[1], label: `M2 魂 · 核心立场 (${byMod.M2.length}核)` },
    { modId: 'M3', x: ATOM_COL_XS[2] - 118, w: (ATOM_COL_XS[3] - ATOM_COL_XS[2]) + 236, labelX: (ATOM_COL_XS[2] + ATOM_COL_XS[3]) / 2, label: `M3 体 · 五位一体与科教支撑 (${byMod.M3.length}核)` },
    { modId: 'M4', x: ATOM_COL_XS[4] - 118, w: 236, labelX: ATOM_COL_XS[4], label: `M4 保 · 底线与自我革命 (${byMod.M4.length}核)` },
  ];

  let layerHeaders = '';
  swimlanes.forEach((lane) => {
    const colVar = MOD_COLOR_VARS[lane.modId] || 'var(--accent)';
    const softVar = MOD_SOFT_VARS[lane.modId] || 'var(--surface-elev)';
    const laneDim = focusModule !== 'ALL' && focusModule !== lane.modId;
    layerHeaders += `
      <rect x="${lane.x}" y="${laneTop}" width="${lane.w}" height="${laneBottom - laneTop}" rx="14"
        fill="${softVar}" opacity="${laneDim ? 0.18 : 0.42}" stroke="var(--border)" stroke-width="1" stroke-opacity="${laneDim ? 0.2 : 0.55}" />
      <text x="${lane.labelX}" y="34" text-anchor="middle" fill="${colVar}" font-size="13" font-weight="700" opacity="${laneDim ? 0.45 : 1}">${escHtml(lane.label)}</text>
    `;
  });

  // Collect node bounding boxes (+4px margin) for edge label collision avoidance
  const atomNodeRects = [];
  pos.forEach((p) => {
    atomNodeRects.push({
      x1: p.x - p.w / 2 - 4,
      y1: p.y - p.h / 2 - 4,
      x2: p.x + p.w / 2 + 4,
      y2: p.y + p.h / 2 + 4,
    });
  });
  const atomPlacedPills = [];

  // Layer 2 & Layer 4 & Layer 6: edges-bg, edges-hi, edge-labels
  let layerEdgesBg = '';
  let layerEdgesHi = '';
  let layerEdgeLabels = '';

  net.edges.forEach((e, idx) => {
    const r = routed[idx];
    if (!r) return;
    const isHi = hiEdges.has(idx);
    if (!isHi) {
      layerEdgesBg += `<path class="kg-atom-edge" data-ae-idx="${idx}" d="${r.d}" fill="none" stroke="var(--border-strong)" stroke-width="1" opacity="0.24" style="cursor:pointer;" />`;
    } else {
      const col = getRelColor(e.type);
      layerEdgesHi += `<path class="kg-atom-edge" data-ae-idx="${idx}" d="${r.d}" fill="none" stroke="${col}" stroke-width="2.3" opacity="0.94" marker-end="url(#atom-arr-${e.type})" style="cursor:pointer;" />`;
      if (e.label) {
        const shortLbl = truncateLabel(e.label, 8);
        const pillW = Math.max(46, shortLbl.length * 11 + 16);
        const pillH = 20;
        const lblPos = placeAtomEdgeLabel(r, pillW, pillH, atomNodeRects, atomPlacedPills);
        layerEdgeLabels += `
          <g class="kg-atom-edge-label" data-ae-idx="${idx}" transform="translate(${lblPos.x.toFixed(1)}, ${lblPos.y.toFixed(1)})" style="cursor:pointer;">
            <rect x="${(-pillW / 2).toFixed(1)}" y="${(-pillH / 2).toFixed(1)}" width="${pillW}" height="${pillH}" rx="10"
              fill="var(--surface)" stroke="${col}" stroke-width="1.15" />
            <text x="0" y="3.8" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="600">${escHtml(shortLbl)}</text>
          </g>
        `;
      }
    }
  });

  // Layer 3 & Layer 5: nodes-bg (context + dimmed) & nodes-hi (selected + neighbor)
  let layerNodesBg = '';
  let layerNodesHi = '';

  net.nodes.forEach((n) => {
    const p = pos.get(n.id);
    if (!p) return;
    const tier = resolveNodeTier(n.id, {
      selectedId: selectedAtomId,
      neighborIds: selectedNeighbors,
      searchActive,
      searchHits,
      filterActive,
      filterHits,
    });

    const isSel = tier === 'selected';
    const isNeighbor = tier === 'neighbor';
    const isDim = tier === 'dimmed';
    const modSolid = SELECTED_MOD_FILLS[n.moduleId] || '#B82825';
    const modVar = MOD_COLOR_VARS[n.moduleId] || 'var(--accent)';
    const st = state.progress.reviewMastery[n.id] || 'unstarted';
    const mastered = st === 'mastered';
    const fuzzy = st === 'fuzzy';

    // Card colors by tier & heatmap
    let cardFill = 'var(--surface)';
    let strokeCol = 'var(--border-strong)';
    let strokeW = 1.1;
    let titleCol = 'var(--text-secondary)';
    let subCol = 'var(--muted)';
    let leftBarCol = mastered ? 'var(--ok)' : modVar;

    if (isSel) {
      cardFill = modSolid;
      strokeCol = modSolid;
      strokeW = 2;
      titleCol = '#FFFFFF';
      subCol = 'rgba(255, 255, 255, 0.86)';
      leftBarCol = mastered ? '#86EFAC' : 'rgba(255, 255, 255, 0.35)';
    } else if (isNeighbor) {
      cardFill = 'var(--surface)';
      strokeCol = neighborEdgeColor.get(n.id) || modVar;
      strokeW = 2.2;
      titleCol = 'var(--text)';
      subCol = 'var(--muted)';
    } else if (tier === 'context') {
      cardFill = 'var(--surface)';
      strokeCol = 'var(--border)';
      strokeW = 1.1;
      titleCol = 'var(--text-secondary)';
      subCol = 'var(--muted)';
    } else {
      // dimmed: solid opaque backing + softened foreground
      cardFill = 'var(--surface-elev)';
      strokeCol = 'var(--border)';
      strokeW = 1;
      titleCol = 'var(--text-secondary)';
      subCol = 'var(--muted)';
    }

    if (heatmapMode && !isSel) {
      const hm = getAtomHeatmapColors(st);
      cardFill = hm.fill;
      strokeCol = isNeighbor ? (neighborEdgeColor.get(n.id) || hm.stroke) : hm.stroke;
      strokeW = isNeighbor ? 2.2 : 1.5;
    }

    // Status dot (top-right inside card)
    let statusDot = '';
    if (mastered) {
      statusDot = `<circle cx="${ATOM_CARD.w - 15}" cy="17" r="4.2" fill="${isSel ? '#86EFAC' : 'var(--ok)'}" />`;
    } else if (fuzzy) {
      statusDot = `<circle cx="${ATOM_CARD.w - 15}" cy="17" r="4.2" fill="${isSel ? '#FDE68A' : 'var(--warn)'}" />`;
    } else {
      statusDot = `<circle cx="${ATOM_CARD.w - 15}" cy="17" r="3.8" fill="none" stroke="${isSel ? 'rgba(255,255,255,0.65)' : 'var(--border-strong)'}" stroke-width="1.6" />`;
    }

    // Zero-truncation title (<= 13 chars single line; > 13 chars two-line wrap)
    const lines = splitTitleLines(n.short, 13);
    let titleSvg = '';
    if (lines.length === 1) {
      titleSvg = `<text x="14" y="29" fill="${titleCol}" font-size="13" font-weight="700">${escHtml(lines[0])}</text>`;
    } else {
      titleSvg = `<text x="14" y="21" fill="${titleCol}" font-size="12" font-weight="700">
        <tspan x="14" dy="0">${escHtml(lines[0])}</tspan>
        <tspan x="14" dy="14">${escHtml(lines[1])}</tspan>
      </text>`;
    }

    const chShort = shortChapterLabel(n.chapterTitle);
    const levText = n.leverageCount > 0 ? `可拼 ${n.leverageCount} 题` : '独立母题';
    const subY = lines.length === 1 ? 51 : 54;

    const x0 = p.x - p.w / 2;
    const y0 = p.y - p.h / 2;
    const haloSvg = isSel
      ? `<rect x="-4" y="-4" width="${p.w + 8}" height="${p.h + 8}" rx="${ATOM_CARD.rx + 4}" fill="none" stroke="${modSolid}" stroke-width="4" opacity="0.24" />`
      : '';

    // Port direction micro-dots for neighbor nodes
    let portDotsSvg = '';
    if (isNeighbor && neighborPorts.has(n.id)) {
      const seen = new Set();
      neighborPorts.get(n.id).forEach((pt) => {
        const lx = pt.x - x0;
        const ly = pt.y - y0;
        const k = `${Math.round(lx)},${Math.round(ly)}`;
        if (seen.has(k)) return;
        seen.add(k);
        portDotsSvg += `<circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="3.6" fill="${pt.color}" stroke="var(--surface)" stroke-width="1.4" />`;
      });
    }

    // Solid opaque backing guarantees background edges never bleed through, even when dimmed (0.42 content)
    const innerOp = isDim ? ' opacity="0.42"' : '';
    const nodeMarkup = `
      <g class="kg-atom-node" data-atom-id="${n.id}" data-tier="${tier}" transform="translate(${x0.toFixed(1)}, ${y0.toFixed(1)})" style="cursor:pointer;">
        ${haloSvg}
        <rect x="0" y="0" width="${p.w}" height="${p.h}" rx="${ATOM_CARD.rx}" fill="var(--surface)" />
        <g${innerOp}>
          <g clip-path="url(#atom-card-clip)">
            <rect x="0" y="0" width="${p.w}" height="${p.h}" rx="${ATOM_CARD.rx}" fill="${cardFill}" />
            <rect x="0" y="0" width="4" height="${p.h}" fill="${leftBarCol}" />
            ${statusDot}
            ${titleSvg}
            <text x="14" y="${subY}" fill="${subCol}" font-size="10.5" font-weight="500">${escHtml(chShort)}</text>
            <text x="${p.w - 12}" y="${subY}" text-anchor="end" fill="${subCol}" font-size="10.5" font-weight="600">${escHtml(levText)}</text>
          </g>
          <rect x="0" y="0" width="${p.w}" height="${p.h}" rx="${ATOM_CARD.rx}" fill="none" stroke="${strokeCol}" stroke-width="${strokeW}" />
        </g>
        ${portDotsSvg}
      </g>
    `;

    if (isSel || isNeighbor) layerNodesHi += nodeMarkup;
    else layerNodesBg += nodeMarkup;
  });

  svg.innerHTML = `${defs}
    <g id="graphZoomLayer" transform="translate(${panX.toFixed(2)}, ${panY.toFixed(2)}) scale(${scale.toFixed(4)})">
      <g class="layer-headers">${layerHeaders}</g>
      <g class="layer-edges-bg">${layerEdgesBg}</g>
      <g class="layer-nodes-bg">${layerNodesBg}</g>
      <g class="layer-edges-hi">${layerEdgesHi}</g>
      <g class="layer-nodes-hi">${layerNodesHi}</g>
      <g class="layer-edge-labels">${layerEdgeLabels}</g>
    </g>`;

  if (fit) fitToViewport(24);

  // Bind interactions
  const tooltip = $('graphTooltip');
  const viewport = $('graphViewport');
  const nodeMap = new Map(net.nodes.map((n) => [n.id, n]));

  svg.querySelectorAll('.kg-atom-node').forEach((el) => {
    const aid = el.getAttribute('data-atom-id');
    const tier = el.getAttribute('data-tier');
    const n = nodeMap.get(aid);
    el.addEventListener('click', (ev) => {
      if (dragMoved) return;
      ev.stopPropagation();
      if (tier === 'dimmed') clearBlockingFilters();
      selectedAtomId = aid;
      renderKnowledgeGraph();
      renderAtomInspector(aid);
    });
    el.addEventListener('mouseenter', (ev) => {
      if (!n || !tooltip) return;
      const qObj = state.data.textbookReviewBank.questions.find((x) => x.id === aid);
      const branches = qObj?.mindMap?.branches || [];
      tooltip.innerHTML = `
        <strong>${escHtml(n.short)} <span class="muted text-xs">(${escHtml(shortChapterLabel(n.chapterTitle))})</span></strong>
        <div class="tt-mnemonic">口诀骨架：${escHtml(n.mnemonic || '')}</div>
        ${branches.length ? `<div class="tt-branches">${branches.map((b) => `<div>• <strong>${escHtml(b.label)}</strong>：${escHtml((b.items || []).slice(0, 2).join(' / '))}</div>`).join('')}</div>` : ''}
        <div class="muted text-xs" style="margin-top:5px;">单击在右侧展开完整采分句 · 双击专注背诵 · ${n.leverageCount > 0 ? `可拼 ${n.leverageCount} 题` : '独立母题'}</div>
      `;
      positionTooltip(tooltip, viewport, ev.clientX, ev.clientY);
    });
    el.addEventListener('mousemove', (ev) => {
      if (tooltip && !tooltip.classList.contains('hidden')) {
        positionTooltip(tooltip, viewport, ev.clientX, ev.clientY);
      }
    });
    el.addEventListener('dblclick', (ev) => {
      ev.stopPropagation();
      exitGraphFullscreen();
      state.focusMode = true;
      nav.jumpToEssay(aid);
    });
    el.addEventListener('mouseleave', () => tooltip?.classList.add('hidden'));
  });

  const bindEdgeHover = (el) => {
    if (!tooltip) return;
    const e = net.edges[Number(el.getAttribute('data-ae-idx'))];
    if (!e) return;
    el.addEventListener('mouseenter', (ev) => {
      const s = nodeMap.get(e.source);
      const t = nodeMap.get(e.target);
      tooltip.innerHTML = `<strong>${escHtml(s?.short || e.source)} → ${escHtml(t?.short || e.target)}</strong><div>${escHtml(e.label)}</div>`;
      positionTooltip(tooltip, viewport, ev.clientX, ev.clientY);
    });
    el.addEventListener('mousemove', (ev) => {
      if (tooltip && !tooltip.classList.contains('hidden')) {
        positionTooltip(tooltip, viewport, ev.clientX, ev.clientY);
      }
    });
    el.addEventListener('mouseleave', () => tooltip?.classList.add('hidden'));
  };
  svg.querySelectorAll('.kg-atom-edge').forEach(bindEdgeHover);
  svg.querySelectorAll('.kg-atom-edge-label').forEach(bindEdgeHover);

  renderLegend();
}

// ==================== SPINE & WEB GRAPH (UPGRADED 6-LAYER SVG) ====================
function computeSpineWebPositions() {
  const pos = new Map();
  const mods = state.data.macroArchitecture.modules;

  if (graphLayout === 'spine') {
    pos.set('ROOT', { x: 108, y: 278, w: 162, h: 78, rx: 12 });
    const modYs = [72, 206, 344, 484];
    mods.forEach((m, i) => {
      pos.set(m.id, { x: 326, y: modYs[i], w: 178, h: 66, rx: 10 });
      const chs = m.chapters;
      const cols = chs.length > 4 ? 4 : chs.length;
      const totalRows = Math.ceil(chs.length / cols);
      chs.forEach((cid, idx) => {
        const row = Math.floor(idx / cols);
        const col = idx % cols;
        const baseY = chs.length > 4 ? modYs[i] - 28 + row * 58 : modYs[i];
        pos.set(cid, {
          x: 576 + col * 156,
          y: baseY,
          w: 134,
          h: 46,
          rx: 9,
          col,
          row,
          totalRows,
          modId: m.id,
        });
      });
    });
    return pos;
  }

  // 'web' radial-layered cross-chapter constellation layout
  const cx = 560;
  const cy = 290;
  pos.set('ROOT', { x: cx, y: cy, r: 46, w: 92, h: 92 });

  const modAngles = [-Math.PI * 0.78, -Math.PI * 0.22, Math.PI * 0.28, Math.PI * 0.78];
  const rMod = 136;
  const rCh = 246;

  const allChapters = mods.flatMap((m) => m.chapters.map((cid) => ({ cid, modId: m.id })));
  const totalCh = allChapters.length;

  mods.forEach((m, i) => {
    const a = modAngles[i];
    pos.set(m.id, {
      x: cx + Math.cos(a) * rMod * 1.48,
      y: cy + Math.sin(a) * rMod,
      w: 146,
      h: 50,
      rx: 10,
    });
  });

  allChapters.forEach((item, idx) => {
    const angle = -Math.PI * 0.92 + (idx / totalCh) * Math.PI * 2;
    pos.set(item.cid, {
      x: cx + Math.cos(angle) * rCh * 1.82,
      y: cy + Math.sin(angle) * rCh,
      w: 120,
      h: 40,
      rx: 9,
    });
  });

  return pos;
}

function getBoxBorderPoint(p, fromX, fromY, gap = 0) {
  if (p.r) {
    const dx = fromX - p.x;
    const dy = fromY - p.y;
    const len = Math.hypot(dx, dy) || 1;
    return { x: p.x + (dx / len) * (p.r + gap), y: p.y + (dy / len) * (p.r + gap) };
  }
  const dx = fromX - p.x;
  const dy = fromY - p.y;
  if (Math.abs(dx) < 1e-4 && Math.abs(dy) < 1e-4) return { x: p.x, y: p.y };
  const hw = p.w / 2 + gap;
  const hh = p.h / 2 + gap;
  const tx = Math.abs(dx) > 1e-4 ? hw / Math.abs(dx) : Infinity;
  const ty = Math.abs(dy) > 1e-4 ? hh / Math.abs(dy) : Infinity;
  const t = Math.min(tx, ty);
  return { x: p.x + dx * t, y: p.y + dy * t };
}

function getSpineWebHighlights() {
  const graph = state.data.knowledgeGraph;
  const hiNodes = new Set();
  const hiEdges = new Set();

  const filterActive = focusModule !== 'ALL' || activeBridgeId !== 'ALL' || activeRelType !== 'ALL';

  if (activeBridgeId !== 'ALL') {
    graph.edges.forEach((e) => {
      if (e.bridgeId === activeBridgeId) {
        hiEdges.add(e.id);
        hiNodes.add(e.source);
        hiNodes.add(e.target);
      }
    });
  } else if (activeRelType !== 'ALL') {
    graph.edges.forEach((e) => {
      if (e.type === activeRelType) {
        hiEdges.add(e.id);
        hiNodes.add(e.source);
        hiNodes.add(e.target);
      }
    });
  } else if (focusModule !== 'ALL') {
    hiNodes.add('ROOT');
    hiNodes.add(focusModule);
    const mod = state.data.macroArchitecture.modules.find((m) => m.id === focusModule);
    (mod?.chapters || []).forEach((c) => hiNodes.add(c));
    graph.edges.forEach((e) => {
      if (hiNodes.has(e.source) && hiNodes.has(e.target)) hiEdges.add(e.id);
      if (e.bridgeId && (hiNodes.has(e.source) || hiNodes.has(e.target))) {
        hiEdges.add(e.id);
        hiNodes.add(e.source);
        hiNodes.add(e.target);
      }
    });
  } else {
    // Default: highlight edges touching selectedNodeId
    graph.edges.forEach((e) => {
      if (e.source === selectedNodeId || e.target === selectedNodeId) {
        hiEdges.add(e.id);
        hiNodes.add(e.source);
        hiNodes.add(e.target);
      }
    });
  }

  return { filterActive, hiNodes, hiEdges };
}

export function renderKnowledgeGraph({ fit = false } = {}) {
  hideGraphTooltip();
  const svg = $('knowledgeGraphSvg');
  if (!svg || !state.data?.knowledgeGraph) return;

  if (graphLayout === 'atoms') {
    renderAtomNetworkGraph(svg, { fit });
    return;
  }

  syncSvgViewBox();
  syncToolbarByLayout();

  const graph = state.data.knowledgeGraph;
  const pos = computeSpineWebPositions();
  const { filterActive, hiNodes, hiEdges } = getSpineWebHighlights();

  // Search across spine/web nodes
  const qLower = graphSearchQuery.toLowerCase();
  const searchActive = qLower.length > 0;
  const searchHits = new Set();
  if (searchActive) {
    graph.nodes.forEach((n) => {
      const hay = `${n.label || ''} ${n.shortLabel || ''} ${n.title || ''} ${n.fullTitle || ''} ${n.coreLogic || ''} ${n.coreThesis || ''} ${n.subtitle || ''}`.toLowerCase();
      if (hay.includes(qLower)) searchHits.add(n.id);
    });
  }
  updateSearchUi(searchHits.size, graph.nodes.length);

  // <defs> markers
  let defs = `<defs>
    <marker id="arrow-spine" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1.5 L 9.5 5 L 1 8.5 z" fill="${getRelColor('spine')}" />
    </marker>`;
  state.data.macroArchitecture.bridges.forEach((b) => {
    const bCol = getBridgeColor(b);
    defs += `<marker id="arrow-${b.id}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1.5 L 9.5 5 L 1 8.5 z" fill="${bCol}" />
    </marker>`;
  });
  REL_COLOR_KEYS.forEach((k) => {
    const col = getRelColor(k);
    defs += `<marker id="arrow-rel-${k}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 1 1.5 L 9.5 5 L 1 8.5 z" fill="${col}" />
    </marker>`;
  });
  defs += `</defs>`;

  let layerHeaders = '';
  if (graphLayout === 'spine') {
    layerHeaders = `
      <text x="108" y="24" text-anchor="middle" fill="var(--muted)" font-size="11.5" font-weight="700">全书总纲</text>
      <text x="326" y="24" text-anchor="middle" fill="var(--muted)" font-size="11.5" font-weight="700">四大板块（总·魂·体·保）</text>
      <text x="810" y="24" text-anchor="middle" fill="var(--muted)" font-size="11.5" font-weight="700">18 核心章节单元</text>
    `;
  }

  // Collect node bounding boxes (+4px margin) for bridge label collision avoidance
  const spineNodeRects = [];
  pos.forEach((p) => {
    const hw = (p.w || (p.r ? p.r * 2 : 0)) / 2;
    const hh = (p.h || (p.r ? p.r * 2 : 0)) / 2;
    spineNodeRects.push({
      x1: p.x - hw - 4,
      y1: p.y - hh - 4,
      x2: p.x + hw + 4,
      y2: p.y + hh + 4,
    });
  });
  const spinePlacedPills = [];
  let bridgeLabelIdx = 0;

  // Edges -> layer-edges-bg, layer-edges-hi, layer-edge-labels
  let layerEdgesBg = '';
  let layerEdgesHi = '';
  let layerEdgeLabels = '';
  const neighborEdgeColor = new Map();

  graph.edges.forEach((e) => {
    const p1 = pos.get(e.source);
    const p2 = pos.get(e.target);
    if (!p1 || !p2) return;

    const isBridge = Boolean(e.bridgeId);
    const isSpine = e.type === 'spine';
    // Priority: searchActive > activeBridgeId > activeRelType > focusModule > selected-neighbors
    const isHi = searchActive
      ? (searchHits.has(e.source) && searchHits.has(e.target))
      : hiEdges.has(e.id);

    const relCol = isBridge
      ? getBridgeColor(e.bridgeId, e.color)
      : getRelColor(e.type);
    if (isHi) {
      if (e.source === selectedNodeId) neighborEdgeColor.set(e.target, relCol);
      if (e.target === selectedNodeId) neighborEdgeColor.set(e.source, relCol);
    }

    let d = '';
    let bridgeQuad = null;

    if (graphLayout === 'spine') {
      if (isBridge) {
        const sp = getBoxBorderPoint(p1, p2.x, p2.y, 0);
        const tp = getBoxBorderPoint(p2, p1.x, p1.y, ARROW_GAP);
        const qx = (sp.x + tp.x) / 2 + (Math.abs(sp.y - tp.y) < 10 ? 0 : 44);
        const qy = (sp.y + tp.y) / 2 - (Math.abs(sp.y - tp.y) < 10 ? 38 : 0);
        d = `M ${sp.x.toFixed(1)} ${sp.y.toFixed(1)} Q ${qx.toFixed(1)} ${qy.toFixed(1)}, ${tp.x.toFixed(1)} ${tp.y.toFixed(1)}`;
        bridgeQuad = { sp, q: { x: qx, y: qy }, tp };
      } else if (isSpine) {
        if (e.source === 'M4' && e.target === 'M1') {
          const sx = p1.x - p1.w / 2;
          const tx = p2.x - p2.w / 2 - ARROW_GAP;
          // Keep loop-back control point strictly within the [189, 237] gap between ROOT and M1..M4
          const cx = sx - 30;
          d = `M ${sx} ${p1.y} C ${cx} ${p1.y}, ${cx} ${p2.y}, ${tx} ${p2.y}`;
        } else {
          const sy = p1.y + p1.h / 2;
          const ty = p2.y - p2.h / 2 - ARROW_GAP;
          d = `M ${p1.x} ${sy} L ${p2.x} ${ty}`;
        }
      } else if (p2.col != null && p2.col >= 1) {
        // Multi-column chapter hierarchy edges: smooth bus routing along inter-row corridor
        const sx = p1.x + (p1.w ? p1.w / 2 : 0);
        const gap = isHi ? ARROW_GAP : 0;
        if (p2.totalRows > 1) {
          const corridorY = p1.y + 1; // Center of inter-row corridor (M3: 345, M4: 485)
          const ty = p2.row === 0 ? (p2.y + p2.h / 2 + gap) : (p2.y - p2.h / 2 - gap);
          const turnX = p2.x - 10;
          d = `M ${sx.toFixed(1)} ${p1.y.toFixed(1)} L ${(sx + 20).toFixed(1)} ${corridorY.toFixed(1)} L ${turnX.toFixed(1)} ${corridorY.toFixed(1)} Q ${p2.x.toFixed(1)} ${corridorY.toFixed(1)}, ${p2.x.toFixed(1)} ${ty.toFixed(1)}`;
        } else {
          const busX = sx + 28;
          const corridorY = p1.y + p2.h / 2 + 12;
          const ty = p2.y + p2.h / 2 + gap;
          const turnX = p2.x - 10;
          d = `M ${sx.toFixed(1)} ${p1.y.toFixed(1)} C ${busX.toFixed(1)} ${p1.y.toFixed(1)}, ${busX.toFixed(1)} ${corridorY.toFixed(1)}, ${(busX + 16).toFixed(1)} ${corridorY.toFixed(1)} L ${turnX.toFixed(1)} ${corridorY.toFixed(1)} Q ${p2.x.toFixed(1)} ${corridorY.toFixed(1)}, ${p2.x.toFixed(1)} ${ty.toFixed(1)}`;
        }
      } else {
        const sx = p1.x + (p1.w ? p1.w / 2 : 0);
        const tx = p2.x - (p2.w ? p2.w / 2 : 0) - (isHi ? ARROW_GAP : 0);
        const cx = (sx + tx) / 2;
        d = `M ${sx.toFixed(1)} ${p1.y.toFixed(1)} C ${cx.toFixed(1)} ${p1.y.toFixed(1)}, ${cx.toFixed(1)} ${p2.y.toFixed(1)}, ${tx.toFixed(1)} ${p2.y.toFixed(1)}`;
      }
    } else {
      // Web layout: port-aware endpoints
      const sp = getBoxBorderPoint(p1, p2.x, p2.y, 0);
      const tp = getBoxBorderPoint(p2, p1.x, p1.y, isHi ? ARROW_GAP : 0);
      if (isBridge) {
        const cx = 560;
        const cy = 290;
        const qx = (sp.x + tp.x) * 0.34 + cx * 0.32;
        const qy = (sp.y + tp.y) * 0.34 + cy * 0.32;
        d = `M ${sp.x.toFixed(1)} ${sp.y.toFixed(1)} Q ${qx.toFixed(1)} ${qy.toFixed(1)}, ${tp.x.toFixed(1)} ${tp.y.toFixed(1)}`;
        bridgeQuad = { sp, q: { x: qx, y: qy }, tp };
      } else {
        d = `M ${sp.x.toFixed(1)} ${sp.y.toFixed(1)} L ${tp.x.toFixed(1)} ${tp.y.toFixed(1)}`;
      }
    }

    const dash = isSpine ? '5,4' : '';
    if (!isHi) {
      layerEdgesBg += `<path class="kg-edge" data-edge-id="${e.id}" d="${d}" fill="none" stroke="var(--border-strong)" stroke-width="1" ${dash ? `stroke-dasharray="${dash}"` : ''} opacity="0.24" style="cursor:${isBridge ? 'pointer' : 'default'};" />`;
    } else {
      const marker = isBridge
        ? `marker-end="url(#arrow-${e.bridgeId})"`
        : isSpine
          ? `marker-end="url(#arrow-spine)"`
          : `marker-end="url(#arrow-rel-${e.type || 'hierarchy'})"`;
      layerEdgesHi += `<path class="kg-edge" data-edge-id="${e.id}" d="${d}" fill="none" stroke="${relCol}" stroke-width="2.3" ${dash ? `stroke-dasharray="${dash}"` : ''} opacity="0.92" ${marker} style="cursor:${isBridge ? 'pointer' : 'default'};" />`;

      if (isBridge && e.label && bridgeQuad && (searchActive || activeBridgeId !== 'ALL' || activeRelType !== 'ALL' || e.source === selectedNodeId || e.target === selectedNodeId)) {
        const shortLbl = truncateLabel(e.label, 8);
        const pillW = Math.max(46, shortLbl.length * 11 + 16);
        const pillH = 20;
        const lblPos = placeBridgeEdgeLabel(bridgeQuad.sp, bridgeQuad.q, bridgeQuad.tp, bridgeLabelIdx, pillW, pillH, spineNodeRects, spinePlacedPills);
        bridgeLabelIdx++;
        layerEdgeLabels += `
          <g class="kg-edge-label" data-edge-id="${e.id}" transform="translate(${lblPos.x.toFixed(1)}, ${lblPos.y.toFixed(1)})" style="cursor:pointer;">
            <rect x="${(-pillW / 2).toFixed(1)}" y="${(-pillH / 2).toFixed(1)}" width="${pillW}" height="${pillH}" rx="10"
              fill="var(--surface)" stroke="${relCol}" stroke-width="1.15" />
            <text x="0" y="3.8" text-anchor="middle" fill="var(--text)" font-size="10.5" font-weight="600">${escHtml(shortLbl)}</text>
          </g>
        `;
      }
    }
  });

  // Nodes -> layer-nodes-bg & layer-nodes-hi
  let layerNodesBg = '';
  let layerNodesHi = '';

  graph.nodes.forEach((n) => {
    const p = pos.get(n.id);
    if (!p) return;
    const tier = resolveNodeTier(n.id, {
      selectedId: selectedNodeId,
      neighborIds: hiNodes,
      searchActive,
      searchHits,
      filterActive,
      filterHits: hiNodes,
    });
    const isSel = tier === 'selected';
    const isNeighbor = tier === 'neighbor';
    const isDim = tier === 'dimmed';
    const innerOp = isDim ? ' opacity="0.42"' : '';

    let markup = '';

    if (n.type === 'root') {
      if (graphLayout === 'web') {
        const halo = isSel ? `<circle cx="${p.x}" cy="${p.y}" r="${p.r + 5}" fill="none" stroke="var(--accent)" stroke-width="4" opacity="0.25" />` : '';
        markup = `
          <g class="kg-node" data-node-id="${n.id}" data-tier="${tier}" style="cursor:pointer;">
            ${halo}
            <circle cx="${p.x}" cy="${p.y}" r="${p.r}" fill="var(--surface)" />
            <g${innerOp}>
              <circle cx="${p.x}" cy="${p.y}" r="${p.r}" fill="var(--graph-root-bg)" stroke="${isSel ? 'var(--accent)' : isNeighbor ? 'var(--accent)' : 'var(--border-strong)'}" stroke-width="${isSel ? 2.8 : isNeighbor ? 2.2 : 1.5}"/>
              <text x="${p.x}" y="${p.y - 4}" text-anchor="middle" fill="#FFFEFC" font-size="12.5" font-weight="700">习概总纲</text>
              <text x="${p.x}" y="${p.y + 14}" text-anchor="middle" fill="rgba(255,254,252,0.76)" font-size="10">18单元·69题</text>
            </g>
          </g>`;
      } else {
        const x0 = p.x - p.w / 2;
        const y0 = p.y - p.h / 2;
        const halo = isSel ? `<rect x="${x0 - 4}" y="${y0 - 4}" width="${p.w + 8}" height="${p.h + 8}" rx="16" fill="none" stroke="var(--accent)" stroke-width="4" opacity="0.25" />` : '';
        markup = `
          <g class="kg-node" data-node-id="${n.id}" data-tier="${tier}" style="cursor:pointer;">
            ${halo}
            <rect x="${x0}" y="${y0}" width="${p.w}" height="${p.h}" rx="12" fill="var(--surface)" />
            <g${innerOp}>
              <rect x="${x0}" y="${y0}" width="${p.w}" height="${p.h}" rx="12" fill="var(--graph-root-bg)" stroke="${isSel ? 'var(--accent)' : isNeighbor ? 'var(--accent)' : 'var(--border-strong)'}" stroke-width="${isSel ? 2.8 : isNeighbor ? 2.2 : 1.5}"/>
              <text x="${p.x}" y="${p.y - 6}" text-anchor="middle" fill="#FFFEFC" font-size="13.5" font-weight="700">${escHtml(n.shortLabel)}</text>
              <text x="${p.x}" y="${p.y + 14}" text-anchor="middle" fill="rgba(255,254,252,0.76)" font-size="10.5">总 · 魂 · 体 · 保</text>
            </g>
          </g>`;
      }
    } else if (n.type === 'module') {
      const modQs = state.data.textbookReviewBank.questions.filter((q) => q.moduleId === n.id);
      const mastered = modQs.filter((q) => state.progress.reviewMastery[q.id] === 'mastered').length;
      const pct = modQs.length ? Math.round((mastered / modQs.length) * 100) : 0;
      const solidCol = SELECTED_MOD_FILLS[n.id] || '#B82825';
      const modVar = MOD_COLOR_VARS[n.id] || 'var(--accent)';

      let fill = isSel ? solidCol : isDim ? 'var(--surface-elev)' : 'var(--surface)';
      let stroke = isSel ? solidCol : isNeighbor ? (neighborEdgeColor.get(n.id) || modVar) : 'var(--border-strong)';
      let strokeW = isSel ? 2.2 : isNeighbor ? 2.2 : 1.3;
      if (heatmapMode && !isSel) {
        const hm = getHeatmapColors(pct);
        fill = hm.fill;
        stroke = isNeighbor ? (neighborEdgeColor.get(n.id) || hm.stroke) : hm.stroke;
        strokeW = isNeighbor ? 2.2 : 1.6;
      }

      const titleCol = isSel ? '#FFFFFF' : isNeighbor ? 'var(--text)' : 'var(--text-secondary)';
      const subCol = isSel ? 'rgba(255,255,255,0.88)' : 'var(--muted)';
      const x0 = p.x - p.w / 2;
      const y0 = p.y - p.h / 2;
      const halo = isSel ? `<rect x="${x0 - 4}" y="${y0 - 4}" width="${p.w + 8}" height="${p.h + 8}" rx="14" fill="none" stroke="${solidCol}" stroke-width="4" opacity="0.24" />` : '';

      markup = `
        <g class="kg-node" data-node-id="${n.id}" data-tier="${tier}" style="cursor:pointer;">
          ${halo}
          <rect x="${x0}" y="${y0}" width="${p.w}" height="${p.h}" rx="${p.rx}" fill="var(--surface)" />
          <g${innerOp}>
            <rect x="${x0}" y="${y0}" width="${p.w}" height="${p.h}" rx="${p.rx}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}"/>
            <rect x="${x0 + 1}" y="${y0 + 1}" width="4" height="${p.h - 2}" rx="2" fill="${isSel ? 'rgba(255,255,255,0.35)' : modVar}" />
            <text x="${p.x + 2}" y="${p.y - 5}" text-anchor="middle" fill="${titleCol}" font-size="12.5" font-weight="700">${escHtml(n.shortLabel)}</text>
            <text x="${p.x + 2}" y="${p.y + 13}" text-anchor="middle" fill="${subCol}" font-size="10.5">已稳握 ${mastered}/${modQs.length} 大题</text>
          </g>
        </g>`;
    } else {
      // Chapter node
      const chQs = state.data.textbookReviewBank.questions.filter((q) => q.chapterId === n.id);
      const chMastered = chQs.filter((q) => state.progress.reviewMastery[q.id] === 'mastered').length;
      const pct = chQs.length ? Math.round((chMastered / chQs.length) * 100) : 0;
      const modId = n.moduleId || chQs[0]?.moduleId || 'M1';
      const solidCol = SELECTED_MOD_FILLS[modId] || n.color || '#1D4ED8';
      const modVar = MOD_COLOR_VARS[modId] || 'var(--accent)';
      const shortTitle = n.title.length > 8 ? n.title.slice(0, 8) + '…' : n.title;

      let fill = isSel ? solidCol : isDim ? 'var(--surface-elev)' : 'var(--surface)';
      let stroke = isSel ? solidCol : isNeighbor ? (neighborEdgeColor.get(n.id) || modVar) : 'var(--border)';
      let strokeW = isSel ? 2.2 : isNeighbor ? 2.2 : 1.1;
      if (heatmapMode && !isSel) {
        const hm = getHeatmapColors(pct);
        fill = hm.fill;
        stroke = isNeighbor ? (neighborEdgeColor.get(n.id) || hm.stroke) : hm.stroke;
        strokeW = isNeighbor ? 2.2 : 1.5;
      }

      const txtColor = isSel ? '#FFFFFF' : isNeighbor ? 'var(--text)' : 'var(--text-secondary)';
      const subColor = isSel ? 'rgba(255,255,255,0.86)' : 'var(--muted)';
      const x0 = p.x - p.w / 2;
      const y0 = p.y - p.h / 2;
      const halo = isSel ? `<rect x="${x0 - 4}" y="${y0 - 4}" width="${p.w + 8}" height="${p.h + 8}" rx="13" fill="none" stroke="${solidCol}" stroke-width="4" opacity="0.24" />` : '';

      markup = `
        <g class="kg-node" data-node-id="${n.id}" data-tier="${tier}" style="cursor:pointer;">
          ${halo}
          <rect x="${x0}" y="${y0}" width="${p.w}" height="${p.h}" rx="${p.rx}" fill="var(--surface)" />
          <g${innerOp}>
            <rect x="${x0}" y="${y0}" width="${p.w}" height="${p.h}" rx="${p.rx}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeW}"/>
            ${pct > 0 ? `<rect x="${x0 + 4}" y="${y0 + p.h - 4}" width="${Math.max(6, ((p.w - 8) * pct) / 100).toFixed(1)}" height="3" rx="1.5" fill="${isSel ? '#FDE68A' : 'var(--ok)'}" />` : ''}
            <text x="${p.x}" y="${p.y - 3}" text-anchor="middle" fill="${txtColor}" font-size="11.5" font-weight="700">${escHtml(n.label)}</text>
            <text x="${p.x}" y="${p.y + 12}" text-anchor="middle" fill="${subColor}" font-size="9.5">${escHtml(shortTitle)}</text>
          </g>
        </g>`;
    }

    if (isSel || isNeighbor) layerNodesHi += markup;
    else layerNodesBg += markup;
  });

  svg.innerHTML = `${defs}
    <g id="graphZoomLayer" transform="translate(${panX.toFixed(2)}, ${panY.toFixed(2)}) scale(${scale.toFixed(4)})">
      <g class="layer-headers">${layerHeaders}</g>
      <g class="layer-edges-bg">${layerEdgesBg}</g>
      <g class="layer-nodes-bg">${layerNodesBg}</g>
      <g class="layer-edges-hi">${layerEdgesHi}</g>
      <g class="layer-nodes-hi">${layerNodesHi}</g>
      <g class="layer-edge-labels">${layerEdgeLabels}</g>
    </g>`;

  if (fit) fitToViewport(24);

  // Interactions
  const tooltip = $('graphTooltip');
  const viewport = $('graphViewport');
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  const edgeMap = new Map(graph.edges.map((e) => [e.id, e]));

  svg.querySelectorAll('.kg-node').forEach((el) => {
    const nid = el.getAttribute('data-node-id');
    const tier = el.getAttribute('data-tier');
    const node = nodeMap.get(nid);
    el.addEventListener('click', (ev) => {
      if (dragMoved) return;
      ev.stopPropagation();
      if (tier === 'dimmed') clearBlockingFilters();
      selectedNodeId = nid;
      renderKnowledgeGraph();
      renderInspector(nid);
    });
    el.addEventListener('mouseenter', (ev) => {
      if (!node || !tooltip) return;
      if (node.type === 'chapter') {
        const chAtoms = state.data.textbookReviewBank.questions.filter((q) => q.chapterId === node.id && q.layer === 'atom');
        tooltip.innerHTML = `
          <strong>${escHtml(node.fullTitle)} <span class="muted">(${escHtml(node.pageRange)})</span></strong>
          ${chAtoms.length ? `<div class="tt-mnemonic">${chAtoms.map((a) => `${escHtml(a.atomShortName)}：${escHtml(a.mnemonic || '')}`).join('<br/>')}</div>` : ''}
          <div class="muted">原子核 ${chAtoms.length} 核 · 共 ${node.essayCount} 道大题 · 选择 ${node.mcqCount} 题${node.isPastExam ? ' · 前年真题蓝本章' : ''}</div>
        `;
      } else if (node.type === 'module') {
        tooltip.innerHTML = `<strong>${escHtml(node.label)}</strong><div>${escHtml(node.coreLogic)}</div>`;
      } else {
        tooltip.innerHTML = `<strong>${escHtml(node.label)}</strong><div>${escHtml(node.subtitle)}</div>`;
      }
      positionTooltip(tooltip, viewport, ev.clientX, ev.clientY);
    });
    el.addEventListener('mousemove', (ev) => {
      if (tooltip && !tooltip.classList.contains('hidden')) {
        positionTooltip(tooltip, viewport, ev.clientX, ev.clientY);
      }
    });
    el.addEventListener('mouseleave', () => tooltip?.classList.add('hidden'));
  });

  const bindSpineEdge = (el) => {
    if (!tooltip) return;
    const eid = el.getAttribute('data-edge-id');
    const edge = edgeMap.get(eid);
    if (!edge?.bridgeId) return;
    el.addEventListener('click', (ev) => {
      if (dragMoved) return;
      ev.stopPropagation();
      activeBridgeId = activeBridgeId === edge.bridgeId ? 'ALL' : edge.bridgeId;
      activeRelType = 'ALL';
      focusModule = 'ALL';
      syncFocusTabs();
      clearSearchQuery();
      if ($('graphBridgeSelect')) $('graphBridgeSelect').value = activeBridgeId;
      renderKnowledgeGraph();
      renderBridgeInspector(edge.bridgeId);
    });
    el.addEventListener('mouseenter', (ev) => {
      tooltip.innerHTML = `<strong>[${escHtml(edge.label)}] ${escHtml(edge.bridgeTitle)}</strong><div>${escHtml((edge.explanation || '').slice(0, 110))}${edge.explanation?.length > 110 ? '…' : ''}</div>`;
      positionTooltip(tooltip, viewport, ev.clientX, ev.clientY);
    });
    el.addEventListener('mousemove', (ev) => {
      if (tooltip && !tooltip.classList.contains('hidden')) {
        positionTooltip(tooltip, viewport, ev.clientX, ev.clientY);
      }
    });
    el.addEventListener('mouseleave', () => tooltip?.classList.add('hidden'));
  };
  svg.querySelectorAll('.kg-edge').forEach(bindSpineEdge);
  svg.querySelectorAll('.kg-edge-label').forEach(bindSpineEdge);

  renderLegend();
}

// ==================== LEGEND ====================
function renderLegend() {
  const box = $('graphLegend');
  if (!box) return;
  let rels = state.data.knowledgeGraph.relationTypes || [];
  if (graphLayout === 'atoms') {
    const present = new Set((state.data.atomNetwork?.edges || []).map((e) => e.type));
    rels = rels.filter((r) => present.has(r.id));
    if (activeRelType !== 'ALL' && !present.has(activeRelType)) activeRelType = 'ALL';
  }

  box.innerHTML = `<span style="font-weight:700;">关系高亮：</span>` +
    `<span class="legend-item ${activeRelType === 'ALL' ? 'active' : ''}" data-rel="ALL">全部</span>` +
    rels.map((r) => `
      <span class="legend-item ${activeRelType === r.id ? 'active' : ''}" data-rel="${r.id}" title="${escHtml(r.desc)}">
        <span class="legend-dot" style="background:${getRelColor(r.id)};"></span>${escHtml(r.label)}
      </span>
    `).join('');

  box.querySelectorAll('[data-rel]').forEach((item) => {
    item.addEventListener('click', () => {
      const next = item.getAttribute('data-rel');
      activeRelType = activeRelType === next && next !== 'ALL' ? 'ALL' : next;
      activeBridgeId = 'ALL';
      focusModule = 'ALL';
      syncFocusTabs();
      clearSearchQuery();
      if ($('graphBridgeSelect')) $('graphBridgeSelect').value = 'ALL';
      renderKnowledgeGraph();
    });
  });
}

// ==================== RIGHT INSPECTORS ====================
function renderAtomInspector(atomId) {
  const panel = $('graphInspector');
  const net = state.data.atomNetwork;
  if (!panel || !net) return;
  const a = net.nodes.find((n) => n.id === atomId) || net.nodes[0];
  if (!a) return;
  if (activeInspector.kind !== 'atom' || activeInspector.id !== a.id) panel.scrollTop = 0;
  activeInspector = { kind: 'atom', id: a.id };
  const q = state.data.textbookReviewBank.questions.find((x) => x.id === a.id);
  const modVar = MOD_COLOR_VARS[a.moduleId] || getModColor(a.moduleId);
  const modSoft = MOD_SOFT_VARS[a.moduleId] || 'var(--accent-soft)';
  const st = state.progress.reviewMastery[a.id] || 'unstarted';

  const connectedEdges = net.edges.filter((e) => e.source === a.id || e.target === a.id);
  const nodeMap = new Map(net.nodes.map((n) => [n.id, n]));
  const statusPillClass = st === 'mastered' ? 'pill-green' : st === 'fuzzy' ? 'pill-amber' : 'pill-gray';
  const statusPillText = st === 'mastered' ? '已稳握' : st === 'fuzzy' ? '模糊' : '待背';

  panel.innerHTML = `
    <div class="inspector-section">
      <div class="q-badges" style="margin-bottom:6px;">
        <span class="pill pill-red">底层必背原子核</span>
        <span class="pill" style="background:${modSoft};color:${modVar};">${escHtml(shortChapterLabel(a.chapterTitle))}</span>
        <span class="pill ${statusPillClass}" id="insAtomStatusPill">${statusPillText}</span>
      </div>
      <h3 style="margin:4px 0 4px;font-size:15.5px;line-height:1.35;">${escHtml(a.short)}</h3>
      <p class="text-xs muted" style="margin:0 0 10px;">定位：${escHtml(a.role)} · ${escHtml(a.question)}</p>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button class="btn btn-xs btn-primary" id="insAtomStudy">专注背这 1 核 →</button>
        <button class="btn btn-xs btn-secondary" id="insAtomText">对照教材原文</button>
      </div>
    </div>

    <div class="inspector-section">
      <div class="inspector-section-title"><span>原地快速打卡（实时点亮图谱）</span></div>
      <div class="mastery-segment" style="width:100%;">
        <button type="button" class="ms-btn ${st === 'unstarted' ? 'active-unstarted' : ''}" data-atom-st="unstarted" style="flex:1;">未背</button>
        <button type="button" class="ms-btn ${st === 'fuzzy' ? 'active-fuzzy' : ''}" data-atom-st="fuzzy" style="flex:1;">模糊</button>
        <button type="button" class="ms-btn ${st === 'mastered' ? 'active-mastered' : ''}" data-atom-st="mastered" style="flex:1;">已稳握</button>
      </div>
    </div>

    <div class="inspector-section">
      <div class="ins-skeleton-box">
        <div><strong>一级骨架口诀：</strong>${escHtml(a.mnemonic || '')}</div>
        ${q?.mindMap?.branches?.length ? `
          <ul class="ins-branch-list">
            ${q.mindMap.branches.map((b) => `<li><strong>${escHtml(b.label)}：</strong>${escHtml((b.items || []).join('；'))}</li>`).join('')}
          </ul>
        ` : ''}
      </div>
    </div>

    ${q?.answerPoints?.length ? `
      <div class="inspector-section">
        <div class="ins-points-header">
          <span>完整踩分句（点击遮罩核对）</span>
          <button type="button" class="btn btn-xs btn-ghost" id="insToggleCloze">全部显示</button>
        </div>
        <div class="ins-points-fold">
          <ul style="margin:0;">
            ${q.answerPoints.map((pt) => `<li>${formatInspectorCloze(pt, true)}</li>`).join('')}
          </ul>
        </div>
        ${q.essayExpansion ? `
          <details class="evidence-details expansion-details" open style="margin-top:10px;">
            <summary>论述题高分展开句 · 理解扩写参考</summary>
            <div class="expansion-body">${escHtml(q.essayExpansion)}</div>
          </details>
        ` : ''}
      </div>
    ` : ''}

    <div class="inspector-section">
      <div class="inspector-section-title"><span>背透本核可拼装的衍生大题</span><span>${(q?.unlocks || []).length} 题</span></div>
      ${q?.unlocks?.length ? `
        <div class="inspector-list">
          ${q.unlocks.map((u) => `<button class="inspector-link-item" data-go-q="${u.id}">[${escHtml(shortChapterLabel(u.chapterTitle))}] ${escHtml(u.question)}</button>`).join('')}
        </div>
      ` : `<div class="text-xs muted">本章核心独立母题，直接用于简答/论述踩分。</div>`}
    </div>

    ${connectedEdges.length ? `
      <div class="inspector-section">
        <div class="inspector-section-title"><span>大网中的关联原子核</span><span>${connectedEdges.length} 条</span></div>
        <div class="inspector-list">
          ${connectedEdges.map((e) => {
            const otherId = e.source === a.id ? e.target : e.source;
            const other = nodeMap.get(otherId);
            if (!other) return '';
            const dir = e.source === a.id ? '→' : '←';
            const edgeCol = getRelColor(e.type);
            return `<button class="inspector-link-item" data-pick-atom="${other.id}" style="border-left:3px solid ${edgeCol};">
              <strong>${dir} ${escHtml(other.short)}</strong>
              <div class="text-xs muted">${escHtml(e.label)}（${escHtml(shortChapterLabel(other.chapterTitle))}）</div>
            </button>`;
          }).join('')}
        </div>
      </div>
    ` : ''}
  `;

  // Cloze interactive toggle
  const syncClozeToggleBtn = () => {
    const btn = $('insToggleCloze');
    if (!btn) return;
    const clozes = [...panel.querySelectorAll('.cloze')];
    if (clozes.length === 0) {
      btn.classList.add('hidden');
      return;
    }
    btn.classList.remove('hidden');
    const anyMasked = clozes.some((c) => c.classList.contains('masked'));
    btn.textContent = anyMasked ? '全部显示' : '挖空自测';
  };
  syncClozeToggleBtn();

  panel.querySelectorAll('.cloze').forEach((sp) => {
    sp.addEventListener('click', () => {
      sp.classList.toggle('masked');
      sp.classList.toggle('revealed');
      syncClozeToggleBtn();
    });
  });

  $('insToggleCloze')?.addEventListener('click', () => {
    const clozes = [...panel.querySelectorAll('.cloze')];
    const anyMasked = clozes.some((c) => c.classList.contains('masked'));
    clozes.forEach((c) => {
      c.classList.toggle('masked', !anyMasked);
      c.classList.toggle('revealed', anyMasked);
    });
    syncClozeToggleBtn();
  });

  $('insAtomStudy')?.addEventListener('click', () => {
    exitGraphFullscreen();
    state.focusMode = true;
    nav.jumpToEssay(a.id);
  });

  panel.querySelectorAll('[data-atom-st]').forEach((b) => {
    b.addEventListener('click', () => {
      const nst = b.dataset.atomSt;
      const curSt = state.progress.reviewMastery[a.id] || 'unstarted';
      if (curSt === nst) return;
      state.progress.reviewMastery[a.id] = nst;
      state.progress.reviewMeta = state.progress.reviewMeta || {};
      const prev = state.progress.reviewMeta[a.id] || { count: 0 };
      state.progress.reviewMeta[a.id] = { count: prev.count + 1, lastReviewedAt: new Date().toISOString() };

      const pill = $('insAtomStatusPill');
      if (pill) {
        pill.className = `pill ${nst === 'mastered' ? 'pill-green' : nst === 'fuzzy' ? 'pill-amber' : 'pill-gray'}`;
        pill.textContent = nst === 'mastered' ? '已稳握' : nst === 'fuzzy' ? '模糊' : '待背';
      }
      panel.querySelectorAll('[data-atom-st]').forEach((btn) => {
        const s = btn.dataset.atomSt;
        btn.classList.toggle('active-unstarted', s === 'unstarted' && nst === 'unstarted');
        btn.classList.toggle('active-fuzzy', s === 'fuzzy' && nst === 'fuzzy');
        btn.classList.toggle('active-mastered', s === 'mastered' && nst === 'mastered');
      });

      saveProgress();
      updateArchitectureStats();
      renderKnowledgeGraph();
    });
  });

  $('insAtomText')?.addEventListener('click', () => {
    const firstEv = (q?.textbookEvidence || [])[0];
    nav.openTextbook({
      chunkId: firstEv?.chunkId,
      chapterId: a.chapterId,
      pageRef: firstEv?.pageRef || '',
      excerpt: firstEv?.excerpt || a.question,
      sourceLabel: `底层原子核「${a.short}」· 教材原文`,
    });
  });

  panel.querySelectorAll('[data-go-q]').forEach((b) => {
    b.addEventListener('click', () => {
      exitGraphFullscreen();
      nav.jumpToEssay(b.dataset.goQ);
    });
  });

  panel.querySelectorAll('[data-pick-atom]').forEach((b) => {
    b.addEventListener('click', () => {
      selectedAtomId = b.dataset.pickAtom;
      renderKnowledgeGraph();
      renderAtomInspector(selectedAtomId);
    });
  });
}

function renderBridgeInspector(bridgeId) {
  const panel = $('graphInspector');
  const b = state.data.macroArchitecture.bridges.find((x) => x.id === bridgeId);
  if (!b || !panel) return;
  if (activeInspector.kind !== 'bridge' || activeInspector.id !== b.id) panel.scrollTop = 0;
  activeInspector = { kind: 'bridge', id: b.id };
  const tocMap = new Map(state.data.syllabusToc.map((u) => [u.id, u]));
  const cids = [b.from, ...b.targets];
  const qs = state.data.textbookReviewBank.questions.filter((q) => cids.includes(q.chapterId) && q.tier === '核心必背').slice(0, 8);
  const bCol = getBridgeColor(b);
  const bBg = isDarkTheme() ? `${bCol}26` : `${bCol}1a`;

  panel.innerHTML = `
    <div class="inspector-section">
      <span class="pill" style="background:${bBg};color:${bCol};">${escHtml(b.relationLabel)}</span>
      <h3 style="margin:6px 0 4px;font-size:15px;">${escHtml(b.title)}</h3>
      <p class="text-xs muted" style="margin:0;">${escHtml(b.explanation)}</p>
    </div>
    <div class="inspector-section">
      <div class="inspector-section-title"><span>串联章节（点击看本章大题）</span><span>${cids.length} 章</span></div>
      <div class="bridge-tags">
        ${cids.map((cid) => `<button class="ch-link-pill" data-go-ch="${cid}">${escHtml(tocMap.get(cid)?.label || cid)}</button>`).join('')}
      </div>
    </div>
    <div class="inspector-section">
      <div class="inspector-section-title"><span>同链核心必背大题</span><span>直达</span></div>
      <div class="inspector-list">
        ${qs.map((q) => `<button class="inspector-link-item" data-go-q="${q.id}"><strong>[${escHtml(shortChapterLabel(q.chapterTitle))}]</strong> ${escHtml(q.question)}</button>`).join('')}
      </div>
    </div>
  `;
  panel.querySelectorAll('[data-go-ch]').forEach((btn) => {
    btn.addEventListener('click', () => {
      exitGraphFullscreen();
      nav.jumpToChapterEssays(btn.dataset.goCh);
    });
  });
  panel.querySelectorAll('[data-go-q]').forEach((btn) => {
    btn.addEventListener('click', () => {
      exitGraphFullscreen();
      nav.jumpToEssay(btn.dataset.goQ);
    });
  });
}

export function renderInspector(nodeId) {
  const panel = $('graphInspector');
  if (!panel) return;
  const node = state.data.knowledgeGraph.nodes.find((n) => n.id === nodeId);
  if (!node) return;
  if (activeInspector.kind !== 'node' || activeInspector.id !== node.id) panel.scrollTop = 0;
  activeInspector = { kind: 'node', id: node.id };
  const tocMap = new Map(state.data.syllabusToc.map((u) => [u.id, u]));

  if (node.type === 'root') {
    panel.innerHTML = `
      <div class="inspector-section">
        <span class="pill pill-red">全书总纲</span>
        <h3 style="margin:6px 0 4px;font-size:15.5px;">${escHtml(node.label)}</h3>
        <p class="text-xs muted" style="margin:0;">2023年8月第1版教材 23.7 万字，通过「总(M1) → 魂(M2) → 体(M3) → 保(M4)」四层骨架串联全书 18 个核心单元与 69 道课后思考题。</p>
      </div>
      <div class="inspector-section">
        <div class="inspector-section-title"><span>四大板块速览</span></div>
        <div class="inspector-list">
          ${state.data.macroArchitecture.modules.map((m) => `
            <button class="inspector-link-item" data-focus-mod="${m.id}">
              <strong style="color:${MOD_COLOR_VARS[m.id] || getModColor(m.id)};">${escHtml(m.spineRole)}</strong>
              <div class="text-xs muted">${escHtml(m.subtitle)}</div>
            </button>
          `).join('')}
        </div>
      </div>
    `;
    panel.querySelectorAll('[data-focus-mod]').forEach((b) => {
      b.addEventListener('click', () => {
        selectedNodeId = b.dataset.focusMod;
        focusModule = b.dataset.focusMod;
        activeBridgeId = 'ALL';
        activeRelType = 'ALL';
        clearSearchQuery();
        if ($('graphBridgeSelect')) $('graphBridgeSelect').value = 'ALL';
        syncFocusTabs();
        renderKnowledgeGraph();
        renderInspector(selectedNodeId);
      });
    });
    return;
  }

  if (node.type === 'module') {
    const modQs = state.data.textbookReviewBank.questions.filter((q) => q.moduleId === node.id);
    const mastered = modQs.filter((q) => state.progress.reviewMastery[q.id] === 'mastered').length;
    const modVar = MOD_COLOR_VARS[node.id] || getModColor(node.id);
    const modSoft = MOD_SOFT_VARS[node.id] || 'var(--accent-soft)';
    panel.innerHTML = `
      <div class="inspector-section">
        <span class="pill" style="background:${modSoft};color:${modVar};">${escHtml(node.shortLabel)}</span>
        <h3 style="margin:6px 0 4px;font-size:15.5px;">${escHtml(node.label)}</h3>
        <p class="text-xs" style="margin:0 0 6px;">${escHtml(node.coreLogic)}</p>
        <div class="text-xs" style="color:${modVar};font-weight:700;margin-bottom:10px;">命题焦点：${escHtml(node.examFocus)}</div>
        <button class="btn btn-xs btn-primary" id="insGoModEssays" style="width:100%;justify-content:center;">专攻本板块 ${modQs.length} 道大题（已稳握 ${mastered}）</button>
      </div>
      <div class="inspector-section">
        <div class="inspector-section-title"><span>涵盖单元（点击查看单章穿透）</span><span>${node.chapters.length} 单元</span></div>
        <div class="inspector-list">
          ${node.chapters.map((cid) => {
            const u = tocMap.get(cid);
            const cQs = state.data.textbookReviewBank.questions.filter((q) => q.chapterId === cid);
            const cMast = cQs.filter((q) => state.progress.reviewMastery[q.id] === 'mastered').length;
            return `<button class="inspector-link-item" data-pick-ch="${cid}">
              <strong>${escHtml(u ? u.fullTitle : cid)}</strong>
              <div class="text-xs muted">大题 ${cMast}/${cQs.length} · 选择 ${(state.data.mcqBank.chapterDistribution || {})[cid] || 0} 题</div>
            </button>`;
          }).join('')}
        </div>
      </div>
    `;
    $('insGoModEssays')?.addEventListener('click', () => {
      exitGraphFullscreen();
      nav.openEssays({ mod: node.id, focus: false });
    });
    panel.querySelectorAll('[data-pick-ch]').forEach((b) => {
      b.addEventListener('click', () => {
        selectedNodeId = b.dataset.pickCh;
        renderKnowledgeGraph();
        renderInspector(selectedNodeId);
      });
    });
    return;
  }

  // Chapter node inspector: Full 5-way penetration
  const chQs = state.data.textbookReviewBank.questions.filter((q) => q.chapterId === node.id);
  const chConcepts = state.data.coreConcepts.filter((c) => c.primaryChapterId === node.id);
  const chBridges = state.data.macroArchitecture.bridges.filter((b) => b.from === node.id || b.targets.includes(node.id));
  const modId = node.moduleId || chQs[0]?.moduleId || 'M1';
  const modVar = MOD_COLOR_VARS[modId] || getModColor(modId);
  const modSoft = MOD_SOFT_VARS[modId] || 'var(--accent-soft)';

  panel.innerHTML = `
    <div class="inspector-section">
      <div class="q-badges" style="margin-bottom:5px;">
        <span class="pill" style="background:${modSoft};color:${modVar};">${escHtml(node.label)}</span>
        <span class="pill pill-gray">${escHtml(node.pageRange)}</span>
        ${node.isPastExam ? `<span class="pill pill-amber">前年真题蓝本章</span>` : ''}
      </div>
      <h3 style="margin:4px 0 6px;font-size:15.5px;">${escHtml(node.title)}</h3>
      <p class="text-xs muted" style="margin:0 0 10px;">${escHtml(node.coreThesis)}</p>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button class="btn btn-xs btn-primary" id="insChEssays">背本章 ${chQs.length} 道大题</button>
        <button class="btn btn-xs btn-blue" id="insChMcqs">刷本章 ${node.mcqCount} 道选择</button>
        <button class="btn btn-xs btn-ghost" id="insChRead">读教材原文 →</button>
      </div>
    </div>

    <div class="inspector-section">
      <div class="inspector-section-title"><span>本章底层必背原子核（先背透）</span><span>${chQs.filter((q) => q.layer === 'atom').length} 核</span></div>
      <div class="inspector-list">
        ${chQs.filter((q) => q.layer === 'atom').map((q) => {
          const st = state.progress.reviewMastery[q.id];
          const badge = st === 'mastered' ? '✓' : st === 'fuzzy' ? '△' : '○';
          return `<button class="inspector-link-item" style="border-left:3px solid ${modVar};" data-go-q="${q.id}">${badge} <strong>${escHtml(q.atomShortName || q.question)}</strong> <span class="muted text-xs">(${q.leverageCount ? `可拼${q.leverageCount}题` : '独立母题'})</span></button>`;
        }).join('')}
      </div>
    </div>

    ${chQs.some((q) => q.layer === 'composite') ? `
      <div class="inspector-section">
        <div class="inspector-section-title"><span>本章上层拼装题（看配方推导）</span><span>${chQs.filter((q) => q.layer === 'composite').length} 题</span></div>
        <div class="inspector-list">
          ${chQs.filter((q) => q.layer === 'composite').map((q) => {
            const st = state.progress.reviewMastery[q.id];
            const badge = st === 'mastered' ? '✓' : '·';
            return `<button class="inspector-link-item" data-go-q="${q.id}">${badge} ${escHtml(q.question)}</button>`;
          }).join('')}
        </div>
      </div>
    ` : ''}

    ${chConcepts.length ? `
      <div class="inspector-section">
        <div class="inspector-section-title"><span>本章核心概念</span><span>${chConcepts.length} 个</span></div>
        <div class="bridge-tags">
          ${chConcepts.map((c) => `<button class="ch-link-pill" data-go-c="${escHtml(c.name)}">${escHtml(c.name)}</button>`).join('')}
        </div>
      </div>
    ` : ''}

    ${chBridges.length ? `
      <div class="inspector-section">
        <div class="inspector-section-title"><span>所属跨章知识桥</span><span>${chBridges.length} 条</span></div>
        <div class="inspector-list">
          ${chBridges.map((b) => `<button class="inspector-link-item" data-hi-bridge="${b.id}" style="border-left:3px solid ${getBridgeColor(b)};">${escHtml(b.title)}</button>`).join('')}
        </div>
      </div>
    ` : ''}
  `;

  $('insChEssays')?.addEventListener('click', () => {
    exitGraphFullscreen();
    nav.jumpToChapterEssays(node.id);
  });
  $('insChMcqs')?.addEventListener('click', () => {
    exitGraphFullscreen();
    state.mcqChapter = node.id;
    state.mcqMode = 'seq';
    state._mcqResetOnSwitch = true;
    nav.switchView('mcq');
  });
  $('insChRead')?.addEventListener('click', () => {
    nav.openTextbook({
      chapterId: node.id,
      pageRef: node.pageRange,
      excerpt: node.coreThesis,
      sourceLabel: `${node.fullTitle} · 教材核心原文`,
    });
  });
  panel.querySelectorAll('[data-go-q]').forEach((b) => {
    b.addEventListener('click', () => {
      exitGraphFullscreen();
      nav.jumpToEssay(b.dataset.goQ);
    });
  });
  panel.querySelectorAll('[data-go-c]').forEach((b) => {
    b.addEventListener('click', () => {
      exitGraphFullscreen();
      nav.jumpToConcept(b.dataset.goC);
    });
  });
  panel.querySelectorAll('[data-hi-bridge]').forEach((b) => {
    b.addEventListener('click', () => {
      activeBridgeId = b.dataset.hiBridge;
      activeRelType = 'ALL';
      focusModule = 'ALL';
      syncFocusTabs();
      clearSearchQuery();
      if ($('graphBridgeSelect')) $('graphBridgeSelect').value = activeBridgeId;
      renderKnowledgeGraph();
      renderBridgeInspector(activeBridgeId);
    });
  });
}

// ==================== CONTROLS & INTERACTION BINDING ====================
function syncFocusTabs() {
  document.querySelectorAll('#graphFocusTabs .chip').forEach((b) => {
    b.classList.toggle('active', b.dataset.focus === focusModule);
  });
}

function syncLayoutTabs() {
  document.querySelectorAll('#graphLayoutTabs .chip').forEach((b) => {
    b.classList.toggle('active', b.dataset.layout === graphLayout);
  });
}

function bindGraphControlsOnce() {
  if (listenersBound) return;
  listenersBound = true;

  // Populate bridge dropdown
  const bSel = $('graphBridgeSelect');
  if (bSel) {
    bSel.innerHTML = `<option value="ALL">跨章桥梁：全部</option>`;
    state.data.macroArchitecture.bridges.forEach((b) => {
      const opt = document.createElement('option');
      opt.value = b.id;
      opt.textContent = `[${b.relationLabel}] ${b.title}`;
      bSel.appendChild(opt);
    });
    bSel.addEventListener('change', () => {
      activeBridgeId = bSel.value;
      activeRelType = 'ALL';
      focusModule = 'ALL';
      syncFocusTabs();
      clearSearchQuery();
      renderKnowledgeGraph();
      if (activeBridgeId !== 'ALL') renderBridgeInspector(activeBridgeId);
      else renderInspector(selectedNodeId);
    });
  }

  // Layout tabs
  document.querySelectorAll('#graphLayoutTabs .chip').forEach((b) => {
    b.addEventListener('click', () => {
      graphLayout = b.dataset.layout;
      syncLayoutTabs();
      syncToolbarByLayout();
      renderKnowledgeGraph({ fit: true });
      if (graphLayout === 'atoms') renderAtomInspector(selectedAtomId);
      else renderInspector(selectedNodeId);
    });
  });

  // Focus tabs (in atoms view: highlight focus ONLY, do NOT overwrite atom inspector!)
  document.querySelectorAll('#graphFocusTabs .chip').forEach((b) => {
    b.addEventListener('click', () => {
      focusModule = b.dataset.focus;
      activeBridgeId = 'ALL';
      activeRelType = 'ALL';
      clearSearchQuery();
      if ($('graphBridgeSelect')) $('graphBridgeSelect').value = 'ALL';
      syncFocusTabs();
      if (graphLayout === 'atoms') {
        renderKnowledgeGraph();
        return;
      }
      selectedNodeId = focusModule !== 'ALL' ? focusModule : 'ROOT';
      renderKnowledgeGraph();
      renderInspector(selectedNodeId);
    });
  });

  // Pan & Cursor-Centered Zoom
  const vp = $('graphViewport');
  if (vp) {
    vp.addEventListener('wheel', (e) => {
      e.preventDefault();
      hideGraphTooltip();
      const rect = vp.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      zoomAtPoint(mx, my, factor);
    }, { passive: false });

    vp.addEventListener('mousedown', (e) => {
      hideGraphTooltip();
      if (e.button !== 0 || e.target.closest('button')) return;
      isDragging = true;
      dragMoved = false;
      downClientX = e.clientX;
      downClientY = e.clientY;
      dragStartX = e.clientX - panX;
      dragStartY = e.clientY - panY;
    });

    vp.addEventListener('mouseleave', () => {
      hideGraphTooltip();
    });

    window.addEventListener('mousemove', (e) => {
      if (!isDragging) return;
      if (!dragMoved && Math.hypot(e.clientX - downClientX, e.clientY - downClientY) > 4) {
        dragMoved = true;
      }
      panX = e.clientX - dragStartX;
      panY = e.clientY - dragStartY;
      applyTransform();
    });

    window.addEventListener('mouseup', () => {
      if (!isDragging) return;
      isDragging = false;
      if (dragMoved) setTimeout(() => { dragMoved = false; }, 0);
    });

    window.addEventListener('blur', () => {
      isDragging = false;
      dragMoved = false;
    });

    // ResizeObserver (100ms debounce) only when real dimensions change by >4px
    let lastVpW = vp.clientWidth || 0;
    let lastVpH = vp.clientHeight || 0;
    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => {
        const w = vp.clientWidth;
        const h = vp.clientHeight;
        if (w <= 0 || h <= 0) return;
        if (Math.abs(w - lastVpW) <= 4 && Math.abs(h - lastVpH) <= 4) return;
        lastVpW = w;
        lastVpH = h;
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
          if (vp.clientWidth > 0 && vp.clientHeight > 0) fitToViewport(24);
        }, 100);
      });
      resizeObserver.observe(vp);
    }
  }

  // Re-render SVG & active inspector cleanly on theme switch when architecture view is active
  if (typeof MutationObserver !== 'undefined' && !themeObserver) {
    themeObserver = new MutationObserver(() => {
      if (state.currentView !== 'architecture' || !state.data?.knowledgeGraph) return;
      renderKnowledgeGraph();
      if (activeInspector.kind === 'atom') renderAtomInspector(activeInspector.id);
      else if (activeInspector.kind === 'bridge') renderBridgeInspector(activeInspector.id);
      else if (activeInspector.kind === 'node') renderInspector(activeInspector.id);
    });
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  }

  // Floating & toolbar buttons
  $('btnZoomIn')?.addEventListener('click', () => {
    const vpEl = $('graphViewport');
    zoomAtPoint((vpEl?.clientWidth || 960) / 2, (vpEl?.clientHeight || 600) / 2, 1.18);
  });
  $('btnZoomOut')?.addEventListener('click', () => {
    const vpEl = $('graphViewport');
    zoomAtPoint((vpEl?.clientWidth || 960) / 2, (vpEl?.clientHeight || 600) / 2, 0.84);
  });
  $('btnZoomReset')?.addEventListener('click', () => fitToViewport(24));
  $('btnGraphFullscreenFloat')?.addEventListener('click', toggleGraphFullscreen);

  $('btnToggleInspector')?.addEventListener('click', () => {
    inspectorCollapsed = !inspectorCollapsed;
    $('graphShell')?.classList.toggle('inspector-collapsed', inspectorCollapsed);
    requestAnimationFrame(() => fitToViewport(24));
  });

  $('btnGraphHeatmap')?.addEventListener('click', (e) => {
    heatmapMode = !heatmapMode;
    e.currentTarget.classList.toggle('btn-primary', heatmapMode);
    e.currentTarget.classList.toggle('btn-ghost', !heatmapMode);
    renderKnowledgeGraph();
  });

  // Search input + clear button
  const searchInp = $('graphSearchInput');
  searchInp?.addEventListener('input', (e) => {
    graphSearchQuery = e.target.value.trim();
    renderKnowledgeGraph();
  });
  $('btnGraphSearchClear')?.addEventListener('click', () => {
    graphSearchQuery = '';
    if (searchInp) {
      searchInp.value = '';
      searchInp.focus();
    }
    renderKnowledgeGraph();
  });
}

// ==================== TOP CONTROLLER & LEARNING JOURNEY ====================
function openNextDrill() {
  const drills = state.data.examDrills.drills;
  state.drillType = 'ALL';
  state.currentDrillId = drills.find((d) => !state.progress.drillHistory?.[d.id])?.id || drills[0]?.id;
  nav.switchView('drill');
}

function updateArchitectureStats() {
  const allQs = state.data.textbookReviewBank.questions;
  const atomQs = allQs.filter((q) => q.layer === 'atom');
  const compQs = allQs.filter((q) => q.layer === 'composite');
  const coreQs = atomQs.length ? atomQs : allQs.filter((q) => q.tier === '核心必背');
  const coreMastered = coreQs.filter((q) => state.progress.reviewMastery[q.id] === 'mastered').length;
  const coreFuzzy = coreQs.filter((q) => state.progress.reviewMastery[q.id] === 'fuzzy').length;
  const unlockedComps = compQs.filter((q) =>
    (q.assemblyFormula?.atomIds || []).every((aid) => state.progress.reviewMastery[aid] === 'mastered')
  ).length;
  const allMastered = allQs.filter((q) => state.progress.reviewMastery[q.id] === 'mastered').length;

  const answered = state.progress.mcq.answered || {};
  const mcqDone = Object.keys(answered).length;
  const mcqTotal = state.data.mcqBank.totalQuestions || 151;
  let mcqRight = 0;
  for (const [idStr, ans] of Object.entries(answered)) {
    const q = state.data.mcqBank.questions.find((x) => x.id === Number(idStr));
    if (q && q.answer === ans) mcqRight++;
  }
  const mcqAcc = mcqDone ? Math.round((mcqRight / mcqDone) * 100) : 0;
  const wrongCount = (state.progress.mcq.wrongIds || []).length;

  const drills = state.data.examDrills.drills || [];
  const drillHist = state.progress.drillHistory || {};
  const drillIdsDone = Object.keys(drillHist);
  const drillAvg = drillIdsDone.length
    ? Math.round(drillIdsDone.reduce((s, id) => s + (drillHist[id].bestScore || 0), 0) / drillIdsDone.length)
    : 0;

  const tasksDone = SPRINT_TASKS.filter((t) => state.progress.sprintTasks[t.id]).length;
  const essayScore = ((coreMastered + coreFuzzy * 0.4) / (coreQs.length || 1)) * 35 + (allMastered / (allQs.length || 1)) * 15;
  const drillScore = (drillIdsDone.length / (drills.length || 1)) * 20;
  const mcqScore = (mcqRight / (mcqTotal || 1)) * 20;
  const taskScore = (tasksDone / (SPRINT_TASKS.length || 1)) * 10;
  const readiness = Math.min(100, Math.round(essayScore + drillScore + mcqScore + taskScore));

  if ($('dashReadiness')) $('dashReadiness').textContent = `${readiness}%`;
  if ($('dashReadinessBar')) $('dashReadinessBar').style.width = `${readiness}%`;

  // Null-safe guards for legacy removed .kpi-row IDs
  if ($('kpiCoreMastered')) $('kpiCoreMastered').textContent = coreMastered;
  if ($('kpiUnlockedComp')) $('kpiUnlockedComp').textContent = unlockedComps;
  if ($('kpiAllMastered')) $('kpiAllMastered').textContent = allMastered;
  if ($('kpiDrillDone')) $('kpiDrillDone').textContent = drillIdsDone.length;
  if ($('kpiDrillAvg')) $('kpiDrillAvg').textContent = drillIdsDone.length ? `${drillAvg}%` : '--';
  if ($('kpiRound')) $('kpiRound').textContent = state.progress.mcq.round || 1;
  if ($('kpiMcqDone')) $('kpiMcqDone').textContent = mcqDone;
  if ($('kpiMcqAcc')) $('kpiMcqAcc').textContent = mcqDone ? `${mcqAcc}%` : '--';
  if ($('kpiWrong')) $('kpiWrong').textContent = wrongCount;

  const smartBtn = $('btnSmartGo');
  const nextAct = $('dashNextAction');
  if (coreMastered < coreQs.length) {
    if (nextAct) {
      nextAct.textContent = `先攻底层原子核（29核覆盖全书18单元）：还剩 ${coreQs.length - coreMastered} 核待稳握，背透它们就能自动解锁全部 ${compQs.length} 道上层拼装题。`;
    }
    if (smartBtn) {
      smartBtn.textContent = '专攻 29 道底层原子核 →';
      smartBtn.onclick = () => {
        exitGraphFullscreen();
        nav.openEssays({ layer: 'atom', focus: true });
      };
    }
  } else if (drillIdsDone.length < drills.length) {
    if (nextAct) {
      nextAct.textContent = `29道底层原子核已全部稳握！建议完成剩余 ${drills.length - drillIdsDone.length} 套跨章实战演练，强化审题与采分点组装。`;
    }
    if (smartBtn) {
      smartBtn.textContent = '去跨章实战演练 →';
      smartBtn.onclick = () => {
        exitGraphFullscreen();
        openNextDrill();
      };
    }
  } else {
    if (nextAct) {
      nextAct.textContent = `29道底层原子核与实战演练已全面达成！建议用 151 题乱序模拟冲刺 98%+ 并复盘全书图谱。`;
    }
    if (smartBtn) {
      smartBtn.textContent = '151题乱序冲刺 →';
      smartBtn.onclick = () => {
        exitGraphFullscreen();
        state.mcqMode = 'shuffle';
        state.mcqChapter = 'all';
        state._mcqResetOnSwitch = true;
        nav.switchView('mcq');
      };
    }
  }

  // 4-Step Learning Journey Bar with integrated live metrics
  const jBar = $('learningJourneyBar');
  if (jBar) {
    const step1Done = Boolean(state.progress.sprintTasks['d1_map']);
    const step2Done = coreMastered >= coreQs.length;
    const step3Done = drillIdsDone.length >= drills.length;
    const step4Done = mcqDone >= mcqTotal && mcqAcc >= 90;

    const steps = [
      {
        num: 'STEP 1 · 搭骨架',
        title: '全屏看透 29 核大网',
        metric: `已稳握 ${coreMastered}/${coreQs.length} 核`,
        sub: '建立总→魂→体→保全局坐标',
        done: step1Done,
        current: !step1Done,
        onClick: () => {
          clearBlockingFilters();
          graphLayout = 'atoms';
          syncLayoutTabs();
          syncToolbarByLayout();
          if (!isGraphFullscreen) toggleGraphFullscreen();
          else renderKnowledgeGraph({ fit: true });
          renderAtomInspector(selectedAtomId);
        },
      },
      {
        num: 'STEP 2 · 啃原子核',
        title: '专注攻克 29 底层原子核',
        metric: `解锁 ${unlockedComps}/${compQs.length} 道衍生题`,
        sub: `全书大题已稳握 ${allMastered}/${allQs.length}`,
        done: step2Done,
        current: step1Done && !step2Done,
        onClick: () => {
          exitGraphFullscreen();
          nav.openEssays({ layer: 'atom', focus: true });
        },
      },
      {
        num: 'STEP 3 · 实战拼装',
        title: '40 衍生配方 + 10 套演练',
        metric: `演练 ${drillIdsDone.length}/${drills.length} 套${drillIdsDone.length ? ` · 均分 ${drillAvg}%` : ''}`,
        sub: '训练考场审题拆解与跨章组装',
        done: step3Done,
        current: step2Done && !step3Done,
        onClick: () => {
          exitGraphFullscreen();
          openNextDrill();
        },
      },
      {
        num: 'STEP 4 · 上考场',
        title: `151 必考选择 + ${(state.data.coreConcepts || []).length} 概念`,
        metric: `已刷 ${mcqDone}/${mcqTotal}${mcqDone ? ` · 正确率 ${mcqAcc}%` : ''}`,
        sub: wrongCount > 0 ? `当前错题 ${wrongCount} 道待清零` : '乱序 95%+ 冲刺，考前清零错题',
        done: step4Done,
        current: step3Done && !step4Done,
        onClick: () => {
          exitGraphFullscreen();
          state.mcqMode = 'seq';
          state.mcqChapter = 'all';
          state._mcqResetOnSwitch = true;
          nav.switchView('mcq');
        },
      },
    ];

    jBar.innerHTML = steps.map((s, i) => `
      <button class="journey-step ${s.done ? 'done' : s.current ? 'current' : ''}" data-jstep="${i}">
        <div class="journey-step-num"><span>${escHtml(s.num)}</span><span>${s.done ? '✓ 完成' : s.current ? '● 进行中' : '→'}</span></div>
        <div class="journey-step-title">${escHtml(s.title)}</div>
        <div class="journey-step-metric">${escHtml(s.metric)}</div>
        <div class="journey-step-sub">${escHtml(s.sub)}</div>
      </button>
    `).join('');

    jBar.querySelectorAll('[data-jstep]').forEach((b) => {
      b.addEventListener('click', () => steps[Number(b.dataset.jstep)].onClick());
    });
  }
}

export function renderArchitecture() {
  bindGraphControlsOnce();
  updateArchitectureStats();

  // Executable 3-Day sprint checklist
  const cl = $('sprintChecklist');
  if (cl) {
    cl.innerHTML = '';
    const days = [...new Set(SPRINT_TASKS.map((t) => t.day))];
    const runTaskAction = (act) => {
      if (!act) return;
      if (act.type === 'graph_atoms_fs') {
        clearBlockingFilters();
        graphLayout = 'atoms';
        syncLayoutTabs();
        syncToolbarByLayout();
        if (!isGraphFullscreen) toggleGraphFullscreen();
        else renderKnowledgeGraph({ fit: true });
        renderAtomInspector(selectedAtomId);
      } else if (act.type === 'essays') {
        exitGraphFullscreen();
        nav.openEssays({ ...act, focus: act.focus ?? false });
      } else if (act.type === 'mcq') {
        exitGraphFullscreen();
        state.mcqMode = act.mode || 'seq';
        state.mcqChapter = 'all';
        state._mcqResetOnSwitch = true;
        nav.switchView('mcq');
      } else if (act.type === 'drill') {
        exitGraphFullscreen();
        openNextDrill();
      } else if (act.type === 'concepts') {
        exitGraphFullscreen();
        nav.jumpToConcept('');
      }
    };

    days.forEach((d) => {
      const col = document.createElement('div');
      col.className = 'day-col';
      col.innerHTML = `<div class="day-group-title">${escHtml(d)}</div>`;
      SPRINT_TASKS.filter((t) => t.day === d).forEach((t) => {
        const done = Boolean(state.progress.sprintTasks[t.id]);
        const wrap = document.createElement('div');
        wrap.className = `task-item-wrap ${done ? 'done' : ''}`;
        wrap.innerHTML = `
          <label class="task-check-label">
            <input type="checkbox" ${done ? 'checked' : ''} />
            <span class="task-text">${escHtml(t.text)}</span>
          </label>
          ${t.action ? `<button class="btn btn-xs btn-soft" style="flex-shrink:0;">${escHtml(t.actionLabel || '去执行')}</button>` : ''}
        `;
        wrap.querySelector('input').addEventListener('change', (e) => {
          const checked = e.target.checked;
          state.progress.sprintTasks[t.id] = checked;
          wrap.classList.toggle('done', checked);
          saveProgress();
          updateArchitectureStats();
        });
        wrap.querySelector('button')?.addEventListener('click', () => runTaskAction(t.action));
        col.appendChild(wrap);
      });
      cl.appendChild(col);
    });
  }

  renderKnowledgeGraph({ fit: true });
  if (graphLayout === 'atoms') renderAtomInspector(selectedAtomId);
  else renderInspector(selectedNodeId);

  // 6 Knowledge Bridges
  const tocMap = new Map(state.data.syllabusToc.map((u) => [u.id, u]));
  const bList = $('bridgesList');
  if (bList) {
    bList.innerHTML = '';
    state.data.macroArchitecture.bridges.forEach((b) => {
      const card = document.createElement('div');
      card.className = 'bridge-card';
      card.style.borderLeftColor = getBridgeColor(b);
      const allCids = [b.from, ...b.targets];
      card.innerHTML = `
        <div class="bridge-title">
          <span>${escHtml(b.title)}</span>
          <button class="btn btn-xs btn-ghost btn-focus-bridge" data-bid="${b.id}">在图谱高亮</button>
        </div>
        <p class="bridge-desc">${escHtml(b.explanation)}</p>
        <div class="bridge-tags">
          ${allCids.map((cid) => `<button class="ch-link-pill" data-cid="${cid}">${escHtml(tocMap.get(cid)?.label || cid)}大题</button>`).join('')}
        </div>
      `;
      card.querySelector('.btn-focus-bridge').addEventListener('click', () => {
        if (graphLayout === 'atoms') {
          graphLayout = 'spine';
          syncLayoutTabs();
          syncToolbarByLayout();
        }
        activeBridgeId = b.id;
        activeRelType = 'ALL';
        focusModule = 'ALL';
        syncFocusTabs();
        clearSearchQuery();
        if ($('graphBridgeSelect')) $('graphBridgeSelect').value = b.id;
        renderKnowledgeGraph({ fit: true });
        renderBridgeInspector(b.id);
        $('graphViewport')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      });
      card.querySelectorAll('[data-cid]').forEach((btn) => {
        btn.addEventListener('click', () => {
          exitGraphFullscreen();
          nav.jumpToChapterEssays(btn.dataset.cid);
        });
      });
      bList.appendChild(card);
    });
  }

  // Past exam anatomy
  const pe = state.data.pastExam;
  const ins = state.data.macroArchitecture.examInsight;
  const peBox = $('pastExamInsight');
  if (peBox && pe && ins) {
    peBox.innerHTML = `
      <p class="muted text-xs" style="margin:0 0 10px;">${escHtml(pe.note || '')}</p>
      <ul style="margin:0 0 12px;padding-left:18px;font-size:13px;color:var(--text-secondary);">
        ${ins.keyTakeaways.map((k) => `<li style="margin-bottom:5px;">${escHtml(k)}</li>`).join('')}
      </ul>
      ${pe.items.map((it) => `
        <div class="past-item">
          <div class="q-badges" style="margin-bottom:4px;">
            <span class="pill pill-red">${escHtml(it.type)}</span>
            <button class="ch-link-pill" data-past-ch="${it.chapterId}" data-past-id="${it.id}" aria-label="${escHtml(it.title)} · ${pastEssayIds[it.id] ? '查看对应大题' : '查看本章大题'}">${escHtml(tocMap.get(it.chapterId)?.label || it.chapterId)}大题 →</button>
          </div>
          <div style="font-weight:600;font-size:13.5px;">${escHtml(it.title)}</div>
          <div class="muted text-xs">${escHtml(it.note)}</div>
        </div>
      `).join('')}
    `;
    peBox.querySelectorAll('[data-past-ch]').forEach((btn) => {
      btn.addEventListener('click', () => {
        exitGraphFullscreen();
        const { pastCh, pastId } = btn.dataset;
        const target = state.data.textbookReviewBank.questions.find(
          (q) => q.id === pastEssayIds[pastId] && q.chapterId === pastCh
        );
        nav.jumpToChapterEssays(pastCh, target?.id);
      });
    });
  }
}
