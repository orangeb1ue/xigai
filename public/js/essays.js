import { $, escHtml, state, saveProgress, showToast, nav, MOD_COLORS } from './state.js';

function wrapLines(text, maxChars) {
  const s = String(text || '');
  if (s.length <= maxChars) return [s];
  const mid = Math.ceil(s.length / 2);
  return [s.slice(0, mid), s.slice(mid)];
}

export function renderQuestionMindMapSvg(mm, accentColor, skeletonOnly = false) {
  const branches = mm?.branches || [];
  const W = 880;
  const branchHeights = branches.map((b) => (skeletonOnly ? 44 : Math.max(54, b.items.length * 22 + 16)));
  const gap = 12;
  const totalH = branchHeights.reduce((a, b) => a + b, 0) + gap * Math.max(0, branches.length - 1) + 24;
  const rootLines = wrapLines(mm?.root || '', 11);
  const rootX = 14, rootW = 198, rootH = rootLines.length > 1 ? 62 : 52, rootY = (totalH - rootH) / 2;
  const bX = 265, bW = 175;
  const leafX = 485, leafW = 380;

  let svg = `<svg viewBox="0 0 ${W} ${totalH}" width="100%" style="min-width:620px;height:auto;display:block;">`;

  // Root node (no truncation!)
  svg += `<rect x="${rootX}" y="${rootY}" width="${rootW}" height="${rootH}" rx="11" fill="var(--graph-root-bg)"/>`;
  if (rootLines.length === 1) {
    svg += `<text x="${rootX + rootW / 2}" y="${rootY + 31}" text-anchor="middle" fill="#fff" font-size="12.5" font-weight="700">${escHtml(rootLines[0])}</text>`;
  } else {
    svg += `<text x="${rootX + rootW / 2}" y="${rootY + 25}" text-anchor="middle" fill="#fff" font-size="12" font-weight="700">${escHtml(rootLines[0])}</text>`;
    svg += `<text x="${rootX + rootW / 2}" y="${rootY + 44}" text-anchor="middle" fill="#e2e8f0" font-size="12" font-weight="700">${escHtml(rootLines[1])}</text>`;
  }

  let curY = 12;
  branches.forEach((b, i) => {
    const bh = branchHeights[i];
    const midY = curY + bh / 2;
    const x1 = rootX + rootW, y1 = rootY + rootH / 2;
    const cx = (x1 + bX) / 2;
    svg += `<path d="M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${midY}, ${bX} ${midY}" fill="none" stroke="${accentColor}" stroke-width="2" opacity="0.72"/>`;

    svg += `
      <rect x="${bX}" y="${midY - 19}" width="${bW}" height="38" rx="9" fill="${accentColor}1c" stroke="${accentColor}" stroke-width="1.5"/>
      <text x="${bX + bW / 2}" y="${midY + 5}" text-anchor="middle" fill="${accentColor}" font-size="12" font-weight="700">${escHtml(b.label)}</text>
    `;

    svg += `<line x1="${bX + bW}" y1="${midY}" x2="${leafX}" y2="${midY}" stroke="${accentColor}" stroke-width="1.5" opacity="0.5"/>`;

    if (skeletonOnly) {
      svg += `
        <rect x="${leafX}" y="${curY + 4}" width="${leafW}" height="${bh - 8}" rx="8" fill="var(--card)" stroke="var(--border-strong)" stroke-dasharray="4,3" stroke-width="1.2"/>
        <text x="${leafX + 14}" y="${midY + 4}" fill="var(--muted)" font-size="11.5">🧠 先口述本分支 ${b.items.length} 个采分要点，再切换二级/三级核对…</text>
      `;
    } else {
      svg += `<rect x="${leafX}" y="${curY}" width="${leafW}" height="${bh}" rx="9" fill="var(--card)" stroke="var(--border)" stroke-width="1.2"/>`;
      b.items.forEach((item, j) => {
        const ty = curY + 21 + j * 21;
        svg += `<text x="${leafX + 12}" y="${ty}" fill="var(--text)" font-size="12">• ${escHtml(item)}</text>`;
      });
    }

    curY += bh + gap;
  });

  svg += `</svg>`;
  return svg;
}

function formatClozeText(raw, masked) {
  return escHtml(raw).replace(/\{\{(.+?)\}\}/g, (_, kw) => {
    const cls = masked ? 'cloze masked' : 'cloze revealed';
    return `<span class="${cls}" title="点击切换核对">${kw}</span>`;
  });
}

export function getFilteredEssays() {
  let list = state.data.textbookReviewBank.questions.slice();
  if (state.essayMod !== 'ALL') list = list.filter((q) => q.moduleId === state.essayMod);
  if (state.essayCh !== 'ALL') list = list.filter((q) => q.chapterId === state.essayCh);
  if (state.essayLayer && state.essayLayer !== 'ALL') list = list.filter((q) => q.layer === state.essayLayer);
  if (state.essayTier === 'PRIORITY') {
    list = list.filter((q) => state.progress.reviewMastery[q.id] !== 'mastered');
    // Sort fuzzy & 核心必背 first
    const rank = (q) => {
      const st = state.progress.reviewMastery[q.id] || 'unstarted';
      const tierW = q.tier === '核心必背' ? 0 : q.tier === '高频重点' ? 1 : 2;
      const stW = st === 'fuzzy' ? 0 : 1;
      return tierW * 2 + stW;
    };
    list.sort((a, b) => rank(a) - rank(b));
  } else if (state.essayTier !== 'ALL') {
    list = list.filter((q) => q.tier === state.essayTier);
  }
  if (state.essayQuery) {
    const kw = state.essayQuery;
    list = list.filter((q) => (q.question + q.chapterTitle + (q.mnemonic || '') + q.answerPoints.join('')).includes(kw));
  }
  return list;
}

function buildEssayCard(q) {
  const status = state.progress.reviewMastery[q.id] || 'unstarted';
  const meta = (state.progress.reviewMeta || {})[q.id];
  const color = MOD_COLORS[q.moduleId] || '#1d4ed8';
  const tierPill = q.tier === '核心必背' ? 'pill-red' : q.tier === '高频重点' ? 'pill-amber' : 'pill-gray';

  const links = state.data.crossLinks || {};
  const relQs = (links.questionToRelatedQuestions || {})[q.id] || [];
  const relConceptIds = (links.questionToConcepts || {})[q.id] || [];
  const relMcqIds = (links.questionToMcqs || {})[q.id] || [];
  const conceptMap = new Map(state.data.coreConcepts.map((c) => [c.conceptId, c]));

  const level = state.recallLevel; // 1 | 2 | 3
  const isLevel1 = level === 1;
  const isMasked = level === 2;

  const card = document.createElement('div');
  card.className = 'essay-card';
  card.dataset.qid = q.id;
  if (state.essayTargetId === q.id) card.classList.add('highlight-pulse');

  card.innerHTML = `
    <div class="essay-head">
      <div>
        <div class="q-badges">
          ${q.layer === 'atom'
            ? `<span class="pill pill-atom">🧱 底层必背原子核 · 可拼 ${q.leverageCount || 0} 题</span>`
            : `<span class="pill pill-comp">🧩 上层拼装题（${(q.assemblyFormula?.atoms || []).length}核组合）</span>`}
          <span class="pill ${tierPill}">${escHtml(q.tier)}</span>
          <span class="pill pill-blue">${escHtml(q.chapterTitle)}</span>
          <span class="pill pill-gray">${escHtml(q.examType)}</span>
          ${meta?.count ? `<span class="pill pill-green">已复盘 ${meta.count} 次</span>` : ''}
        </div>
        <h3 class="essay-title">${escHtml(q.question)}</h3>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;">
        <button class="btn btn-xs btn-ghost btn-reveal-card">${isLevel1 ? '揭晓完整答案' : '显隐本题挖空'}</button>
      </div>
    </div>

    ${q.layer === 'composite' && q.assemblyFormula ? `
      <div class="formula-box">
        <div class="formula-head">
          <span>🧩 考场拼装配方（点击任意积木原地展开其骨架口诀，无需跳页）</span>
          <span class="text-xs muted">悬浮速览 · 点击原地展开</span>
        </div>
        <div class="formula-chain">
          ${q.assemblyFormula.atoms.map((a, idx) => {
            const mastered = state.progress.reviewMastery[a.id] === 'mastered';
            const atomObj = state.data.textbookReviewBank.questions.find((x) => x.id === a.id);
            return `${idx > 0 ? '<span class="formula-plus">+</span>' : ''}<button class="formula-brick ${mastered ? 'mastered' : ''}" data-peek-atom="${a.id}" title="口诀：${escHtml(atomObj?.mnemonic || a.short)}">${mastered ? '✓ ' : '🧱 '}${escHtml(a.chapterTitle)} · ${escHtml(a.short)} ▾</button>`;
          }).join('')}
        </div>
        <div class="inline-atom-peek hidden"></div>
        <div class="formula-hook"><strong>🔧 现实行动抓手 / 延伸：</strong>${escHtml(q.assemblyFormula.actionHook)}</div>
      </div>
    ` : ''}

    ${q.layer === 'atom' && q.unlocks?.length ? `
      <div class="leverage-box">
        <div style="font-weight:700;color:var(--red);margin-bottom:5px;">🧱 底层核心定位：${escHtml(q.atomRole || '')}（背透这 1 核，可直接拼装以下 ${q.unlocks.length} 道衍生大题）</div>
        <div style="display:flex;flex-wrap:wrap;gap:5px;">
          ${q.unlocks.map((u) => `<button class="ch-link-pill" data-jump-q="${u.id}" title="${escHtml(u.question)}">🧩 ${escHtml(u.chapterTitle)} · ${escHtml(u.question.slice(0, 14))}…</button>`).join('')}
        </div>
      </div>
    ` : ''}

    <div class="mnemonic-banner">
      <div><strong>🔑 一级答题骨架口诀：</strong>${escHtml(q.mnemonic || '按思维导图主干展开')}</div>
      <span class="text-xs muted">回忆强度：${level === 1 ? '① 骨架盲背' : level === 2 ? '② 关键词挖空' : '③ 完整踩分句'}</span>
    </div>

    ${state.showMindMap ? `<div class="q-mindmap-box">${renderQuestionMindMapSvg(q.mindMap, color, isLevel1)}</div>` : ''}

    <div class="essay-answer-region">
      ${isLevel1 ? `
        <div class="level1-blind-box">
          <p style="margin:0 0 10px;font-weight:600;">🧠 一级盲背自测：请先看着上方「骨架口诀」口述 30 秒答题提纲</p>
          <button class="btn btn-xs btn-primary btn-peek-l1">揭晓采分句核对（快捷键 Space）</button>
        </div>
      ` : `
        <ul class="essay-points">
          ${q.answerPoints.map((pt) => `<li>${formatClozeText(pt, isMasked)}</li>`).join('')}
        </ul>
      `}
    </div>

    <div class="cross-penetration">
      ${relQs.length ? `
        <div class="cross-row">
          <span class="cross-label">🔗 同链跨章题</span>
          ${relQs.map((rq) => `<button class="ch-link-pill" data-jump-q="${rq.id}" title="${escHtml(rq.reason + '：' + rq.question)}">${escHtml(rq.chapterTitle)} · ${escHtml(rq.question.slice(0, 14))}…</button>`).join('')}
        </div>
      ` : ''}
      ${relConceptIds.length ? `
        <div class="cross-row">
          <span class="cross-label">🧩 关联概念</span>
          ${relConceptIds.map((cid) => {
            const c = conceptMap.get(cid);
            return c ? `<button class="ch-link-pill" data-jump-c="${escHtml(c.name)}">${escHtml(c.name)}</button>` : '';
          }).join('')}
        </div>
      ` : ''}
      ${relMcqIds.length ? `
        <div class="cross-row">
          <span class="cross-label">🎯 关联选择</span>
          ${relMcqIds.map((mid) => `<button class="ch-link-pill" data-jump-mcq="${mid}">必考题 #${mid}</button>`).join('')}
        </div>
      ` : ''}
    </div>

    ${q.textbookEvidence?.length ? `
      <details class="evidence-details">
        <summary>📖 教材原文依据（${q.textbookEvidence.map((e) => e.pageRef).join(' / ')}）</summary>
        ${q.textbookEvidence.map((e, idx) => `
          <div class="evidence-item">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:4px;">
              <span style="font-weight:600;">${escHtml(e.breadcrumb)} · ${escHtml(e.pageRef)}</span>
              <button class="page-ref-btn" data-ev-idx="${idx}">📖 右侧展开大段原文并高亮</button>
            </div>
            <div>${escHtml(e.excerpt)}</div>
          </div>
        `).join('')}
      </details>
    ` : ''}

    <div class="mastery-bar">
      <span class="muted text-xs">掌握度打卡：</span>
      <button class="btn btn-xs ${status === 'unstarted' ? 'btn-dark' : 'btn-ghost'}" data-st="unstarted">未背 (J)</button>
      <button class="btn btn-xs ${status === 'fuzzy' ? 'btn-amber' : 'btn-ghost'}" data-st="fuzzy">模糊 (K)</button>
      <button class="btn btn-xs ${status === 'mastered' ? 'btn-green' : 'btn-ghost'}" data-st="mastered">✓ 已稳握 (L)</button>
      <button class="btn btn-xs btn-ghost btn-read-ch" style="margin-left:auto;">📖 右侧对照教材原文</button>
    </div>
  `;

  // Bind cloze toggles
  const bindClozes = (root) => {
    root.querySelectorAll('.cloze').forEach((sp) => {
      sp.addEventListener('click', () => {
        sp.classList.toggle('masked');
        sp.classList.toggle('revealed');
      });
    });
  };
  bindClozes(card);

  // Reveal button (works for both Level 1 blind box and Level 2 cloze)
  const revealAllInCard = () => {
    const region = card.querySelector('.essay-answer-region');
    if (card.querySelector('.level1-blind-box')) {
      region.innerHTML = `<ul class="essay-points">${q.answerPoints.map((pt) => `<li>${formatClozeText(pt, false)}</li>`).join('')}</ul>`;
      const mmBox = card.querySelector('.q-mindmap-box');
      if (mmBox) mmBox.innerHTML = renderQuestionMindMapSvg(q.mindMap, color, false);
      bindClozes(region);
      return;
    }
    const clozes = [...card.querySelectorAll('.cloze')];
    const anyMasked = clozes.some((c) => c.classList.contains('masked'));
    clozes.forEach((c) => {
      c.classList.toggle('masked', !anyMasked);
      c.classList.toggle('revealed', anyMasked);
    });
  };

  card.querySelector('.btn-reveal-card').addEventListener('click', revealAllInCard);
  card.querySelector('.btn-peek-l1')?.addEventListener('click', revealAllInCard);
  card._revealAll = revealAllInCard;

  // Mastery status
  card.querySelectorAll('[data-st]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const st = btn.dataset.st;
      state.progress.reviewMastery[q.id] = st;
      state.progress.reviewMeta = state.progress.reviewMeta || {};
      const prev = state.progress.reviewMeta[q.id] || { count: 0 };
      state.progress.reviewMeta[q.id] = { count: prev.count + 1, lastReviewedAt: new Date().toISOString() };
      saveProgress();
      showToast(`已打卡：${st === 'mastered' ? '✓ 已稳握' : st === 'fuzzy' ? '△ 模糊（优先复习）' : '○ 未背'}`);
      renderEssays();
    });
  });

  // Zero-jump inline Atom skeleton preview inside Composite Formula Box!
  const peekBox = card.querySelector('.inline-atom-peek');
  card.querySelectorAll('[data-peek-atom]').forEach((b) => {
    b.addEventListener('click', () => {
      const aid = b.dataset.peekAtom;
      if (!peekBox) return;
      if (!peekBox.classList.contains('hidden') && peekBox.dataset.cur === aid) {
        peekBox.classList.add('hidden');
        peekBox.dataset.cur = '';
        return;
      }
      const atomQ = state.data.textbookReviewBank.questions.find((x) => x.id === aid);
      if (!atomQ) return;
      peekBox.dataset.cur = aid;
      peekBox.classList.remove('hidden');
      peekBox.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:5px;">
          <strong>🧱 ${escHtml(atomQ.chapterTitle)} · ${escHtml(atomQ.atomShortName || atomQ.question)}</strong>
          <div style="display:flex;gap:5px;">
            <button class="btn btn-xs btn-ghost" data-peek-go="${aid}">完整跳转 ↗</button>
            <button class="btn btn-xs btn-ghost" data-peek-close>✕</button>
          </div>
        </div>
        <div style="color:var(--amber);font-weight:700;margin-bottom:4px;">🔑 口诀：${escHtml(atomQ.mnemonic || '')}</div>
        <ul style="margin:0;padding-left:16px;display:flex;flex-direction:column;gap:3px;color:var(--text-secondary);">
          ${(atomQ.mindMap?.branches || []).map((br) => `<li><strong>${escHtml(br.label)}：</strong>${escHtml((br.items || []).join('；'))}</li>`).join('')}
        </ul>
      `;
      peekBox.querySelector('[data-peek-go]')?.addEventListener('click', () => nav.jumpToEssay(aid));
      peekBox.querySelector('[data-peek-close]')?.addEventListener('click', () => { peekBox.classList.add('hidden'); peekBox.dataset.cur = ''; });
    });
  });

  // 5-way bidirectional jumps
  card.querySelectorAll('[data-jump-q]').forEach((b) => b.addEventListener('click', () => nav.jumpToEssay(b.dataset.jumpQ)));
  card.querySelectorAll('[data-jump-c]').forEach((b) => b.addEventListener('click', () => nav.jumpToConcept(b.dataset.jumpC)));
  card.querySelectorAll('[data-jump-mcq]').forEach((b) => b.addEventListener('click', () => nav.jumpToMcq(Number(b.dataset.jumpMcq))));
  card.querySelectorAll('[data-ev-idx]').forEach((b) => {
    b.addEventListener('click', () => {
      const ev = (q.textbookEvidence || [])[Number(b.dataset.evIdx)];
      if (!ev) return;
      const clozeKws = [];
      q.answerPoints.forEach((p) => { for (const m of p.matchAll(/\{\{(.+?)\}\}/g)) clozeKws.push(m[1]); });
      nav.openTextbook({
        chunkId: ev.chunkId,
        chapterId: q.chapterId,
        pageRef: ev.pageRef,
        excerpt: ev.excerpt,
        keywords: clozeKws.slice(0, 6),
        sourceLabel: `${q.chapterTitle}大题 · 教材原文依据`,
      });
    });
  });
  card.querySelector('.btn-read-ch').addEventListener('click', () => {
    const firstEv = (q.textbookEvidence || [])[0];
    const clozeKws = [];
    q.answerPoints.forEach((p) => { for (const m of p.matchAll(/\{\{(.+?)\}\}/g)) clozeKws.push(m[1]); });
    nav.openTextbook({
      chunkId: firstEv?.chunkId,
      chapterId: q.chapterId,
      pageRef: firstEv?.pageRef || '',
      excerpt: firstEv?.excerpt || '',
      keywords: clozeKws.slice(0, 6),
      sourceLabel: `${q.chapterTitle} · 教材原文对照`,
    });
  });

  return card;
}

export function renderEssays() {
  document.querySelectorAll('#essayModuleTabs .chip').forEach((b) => b.classList.toggle('active', b.dataset.mod === state.essayMod));
  document.querySelectorAll('#essayLayerGroup .recall-btn').forEach((b) => b.classList.toggle('active', b.dataset.layer === state.essayLayer));
  document.querySelectorAll('#recallLevelGroup .recall-btn').forEach((b) => b.classList.toggle('active', Number(b.dataset.level) === state.recallLevel));
  if ($('essayChapterSelect')) $('essayChapterSelect').value = state.essayCh;
  if ($('essayTierSelect')) $('essayTierSelect').value = state.essayTier;
  if ($('chkFocusMode')) $('chkFocusMode').checked = state.focusMode;

  const list = getFilteredEssays();
  $('essayFilterCount').textContent = `当前显示 ${list.length} / 69 道大题`;

  const box = $('essayList');
  const focusBar = $('focusNavBar');
  box.innerHTML = '';
  box.classList.toggle('focus-mode', state.focusMode);

  if (!list.length) {
    focusBar.classList.add('hidden');
    box.innerHTML = `<div class="card empty-box"><div class="empty-emoji">🎉</div><h3>当前筛选下没有待攻克的大题</h3><p class="muted">切换筛选条件或全部板块继续冲刺。</p></div>`;
    return;
  }

  // If a specific target question was requested, focus on it
  if (state.essayTargetId) {
    const idx = list.findIndex((x) => x.id === state.essayTargetId);
    if (idx >= 0) state.focusCursor = idx;
  }

  if (state.focusMode) {
    state.focusCursor = Math.max(0, Math.min(state.focusCursor, list.length - 1));
    const q = list[state.focusCursor];
    focusBar.classList.remove('hidden');
    focusBar.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <span class="pill pill-red">🧘 专注单题模式</span>
        <strong>第 ${state.focusCursor + 1} / ${list.length} 题</strong>
        <span class="muted text-xs hide-sm">快捷键：1/2/3 切回忆等级 · Space 揭晓 · J/K/L 打卡 · ←/→ 切题</span>
      </div>
      <div style="display:flex;gap:6px;">
        <button class="btn btn-xs btn-ghost" id="btnFocusPrev" ${state.focusCursor <= 0 ? 'disabled' : ''}>← 上一题</button>
        <button class="btn btn-xs btn-dark" id="btnFocusNext" ${state.focusCursor >= list.length - 1 ? 'disabled' : ''}>下一题 →</button>
      </div>
    `;
    $('btnFocusPrev').addEventListener('click', () => { state.focusCursor--; state.essayTargetId = null; renderEssays(); });
    $('btnFocusNext').addEventListener('click', () => { state.focusCursor++; state.essayTargetId = null; renderEssays(); });
    box.appendChild(buildEssayCard(q));
  } else {
    focusBar.classList.add('hidden');
    list.forEach((q) => box.appendChild(buildEssayCard(q)));
    if (state.essayTargetId) {
      const targetEl = box.querySelector(`[data-qid="${state.essayTargetId}"]`);
      if (targetEl) {
        setTimeout(() => targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60);
      }
      state.essayTargetId = null;
    }
  }
}

export function handleEssayKeydown(e) {
  if (state.currentView !== 'essays') return;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;

  if (['1', '2', '3'].includes(e.key)) {
    state.recallLevel = Number(e.key);
    state.progress.preferences = state.progress.preferences || {};
    state.progress.preferences.recallLevel = state.recallLevel;
    saveProgress();
    renderEssays();
    showToast(`已切换至回忆等级 ${e.key}`);
    return;
  }

  if (!state.focusMode) return;
  const list = getFilteredEssays();
  if (!list.length) return;
  const q = list[Math.max(0, Math.min(state.focusCursor, list.length - 1))];

  if (e.key === 'ArrowRight' && state.focusCursor < list.length - 1) {
    state.focusCursor++;
    state.essayTargetId = null;
    renderEssays();
  } else if (e.key === 'ArrowLeft' && state.focusCursor > 0) {
    state.focusCursor--;
    state.essayTargetId = null;
    renderEssays();
  } else if (e.key === ' ') {
    e.preventDefault();
    const card = $('essayList').querySelector('.essay-card');
    card?._revealAll?.();
  } else if (['j', 'k', 'l'].includes(e.key.toLowerCase())) {
    const map = { j: 'unstarted', k: 'fuzzy', l: 'mastered' };
    const st = map[e.key.toLowerCase()];
    state.progress.reviewMastery[q.id] = st;
    state.progress.reviewMeta = state.progress.reviewMeta || {};
    const prev = state.progress.reviewMeta[q.id] || { count: 0 };
    state.progress.reviewMeta[q.id] = { count: prev.count + 1, lastReviewedAt: new Date().toISOString() };
    saveProgress();
    showToast(`快捷键打卡：${st === 'mastered' ? '✓ 已稳握' : st === 'fuzzy' ? '△ 模糊' : '○ 未背'}`);
    renderEssays();
  }
}
