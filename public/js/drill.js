import { $, escHtml, state, saveProgress, showToast, nav } from './state.js';

let selectedMods = new Set();
let selectedPoints = new Set();
let submitted = false;
let currentOrder = [];

function shuffleIds(pool) {
  const arr = pool.map((p) => p.id);
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function resetDrillState(drill) {
  selectedMods = new Set();
  selectedPoints = new Set();
  submitted = false;
  currentOrder = shuffleIds(drill.pointPool);
}

export function renderDrill() {
  const allDrills = state.data.examDrills?.drills || [];
  document.querySelectorAll('#drillTypeFilter .chip').forEach((b) => {
    b.classList.toggle('active', b.dataset.type === state.drillType);
  });

  const filtered = state.drillType === 'ALL' ? allDrills : allDrills.filter((d) => d.type === state.drillType);
  if (!filtered.some((d) => d.id === state.currentDrillId) && filtered.length) {
    state.currentDrillId = filtered[0].id;
    resetDrillState(filtered[0]);
  }

  const sidebar = $('drillSidebar');
  sidebar.innerHTML = '';
  const hist = state.progress.drillHistory || {};

  filtered.forEach((d) => {
    const rec = hist[d.id];
    const btn = document.createElement('button');
    btn.className = `drill-nav-item ${d.id === state.currentDrillId ? 'active' : ''}`;
    btn.innerHTML = `
      <div class="q-badges" style="margin-bottom:4px;">
        <span class="pill ${d.type === '跨章材料题' ? 'pill-purple' : d.type === '论述题' ? 'pill-red' : 'pill-blue'}">${escHtml(d.type)}</span>
        ${rec ? `<span class="pill pill-green">最高 ${rec.bestScore}%</span>` : `<span class="pill pill-gray">未演练</span>`}
      </div>
      <div style="font-weight:600;font-size:13px;">${escHtml(d.title)}</div>
    `;
    btn.addEventListener('click', () => {
      state.currentDrillId = d.id;
      resetDrillState(d);
      nav.syncUrl(false);
      renderDrill();
    });
    sidebar.appendChild(btn);
  });

  const drill = allDrills.find((d) => d.id === state.currentDrillId) || filtered[0];
  if (!drill) return;
  if (!currentOrder.length || !drill.pointPool.some((p) => p.id === currentOrder[0])) {
    currentOrder = shuffleIds(drill.pointPool);
  }

  const pointMap = new Map(drill.pointPool.map((p) => [p.id, p]));
  const mods = state.data.macroArchitecture.modules;
  const main = $('drillMain');

  let scoreHtml = '';
  if (submitted) {
    const truePoints = drill.pointPool.filter((p) => p.correct);
    const hits = truePoints.filter((p) => selectedPoints.has(p.id)).length;
    const falseAlarms = drill.pointPool.filter((p) => !p.correct && selectedPoints.has(p.id)).length;
    const modHits = drill.targetModules.filter((m) => selectedMods.has(m)).length;
    const modWrong = [...selectedMods].filter((m) => !drill.targetModules.includes(m)).length;

    const ptScore = Math.max(0, Math.round(((hits - falseAlarms * 0.5) / truePoints.length) * 80));
    const modScore = Math.max(0, Math.round(((modHits - modWrong * 0.5) / drill.targetModules.length) * 20));
    const totalScore = Math.min(100, ptScore + modScore);

    const linkedQs = drill.linkedQuestionIds
      .map((qid) => state.data.textbookReviewBank.questions.find((q) => q.id === qid))
      .filter(Boolean);

    scoreHtml = `
      <div class="drill-result-panel">
        <div class="card-head" style="margin-bottom:8px;">
          <div>
            <span class="pill ${totalScore >= 80 ? 'pill-green' : totalScore >= 60 ? 'pill-amber' : 'pill-red'}">实战评分：${totalScore} 分</span>
            <strong style="margin-left:8px;font-size:14px;">命中采分点 ${hits}/${truePoints.length} · 误选干扰项 ${falseAlarms} 个</strong>
          </div>
          <div style="display:flex;gap:6px;">
            <button class="btn btn-xs btn-ghost" id="btnRetryDrill">重新演练本题</button>
            <button class="btn btn-xs btn-primary" id="btnNextDrill">下一套实战题 →</button>
          </div>
        </div>
        <div style="background:var(--amber-soft);border:1px dashed var(--amber);border-radius:9px;padding:10px 12px;font-size:13px;margin-bottom:10px;">
          <strong>🚀 跨章拔高升华模板：</strong>${escHtml(drill.crossChapterElevation)}
        </div>
        <div class="cross-row">
          <span class="cross-label">🧠 补弱直达</span>
          ${linkedQs.map((q) => `<button class="ch-link-pill" data-drill-q="${q.id}">[${escHtml(q.chapterTitle)}] ${escHtml(q.question.slice(0, 18))}…</button>`).join('')}
        </div>
      </div>
    `;
  }

  main.innerHTML = `
    <div class="q-badges" style="margin-bottom:8px;">
      <span class="pill pill-red">${escHtml(drill.type)}</span>
      <span class="pill pill-amber">${escHtml(drill.difficulty)}</span>
      <span class="pill pill-gray">涉及 ${drill.targetChapters.length} 个章节</span>
    </div>
    <h2 style="margin:0 0 8px;font-size:18px;">${escHtml(drill.title)}</h2>
    ${drill.material ? `<div class="drill-material-box">${escHtml(drill.material)}</div>` : ''}
    <p style="margin:0 0 12px;font-size:14.5px;font-weight:600;">${escHtml(drill.prompt)}</p>

    <div class="drill-step-title">① 审题定板块（可多选：判断本题属于全书哪几个板块）</div>
    <div class="drill-mod-picks">
      ${mods.map((m) => {
        const isSel = selectedMods.has(m.id);
        let cls = 'drill-mod-btn';
        if (submitted) {
          if (drill.targetModules.includes(m.id)) cls += ' is-right';
          else if (isSel) cls += ' is-wrong';
        } else if (isSel) {
          cls += ' selected';
        }
        return `<button class="${cls}" data-pick-mod="${m.id}" ${submitted ? 'disabled' : ''}>${escHtml(m.spineRole)}</button>`;
      }).join('')}
    </div>

    <div class="drill-step-title">② 组装核心采分点（勾选所有符合2023版教材的采分句，剔除混淆干扰项）</div>
    <div class="drill-point-pool">
      ${currentOrder.map((pid) => {
        const p = pointMap.get(pid);
        if (!p) return '';
        const isSel = selectedPoints.has(p.id);
        let cls = 'drill-point-item';
        let badge = isSel ? '☑' : '☐';
        let extra = '';
        if (submitted) {
          if (p.correct && isSel) {
            cls += ' res-hit';
            badge = '✓';
            extra = `<div class="text-xs" style="color:var(--green);margin-top:5px;display:flex;align-items:center;gap:6px;flex-wrap:wrap;"><span>命中采分点</span><button class="page-ref-btn" data-drill-ref="${p.id}">📖 ${escHtml(p.chapter)} ${escHtml(p.pageRef)} 展开原文</button></div>`;
          } else if (p.correct && !isSel) {
            cls += ' res-miss';
            badge = '△';
            extra = `<div class="text-xs" style="color:var(--amber);margin-top:5px;display:flex;align-items:center;gap:6px;flex-wrap:wrap;"><span>漏选必背采分点</span><button class="page-ref-btn" data-drill-ref="${p.id}">📖 ${escHtml(p.chapter)} ${escHtml(p.pageRef)} 展开原文</button></div>`;
          } else if (!p.correct && isSel) {
            cls += ' res-wrong';
            badge = '✗';
            extra = `<div class="text-xs" style="color:var(--red);margin-top:4px;">误选干扰项：${escHtml(p.whyWrong)}</div>`;
          } else {
            badge = '—';
            extra = `<div class="text-xs muted" style="margin-top:4px;">已成功排除干扰项：${escHtml(p.whyWrong)}</div>`;
          }
        } else if (isSel) {
          cls += ' selected';
        }
        return `
          <button class="${cls}" data-pick-pt="${p.id}" ${submitted ? 'disabled' : ''}>
            <span style="font-weight:800;min-width:18px;">${badge}</span>
            <div style="flex:1;">
              <div>${escHtml(p.text)}</div>
              ${extra}
            </div>
          </button>
        `;
      }).join('')}
    </div>

    ${!submitted ? `
      <div style="margin-top:16px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
        <span class="muted text-xs">已选板块 ${selectedMods.size} 个 · 已勾选采分点 ${selectedPoints.size} 条</span>
        <button class="btn btn-primary" id="btnSubmitDrill">提交批改并对照跨章模板 →</button>
      </div>
    ` : scoreHtml}
  `;

  if (!submitted) {
    main.querySelectorAll('[data-pick-mod]').forEach((b) => {
      b.addEventListener('click', () => {
        const mid = b.dataset.pickMod;
        if (selectedMods.has(mid)) selectedMods.delete(mid);
        else selectedMods.add(mid);
        renderDrill();
      });
    });
    main.querySelectorAll('[data-pick-pt]').forEach((b) => {
      b.addEventListener('click', () => {
        const pid = b.dataset.pickPt;
        if (selectedPoints.has(pid)) selectedPoints.delete(pid);
        else selectedPoints.add(pid);
        renderDrill();
      });
    });
    $('btnSubmitDrill').addEventListener('click', () => {
      if (!selectedPoints.size) {
        showToast('请至少勾选 1 条采分点再提交！');
        return;
      }
      submitted = true;
      const truePoints = drill.pointPool.filter((p) => p.correct);
      const hits = truePoints.filter((p) => selectedPoints.has(p.id)).length;
      const falseAlarms = drill.pointPool.filter((p) => !p.correct && selectedPoints.has(p.id)).length;
      const modHits = drill.targetModules.filter((m) => selectedMods.has(m)).length;
      const modWrong = [...selectedMods].filter((m) => !drill.targetModules.includes(m)).length;
      const score = Math.min(
        100,
        Math.max(0, Math.round(((hits - falseAlarms * 0.5) / truePoints.length) * 80)) +
          Math.max(0, Math.round(((modHits - modWrong * 0.5) / drill.targetModules.length) * 20))
      );

      state.progress.drillHistory = state.progress.drillHistory || {};
      const prev = state.progress.drillHistory[drill.id] || { attempts: 0, bestScore: 0 };
      state.progress.drillHistory[drill.id] = {
        attempts: prev.attempts + 1,
        bestScore: Math.max(prev.bestScore, score),
        lastScore: score,
        lastAt: new Date().toISOString(),
      };
      saveProgress();
      showToast(`批改完成！本题得分 ${score} 分`);
      renderDrill();
    });
  } else {
    $('btnRetryDrill')?.addEventListener('click', () => {
      resetDrillState(drill);
      renderDrill();
    });
    $('btnNextDrill')?.addEventListener('click', () => {
      const idx = filtered.findIndex((x) => x.id === drill.id);
      const next = filtered[(idx + 1) % filtered.length];
      if (next) {
        state.currentDrillId = next.id;
        resetDrillState(next);
        renderDrill();
      }
    });
    main.querySelectorAll('[data-drill-q]').forEach((b) => {
      b.addEventListener('click', () => nav.jumpToEssay(b.dataset.drillQ));
    });
    main.querySelectorAll('[data-drill-ref]').forEach((b) => {
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const pt = pointMap.get(b.dataset.drillRef);
        if (!pt) return;
        const tocMatch = state.data.syllabusToc.find((u) => u.label === pt.chapter);
        nav.openTextbook({
          chapterId: tocMatch?.id || drill.targetChapters[0],
          pageRef: pt.pageRef,
          excerpt: pt.text,
          sourceLabel: `实战演练采分依据 · ${pt.chapter} ${pt.pageRef}`,
        });
      });
    });
  }
}
