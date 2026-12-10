import { $, alignBelowHeader, escHtml, state, nav } from './state.js';
import { findPassage } from './navigation.js';
import { fetchChunk } from './textbook-drawer.js';

const SUGGESTED_SEARCHES = ['中国式现代化', '两个确立', '新质生产力', '全过程人民民主', '自我革命'];

let reqSeq = 0;

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function splitHighlightTerms(raw) {
  return [...new Set(String(raw || '').trim().split(/\s+/).filter(Boolean))].sort(
    (a, b) => b.length - a.length
  );
}

function highlightPlainText(rawText, terms) {
  const text = String(rawText ?? '');
  if (!terms.length || !text) return escHtml(text);
  const re = new RegExp(terms.map(escapeRegExp).join('|'), 'gi');
  let out = '';
  let lastIdx = 0;
  let m;
  while ((m = re.exec(text)) !== null) {
    if (m.index > lastIdx) out += escHtml(text.slice(lastIdx, m.index));
    out += `<mark class="hl-mark">${escHtml(m[0])}</mark>`;
    lastIdx = m.index + m[0].length;
    if (m[0].length === 0) re.lastIndex++;
  }
  if (lastIdx < text.length) out += escHtml(text.slice(lastIdx));
  return out;
}

function highlightTextNodes(root, terms) {
  if (!root || !terms.length) return;
  const re = new RegExp(terms.map(escapeRegExp).join('|'), 'gi');
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
      if (node.parentElement?.closest('button, script, style, mark')) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    },
  });
  const textNodes = [];
  let cur;
  while ((cur = walker.nextNode())) textNodes.push(cur);

  for (const node of textNodes) {
    const text = node.nodeValue;
    re.lastIndex = 0;
    if (!re.test(text)) continue;
    re.lastIndex = 0;
    const frag = document.createDocumentFragment();
    let lastIdx = 0;
    let m;
    while ((m = re.exec(text)) !== null) {
      if (m.index > lastIdx) {
        frag.appendChild(document.createTextNode(text.slice(lastIdx, m.index)));
      }
      const mark = document.createElement('mark');
      mark.className = 'hl-mark';
      mark.textContent = m[0];
      frag.appendChild(mark);
      lastIdx = m.index + m[0].length;
      if (m[0].length === 0) re.lastIndex++;
    }
    if (lastIdx < text.length) {
      frag.appendChild(document.createTextNode(text.slice(lastIdx)));
    }
    node.parentNode?.replaceChild(frag, node);
  }
}

export async function loadReaderChapter(chId, target = {}) {
  state.readerTarget = target;
  const { chunk, paragraph, highlight = '' } = target;
  const seq = ++reqSeq;
  state.currentReaderChapter = chId;
  $('searchResultsView').classList.add('hidden');
  $('readerShell').classList.remove('hidden');
  $('btnClearSearch').classList.add('hidden');

  document.querySelectorAll('.toc-btn').forEach((b) => b.classList.toggle('active', b.dataset.id === chId));
  const body = $('readerBody');
  body.innerHTML = '<p class="muted" style="text-indent:0;">正在加载本章正文...</p>';

  let u, passage;
  try {
    const res = await fetch(`/api/chapter/${encodeURIComponent(chId)}`);
    if (seq !== reqSeq) return;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    u = await res.json();
    if (seq !== reqSeq) return;
    if (chunk) passage = (await fetchChunk(chunk).catch(() => null))?.chunk;
    if (seq !== reqSeq) return;
  } catch (err) {
    if (seq !== reqSeq) return;
    body.innerHTML = `
      <div class="empty-box" style="padding:36px 16px;font-family:var(--font-sans);">
        <div class="empty-emoji">!</div>
        <h3 style="margin:0 0 6px;">章节正文加载失败</h3>
        <p class="muted text-sm" style="margin:0 0 14px;">未能获取该章节内容（${escHtml(err?.message || '网络异常')}），请稍后重试。</p>
        <button type="button" class="btn btn-primary" id="btnReaderRetry">重新加载本章</button>
      </div>
    `;
    $('btnReaderRetry')?.addEventListener('click', () => loadReaderChapter(chId, target));
    return;
  }

  const chQs = (state.data?.textbookReviewBank?.questions || []).filter((q) => q.chapterId === chId);

  const renderProse = (paras) =>
    (paras || []).map((p) => `<p style="margin:0 0 12px;text-indent:2em;">${escHtml(p)}</p>`).join('');

  let html = `
    <div class="card-head" style="margin-bottom:14px;padding-bottom:10px;border-bottom:1px solid var(--border);">
      <h1 style="margin:0;display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <span>${escHtml(u.fullTitle)}</span>
        <span class="pill pill-gray">P${escHtml(u.pageStart || '')}–P${escHtml(u.pageEnd || '')}</span>
      </h1>
      ${chQs.length ? `<button type="button" class="btn btn-xs btn-primary" id="btnReaderGoEssays">背本章 ${chQs.length} 道课后大题 →</button>` : ''}
    </div>
  `;

  if (u.learningPoints?.length) {
    html += `<div class="reader-box" style="font-family:var(--font-sans);"><strong>本章学习要点</strong><ol style="margin:6px 0 0;padding-left:20px;line-height:1.75;color:var(--text-secondary);">${u.learningPoints.map((x) => `<li>${escHtml(x)}</li>`).join('')}</ol></div>`;
  }
  if (u.introParagraphs?.length) html += renderProse(u.introParagraphs);
  (u.subsections || []).forEach((sub) => {
    html += `<h2>${escHtml((sub.label || '') + (sub.title || ''))} <span class="muted text-xs" style="font-weight:500;">P${escHtml(sub.pageStart || '')}</span></h2>`;
    html += renderProse(sub.paragraphs);
  });
  (u.sections || []).forEach((sec) => {
    html += `<h2>${escHtml((sec.label || '') + ' ' + (sec.title || ''))} <span class="muted text-xs" style="font-weight:500;">P${escHtml(sec.pageStart || '')}–P${escHtml(sec.pageEnd || '')}</span></h2>`;
    html += renderProse(sec.introParagraphs);
    (sec.subsections || []).forEach((sub) => {
      html += `<h3>${escHtml((sub.label || '') + (sub.title || ''))} <span class="muted text-xs" style="font-weight:500;">P${escHtml(sub.pageStart || '')}</span></h3>`;
      html += renderProse(sub.paragraphs);
    });
  });
  if (u.summary) {
    html += `<div class="reader-box"><strong style="font-family:var(--font-sans);">本章小结</strong><p style="margin:6px 0 0;text-indent:2em;">${escHtml(u.summary)}</p></div>`;
  }
  if (u.footnotes?.length) {
    html += `<div class="reader-box" style="font-family:var(--font-sans);"><strong>本章引文脚注（${u.footnotes.length}条）</strong><ul class="text-xs muted" style="margin:6px 0 0;padding-left:18px;line-height:1.7;">${u.footnotes.map((f) => `<li>[P${escHtml(f.page || '')}] ${escHtml(f.text)}</li>`).join('')}</ul></div>`;
  }

  body.innerHTML = html;

  const hlTerms = splitHighlightTerms(highlight);
  if (hlTerms.length) {
    highlightTextNodes(body, hlTerms);
  }

  $('btnReaderGoEssays')?.addEventListener('click', () => nav.jumpToChapterEssays(chId));
  // Limit the landing point to the selected passage, even if the term occurs earlier.
  const paragraphs = [...body.querySelectorAll('p')];
  let destination = paragraph != null ? paragraphs[Number(paragraph)] : null;
  if (passage?.chapterId === chId) {
    destination = findPassage(paragraphs, passage.text);
  }
  if (!destination && hlTerms.length) destination = body.querySelector('.hl-mark');
  if (destination) {
    destination.classList.add('reader-target');
    alignBelowHeader(destination);
  }
}

export async function runGlobalSearch() {
  const q = ($('globalSearchInput')?.value || '').trim();
  if (!q) return;
  window.scrollTo({ top: 0, behavior: 'instant' });
  const seq = ++reqSeq;

  let out;
  try {
    const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
    if (seq !== reqSeq) return;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    out = await res.json();
    if (seq !== reqSeq) return;
  } catch (err) {
    if (seq !== reqSeq) return;
    $('readerShell').classList.add('hidden');
    $('btnClearSearch').classList.remove('hidden');
    const box = $('searchResultsView');
    box.classList.remove('hidden');
    box.innerHTML = `
      <div class="card empty-box">
        <div class="empty-emoji">!</div>
        <h3 style="margin:0 0 6px;">全书检索失败</h3>
        <p class="muted text-sm" style="margin:0 0 14px;">检索“${escHtml(q)}”时发生错误（${escHtml(err?.message || '网络异常')}），请重试。</p>
        <div style="display:flex;justify-content:center;gap:8px;flex-wrap:wrap;">
          <button type="button" class="btn btn-primary" id="btnSearchRetry">重新检索</button>
          <button type="button" class="btn btn-secondary" id="btnSearchErrBack">返回章节阅读</button>
        </div>
      </div>
    `;
    $('btnSearchRetry')?.addEventListener('click', () => runGlobalSearch().then(() => nav.syncUrl(false)));
    $('btnSearchErrBack')?.addEventListener('click', () => {
      if ($('globalSearchInput')) $('globalSearchInput').value = '';
      nav.jumpToReader(state.currentReaderChapter);
    });
    return;
  }

  $('readerShell').classList.add('hidden');
  $('btnClearSearch').classList.remove('hidden');
  const box = $('searchResultsView');
  box.classList.remove('hidden');

  const concepts = out.concepts || [];
  const reviewQuestions = out.reviewQuestions || [];
  const mcqs = out.mcqs || [];
  const chunks = out.chunks || [];

  const totalHits = concepts.length + reviewQuestions.length + mcqs.length + chunks.length;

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
      nav.jumpToReader(state.currentReaderChapter);
    });
    return;
  }

  const hlTerms = splitHighlightTerms(q);
  const hl = (txt) => highlightPlainText(txt, hlTerms);

  let html = `
    <div class="card" style="padding:12px 16px;">
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;">
        <h3 style="margin:0;font-size:14.5px;">“${escHtml(q)}” 全书检索共命中 ${totalHits} 项</h3>
        <div class="q-badges">
          <span class="pill pill-gray">概念 ${concepts.length}</span>
          <span class="pill pill-gray">大题 ${reviewQuestions.length}</span>
          <span class="pill pill-gray">选择 ${mcqs.length}</span>
          <span class="pill pill-gray">原文 ${chunks.length}</span>
        </div>
      </div>
    </div>
  `;

  if (concepts.length) {
    html += `<div class="card"><div class="card-head"><h3>命中核心概念（${concepts.length}）</h3></div>`;
    concepts.forEach((c) => {
      html += `<div class="reader-box" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
        <div style="flex:1;min-width:200px;"><strong>${hl(c.name)}</strong><div class="text-xs muted" style="margin-top:3px;line-height:1.6;">${hl(c.summary || '')}</div></div>
        <button type="button" class="btn btn-xs btn-soft" data-sr-concept="${escHtml(c.name)}">查看概念 →</button>
      </div>`;
    });
    html += `</div>`;
  }

  if (reviewQuestions.length) {
    html += `<div class="card"><div class="card-head"><h3>命中课后大题精答（${reviewQuestions.length}）</h3></div>`;
    reviewQuestions.forEach((rq) => {
      const firstPt = (rq.answerPoints?.[0] || '').replace(/\{\{|\}\}/g, '');
      html += `<div class="reader-box">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;"><span class="pill pill-red">${escHtml(rq.tier)}</span> <strong>${hl(rq.question)}</strong></div>
          <button type="button" class="btn btn-xs btn-primary" data-sr-essay="${escHtml(rq.id)}">去背本题 →</button>
        </div>
        <p style="margin:6px 0 0;font-size:13px;color:var(--text-secondary);line-height:1.65;">${hl(firstPt)}</p>
      </div>`;
    });
    html += `</div>`;
  }

  if (mcqs.length) {
    html += `<div class="card"><div class="card-head"><h3>命中 151 必考选择题（${mcqs.length}）</h3></div>`;
    mcqs.forEach((m) => {
      const ansOpt = (m.options || []).find((o) => o.key === m.answer);
      html += `<div class="reader-box">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
          <div><strong>#${escHtml(m.id)}</strong> ${hl(m.stem)}</div>
          <button type="button" class="btn btn-xs btn-secondary" data-sr-mcq="${escHtml(m.id)}">定位刷题 →</button>
        </div>
        <div style="margin-top:5px;color:var(--ok);font-weight:600;font-size:13px;">答案：${escHtml(m.answer)}. ${hl(ansOpt?.text || '')}</div>
      </div>`;
    });
    html += `</div>`;
  }

  if (chunks.length) {
    html += `<div class="card"><div class="card-head"><h3>命中教材原文切片（${chunks.length}）</h3></div>`;
    chunks.forEach((c) => {
      html += `<div class="reader-box">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;flex-wrap:wrap;margin-bottom:6px;">
          <div class="q-badges"><span class="pill pill-blue">${escHtml((c.breadcrumb || []).join(' › '))}</span><span class="pill pill-gray">P${escHtml(c.pageStart || '')}</span></div>
          <div style="display:flex;gap:6px;align-items:center;">
            <button type="button" class="page-ref-btn" data-sr-chunk="${escHtml(c.chunkId)}">侧栏高亮上下文</button>
            <button type="button" class="btn btn-xs btn-ghost" data-sr-ch="${escHtml(c.chapterId)}" data-reader-chunk="${escHtml(c.chunkId)}">全屏读本章 →</button>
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
      keywords: hlTerms.length ? hlTerms : [q],
      sourceLabel: `检索“${q}” · 教材上下文`,
    }));
  });
  box.querySelectorAll('[data-sr-ch]').forEach((b) => b.addEventListener('click', () => {
    nav.jumpToReader(b.dataset.srCh, { chunk: b.dataset.readerChunk, highlight: q });
  }));
}
