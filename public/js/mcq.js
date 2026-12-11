import { bindRelatedLinks } from './navigation.js';
import { $, alignBelowHeader, escHtml, state, saveProgress, showToast, nav } from './state.js';

// Two-step 3-second guard on #btnMcqNewRound (capture phase intercepts app.js listener without modifying app.js)
let newRoundGuardBound = false;
let newRoundTimer = null;
let mcqNavSyncBound = false;
// Per-session retry answers for 'wrong' mode so wrong questions open fresh and answerable
let wrongSessionAnswered = {};

function ensureMcqNavSync() {
  if (mcqNavSyncBound) return;
  mcqNavSyncBound = true;
  // Bubble phase runs after app.js updates state.mcqCursor and calls renderMcq()
  document.addEventListener('click', (e) => {
    const btn = e.target?.closest?.('#btnMcqPrev, #btnMcqNext');
    if (!btn) return;
    if (state.currentView === 'mcq') nav.syncUrl(true);
  });
}

function ensureNewRoundGuard() {
  if (newRoundGuardBound) return;
  newRoundGuardBound = true;
  document.addEventListener(
    'click',
    (e) => {
      const btn = e.target?.closest?.('#btnMcqNewRound');
      if (!btn) return;
      const answeredCount = Object.keys(state.progress?.mcq?.answered || {}).length;
      if (answeredCount === 0) {
        e.stopImmediatePropagation();
        e.preventDefault();
        showToast('本轮尚未作答，无需开启新一轮');
        return;
      }

      if (btn.dataset.confirmArmed === '1') {
        clearTimeout(newRoundTimer);
        btn.dataset.confirmArmed = '';
        btn.textContent = '开启新一轮';
        btn.classList.remove('btn-primary');
        btn.classList.add('btn-soft');
        return; // Let app.js execute the reset
      }

      e.stopImmediatePropagation();
      e.preventDefault();
      btn.dataset.confirmArmed = '1';
      btn.textContent = '再次点击确认清空';
      btn.classList.remove('btn-soft');
      btn.classList.add('btn-primary');
      showToast('3 秒内再次点击确认开启新一轮（将清空本轮作答，错题本保留）');

      clearTimeout(newRoundTimer);
      newRoundTimer = setTimeout(() => {
        btn.dataset.confirmArmed = '';
        btn.textContent = '开启新一轮';
        btn.classList.remove('btn-primary');
        btn.classList.add('btn-soft');
      }, 3000);
    },
    true
  );
}

ensureNewRoundGuard();
ensureMcqNavSync();

export function buildMcqQueue(resetCursor = true, targetMcqId = null) {
  clearTimeout(state.autoNextTimer);
  let list = state.data.mcqBank.questions.slice();
  if (state.mcqChapter !== 'all') list = list.filter((q) => q.chapterId === state.mcqChapter);
  if (state.mcqMode === 'wrong') {
    if (resetCursor) wrongSessionAnswered = {};
    const ws = new Set(state.progress.mcq.wrongIds || []);
    list = list.filter((q) => ws.has(q.id));
  } else if (state.mcqMode === 'star') {
    const ss = new Set(state.progress.mcq.starIds || []);
    list = list.filter((q) => ss.has(q.id));
  } else if (state.mcqMode === 'shuffle') {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
  }
  state.mcqQueue = list.map((q) => q.id);

  if (targetMcqId != null) {
    const idx = state.mcqQueue.indexOf(targetMcqId);
    state.mcqCursor = idx >= 0 ? idx : 0;
  } else if (resetCursor) {
    if (state.mcqMode === 'seq') {
      const firstUn = state.mcqQueue.findIndex((id) => !state.progress.mcq.answered[id]);
      state.mcqCursor = firstUn >= 0 ? firstUn : 0;
    } else {
      state.mcqCursor = 0;
    }
  } else if (state.mcqCursor >= state.mcqQueue.length) {
    state.mcqCursor = Math.max(0, state.mcqQueue.length - 1);
  }
  renderMcq();
}

export function renderMcq() {
  ensureNewRoundGuard();
  ensureMcqNavSync();
  document.querySelectorAll('#mcqModes .chip').forEach((b) => b.classList.toggle('active', b.dataset.mode === state.mcqMode));
  if ($('mcqChapterFilter')) $('mcqChapterFilter').value = state.mcqChapter;

  // Ensure Next button always uses .btn-primary rather than .btn-dark
  const nextBtn = $('btnMcqNext');
  if (nextBtn) {
    nextBtn.classList.remove('btn-dark');
    nextBtn.classList.add('btn-primary');
  }

  if (!state.mcqQueue.length) {
    $('mcqEmpty').classList.remove('hidden');
    $('mcqCard').classList.add('hidden');
    $('mcqEmptyTitle').textContent = state.mcqMode === 'wrong' ? '错题本已清空！' : '当前筛选暂无题目';
    $('mcqEmptyDesc').textContent = '切换其他模式继续冲刺。';
    return;
  }
  $('mcqEmpty').classList.add('hidden');
  $('mcqCard').classList.remove('hidden');

  const q = state.data.mcqBank.questions.find((x) => x.id === state.mcqQueue[state.mcqCursor]);
  if (!q) return;

  const isWrongMode = state.mcqMode === 'wrong';
  const userAns = isWrongMode ? wrongSessionAnswered[q.id] : state.progress.mcq.answered[q.id];
  const isMem = state.mcqMode === 'memorize';
  const revealed = isMem || Boolean(userAns);
  const isStar = (state.progress.mcq.starIds || []).includes(q.id);
  const isWrong = (state.progress.mcq.wrongIds || []).includes(q.id);

  $('mcqPos').textContent = `第 ${state.mcqCursor + 1} / ${state.mcqQueue.length} 题`;
  $('mcqOrigId').textContent = `原题 #${q.id}`;
  $('mcqChapterBadge').textContent = `${q.chapterTitle} · ${q.pageRef || ''}`;
  const stem = $('mcqStem');
  if (stem.dataset.id !== String(q.id) && stem.getBoundingClientRect().top < 0) alignBelowHeader($('mcqCard'));
  stem.dataset.id = q.id;
  stem.textContent = q.stem;
  $('btnMcqStar').textContent = isStar ? '★ 已收藏' : '☆ 收藏';
  $('btnMcqRmWrong').classList.toggle('hidden', !isWrong);

  const optsEl = $('mcqOptions');
  optsEl.innerHTML = '';
  (q.options || []).forEach((o) => {
    const btn = document.createElement('button');
    btn.className = 'opt-btn';
    if (revealed) {
      if (o.key === q.answer) btn.classList.add('correct');
      else if (userAns === o.key) btn.classList.add('wrong');
      btn.disabled = true;
    }
    btn.innerHTML = `<span class="opt-key">${escHtml(o.key)}</span><span>${escHtml(o.text)}</span>`;
    if (!revealed) btn.addEventListener('click', () => handleMcqAnswer(q, o.key));
    optsEl.appendChild(btn);
  });

  const fb = $('mcqFeedback');
  if (revealed) {
    fb.onpointerdown = () => clearTimeout(state.autoNextTimer);
    fb.onfocusin = () => clearTimeout(state.autoNextTimer);
    fb.classList.remove('hidden', 'ok', 'bad');
    const isRight = isMem || userAns === q.answer;
    fb.classList.add(isRight ? 'ok' : 'bad');
    const ansOpt = (q.options || []).find((o) => o.key === q.answer);
    $('mcqFeedbackTitle').textContent = isMem
      ? `标准答案：${q.answer}. ${ansOpt?.text || ''}`
      : isRight
      ? (isWrongMode
          ? `✓ 攻坚成功！（答案：${q.answer}）可点右上角「移出错题本」`
          : `✓ 回答正确！（答案：${q.answer}）`)
      : `✗ 答错了，已记入错题本。正确答案：${q.answer}. ${ansOpt?.text || ''}`;

    // Inject/toggle single-question "↻ 重做本题" button for any answered card
    let retryBtn = $('btnMcqRetryOne');
    const jumpTbBtn = $('btnJumpTextbook');
    if (!retryBtn && jumpTbBtn && jumpTbBtn.parentElement) {
      retryBtn = document.createElement('button');
      retryBtn.id = 'btnMcqRetryOne';
      retryBtn.type = 'button';
      retryBtn.className = 'btn btn-xs btn-secondary';
      retryBtn.textContent = '↻ 重做本题';
      jumpTbBtn.parentElement.insertBefore(retryBtn, jumpTbBtn);
    }
    if (retryBtn) {
      retryBtn.classList.toggle('hidden', isMem);
      retryBtn.onclick = () => {
        clearTimeout(state.autoNextTimer);
        if (isWrongMode) {
          delete wrongSessionAnswered[q.id];
        } else {
          delete state.progress.mcq.answered[q.id];
          saveProgress();
        }
        renderMcq();
      };
    }
    const excerptText = q.textbookExcerpt || '';
    $('mcqFeedbackExcerpt').textContent = `【教材依据 ${q.pageRef || ''}】${excerptText}`;
    $('btnJumpTextbook').textContent = '对照教材原文';
    $('btnJumpTextbook').onclick = () => nav.openTextbook({
      chunkId: q.chunkId,
      chapterId: q.chapterId,
      pageRef: q.pageRef,
      excerpt: excerptText,
      keywords: [ansOpt?.text || ''],
      sourceLabel: `必考选择题 #${q.id} · 教材原文依据`,
    });

    // Bidirectional penetration to linked Essay
    const linkedEssayIds = (state.data.crossLinks?.mcqToQuestions || {})[q.id] || [];
    const essayBtn = $('btnMcqJumpEssay');
    const essays = linkedEssayIds.map((id) => state.data.textbookReviewBank.questions.find((item) => item.id === id))
      .filter(Boolean).map((item) => ({ id: item.id, label: item.question }));
    essayBtn.classList.toggle('hidden', !essays.length);
    essayBtn.textContent = '关联大题 (' + essays.length + ') ' + (essays.length > 1 ? '▾' : '→');
    bindRelatedLinks(essayBtn, $('mcqRelatedEssays'), essays, nav.jumpToEssay);
  } else {
    fb.classList.add('hidden');
  }

  $('btnMcqPrev').disabled = state.mcqCursor <= 0;
  if (nextBtn) nextBtn.disabled = state.mcqCursor >= state.mcqQueue.length - 1;
}

export function handleMcqAnswer(q, chosen) {
  clearTimeout(state.autoNextTimer);
  if (state.mcqMode === 'wrong') {
    wrongSessionAnswered[q.id] = chosen;
  }
  state.progress.mcq.answered[q.id] = chosen;
  if (chosen !== q.answer && !state.progress.mcq.wrongIds.includes(q.id)) {
    state.progress.mcq.wrongIds.push(q.id);
  }
  saveProgress();
  renderMcq();
  if (chosen === q.answer && $('mcqAutoNext')?.checked && state.mcqCursor < state.mcqQueue.length - 1) {
    state.autoNextTimer = setTimeout(() => {
      if (state.currentView !== 'mcq') return;
      if (state.mcqCursor >= state.mcqQueue.length - 1) return;
      state.mcqCursor++;
      renderMcq();
      nav.syncUrl(true);
    }, 450);
  }
}

export function openSheet() {
  const modal = $('sheetModal');
  const grid = $('sheetGrid');
  if (!modal || !grid) return;

  const qMap = new Map(state.data.mcqBank.questions.map((x) => [x.id, x]));
  let okCount = 0;
  let badCount = 0;

  grid.innerHTML = '';
  state.mcqQueue.forEach((id, idx) => {
    const q = qMap.get(id);
    const ans = state.mcqMode === 'wrong' ? wrongSessionAnswered[id] : state.progress.mcq.answered[id];
    const btn = document.createElement('button');
    btn.className = 'sheet-num';
    if (idx === state.mcqCursor) btn.classList.add('cur');
    if (ans && q) {
      const right = ans === q.answer;
      btn.classList.add(right ? 'ok' : 'bad');
      if (right) okCount++;
      else badCount++;
    }
    btn.textContent = id;
    btn.addEventListener('click', () => {
      clearTimeout(state.autoNextTimer);
      state.mcqCursor = idx;
      modal.classList.add('hidden');
      renderMcq();
      nav.syncUrl(true);
    });
    grid.appendChild(btn);
  });

  const total = state.mcqQueue.length;
  const answered = okCount + badCount;
  const accuracy = answered ? Math.round((okCount / answered) * 100) : 0;
  const okPct = total ? (okCount / total) * 100 : 0;
  const badPct = total ? (badCount / total) * 100 : 0;

  let summaryBar = $('sheetSummaryBar');
  if (!summaryBar) {
    summaryBar = document.createElement('div');
    summaryBar.id = 'sheetSummaryBar';
    summaryBar.style.cssText = 'flex-shrink:0;padding:10px 16px;border-bottom:1px solid var(--border);background:var(--surface-elev);display:flex;flex-direction:column;gap:8px;';
    grid.parentNode.insertBefore(summaryBar, grid);
  }

  const dot = (bg, border, outline = '') =>
    `<span style="display:inline-block;width:11px;height:11px;border-radius:3px;background:${bg};border:1px solid ${border};${outline}vertical-align:-1px;margin-right:4px;"></span>`;

  summaryBar.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;font-size:12px;">
      <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap;color:var(--text-secondary);">
        <span>${dot('var(--ok)', 'var(--ok)')}已对 (${okCount})</span>
        <span>${dot('var(--accent)', 'var(--accent)')}已错 (${badCount})</span>
        <span>${dot('var(--surface)', 'var(--border-strong)')}未答 (${Math.max(0, total - answered)})</span>
        <span>${dot('var(--surface)', 'var(--border)', 'outline:2px solid var(--text);outline-offset:1px;')}当前</span>
      </div>
      <div class="tabular-nums" style="font-weight:700;color:var(--text);">
        已答 ${answered} / ${total} · 正确率 <span style="color:${answered ? (accuracy >= 85 ? 'var(--ok)' : accuracy >= 60 ? 'var(--warn)' : 'var(--accent)') : 'var(--muted)'};">${answered ? `${accuracy}%` : '—'}</span>
      </div>
    </div>
    <div style="height:6px;border-radius:999px;background:var(--bg-subtle);overflow:hidden;display:flex;">
      <div style="width:${okPct.toFixed(2)}%;background:var(--ok);transition:width 0.25s ease;"></div>
      <div style="width:${badPct.toFixed(2)}%;background:var(--accent);transition:width 0.25s ease;"></div>
    </div>
  `;

  clearTimeout(state.autoNextTimer);
  modal.classList.remove('hidden');
  grid.querySelector('.cur')?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
}

export function handleMcqKeydown(e) {
  if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
  if (state.currentView !== 'mcq') return;
  if ($('sheetModal')?.classList.contains('hidden') === false) return;
  if ($('shortcutsModal')?.classList.contains('hidden') === false) return;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
  if (!state.mcqQueue.length) return;
  const q = state.data.mcqBank.questions.find((x) => x.id === state.mcqQueue[state.mcqCursor]);
  if (!q) return;
  const map = { a: 'A', b: 'B', c: 'C', d: 'D', '1': 'A', '2': 'B', '3': 'C', '4': 'D' };
  const k = map[e.key.toLowerCase()];
  const curAns = state.mcqMode === 'wrong' ? wrongSessionAnswered[q.id] : state.progress.mcq.answered[q.id];
  if (k && state.mcqMode !== 'memorize' && !curAns) {
    handleMcqAnswer(q, k);
  } else if (e.key === 'ArrowRight' && state.mcqCursor < state.mcqQueue.length - 1) {
    clearTimeout(state.autoNextTimer);
    state.mcqCursor++;
    renderMcq();
    nav.syncUrl(true);
  } else if (e.key === 'ArrowLeft' && state.mcqCursor > 0) {
    clearTimeout(state.autoNextTimer);
    state.mcqCursor--;
    renderMcq();
    nav.syncUrl(true);
  } else if (e.key === ' ') {
    e.preventDefault();
    $('btnMcqStar')?.click();
  }
}
