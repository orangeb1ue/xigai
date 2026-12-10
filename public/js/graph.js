import { $, escHtml, state, saveProgress, nav, SPRINT_TASKS } from './state.js';

let graphLayout = 'spine'; // 'spine' | 'web'
let focusModule = 'ALL'; // 'ALL' | 'M1'..'M4'
let activeBridgeId = 'ALL'; // 'ALL' | 'B1'..'B6'
let activeRelType = 'ALL';
let selectedNodeId = 'M1';
let isGraphFullscreen = false;
let heatmapMode = false;
let graphSearchQuery = '';
let inspectorCollapsed = false;

export function exitGraphFullscreen() {
  if (!isGraphFullscreen) return false;
  isGraphFullscreen = false;
  $('graphShell')?.classList.remove('fullscreen');
  if ($('btnGraphFullscreen')) $('btnGraphFullscreen').textContent = '⛶ 全屏放大';
  document.body.style.overflow = '';
  return true;
}

export function toggleGraphFullscreen() {
  isGraphFullscreen = !isGraphFullscreen;
  $('graphShell')?.classList.toggle('fullscreen', isGraphFullscreen);
  if ($('btnGraphFullscreen')) $('btnGraphFullscreen').textContent = isGraphFullscreen ? '✕ 退出全屏 (Esc)' : '⛶ 全屏放大';
  document.body.style.overflow = isGraphFullscreen ? 'hidden' : '';
  resetView();
  renderKnowledgeGraph();
}

// Pan & Zoom state
let panX = 0;
let panY = 0;
let scale = 1;
let isDragging = false;
let dragStartX = 0;
let dragStartY = 0;
let listenersBound = false;

function computeNodePositions() {
  const graph = state.data.knowledgeGraph;
  const pos = new Map();

  if (graphLayout === 'spine') {
    // 4-tier clean hierarchical spine layout
    pos.set('ROOT', { x: 95, y: 265, w: 148, h: 78 });
    const mods = state.data.macroArchitecture.modules;
    const modYs = [62, 192, 326, 464];
    mods.forEach((m, i) => {
      pos.set(m.id, { x: 300, y: modYs[i], w: 170, h: 66 });
      const chs = m.chapters;
      // Arrange chapters in 1 or 2 clean rows to the right of each module
      const cols = chs.length > 4 ? 4 : chs.length;
      chs.forEach((cid, idx) => {
        const row = Math.floor(idx / cols);
        const col = idx % cols;
        const baseY = chs.length > 4 ? modYs[i] - 26 + row * 56 : modYs[i];
        pos.set(cid, {
          x: 540 + col * 145,
          y: baseY,
          w: 126,
          h: 44,
        });
      });
    });
    return { pos, viewW: 1120, viewH: 540 };
  }

  // 'web' radial-layered cross-chapter constellation layout
  const cx = 540;
  const cy = 275;
  pos.set('ROOT', { x: cx, y: cy, r: 44 });

  const mods = state.data.macroArchitecture.modules;
  const modAngles = [-Math.PI * 0.78, -Math.PI * 0.22, Math.PI * 0.28, Math.PI * 0.78];
  const rMod = 128;
  const rCh = 232;

  // Distribute all 18 chapters evenly around outer ring, grouped by module
  const allChapters = mods.flatMap((m) => m.chapters.map((cid) => ({ cid, modId: m.id })));
  const totalCh = allChapters.length;

  mods.forEach((m, i) => {
    const a = modAngles[i];
    pos.set(m.id, {
      x: cx + Math.cos(a) * rMod * 1.45,
      y: cy + Math.sin(a) * rMod,
      w: 138,
      h: 48,
    });
  });

  allChapters.forEach((item, idx) => {
    const angle = -Math.PI * 0.92 + (idx / totalCh) * Math.PI * 2;
    pos.set(item.cid, {
      x: cx + Math.cos(angle) * rCh * 1.78,
      y: cy + Math.sin(angle) * rCh,
      w: 112,
      h: 36,
    });
  });

  return { pos, viewW: 1080, viewH: 550 };
}

function getHighlightedSets() {
  const graph = state.data.knowledgeGraph;
  const hiNodes = new Set();
  const hiEdges = new Set();

  const hasFilter = focusModule !== 'ALL' || activeBridgeId !== 'ALL' || activeRelType !== 'ALL';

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
  }

  return { hasFilter, hiNodes, hiEdges };
}

function applyTransform() {
  const g = document.getElementById('graphZoomLayer');
  if (g) g.setAttribute('transform', `translate(${panX}, ${panY}) scale(${scale})`);
}

function resetView() {
  panX = 0;
  panY = 0;
  scale = 1;
  applyTransform();
}

let selectedAtomId = 'ch02-q03';

function renderAtomInspector(atomId) {
  const panel = $('graphInspector');
  const net = state.data.atomNetwork;
  if (!panel || !net) return;
  const a = net.nodes.find((n) => n.id === atomId) || net.nodes[0];
  if (!a) return;
  const q = state.data.textbookReviewBank.questions.find((x) => x.id === a.id);
  const mod = state.data.macroArchitecture.modules.find((m) => m.id === a.moduleId);
  const color = mod?.color || '#c81e1e';
  const st = state.progress.reviewMastery[a.id] || 'unstarted';

  const connectedEdges = net.edges.filter((e) => e.source === a.id || e.target === a.id);
  const nodeMap = new Map(net.nodes.map((n) => [n.id, n]));

  panel.innerHTML = `
    <div>
      <div class="q-badges" style="margin-bottom:5px;">
        <span class="pill pill-atom">🧱 底层必背原子核</span>
        <span class="pill" style="background:${color}1c;color:${color};">${escHtml(a.chapterTitle)}</span>
        <span class="pill ${st === 'mastered' ? 'pill-green' : st === 'fuzzy' ? 'pill-amber' : 'pill-gray'}">${st === 'mastered' ? '✓ 已稳握' : st === 'fuzzy' ? '△ 模糊' : '○ 待背'}</span>
      </div>
      <h3 style="margin:4px 0 4px;font-size:15.5px;">${escHtml(a.short)}</h3>
      <p class="text-xs muted" style="margin:0 0 6px;">定位：${escHtml(a.role)} · ${escHtml(a.question)}</p>
    </div>

    <div class="ins-skeleton-box">
      <div><strong>🔑 一级骨架口诀：</strong>${escHtml(a.mnemonic || '')}</div>
      ${q?.mindMap?.branches?.length ? `
        <ul class="ins-branch-list">
          ${q.mindMap.branches.map((b) => `<li><strong>${escHtml(b.label)}：</strong>${escHtml((b.items || []).join('；'))}</li>`).join('')}
        </ul>
      ` : ''}
    </div>

    ${q?.answerPoints?.length ? `
      <details class="ins-points-fold" open>
        <summary>📝 本核完整踩分句（点击黑块自测 · 不跳页直接背）</summary>
        <ul>
          ${q.answerPoints.map((pt) => `<li>${escHtml(pt).replace(/\{\{(.+?)\}\}/g, '<span class="cloze revealed">$1</span>')}</li>`).join('')}
        </ul>
      </details>
    ` : ''}

    <div style="display:flex;gap:6px;flex-wrap:wrap;">
      <button class="btn btn-xs btn-primary" id="insAtomStudy">专注背这 1 核 →</button>
      <button class="btn btn-xs btn-amber" id="insAtomText">📖 右侧教材原文</button>
    </div>

    <div class="inspector-section" style="padding:8px 10px;">
      <div class="inspector-section-title" style="margin-bottom:5px;"><span>⚡ 原地快速打卡（实时点亮图谱）</span></div>
      <div style="display:flex;gap:5px;">
        <button class="btn btn-xs ${st === 'unstarted' ? 'btn-dark' : 'btn-ghost'}" data-atom-st="unstarted" style="flex:1;justify-content:center;">未背</button>
        <button class="btn btn-xs ${st === 'fuzzy' ? 'btn-amber' : 'btn-ghost'}" data-atom-st="fuzzy" style="flex:1;justify-content:center;">模糊</button>
        <button class="btn btn-xs ${st === 'mastered' ? 'btn-green' : 'btn-ghost'}" data-atom-st="mastered" style="flex:1;justify-content:center;">✓ 已稳握</button>
      </div>
    </div>

    <div class="inspector-section">
      <div class="inspector-section-title"><span>⚡ 背透本核可拼装的衍生大题</span><span>${(q?.unlocks || []).length} 题</span></div>
      ${q?.unlocks?.length ? `
        <div class="inspector-list">
          ${q.unlocks.map((u) => `<button class="inspector-link-item" data-go-q="${u.id}">🧩 [${escHtml(u.chapterTitle)}] ${escHtml(u.question)}</button>`).join('')}
        </div>
      ` : `<div class="text-xs muted">本章核心独立母题，直接用于简答/论述踩分。</div>`}
    </div>

    ${connectedEdges.length ? `
      <div class="inspector-section">
        <div class="inspector-section-title"><span>🔗 大网中的关联原子核</span><span>${connectedEdges.length} 条</span></div>
        <div class="inspector-list">
          ${connectedEdges.map((e) => {
            const otherId = e.source === a.id ? e.target : e.source;
            const other = nodeMap.get(otherId);
            if (!other) return '';
            const dir = e.source === a.id ? '→' : '←';
            return `<button class="inspector-link-item" data-pick-atom="${other.id}">
              <strong>${dir} ${escHtml(other.short)}</strong>
              <div class="text-xs muted">${escHtml(e.label)}（${escHtml(other.chapterTitle)}）</div>
            </button>`;
          }).join('')}
        </div>
      </div>
    ` : ''}
  `;

  $('insAtomStudy')?.addEventListener('click', () => {
    exitGraphFullscreen();
    state.focusMode = true;
    nav.jumpToEssay(a.id);
  });
  panel.querySelectorAll('[data-atom-st]').forEach((b) => {
    b.addEventListener('click', () => {
      const nst = b.dataset.atomSt;
      state.progress.reviewMastery[a.id] = nst;
      state.progress.reviewMeta = state.progress.reviewMeta || {};
      const prev = state.progress.reviewMeta[a.id] || { count: 0 };
      state.progress.reviewMeta[a.id] = { count: prev.count + 1, lastReviewedAt: new Date().toISOString() };
      saveProgress();
      renderArchitecture();
      renderAtomInspector(a.id);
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
  panel.querySelectorAll('[data-go-q]').forEach((b) => b.addEventListener('click', () => { exitGraphFullscreen(); nav.jumpToEssay(b.dataset.goQ); }));
  panel.querySelectorAll('[data-pick-atom]').forEach((b) => {
    b.addEventListener('click', () => {
      selectedAtomId = b.dataset.pickAtom;
      renderKnowledgeGraph();
      renderAtomInspector(selectedAtomId);
    });
  });
}

function renderAtomNetworkGraph(svg) {
  const net = state.data.atomNetwork;
  if (!net) return;
  const viewW = 1180, viewH = 560;
  svg.setAttribute('viewBox', `0 0 ${viewW} ${viewH}`);

  const modColors = { M1: '#c81e1e', M2: '#d95d16', M3: '#1d4ed8', M4: '#047857' };
  const relColors = { mainline: '#dc2626', causal: '#9333ea', support: '#2563eb', cross_progress: '#0891b2', hierarchy: '#64748b' };

  // Compute clean non-overlapping positions across 5 columns: M1 | M2 | M3a | M3b | M4
  const pos = new Map();
  const colXs = { M1: 112, M2: 342, M3a: 576, M3b: 806, M4: 1052 };
  const headers = [
    { x: 112, label: 'M1 总 · 思想旗帜 (5核)', color: modColors.M1 },
    { x: 342, label: 'M2 魂 · 核心立场 (5核)', color: modColors.M2 },
    { x: 691, label: 'M3 体 · 五位一体与科教支撑 (12核)', color: modColors.M3 },
    { x: 1052, label: 'M4 保 · 底线与自我革命 (7核)', color: modColors.M4 },
  ];

  const byMod = { M1: [], M2: [], M3: [], M4: [] };
  net.nodes.forEach((n) => byMod[n.moduleId]?.push(n));

  const placeCol = (arr, x) => {
    const top = 66, bot = 532;
    const step = arr.length > 1 ? (bot - top) / (arr.length - 1) : 0;
    arr.forEach((n, i) => {
      pos.set(n.id, { x, y: arr.length === 1 ? 280 : top + i * step, w: 196, h: 48 });
    });
  };
  placeCol(byMod.M1, colXs.M1);
  placeCol(byMod.M2, colXs.M2);
  placeCol(byMod.M3.slice(0, 6), colXs.M3a);
  placeCol(byMod.M3.slice(6), colXs.M3b);
  placeCol(byMod.M4, colXs.M4);

  // Highlight selected atom + its direct neighbors
  const hiNodes = new Set([selectedAtomId]);
  const hiEdges = new Set();
  net.edges.forEach((e, idx) => {
    if (e.source === selectedAtomId || e.target === selectedAtomId) {
      hiEdges.add(idx);
      hiNodes.add(e.source);
      hiNodes.add(e.target);
    }
  });
  const modFilterActive = focusModule !== 'ALL';

  let defs = `<defs>`;
  Object.entries(relColors).forEach(([k, col]) => {
    defs += `<marker id="atom-arr-${k}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse"><path d="M 0 1 L 10 5 L 0 9 z" fill="${col}" /></marker>`;
  });
  defs += `</defs>`;

  let headerSvg = '';
  headers.forEach((h) => {
    headerSvg += `<text x="${h.x}" y="26" text-anchor="middle" fill="${h.color}" font-size="13" font-weight="800">${escHtml(h.label)}</text>`;
  });

  let edgesSvg = '';
  net.edges.forEach((e, idx) => {
    const p1 = pos.get(e.source);
    const p2 = pos.get(e.target);
    if (!p1 || !p2) return;
    const isHi = hiEdges.has(idx);
    const col = relColors[e.type] || '#64748b';
    const op = isHi ? 0.92 : 0.16;
    const sw = isHi ? 2.4 : 1.2;
    const midX = (p1.x + p2.x) / 2;
    const midY = (p1.y + p2.y) / 2 + (p1.x === p2.x ? 0 : -22);
    const d = p1.x === p2.x
      ? `M ${p1.x} ${p1.y + 24} L ${p2.x} ${p2.y - 24}`
      : `M ${p1.x} ${p1.y} Q ${midX} ${midY}, ${p2.x} ${p2.y}`;
    edgesSvg += `<path class="kg-atom-edge" data-ae-idx="${idx}" d="${d}" fill="none" stroke="${col}" stroke-width="${sw}" opacity="${op}" ${isHi ? `marker-end="url(#atom-arr-${e.type})"` : ''} style="cursor:pointer;" />`;
  });

  let nodesSvg = '';
  net.nodes.forEach((n) => {
    const p = pos.get(n.id);
    if (!p) return;
    const col = modColors[n.moduleId] || '#1d4ed8';
    const isSel = n.id === selectedAtomId;
    const isNeighbor = hiNodes.has(n.id);
    const st = state.progress.reviewMastery[n.id] || 'unstarted';
    const mastered = st === 'mastered';
    const fuzzy = st === 'fuzzy';
    const searchMatch = !graphSearchQuery || (n.short + n.chapterTitle + n.question + n.role).includes(graphSearchQuery);
    let op = modFilterActive ? (n.moduleId === focusModule ? 1 : 0.2) : (isNeighbor ? 1 : 0.48);
    if (graphSearchQuery) op = searchMatch ? 1 : 0.14;

    let strokeCol = mastered ? '#059669' : col;
    let fill = isSel ? col : 'var(--graph-node-bg)';
    if (heatmapMode && !isSel) {
      fill = mastered ? 'rgba(5, 150, 105, 0.16)' : fuzzy ? 'rgba(217, 119, 6, 0.16)' : 'rgba(220, 38, 38, 0.12)';
      strokeCol = mastered ? '#059669' : fuzzy ? '#d97706' : '#dc2626';
    }
    const txtCol = isSel ? '#ffffff' : 'var(--text)';
    const subCol = isSel ? 'rgba(255,255,255,0.88)' : 'var(--muted)';
    const titleStr = n.short.length > 11 ? n.short.slice(0, 11) + '…' : n.short;

    nodesSvg += `
      <g class="kg-atom-node" data-atom-id="${n.id}" opacity="${op}" style="cursor:pointer;">
        <rect x="${p.x - p.w / 2}" y="${p.y - p.h / 2}" width="${p.w}" height="${p.h}" rx="9" fill="${fill}" stroke="${strokeCol}" stroke-width="${isSel ? 2.8 : (mastered || heatmapMode) ? 2 : 1.3}"/>
        <text x="${p.x - p.w / 2 + 10}" y="${p.y - 3}" fill="${txtCol}" font-size="11.5" font-weight="700">${mastered ? '✓ ' : fuzzy ? '△ ' : '🧱 '}${escHtml(titleStr)}</text>
        <text x="${p.x - p.w / 2 + 10}" y="${p.y + 13}" fill="${subCol}" font-size="9.5">${escHtml(n.chapterTitle)} · 可拼 ${n.leverageCount} 题</text>
      </g>
    `;
  });

  svg.innerHTML = `${defs}<g id="graphZoomLayer" transform="translate(${panX}, ${panY}) scale(${scale})">${headerSvg}${edgesSvg}${nodesSvg}</g>`;

  const tooltip = $('graphTooltip');
  const viewport = $('graphViewport');
  const nodeMap = new Map(net.nodes.map((n) => [n.id, n]));

  svg.querySelectorAll('.kg-atom-node').forEach((el) => {
    const aid = el.getAttribute('data-atom-id');
    const n = nodeMap.get(aid);
    el.addEventListener('click', (ev) => {
      ev.stopPropagation();
      selectedAtomId = aid;
      renderKnowledgeGraph();
      renderAtomInspector(aid);
    });
    el.addEventListener('mouseenter', (ev) => {
      if (!n || !tooltip) return;
      const qObj = state.data.textbookReviewBank.questions.find((x) => x.id === aid);
      const branches = qObj?.mindMap?.branches || [];
      const rect = viewport.getBoundingClientRect();
      const ttX = Math.min(rect.width - 355, Math.max(10, ev.clientX - rect.left + 16));
      const ttY = Math.min(rect.height - 200, Math.max(10, ev.clientY - rect.top + 12));
      tooltip.style.left = `${ttX}px`;
      tooltip.style.top = `${ttY}px`;
      tooltip.innerHTML = `
        <strong>🧱 ${escHtml(n.short)} <span class="muted text-xs">(${escHtml(n.chapterTitle)})</span></strong>
        <div class="tt-mnemonic">🔑 口诀骨架：${escHtml(n.mnemonic || '')}</div>
        ${branches.length ? `<div class="tt-branches">${branches.map((b) => `<div>• <strong>${escHtml(b.label)}</strong>：${escHtml((b.items || []).slice(0, 2).join(' / '))}</div>`).join('')}</div>` : ''}
        <div class="muted text-xs" style="margin-top:5px;">单击在右侧展开完整采分句 · 双击专注背诵 · 可拼 ${n.leverageCount} 题</div>
      `;
      tooltip.classList.remove('hidden');
    });
    el.addEventListener('dblclick', (ev) => {
      ev.stopPropagation();
      exitGraphFullscreen();
      state.focusMode = true;
      nav.jumpToEssay(aid);
    });
    el.addEventListener('mouseleave', () => tooltip?.classList.add('hidden'));
  });

  svg.querySelectorAll('.kg-atom-edge').forEach((el) => {
    const e = net.edges[Number(el.getAttribute('data-ae-idx'))];
    if (!e) return;
    el.addEventListener('mouseenter', (ev) => {
      const s = nodeMap.get(e.source);
      const t = nodeMap.get(e.target);
      const rect = viewport.getBoundingClientRect();
      tooltip.style.left = `${Math.min(rect.width - 290, Math.max(10, ev.clientX - rect.left + 14))}px`;
      tooltip.style.top = `${Math.min(rect.height - 95, Math.max(10, ev.clientY - rect.top + 12))}px`;
      tooltip.innerHTML = `<strong>🔗 ${escHtml(s?.short || e.source)} → ${escHtml(t?.short || e.target)}</strong><div>${escHtml(e.label)}</div>`;
      tooltip.classList.remove('hidden');
    });
    el.addEventListener('mouseleave', () => tooltip?.classList.add('hidden'));
  });

  renderLegend();
}

export function renderKnowledgeGraph() {
  const svg = $('knowledgeGraphSvg');
  if (!svg || !state.data?.knowledgeGraph) return;
  if (graphLayout === 'atoms') {
    renderAtomNetworkGraph(svg);
    return;
  }

  const graph = state.data.knowledgeGraph;
  const { pos, viewW, viewH } = computeNodePositions();
  const { hasFilter, hiNodes, hiEdges } = getHighlightedSets();

  svg.setAttribute('viewBox', `0 0 ${viewW} ${viewH}`);

  let defs = `<defs>
    <marker id="arrow-spine" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="#64748b" />
    </marker>
  `;
  state.data.macroArchitecture.bridges.forEach((b) => {
    defs += `<marker id="arrow-${b.id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5.5" markerHeight="5.5" orient="auto-start-reverse">
      <path d="M 0 1 L 10 5 L 0 9 z" fill="${b.color}" />
    </marker>`;
  });
  defs += `</defs>`;

  let edgesSvg = '';
  graph.edges.forEach((e) => {
    const p1 = pos.get(e.source);
    const p2 = pos.get(e.target);
    if (!p1 || !p2) return;

    const isBridge = Boolean(e.bridgeId);
    const isSpine = e.type === 'spine';
    const isActive = !hasFilter || hiEdges.has(e.id);

    // In default spine overview, show hierarchy + spine clearly and bridges softly unless filtered
    let opacity = isActive ? (isBridge ? (hasFilter ? 0.92 : 0.24) : isSpine ? 0.72 : 0.45) : 0.06;
    let strokeW = isActive ? (isBridge ? (hasFilter ? 2.6 : 1.3) : isSpine ? 2.2 : 1.4) : 1;
    const stroke = e.color || (isSpine ? '#64748b' : '#94a3b8');
    const dash = isSpine ? '5,4' : isBridge ? '0' : '0';

    let d = '';
    if (graphLayout === 'spine') {
      if (isBridge) {
        // Arc bridges cleanly so they don't cut through text
        const midX = (p1.x + p2.x) / 2 + (p1.y === p2.y ? 0 : 38);
        const midY = (p1.y + p2.y) / 2 - (p1.y === p2.y ? 34 : 0);
        d = `M ${p1.x} ${p1.y} Q ${midX} ${midY}, ${p2.x} ${p2.y}`;
      } else if (isSpine) {
        if (e.source === 'M4' && e.target === 'M1') {
          d = `M ${p1.x - 85} ${p1.y} C ${p1.x - 135} ${p1.y}, ${p2.x - 135} ${p2.y}, ${p2.x - 85} ${p2.y}`;
        } else {
          d = `M ${p1.x} ${p1.y + 33} L ${p2.x} ${p2.y - 33}`;
        }
      } else {
        const sx = p1.x + (p1.w ? p1.w / 2 : 0);
        const tx = p2.x - (p2.w ? p2.w / 2 : 0);
        const cx = (sx + tx) / 2;
        d = `M ${sx} ${p1.y} C ${cx} ${p1.y}, ${cx} ${p2.y}, ${tx} ${p2.y}`;
      }
    } else {
      // Web layout: smooth quadratic curve toward center for cross-chapter bridges
      if (isBridge) {
        const cx = 540;
        const cy = 275;
        const qx = (p1.x + p2.x) * 0.32 + cx * 0.36;
        const qy = (p1.y + p2.y) * 0.32 + cy * 0.36;
        d = `M ${p1.x} ${p1.y} Q ${qx} ${qy}, ${p2.x} ${p2.y}`;
        if (!hasFilter) opacity = 0.42;
      } else {
        d = `M ${p1.x} ${p1.y} L ${p2.x} ${p2.y}`;
      }
    }

    const marker = isBridge && isActive ? `marker-end="url(#arrow-${e.bridgeId})"` : isSpine && isActive ? `marker-end="url(#arrow-spine)"` : '';
    edgesSvg += `<path class="kg-edge" data-edge-id="${e.id}" d="${d}" fill="none" stroke="${stroke}" stroke-width="${strokeW}" stroke-dasharray="${dash}" opacity="${opacity}" ${marker} style="transition:opacity 0.2s,stroke-width 0.2s;cursor:${isBridge ? 'pointer' : 'default'};" />`;
  });

  let nodesSvg = '';
  graph.nodes.forEach((n) => {
    const p = pos.get(n.id);
    if (!p) return;
    const isSel = selectedNodeId === n.id;
    const isDim = hasFilter && !hiNodes.has(n.id);
    const op = isDim ? 0.2 : 1;

    if (n.type === 'root') {
      if (graphLayout === 'web') {
        nodesSvg += `
          <g class="kg-node" data-node-id="${n.id}" opacity="${op}" style="cursor:pointer;">
            <circle cx="${p.x}" cy="${p.y}" r="${p.r}" fill="var(--graph-root-bg)" stroke="${isSel ? '#f87171' : '#475569'}" stroke-width="${isSel ? 3 : 2}"/>
            <text x="${p.x}" y="${p.y - 4}" text-anchor="middle" fill="#fff" font-size="12" font-weight="700">习概总纲</text>
            <text x="${p.x}" y="${p.y + 14}" text-anchor="middle" fill="#cbd5e1" font-size="10">18单元·69题</text>
          </g>`;
      } else {
        nodesSvg += `
          <g class="kg-node" data-node-id="${n.id}" opacity="${op}" style="cursor:pointer;">
            <rect x="${p.x - p.w / 2}" y="${p.y - p.h / 2}" width="${p.w}" height="${p.h}" rx="13" fill="var(--graph-root-bg)" stroke="${isSel ? '#f87171' : '#334155'}" stroke-width="${isSel ? 3 : 1.5}"/>
            <text x="${p.x}" y="${p.y - 6}" text-anchor="middle" fill="#fff" font-size="13.5" font-weight="700">${escHtml(n.shortLabel)}</text>
            <text x="${p.x}" y="${p.y + 14}" text-anchor="middle" fill="#cbd5e1" font-size="10.5">总 · 魂 · 体 · 保</text>
          </g>`;
      }
      return;
    }

    if (n.type === 'module') {
      const modQs = state.data.textbookReviewBank.questions.filter((q) => q.moduleId === n.id);
      const mastered = modQs.filter((q) => state.progress.reviewMastery[q.id] === 'mastered').length;
      const fill = isSel ? n.color : 'var(--graph-node-bg)';
      const titleCol = isSel ? '#ffffff' : 'var(--text)';
      const subCol = isSel ? 'rgba(255,255,255,0.88)' : 'var(--muted)';
      nodesSvg += `
        <g class="kg-node" data-node-id="${n.id}" opacity="${op}" style="cursor:pointer;">
          <rect x="${p.x - p.w / 2}" y="${p.y - p.h / 2}" width="${p.w}" height="${p.h}" rx="11" fill="${fill}" stroke="${n.color}" stroke-width="${isSel ? 3 : 2}"/>
          <text x="${p.x}" y="${p.y - 6}" text-anchor="middle" fill="${titleCol}" font-size="12.5" font-weight="700">${escHtml(n.shortLabel)}</text>
          <text x="${p.x}" y="${p.y + 13}" text-anchor="middle" fill="${subCol}" font-size="10.5">已稳握 ${mastered}/${modQs.length} 大题</text>
        </g>`;
      return;
    }

    // Chapter node
    const chQs = state.data.textbookReviewBank.questions.filter((q) => q.chapterId === n.id);
    const chMastered = chQs.filter((q) => state.progress.reviewMastery[q.id] === 'mastered').length;
    const pct = chQs.length ? Math.round((chMastered / chQs.length) * 100) : 0;
    const shortTitle = n.title.length > 7 ? n.title.slice(0, 7) + '…' : n.title;
    const fill = isSel ? n.color : 'var(--graph-node-bg)';
    const txtColor = isSel ? '#fff' : 'var(--text)';
    const subColor = isSel ? 'rgba(255,255,255,0.86)' : 'var(--muted)';

    nodesSvg += `
      <g class="kg-node" data-node-id="${n.id}" opacity="${op}" style="cursor:pointer;">
        <rect x="${p.x - p.w / 2}" y="${p.y - p.h / 2}" width="${p.w}" height="${p.h}" rx="9" fill="${fill}" stroke="${isSel ? n.color : 'var(--border-strong)'}" stroke-width="${isSel ? 2.5 : 1.3}"/>
        <rect x="${p.x - p.w / 2}" y="${p.y + p.h / 2 - 4}" width="${(p.w * pct) / 100}" height="4" rx="2" fill="${isSel ? '#fde047' : n.color}" opacity="0.85"/>
        <text x="${p.x}" y="${p.y - 3}" text-anchor="middle" fill="${txtColor}" font-size="11.5" font-weight="700">${escHtml(n.label)}</text>
        <text x="${p.x}" y="${p.y + 12}" text-anchor="middle" fill="${subColor}" font-size="9.5">${escHtml(shortTitle)}</text>
      </g>`;
  });

  svg.innerHTML = `${defs}<g id="graphZoomLayer" transform="translate(${panX}, ${panY}) scale(${scale})">${edgesSvg}${nodesSvg}</g>`;

  // Node hover & click interactions
  const tooltip = $('graphTooltip');
  const viewport = $('graphViewport');
  const nodeMap = new Map(graph.nodes.map((n) => [n.id, n]));
  const edgeMap = new Map(graph.edges.map((e) => [e.id, e]));

  svg.querySelectorAll('.kg-node').forEach((el) => {
    const nid = el.getAttribute('data-node-id');
    const node = nodeMap.get(nid);
    el.addEventListener('click', (ev) => {
      ev.stopPropagation();
      selectedNodeId = nid;
      renderKnowledgeGraph();
      renderInspector(nid);
    });
    el.addEventListener('mouseenter', (ev) => {
      if (!node || !tooltip) return;
      const rect = viewport.getBoundingClientRect();
      tooltip.style.left = `${Math.min(rect.width - 290, Math.max(10, ev.clientX - rect.left + 14))}px`;
      tooltip.style.top = `${Math.min(rect.height - 120, Math.max(10, ev.clientY - rect.top + 12))}px`;
      if (node.type === 'chapter') {
        const chAtoms = state.data.textbookReviewBank.questions.filter((q) => q.chapterId === node.id && q.layer === 'atom');
        tooltip.innerHTML = `
          <strong>${escHtml(node.fullTitle)} <span class="muted">(${escHtml(node.pageRange)})</span></strong>
          ${chAtoms.length ? `<div class="tt-mnemonic">${chAtoms.map((a) => `🧱 ${escHtml(a.atomShortName)}：${escHtml(a.mnemonic || '')}`).join('<br/>')}</div>` : ''}
          <div class="muted">原子核 ${chAtoms.length} 核 · 共 ${node.essayCount} 道大题 · 选择 ${node.mcqCount} 题${node.isPastExam ? ' · 前年真题蓝本章' : ''}</div>
        `;
      } else if (node.type === 'module') {
        tooltip.innerHTML = `<strong>${escHtml(node.label)}</strong><div>${escHtml(node.coreLogic)}</div>`;
      } else {
        tooltip.innerHTML = `<strong>${escHtml(node.label)}</strong><div>${escHtml(node.subtitle)}</div>`;
      }
      tooltip.classList.remove('hidden');
    });
    el.addEventListener('mouseleave', () => tooltip?.classList.add('hidden'));
  });

  svg.querySelectorAll('.kg-edge').forEach((el) => {
    const eid = el.getAttribute('data-edge-id');
    const edge = edgeMap.get(eid);
    if (!edge?.bridgeId) return;
    el.addEventListener('click', (ev) => {
      ev.stopPropagation();
      activeBridgeId = activeBridgeId === edge.bridgeId ? 'ALL' : edge.bridgeId;
      $('graphBridgeSelect').value = activeBridgeId;
      renderKnowledgeGraph();
      renderBridgeInspector(edge.bridgeId);
    });
    el.addEventListener('mouseenter', (ev) => {
      const rect = viewport.getBoundingClientRect();
      tooltip.style.left = `${Math.min(rect.width - 290, Math.max(10, ev.clientX - rect.left + 14))}px`;
      tooltip.style.top = `${Math.min(rect.height - 110, Math.max(10, ev.clientY - rect.top + 12))}px`;
      tooltip.innerHTML = `<strong>[${escHtml(edge.label)}] ${escHtml(edge.bridgeTitle)}</strong><div>${escHtml(edge.explanation.slice(0, 95))}…</div>`;
      tooltip.classList.remove('hidden');
    });
    el.addEventListener('mouseleave', () => tooltip?.classList.add('hidden'));
  });

  renderLegend();
}

function renderLegend() {
  const box = $('graphLegend');
  if (!box) return;
  const rels = state.data.knowledgeGraph.relationTypes;
  box.innerHTML = `<span style="font-weight:700;">关系高亮：</span>` +
    `<span class="legend-item ${activeRelType === 'ALL' ? 'active' : ''}" data-rel="ALL">全部</span>` +
    rels.map((r) => `
      <span class="legend-item ${activeRelType === r.id ? 'active' : ''}" data-rel="${r.id}" title="${escHtml(r.desc)}">
        <span class="legend-dot" style="background:${r.color};"></span>${escHtml(r.label)}
      </span>
    `).join('');

  box.querySelectorAll('[data-rel]').forEach((item) => {
    item.addEventListener('click', () => {
      activeRelType = item.getAttribute('data-rel');
      activeBridgeId = 'ALL';
      $('graphBridgeSelect').value = 'ALL';
      renderKnowledgeGraph();
    });
  });
}

function renderBridgeInspector(bridgeId) {
  const panel = $('graphInspector');
  const b = state.data.macroArchitecture.bridges.find((x) => x.id === bridgeId);
  if (!b || !panel) return;
  const tocMap = new Map(state.data.syllabusToc.map((u) => [u.id, u]));
  const cids = [b.from, ...b.targets];
  const qs = state.data.textbookReviewBank.questions.filter((q) => cids.includes(q.chapterId) && q.tier === '核心必背').slice(0, 8);

  panel.innerHTML = `
    <div>
      <span class="pill" style="background:${b.color}20;color:${b.color};">${escHtml(b.relationLabel)}</span>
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
        ${qs.map((q) => `<button class="inspector-link-item" data-go-q="${q.id}"><strong>[${escHtml(q.chapterTitle)}]</strong> ${escHtml(q.question)}</button>`).join('')}
      </div>
    </div>
  `;
  panel.querySelectorAll('[data-go-ch]').forEach((btn) => btn.addEventListener('click', () => nav.jumpToChapterEssays(btn.dataset.goCh)));
  panel.querySelectorAll('[data-go-q]').forEach((btn) => btn.addEventListener('click', () => nav.jumpToEssay(btn.dataset.goQ)));
}

export function renderInspector(nodeId) {
  const panel = $('graphInspector');
  if (!panel) return;
  const node = state.data.knowledgeGraph.nodes.find((n) => n.id === nodeId);
  if (!node) return;
  const tocMap = new Map(state.data.syllabusToc.map((u) => [u.id, u]));

  if (node.type === 'root') {
    panel.innerHTML = `
      <div>
        <span class="pill pill-red">全书总纲</span>
        <h3 style="margin:6px 0 4px;font-size:15.5px;">${escHtml(node.label)}</h3>
        <p class="text-xs muted" style="margin:0;">2023年8月第1版教材 23.7 万字，通过「总(M1) → 魂(M2) → 体(M3) → 保(M4)」四层骨架串联全书 18 个核心单元与 69 道课后思考题。</p>
      </div>
      <div class="inspector-section">
        <div class="inspector-section-title"><span>四大板块速览</span></div>
        <div class="inspector-list">
          ${state.data.macroArchitecture.modules.map((m) => `
            <button class="inspector-link-item" data-focus-mod="${m.id}">
              <strong style="color:${m.color};">${escHtml(m.spineRole)}</strong>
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
    panel.innerHTML = `
      <div>
        <span class="pill" style="background:${node.color}20;color:${node.color};">${escHtml(node.shortLabel)}</span>
        <h3 style="margin:6px 0 4px;font-size:15.5px;">${escHtml(node.label)}</h3>
        <p class="text-xs" style="margin:0 0 6px;">${escHtml(node.coreLogic)}</p>
        <div class="text-xs" style="color:${node.color};font-weight:700;">🎯 ${escHtml(node.examFocus)}</div>
      </div>
      <div style="display:flex;gap:6px;">
        <button class="btn btn-xs btn-primary" id="insGoModEssays" style="flex:1;justify-content:center;">专攻本板块 ${modQs.length} 道大题（已稳握 ${mastered}）</button>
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
      state.essayMod = node.id;
      state.essayCh = 'ALL';
      nav.switchView('essays');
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

  // Chapter node inspector: Full 5-way penetration!
  const chQs = state.data.textbookReviewBank.questions.filter((q) => q.chapterId === node.id);
  const chConcepts = state.data.coreConcepts.filter((c) => c.primaryChapterId === node.id);
  const chBridges = state.data.macroArchitecture.bridges.filter((b) => b.from === node.id || b.targets.includes(node.id));

  panel.innerHTML = `
    <div>
      <div class="q-badges" style="margin-bottom:5px;">
        <span class="pill" style="background:${node.color}20;color:${node.color};">${escHtml(node.label)}</span>
        <span class="pill pill-gray">${escHtml(node.pageRange)}</span>
        ${node.isPastExam ? `<span class="pill pill-amber">前年真题蓝本章</span>` : ''}
      </div>
      <h3 style="margin:4px 0 6px;font-size:15.5px;">${escHtml(node.title)}</h3>
      <p class="text-xs muted" style="margin:0;">${escHtml(node.coreThesis)}</p>
    </div>

    <div style="display:flex;gap:6px;flex-wrap:wrap;">
      <button class="btn btn-xs btn-primary" id="insChEssays">背本章 ${chQs.length} 道大题</button>
      <button class="btn btn-xs btn-blue" id="insChMcqs">刷本章 ${node.mcqCount} 道选择</button>
      <button class="btn btn-xs btn-ghost" id="insChRead">读教材原文 →</button>
    </div>

    <div class="inspector-section">
      <div class="inspector-section-title"><span>🧱 本章底层必背原子核（先背透）</span><span>${chQs.filter((q) => q.layer === 'atom').length} 核</span></div>
      <div class="inspector-list">
        ${chQs.filter((q) => q.layer === 'atom').map((q) => {
          const st = state.progress.reviewMastery[q.id];
          const badge = st === 'mastered' ? '✓' : st === 'fuzzy' ? '△' : '🧱';
          return `<button class="inspector-link-item" style="border-left:3px solid var(--red);" data-go-q="${q.id}">${badge} <strong>${escHtml(q.atomShortName || q.question)}</strong> <span class="muted text-xs">(可拼${q.leverageCount || 0}题)</span></button>`;
        }).join('')}
      </div>
    </div>
    ${chQs.some((q) => q.layer === 'composite') ? `
      <div class="inspector-section">
        <div class="inspector-section-title"><span>🧩 本章上层拼装题（看配方推导）</span><span>${chQs.filter((q) => q.layer === 'composite').length} 题</span></div>
        <div class="inspector-list">
          ${chQs.filter((q) => q.layer === 'composite').map((q) => {
            const st = state.progress.reviewMastery[q.id];
            const badge = st === 'mastered' ? '✓' : '🧩';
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
          ${chBridges.map((b) => `<button class="inspector-link-item" data-hi-bridge="${b.id}" style="border-left:3px solid ${b.color};">${escHtml(b.title)}</button>`).join('')}
        </div>
      </div>
    ` : ''}
  `;

  $('insChEssays')?.addEventListener('click', () => nav.jumpToChapterEssays(node.id));
  $('insChMcqs')?.addEventListener('click', () => {
    state.mcqChapter = node.id;
    state.mcqMode = 'seq';
    state._mcqResetOnSwitch = true;
    nav.switchView('mcq');
  });
  $('insChRead')?.addEventListener('click', () => nav.openTextbook({
    chapterId: node.id,
    pageRef: node.pageRange,
    excerpt: node.coreThesis,
    sourceLabel: `${node.fullTitle} · 教材核心原文`,
  }));
  panel.querySelectorAll('[data-go-q]').forEach((b) => b.addEventListener('click', () => nav.jumpToEssay(b.dataset.goQ)));
  panel.querySelectorAll('[data-go-c]').forEach((b) => b.addEventListener('click', () => nav.jumpToConcept(b.dataset.goC)));
  panel.querySelectorAll('[data-hi-bridge]').forEach((b) => {
    b.addEventListener('click', () => {
      activeBridgeId = b.dataset.hiBridge;
      $('graphBridgeSelect').value = activeBridgeId;
      renderKnowledgeGraph();
      renderBridgeInspector(activeBridgeId);
    });
  });
}

function syncFocusTabs() {
  document.querySelectorAll('#graphFocusTabs .chip').forEach((b) => {
    b.classList.toggle('active', b.dataset.focus === focusModule);
  });
}

function bindGraphControlsOnce() {
  if (listenersBound) return;
  listenersBound = true;

  // Populate bridge dropdown
  const bSel = $('graphBridgeSelect');
  bSel.innerHTML = `<option value="ALL">高亮跨章知识桥：全部显示</option>`;
  state.data.macroArchitecture.bridges.forEach((b) => {
    const opt = document.createElement('option');
    opt.value = b.id;
    opt.textContent = `[${b.relationLabel}] ${b.title}`;
    bSel.appendChild(opt);
  });
  bSel.addEventListener('change', () => {
    activeBridgeId = bSel.value;
    activeRelType = 'ALL';
    renderKnowledgeGraph();
    if (activeBridgeId !== 'ALL') renderBridgeInspector(activeBridgeId);
  });

  document.querySelectorAll('#graphLayoutTabs .chip').forEach((b) => {
    b.addEventListener('click', () => {
      graphLayout = b.dataset.layout;
      document.querySelectorAll('#graphLayoutTabs .chip').forEach((x) => x.classList.toggle('active', x === b));
      resetView();
      renderKnowledgeGraph();
      if (graphLayout === 'atoms') renderAtomInspector(selectedAtomId);
      else renderInspector(selectedNodeId);
    });
  });

  document.querySelectorAll('#graphFocusTabs .chip').forEach((b) => {
    b.addEventListener('click', () => {
      focusModule = b.dataset.focus;
      activeBridgeId = 'ALL';
      activeRelType = 'ALL';
      $('graphBridgeSelect').value = 'ALL';
      syncFocusTabs();
      if (focusModule !== 'ALL') selectedNodeId = focusModule;
      else selectedNodeId = 'ROOT';
      renderKnowledgeGraph();
      renderInspector(selectedNodeId);
    });
  });

  // Pan & Zoom handlers
  const vp = $('graphViewport');
  vp.addEventListener('wheel', (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 1.12 : 0.89;
    scale = Math.min(2.6, Math.max(0.55, scale * delta));
    applyTransform();
  }, { passive: false });

  vp.addEventListener('mousedown', (e) => {
    if (e.target.closest('button')) return;
    isDragging = true;
    dragStartX = e.clientX - panX;
    dragStartY = e.clientY - panY;
  });
  window.addEventListener('mousemove', (e) => {
    if (!isDragging) return;
    panX = e.clientX - dragStartX;
    panY = e.clientY - dragStartY;
    applyTransform();
  });
  window.addEventListener('mouseup', () => { isDragging = false; });

  $('btnZoomIn').addEventListener('click', () => { scale = Math.min(2.6, scale * 1.18); applyTransform(); });
  $('btnZoomOut').addEventListener('click', () => { scale = Math.max(0.55, scale * 0.84); applyTransform(); });
  $('btnZoomReset').addEventListener('click', resetView);
  $('btnGraphFullscreen')?.addEventListener('click', toggleGraphFullscreen);
  $('btnGraphFullscreenFloat')?.addEventListener('click', toggleGraphFullscreen);
  $('btnToggleInspector')?.addEventListener('click', () => {
    inspectorCollapsed = !inspectorCollapsed;
    $('graphShell')?.classList.toggle('inspector-collapsed', inspectorCollapsed);
  });
  $('btnGraphHeatmap')?.addEventListener('click', (e) => {
    heatmapMode = !heatmapMode;
    e.currentTarget.classList.toggle('btn-primary', heatmapMode);
    e.currentTarget.classList.toggle('btn-ghost', !heatmapMode);
    renderKnowledgeGraph();
  });
  $('graphSearchInput')?.addEventListener('input', (e) => {
    graphSearchQuery = e.target.value.trim();
    renderKnowledgeGraph();
  });
}

export function renderArchitecture() {
  bindGraphControlsOnce();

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
  let mcqRight = 0;
  for (const [idStr, ans] of Object.entries(answered)) {
    const q = state.data.mcqBank.questions.find((x) => x.id === Number(idStr));
    if (q && q.answer === ans) mcqRight++;
  }
  const mcqAcc = mcqDone ? Math.round((mcqRight / mcqDone) * 100) : 0;

  const drills = state.data.examDrills.drills || [];
  const drillHist = state.progress.drillHistory || {};
  const drillIdsDone = Object.keys(drillHist);
  const drillAvg = drillIdsDone.length
    ? Math.round(drillIdsDone.reduce((s, id) => s + (drillHist[id].bestScore || 0), 0) / drillIdsDone.length)
    : 0;

  // Readiness: 50% Essay + 20% Exam Drills + 20% 151 MCQ + 10% 3-Day Tasks (matches 80% essay/system / 20% MCQ!)
  const tasksDone = SPRINT_TASKS.filter((t) => state.progress.sprintTasks[t.id]).length;
  const essayScore = ((coreMastered + coreFuzzy * 0.4) / coreQs.length) * 35 + (allMastered / allQs.length) * 15;
  const drillScore = (drillIdsDone.length / drills.length) * 20;
  const mcqScore = (mcqRight / state.data.mcqBank.totalQuestions) * 20;
  const taskScore = (tasksDone / SPRINT_TASKS.length) * 10;
  const readiness = Math.min(100, Math.round(essayScore + drillScore + mcqScore + taskScore));

  $('dashReadiness').textContent = `${readiness}%`;
  $('dashReadinessBar').style.width = `${readiness}%`;
  $('kpiCoreMastered').textContent = coreMastered;
  if ($('kpiUnlockedComp')) $('kpiUnlockedComp').textContent = unlockedComps;
  $('kpiAllMastered').textContent = allMastered;
  $('kpiDrillDone').textContent = drillIdsDone.length;
  $('kpiDrillAvg').textContent = drillIdsDone.length ? `${drillAvg}%` : '--';
  $('kpiRound').textContent = state.progress.mcq.round || 1;
  $('kpiMcqDone').textContent = mcqDone;
  $('kpiMcqAcc').textContent = mcqDone ? `${mcqAcc}%` : '--';
  $('kpiWrong').textContent = (state.progress.mcq.wrongIds || []).length;

  const smartBtn = $('btnSmartGo');
  if (coreMastered < coreQs.length) {
    $('dashNextAction').textContent = `先攻底层原子核（29核覆盖全书18单元）：还剩 ${coreQs.length - coreMastered} 核待稳握，背透它们就能自动解锁全部 40 道上层拼装题！`;
    smartBtn.textContent = '专攻 29 道底层原子核 →';
    smartBtn.onclick = () => {
      state.essayMod = 'ALL';
      state.essayCh = 'ALL';
      state.essayTier = 'ALL';
      state.essayLayer = 'atom';
      state.focusMode = true;
      nav.switchView('essays');
    };
  } else if (drillIdsDone.length < drills.length) {
    $('dashNextAction').textContent = `36道核心必背已全部稳握！建议完成剩余 ${drills.length - drillIdsDone.length} 套跨章实战演练，强化审题与采分点组装。`;
    smartBtn.textContent = '去跨章实战演练 →';
    smartBtn.onclick = () => nav.switchView('drill');
  } else {
    $('dashNextAction').textContent = `大题与实战演练已全面达成！建议用 151 题乱序模拟冲刺 98%+ 并复盘全书图谱。`;
    smartBtn.textContent = '151题乱序冲刺 →';
    smartBtn.onclick = () => { state.mcqMode = 'shuffle'; nav.switchView('mcq'); };
  }

  // Render 4-Step Guided Learning Journey Bar (from Sprint Start -> Exam Hall)
  const jBar = $('learningJourneyBar');
  if (jBar) {
    const step1Done = Boolean(state.progress.sprintTasks['d1_map']);
    const step2Done = coreMastered >= coreQs.length;
    const step3Done = drillIdsDone.length >= drills.length;
    const step4Done = mcqDone >= state.data.mcqBank.totalQuestions && mcqAcc >= 90;

    const steps = [
      {
        num: 'STEP 1 · 搭骨架',
        title: '全屏看透 29 核大网',
        sub: '先建立总→魂→体→保全局坐标',
        done: step1Done,
        current: !step1Done,
        onClick: () => {
          graphLayout = 'atoms';
          document.querySelectorAll('#graphLayoutTabs .chip').forEach((x) => x.classList.toggle('active', x.dataset.layout === 'atoms'));
          if (!isGraphFullscreen) toggleGraphFullscreen();
          renderAtomInspector(selectedAtomId);
        },
      },
      {
        num: `STEP 2 · 啃核 (${coreMastered}/${coreQs.length})`,
        title: '专注攻克 29 底层原子核',
        sub: '背透原装积木，解锁 40 拼装题',
        done: step2Done,
        current: step1Done && !step2Done,
        onClick: () => {
          state.essayMod = 'ALL'; state.essayCh = 'ALL'; state.essayTier = 'ALL'; state.essayLayer = 'atom'; state.focusMode = true;
          nav.switchView('essays');
        },
      },
      {
        num: `STEP 3 · 拼装 (${drillIdsDone.length}/${drills.length})`,
        title: '40 衍生配方 + 10 套实战',
        sub: '训练考场审题拆解与跨章组装',
        done: step3Done,
        current: step2Done && !step3Done,
        onClick: () => nav.switchView('drill'),
      },
      {
        num: `STEP 4 · 上考场 (${mcqDone}/151)`,
        title: '151 选择速刷 + 33 概念',
        sub: '乱序 95%+ 冲刺，考前清零错题',
        done: step4Done,
        current: step3Done && !step4Done,
        onClick: () => nav.switchView('mcq'),
      },
    ];
    jBar.innerHTML = steps.map((s, i) => `
      <button class="journey-step ${s.done ? 'done' : s.current ? 'current' : ''}" data-jstep="${i}">
        <div class="journey-step-num"><span>${escHtml(s.num)}</span><span>${s.done ? '✓ 完成' : s.current ? '● 进行中' : '→'}</span></div>
        <div class="journey-step-title">${escHtml(s.title)}</div>
        <div class="journey-step-sub">${escHtml(s.sub)}</div>
      </button>
    `).join('');
    jBar.querySelectorAll('[data-jstep]').forEach((b) => {
      b.addEventListener('click', () => steps[Number(b.dataset.jstep)].onClick());
    });
  }

  // Executable 3-Day sprint checklist
  const cl = $('sprintChecklist');
  cl.innerHTML = '';
  const days = [...new Set(SPRINT_TASKS.map((t) => t.day))];
  const runTaskAction = (act) => {
    if (!act) return;
    if (act.type === 'graph_atoms_fs') {
      graphLayout = 'atoms';
      document.querySelectorAll('#graphLayoutTabs .chip').forEach((x) => x.classList.toggle('active', x.dataset.layout === 'atoms'));
      if (!isGraphFullscreen) toggleGraphFullscreen();
      renderAtomInspector(selectedAtomId);
    } else if (act.type === 'essays') {
      state.essayMod = act.mod || 'ALL';
      state.essayCh = 'ALL';
      state.essayTier = 'ALL';
      state.essayLayer = act.layer || 'ALL';
      if (act.focus != null) state.focusMode = act.focus;
      if (act.level != null) state.recallLevel = act.level;
      nav.switchView('essays');
    } else if (act.type === 'mcq') {
      state.mcqMode = act.mode || 'seq';
      state.mcqChapter = 'all';
      state._mcqResetOnSwitch = true;
      nav.switchView('mcq');
    } else if (act.type === 'drill') {
      nav.switchView('drill');
    } else if (act.type === 'concepts') {
      nav.switchView('concepts');
    }
  };
  days.forEach((d) => {
    const col = document.createElement('div');
    col.className = 'day-col';
    col.innerHTML = `<div class="day-group-title">${d}</div>`;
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
        state.progress.sprintTasks[t.id] = e.target.checked;
        saveProgress();
        renderArchitecture();
      });
      wrap.querySelector('button')?.addEventListener('click', () => runTaskAction(t.action));
      col.appendChild(wrap);
    });
    cl.appendChild(col);
  });

  renderKnowledgeGraph();
  renderInspector(selectedNodeId);

  // 6 Knowledge Bridges
  const tocMap = new Map(state.data.syllabusToc.map((u) => [u.id, u]));
  const bList = $('bridgesList');
  bList.innerHTML = '';
  state.data.macroArchitecture.bridges.forEach((b) => {
    const card = document.createElement('div');
    card.className = 'bridge-card';
    card.style.borderLeftColor = b.color;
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
      activeBridgeId = b.id;
      activeRelType = 'ALL';
      $('graphBridgeSelect').value = b.id;
      renderKnowledgeGraph();
      renderBridgeInspector(b.id);
      $('graphViewport').scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
    card.querySelectorAll('[data-cid]').forEach((btn) => {
      btn.addEventListener('click', () => nav.jumpToChapterEssays(btn.dataset.cid));
    });
    bList.appendChild(card);
  });

  // Past exam anatomy
  const pe = state.data.pastExam;
  const ins = state.data.macroArchitecture.examInsight;
  $('pastExamInsight').innerHTML = `
    <p class="muted text-xs" style="margin:0 0 10px;">${escHtml(pe.note || '')}</p>
    <ul style="margin:0 0 12px;padding-left:18px;font-size:13px;color:var(--text-secondary);">
      ${ins.keyTakeaways.map((k) => `<li style="margin-bottom:5px;">${escHtml(k)}</li>`).join('')}
    </ul>
    ${pe.items.map((it) => `
      <div class="past-item">
        <div class="q-badges" style="margin-bottom:4px;">
          <span class="pill pill-red">${escHtml(it.type)}</span>
          <button class="ch-link-pill" data-past-ch="${it.chapterId}">${escHtml(tocMap.get(it.chapterId)?.label || it.chapterId)}大题 →</button>
        </div>
        <div style="font-weight:600;font-size:13.5px;">${escHtml(it.title)}</div>
        <div class="muted text-xs">${escHtml(it.note)}</div>
      </div>
    `).join('')}
  `;
  $('pastExamInsight').querySelectorAll('[data-past-ch]').forEach((btn) => {
    btn.addEventListener('click', () => nav.jumpToChapterEssays(btn.dataset.pastCh));
  });
}
