import { $, escHtml, state, nav } from './state.js';

const SUGGESTED_SEARCHES = ['中国式现代化', '两个确立', '新质生产力', '全过程人民民主', '自我革命'];

export async function loadReaderChapter(chId, highlightTerm = '') {
  state.currentReaderChapter = chId;
  $('searchResultsView').classList.add('hidden');
  $('readerShell').classList.remove('hidden');
  $('btnClearSearch').classList.add('hidden');

  document.querySelectorAll('.toc-btn').forEach((b) => b.classList.toggle('active', b.dataset.id === chId));
  const body = $('readerBody');
  body.innerHTML = '<p class="muted" style="text-indent:0;">正在加载本章正文...</p>';

  const res = await fetch(`/api/chapter/${chId}`);
  const u = await res.json();
  const chQs = state.data.textbookReviewBank.questions.filter((q) => q.chapterId === chId);

  const renderProse = (paras) =>
    (paras || []).map((p) => `<p style="margin:0 0 12px;text-indent:2em;">${escHtml(p)}</p>`).join('');

  let html = `
    <div class="card-head" style="margin-bottom:14px;padding-bottom:10px;border-bottom:1px solid var(--border);">
      <h1 style="margin:0;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <span>${escHtml(u.fullTitle)}</span>
        <span class="pill pill-gray">P${u.pageStart || ''}–P${u.pageEnd || ''}</span>
      </h1>
      ${chQs.length ? `<button type="button" class="btn btn-xs btn-primary" id="btnReaderGoEssays">背本章 ${chQs.length} 道课后大题 →</button>` : ''}
    </div>
  `;

  if (u.learningPoints?.length) {
    html += `<div class="reader-box" style="font-family:var(--font-sans);"><strong>本章学习要点</strong><ol style="margin:6px 0 0;padding-left:20px;line-height:1.75;color:var(--text-secondary);">${u.learningPoints.map((x) => `<li>${escHtml(x)}</li>`).join('')}</ol></div>`;
  }
  if (u.introParagraphs?.length) html += renderProse(u.introParagraphs);
  (u.subsections || []).forEach((sub) => {
    html += `<h2>${escHtml(sub.label + sub.title)} <span class="muted text-xs" style="font-weight:500;">P${sub.pageStart}</span></h2>`;
    html += renderProse(sub.paragraphs);
  });
  (u.sections || []).forEach((sec) => {
    html += `<h2>${escHtml(sec.label + ' ' + sec.title)} <span class="muted text-xs" style="font-weight:500;">P${sec.pageStart}–P${sec.pageEnd}</span></h2>`;
    html += renderProse(sec.introParagraphs);
    (sec.subsections || []).forEach((sub) => {
      html += `<h3>${escHtml(sub.label + sub.title)} <span class="muted text-xs" style="font-weight:500;">P${sub.pageStart}</span></h3>`;
      html += renderProse(sub.paragraphs);
    });
  });
  if (u.summary) {
    html += `<div class="reader-box"><strong style="font-family:var(--font-sans);">本章小结</strong><p style="margin:6px 0 0;text-indent:2em;">${escHtml(u.summary)}</p></div>`;
  }
  if (u.footnotes?.length) {
    html += `<div class="reader-box" style="font-family:var(--font-sans);"><strong>本章引文脚注（${u.footnotes.length}条）</strong><ul class="text-xs muted" style="margin:6px 0 0;padding-left:18px;line-height:1.7;">${u.footnotes.map((f) => `<li>[P${f.page}] ${escHtml(f.text)}</li>`).join('')}</ul></div>`;
  }
  if (highlightTerm && highlightTerm.length >= 2) {
    const safeH = escHtml(highlightTerm);
    html = html.split(safeH).join(`<mark class="hl-mark">${safeH}</mark>`);
  }
  body.innerHTML = html;

  $('btnReaderGoEssays')?.addEventListener('click', () => nav.jumpToChapterEssays(chId));
  if (highlightTerm) {
    setTimeout(() => {
      const m = body.querySelector('.hl-mark');
      if (m) m.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
  }
}

export async function runGlobalSearch() {
  const q = ($('globalSearchInput').value || '').trim();
  if (!q) return;
  const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
  const out = await res.json();

  $('readerShell').classList.add('hidden');
  $('btnClearSearch').classList.remove('hidden');
  const box = $('searchResultsView');
  box.classList.remove('hidden');

  const totalHits =
    (out.concepts?.length || 0) +
    (out.reviewQuestions?.length || 0) +
    (out.mcqs?.length || 0) +
    (out.chunks?.length || 0);

  if (totalHits === 0) {
    box.innerHTML = `
      <div class="card empty-box">
        <div class="empty-emoji">∅</div>
        <h3 style="margin:0 0 6px;">未检索到与“${escHtml(q)}”相关的内容</h3>
        <p class="muted text-sm" style="margin:0 0 14px;">建议使用更精炼的 2–6 字核心提法，或直接点击下方高频考点试一试：</p>
        <div style="display:flex;justify-content:center;flex-wrap:wrap;gap:6px;margin-bottom:16px;">
          ${SUGGESTED_SEARCHES.map((kw) => `<button type="button" class="chip" data-sr-suggest="${escHtml(kw)}">${escHtml(kw)}</button>`).join('')}
        </div>
        <button type="button" class="btn btn-secondary" id="btnSearchEmptyBack">返回章节阅读</button>
      </div>
    `;
    box.querySelectorAll('[data-sr-suggest]').forEach((b) => {
      b.addEventListener('click', () => {
        if ($('globalSearchInput')) $('globalSearchInput').value = b.dataset.srSuggest;
        runGlobalSearch().then(() => nav.syncUrl(false));
      });
    });
    $('btnSearchEmptyBack')?.addEventListener('click', () => {
      if ($('globalSearchInput')) $('globalSearchInput').value = '';
      loadReaderChapter(state.currentReaderChapter);
      nav.syncUrl(false);
    });
    return;
  }

  const hl = (txt) => escHtml(txt).split(escHtml(q)).join(`<mark class="hl-mark">${escHtml(q)}</mark>`);

  let html = `
    <div class="card" style="padding:12px 16px;">
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
        <h3 style="margin:0;font-size:14.5px;">“${escHtml(q)}” 全书检索共命中 ${totalHits} 项</h3>
        <div class="q-badges">
          <span class="pill pill-gray">概念 ${out.concepts.length}</span>
          <span class="pill pill-gray">大题 ${out.reviewQuestions.length}</span>
          <span class="pill pill-gray">选择 ${out.mcqs.length}</span>
          <span class="pill pill-gray">原文 ${out.chunks.length}</span>
        </div>
      </div>
    </div>
  `;

  if (out.concepts.length) {
    html += `<div class="card"><div class="card-head"><h3>命中核心概念（${out.concepts.length}）</h3></div>`;
    out.concepts.forEach((c) => {
      html += `<div class="reader-box" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
        <div style="flex:1;min-width:200px;"><strong>${hl(c.name)}</strong><div class="text-xs muted" style="margin-top:3px;line-height:1.6;">${hl(c.summary)}</div></div>
        <button type="button" class="btn btn-xs btn-soft" data-sr-concept="${escHtml(c.name)}">查看概念 →</button>
      </div>`;
    });
    html += `</div>`;
  }

  if (out.reviewQuestions.length) {
    html += `<div class="card"><div class="card-head"><h3>命中课后大题精答（${out.reviewQuestions.length}）</h3></div>`;
    out.reviewQuestions.forEach((rq) => {
      html += `<div class="reader-box">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;"><span class="pill pill-red">${escHtml(rq.tier)}</span> <strong>${hl(rq.question)}</strong></div>
          <button type="button" class="btn btn-xs btn-primary" data-sr-essay="${rq.id}">去背本题 →</button>
        </div>
        <p style="margin:6px 0 0;font-size:13px;color:var(--text-secondary);line-height:1.65;">${hl(rq.answerPoints[0].replace(/\{\{|\}\}/g, ''))}</p>
      </div>`;
    });
    html += `</div>`;
  }

  if (out.mcqs.length) {
    html += `<div class="card"><div class="card-head"><h3>命中 151 必考选择题（${out.mcqs.length}）</h3></div>`;
    out.mcqs.forEach((m) => {
      const ansOpt = m.options.find((o) => o.key === m.answer);
      html += `<div class="reader-box">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <div><strong>#${m.id}</strong> ${hl(m.stem)}</div>
          <button type="button" class="btn btn-xs btn-secondary" data-sr-mcq="${m.id}">定位刷题 →</button>
        </div>
        <div style="margin-top:5px;color:var(--ok);font-weight:600;font-size:13px;">答案：${m.answer}. ${hl(ansOpt?.text || '')}</div>
      </div>`;
    });
    html += `</div>`;
  }

  if (out.chunks.length) {
    html += `<div class="card"><div class="card-head"><h3>命中教材原文切片（${out.chunks.length}）</h3></div>`;
    out.chunks.forEach((c) => {
      html += `<div class="reader-box">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
          <div class="q-badges"><span class="pill pill-blue">${escHtml(c.breadcrumb.join(' › '))}</span><span class="pill pill-gray">P${c.pageStart}</span></div>
          <div style="display:flex;gap:6px;align-items:center;">
            <button type="button" class="page-ref-btn" data-sr-chunk="${c.chunkId}">侧栏高亮上下文</button>
            <button type="button" class="btn btn-xs btn-ghost" data-sr-ch="${c.chapterId}">全屏读本章 →</button>
          </div>
        </div>
        <p class="serif" style="margin:0;line-height:1.85;text-indent:2em;">${hl(c.text)}</p>
      </div>`;
    });
    html += `</div>`;
  }

  box.innerHTML = html;
  box.querySelectorAll('[data-sr-concept]').forEach((b) => b.addEventListener('click', () => nav.jumpToConcept(b.dataset.srConcept)));
  box.querySelectorAll('[data-sr-essay]').forEach((b) => b.addEventListener('click', () => nav.jumpToEssay(b.dataset.srEssay)));
  box.querySelectorAll('[data-sr-mcq]').forEach((b) => b.addEventListener('click', () => nav.jumpToMcq(Number(b.dataset.srMcq))));
  box.querySelectorAll('[data-sr-chunk]').forEach((b) => {
    b.addEventListener('click', () => nav.openTextbook({
      chunkId: b.dataset.srChunk,
      keywords: [q],
      sourceLabel: `检索“${q}” · 教材上下文`,
    }));
  });
  box.querySelectorAll('[data-sr-ch]').forEach((b) => b.addEventListener('click', () => {
    nav.jumpToReader(b.dataset.srCh, q);
  }));
}
