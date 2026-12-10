const SPRINT_TASKS = [
  { id: 'd1_mcq1', day: 'Day 1（今天）', text: '151题顺序通刷第 1 轮（错题自动入本 + 看教材依据）' },
  { id: 'd1_s1_s4', day: 'Day 1（今天）', text: '主动回忆背熟 S1–S4（中国式现代化 / 六个必须坚持 / 自我革命 / 全过程人民民主）' },
  { id: 'd1_wrong', day: 'Day 1（今天）', text: '睡前「错题攻坚」清空今日选择题错题' },
  { id: 'd2_mcq2', day: 'Day 2（明天）', text: '151题「乱序模拟」刷第 2 轮（目标正确率 ≥ 90%）' },
  { id: 'd2_s5_s8', day: 'Day 2（明天）', text: '主动回忆背熟 S5–S8（科教人才 / 文化强国 / 共同富裕 / 社会主要矛盾）' },
  { id: 'd2_a_b', day: 'Day 2（明天）', text: '通读 A级 6 题 + B级 4 题核心关键词与 33 个数字提法矩阵' },
  { id: 'd3_mcq3', day: 'Day 3（考前）', text: '151题乱序第 3 轮 + 错题本与收藏夹全部清零（冲刺 98%+）' },
  { id: 'd3_recall', day: 'Day 3（考前）', text: '开启挖空遮罩，30秒/题口述演练全部 S级 8 题骨架' },
  { id: 'd3_final', day: 'Day 3（考前）', text: '考前 1 小时「背题速刷」扫易混题 + 复盘材料题三段式模板' },
];

const S_HOT_CHAPTERS = new Set(['ch02', 'ch17', 'ch08', 'ch07', 'ch10', 'ch04']);

let data = null;
let progress = null;

// MCQ runtime state
let mcqMode = 'seq';
let mcqChapter = 'all';
let mcqQueue = [];
let mcqCursor = 0;
let autoNextTimer = null;

// Essay runtime state
let essayTier = 'ALL';
let clozeMode = true;

// Reader runtime state
let currentReaderChapter = 'ch00';

const $ = (id) => document.getElementById(id);

function showToast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.add('hidden'), 1800);
}

async function saveProgress() {
  try {
    await fetch('/api/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(progress),
    });
  } catch (e) {
    console.error('Failed to persist progress:', e);
  }
}

function switchView(viewName) {
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === viewName));
  $(`view-${viewName}`).classList.add('active');
  if (viewName === 'dashboard') renderDashboard();
  if (viewName === 'mcq') renderMcq();
  if (viewName === 'essays') renderEssays();
  if (viewName === 'concepts') renderConcepts();
  if (viewName === 'reader') loadReaderChapter(currentReaderChapter);
}

// ==================== 1. DASHBOARD ====================
function renderDashboard() {
  const answered = progress.mcq.answered || {};
  const doneCount = Object.keys(answered).length;
  let correctCount = 0;
  for (const [idStr, ans] of Object.entries(answered)) {
    const q = data.mcqBank.questions.find((x) => x.id === Number(idStr));
    if (q && q.answer === ans) correctCount++;
  }
  const mcqAcc = doneCount ? Math.round((correctCount / doneCount) * 100) : 0;
  const mcqScore = (correctCount / data.mcqBank.totalQuestions) * 45;

  const sEssays = data.essayBank.essays.filter((e) => e.tier === 'S');
  const abEssays = data.essayBank.essays.filter((e) => e.tier !== 'S');
  const sMastered = sEssays.filter((e) => progress.essays[e.id] === 'mastered').length;
  const sFuzzy = sEssays.filter((e) => progress.essays[e.id] === 'fuzzy').length;
  const abMastered = abEssays.filter((e) => progress.essays[e.id] === 'mastered').length;
  const essayScore = ((sMastered + sFuzzy * 0.4) / sEssays.length) * 28 + (abMastered / abEssays.length) * 12;

  const tasksDone = SPRINT_TASKS.filter((t) => progress.sprintTasks[t.id]).length;
  const taskScore = (tasksDone / SPRINT_TASKS.length) * 15;

  const readiness = Math.min(100, Math.round(mcqScore + essayScore + taskScore));

  $('dashReadiness').textContent = `${readiness}%`;
  $('dashReadinessBar').style.width = `${readiness}%`;
  $('kpiRound').textContent = progress.mcq.round || 1;
  $('kpiMcqDone').textContent = doneCount;
  $('kpiMcqAcc').textContent = doneCount ? `${mcqAcc}%` : '--';
  $('kpiWrong').textContent = (progress.mcq.wrongIds || []).length;
  $('kpiSMastered').textContent = sMastered;
  $('kpiABMastered').textContent = abMastered;
  $('kpiTasksDone').textContent = tasksDone;

  // Smart recommendation
  const smartBtn = $('btnSmartGo');
  if ((progress.mcq.wrongIds || []).length >= 5) {
    $('dashNextAction').textContent = `当前错题本积压了 ${progress.mcq.wrongIds.length} 道必考选择题，建议立刻清零错题！`;
    smartBtn.onclick = () => { mcqMode = 'wrong'; mcqChapter = 'all'; buildMcqQueue(true); switchView('mcq'); };
  } else if (doneCount < 151) {
    $('dashNextAction').textContent = `151道必考选择题还剩 ${151 - doneCount} 题未完成，先稳拿选择题 95%+ 保底分！`;
    smartBtn.onclick = () => { mcqMode = 'seq'; mcqChapter = 'all'; buildMcqQueue(true); switchView('mcq'); };
  } else if (sMastered < 8) {
    $('dashNextAction').textContent = `选择题本轮已刷完！还有 ${8 - sMastered} 道 S 级最高概率大题未稳握，立刻进入主动回忆！`;
    smartBtn.onclick = () => { essayTier = 'S'; switchView('essays'); };
  } else {
    $('dashNextAction').textContent = `状态极佳！建议开启 151 题「乱序模拟」第 ${(progress.mcq.round || 1) + 1} 轮冲刺 98%+！`;
    smartBtn.onclick = () => { mcqMode = 'shuffle'; mcqChapter = 'all'; buildMcqQueue(true); switchView('mcq'); };
  }

  // Render 3-day checklist
  const cl = $('sprintChecklist');
  cl.innerHTML = '';
  let lastDay = '';
  SPRINT_TASKS.forEach((t) => {
    if (t.day !== lastDay) {
      const h = document.createElement('div');
      h.className = 'day-group-title';
      h.textContent = t.day;
      cl.appendChild(h);
      lastDay = t.day;
    }
    const done = Boolean(progress.sprintTasks[t.id]);
    const row = document.createElement('label');
    row.className = `task-item ${done ? 'done' : ''}`;
    row.innerHTML = `<input type="checkbox" ${done ? 'checked' : ''} /><span>${t.text}</span>`;
    row.querySelector('input').addEventListener('change', (e) => {
      progress.sprintTasks[t.id] = e.target.checked;
      saveProgress();
      renderDashboard();
    });
    cl.appendChild(row);
  });

  // Render Chapter Heatmap
  const hm = $('chapterHeatmap');
  hm.innerHTML = '';
  const pastSet = new Set(data.pastExam.coveredChapters || []);
  const dist = data.mcqBank.chapterDistribution || {};
  data.syllabusToc.filter((u) => u.id !== 'ch19').forEach((u) => {
    const cnt = dist[u.id] || 0;
    const isHot = S_HOT_CHAPTERS.has(u.id);
    const isPast = pastSet.has(u.id);
    const row = document.createElement('div');
    row.className = 'hm-row';
    row.innerHTML = `
      <span class="hm-title">${u.fullTitle}</span>
      <span class="hm-meta">
        ${isHot ? '<span class="pill pill-red">S级大题热门</span>' : ''}
        ${isPast ? '<span class="pill pill-gray">去年已考</span>' : ''}
        <span class="pill pill-blue">${cnt} 题</span>
      </span>
    `;
    row.addEventListener('click', () => {
      currentReaderChapter = u.id;
      switchView('reader');
    });
    hm.appendChild(row);
  });
}

// ==================== 2. 151 MCQ LAB ====================
function buildMcqQueue(resetCursor = true) {
  let list = data.mcqBank.questions.slice();
  if (mcqChapter !== 'all') list = list.filter((q) => q.chapterId === mcqChapter);
  if (mcqMode === 'wrong') {
    const ws = new Set(progress.mcq.wrongIds || []);
    list = list.filter((q) => ws.has(q.id));
  } else if (mcqMode === 'star') {
    const ss = new Set(progress.mcq.starIds || []);
    list = list.filter((q) => ss.has(q.id));
  } else if (mcqMode === 'shuffle') {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
  }
  mcqQueue = list.map((q) => q.id);
  if (resetCursor) {
    if (mcqMode === 'seq') {
      const firstUn = mcqQueue.findIndex((id) => !progress.mcq.answered[id]);
      mcqCursor = firstUn >= 0 ? firstUn : 0;
    } else {
      mcqCursor = 0;
    }
  } else if (mcqCursor >= mcqQueue.length) {
    mcqCursor = Math.max(0, mcqQueue.length - 1);
  }
  renderMcq();
}

function renderMcq() {
  document.querySelectorAll('#mcqModes .chip').forEach((b) => b.classList.toggle('active', b.dataset.mode === mcqMode));
  if (mcqQueue.length === 0) {
    $('mcqEmpty').classList.remove('hidden');
    $('mcqCard').classList.add('hidden');
    $('mcqEmptyTitle').textContent = mcqMode === 'wrong' ? '错题本已清空！' : '当前筛选暂无题目';
    $('mcqEmptyDesc').textContent = mcqMode === 'wrong' ? '做得太棒了，继续下一轮乱序模拟吧！' : '请切换模式或章节。';
    return;
  }

  $('mcqEmpty').classList.add('hidden');
  $('mcqCard').classList.remove('hidden');

  const q = data.mcqBank.questions.find((x) => x.id === mcqQueue[mcqCursor]);
  const userAns = progress.mcq.answered[q.id];
  const isMem = mcqMode === 'memorize';
  const revealed = isMem || Boolean(userAns);
  const isStar = (progress.mcq.starIds || []).includes(q.id);
  const isWrong = (progress.mcq.wrongIds || []).includes(q.id);

  $('mcqPos').textContent = `第 ${mcqCursor + 1} / ${mcqQueue.length} 题`;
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
    btn.innerHTML = `<span class="opt-key">${o.key}</span><span>${o.text}</span>`;
    if (!revealed) {
      btn.addEventListener('click', () => handleMcqAnswer(q, o.key));
    }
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
      : `✗ 答错了，已自动记入错题本。正确答案：${q.answer}. ${ansOpt?.text || ''}`;
    $('mcqFeedbackExcerpt').textContent = `【教材依据 ${q.pageRef}】${q.textbookExcerpt}`;
    $('btnJumpTextbook').onclick = () => {
      currentReaderChapter = q.chapterId;
      switchView('reader');
    };
  } else {
    fb.classList.add('hidden');
  }

  $('btnMcqPrev').disabled = mcqCursor <= 0;
  $('btnMcqNext').disabled = mcqCursor >= mcqQueue.length - 1;
}

function handleMcqAnswer(q, chosen) {
  clearTimeout(autoNextTimer);
  progress.mcq.answered[q.id] = chosen;
  if (chosen !== q.answer && !progress.mcq.wrongIds.includes(q.id)) {
    progress.mcq.wrongIds.push(q.id);
  }
  saveProgress();
  renderMcq();
  if (chosen === q.answer && $('mcqAutoNext').checked && mcqCursor < mcqQueue.length - 1) {
    autoNextTimer = setTimeout(() => { mcqCursor++; renderMcq(); }, 500);
  }
}

function openSheet() {
  const grid = $('sheetGrid');
  grid.innerHTML = '';
  mcqQueue.forEach((id, idx) => {
    const q = data.mcqBank.questions.find((x) => x.id === id);
    const ans = progress.mcq.answered[id];
    const btn = document.createElement('button');
    btn.className = 'sheet-num';
    if (idx === mcqCursor) btn.classList.add('cur');
    if (ans) btn.classList.add(ans === q.answer ? 'ok' : 'bad');
    btn.textContent = id;
    btn.addEventListener('click', () => {
      mcqCursor = idx;
      $('sheetModal').classList.add('hidden');
      renderMcq();
    });
    grid.appendChild(btn);
  });
  $('sheetModal').classList.remove('hidden');
}

// ==================== 3. ESSAY ACTIVE RECALL LAB ====================
function formatClozeText(raw) {
  return raw.replace(/\{\{(.+?)\}\}/g, (_, kw) => {
    const cls = clozeMode ? 'cloze masked' : 'cloze revealed';
    return `<span class="${cls}" title="点击切换显隐">${kw}</span>`;
  });
}

function renderEssays() {
  document.querySelectorAll('#essayTierTabs .chip').forEach((b) => b.classList.toggle('active', b.dataset.tier === essayTier));
  const box = $('essayList');
  box.innerHTML = '';

  if (essayTier === 'PAST') {
    const header = document.createElement('div');
    header.className = 'card';
    header.innerHTML = `<h3>📜 ${data.pastExam.examTitle}</h3><p class="muted text-xs">题型结构：${data.pastExam.structure}（已考章节大概率轮换，供熟悉出题风格）</p>`;
    box.appendChild(header);
    data.pastExam.items.forEach((item) => {
      const card = document.createElement('div');
      card.className = 'essay-card';
      card.innerHTML = `
        <div class="q-badges">
          <span class="pill pill-gray">${item.type}</span>
          <span class="pill pill-blue">${item.chapterId}</span>
        </div>
        <h3 class="essay-title">${item.title}</h3>
        <p class="muted text-xs" style="margin:4px 0 0;">命题解析：${item.note}</p>
      `;
      box.appendChild(card);
    });
    return;
  }

  const list = data.essayBank.essays.filter((e) => essayTier === 'ALL' || e.tier === essayTier);
  list.forEach((e) => {
    const status = progress.essays[e.id] || 'unstarted';
    const card = document.createElement('div');
    card.className = 'essay-card';
    const tierPill = e.tier === 'S' ? 'pill-red' : e.tier === 'A' ? 'pill-amber' : 'pill-gray';
    card.innerHTML = `
      <div class="essay-head">
        <div>
          <div class="q-badges">
            <span class="pill ${tierPill}">${e.id} · ${e.tier}级预测</span>
            <span class="pill pill-blue">${e.chapterLabel}</span>
            <span class="pill pill-gray">${e.likelyType}</span>
            <span class="pill pill-gray">${e.textbookRef}</span>
          </div>
          <h3 class="essay-title">${e.title}</h3>
        </div>
        <button class="btn btn-xs btn-ghost btn-reveal-card">显隐本题全部挖空</button>
      </div>
      <div class="essay-why">押题依据：${e.whyHot}</div>
      <ul class="essay-points">
        ${e.points.map((pt) => `<li>${formatClozeText(pt)}</li>`).join('')}
      </ul>
      <div class="mastery-bar">
        <span class="muted text-xs">掌握度自评：</span>
        <button class="btn btn-xs ${status === 'unstarted' ? 'btn-dark' : 'btn-ghost'}" data-st="unstarted">未背</button>
        <button class="btn btn-xs ${status === 'fuzzy' ? 'btn-soft' : 'btn-ghost'}" data-st="fuzzy">模糊（需复盘）</button>
        <button class="btn btn-xs ${status === 'mastered' ? 'btn-green' : 'btn-ghost'}" data-st="mastered">✓ 已稳握</button>
        <button class="btn btn-xs btn-ghost btn-go-ch" style="margin-left:auto;">对照本章原文 →</button>
      </div>
    `;

    card.querySelectorAll('.cloze').forEach((sp) => {
      sp.addEventListener('click', () => {
        sp.classList.toggle('masked');
        sp.classList.toggle('revealed');
      });
    });

    card.querySelector('.btn-reveal-card').addEventListener('click', () => {
      const clozes = [...card.querySelectorAll('.cloze')];
      const anyMasked = clozes.some((c) => c.classList.contains('masked'));
      clozes.forEach((c) => {
        c.classList.toggle('masked', !anyMasked);
        c.classList.toggle('revealed', anyMasked);
      });
    });

    card.querySelectorAll('[data-st]').forEach((btn) => {
      btn.addEventListener('click', () => {
        progress.essays[e.id] = btn.dataset.st;
        saveProgress();
        renderEssays();
        showToast(`${e.id} 已标记为「${btn.textContent}」`);
      });
    });

    card.querySelector('.btn-go-ch').addEventListener('click', () => {
      currentReaderChapter = e.chapterId;
      switchView('reader');
    });

    box.appendChild(card);
  });
}

// ==================== 4. 33 CONCEPTS MATRIX ====================
function renderConcepts() {
  const q = ($('conceptSearch').value || '').trim();
  const grid = $('conceptGrid');
  grid.innerHTML = '';
  const items = data.coreConcepts.filter((c) => !q || (c.name + c.summary + c.keywords.join('')).includes(q));
  items.forEach((c) => {
    const card = document.createElement('div');
    card.className = 'concept-card';
    card.innerHTML = `
      <div>
        <div class="q-badges" style="margin-bottom:6px;">
          <span class="pill pill-red">${c.conceptId.toUpperCase()}</span>
          <span class="pill pill-blue">${c.primaryChapterId}</span>
          <span class="pill pill-gray">全书提及 ${c.totalMentions} 处</span>
        </div>
        <h3>${c.name}</h3>
        <p>${c.summary}</p>
      </div>
      <div>
        <button class="btn btn-xs btn-ghost">全书检索原文依据 →</button>
      </div>
    `;
    card.querySelector('button').addEventListener('click', () => {
      switchView('reader');
      $('globalSearchInput').value = c.keywords[0] || c.name;
      runGlobalSearch();
    });
    grid.appendChild(card);
  });
}

// ==================== 5. TEXTBOOK READER & SEARCH ====================
async function loadReaderChapter(chId) {
  currentReaderChapter = chId;
  $('searchResultsView').classList.add('hidden');
  $('readerShell').classList.remove('hidden');
  $('btnClearSearch').classList.add('hidden');

  document.querySelectorAll('.toc-btn').forEach((b) => b.classList.toggle('active', b.dataset.id === chId));
  const body = $('readerBody');
  body.innerHTML = '<p class="muted">正在加载本章清洗正文...</p>';

  const res = await fetch(`/api/chapter/${chId}`);
  const u = await res.json();
  let html = `<h1>${u.fullTitle} <span class="pill pill-gray">P${u.pageStart || ''}–P${u.pageEnd || ''}</span></h1>`;

  if (u.learningPoints?.length) {
    html += `<div class="reader-box"><strong>📌 本章学习要点</strong><ol>${u.learningPoints.map((x) => `<li>${x}</li>`).join('')}</ol></div>`;
  }
  if (u.introParagraphs?.length) {
    html += u.introParagraphs.map((p) => `<p>${p}</p>`).join('');
  }
  (u.subsections || []).forEach((sub) => {
    html += `<h2>${sub.label}${sub.title} <span class="muted text-xs">P${sub.pageStart}</span></h2>`;
    html += (sub.paragraphs || []).map((p) => `<p>${p}</p>`).join('');
  });
  (u.sections || []).forEach((sec) => {
    html += `<h2>${sec.label} ${sec.title} <span class="muted text-xs">P${sec.pageStart}–P${sec.pageEnd}</span></h2>`;
    html += (sec.introParagraphs || []).map((p) => `<p>${p}</p>`).join('');
    (sec.subsections || []).forEach((sub) => {
      html += `<h3>${sub.label}${sub.title} <span class="muted text-xs">P${sub.pageStart}</span></h3>`;
      html += (sub.paragraphs || []).map((p) => `<p>${p}</p>`).join('');
    });
  });
  if (u.summary) {
    html += `<div class="reader-box"><strong>📝 本章小结</strong><p style="margin:6px 0 0;">${u.summary}</p></div>`;
  }
  if (u.reviewQuestions?.length) {
    html += `<div class="reader-box"><strong>❓ 教材课后思考题</strong><ol>${u.reviewQuestions.map((x) => `<li>${x}</li>`).join('')}</ol></div>`;
  }
  if (u.footnotes?.length) {
    html += `<div class="reader-box"><strong>📚 本章引文脚注（${u.footnotes.length}条）</strong><ul class="text-xs muted">${u.footnotes.map((f) => `<li>[P${f.page}] ${f.text}</li>`).join('')}</ul></div>`;
  }
  body.innerHTML = html;
  body.scrollTop = 0;
}

async function runGlobalSearch() {
  const q = ($('globalSearchInput').value || '').trim();
  if (!q) return;
  const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
  const out = await res.json();

  $('readerShell').classList.add('hidden');
  $('btnClearSearch').classList.remove('hidden');
  const box = $('searchResultsView');
  box.classList.remove('hidden');

  const hl = (txt) => txt.split(q).join(`<span class="hl">${q}</span>`);

  let html = `<div class="card"><h3>🔎 “${q}” 全书检索结果：命中 ${out.chunks.length} 处教材原文、${out.mcqs.length} 道必考选择题、${out.essays.length} 道预测大题</h3></div>`;

  if (out.mcqs.length) {
    html += `<div class="card"><h3>🎯 命中 151 必考选择题（${out.mcqs.length}）</h3>`;
    out.mcqs.forEach((m) => {
      const ansOpt = m.options.find((o) => o.key === m.answer);
      html += `<div class="reader-box"><strong>#${m.id}</strong> ${hl(m.stem)}<div style="margin-top:4px;color:var(--green);font-weight:600;">答案：${m.answer}. ${hl(ansOpt?.text || '')}</div></div>`;
    });
    html += `</div>`;
  }

  if (out.chunks.length) {
    html += `<div class="card"><h3>📖 命中教材原文切片（${out.chunks.length}）</h3>`;
    out.chunks.forEach((c) => {
      html += `<div class="reader-box"><div class="q-badges" style="margin-bottom:6px;"><span class="pill pill-blue">${c.breadcrumb.join(' › ')}</span><span class="pill pill-gray">P${c.pageStart}</span></div><p style="margin:0;">${hl(c.text)}</p></div>`;
    });
    html += `</div>`;
  }

  if (!out.mcqs.length && !out.chunks.length) {
    html += `<div class="card empty-box"><p class="muted">未检索到包含“${q}”的内容，请换一个关键词试试。</p></div>`;
  }
  box.innerHTML = html;
}

// ==================== BOOTSTRAP ====================
async function bootstrap() {
  const res = await fetch('/api/bootstrap');
  const payload = await res.json();
  data = payload;
  progress = payload.progress;

  // Main nav
  document.querySelectorAll('#mainNav .nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  // Populate MCQ chapter select
  const sel = $('mcqChapterFilter');
  sel.innerHTML = `<option value="all">全部章节（151题）</option>`;
  const dist = data.mcqBank.chapterDistribution || {};
  data.syllabusToc.forEach((u) => {
    if (dist[u.id]) {
      const opt = document.createElement('option');
      opt.value = u.id;
      opt.textContent = `${u.fullTitle}（${dist[u.id]}题）`;
      sel.appendChild(opt);
    }
  });
  sel.addEventListener('change', () => { mcqChapter = sel.value; buildMcqQueue(true); });

  document.querySelectorAll('#mcqModes .chip').forEach((b) => {
    b.addEventListener('click', () => { mcqMode = b.dataset.mode; buildMcqQueue(true); });
  });

  $('btnMcqPrev').addEventListener('click', () => { if (mcqCursor > 0) { clearTimeout(autoNextTimer); mcqCursor--; renderMcq(); } });
  $('btnMcqNext').addEventListener('click', () => { if (mcqCursor < mcqQueue.length - 1) { clearTimeout(autoNextTimer); mcqCursor++; renderMcq(); } });
  $('btnMcqStar').addEventListener('click', () => {
    const id = mcqQueue[mcqCursor];
    const i = progress.mcq.starIds.indexOf(id);
    if (i >= 0) { progress.mcq.starIds.splice(i, 1); showToast('已取消收藏'); }
    else { progress.mcq.starIds.push(id); showToast('已加入收藏夹'); }
    saveProgress();
    renderMcq();
  });
  $('btnMcqRmWrong').addEventListener('click', () => {
    const id = mcqQueue[mcqCursor];
    progress.mcq.wrongIds = progress.mcq.wrongIds.filter((x) => x !== id);
    saveProgress();
    showToast('已移出错题本');
    if (mcqMode === 'wrong') buildMcqQueue(false); else renderMcq();
  });
  $('btnMcqBackSeq').addEventListener('click', () => { mcqMode = 'seq'; mcqChapter = 'all'; sel.value = 'all'; buildMcqQueue(true); });
  $('btnMcqSheet').addEventListener('click', openSheet);
  $('btnCloseSheet').addEventListener('click', () => $('sheetModal').classList.add('hidden'));
  $('btnMcqNewRound').addEventListener('click', () => {
    progress.mcq.round = (progress.mcq.round || 1) + 1;
    progress.mcq.answered = {};
    saveProgress();
    showToast(`已开启第 ${progress.mcq.round} 轮冲刺（错题本已保留）`);
    buildMcqQueue(true);
  });

  // Essays events
  document.querySelectorAll('#essayTierTabs .chip').forEach((b) => {
    b.addEventListener('click', () => { essayTier = b.dataset.tier; renderEssays(); });
  });
  $('chkClozeMode').addEventListener('change', (e) => { clozeMode = e.target.checked; renderEssays(); });
  $('btnShowTemplate').addEventListener('click', () => $('essayTemplateBox').classList.toggle('hidden'));
  $('btnHideTemplate').addEventListener('click', () => $('essayTemplateBox').classList.add('hidden'));

  // Concepts search
  $('conceptSearch').addEventListener('input', renderConcepts);

  // Reader TOC & Search
  const tocEl = $('readerToc');
  data.syllabusToc.forEach((u) => {
    const b = document.createElement('button');
    b.className = 'toc-btn';
    b.dataset.id = u.id;
    b.textContent = u.fullTitle;
    b.addEventListener('click', () => loadReaderChapter(u.id));
    tocEl.appendChild(b);
  });
  $('btnGlobalSearch').addEventListener('click', runGlobalSearch);
  $('globalSearchInput').addEventListener('keydown', (e) => { if (e.key === 'Enter') runGlobalSearch(); });
  $('btnClearSearch').addEventListener('click', () => {
    $('globalSearchInput').value = '';
    loadReaderChapter(currentReaderChapter);
  });

  // Keyboard shortcuts in MCQ view
  document.addEventListener('keydown', (e) => {
    if (!$('view-mcq').classList.contains('active')) return;
    if (!$('sheetModal').classList.contains('hidden')) return;
    if (!mcqQueue.length) return;
    const q = data.mcqBank.questions.find((x) => x.id === mcqQueue[mcqCursor]);
    const map = { a: 'A', b: 'B', c: 'C', d: 'D', '1': 'A', '2': 'B', '3': 'C', '4': 'D' };
    const k = map[e.key.toLowerCase()];
    if (k && mcqMode !== 'memorize' && !progress.mcq.answered[q.id]) handleMcqAnswer(q, k);
    else if (e.key === 'ArrowRight' && mcqCursor < mcqQueue.length - 1) { mcqCursor++; renderMcq(); }
    else if (e.key === 'ArrowLeft' && mcqCursor > 0) { mcqCursor--; renderMcq(); }
    else if (e.key === ' ') { e.preventDefault(); $('btnMcqStar').click(); }
  });

  buildMcqQueue(true);
  renderDashboard();
}

bootstrap();
