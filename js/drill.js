import { $, escHtml, state, saveProgress, showToast, nav } from './state.js';

let selectedMods = new Set();
let selectedPoints = new Set();
let submitted = false;
let currentOrder = [];
let lastRenderedDrillId = null;

const CHECK_SVG = '<svg width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.2 6.2 4.8 8.8 9.8 3.4"/></svg>';

function shuffleIds(pool) {
  const arr = (pool || []).map((p) => p.id);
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
  currentOrder = shuffleIds(drill?.pointPool || []);
}

function computeDrillScore(drill) {
  const pointPool = drill.pointPool || [];
  const targetModules = drill.targetModules || [];
  const truePoints = pointPool.filter((p) => p.correct);
  const hits = truePoints.filter((p) => selectedPoints.has(p.id)).length;
  const falseAlarms = pointPool.filter((p) => !p.correct && selectedPoints.has(p.id)).length;
  const modHits = targetModules.filter((m) => selectedMods.has(m)).length;
  const modWrong = [...selectedMods].filter((m) => !targetModules.includes(m)).length;

  const ptScore = truePoints.length > 0
    ? Math.max(0, Math.round(((hits - falseAlarms * 0.5) / truePoints.length) * 80))
    : 0;
  const modScore = targetModules.length > 0
    ? Math.max(0, Math.round(((modHits - modWrong * 0.5) / targetModules.length) * 20))
    : 0;
  const totalScore = Math.min(100, ptScore + modScore);

  return { truePoints, hits, falseAlarms, modHits, modWrong, ptScore, modScore, totalScore };
}

function renderCheckIndicator(isSel) {
  const baseStyle = [
    'width:18px',
    'height:18px',
    'border-radius:5px',
    'display:inline-flex',
    'align-items:center',
    'justify-content:center',
    'flex-shrink:0',
    'margin-top:2px',
    'transition:background-color 0.14s,border-color 0.14s,color 0.14s',
  ].join(';');
  const stateStyle = isSel
    ? 'background:var(--info);border:1.5px solid var(--info);color:var(--on-info);'
    : 'background:var(--surface);border:1.5px solid var(--border-strong);color:transparent;';
  return `<span class="drill-check-box" aria-hidden="true" style="${baseStyle};${stateStyle}">${isSel ? CHECK_SVG : ''}</span>`;
}

function renderResultBadge(symbol, colorVar, bgVar) {
  const style = [
    'width:20px',
    'height:20px',
    'border-radius:6px',
    'display:inline-flex',
    'align-items:center',
    'justify-content:center',
    'flex-shrink:0',
    'margin-top:1px',
    'font-size:12px',
    'font-weight:800',
    `color:${colorVar}`,
    `background:${bgVar}`,
  ].join(';');
  return `<span aria-hidden="true" style="${style}">${symbol}</span>`;
}

function updateSelectionSummary() {
  const el = $('drillSelectionSummary');
  if (el) {
    el.textContent = `已选板块 ${selectedMods.size} 个 · 已勾选采分点 ${selectedPoints.size} 条`;
  }
}

export function renderDrill() {
  const allDrills = state.data.examDrills?.drills || [];
  document.querySelectorAll('#drillTypeFilter .chip').forEach((b) => {
    b.classList.toggle('active', b.dataset.type === state.drillType);
  });

  const filtered = state.drillType === 'ALL' ? allDrills : allDrills.filter((d) => d.type === state.drillType);
  const sidebar = $('drillSidebar');
  const main = $('drillMain');
  sidebar.innerHTML = '';

  if (!filtered.length) {
    lastRenderedDrillId = null;
    main.innerHTML = `
      <div class="empty-box" style="padding:40px 16px;">
        <div class="empty-emoji">∅</div>
        <h3 style="margin:0 0 6px;">当前题型下暂无实战演练</h3>
        <p class="muted text-sm" style="margin:0;">请切换上方题型筛选继续演练。</p>
      </div>
    `;
    return;
  }

  if (!filtered.some((d) => d.id === state.currentDrillId)) {
    state.currentDrillId = filtered[0].id;
  }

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
      lastRenderedDrillId = d.id;
      nav.syncUrl(false);
      renderDrill();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    sidebar.appendChild(btn);
  });

  const drill = filtered.find((d) => d.id === state.currentDrillId) || filtered[0];
  if (!drill) return;

  if (drill.id !== lastRenderedDrillId) {
    resetDrillState(drill);
    lastRenderedDrillId = drill.id;
  } else if (!currentOrder.length || !drill.pointPool.some((p) => p.id === currentOrder[0])) {
    currentOrder = shuffleIds(drill.pointPool);
  }

  const pointMap = new Map(drill.pointPool.map((p) => [p.id, p]));
  const mods = state.data.macroArchitecture.modules;

  let scoreHtml = '';
  if (submitted) {
    const { truePoints, hits, falseAlarms, totalScore } = computeDrillScore(drill);

    const linkedQs = (drill.linkedQuestionIds || [])
      .map((qid) => state.data.textbookReviewBank.questions.find((q) => q.id === qid))
      .filter(Boolean);

    scoreHtml = `
      <div class="drill-result-panel">
        <div class="card-head" style="margin-bottom:10px;">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            <span class="pill ${totalScore >= 80 ? 'pill-green' : totalScore >= 60 ? 'pill-amber' : 'pill-red'}">实战评分：${totalScore} 分</span>
            <strong style="font-size:14px;">命中采分点 ${hits}/${truePoints.length} · 误选干扰项 ${falseAlarms} 个</strong>
          </div>
          <div style="display:flex;gap:6px;flex-wrap:wrap;">
            <button type="button" class="btn btn-xs btn-secondary" id="btnRetryDrill">重新演练本题</button>
            <button type="button" class="btn btn-xs btn-primary" id="btnNextDrill">下一套实战题 →</button>
          </div>
        </div>
        <div style="background:var(--warn-soft);border:1px solid color-mix(in srgb, var(--warn) 26%, transparent);border-left:3px solid var(--warn);border-radius:8px;padding:10px 12px;font-size:13px;line-height:1.65;margin-bottom:10px;">
          <strong>跨章拔高升华模板：</strong>${escHtml(drill.crossChapterElevation)}
        </div>
        ${linkedQs.length ? `
          <div class="cross-row">
            <span class="cross-label">补弱直达</span>
            ${linkedQs.map((q) => `<button type="button" class="ch-link-pill" data-drill-q="${escHtml(q.id)}">[${escHtml(q.chapterTitle)}] ${escHtml(q.question.slice(0, 18))}…</button>`).join('')}
          </div>
        ` : ''}
      </div>
    `;
  }

  main.innerHTML = `
    <div class="q-badges" style="margin-bottom:8px;">
      <span class="pill pill-red">${escHtml(drill.type)}</span>
      <span class="pill pill-amber">${escHtml(drill.difficulty)}</span>
      <span class="pill pill-gray">涉及 ${(drill.targetChapters || []).length} 个章节</span>
    </div>
    <h2 style="margin:0 0 8px;font-size:18px;line-height:1.4;">${escHtml(drill.title)}</h2>
    ${drill.material ? `<div class="drill-material">${escHtml(drill.material)}</div>` : ''}
    <p style="margin:0 0 12px;font-size:14.5px;font-weight:600;line-height:1.6;">${escHtml(drill.prompt)}</p>

    <div class="drill-step-title">① 审题定板块（可多选：判断本题属于全书哪几个板块）</div>
    <div class="drill-mod-picks">
      ${mods.map((m) => {
        const isSel = selectedMods.has(m.id);
        let cls = 'drill-mod-btn';
        if (submitted) {
          if ((drill.targetModules || []).includes(m.id)) cls += ' is-right';
          else if (isSel) cls += ' is-wrong';
        } else if (isSel) {
          cls += ' selected';
        }
        return `<button type="button" class="${cls}" data-pick-mod="${escHtml(m.id)}" aria-pressed="${isSel}" ${submitted ? 'disabled' : ''}>${escHtml(m.spineRole)}</button>`;
      }).join('')}
    </div>

    <div class="drill-step-title">② 组装核心采分点（勾选所有符合 2023 版教材的采分句，剔除混淆干扰项）</div>
    <div class="drill-point-pool">
      ${currentOrder.map((pid) => {
        const p = pointMap.get(pid);
        if (!p) return '';
        const isSel = selectedPoints.has(p.id);
        let cls = 'drill-point-item';
        let indicator = '';
        let extra = '';

        if (submitted) {
          if (p.correct && isSel) {
            cls += ' res-hit';
            indicator = renderResultBadge('✓', 'var(--ok)', 'color-mix(in srgb, var(--ok) 14%, transparent)');
            extra = `<div class="text-xs" style="color:var(--ok);margin-top:6px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;"><span>命中采分点</span><button type="button" class="page-ref-btn" data-drill-ref="${escHtml(p.id)}">${escHtml(p.chapter)} ${escHtml(p.pageRef)} · 展开原文</button></div>`;
          } else if (p.correct && !isSel) {
            cls += ' res-miss';
            indicator = renderResultBadge('△', 'var(--warn)', 'color-mix(in srgb, var(--warn) 16%, transparent)');
            extra = `<div class="text-xs" style="color:var(--warn);margin-top:6px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;"><span>漏选必背采分点</span><button type="button" class="page-ref-btn" data-drill-ref="${escHtml(p.id)}">${escHtml(p.chapter)} ${escHtml(p.pageRef)} · 展开原文</button></div>`;
          } else if (!p.correct && isSel) {
            cls += ' res-wrong';
            indicator = renderResultBadge('✗', 'var(--accent)', 'color-mix(in srgb, var(--accent) 14%, transparent)');
            extra = `<div class="text-xs" style="color:var(--accent);margin-top:5px;">误选干扰项：${escHtml(p.whyWrong)}</div>`;
          } else {
            indicator = renderResultBadge('—', 'var(--muted)', 'var(--bg-subtle)');
            extra = `<div class="text-xs muted" style="margin-top:5px;">已成功排除干扰项：${escHtml(p.whyWrong)}</div>`;
          }
          return `
            <div class="${cls}" style="cursor:default;">
              ${indicator}
              <div style="flex:1;min-width:0;">
                <div>${escHtml(p.text)}</div>
                ${extra}
              </div>
            </div>
          `;
        }

        if (isSel) cls += ' selected';
        indicator = renderCheckIndicator(isSel);
        return `
          <div class="${cls}" data-pick-pt="${escHtml(p.id)}" role="button" tabindex="0" aria-pressed="${isSel}">
            ${indicator}
            <div style="flex:1;min-width:0;">
              <div>${escHtml(p.text)}</div>
            </div>
          </div>
        `;
      }).join('')}
    </div>

    ${!submitted ? `
      <div style="margin-top:16px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:10px;">
        <span class="muted text-xs tabular-nums" id="drillSelectionSummary">已选板块 ${selectedMods.size} 个 · 已勾选采分点 ${selectedPoints.size} 条</span>
        <button type="button" class="btn btn-primary" id="btnSubmitDrill">提交批改并对照跨章模板 →</button>
      </div>
    ` : scoreHtml}
  `;

  if (!submitted) {
    // In-place toggle without re-rendering the entire DOM (eliminates flicker & scroll jump)
    main.querySelectorAll('[data-pick-mod]').forEach((b) => {
      b.addEventListener('click', () => {
        const mid = b.dataset.pickMod;
        if (selectedMods.has(mid)) selectedMods.delete(mid);
        else selectedMods.add(mid);
        const isSel = selectedMods.has(mid);
        b.classList.toggle('selected', isSel);
        b.setAttribute('aria-pressed', String(isSel));
        updateSelectionSummary();
      });
    });

    const togglePointItem = (el) => {
      const pid = el.dataset.pickPt;
      if (selectedPoints.has(pid)) selectedPoints.delete(pid);
      else selectedPoints.add(pid);
      const isSel = selectedPoints.has(pid);
      el.classList.toggle('selected', isSel);
      el.setAttribute('aria-pressed', String(isSel));
      const box = el.querySelector('.drill-check-box');
      if (box) {
        box.style.background = isSel ? 'var(--info)' : 'var(--surface)';
        box.style.borderColor = isSel ? 'var(--info)' : 'var(--border-strong)';
        box.style.color = isSel ? 'var(--on-info)' : 'transparent';
        box.innerHTML = isSel ? CHECK_SVG : '';
      }
      updateSelectionSummary();
    };

    main.querySelectorAll('[data-pick-pt]').forEach((el) => {
      el.addEventListener('click', () => togglePointItem(el));
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          togglePointItem(el);
        }
      });
    });

    $('btnSubmitDrill').addEventListener('click', () => {
      if (!selectedPoints.size) {
        showToast('请至少勾选 1 条采分点再提交！');
        return;
      }
      const scrollY = window.scrollY;
      submitted = true;
      const { totalScore: score } = computeDrillScore(drill);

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
      window.scrollTo({ top: scrollY, behavior: 'instant' });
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
        lastRenderedDrillId = next.id;
        nav.syncUrl(false);
        renderDrill();
        window.scrollTo({ top: 0, behavior: 'smooth' });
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
