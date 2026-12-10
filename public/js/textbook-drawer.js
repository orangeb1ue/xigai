import { $, escHtml, state, nav } from './state.js';

const chapterCache = new Map();
const chunkCache = new Map();
let isWide = false;
let headerLayoutReady = false;
let openSeq = 0;
let scrollTimer = null;

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function ensureDrawerHeaderLayout() {
  if (headerLayoutReady) return;
  const drawer = $('textbookDrawer');
  if (!drawer) return;
  const head = drawer.querySelector('.drawer-head');
  const topRow = head?.querySelector('.drawer-head-top');
  const titleEl = $('drawerTitle');
  const metaEl = $('drawerMeta');
  const btnFull = $('btnDrawerOpenFull');
  if (!head || !topRow || !titleEl || !metaEl) return;

  // Row 1: Title occupies full left, compact controls (wide + close) stay right without cramping
  topRow.style.alignItems = 'flex-start';
  titleEl.style.flex = '1';
  titleEl.style.minWidth = '0';

  const topActions =
    topRow.querySelector('.drawer-head-actions') ||
    $('btnDrawerClose')?.parentElement ||
    $('btnDrawerWide')?.parentElement;
  if (topActions && topActions !== topRow) {
    topActions.classList.add('drawer-head-actions');
    topActions.style.flexShrink = '0';
  }

  // Row 2: Page/chapter metadata on left, "在全书阅读器打开 →" neatly aligned on right
  let subRow = head.querySelector('.drawer-head-sub');
  if (!subRow) {
    subRow = document.createElement('div');
    subRow.className = 'drawer-head-sub';
    subRow.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;';
    head.appendChild(subRow);
  }
  subRow.appendChild(metaEl);
  if (btnFull) {
    btnFull.textContent = '在全书阅读器打开 →';
    btnFull.style.flexShrink = '0';
    subRow.appendChild(btnFull);
  }

  headerLayoutReady = true;
}

function extractHighlightTerms(excerpt, keywords = []) {
  const terms = [];
  for (const k of keywords || []) {
    if (k && String(k).trim().length >= 2) terms.push(String(k).trim());
  }
  if (excerpt) {
    const clean = String(excerpt).replace(/^\.+|\.+$/g, '').replace(/\{\{|\}\}/g, '').trim();
    if (clean.length >= 8) {
      const parts = clean
        .split(/[。！？；，,：:\n]+/)
        .map((s) => s.trim())
        .filter((s) => s.length >= 6);
      parts.slice(0, 6).forEach((p) => terms.push(p));
      if (!parts.length && clean.length >= 4) terms.push(clean.slice(0, 40));
    }
  }
  return [...new Set(terms)].sort((a, b) => b.length - a.length);
}

function highlightHtml(rawText, terms) {
  const escapedText = escHtml(rawText || '');
  const uniqueTerms = [
    ...new Set((terms || []).map((t) => String(t || '').trim()).filter((t) => t.length >= 2)),
  ].sort((a, b) => b.length - a.length);
  if (!uniqueTerms.length) return escapedText;

  const escaped = uniqueTerms.map((t) => escapeRegExp(escHtml(t))).filter(Boolean);
  if (!escaped.length) return escapedText;

  const re = new RegExp(escaped.join('|'), 'g');
  let marked = false;
  let html = escapedText.replace(re, (m) => {
    marked = true;
    return `<mark class="hl-mark">${m}</mark>`;
  });

  if (!marked && uniqueTerms[0] && uniqueTerms[0].length >= 10) {
    const sub = escHtml(uniqueTerms[0].slice(0, 10));
    if (sub) {
      const subRe = new RegExp(escapeRegExp(sub), 'g');
      html = escapedText.replace(subRe, (m) => `<mark class="hl-mark">${m}</mark>`);
    }
  }
  return html;
}

function renderParagraphs(rawText, terms = []) {
  const paras = String(rawText || '')
    .split(/\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (!paras.length) return '';
  return paras
    .map((p) => `<p>${terms.length ? highlightHtml(p, terms) : escHtml(p)}</p>`)
    .join('');
}

export async function fetchChunk(chunkId) {
  if (chunkCache.has(chunkId)) return chunkCache.get(chunkId);
  const res = await fetch(`/api/chunk/${encodeURIComponent(chunkId)}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  chunkCache.set(chunkId, data);
  return data;
}

async function fetchChapter(chapterId) {
  if (chapterCache.has(chapterId)) return chapterCache.get(chapterId);
  const res = await fetch(`/api/chapter/${encodeURIComponent(chapterId)}`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  chapterCache.set(chapterId, data);
  return data;
}

function parsePageNum(pageRef) {
  const m = String(pageRef || '').match(/\d+/);
  return m ? Number(m[0]) : null;
}

export function closeTextbookDrawer() {
  openSeq++;
  clearTimeout(scrollTimer);
  scrollTimer = null;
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
  if (btn) btn.textContent = isWide ? '窄栏' : '宽栏';
}

/**
 * Open the global slide-over Textbook Evidence Drawer.
 */
export async function openTextbookDrawer(opts = {}) {
  ensureDrawerHeaderLayout();
  const drawer = $('textbookDrawer');
  const backdrop = $('drawerBackdrop');
  const body = $('drawerBody');
  const titleEl = $('drawerTitle');
  const metaEl = $('drawerMeta');
  if (!drawer || !body) return;

  const seq = ++openSeq;
  clearTimeout(scrollTimer);
  scrollTimer = null;

  drawer.classList.remove('hidden');
  backdrop?.classList.remove('hidden');
  document.body.classList.add('drawer-open');

  titleEl.textContent = opts.sourceLabel || '教材原文关联上下文';
  metaEl.innerHTML = `<span class="pill pill-gray">正在定位教材原文...</span>`;
  body.innerHTML = `<div style="padding:28px 0;text-align:center;font-family:var(--font-sans);" class="muted">正在加载教材原文与高亮定位...</div>`;

  const terms = extractHighlightTerms(opts.excerpt, opts.keywords);
  const readerTarget = {};
  let targetChapterId = opts.chapterId || null;
  let renderedHtml = '';
  let breadcrumbText = '';
  let pageBadge = opts.pageRef || '';
  let loadError = null;

  // Strategy A: Exact chunkId lookup (prev + current + next full textbook passages)
  if (opts.chunkId) {
    try {
      const chunkData = await fetchChunk(opts.chunkId);
      if (seq !== openSeq) return;
      if (chunkData?.chunk) {
        const { chunk, prevChunk, nextChunk } = chunkData;
        targetChapterId = chunk.chapterId;
        readerTarget.chunk = chunk.chunkId;
        breadcrumbText = (chunk.breadcrumb || []).join(' › ');
        pageBadge = `P${chunk.pageStart}${chunk.pageEnd && chunk.pageEnd !== chunk.pageStart ? `–P${chunk.pageEnd}` : ''}`;

        renderedHtml += `<div class="drawer-breadcrumb">${escHtml(breadcrumbText)}</div>`;

        if (prevChunk) {
          renderedHtml += `
            <details class="drawer-context-fold">
              <summary>↑ 展开上文段落（${escHtml((prevChunk.breadcrumb || []).slice(-1)[0] || '')} · P${escHtml(prevChunk.pageStart || '')}）</summary>
              <div class="drawer-context-text">${renderParagraphs(prevChunk.text)}</div>
            </details>
          `;
        }

        renderedHtml += `
          <div class="drawer-primary-passage">
            <div class="drawer-passage-tag">精准命中教材原文 · ${escHtml(pageBadge)}</div>
            ${renderParagraphs(chunk.text, terms)}
          </div>
        `;

        if (nextChunk) {
          renderedHtml += `
            <details class="drawer-context-fold" open>
              <summary>↓ 下文延展段落（${escHtml((nextChunk.breadcrumb || []).slice(-1)[0] || '')} · P${escHtml(nextChunk.pageStart || '')}）</summary>
              <div class="drawer-context-text">${renderParagraphs(nextChunk.text, terms)}</div>
            </details>
          `;
        }
      }
    } catch (err) {
      if (seq !== openSeq) return;
      loadError = err;
    }
  }

  // Strategy B: Chapter + pageRef / keyword lookup
  if (!renderedHtml && targetChapterId) {
    try {
      const unit = await fetchChapter(targetChapterId);
      if (seq !== openSeq) return;
      if (unit) {
        loadError = null;
        const pageNum = parsePageNum(opts.pageRef);
        pageBadge = opts.pageRef || `P${unit.pageStart}–P${unit.pageEnd}`;
        breadcrumbText = unit.fullTitle;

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
          readerTarget.paragraph = blocks.slice(0, blocks.indexOf(bestBlock)).reduce((n, block) => n + block.paragraphs.length, 0);
          renderedHtml += `
            <div class="drawer-primary-passage">
              <div class="drawer-passage-tag">${escHtml(bestBlock.title)} · P${escHtml(bestBlock.pageStart || '')}</div>
              ${bestBlock.paragraphs.map((p) => `<p>${highlightHtml(p, terms)}</p>`).join('')}
            </div>
          `;
        }
        if (unit.learningPoints?.length) {
          renderedHtml += `
            <details class="drawer-context-fold">
              <summary>本章学习要点（${unit.learningPoints.length}条）</summary>
              <ol style="margin:6px 0 0;padding-left:18px;font-size:13px;font-family:var(--font-sans);">${unit.learningPoints.map((x) => `<li>${escHtml(x)}</li>`).join('')}</ol>
            </details>
          `;
        }
      }
    } catch (err) {
      if (seq !== openSeq) return;
      loadError = err;
    }
  }

  if (seq !== openSeq) return;

  if (!renderedHtml && loadError) {
    metaEl.innerHTML = `<span class="pill pill-red">加载失败</span>`;
    body.innerHTML = `
      <div class="empty-box" style="padding:36px 12px;font-family:var(--font-sans);">
        <div class="empty-emoji">!</div>
        <h3 style="margin:0 0 6px;">教材原文加载失败</h3>
        <p class="muted text-sm" style="margin:0 0 14px;">未能获取教材内容（${escHtml(loadError?.message || '网络异常')}），请按 Esc 或点击下方按钮关闭侧栏后重试。</p>
        <button type="button" class="btn btn-secondary" id="btnDrawerErrClose">关闭侧栏</button>
      </div>
    `;
    const btnFull = $('btnDrawerOpenFull');
    if (btnFull) btnFull.classList.add('hidden');
    $('btnDrawerErrClose')?.addEventListener('click', closeTextbookDrawer);
    return;
  }

  // Cross-linked Exam Index inside the Drawer
  if (targetChapterId && state.data) {
    const chQs = (state.data.textbookReviewBank?.questions || []).filter((q) => q.chapterId === targetChapterId);
    const chunkMcqs = opts.chunkId
      ? (state.data.mcqBank?.questions || []).filter((m) => m.chunkId === opts.chunkId)
      : (state.data.mcqBank?.questions || []).filter((m) => m.chapterId === targetChapterId).slice(0, 4);

    if (chQs.length || chunkMcqs.length) {
      renderedHtml += `
        <div class="drawer-related-box">
          <div class="drawer-related-title">本章关联考点引索（点击直达）</div>
          ${chQs.length ? `
            <div style="display:flex;flex-direction:column;gap:5px;margin-bottom:${chunkMcqs.length ? '8px' : '0'};">
              ${chQs.map((q) => `
                <button type="button" class="inspector-link-item" data-dr-essay="${escHtml(q.id)}">${escHtml(q.question)}</button>
              `).join('')}
            </div>
          ` : ''}
          ${chunkMcqs.length ? `
            <div style="display:flex;flex-wrap:wrap;gap:5px;">
              ${chunkMcqs.slice(0, 6).map((m) => `
                <button type="button" class="ch-link-pill" data-dr-mcq="${escHtml(m.id)}">必考选择 #${escHtml(m.id)}</button>
              `).join('')}
            </div>
          ` : ''}
        </div>
      `;
    }
  }

  const tocUnit = state.data?.syllabusToc?.find((u) => u.id === targetChapterId);
  metaEl.innerHTML = `
    ${tocUnit ? `<span class="pill pill-blue">${escHtml(tocUnit.label)}</span>` : ''}
    ${pageBadge ? `<span class="pill pill-amber">${escHtml(pageBadge)}</span>` : ''}
    ${terms.length ? `<span class="pill pill-green">已高亮关联句</span>` : ''}
  `;

  body.innerHTML = renderedHtml || `<div class="empty-box" style="padding:36px 12px;font-family:var(--font-sans);"><p class="muted" style="margin:0;">未找到对应教材切片，可尝试在全书阅读器中检索或按 Esc 关闭。</p></div>`;

  // Wire full-reader button (positioned on row 2)
  const btnFull = $('btnDrawerOpenFull');
  if (btnFull && targetChapterId) {
    btnFull.classList.remove('hidden');
    btnFull.onclick = () => {
      closeTextbookDrawer();
      const mark = body.querySelector('.drawer-primary-passage .hl-mark');
      nav.jumpToReader(targetChapterId, { ...readerTarget, highlight: mark?.textContent || '' });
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

  // Auto-scroll smoothly to first highlighted passage
  scrollTimer = setTimeout(() => {
    if (seq !== openSeq) return;
    const firstMark = body.querySelector('.drawer-primary-passage .hl-mark');
    if (firstMark) {
      firstMark.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else {
      body.scrollTop = 0;
    }
  }, 60);
}
