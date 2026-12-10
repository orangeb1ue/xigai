import { $, escHtml, state, saveProgress, showToast, nav } from './state.js';

export function buildMcqQueue(resetCursor = true, targetMcqId = null) {
  let list = state.data.mcqBank.questions.slice();
  if (state.mcqChapter !== 'all') list = list.filter((q) => q.chapterId === state.mcqChapter);
  if (state.mcqMode === 'wrong') {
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
  document.querySelectorAll('#mcqModes .chip').forEach((b) => b.classList.toggle('active', b.dataset.mode === state.mcqMode));
  if ($('mcqChapterFilter')) $('mcqChapterFilter').value = state.mcqChapter;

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

  const userAns = state.progress.mcq.answered[q.id];
  const isMem = state.mcqMode === 'memorize';
  const revealed = isMem || Boolean(userAns);
  const isStar = (state.progress.mcq.starIds || []).includes(q.id);
  const isWrong = (state.progress.mcq.wrongIds || []).includes(q.id);

  $('mcqPos').textContent = `第 ${state.mcqCursor + 1} / ${state.mcqQueue.length} 题`;
  $('mcqOrigId').textContent = `原题 #${q.id}`;
  $('mcqChapterBadge').textContent = `${q.chapterTitle} · ${q.pageRef}`;
  $('mcqStem').textContent = q.stem;
  $('btnMcqStar').textContent = isStar ? '★ 已收藏' : '☆ 收藏';
  $('btnMcqRmWrong').classList.toggle('hidden', !isWrong);

  const optsEl = $('mcqOptions');
  optsEl.innerHTML = '';
  q.options.forEach((o) => {
    const btn = document.createElement('button');
    btn.className = 'opt-btn';
    if (revealed) {
      if (o.key === q.answer) btn.classList.add('correct');
      else if (userAns === o.key) btn.classList.add('wrong');
      btn.disabled = true;
    }
    btn.innerHTML = `<span class="opt-key">${o.key}</span><span>${escHtml(o.text)}</span>`;
    if (!revealed) btn.addEventListener('click', () => handleMcqAnswer(q, o.key));
    optsEl.appendChild(btn);
  });

  const fb = $('mcqFeedback');
  if (revealed) {
    fb.classList.remove('hidden', 'ok', 'bad');
    const isRight = isMem || userAns === q.answer;
    fb.classList.add(isRight ? 'ok' : 'bad');
    const ansOpt = q.options.find((o) => o.key === q.answer);
    $('mcqFeedbackTitle').textContent = isMem
      ? `标准答案：${q.answer}. ${ansOpt?.text || ''}`
      : isRight
      ? `✓ 回答正确！（答案：${q.answer}）`
      : `✗ 答错了，已记入错题本。正确答案：${q.answer}. ${ansOpt?.text || ''}`;
    $('mcqFeedbackExcerpt').textContent = `【教材依据 ${q.pageRef}】${q.textbookExcerpt}`;
    $('btnJumpTextbook').textContent = '📖 右侧展开教材原文（高亮）';
    $('btnJumpTextbook').onclick = () => nav.openTextbook({
      chunkId: q.chunkId,
      chapterId: q.chapterId,
      pageRef: q.pageRef,
      excerpt: q.textbookExcerpt,
      keywords: [ansOpt?.text || ''],
      sourceLabel: `必考选择题 #${q.id} · 教材原文依据`,
    });

    // Bidirectional penetration to linked Essay!
    const linkedEssayIds = (state.data.crossLinks?.mcqToQuestions || {})[q.id] || [];
    const essayBtn = $('btnMcqJumpEssay');
    if (linkedEssayIds.length) {
      essayBtn.classList.remove('hidden');
      essayBtn.textContent = `关联大题 (${linkedEssayIds.length}) →`;
      essayBtn.onclick = () => nav.jumpToEssay(linkedEssayIds[0]);
    } else {
      essayBtn.classList.add('hidden');
    }
  } else {
    fb.classList.add('hidden');
  }

  $('btnMcqPrev').disabled = state.mcqCursor <= 0;
  $('btnMcqNext').disabled = state.mcqCursor >= state.mcqQueue.length - 1;
  if (state.currentView === 'mcq') nav.syncUrl(true);
}

export function handleMcqAnswer(q, chosen) {
  clearTimeout(state.autoNextTimer);
  state.progress.mcq.answered[q.id] = chosen;
  if (chosen !== q.answer && !state.progress.mcq.wrongIds.includes(q.id)) {
    state.progress.mcq.wrongIds.push(q.id);
  }
  saveProgress();
  renderMcq();
  if (chosen === q.answer && $('mcqAutoNext').checked && state.mcqCursor < state.mcqQueue.length - 1) {
    state.autoNextTimer = setTimeout(() => {
      state.mcqCursor++;
      renderMcq();
    }, 450);
  }
}

export function openSheet() {
  const grid = $('sheetGrid');
  grid.innerHTML = '';
  state.mcqQueue.forEach((id, idx) => {
    const q = state.data.mcqBank.questions.find((x) => x.id === id);
    const ans = state.progress.mcq.answered[id];
    const btn = document.createElement('button');
    btn.className = 'sheet-num';
    if (idx === state.mcqCursor) btn.classList.add('cur');
    if (ans) btn.classList.add(ans === q.answer ? 'ok' : 'bad');
    btn.textContent = id;
    btn.addEventListener('click', () => {
      state.mcqCursor = idx;
      $('sheetModal').classList.add('hidden');
      renderMcq();
    });
    grid.appendChild(btn);
  });
  $('sheetModal').classList.remove('hidden');
}

export function handleMcqKeydown(e) {
  if (state.currentView !== 'mcq') return;
  if (!$('sheetModal').classList.contains('hidden')) return;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
  if (!state.mcqQueue.length) return;
  const q = state.data.mcqBank.questions.find((x) => x.id === state.mcqQueue[state.mcqCursor]);
  if (!q) return;
  const map = { a: 'A', b: 'B', c: 'C', d: 'D', '1': 'A', '2': 'B', '3': 'C', '4': 'D' };
  const k = map[e.key.toLowerCase()];
  if (k && state.mcqMode !== 'memorize' && !state.progress.mcq.answered[q.id]) {
    handleMcqAnswer(q, k);
  } else if (e.key === 'ArrowRight' && state.mcqCursor < state.mcqQueue.length - 1) {
    clearTimeout(state.autoNextTimer);
    state.mcqCursor++;
    renderMcq();
  } else if (e.key === 'ArrowLeft' && state.mcqCursor > 0) {
    clearTimeout(state.autoNextTimer);
    state.mcqCursor--;
    renderMcq();
  } else if (e.key === ' ') {
    e.preventDefault();
    $('btnMcqStar').click();
  }
}
