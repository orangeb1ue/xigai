import { $, escHtml, state, nav } from './state.js';

const chapterCache = new Map();
const chunkCache = new Map();
let isWide = false;

function extractHighlightTerms(excerpt, keywords = []) {
  const terms = [];
  for (const k of keywords || []) {
    if (k && k.length >= 2) terms.push(k.trim());
  }
  if (excerpt) {
    // Clean ellipsis and split into meaningful clauses for robust highlighting
    const clean = String(excerpt).replace(/^\.+|\.+$/g, '').replace(/\{\{|\}\}/g, '').trim();
    if (clean.length >= 8) {
      // Try exact phrases split by Chinese punctuation
      const parts = clean
        .split(/[。！？；，,：:\n]+/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 6);
      parts.slice(0, 6).forEach((p) => terms.push(p));
      if (!parts.length && clean.length >= 4) terms.push(clean.slice(0, 40));
    }
  }
  // Deduplicate & longest first
  return [...new Set(terms)].sort((a, b) => b.length - a.length);
}

function highlightHtml(rawText, terms) {
  let html = escHtml(rawText || '');
  if (!terms.length) return html;
  let marked = false;
  for (const t of terms) {
    const safeT = escHtml(t);
    if (!safeT || safeT.length < 2) continue;
    if (html.includes(safeT)) {
      html = html.split(safeT).join(`<mark class="drawer-hl">${safeT}</mark>`);
      marked = true;
    }
  }
  // Fallback: if exact clause didn't match due to punctuation variance, try 4-8 char sub-phrases
  if (!marked && terms[0] && terms[0].length >= 10) {
    const sub = escHtml(terms[0].slice(0, 10));
    if (html.includes(sub)) {
      html = html.split(sub).join(`<mark class="drawer-hl">${sub}</mark>`);
    }
  }
  return html;
}

async function fetchChunk(chunkId) {
  if (chunkCache.has(chunkId)) return chunkCache.get(chunkId);
  const res = await fetch(`/api/chunk/${encodeURIComponent(chunkId)}`);
  if (!res.ok) return null;
  const data = await res.json();
  chunkCache.set(chunkId, data);
  return data;
}

async function fetchChapter(chapterId) {
  if (chapterCache.has(chapterId)) return chapterCache.get(chapterId);
  const res = await fetch(`/api/chapter/${encodeURIComponent(chapterId)}`);
  if (!res.ok) return null;
  const data = await res.json();
  chapterCache.set(chapterId, data);
  return data;
}

function parsePageNum(pageRef) {
  const m = String(pageRef || '').match(/\d+/);
  return m ? Number(m[0]) : null;
}

export function closeTextbookDrawer() {
  const drawer = $('textbookDrawer');
  const backdrop = $('drawerBackdrop');
  if (drawer) drawer.classList.add('hidden');
  if (backdrop) backdrop.classList.add('hidden');
  document.body.classList.remove('drawer-open');
}

export function toggleDrawerWide() {
  isWide = !isWide;
  const drawer = $('textbookDrawer');
  if (drawer) drawer.classList.toggle('wide', isWide);
  const btn = $('btnDrawerWide');
  if (btn) btn.textContent = isWide ? '⤡ 窄栏' : '⤢ 宽栏';
}

/**
 * Open the global slide-over Textbook Evidence Drawer.
 * @param {object} opts
 * @param {string} [opts.chunkId] - Exact textbook chunkId (preferred, returns prev+current+next full context)
 * @param {string} [opts.chapterId] - Chapter ID (e.g. 'ch02')
 * @param {string} [opts.pageRef] - Page ref string (e.g. 'P42')
 * @param {string} [opts.excerpt] - Excerpt text to highlight inside the full passage
 * @param {string[]} [opts.keywords] - Extra keywords to highlight
 * @param {string} [opts.sourceLabel] - Header context badge (e.g. '必考选择题 #1 教材依据')
 */
export async function openTextbookDrawer(opts = {}) {
  const drawer = $('textbookDrawer');
  const backdrop = $('drawerBackdrop');
  const body = $('drawerBody');
  const titleEl = $('drawerTitle');
  const metaEl = $('drawerMeta');
  if (!drawer || !body) return;

  drawer.classList.remove('hidden');
  backdrop?.classList.remove('hidden');
  document.body.classList.add('drawer-open');

  titleEl.textContent = opts.sourceLabel || '📖 教材原文关联上下文';
  metaEl.innerHTML = `<span class="pill pill-gray">正在定位教材大段原文...</span>`;
  body.innerHTML = `<div style="padding:28px 0;text-align:center;" class="muted">正在加载教材原文与高亮定位...</div>`;

  const terms = extractHighlightTerms(opts.excerpt, opts.keywords);
  let targetChapterId = opts.chapterId || null;
  let renderedHtml = '';
  let breadcrumbText = '';
  let pageBadge = opts.pageRef || '';

  // Strategy A: Exact chunkId lookup (gives prev + target + next full textbook passages!)
  if (opts.chunkId) {
    const chunkData = await fetchChunk(opts.chunkId);
    if (chunkData?.chunk) {
      const { chunk, prevChunk, nextChunk } = chunkData;
      targetChapterId = chunk.chapterId;
      breadcrumbText = (chunk.breadcrumb || []).join(' › ');
      pageBadge = `P${chunk.pageStart}${chunk.pageEnd && chunk.pageEnd !== chunk.pageStart ? `–P${chunk.pageEnd}` : ''}`;

      renderedHtml += `<div class="drawer-breadcrumb">${escHtml(breadcrumbText)}</div>`;

      if (prevChunk) {
        renderedHtml += `
          <details class="drawer-context-fold">
            <summary>↑ 展开上文段落（${escHtml((prevChunk.breadcrumb || []).slice(-1)[0] || '')} · P${prevChunk.pageStart}）</summary>
            <div class="drawer-context-text">${escHtml(prevChunk.text).replace(/\n+/g, '</p><p>')}</div>
          </details>
        `;
      }

      const paragraphs = String(chunk.text || '').split(/\n+/).filter(Boolean);
      renderedHtml += `
        <div class="drawer-primary-passage">
          <div class="drawer-passage-tag">📍 精准命中教材原文大段 · ${escHtml(pageBadge)}</div>
          ${paragraphs.map((p) => `<p>${highlightHtml(p, terms)}</p>`).join('')}
        </div>
      `;

      if (nextChunk) {
        renderedHtml += `
          <details class="drawer-context-fold" open>
            <summary>↓ 下文延展段落（${escHtml((nextChunk.breadcrumb || []).slice(-1)[0] || '')} · P${nextChunk.pageStart}）</summary>
            <div class="drawer-context-text"><p>${highlightHtml(nextChunk.text, terms).replace(/\n+/g, '</p><p>')}</p></div>
          </details>
        `;
      }
    }
  }

  // Strategy B: Chapter + pageRef / keyword lookup
  if (!renderedHtml && targetChapterId) {
    const unit = await fetchChapter(targetChapterId);
    if (unit) {
      const pageNum = parsePageNum(opts.pageRef);
      pageBadge = opts.pageRef || `P${unit.pageStart}–P${unit.pageEnd}`;
      breadcrumbText = unit.fullTitle;

      // Collect all subsections across chapter
      const blocks = [];
      if (unit.introParagraphs?.length) {
        blocks.push({ title: `${unit.fullTitle} · 导语`, pageStart: unit.pageStart, pageEnd: unit.pageStart, paragraphs: unit.introParagraphs });
      }
      (unit.subsections || []).forEach((sub) => {
        blocks.push({ title: `${sub.label}${sub.title}`, pageStart: sub.pageStart, pageEnd: sub.pageEnd || sub.pageStart, paragraphs: sub.paragraphs || [] });
      });
      (unit.sections || []).forEach((sec) => {
        if (sec.introParagraphs?.length) {
          blocks.push({ title: `${sec.label} ${sec.title}`, pageStart: sec.pageStart, pageEnd: sec.pageEnd, paragraphs: sec.introParagraphs });
        }
        (sec.subsections || []).forEach((sub) => {
          blocks.push({ title: `${sec.label} › ${sub.label}${sub.title}`, pageStart: sub.pageStart, pageEnd: sub.pageEnd || sub.pageStart, paragraphs: sub.paragraphs || [] });
        });
      });

      // Rank blocks by keyword hits and page proximity
      let bestBlock = blocks[0];
      let bestScore = -1;
      for (const b of blocks) {
        const joined = b.paragraphs.join('\n');
        let s = 0;
        for (const t of terms) {
          if (joined.includes(t)) s += 10 + t.length;
        }
        if (pageNum && b.pageStart <= pageNum && pageNum <= (b.pageEnd || b.pageStart + 3)) {
          s += 8;
        }
        if (s > bestScore) {
          bestScore = s;
          bestBlock = b;
        }
      }

      renderedHtml += `<div class="drawer-breadcrumb">${escHtml(unit.fullTitle)}</div>`;
      if (bestBlock) {
        renderedHtml += `
          <div class="drawer-primary-passage">
            <div class="drawer-passage-tag">📍 ${escHtml(bestBlock.title)} · P${bestBlock.pageStart}</div>
            ${bestBlock.paragraphs.map((p) => `<p>${highlightHtml(p, terms)}</p>`).join('')}
          </div>
        `;
      }
      if (unit.learningPoints?.length) {
        renderedHtml += `
          <details class="drawer-context-fold">
            <summary>📌 本章学习要点（${unit.learningPoints.length}条）</summary>
            <ol style="margin:6px 0 0;padding-left:18px;font-size:13px;">${unit.learningPoints.map((x) => `<li>${escHtml(x)}</li>`).join('')}</ol>
          </details>
        `;
      }
    }
  }

  // Cross-linked Exam Index inside the Drawer (同章/同切片关联大题与选择题)
  if (targetChapterId && state.data) {
    const chQs = state.data.textbookReviewBank.questions.filter((q) => q.chapterId === targetChapterId);
    const chunkMcqs = opts.chunkId
      ? state.data.mcqBank.questions.filter((m) => m.chunkId === opts.chunkId)
      : state.data.mcqBank.questions.filter((m) => m.chapterId === targetChapterId).slice(0, 4);

    renderedHtml += `
      <div class="drawer-related-box">
        <div class="drawer-related-title">🔗 本章关联考点引索（点击直达）</div>
        <div style="display:flex;flex-direction:column;gap:5px;margin-bottom:8px;">
          ${chQs.slice(0, 4).map((q) => `
            <button class="inspector-link-item" data-dr-essay="${q.id}">🧠 ${escHtml(q.question)}</button>
          `).join('')}
        </div>
        ${chunkMcqs.length ? `
          <div style="display:flex;flex-wrap:wrap;gap:5px;">
            ${chunkMcqs.slice(0, 6).map((m) => `
              <button class="ch-link-pill" data-dr-mcq="${m.id}">🎯 必考选择 #${m.id}</button>
            `).join('')}
          </div>
        ` : ''}
      </div>
    `;
  }

  const tocUnit = state.data?.syllabusToc?.find((u) => u.id === targetChapterId);
  metaEl.innerHTML = `
    ${tocUnit ? `<span class="pill pill-blue">${escHtml(tocUnit.label)}</span>` : ''}
    ${pageBadge ? `<span class="pill pill-amber">${escHtml(pageBadge)}</span>` : ''}
    ${terms.length ? `<span class="pill pill-green">已自动高亮关联句</span>` : ''}
  `;

  body.innerHTML = renderedHtml || `<p class="muted">未找到对应教材切片。</p>`;

  // Wire full-reader button
  const btnFull = $('btnDrawerOpenFull');
  if (btnFull && targetChapterId) {
    btnFull.classList.remove('hidden');
    btnFull.onclick = () => {
      closeTextbookDrawer();
      nav.jumpToReader(targetChapterId, terms[0] || '');
    };
  } else if (btnFull) {
    btnFull.classList.add('hidden');
  }

  // Wire cross-links inside drawer
  body.querySelectorAll('[data-dr-essay]').forEach((b) => {
    b.addEventListener('click', () => {
      closeTextbookDrawer();
      nav.jumpToEssay(b.dataset.drEssay);
    });
  });
  body.querySelectorAll('[data-dr-mcq]').forEach((b) => {
    b.addEventListener('click', () => {
      closeTextbookDrawer();
      nav.jumpToMcq(Number(b.dataset.drMcq));
    });
  });

  // Auto-scroll smoothly to first highlighted passage!
  setTimeout(() => {
    const firstMark = body.querySelector('.drawer-hl');
    if (firstMark) {
      firstMark.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else {
      body.scrollTop = 0;
    }
  }, 60);
}
