import { bindRelatedLinks } from './navigation.js';
import { $, escHtml, state, nav } from './state.js';

export function renderConcepts() {
  const q = ($('conceptSearch')?.value || '').trim();
  const qLower = q.toLowerCase();
  const grid = $('conceptGrid');
  grid.innerHTML = '';

  const tocMap = new Map(state.data.syllabusToc.map((u) => [u.id, u]));
  const c2q = state.data.crossLinks?.conceptToQuestions || {};
  const c2m = state.data.crossLinks?.conceptToMcqs || {};
  const qMap = new Map(state.data.textbookReviewBank.questions.map((x) => [x.id, x]));

  const items = (state.data.coreConcepts || []).filter((c) => {
    if (!qLower) return true;
    const haystack = `${c.name || ''}${c.summary || ''}${(c.keywords || []).join('')}${(c.details || []).join('')}`.toLowerCase();
    return haystack.includes(qLower);
  });

  if (!items.length) {
    grid.innerHTML = `<div class="card empty-box" style="grid-column:1/-1;"><h3>未匹配到相关概念</h3><p class="muted">尝试换一个关键词筛选，如「现代化」「两个」「六个」。</p></div>`;
    return;
  }

  // Prefer the selected concept over mentions in other summaries.
  const exact = items.findIndex((c) => c.name === q);
  if (exact > 0) items.unshift(...items.splice(exact, 1));

  items.forEach((c) => {
    const linkedQIds = c2q[c.conceptId] || [];
    const linkedMIds = c2m[c.conceptId] || [];
    const chLabel = tocMap.get(c.primaryChapterId)?.label || c.primaryChapterId;

    const card = document.createElement('div');
    card.className = 'concept-card';
    card.innerHTML = `
      <div>
        <div class="q-badges" style="margin-bottom:7px;">
          <span class="pill pill-blue">${escHtml(chLabel)}</span>
          <span class="pill pill-gray">教材出现 ${c.totalMentions} 处</span>
        </div>
        <h3>${escHtml(c.name)}</h3>
        <p style="margin-top:5px;">${escHtml(c.summary || '')}</p>
        ${Array.isArray(c.details) && c.details.length ? `
          <details class="concept-detail-box">
            <summary>展开完整清单（${c.details.length} 条）</summary>
            <ol class="concept-detail-list">
              ${c.details.map((item) => `<li>${escHtml(item)}</li>`).join('')}
            </ol>
          </details>
        ` : ''}
        ${linkedQIds.length ? `
          <div style="margin-top:9px;display:flex;flex-wrap:wrap;gap:5px;">
            ${linkedQIds.slice(0, 3).map((qid) => {
              const rq = qMap.get(qid);
              return rq
                ? `<button type="button" class="ch-link-pill" data-c-q="${escHtml(qid)}" title="口诀：${escHtml(rq.mnemonic || '')} | ${escHtml(rq.question)}">${escHtml(rq.chapterTitle)} · ${escHtml(rq.atomShortName || rq.question.slice(0, 10))}</button>`
                : '';
            }).join('')}
          </div>
        ` : ''}
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;padding-top:9px;border-top:1px solid var(--border);">
        <button type="button" class="btn btn-xs btn-soft btn-c-drawer" title="右侧展开教材大段原文并高亮">对照原文</button>
        <button type="button" class="btn btn-xs btn-secondary btn-c-essay">本章大题</button>
        ${linkedMIds.length ? `<button type="button" class="btn btn-xs btn-secondary btn-c-mcq">关联选择 (${linkedMIds.length})</button>` : ''}
        <button type="button" class="btn btn-xs btn-ghost btn-c-search" style="margin-left:auto;">全书检索 →</button>
      </div>
      <div class="related-links" hidden></div>
    `;

    card.querySelectorAll('[data-c-q]').forEach((b) => b.addEventListener('click', () => nav.jumpToEssay(b.dataset.cQ)));
    card.querySelector('.btn-c-essay').addEventListener('click', () => nav.jumpToChapterEssays(c.primaryChapterId));
    if (linkedMIds.length) {
      const links = linkedMIds.map((id) => state.data.mcqBank.questions.find((item) => item.id === id))
        .filter(Boolean).map((item) => ({ id: item.id, label: '#' + item.id + ' · ' + item.stem }));
      bindRelatedLinks(card.querySelector('.btn-c-mcq'), card.querySelector('.related-links'), links, nav.jumpToMcq);
    }
    card.querySelector('.btn-c-drawer').addEventListener('click', () => nav.openTextbook({
      chunkId: (c.primaryChunkIds || [])[0],
      chapterId: c.primaryChapterId,
      excerpt: c.summary || '',
      keywords: [c.name, ...(c.keywords || [])],
      sourceLabel: `核心概念「${c.name}」· 教材原文`,
    }));
    card.querySelector('.btn-c-search').addEventListener('click', () => nav.jumpToSearch(c.keywords?.[0] || c.name));
    grid.appendChild(card);
  });
}
