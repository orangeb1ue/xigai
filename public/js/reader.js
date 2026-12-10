import { $, escHtml, state, nav } from './state.js';

export async function loadReaderChapter(chId, highlightTerm = '') {
  state.currentReaderChapter = chId;
  $('searchResultsView').classList.add('hidden');
  $('readerShell').classList.remove('hidden');
  $('btnClearSearch').classList.add('hidden');

  document.querySelectorAll('.toc-btn').forEach((b) => b.classList.toggle('active', b.dataset.id === chId));
  const body = $('readerBody');
  body.innerHTML = '<p class="muted">正在加载本章清洗正文...</p>';

  const res = await fetch(`/api/chapter/${chId}`);
  const u = await res.json();
  const chQs = state.data.textbookReviewBank.questions.filter((q) => q.chapterId === chId);

  let html = `
    <div class="card-head" style="margin-bottom:10px;">
      <h1 style="margin:0;">${escHtml(u.fullTitle)} <span class="pill pill-gray">P${u.pageStart || ''}–P${u.pageEnd || ''}</span></h1>
      ${chQs.length ? `<button class="btn btn-xs btn-primary" id="btnReaderGoEssays">背本章 ${chQs.length} 道课后大题 →</button>` : ''}
    </div>
  `;

  if (u.learningPoints?.length) {
    html += `<div class="reader-box"><strong>📌 本章学习要点</strong><ol style="margin:6px 0 0;padding-left:20px;">${u.learningPoints.map((x) => `<li>${escHtml(x)}</li>`).join('')}</ol></div>`;
  }
  if (u.introParagraphs?.length) html += u.introParagraphs.map((p) => `<p>${escHtml(p)}</p>`).join('');
  (u.subsections || []).forEach((sub) => {
    html += `<h2>${escHtml(sub.label + sub.title)} <span class="muted text-xs">P${sub.pageStart}</span></h2>`;
    html += (sub.paragraphs || []).map((p) => `<p>${escHtml(p)}</p>`).join('');
  });
  (u.sections || []).forEach((sec) => {
    html += `<h2>${escHtml(sec.label + ' ' + sec.title)} <span class="muted text-xs">P${sec.pageStart}–P${sec.pageEnd}</span></h2>`;
    html += (sec.introParagraphs || []).map((p) => `<p>${escHtml(p)}</p>`).join('');
    (sec.subsections || []).forEach((sub) => {
      html += `<h3>${escHtml(sub.label + sub.title)} <span class="muted text-xs">P${sub.pageStart}</span></h3>`;
      html += (sub.paragraphs || []).map((p) => `<p>${escHtml(p)}</p>`).join('');
    });
  });
  if (u.summary) html += `<div class="reader-box"><strong>📝 本章小结</strong><p style="margin:6px 0 0;">${escHtml(u.summary)}</p></div>`;
  if (u.footnotes?.length) {
    html += `<div class="reader-box"><strong>📚 本章引文脚注（${u.footnotes.length}条）</strong><ul class="text-xs muted">${u.footnotes.map((f) => `<li>[P${f.page}] ${escHtml(f.text)}</li>`).join('')}</ul></div>`;
  }
  if (highlightTerm && highlightTerm.length >= 2) {
    const safeH = escHtml(highlightTerm);
    html = html.split(safeH).join(`<mark class="drawer-hl">${safeH}</mark>`);
  }
  body.innerHTML = html;

  $('btnReaderGoEssays')?.addEventListener('click', () => nav.jumpToChapterEssays(chId));
  if (highlightTerm) {
    setTimeout(() => {
      const m = body.querySelector('.drawer-hl');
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

  const hl = (txt) => escHtml(txt).split(escHtml(q)).join(`<span class="hl">${escHtml(q)}</span>`);

  let html = `<div class="card"><h3>🔎 “${escHtml(q)}” 全书检索：命中 ${out.concepts.length} 个核心概念 · ${out.reviewQuestions.length} 道课后大题 · ${out.mcqs.length} 道必考选择 · ${out.chunks.length} 处教材原文</h3></div>`;

  if (out.concepts.length) {
    html += `<div class="card"><h3>🧩 命中核心概念（${out.concepts.length}）</h3>`;
    out.concepts.forEach((c) => {
      html += `<div class="reader-box" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
        <div><strong>${hl(c.name)}</strong><div class="text-xs muted">${hl(c.summary)}</div></div>
        <button class="btn btn-xs btn-soft" data-sr-concept="${escHtml(c.name)}">查看概念 →</button>
      </div>`;
    });
    html += `</div>`;
  }

  if (out.reviewQuestions.length) {
    html += `<div class="card"><h3>🧠 命中课后大题精答（${out.reviewQuestions.length}）</h3>`;
    out.reviewQuestions.forEach((rq) => {
      html += `<div class="reader-box">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <div><span class="pill pill-red">${escHtml(rq.tier)}</span> <strong>${hl(rq.question)}</strong></div>
          <button class="btn btn-xs btn-primary" data-sr-essay="${rq.id}">去背本题 →</button>
        </div>
        <p style="margin:6px 0 0;font-size:13px;">${hl(rq.answerPoints[0].replace(/\{\{|\}\}/g, ''))}</p>
      </div>`;
    });
    html += `</div>`;
  }

  if (out.mcqs.length) {
    html += `<div class="card"><h3>🎯 命中 151 必考选择题（${out.mcqs.length}）</h3>`;
    out.mcqs.forEach((m) => {
      const ansOpt = m.options.find((o) => o.key === m.answer);
      html += `<div class="reader-box">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <div><strong>#${m.id}</strong> ${hl(m.stem)}</div>
          <button class="btn btn-xs btn-blue" data-sr-mcq="${m.id}">定位刷题 →</button>
        </div>
        <div style="margin-top:4px;color:var(--green);font-weight:600;">答案：${m.answer}. ${hl(ansOpt?.text || '')}</div>
      </div>`;
    });
    html += `</div>`;
  }

  if (out.chunks.length) {
    html += `<div class="card"><h3>📖 命中教材原文切片（${out.chunks.length}）</h3>`;
    out.chunks.forEach((c) => {
      html += `<div class="reader-box">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
          <div class="q-badges"><span class="pill pill-blue">${escHtml(c.breadcrumb.join(' › '))}</span><span class="pill pill-gray">P${c.pageStart}</span></div>
          <div style="display:flex;gap:6px;">
            <button class="page-ref-btn" data-sr-chunk="${c.chunkId}">📖 侧栏高亮上下文</button>
            <button class="btn btn-xs btn-ghost" data-sr-ch="${c.chapterId}">全屏读本章 →</button>
          </div>
        </div>
        <p style="margin:0;">${hl(c.text)}</p>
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
