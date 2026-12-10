import { $, alignBelowHeader, escHtml, state, saveProgress, showToast, nav, getModColor, MOD_COLOR_VARS } from './state.js';

let mindMapSeq = 0;

function wrapSvgText(text, maxUnits, maxLines = 4) {
  const s = String(text || '').trim();
  if (!s) return [''];
  const lines = [];
  let cur = '';
  let units = 0;

  for (const ch of s) {
    const w = ch.charCodeAt(0) > 127 ? 1 : 0.56;
    if (units + w > maxUnits && cur) {
      lines.push(cur);
      if (lines.length >= maxLines - 1) {
        cur = s.slice(lines.join('').length);
        break;
      }
      cur = ch;
      units = w;
    } else {
      cur += ch;
      units += w;
    }
  }
  if (cur) lines.push(cur);

  // Only trim with ellipsis when the final line actually overflows maxUnits
  const lastIdx = lines.length - 1;
  if (lastIdx >= 0) {
    let totalLastUnits = 0;
    for (const ch of lines[lastIdx]) {
      totalLastUnits += ch.charCodeAt(0) > 127 ? 1 : 0.56;
    }
    if (totalLastUnits > maxUnits) {
      let lastUnits = 0;
      let trimmed = '';
      for (const ch of lines[lastIdx]) {
        const w = ch.charCodeAt(0) > 127 ? 1 : 0.56;
        if (lastUnits + w > maxUnits - 1) break;
        trimmed += ch;
        lastUnits += w;
      }
      lines[lastIdx] = `${trimmed}…`;
    }
  }
  return lines;
}

export function renderQuestionMindMapSvg(mm, accentOrModId, skeletonOnly = false) {
  const branches = mm?.branches || [];
  const uid = ++mindMapSeq;
  const strokeColor = MOD_COLOR_VARS[accentOrModId] || accentOrModId || getModColor('M1');

  const W = 920;
  const rootX = 14;
  const rootW = 196;
  const bX = 256;
  const bW = 180;
  const leafX = 480;
  const leafW = 426;
  const gap = 12;
  const lineH = 19;
  const itemGap = 5;

  const branchLayouts = branches.map((b) => {
    const labelLines = wrapSvgText(b.label || '', 12.5, 2);
    const labelH = labelLines.length > 1 ? 46 : 36;
    if (skeletonOnly) {
      return { b, labelLines, labelH, wrappedItems: [], bh: Math.max(46, labelH + 6) };
    }
    const wrappedItems = (b.items || []).map((item) => wrapSvgText(item, 30.5, 4));
    const totalLines = wrappedItems.reduce((sum, ls) => sum + ls.length, 0);
    const contentH = totalLines * lineH + Math.max(0, wrappedItems.length - 1) * itemGap + 18;
    return { b, labelLines, labelH, wrappedItems, bh: Math.max(54, labelH + 8, contentH) };
  });

  const totalH = Math.max(
    96,
    branchLayouts.reduce((sum, l) => sum + l.bh, 0) + gap * Math.max(0, branchLayouts.length - 1) + 24
  );

  const rootLines = wrapSvgText(mm?.root || '', 13.5, 3);
  const rootH = Math.max(52, rootLines.length * 19 + 22);
  const rootY = (totalH - rootH) / 2;

  let defs = '<defs>';
  let body = '';

  // Root node
  body += `<rect x="${rootX}" y="${rootY}" width="${rootW}" height="${rootH}" rx="11" fill="var(--graph-root-bg)"/>`;
  const rootStartY = rootY + (rootH - (rootLines.length - 1) * 19) / 2 + 4;
  rootLines.forEach((line, idx) => {
    const fill = idx === 0 ? '#FFFEFC' : '#D8D3CA';
    body += `<text x="${rootX + rootW / 2}" y="${rootStartY + idx * 19}" text-anchor="middle" fill="${fill}" font-size="${rootLines.length > 2 ? '11.5' : '12'}" font-weight="700">${escHtml(line)}</text>`;
  });

  let curY = 12;
  branchLayouts.forEach((layout, i) => {
    const { b, labelLines, labelH, wrappedItems, bh } = layout;
    const midY = curY + bh / 2;
    const x1 = rootX + rootW;
    const y1 = rootY + rootH / 2;
    const cx = (x1 + bX) / 2;

    // Curve from root to branch
    body += `<path d="M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${midY}, ${bX} ${midY}" fill="none" stroke="${strokeColor}" stroke-width="1.8" stroke-opacity="0.72"/>`;

    // Branch pill (surface base + translucent tint + crisp border & label)
    const by = midY - labelH / 2;
    body += `<rect x="${bX}" y="${by}" width="${bW}" height="${labelH}" rx="9" fill="var(--surface)" stroke="${strokeColor}" stroke-width="1.4"/>`;
    body += `<rect x="${bX}" y="${by}" width="${bW}" height="${labelH}" rx="9" fill="${strokeColor}" fill-opacity="0.11" pointer-events="none"/>`;
    const lblStartY = by + (labelH - (labelLines.length - 1) * 17) / 2 + 4;
    labelLines.forEach((line, li) => {
      body += `<text x="${bX + bW / 2}" y="${lblStartY + li * 17}" text-anchor="middle" fill="${strokeColor}" font-size="12" font-weight="700">${escHtml(line)}</text>`;
    });

    // Connector from branch to leaf box
    body += `<line x1="${bX + bW}" y1="${midY}" x2="${leafX}" y2="${midY}" stroke="${strokeColor}" stroke-width="1.4" stroke-opacity="0.5"/>`;

    const clipId = `mm-clip-${uid}-${i}`;
    if (skeletonOnly) {
      defs += `<clipPath id="${clipId}"><rect x="${leafX + 6}" y="${curY + 4}" width="${leafW - 12}" height="${bh - 8}" rx="6"/></clipPath>`;
      body += `
        <rect x="${leafX}" y="${curY + 4}" width="${leafW}" height="${bh - 8}" rx="8" fill="var(--surface)" stroke="var(--border-strong)" stroke-dasharray="4,3" stroke-width="1.2"/>
        <g clip-path="url(#${clipId})">
          <text x="${leafX + 14}" y="${midY + 4}" fill="var(--muted)" font-size="11.5">先口述本分支 ${(b.items || []).length} 个采分要点，再切换二级或三级核对…</text>
        </g>
      `;
    } else {
      defs += `<clipPath id="${clipId}"><rect x="${leafX + 6}" y="${curY + 4}" width="${leafW - 12}" height="${bh - 8}" rx="6"/></clipPath>`;
      body += `<rect x="${leafX}" y="${curY}" width="${leafW}" height="${bh}" rx="9" fill="var(--surface)" stroke="var(--border)" stroke-width="1.2"/>`;
      body += `<g clip-path="url(#${clipId})">`;
      let ty = curY + 21;
      wrappedItems.forEach((lines) => {
        lines.forEach((line, li) => {
          const prefix = li === 0 ? '• ' : '  ';
          const tx = li === 0 ? leafX + 12 : leafX + 22;
          body += `<text x="${tx}" y="${ty}" fill="var(--text)" font-size="12">${escHtml(prefix + line)}</text>`;
          ty += lineH;
        });
        ty += itemGap;
      });
      body += '</g>';
    }

    curY += bh + gap;
  });

  defs += '</defs>';
  return `<svg viewBox="0 0 ${W} ${totalH}" width="100%" style="min-width:640px;height:auto;display:block;">${defs}${body}</svg>`;
}

function formatClozeText(raw, masked) {
  return escHtml(raw).replace(/\{\{(.+?)\}\}/g, (_, kw) => {
    const cls = masked ? 'cloze masked' : 'cloze revealed';
    return `<span class="${cls}" tabindex="0" role="button" title="点击切换核对">${kw}</span>`;
  });
}

export function getFilteredEssays() {
  let list = state.data.textbookReviewBank.questions.slice();
  if (state.essayMod !== 'ALL') {
    const modules = state.essayMod.split(',');
    list = list.filter((q) => modules.includes(q.moduleId));
  }
  if (state.essayCh !== 'ALL') list = list.filter((q) => q.chapterId === state.essayCh);
  if (state.essayLayer && state.essayLayer !== 'ALL') list = list.filter((q) => q.layer === state.essayLayer);
  if (state.essayTier === 'PRIORITY') {
    list = list.filter((q) => state.progress.reviewMastery[q.id] !== 'mastered');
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
    const kw = state.essayQuery.toLowerCase();
    list = list.filter((q) => {
      const haystack = (
        (q.question || '') +
        (q.chapterTitle || '') +
        (q.mnemonic || '') +
        (q.answerPoints || []).join('').replace(/\{\{|\}\}/g, '')
      ).toLowerCase();
      return haystack.includes(kw);
    });
  }
  return list;
}

function syncAtomBricksOnScreen(qid, isMastered) {
  document.querySelectorAll(`.formula-brick[data-peek-atom="${CSS.escape(qid)}"]`).forEach((brick) => {
    brick.classList.toggle('mastered', isMastered);
    const txt = brick.textContent || '';
    if (isMastered && !txt.startsWith('✓ ')) {
      brick.textContent = `✓ ${txt}`;
    } else if (!isMastered && txt.startsWith('✓ ')) {
      brick.textContent = txt.slice(2);
    }
  });
}

function syncMasteryButtons(card, status, count) {
  card.querySelectorAll('.mastery-segment .ms-btn').forEach((btn) => {
    const st = btn.dataset.st;
    btn.classList.remove('active-unstarted', 'active-fuzzy', 'active-mastered');
    if (st === status) btn.classList.add(`active-${st}`);
  });
  const cntEl = card.querySelector('.essay-review-count');
  if (cntEl) {
    cntEl.textContent = count ? `已复盘 ${count} 次` : '';
    cntEl.classList.toggle('hidden', !count);
  }
}

function applyMasteryUpdate(q, st, card, toastPrefix) {
  state.progress.reviewMastery[q.id] = st;
  state.progress.reviewMeta = state.progress.reviewMeta || {};
  const prev = state.progress.reviewMeta[q.id] || { count: 0 };
  const nextCount = prev.count + 1;
  state.progress.reviewMeta[q.id] = { count: nextCount, lastReviewedAt: new Date().toISOString() };
  saveProgress();
  showToast(
    `${toastPrefix}${st === 'mastered' ? '✓ 已稳握' : st === 'fuzzy' ? '△ 模糊（优先复习）' : '○ 未背'}`
  );
  if (state.essayTier === 'PRIORITY') {
    if (state.focusMode && (st === 'fuzzy' || st === 'unstarted')) {
      const reordered = getFilteredEssays();
      const newIdx = reordered.findIndex((x) => x.id === q.id);
      if (newIdx >= 0) {
        state.focusCursor = newIdx;
        state.essayTargetId = q.id;
      }
    } else if (state.focusMode && st === 'mastered') {
      state.essayTargetId = null;
    }
    renderEssays();
    if (state.focusMode) nav.syncUrl(true);
  } else {
    if (card) syncMasteryButtons(card, st, nextCount);
    syncAtomBricksOnScreen(q.id, st === 'mastered');
  }
}

function buildEssayCard(q) {
  const status = state.progress.reviewMastery[q.id] || 'unstarted';
  const meta = (state.progress.reviewMeta || {})[q.id];
  const modColor = MOD_COLOR_VARS[q.moduleId] || getModColor(q.moduleId);
  const tierPill = q.tier === '核心必背' ? 'pill-red' : q.tier === '高频重点' ? 'pill-amber' : 'pill-gray';

  const links = state.data.crossLinks || {};
  const relQs = (links.questionToRelatedQuestions || {})[q.id] || [];
  const relConceptIds = (links.questionToConcepts || {})[q.id] || [];
  const relMcqIds = (links.questionToMcqs || {})[q.id] || [];
  const conceptMap = new Map(state.data.coreConcepts.map((c) => [c.conceptId, c]));
  const hasCrossLinks = relQs.length > 0 || relConceptIds.length > 0 || relMcqIds.length > 0;

  const level = state.recallLevel; // 1 | 2 | 3
  const isLevel1 = level === 1;
  const isMasked = level === 2;

  const card = document.createElement('div');
  card.className = 'essay-card';
  card.dataset.qid = q.id;
  if (state.essayTargetId === q.id) card.classList.add('highlight-pulse');

  card.innerHTML = `
    <div class="essay-head">
      <div style="flex:1;min-width:0;">
        <div class="q-badges">
          ${q.layer === 'atom'
            ? `<span class="pill pill-atom">原子核 · 可拼 ${q.leverageCount || 0} 题</span>`
            : `<span class="pill pill-comp">拼装题 · ${(q.assemblyFormula?.atoms || []).length} 核组合</span>`}
          <span class="pill ${tierPill}">${escHtml(q.tier)}</span>
          <span class="pill pill-gray">${escHtml(q.chapterTitle)} · ${escHtml(q.examType)}</span>
        </div>
        <h3 class="essay-title">${escHtml(q.question)}</h3>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;flex-shrink:0;">
        <button class="btn btn-xs btn-secondary btn-reveal-card">${isLevel1 ? '揭晓完整答案' : '显隐挖空'}</button>
      </div>
    </div>

    <div class="mnemonic-banner">
      <div><strong>骨架口诀：</strong>${escHtml(q.mnemonic || '按思维导图主干展开')}</div>
      <span class="text-xs muted">回忆强度：${level === 1 ? '① 骨架盲背' : level === 2 ? '② 关键词挖空' : '③ 完整踩分句'}</span>
    </div>

    ${state.showMindMap ? `<div class="q-mindmap-box">${renderQuestionMindMapSvg(q.mindMap, modColor, isLevel1)}</div>` : ''}

    <div class="essay-answer-region">
      ${isLevel1 ? `
        <div class="level1-blind-box">
          <p style="margin:0 0 10px;font-weight:600;">一级盲背自测：请先看着上方骨架口诀，口述 30 秒答题提纲</p>
          <button class="btn btn-xs btn-primary btn-peek-l1">揭晓采分句核对（快捷键 Space）</button>
        </div>
      ` : `
        <ul class="essay-points">
          ${q.answerPoints.map((pt) => `<li>${formatClozeText(pt, isMasked)}</li>`).join('')}
        </ul>
      `}
    </div>

    ${q.essayExpansion ? `
      <details class="evidence-details expansion-details"${isMasked ? '' : ' open'}>
        <summary>论述题高分展开句 · 理解扩写参考（可收起）</summary>
        <div class="expansion-body">${escHtml(q.essayExpansion)}</div>
      </details>
    ` : ''}

    ${q.layer === 'composite' && q.assemblyFormula ? `
      <div class="formula-box">
        <div class="formula-head">
          <span>考场拼装配方</span>
          <span class="text-xs muted">点击任意底层积木原地展开口诀与分支</span>
        </div>
        <div class="formula-chain">
          ${q.assemblyFormula.atoms.map((a, idx) => {
            const mastered = state.progress.reviewMastery[a.id] === 'mastered';
            const atomObj = state.data.textbookReviewBank.questions.find((x) => x.id === a.id);
            return `${idx > 0 ? '<span class="formula-plus">+</span>' : ''}<button class="formula-brick ${mastered ? 'mastered' : ''}" data-peek-atom="${escHtml(a.id)}" title="口诀：${escHtml(atomObj?.mnemonic || a.short)}">${mastered ? '✓ ' : ''}${escHtml(a.chapterTitle)} · ${escHtml(a.short)} ▾</button>`;
          }).join('')}
        </div>
        <div class="inline-atom-peek hidden"></div>
        ${q.assemblyFormula.actionHook ? `<div class="formula-hook"><strong>行动抓手 / 延伸：</strong>${escHtml(q.assemblyFormula.actionHook)}</div>` : ''}
      </div>
    ` : ''}

    ${q.layer === 'atom' && q.unlocks?.length ? `
      <details class="evidence-details">
        <summary>底层核定位与衍生大题（可拼装 ${q.unlocks.length} 道上层题）</summary>
        <div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--border);display:flex;flex-direction:column;gap:7px;">
          ${q.atomRole ? `<div class="text-xs" style="color:var(--text-secondary);"><strong>核心定位：</strong>${escHtml(q.atomRole)}</div>` : ''}
          <div style="display:flex;flex-wrap:wrap;gap:5px;">
            ${q.unlocks.map((u) => `<button class="ch-link-pill" data-jump-q="${escHtml(u.id)}" title="${escHtml(u.question)}">${escHtml(u.chapterTitle)} · ${escHtml(u.question.slice(0, 16))}…</button>`).join('')}
          </div>
        </div>
      </details>
    ` : ''}

    ${hasCrossLinks ? `
      <div class="cross-penetration">
        ${relQs.length ? `
          <div class="cross-row">
            <span class="cross-label">同链跨章题</span>
            ${relQs.map((rq) => `<button class="ch-link-pill" data-jump-q="${escHtml(rq.id)}" title="${escHtml(rq.reason + '：' + rq.question)}">${escHtml(rq.chapterTitle)} · ${escHtml(rq.question.slice(0, 14))}…</button>`).join('')}
          </div>
        ` : ''}
        ${relConceptIds.length ? `
          <div class="cross-row">
            <span class="cross-label">关联概念</span>
            ${relConceptIds.map((cid) => {
              const c = conceptMap.get(cid);
              return c ? `<button class="ch-link-pill" data-jump-c="${escHtml(c.name)}">${escHtml(c.name)}</button>` : '';
            }).join('')}
          </div>
        ` : ''}
        ${relMcqIds.length ? `
          <div class="cross-row">
            <span class="cross-label">关联选择</span>
            ${relMcqIds.map((mid) => `<button class="ch-link-pill" data-jump-mcq="${escHtml(mid)}">必考题 #${escHtml(mid)}</button>`).join('')}
          </div>
        ` : ''}
      </div>
    ` : ''}

    ${q.textbookEvidence?.length ? `
      <details class="evidence-details">
        <summary>教材原文依据（${q.textbookEvidence.map((e) => escHtml(e.pageRef)).join(' / ')}）</summary>
        ${q.textbookEvidence.map((e, idx) => `
          <div class="evidence-item">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin-bottom:4px;font-family:var(--font-sans);">
              <span style="font-weight:600;font-size:12.5px;">${escHtml(e.breadcrumb)} · ${escHtml(e.pageRef)}</span>
              <button class="page-ref-btn" data-ev-idx="${idx}">展开大段原文</button>
            </div>
            <div>${escHtml(e.excerpt)}</div>
          </div>
        `).join('')}
      </details>
    ` : ''}

    <div class="mastery-bar">
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <span class="muted text-xs">掌握度：</span>
        <div class="mastery-segment" role="group" aria-label="掌握度打卡">
          <button class="ms-btn ${status === 'unstarted' ? 'active-unstarted' : ''}" data-st="unstarted">未背 (J)</button>
          <button class="ms-btn ${status === 'fuzzy' ? 'active-fuzzy' : ''}" data-st="fuzzy">模糊 (K)</button>
          <button class="ms-btn ${status === 'mastered' ? 'active-mastered' : ''}" data-st="mastered">✓ 已稳握 (L)</button>
        </div>
        <span class="muted text-xs essay-review-count ${meta?.count ? '' : 'hidden'}">${meta?.count ? `已复盘 ${meta.count} 次` : ''}</span>
      </div>
      <button class="btn btn-xs btn-secondary btn-read-ch">对照教材原文</button>
    </div>
  `;

  // Bind cloze toggles (mouse + keyboard Enter/Space)
  const bindClozes = (root) => {
    root.querySelectorAll('.cloze').forEach((sp) => {
      const toggle = () => {
        sp.classList.toggle('masked');
        sp.classList.toggle('revealed');
      };
      sp.addEventListener('click', toggle);
      sp.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          toggle();
        }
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
      if (mmBox) mmBox.innerHTML = renderQuestionMindMapSvg(q.mindMap, modColor, false);
      const revealBtn = card.querySelector('.btn-reveal-card');
      if (revealBtn) revealBtn.textContent = '显隐挖空';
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

  // Mastery status via unified .mastery-segment
  card.querySelectorAll('.mastery-segment [data-st]').forEach((btn) => {
    btn.addEventListener('click', () => {
      applyMasteryUpdate(q, btn.dataset.st, card, '已打卡：');
    });
  });

  // Zero-jump inline Atom skeleton preview inside Composite Formula Box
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
          <strong>${escHtml(atomQ.chapterTitle)} · ${escHtml(atomQ.atomShortName || atomQ.question)}</strong>
          <div style="display:flex;gap:5px;">
            <button class="btn btn-xs btn-secondary" data-peek-go="${escHtml(aid)}">完整跳转 ↗</button>
            <button class="btn btn-xs btn-ghost" data-peek-close aria-label="收起">✕</button>
          </div>
        </div>
        <div style="color:var(--warn);font-weight:700;margin-bottom:4px;">口诀：${escHtml(atomQ.mnemonic || '')}</div>
        <ul style="margin:0;padding-left:16px;display:flex;flex-direction:column;gap:3px;color:var(--text-secondary);">
          ${(atomQ.mindMap?.branches || []).map((br) => `<li><strong>${escHtml(br.label)}：</strong>${escHtml((br.items || []).join('；'))}</li>`).join('')}
        </ul>
      `;
      peekBox.querySelector('[data-peek-go]')?.addEventListener('click', () => nav.jumpToEssay(aid));
      peekBox.querySelector('[data-peek-close]')?.addEventListener('click', () => {
        peekBox.classList.add('hidden');
        peekBox.dataset.cur = '';
      });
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
  $('view-essays')?.classList.toggle('essays-focus-active', Boolean(state.focusMode));

  document.querySelectorAll('#essayModuleTabs .chip').forEach((b) => b.classList.toggle('active', state.essayMod.split(',').includes(b.dataset.mod)));
  document.querySelectorAll('#essayLayerGroup .recall-btn').forEach((b) => b.classList.toggle('active', b.dataset.layer === state.essayLayer));
  document.querySelectorAll('#recallLevelGroup .recall-btn').forEach((b) => b.classList.toggle('active', Number(b.dataset.level) === state.recallLevel));
  if ($('essayChapterSelect')) $('essayChapterSelect').value = state.essayCh;
  if ($('essayTierSelect')) $('essayTierSelect').value = state.essayTier;
  if ($('chkFocusMode')) $('chkFocusMode').checked = Boolean(state.focusMode);

  const list = getFilteredEssays();
  const totalEssays = state.data?.textbookReviewBank?.questions?.length || 0;
  if ($('essayFilterCount')) {
    $('essayFilterCount').textContent = `当前显示 ${list.length} / ${totalEssays} 道大题`;
  }

  const box = $('essayList');
  const focusBar = $('focusNavBar');
  box.innerHTML = '';
  box.classList.toggle('focus-mode', Boolean(state.focusMode));

  if (!list.length) {
    if (state.focusMode) {
      focusBar.classList.remove('hidden');
      focusBar.innerHTML = `
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
          <span class="pill pill-red">专注模式</span>
          <span class="muted text-xs">当前筛选下已无待攻克大题</span>
        </div>
        <button class="btn btn-xs btn-secondary" id="btnFocusExitEmpty">退出专注模式</button>
      `;
      $('btnFocusExitEmpty')?.addEventListener('click', () => {
        state.focusMode = false;
        state.progress.preferences = state.progress.preferences || {};
        state.progress.preferences.focusMode = false;
        saveProgress();
        renderEssays();
        nav.syncUrl(true);
      });
    } else {
      focusBar.classList.add('hidden');
    }
    box.innerHTML = `<div class="card empty-box"><div class="empty-emoji">✓</div><h3>当前筛选下没有待攻克的大题</h3><p class="muted">切换筛选条件或全部板块继续冲刺。</p></div>`;
    return;
  }

  const targetId = state._pendingEssayScrollId || state.essayTargetId;
  if (targetId) {
    const idx = list.findIndex((x) => x.id === targetId);
    if (idx >= 0) state.focusCursor = idx;
  }

  if (state.focusMode) {
    state.focusCursor = Math.max(0, Math.min(state.focusCursor, list.length - 1));
    const q = list[state.focusCursor];
    focusBar.classList.remove('hidden');
    focusBar.innerHTML = `
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <span class="pill pill-red">专注模式</span>
        <strong class="tabular-nums" style="font-size:13.5px;">第 ${state.focusCursor + 1} / ${list.length} 题</strong>
        <div class="recall-switcher" id="focusRecallGroup" aria-label="回忆强度">
          <button class="recall-btn ${state.recallLevel === 1 ? 'active' : ''}" data-focus-level="1" title="快捷键 1">① 骨架</button>
          <button class="recall-btn ${state.recallLevel === 2 ? 'active' : ''}" data-focus-level="2" title="快捷键 2">② 挖空</button>
          <button class="recall-btn ${state.recallLevel === 3 ? 'active' : ''}" data-focus-level="3" title="快捷键 3">③ 全文</button>
        </div>
        <span class="muted text-xs hide-sm">Space 揭晓 · J/K/L 打卡 · ←/→ 切题</span>
      </div>
      <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
        <button class="btn btn-xs btn-secondary" id="btnFocusPrev" ${state.focusCursor <= 0 ? 'disabled' : ''}>← 上一题</button>
        <button class="btn btn-xs btn-primary" id="btnFocusNext" ${state.focusCursor >= list.length - 1 ? 'disabled' : ''}>下一题 →</button>
        <button class="btn btn-xs btn-ghost" id="btnFocusExit" title="退出专注模式并返回筛选列表">退出专注</button>
      </div>
    `;

    focusBar.querySelectorAll('[data-focus-level]').forEach((b) => {
      b.addEventListener('click', () => {
        state.recallLevel = Number(b.dataset.focusLevel);
        state.progress.preferences = state.progress.preferences || {};
        state.progress.preferences.recallLevel = state.recallLevel;
        nav.syncUrl(true);
        saveProgress();
        renderEssays();
      });
    });

    const stepFocus = (delta) => {
      const next = Math.max(0, Math.min(list.length - 1, state.focusCursor + delta));
      if (next === state.focusCursor) return;
      state.focusCursor = next;
      state.essayTargetId = list[next]?.id || null;
      state._pendingEssayScrollId = null;
      renderEssays();
      nav.syncUrl(true);
    };

    $('btnFocusPrev')?.addEventListener('click', () => stepFocus(-1));
    $('btnFocusNext')?.addEventListener('click', () => stepFocus(1));
    $('btnFocusExit')?.addEventListener('click', () => {
      state.focusMode = false;
      state.progress.preferences = state.progress.preferences || {};
      state.progress.preferences.focusMode = false;
      saveProgress();
      renderEssays();
      nav.syncUrl(true);
    });

    box.appendChild(buildEssayCard(q));
    if (box.dataset.focusId !== q.id) alignBelowHeader(focusBar);
    box.dataset.focusId = q.id;
    state._pendingEssayScrollId = null;
  } else {
    focusBar.classList.add('hidden');
    delete box.dataset.focusId;
    list.forEach((q) => box.appendChild(buildEssayCard(q)));
    if (targetId) {
      const targetEl = box.querySelector(`[data-qid="${CSS.escape(targetId)}"]`);
      if (targetEl) alignBelowHeader(targetEl);
      state._pendingEssayScrollId = null;
    }
  }
}

export function handleEssayKeydown(e) {
  if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
  if (state.currentView !== 'essays') return;
  if ($('shortcutsModal')?.classList.contains('hidden') === false) return;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;

  if (['1', '2', '3'].includes(e.key)) {
    state.recallLevel = Number(e.key);
    state.progress.preferences = state.progress.preferences || {};
    state.progress.preferences.recallLevel = state.recallLevel;
    nav.syncUrl(true);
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
    state.essayTargetId = list[state.focusCursor]?.id || null;
    state._pendingEssayScrollId = null;
    renderEssays();
    nav.syncUrl(true);
  } else if (e.key === 'ArrowLeft' && state.focusCursor > 0) {
    state.focusCursor--;
    state.essayTargetId = list[state.focusCursor]?.id || null;
    state._pendingEssayScrollId = null;
    renderEssays();
    nav.syncUrl(true);
  } else if (e.key === ' ') {
    e.preventDefault();
    const card = $('essayList').querySelector('.essay-card');
    card?._revealAll?.();
  } else if (['j', 'k', 'l'].includes(e.key.toLowerCase())) {
    const map = { j: 'unstarted', k: 'fuzzy', l: 'mastered' };
    const st = map[e.key.toLowerCase()];
    const card = $('essayList').querySelector('.essay-card');
    applyMasteryUpdate(q, st, card, '快捷键打卡：');
  }
}
