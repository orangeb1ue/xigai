const SPRINT_TASKS = [
  { id: 'd1_map', day: 'Day 1 · 搭骨架', text: '通览「全局思维导图 + 6条跨章桥梁」，建立4大板块整体视角' },
  { id: 'd1_m1_m2', day: 'Day 1 · 搭骨架', text: '用思维导图 + 挖空遮罩攻克板块一、二的核心必背大题（导论–第5章）' },
  { id: 'd1_mcq1', day: 'Day 1 · 搭骨架', text: '151道必考选择题顺序通刷第 1 轮，睡前清空错题本' },
  { id: 'd2_m3', day: 'Day 2 · 破核心', text: '集中攻克板块三「五位一体+科教人才」核心必背大题（第6–12章）' },
  { id: 'd2_m4', day: 'Day 2 · 破核心', text: '攻克板块四「国安/强军/一国两制/外交/全面从严治党」核心必背大题（第13–17章）' },
  { id: 'd2_mcq2', day: 'Day 2 · 破核心', text: '151道必考选择题「乱序模拟」第 2 轮（目标 ≥ 92%）' },
  { id: 'd3_recall', day: 'Day 3 · 稳输出', text: '筛选「仅看未稳握」，对着每题的思维导图骨架口述 30 秒答题提纲' },
  { id: 'd3_concepts', day: 'Day 3 · 稳输出', text: '速览 33 个核心数字提法矩阵 + 考场三段式答题模板' },
  { id: 'd3_mcq3', day: 'Day 3 · 稳输出', text: '151道选择题乱序第 3 轮 + 考前 1 小时「背题速刷」清零易混题' },
];

let data = null;
let progress = null;
let selectedModuleId = 'M1';

// Essay lab state
let essayMod = 'ALL';
let essayCh = 'ALL';
let essayTier = 'ALL';
let essayQuery = '';
let showMindMap = true;
let clozeMode = true;

// MCQ state
let mcqMode = 'seq';
let mcqChapter = 'all';
let mcqQueue = [];
let mcqCursor = 0;
let autoNextTimer = null;

// Reader state
let currentReaderChapter = 'ch00';

const $ = (id) => document.getElementById(id);

function escHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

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
    console.error('Failed to save progress:', e);
  }
}

function switchView(viewName) {
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === viewName));
  $(`view-${viewName}`).classList.add('active');
  if (viewName === 'architecture') renderArchitecture();
  if (viewName === 'essays') renderEssays();
  if (viewName === 'mcq') renderMcq();
  if (viewName === 'concepts') renderConcepts();
  if (viewName === 'reader') loadReaderChapter(currentReaderChapter);
}

// ==================== 1. GLOBAL ARCHITECTURE & MACRO MIND MAP ====================
function renderMacroSvg() {
  const mods = data.macroArchitecture.modules;
  const tocMap = new Map(data.syllabusToc.map((u) => [u.id, u]));
  const W = 1040;
  const H = 430;
  const rootX = 24, rootY = 175, rootW = 190, rootH = 80;
  const modX = 285, modW = 240, modH = 74;
  const chX = 595, chW = 420;

  let svg = `<svg viewBox="0 0 ${W} ${H}" width="100%" style="min-width:760px;height:auto;display:block;">`;

  // Root node
  svg += `
    <g class="mm-node" data-action="all">
      <rect x="${rootX}" y="${rootY}" width="${rootW}" height="${rootH}" rx="14" fill="#0f172a"/>
      <text x="${rootX + rootW / 2}" y="${rootY + 34}" text-anchor="middle" fill="#fff" font-size="14" font-weight="700">习概全书知识体系</text>
      <text x="${rootX + rootW / 2}" y="${rootY + 55}" text-anchor="middle" fill="#cbd5e1" font-size="11">1个总纲 · 4大板块 · 18单元</text>
    </g>
  `;

  mods.forEach((m, idx) => {
    const my = 20 + idx * 102;
    const isSel = selectedModuleId === m.id;
    const strokeW = isSel ? 3 : 1.5;

    // Curve root -> module
    const x1 = rootX + rootW, y1 = rootY + rootH / 2;
    const x2 = modX, y2 = my + modH / 2;
    const cx = (x1 + x2) / 2;
    svg += `<path d="M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${y2}, ${x2} ${y2}" fill="none" stroke="${m.color}" stroke-width="${isSel ? 3 : 1.8}" opacity="${isSel ? 1 : 0.55}"/>`;

    // Module box
    svg += `
      <g class="mm-node" data-mod="${m.id}">
        <rect x="${modX}" y="${my}" width="${modW}" height="${modH}" rx="12" fill="${isSel ? m.color : '#fff'}" stroke="${m.color}" stroke-width="${strokeW}"/>
        <text x="${modX + 14}" y="${my + 29}" fill="${isSel ? '#fff' : '#0f172a'}" font-size="13" font-weight="700">${escHtml(m.name)}</text>
        <text x="${modX + 14}" y="${my + 51}" fill="${isSel ? '#f8fafc' : '#64748b'}" font-size="11">${escHtml(m.subtitle)}</text>
      </g>
    `;

    // Curve module -> chapters box
    const bx1 = modX + modW, by1 = my + modH / 2;
    const bx2 = chX, by2 = my + modH / 2;
    svg += `<line x1="${bx1}" y1="${by1}" x2="${bx2}" y2="${by2}" stroke="${m.color}" stroke-width="${isSel ? 2.5 : 1.5}" opacity="0.65"/>`;

    // Chapters pill strip
    const chLabels = m.chapters.map((cid) => {
      const u = tocMap.get(cid);
      return u ? `${u.label}` : cid;
    });
    const line1 = chLabels.slice(0, 4).join(' · ');
    const line2 = chLabels.slice(4).join(' · ');
    const qCount = data.textbookReviewBank.questions.filter((q) => q.moduleId === m.id).length;

    svg += `
      <g class="mm-node" data-mod="${m.id}">
        <rect x="${chX}" y="${my}" width="${chW}" height="${modH}" rx="12" fill="${isSel ? '#f8fafc' : '#ffffff'}" stroke="${isSel ? m.color : '#e2e8f0'}" stroke-width="${isSel ? 2 : 1}"/>
        <text x="${chX + 14}" y="${my + 27}" fill="#0f172a" font-size="12.5" font-weight="600">${escHtml(line1)}</text>
        <text x="${chX + 14}" y="${my + 48}" fill="#475569" font-size="12">${escHtml(line2 || m.examFocus.slice(0, 30))}</text>
        <rect x="${chX + chW - 86}" y="${my + 10}" width="74" height="22" rx="11" fill="${m.color}" opacity="0.12"/>
        <text x="${chX + chW - 49}" y="${my + 25}" text-anchor="middle" fill="${m.color}" font-size="11" font-weight="700">${qCount} 道大题</text>
      </g>
    `;
  });

  svg += `</svg>`;
  const wrap = $('macroMindMapSvg');
  wrap.innerHTML = svg;
  wrap.querySelectorAll('[data-mod]').forEach((el) => {
    el.addEventListener('click', () => {
      selectedModuleId = el.getAttribute('data-mod');
      renderMacroSvg();
      renderModuleDetail();
    });
  });
}

function renderModuleDetail() {
  const mods = data.macroArchitecture.modules;
  const mod = mods.find((m) => m.id === selectedModuleId) || mods[0];
  const tocMap = new Map(data.syllabusToc.map((u) => [u.id, u]));
  const modQs = data.textbookReviewBank.questions.filter((q) => q.moduleId === mod.id);
  const masteredCount = modQs.filter((q) => progress.reviewMastery[q.id] === 'mastered').length;

  const panel = $('moduleDetailPanel');
  panel.innerHTML = `
    <div class="card-head" style="margin-bottom:8px;">
      <div>
        <span class="pill" style="background:${mod.color}18;color:${mod.color};">${mod.name}</span>
        <strong style="margin-left:8px;font-size:14px;">已稳握 ${masteredCount} / ${modQs.length} 道课后大题</strong>
      </div>
      <button class="btn btn-xs btn-primary" id="btnGoModEssays">专攻本板块全部 ${modQs.length} 道大题 →</button>
    </div>
    <p style="margin:0 0 6px;font-size:13.5px;color:#334155;"><strong>底层逻辑：</strong>${escHtml(mod.coreLogic)}</p>
    <p style="margin:0 0 10px;font-size:12.5px;color:${mod.color};font-weight:600;">🎯 备考定位：${escHtml(mod.examFocus)}</p>
    <div class="module-ch-grid">
      ${mod.chapters.map((cid) => {
        const u = tocMap.get(cid);
        const chQs = data.textbookReviewBank.questions.filter((q) => q.chapterId === cid);
        const chMast = chQs.filter((q) => progress.reviewMastery[q.id] === 'mastered').length;
        const mcqCnt = (data.mcqBank.chapterDistribution || {})[cid] || 0;
        return `
          <div class="ch-mini-card" data-jump-ch="${cid}">
            <div class="ch-mini-title">${escHtml(u ? u.fullTitle : cid)}</div>
            <div class="muted text-xs">课后大题 ${chMast}/${chQs.length} · 选择题 ${mcqCnt}题</div>
          </div>
        `;
      }).join('')}
    </div>
  `;

  $('btnGoModEssays').addEventListener('click', () => {
    essayMod = mod.id;
    essayCh = 'ALL';
    $('essayChapterSelect').value = 'ALL';
    switchView('essays');
  });

  panel.querySelectorAll('[data-jump-ch]').forEach((card) => {
    card.addEventListener('click', () => {
      const cid = card.getAttribute('data-jump-ch');
      essayMod = 'ALL';
      essayCh = cid;
      $('essayChapterSelect').value = cid;
      switchView('essays');
    });
  });
}

function renderArchitecture() {
  // Update KPIs
  const allQs = data.textbookReviewBank.questions;
  const coreQs = allQs.filter((q) => q.tier === '核心必背');
  const coreMastered = coreQs.filter((q) => progress.reviewMastery[q.id] === 'mastered').length;
  const coreFuzzy = coreQs.filter((q) => progress.reviewMastery[q.id] === 'fuzzy').length;
  const allMastered = allQs.filter((q) => progress.reviewMastery[q.id] === 'mastered').length;

  const answered = progress.mcq.answered || {};
  const mcqDone = Object.keys(answered).length;
  let mcqRight = 0;
  for (const [idStr, ans] of Object.entries(answered)) {
    const q = data.mcqBank.questions.find((x) => x.id === Number(idStr));
    if (q && q.answer === ans) mcqRight++;
  }
  const mcqAcc = mcqDone ? Math.round((mcqRight / mcqDone) * 100) : 0;

  // Readiness: 55% Essay mastery (focus!) + 35% 151 MCQ + 10% 3-day tasks
  const tasksDone = SPRINT_TASKS.filter((t) => progress.sprintTasks[t.id]).length;
  const essayScore = ((coreMastered + coreFuzzy * 0.4) / coreQs.length) * 40 + (allMastered / allQs.length) * 15;
  const mcqScore = (mcqRight / data.mcqBank.totalQuestions) * 35;
  const taskScore = (tasksDone / SPRINT_TASKS.length) * 10;
  const readiness = Math.min(100, Math.round(essayScore + mcqScore + taskScore));

  $('dashReadiness').textContent = `${readiness}%`;
  $('dashReadinessBar').style.width = `${readiness}%`;
  $('kpiCoreMastered').textContent = coreMastered;
  $('kpiAllMastered').textContent = allMastered;
  $('kpiRound').textContent = progress.mcq.round || 1;
  $('kpiMcqDone').textContent = mcqDone;
  $('kpiMcqAcc').textContent = mcqDone ? `${mcqAcc}%` : '--';
  $('kpiWrong').textContent = (progress.mcq.wrongIds || []).length;

  const smartBtn = $('btnSmartGo');
  if (coreMastered < 36) {
    $('dashNextAction').textContent = `主攻大题：还有 ${36 - coreMastered} 道「核心必背」课后大题待稳握，建议看思维导图骨架 + 挖空主动回忆！`;
    smartBtn.textContent = '攻克核心必背大题 →';
    smartBtn.onclick = () => { essayMod = 'ALL'; essayCh = 'ALL'; essayTier = '核心必背'; $('essayTierSelect').value = '核心必背'; $('essayChapterSelect').value = 'ALL'; switchView('essays'); };
  } else if (mcqDone < 151) {
    $('dashNextAction').textContent = `36 道核心必背大题已全部稳握！现在速刷 151 道必考选择题（剩余 ${151 - mcqDone} 题）。`;
    smartBtn.textContent = '继续速刷 151 题 →';
    smartBtn.onclick = () => switchView('mcq');
  } else {
    $('dashNextAction').textContent = `核心大题与选择题首轮均已达成！建议用乱序模拟冲刺 98%+ 并复盘全部 69 道大题思维导图。`;
    smartBtn.textContent = '复盘 69 道大题体系 →';
    smartBtn.onclick = () => { essayTier = 'UNMASTERED'; $('essayTierSelect').value = 'UNMASTERED'; switchView('essays'); };
  }

  // Render 3-day sprint checklist
  const cl = $('sprintChecklist');
  cl.innerHTML = '';
  const days = [...new Set(SPRINT_TASKS.map((t) => t.day))];
  days.forEach((d) => {
    const col = document.createElement('div');
    col.className = 'day-col';
    col.innerHTML = `<div class="day-group-title">${d}</div>`;
    SPRINT_TASKS.filter((t) => t.day === d).forEach((t) => {
      const done = Boolean(progress.sprintTasks[t.id]);
      const lbl = document.createElement('label');
      lbl.className = `task-item ${done ? 'done' : ''}`;
      lbl.innerHTML = `<input type="checkbox" ${done ? 'checked' : ''} /><span>${t.text}</span>`;
      lbl.querySelector('input').addEventListener('change', (e) => {
        progress.sprintTasks[t.id] = e.target.checked;
        saveProgress();
        renderArchitecture();
      });
      col.appendChild(lbl);
    });
    cl.appendChild(col);
  });

  renderMacroSvg();
  renderModuleDetail();

  // Render 6 Knowledge Bridges
  const tocMap = new Map(data.syllabusToc.map((u) => [u.id, u]));
  const bList = $('bridgesList');
  bList.innerHTML = '';
  data.macroArchitecture.bridges.forEach((b) => {
    const card = document.createElement('div');
    card.className = 'bridge-card';
    const allCids = [b.from, ...b.targets];
    card.innerHTML = `
      <div class="bridge-title">${escHtml(b.title)}</div>
      <p class="bridge-desc">${escHtml(b.explanation)}</p>
      <div class="bridge-tags">
        ${allCids.map((cid) => `<button class="ch-link-pill" data-cid="${cid}">${escHtml(tocMap.get(cid)?.label || cid)}大题</button>`).join('')}
      </div>
    `;
    card.querySelectorAll('[data-cid]').forEach((btn) => {
      btn.addEventListener('click', () => {
        essayMod = 'ALL';
        essayCh = btn.dataset.cid;
        essayTier = 'ALL';
        $('essayChapterSelect').value = essayCh;
        $('essayTierSelect').value = 'ALL';
        switchView('essays');
      });
    });
    bList.appendChild(card);
  });

  // Render Past Exam Insight (NO exclusion!)
  const pe = data.pastExam;
  const ins = data.macroArchitecture.examInsight;
  $('pastExamInsight').innerHTML = `
    <p class="muted text-xs" style="margin:0 0 10px;">${escHtml(pe.note || '')}</p>
    <ul style="margin:0 0 12px;padding-left:18px;font-size:13px;color:#334155;">
      ${ins.keyTakeaways.map((k) => `<li style="margin-bottom:5px;">${escHtml(k)}</li>`).join('')}
    </ul>
    ${pe.items.map((it) => `
      <div class="past-item">
        <div class="q-badges" style="margin-bottom:3px;">
          <span class="pill pill-red">${escHtml(it.type)}</span>
          <span class="pill pill-blue">${escHtml(tocMap.get(it.chapterId)?.label || it.chapterId)}</span>
        </div>
        <div style="font-weight:600;font-size:13.5px;">${escHtml(it.title)}</div>
        <div class="muted text-xs">${escHtml(it.note)}</div>
      </div>
    `).join('')}
  `;
}

// ==================== 2. 69 TEXTBOOK REVIEW ESSAYS + PER-QUESTION SVG MIND MAP ====================
function renderQuestionMindMapSvg(mm, accentColor) {
  const branches = mm.branches || [];
  const W = 880;
  const branchHeights = branches.map((b) => Math.max(54, b.items.length * 22 + 16));
  const gap = 12;
  const totalH = branchHeights.reduce((a, b) => a + b, 0) + gap * (branches.length - 1) + 24;
  const rootX = 14, rootW = 195, rootH = 54, rootY = (totalH - rootH) / 2;
  const bX = 265, bW = 165;
  const leafX = 480, leafW = 385;

  let svg = `<svg viewBox="0 0 ${W} ${totalH}" width="100%" style="min-width:640px;height:auto;display:block;">`;

  // Root
  svg += `
    <rect x="${rootX}" y="${rootY}" width="${rootW}" height="${rootH}" rx="11" fill="#0f172a"/>
    <text x="${rootX + rootW / 2}" y="${rootY + 32}" text-anchor="middle" fill="#fff" font-size="12.5" font-weight="700">${escHtml(mm.root.slice(0, 14))}</text>
  `;

  let curY = 12;
  branches.forEach((b, i) => {
    const bh = branchHeights[i];
    const midY = curY + bh / 2;
    // Curve root -> branch
    const x1 = rootX + rootW, y1 = rootY + rootH / 2;
    const cx = (x1 + bX) / 2;
    svg += `<path d="M ${x1} ${y1} C ${cx} ${y1}, ${cx} ${midY}, ${bX} ${midY}" fill="none" stroke="${accentColor}" stroke-width="2" opacity="0.7"/>`;

    // Branch box
    svg += `
      <rect x="${bX}" y="${midY - 19}" width="${bW}" height="38" rx="9" fill="${accentColor}16" stroke="${accentColor}" stroke-width="1.5"/>
      <text x="${bX + bW / 2}" y="${midY + 5}" text-anchor="middle" fill="${accentColor}" font-size="12" font-weight="700">${escHtml(b.label)}</text>
    `;

    // Line branch -> leaf box
    svg += `<line x1="${bX + bW}" y1="${midY}" x2="${leafX}" y2="${midY}" stroke="${accentColor}" stroke-width="1.5" opacity="0.55"/>`;

    // Leaf box
    svg += `<rect x="${leafX}" y="${curY}" width="${leafW}" height="${bh}" rx="9" fill="#ffffff" stroke="#e2e8f0" stroke-width="1.2"/>`;
    b.items.forEach((item, j) => {
      const ty = curY + 21 + j * 21;
      svg += `<text x="${leafX + 12}" y="${ty}" fill="#1e293b" font-size="12">• ${escHtml(item)}</text>`;
    });

    curY += bh + gap;
  });

  svg += `</svg>`;
  return svg;
}

function formatClozeText(raw) {
  return escHtml(raw).replace(/\{\{(.+?)\}\}/g, (_, kw) => {
    const cls = clozeMode ? 'cloze masked' : 'cloze revealed';
    return `<span class="${cls}" title="点击核对关键词">${kw}</span>`;
  });
}

function renderEssays() {
  document.querySelectorAll('#essayModuleTabs .chip').forEach((b) => b.classList.toggle('active', b.dataset.mod === essayMod));
  const modColors = { M1: '#dc2626', M2: '#ea580c', M3: '#2563eb', M4: '#059669' };
  const tocMap = new Map(data.syllabusToc.map((u) => [u.id, u]));

  let list = data.textbookReviewBank.questions.slice();
  if (essayMod !== 'ALL') list = list.filter((q) => q.moduleId === essayMod);
  if (essayCh !== 'ALL') list = list.filter((q) => q.chapterId === essayCh);
  if (essayTier === 'UNMASTERED') list = list.filter((q) => progress.reviewMastery[q.id] !== 'mastered');
  else if (essayTier !== 'ALL') list = list.filter((q) => q.tier === essayTier);
  if (essayQuery) {
    list = list.filter((q) => (q.question + q.chapterTitle + q.answerPoints.join('')).includes(essayQuery));
  }

  $('essayFilterCount').textContent = `当前显示 ${list.length} / 69 道课后大题`;
  const box = $('essayList');
  box.innerHTML = '';

  if (!list.length) {
    box.innerHTML = `<div class="card empty-box"><div class="empty-emoji">🎉</div><h3>当前筛选下没有待攻克的大题</h3><p class="muted">切换筛选条件或全部板块继续复习。</p></div>`;
    return;
  }

  list.forEach((q) => {
    const status = progress.reviewMastery[q.id] || 'unstarted';
    const color = modColors[q.moduleId] || '#2563eb';
    const tierPill = q.tier === '核心必背' ? 'pill-red' : q.tier === '高频重点' ? 'pill-amber' : 'pill-gray';

    const card = document.createElement('div');
    card.className = 'essay-card';
    card.innerHTML = `
      <div class="essay-head">
        <div>
          <div class="q-badges">
            <span class="pill ${tierPill}">${escHtml(q.tier)}</span>
            <span class="pill pill-blue">${escHtml(q.chapterTitle)}</span>
            <span class="pill pill-gray">${escHtml(q.examType)}</span>
          </div>
          <h3 class="essay-title">${escHtml(q.question)}</h3>
        </div>
        <button class="btn btn-xs btn-ghost btn-reveal-card">显隐本题全部挖空</button>
      </div>

      ${showMindMap ? `<div class="q-mindmap-box">${renderQuestionMindMapSvg(q.mindMap, color)}</div>` : ''}

      <ul class="essay-points">
        ${q.answerPoints.map((pt) => `<li>${formatClozeText(pt)}</li>`).join('')}
      </ul>

      ${q.textbookEvidence?.length ? `
        <details class="evidence-details">
          <summary>📖 展开教材原文依据（${q.textbookEvidence.map((e) => e.pageRef).join(' / ')}）</summary>
          ${q.textbookEvidence.map((e) => `
            <div class="evidence-item">
              <div style="font-weight:600;color:#1e293b;margin-bottom:3px;">${escHtml(e.breadcrumb)} · ${escHtml(e.pageRef)}</div>
              <div>${escHtml(e.excerpt)}</div>
            </div>
          `).join('')}
        </details>
      ` : ''}

      <div class="mastery-bar">
        <span class="muted text-xs">掌握度：</span>
        <button class="btn btn-xs ${status === 'unstarted' ? 'btn-dark' : 'btn-ghost'}" data-st="unstarted">未背</button>
        <button class="btn btn-xs ${status === 'fuzzy' ? 'btn-soft' : 'btn-ghost'}" data-st="fuzzy">模糊</button>
        <button class="btn btn-xs ${status === 'mastered' ? 'btn-green' : 'btn-ghost'}" data-st="mastered">✓ 已稳握</button>
        <span class="muted text-xs" style="margin-left:8px;">跨章关联：</span>
        ${(q.crossChapterIds || []).map((cid) => `<button class="ch-link-pill" data-cross="${cid}">${escHtml(tocMap.get(cid)?.label || cid)}</button>`).join('')}
        <button class="btn btn-xs btn-ghost btn-read-ch" style="margin-left:auto;">读本章原文 →</button>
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
        progress.reviewMastery[q.id] = btn.dataset.st;
        saveProgress();
        renderEssays();
        showToast(`已标记为「${btn.textContent}」`);
      });
    });

    card.querySelectorAll('[data-cross]').forEach((btn) => {
      btn.addEventListener('click', () => {
        essayMod = 'ALL';
        essayCh = btn.dataset.cross;
        $('essayChapterSelect').value = essayCh;
        renderEssays();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    });

    card.querySelector('.btn-read-ch').addEventListener('click', () => {
      currentReaderChapter = q.chapterId;
      switchView('reader');
    });

    box.appendChild(card);
  });
}

// ==================== 3. 151 MCQ LAB ====================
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
    } else mcqCursor = 0;
  } else if (mcqCursor >= mcqQueue.length) mcqCursor = Math.max(0, mcqQueue.length - 1);
  renderMcq();
}

function renderMcq() {
  document.querySelectorAll('#mcqModes .chip').forEach((b) => b.classList.toggle('active', b.dataset.mode === mcqMode));
  if (!mcqQueue.length) {
    $('mcqEmpty').classList.remove('hidden');
    $('mcqCard').classList.add('hidden');
    $('mcqEmptyTitle').textContent = mcqMode === 'wrong' ? '错题本已清空！' : '当前筛选暂无题目';
    $('mcqEmptyDesc').textContent = '切换其他模式继续冲刺。';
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
    $('btnJumpTextbook').onclick = () => { currentReaderChapter = q.chapterId; switchView('reader'); };
  } else fb.classList.add('hidden');

  $('btnMcqPrev').disabled = mcqCursor <= 0;
  $('btnMcqNext').disabled = mcqCursor >= mcqQueue.length - 1;
}

function handleMcqAnswer(q, chosen) {
  clearTimeout(autoNextTimer);
  progress.mcq.answered[q.id] = chosen;
  if (chosen !== q.answer && !progress.mcq.wrongIds.includes(q.id)) progress.mcq.wrongIds.push(q.id);
  saveProgress();
  renderMcq();
  if (chosen === q.answer && $('mcqAutoNext').checked && mcqCursor < mcqQueue.length - 1) {
    autoNextTimer = setTimeout(() => { mcqCursor++; renderMcq(); }, 480);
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
    btn.addEventListener('click', () => { mcqCursor = idx; $('sheetModal').classList.add('hidden'); renderMcq(); });
    grid.appendChild(btn);
  });
  $('sheetModal').classList.remove('hidden');
}

// ==================== 4. 33 CONCEPTS ====================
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
        <h3>${escHtml(c.name)}</h3>
        <p>${escHtml(c.summary)}</p>
      </div>
      <div style="display:flex;gap:6px;">
        <button class="btn btn-xs btn-soft btn-c-essay">看相关大题</button>
        <button class="btn btn-xs btn-ghost btn-c-search">查教材原文 →</button>
      </div>
    `;
    card.querySelector('.btn-c-essay').addEventListener('click', () => {
      essayMod = 'ALL';
      essayCh = c.primaryChapterId;
      $('essayChapterSelect').value = essayCh;
      switchView('essays');
    });
    card.querySelector('.btn-c-search').addEventListener('click', () => {
      switchView('reader');
      $('globalSearchInput').value = c.keywords[0] || c.name;
      runGlobalSearch();
    });
    grid.appendChild(card);
  });
}

// ==================== 5. READER & FULL-TEXT SEARCH ====================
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
  let html = `<h1>${escHtml(u.fullTitle)} <span class="pill pill-gray">P${u.pageStart || ''}–P${u.pageEnd || ''}</span></h1>`;
  if (u.learningPoints?.length) {
    html += `<div class="reader-box"><strong>📌 本章学习要点</strong><ol>${u.learningPoints.map((x) => `<li>${escHtml(x)}</li>`).join('')}</ol></div>`;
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
  body.innerHTML = html;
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

  const hl = (txt) => escHtml(txt).split(escHtml(q)).join(`<span class="hl">${escHtml(q)}</span>`);

  let html = `<div class="card"><h3>🔎 “${escHtml(q)}” 全书检索：命中 ${out.reviewQuestions.length} 道课后大题、${out.mcqs.length} 道必考选择、${out.chunks.length} 处教材原文</h3></div>`;

  if (out.reviewQuestions.length) {
    html += `<div class="card"><h3>🧠 命中课后大题精答（${out.reviewQuestions.length}）</h3>`;
    out.reviewQuestions.forEach((rq) => {
      html += `<div class="reader-box"><span class="pill pill-red">${escHtml(rq.tier)}</span> <strong>${hl(rq.question)}</strong><p style="margin:6px 0 0;font-size:13px;">${hl(rq.answerPoints[0].replace(/\{\{|\}\}/g, ''))}</p></div>`;
    });
    html += `</div>`;
  }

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
      html += `<div class="reader-box"><div class="q-badges" style="margin-bottom:6px;"><span class="pill pill-blue">${escHtml(c.breadcrumb.join(' › '))}</span><span class="pill pill-gray">P${c.pageStart}</span></div><p style="margin:0;">${hl(c.text)}</p></div>`;
    });
    html += `</div>`;
  }
  box.innerHTML = html;
}

// ==================== BOOTSTRAP ====================
async function bootstrap() {
  const res = await fetch('/api/bootstrap');
  const payload = await res.json();
  data = payload;
  progress = payload.progress;

  document.querySelectorAll('#mainNav .nav-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  $('btnToggleSprintPlan').addEventListener('click', () => $('sprintDrawer').classList.toggle('hidden'));
  $('btnShowAllModules').addEventListener('click', () => { essayMod = 'ALL'; essayCh = 'ALL'; $('essayChapterSelect').value = 'ALL'; switchView('essays'); });

  // Populate Essay chapter filter
  const eSel = $('essayChapterSelect');
  eSel.innerHTML = `<option value="ALL">全部章节（18单元）</option>`;
  data.syllabusToc.filter((u) => u.id !== 'ch18' && u.id !== 'ch19').forEach((u) => {
    const cnt = data.textbookReviewBank.questions.filter((q) => q.chapterId === u.id).length;
    const opt = document.createElement('option');
    opt.value = u.id;
    opt.textContent = `${u.fullTitle}（${cnt}题）`;
    eSel.appendChild(opt);
  });
  eSel.addEventListener('change', () => { essayCh = eSel.value; renderEssays(); });

  document.querySelectorAll('#essayModuleTabs .chip').forEach((b) => {
    b.addEventListener('click', () => { essayMod = b.dataset.mod; essayCh = 'ALL'; eSel.value = 'ALL'; renderEssays(); });
  });
  $('essayTierSelect').addEventListener('change', (e) => { essayTier = e.target.value; renderEssays(); });
  $('essaySearchInput').addEventListener('input', (e) => { essayQuery = e.target.value.trim(); renderEssays(); });
  $('chkShowMindMap').addEventListener('change', (e) => { showMindMap = e.target.checked; renderEssays(); });
  $('chkClozeMode').addEventListener('change', (e) => { clozeMode = e.target.checked; renderEssays(); });
  $('btnShowTemplate').addEventListener('click', () => $('essayTemplateBox').classList.toggle('hidden'));
  $('btnHideTemplate').addEventListener('click', () => $('essayTemplateBox').classList.add('hidden'));

  // Populate MCQ chapter filter
  const mSel = $('mcqChapterFilter');
  mSel.innerHTML = `<option value="all">全部章节（151题）</option>`;
  const dist = data.mcqBank.chapterDistribution || {};
  data.syllabusToc.forEach((u) => {
    if (dist[u.id]) {
      const opt = document.createElement('option');
      opt.value = u.id;
      opt.textContent = `${u.fullTitle}（${dist[u.id]}题）`;
      mSel.appendChild(opt);
    }
  });
  mSel.addEventListener('change', () => { mcqChapter = mSel.value; buildMcqQueue(true); });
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
  $('btnMcqBackSeq').addEventListener('click', () => { mcqMode = 'seq'; mcqChapter = 'all'; mSel.value = 'all'; buildMcqQueue(true); });
  $('btnMcqSheet').addEventListener('click', openSheet);
  $('btnCloseSheet').addEventListener('click', () => $('sheetModal').classList.add('hidden'));
  $('btnMcqNewRound').addEventListener('click', () => {
    progress.mcq.round = (progress.mcq.round || 1) + 1;
    progress.mcq.answered = {};
    saveProgress();
    showToast(`已开启第 ${progress.mcq.round} 轮冲刺（错题本已保留）`);
    buildMcqQueue(true);
  });

  $('conceptSearch').addEventListener('input', renderConcepts);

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
  $('btnClearSearch').addEventListener('click', () => { $('globalSearchInput').value = ''; loadReaderChapter(currentReaderChapter); });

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
  renderArchitecture();
}

bootstrap();
