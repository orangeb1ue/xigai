import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, '..', 'data');

const readJson = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), 'utf-8'));
const writeJson = (name, obj) => fs.writeFileSync(path.join(DATA_DIR, name), JSON.stringify(obj, null, 2) + '\n', 'utf-8');

const syllabusToc = readJson('syllabus_toc.json');
const searchChunks = readJson('search_chunks.json');
const coreConcepts = readJson('core_concepts_index.json');
const mcqBank = readJson('mcq_bank_151.json');
const macroArchitecture = readJson('macro_architecture.json');
const textbookReviewBank = readJson('textbook_review_answers.json');
const pastExam = readJson('past_exam_2024_fall.json');

// ==================== 1. FIX TEXTBOOK FIDELITY ISSUES ====================
// 1a. Fix macro_architecture.json (replace non-textbook shorthand + add spineRole & relationType)
const spineRoles = {
  M1: { badge: '总 · 思想旗帜', short: '举什么旗 · 走什么路 · 实现什么目标' },
  M2: { badge: '魂 · 核心立场', short: '谁来领导 · 为了谁 · 靠什么推动' },
  M3: { badge: '体 · 战略布局', short: '五位一体核心建设 + 科教人才支撑' },
  M4: { badge: '保 · 底线护航', short: '安全底线 · 强军统一 · 外交与自我革命' },
};

macroArchitecture.modules.forEach((m) => {
  m.spineRole = spineRoles[m.id]?.badge || m.id;
  m.shortTag = spineRoles[m.id]?.short || m.subtitle;
});

const bridgeMeta = [
  { id: 'B1', relationType: 'mainline', relationLabel: '总分统领', color: '#dc2626' },
  { id: 'B2', relationType: 'causal', relationLabel: '理论因果', color: '#9333ea' },
  { id: 'B3', relationType: 'support', relationLabel: '价值支撑', color: '#ea580c' },
  { id: 'B4', relationType: 'causal', relationLabel: '治理因果', color: '#059669' },
  { id: 'B5', relationType: 'support', relationLabel: '发展支撑', color: '#2563eb' },
  { id: 'B6', relationType: 'cross_progress', relationLabel: '内外递进', color: '#0891b2' },
];

macroArchitecture.bridges.forEach((b, i) => {
  const meta = bridgeMeta[i] || { id: `B${i + 1}`, relationType: 'cross_progress', relationLabel: '跨章关联', color: '#2563eb' };
  b.id = meta.id;
  b.relationType = meta.relationType;
  b.relationLabel = meta.relationLabel;
  b.color = meta.color;
  // Strictly align with 2023.8 textbook phrasing
  b.explanation = b.explanation.replace('三大全球倡议', '全球发展倡议、全球安全倡议、全球文明倡议');
});

writeJson('macro_architecture.json', macroArchitecture);

// 1b. Fix textbook_review_answers.json (cloze gaps + ch14-q04 expansion + mnemonic)
const qPatches = {
  'ch10-q05': {
    answerPoints: [
      '【文明价值】文化遗产承载灿烂文明，传承历史文化，维系{{民族精神}}，是加强{{社会主义精神文明建设}}的深厚滋养，不仅要在物质形式上传承好，更要在心里传承好。',
      '【战略高度】保护好、传承好文化遗产是对历史负责、对人民负责，关系到留住{{文化根脉}}、守住{{民族之魂}}，有助于增强历史自觉、坚定{{文化自信}}。',
      '【工作方针】坚持把{{保护放在第一位}}，增强对历史文物和文化遗产的敬畏之心，加强研究和利用，让收藏在博物馆里的文物、陈列在广阔大地上的遗产、书写在古籍里的文字都{{活起来}}，做到在保护中发展、在发展中保护。',
    ],
  },
  'ch14-q01': {
    answerPoints: [
      '【历史规律】建设同我国国际地位相称、同国家安全和发展利益相适应的巩固国防和强大人民军队，是新时代党和国家事业发展的必然要求；没有巩固的国防和强大的军队，{{和平发展}}就没有保障，{{中华民族伟大复兴}}就缺乏战略支撑。',
      '【现实需要】面对世界百年未有之大变局与复杂安全环境，必须加快把人民军队建成{{世界一流军队}}，坚决捍卫国家{{主权、安全、发展利益}}。',
      '【战略统筹】统筹{{经济建设和国防建设}}，巩固提高{{一体化国家战略体系和能力}}，如期实现{{建军一百年奋斗目标}}。',
    ],
  },
  'ch14-q04': {
    answerPoints: [
      '【立军之本与必由之路】坚持{{政治建军}}（人民军队的{{立军之本}}，确保枪杆子永远掌握在忠于党的可靠的人手中，政治工作永远是人民军队的生命线）与{{改革强军}}（改革是强军的{{必由之路}}，重塑领导指挥体制和力量结构）。',
      '【核心动力与关键支撑】坚持{{科技强军}}（{{科技}}是核心战斗力，加快机械化信息化智能化融合发展）与{{人才强军}}（{{强军之道要在得人}}，锻造高素质专业化新型军事人才）。',
      '【治军方式与核心导向】坚持{{依法治军}}（我们党建军治军的{{基本方式}}，提高国防和军队建设法治化水平），聚焦{{备战打仗}}主责主业，全面加强练兵备战，全面提高捍卫国家主权、安全、发展利益的战略能力。',
    ],
  },
  'ch16-q04': {
    answerPoints: [
      '【全球发展倡议】聚焦{{发展}}这一首要问题，倡导坚持发展优先、坚持{{以人民为中心}}、坚持普惠包容、坚持创新驱动、坚持人与自然和谐共生、坚持行动导向，为落实联合国 2030 年可持续发展议程注入新动力。',
      '【全球安全倡议】倡导{{共同、综合、合作、可持续}}的安全观，坚持尊重各国主权和领土完整、遵守联合国宪章宗旨和原则、重视各国合理安全关切、坚持通过对话协商以和平方式解决国家间的分歧和争端。',
      '【全球文明倡议】倡导尊重{{世界文明多样性}}、弘扬{{全人类共同价值}}（和平、发展、公平、正义、民主、自由）、重视文明传承和创新、加强国际人文交流合作；三项倡议从发展、安全、文明维度为构建{{人类命运共同体}}提供战略引领。',
    ],
  },
};

textbookReviewBank.questions.forEach((q) => {
  if (qPatches[q.id]) {
    q.answerPoints = qPatches[q.id].answerPoints;
  }
  // Build a crisp Level-1 active recall mnemonic (口诀骨架) directly from mindMap branches
  const branches = q.mindMap?.branches || [];
  q.mnemonic = branches.map((b, i) => `${i + 1}.${b.label}`).join(' → ');
});

writeJson('textbook_review_answers.json', textbookReviewBank);

// ==================== 2. BUILD 5-WAY CROSS LINKS ====================
const tocMap = new Map(syllabusToc.map((u) => [u.id, u]));
const qById = new Map(textbookReviewBank.questions.map((q) => [q.id, q]));

const questionToConcepts = {};
const conceptToQuestions = {};
const questionToMcqs = {};
const mcqToQuestions = {};
const conceptToMcqs = {};
const questionToRelatedQuestions = {};

coreConcepts.forEach((c) => {
  conceptToQuestions[c.conceptId] = [];
  conceptToMcqs[c.conceptId] = [];
});
mcqBank.questions.forEach((m) => {
  mcqToQuestions[m.id] = [];
});

// Helper: clean text without cloze braces
const stripCloze = (s) => String(s || '').replace(/\{\{|\}\}/g, '');

textbookReviewBank.questions.forEach((q) => {
  const qText = q.question + ' ' + q.answerPoints.map(stripCloze).join(' ') + ' ' + (q.mindMap?.root || '');
  // Match concepts
  const matchedConcepts = [];
  coreConcepts.forEach((c) => {
    let score = 0;
    if (c.primaryChapterId === q.chapterId) score += 2;
    for (const kw of c.keywords || []) {
      if (kw && qText.includes(kw)) score += 5;
    }
    if (qText.includes(c.name)) score += 6;
    if (score >= 5) {
      matchedConcepts.push({ id: c.conceptId, score });
    }
  });
  matchedConcepts.sort((a, b) => b.score - a.score);
  const cIds = matchedConcepts.slice(0, 5).map((x) => x.id);
  questionToConcepts[q.id] = cIds;
  cIds.forEach((cid) => {
    if (!conceptToQuestions[cid].includes(q.id)) conceptToQuestions[cid].push(q.id);
  });

  // Match MCQs (prioritize same chapter + keyword overlap)
  const qKeywords = [];
  for (const pt of q.answerPoints) {
    const matches = pt.matchAll(/\{\{(.+?)\}\}/g);
    for (const m of matches) {
      if (m[1].length >= 2 && m[1].length <= 16) qKeywords.push(m[1]);
    }
  }
  const matchedMcqs = [];
  mcqBank.questions.forEach((m) => {
    let score = 0;
    const mText = m.stem + ' ' + m.options.map((o) => o.text).join(' ') + ' ' + (m.textbookExcerpt || '');
    if (m.chapterId === q.chapterId) score += 3;
    for (const kw of qKeywords) {
      if (mText.includes(kw)) score += 4;
    }
    if (score >= 7 || (m.chapterId === q.chapterId && score >= 3 && matchedMcqs.length < 3)) {
      if (score >= 7) matchedMcqs.push({ id: m.id, score });
    }
  });
  // Fallback: if < 2 MCQs matched by keyword, include same-chapter MCQs whose chunkId matches textbookEvidence
  if (matchedMcqs.length < 2) {
    const evChunks = new Set((q.textbookEvidence || []).map((e) => e.chunkId));
    mcqBank.questions.forEach((m) => {
      if (m.chapterId === q.chapterId && !matchedMcqs.some((x) => x.id === m.id)) {
        const sc = evChunks.has(m.chunkId) ? 6 : 3;
        matchedMcqs.push({ id: m.id, score: sc });
      }
    });
  }
  matchedMcqs.sort((a, b) => b.score - a.score);
  const mIds = matchedMcqs.slice(0, 5).map((x) => x.id);
  questionToMcqs[q.id] = mIds;
  mIds.forEach((mid) => {
    if (!mcqToQuestions[mid].includes(q.id)) mcqToQuestions[mid].push(q.id);
  });
});

// Match concepts <-> MCQs
coreConcepts.forEach((c) => {
  const hits = [];
  mcqBank.questions.forEach((m) => {
    const mText = m.stem + ' ' + m.options.map((o) => o.text).join(' ') + ' ' + (m.textbookExcerpt || '');
    let score = 0;
    if (m.chapterId === c.primaryChapterId) score += 1;
    for (const kw of c.keywords || []) {
      if (kw && mText.includes(kw)) score += 5;
    }
    if (score >= 5) hits.push({ id: m.id, score });
  });
  hits.sort((a, b) => b.score - a.score);
  conceptToMcqs[c.conceptId] = hits.slice(0, 8).map((x) => x.id);
});

// Match cross-chapter related essay questions (on the same logical chain)
textbookReviewBank.questions.forEach((q) => {
  const crossSet = new Set(q.crossChapterIds || []);
  const myConcepts = new Set(questionToConcepts[q.id] || []);
  const candidates = [];
  textbookReviewBank.questions.forEach((other) => {
    if (other.id === q.id || other.chapterId === q.chapterId) return;
    let score = 0;
    let reason = '';
    if (crossSet.has(other.chapterId)) {
      score += 4;
      reason = '跨章逻辑桥呼应';
    }
    const sharedConcepts = (questionToConcepts[other.id] || []).filter((cid) => myConcepts.has(cid));
    if (sharedConcepts.length) {
      score += sharedConcepts.length * 4;
      const cName = coreConcepts.find((c) => c.conceptId === sharedConcepts[0])?.name;
      reason = `共锚核心概念「${cName}」`;
    }
    if (other.tier === '核心必背') score += 1;
    if (score >= 5) {
      candidates.push({ id: other.id, chapterId: other.chapterId, chapterTitle: other.chapterTitle, question: other.question, score, reason });
    }
  });
  candidates.sort((a, b) => b.score - a.score);
  // Deduplicate by chapterId so we show diverse cross-chapter links
  const seenCh = new Set();
  const picked = [];
  for (const cand of candidates) {
    if (seenCh.has(cand.chapterId)) continue;
    seenCh.add(cand.chapterId);
    picked.push({ id: cand.id, chapterId: cand.chapterId, chapterTitle: cand.chapterTitle, question: cand.question, reason: cand.reason });
    if (picked.length >= 4) break;
  }
  questionToRelatedQuestions[q.id] = picked;
});

writeJson('cross_links.json', {
  generatedAt: new Date().toISOString(),
  questionToConcepts,
  conceptToQuestions,
  questionToMcqs,
  mcqToQuestions,
  conceptToMcqs,
  questionToRelatedQuestions,
});

// ==================== 3. BUILD INTERACTIVE KNOWLEDGE GRAPH ====================
const graphNodes = [
  {
    id: 'ROOT',
    type: 'root',
    label: '习近平新时代中国特色社会主义思想',
    shortLabel: '习概全书总纲',
    subtitle: '2023版 · 18核心单元 · 69课后大题 · 151必考选择',
    color: '#0f172a',
  },
];

const graphEdges = [];

// Spine edges between the 4 modules (总 -> 魂 -> 体 -> 保)
const spineLinks = [
  { source: 'M1', target: 'M2', type: 'spine', label: '确立核心与立场' },
  { source: 'M2', target: 'M3', type: 'spine', label: '统领五位一体建设' },
  { source: 'M3', target: 'M4', type: 'spine', label: '安全外交与党建护航' },
  { source: 'M4', target: 'M1', type: 'spine', label: '自我革命永葆先进性' },
];
spineLinks.forEach((e, idx) => graphEdges.push({ id: `spine-${idx + 1}`, ...e }));

macroArchitecture.modules.forEach((m) => {
  const modQs = textbookReviewBank.questions.filter((q) => q.moduleId === m.id);
  graphNodes.push({
    id: m.id,
    type: 'module',
    label: m.name,
    shortLabel: m.spineRole,
    subtitle: m.subtitle,
    coreLogic: m.coreLogic,
    examFocus: m.examFocus,
    color: m.color,
    essayCount: modQs.length,
    coreEssayCount: modQs.filter((q) => q.tier === '核心必背').length,
    chapters: m.chapters,
  });
  graphEdges.push({
    id: `hier-root-${m.id}`,
    source: 'ROOT',
    target: m.id,
    type: 'hierarchy',
    label: '总分统领',
  });

  m.chapters.forEach((cid) => {
    const u = tocMap.get(cid);
    const chQs = textbookReviewBank.questions.filter((q) => q.chapterId === cid);
    const chConcepts = coreConcepts.filter((c) => c.primaryChapterId === cid);
    const mcqCount = (mcqBank.chapterDistribution || {})[cid] || 0;
    const isPastExam = (pastExam.coveredChapters || []).includes(cid);
    const coreThesis = u?.summary
      ? u.summary.slice(0, 110) + (u.summary.length > 110 ? '…' : '')
      : (u?.learningPoints?.[0] || m.coreLogic.slice(0, 90));

    graphNodes.push({
      id: cid,
      type: 'chapter',
      moduleId: m.id,
      label: u ? u.label : cid,
      title: u ? u.title : cid,
      fullTitle: u ? u.fullTitle : cid,
      pageRange: u ? `P${u.pageStart}–P${u.pageEnd}` : '',
      color: m.color,
      coreThesis,
      learningPoints: (u?.learningPoints || []).slice(0, 4),
      essayCount: chQs.length,
      coreEssayCount: chQs.filter((q) => q.tier === '核心必背').length,
      mcqCount,
      conceptIds: chConcepts.map((c) => c.conceptId),
      isPastExam,
    });

    graphEdges.push({
      id: `hier-${m.id}-${cid}`,
      source: m.id,
      target: cid,
      type: 'hierarchy',
      label: '板块涵盖',
    });
  });
});

// Add cross-chapter bridge edges
macroArchitecture.bridges.forEach((b) => {
  b.targets.forEach((tgt) => {
    graphEdges.push({
      id: `bridge-${b.id}-${b.from}-${tgt}`,
      source: b.from,
      target: tgt,
      type: b.relationType,
      bridgeId: b.id,
      bridgeTitle: b.title,
      label: b.relationLabel,
      explanation: b.explanation,
      color: b.color,
    });
  });
});

writeJson('knowledge_graph.json', {
  version: '3.0.0',
  generatedAt: new Date().toISOString(),
  relationTypes: [
    { id: 'hierarchy', label: '总分统领', color: '#64748b', desc: '全书总纲 → 四大板块 → 18核心单元的树状统领结构' },
    { id: 'spine', label: '逻辑递进', color: '#0f172a', desc: '总(M1) → 魂(M2) → 体(M3) → 保(M4) 全书内在逻辑闭环' },
    { id: 'mainline', label: '主线贯穿', color: '#dc2626', desc: '中国式现代化等核心主线横向穿透多章大题' },
    { id: 'causal', label: '理论/治理因果', color: '#9333ea', desc: '理论渊源、领导核心与制度执行间的因果支撑关系' },
    { id: 'support', label: '价值/发展支撑', color: '#2563eb', desc: '以人民为中心、新发展理念对具体建设板块的支撑作用' },
    { id: 'cross_progress', label: '内外递进', color: '#0891b2', desc: '国内安全强军与国际大国外交的统筹联动' },
  ],
  nodes: graphNodes,
  edges: graphEdges,
});

// ==================== 4. BUILD 10 EXAM DRILL CASES (ALL 4 MODULES, 100% TEXTBOOK-GROUNDED) ====================
const examDrills = [
  {
    id: 'drill-01',
    type: '简答题',
    difficulty: '核心必背',
    title: '“六个必须坚持”的核心内涵与方法论意义',
    prompt: '【简答题】党的二十大提出的“六个必须坚持”是习近平新时代中国特色社会主义思想的世界观、方法论和贯穿其中的立场观点方法的重要体现。请简述“六个必须坚持”的具体内容。',
    targetModules: ['M1'],
    targetChapters: ['ch00'],
    linkedQuestionIds: ['ch00-q02', 'ch00-q01'],
    pointPool: [
      { id: 'p1', text: '必须坚持人民至上（根本价值立场，人民性是马克思主义的本质属性）', correct: true, pageRef: 'P7', chapter: '导论' },
      { id: 'p2', text: '必须坚持自信自立（内在精神特质，走自己的路）', correct: true, pageRef: 'P8', chapter: '导论' },
      { id: 'p3', text: '必须坚持守正创新（鲜明理论品格，守马克思主义之正、创时代发展之新）', correct: true, pageRef: 'P8', chapter: '导论' },
      { id: 'p4', text: '必须坚持问题导向（回答并指导解决问题是理论的根本任务）', correct: true, pageRef: 'P8', chapter: '导论' },
      { id: 'p5', text: '必须坚持系统观念（基础性的思想和工作方法，前瞻性思考、全局性谋划）', correct: true, pageRef: 'P9', chapter: '导论' },
      { id: 'p6', text: '必须坚持胸怀天下（中国共产党人的世界眼光与天下情怀）', correct: true, pageRef: 'P9', chapter: '导论' },
      { id: 'd1', text: '必须坚持独立自主与对外开放相统一（混淆项：属于推进中国式现代化的重大原则表述）', correct: false, whyWrong: '这是“坚持中国特色社会主义道路/对外开放”的具体原则，不属于“六个必须坚持”的六个条目。' },
      { id: 'd2', text: '必须坚持以经济建设为中心不动摇（混淆项：属于党的基本路线核心内容）', correct: false, whyWrong: '以经济建设为中心是社会主义初级阶段基本路线内容，而非“六个必须坚持”原条目。' },
    ],
    crossChapterElevation: '答题结尾可一句话点题升华：“六个必须坚持”贯穿全书各章——“人民至上”呼应第4章以人民为中心，“系统观念”呼应第1章五位一体与第5章全面深化改革，“胸怀天下”呼应第16章人类命运共同体。',
  },
  {
    id: 'drill-02',
    type: '论述题',
    difficulty: '核心必背',
    title: '中国式现代化的中国特色、本质要求与重大原则',
    prompt: '【论述题】以中国式现代化全面推进中华民族伟大复兴是新时代新征程党的中心任务。请结合全书体系，论述中国式现代化的五大中国特色及其如何打破“现代化=西方化”的迷思。',
    targetModules: ['M1', 'M3'],
    targetChapters: ['ch02', 'ch06', 'ch10', 'ch12', 'ch16'],
    linkedQuestionIds: ['ch02-q02', 'ch02-q03', 'ch02-q04'],
    pointPool: [
      { id: 'p1', text: '人口规模巨大的现代化（我国14亿多人口整体迈进现代化，艰巨性和复杂性前所未有）', correct: true, pageRef: 'P42', chapter: '第二章' },
      { id: 'p2', text: '全体人民共同富裕的现代化（本质特征，坚决防止两极分化）', correct: true, pageRef: 'P42', chapter: '第二章' },
      { id: 'p3', text: '物质文明和精神文明相协调的现代化（既要物质富足、也要精神富有）', correct: true, pageRef: 'P43', chapter: '第二章' },
      { id: 'p4', text: '人与自然和谐共生的现代化（坚定不移走生产发展、生活富裕、生态良好的文明发展道路）', correct: true, pageRef: 'P43', chapter: '第二章' },
      { id: 'p5', text: '走和平发展道路的现代化（不走战争、殖民、掠夺的老路，高举和平、发展、合作、共赢旗帜）', correct: true, pageRef: 'P43', chapter: '第二章' },
      { id: 'p6', text: '打破“现代化=西方化”迷思，拓展了发展中国家走向现代化的路径选择，创造了人类文明新形态', correct: true, pageRef: 'P46', chapter: '第二章' },
      { id: 'd1', text: '中国式现代化完全排斥各国现代化的共同特征，只强调中国独特性', correct: false, whyWrong: '教材明确指出：中国式现代化“既有各国现代化的共同特征，更有基于自己国情的中国特色”，并非排斥共同特征。' },
      { id: 'd2', text: '中国式现代化等同于全面建成小康社会阶段的历史任务', correct: false, whyWrong: '全面建成小康社会是第一个百年奋斗目标；以中国式现代化全面推进中华民族伟大复兴是新时代新征程党的中心任务（两步走战略）。' },
    ],
    crossChapterElevation: '论述题高分必用【主线桥】：把五大特征分别对接第6章高质量发展、第4/11章共同富裕、第10章文化强国、第12章生态文明、第16章人类命运共同体，最后落脚“坚持中国共产党的领导”（第3章）是根本保证。',
  },
  {
    id: 'drill-03',
    type: '简答题',
    difficulty: '核心必背',
    title: '中国共产党领导的制度优势与“两个维护”',
    prompt: '【简答题】为什么说中国共产党的领导是中国特色社会主义最本质的特征、是中国特色社会主义制度的最大优势？如何理解“两个维护”？',
    targetModules: ['M2'],
    targetChapters: ['ch03'],
    linkedQuestionIds: ['ch03-q01', 'ch03-q03'],
    pointPool: [
      { id: 'p1', text: '历史与人民的选择：近代以来历史证明，没有中国共产党就没有新中国，就没有中国特色社会主义', correct: true, pageRef: 'P55', chapter: '第三章' },
      { id: 'p2', text: '党是最高政治领导力量，在国家治理体系的大棋局中党中央是坐镇中军帐的“帅”', correct: true, pageRef: 'P58', chapter: '第三章' },
      { id: 'p3', text: '党的领导是全面的、系统的、整体的，必须全面、系统、整体加以落实', correct: true, pageRef: 'P59', chapter: '第三章' },
      { id: 'p4', text: '“两个维护”：坚决维护习近平总书记党中央的核心、全党的核心地位，坚决维护党中央权威和集中统一领导', correct: true, pageRef: 'P60', chapter: '第三章' },
      { id: 'p5', text: '做到“两个维护”是党的最高政治原则和根本政治规矩', correct: true, pageRef: 'P60', chapter: '第三章' },
      { id: 'd1', text: '党的全面领导意味着党直接包办代替政府、人大、司法机关的具体行政和审判职能', correct: false, whyWrong: '党的领导主要是政治、思想和组织领导，是总揽全局、协调各方，而非包办代替国家机关具体职能。' },
      { id: 'd2', text: '“两个维护”与“两个确立”彼此独立，没有内在逻辑关联', correct: false, whyWrong: '“两个确立”是做到“两个维护”的思想政治基础，做到“两个维护”是拥护“两个确立”的必然实践要求。' },
    ],
    crossChapterElevation: '【治理桥】关联第17章：党要长期担当最高政治领导力量，必须通过全面从严治党和伟大自我革命永葆先进性和纯洁性。',
  },
  {
    id: 'drill-04',
    type: '跨章材料题',
    difficulty: '核心必背',
    title: '【跨章材料】全面深化改革、高质量发展与科教人才协同',
    material: '材料摘编：新时代以来，我国坚持以改革开放破除体制机制障碍，加快构建以国内大循环为主体、国内国际双循环相互促进的新发展格局；同时深入实施科教兴国战略、人才强国战略、创新驱动发展战略，打赢关键核心技术攻坚战，推动制造业高端化、智能化、绿色化发展，为全面建设社会主义现代化国家注入澎湃动能。',
    prompt: '【材料分析题】结合材料与教材，回答：（1）为什么说全面深化改革开放是决定当代中国命运的关键一招？（2）高质量发展与教育、科技、人才之间存在怎样的内在支撑关系？',
    targetModules: ['M2', 'M3'],
    targetChapters: ['ch05', 'ch06', 'ch07'],
    linkedQuestionIds: ['ch05-q01', 'ch06-q01', 'ch06-q03', 'ch07-q01'],
    pointPool: [
      { id: 'p1', text: '全面深化改革开放总目标：完善和发展中国特色社会主义制度、推进国家治理体系和治理能力现代化', correct: true, pageRef: 'P91', chapter: '第五章' },
      { id: 'p2', text: '改革开放是决定当代中国命运的关键一招，也是决定中国式现代化成败的关键一招', correct: true, pageRef: 'P88', chapter: '第五章' },
      { id: 'p3', text: '高质量发展是全面建设社会主义现代化国家的首要任务，必须完整、准确、全面贯彻新发展理念', correct: true, pageRef: 'P108', chapter: '第六章' },
      { id: 'p4', text: '加快构建以国内大循环为主体、国内国际双循环相互促进的新发展格局，着力点放在实体经济上', correct: true, pageRef: 'P116', chapter: '第六章' },
      { id: 'p5', text: '教育、科技、人才是全面建设社会主义现代化国家的基础性、战略性支撑', correct: true, pageRef: 'P130', chapter: '第七章' },
      { id: 'p6', text: '坚持科技是第一生产力、人才是第一资源、创新是第一动力，加快实现高水平科技自立自强', correct: true, pageRef: 'P131', chapter: '第七章' },
      { id: 'd1', text: '构建新发展格局就是要闭关锁国、全面转向封闭的国内单循环', correct: false, whyWrong: '教材明确指出：新发展格局决不是封闭的国内循环，而是更加开放的国内国际双循环。' },
      { id: 'd2', text: '全面深化改革应当放弃社会主义基本经济制度，全面实行私有化', correct: false, whyWrong: '改革是有方向、有立场、有原则的，必须坚持“两个毫不动摇”，巩固和发展公有制经济，鼓励支持引导非公有制经济发展。' },
    ],
    crossChapterElevation: '跨章材料题高分结构：【动力（第5章改革开放）】→【首要任务（第6章高质量发展与新发展格局）】→【战略支撑（第7章教育科技人才一体推进）】，三章合体直接拉满逻辑深度！',
  },
  {
    id: 'drill-05',
    type: '跨章材料题',
    difficulty: '核心必背',
    title: '【跨章材料】人民立场、全过程人民民主与民生社会治理',
    material: '材料摘编：某地基层立法联系点深入社区听取居民对老旧小区改造与养老服务的意见建议，多项群众“金点子”被写入地方性法规；同时各地持续完善基本公共服务体系，推进“枫桥经验”在基层落地，把矛盾化解在萌芽状态，不断增强人民群众获得感、幸福感、安全感。',
    prompt: '【材料分析题】结合材料，分析我国是如何把“坚持以人民为中心”贯穿于全过程人民民主与社会治理现代化之中的？',
    targetModules: ['M2', 'M3'],
    targetChapters: ['ch04', 'ch08', 'ch11'],
    linkedQuestionIds: ['ch04-q01', 'ch08-q02', 'ch11-q01', 'ch11-q03'],
    pointPool: [
      { id: 'p1', text: '江山就是人民，人民就是江山；坚持人民至上，把人民对美好生活的向往作为奋斗目标', correct: true, pageRef: 'P72', chapter: '第四章' },
      { id: 'p2', text: '全过程人民民主是社会主义民主政治的本质属性，是最广泛、最真实、最管用的民主', correct: true, pageRef: 'P154', chapter: '第八章' },
      { id: 'p3', text: '全过程人民民主实现了过程民主和成果民主、程序民主和实质民主、直接民主和间接民主、人民民主和国家意志相统一', correct: true, pageRef: 'P155', chapter: '第八章' },
      { id: 'p4', text: '在发展中保障和改善民生，坚持尽力而为、量力而行，解决人民最关心最直接最现实的利益问题', correct: true, pageRef: 'P225', chapter: '第十一章' },
      { id: 'p5', text: '打造共建共治共享的社会治理格局，坚持系统治理、依法治理、综合治理、源头治理，发展新时代“枫桥经验”', correct: true, pageRef: 'P236', chapter: '第十一章' },
      { id: 'd1', text: '全过程人民民主等同于西方多党竞选和三权鼎立制度', correct: false, whyWrong: '教材强调坚定中国特色社会主义政治发展道路，绝不照搬西方政治制度模式。' },
      { id: 'd2', text: '保障和改善民生应当脱离经济发展阶段，实行高福利承诺', correct: false, whyWrong: '教材强调“坚持尽力而为、量力而行”，防止落入福利主义陷阱。' },
    ],
    crossChapterElevation: '完美对应【立场桥】：第4章（价值立场：江山就是人民）→ 第8章（政治体现：全过程人民民主）→ 第11章（社会落脚：民生保障与共建共治共享）。',
  },
  {
    id: 'drill-06',
    type: '简答题',
    difficulty: '核心必背',
    title: '全面依法治国的总抓手与中国特色社会主义法治道路',
    prompt: '【简答题】为什么说建设中国特色社会主义法治体系是全面推进依法治国的总抓手？坚持中国特色社会主义法治道路必须坚持哪些原则？',
    targetModules: ['M3', 'M2'],
    targetChapters: ['ch09', 'ch03'],
    linkedQuestionIds: ['ch09-q01', 'ch09-q02', 'ch09-q03'],
    pointPool: [
      { id: 'p1', text: '全面依法治国总目标：建设中国特色社会主义法治体系、建设社会主义法治国家', correct: true, pageRef: 'P176', chapter: '第九章' },
      { id: 'p2', text: '五大体系：完备的法律规范体系、高效的法治实施体系、严密的法治监督体系、有力的法治保障体系、完善的党内法规体系', correct: true, pageRef: 'P182', chapter: '第九章' },
      { id: 'p3', text: '核心要义：坚持党的领导（社会主义法治之魂）、坚持中国特色社会主义制度、贯彻中国特色社会主义法治理论', correct: true, pageRef: 'P179', chapter: '第九章' },
      { id: 'p4', text: '坚持依法治国、依法执政、依法行政共同推进，法治国家、法治政府、法治社会一体建设', correct: true, pageRef: 'P185', chapter: '第九章' },
      { id: 'p5', text: '坚持依法治国和以德治国相结合，法治不仅关乎国家治理，更关乎人民福祉', correct: true, pageRef: 'P180', chapter: '第九章' },
      { id: 'd1', text: '坚持全面依法治国就要坚持西方所谓的“宪政”“司法独立”', correct: false, whyWrong: '教材明确划清界限：绝不走西方“宪政”“三权鼎立”“司法独立”的路子。' },
      { id: 'd2', text: '党内法规体系不属于中国特色社会主义法治体系的组成部分', correct: false, whyWrong: '形成完善的党内法规体系正是中国特色社会主义法治体系五大体系之一。' },
    ],
    crossChapterElevation: '呼应前年（24级秋）材料题高频落脚点：坚持党的领导是社会主义法治之魂，把“党的领导、人民当家作主、依法治国有机统一”写进总结段必得高分！',
  },
  {
    id: 'drill-07',
    type: '论述题',
    difficulty: '核心必背',
    title: '坚定文化自信、“两个结合”与建设中华民族现代文明',
    prompt: '【论述题】文化兴国运兴，文化强民族强。请结合“两个结合”特别是“第二个结合”，论述新时代如何坚定文化自信、建设社会主义文化强国与中华民族现代文明。',
    targetModules: ['M3', 'M1'],
    targetChapters: ['ch10', 'ch00', 'ch01'],
    linkedQuestionIds: ['ch10-q01', 'ch10-q04', 'ch10-q05', 'ch00-q01'],
    pointPool: [
      { id: 'p1', text: '文化自信是更基础、更广泛、更深厚的自信，是一个国家、一个民族发展中最基本、最深沉、最持久的力量', correct: true, pageRef: 'P196', chapter: '第十章' },
      { id: 'p2', text: '“第二个结合”把马克思主义基本原理同中华优秀传统文化相结合，是又一次思想解放，筑牢了道路根基、打开了创新空间', correct: true, pageRef: 'P214', chapter: '第十章' },
      { id: 'p3', text: '牢牢掌握党对意识形态工作领导权，坚持马克思主义在意识形态领域指导地位的根本制度', correct: true, pageRef: 'P199', chapter: '第十章' },
      { id: 'p4', text: '广泛践行社会主义核心价值观（富强民主文明和谐、自由平等公正法治、爱国敬业诚信友善）', correct: true, pageRef: 'P205', chapter: '第十章' },
      { id: 'p5', text: '推动中华优秀传统文化创造性转化、创新性发展，保护好传承好文化遗产，建设中华民族现代文明', correct: true, pageRef: 'P215', chapter: '第十章' },
      { id: 'd1', text: '推动传统文化发展只需要复古照搬，无需同马克思主义基本原理相结合', correct: false, whyWrong: '必须坚持古为今用、推陈出新，通过“第二个结合”推动创造性转化、创新性发展。' },
      { id: 'd2', text: '文化建设应当实行指导思想多元化以活跃文化市场', correct: false, whyWrong: '教材明确指出：必须坚持马克思主义在意识形态领域指导地位的根本制度，绝不搞指导思想多元化。' },
    ],
    crossChapterElevation: '完美串联【理论桥】：导论（两个结合）↔ 第1章（四个自信之文化自信）↔ 第10章（文化强国与中华民族现代文明）。',
  },
  {
    id: 'drill-08',
    type: '论述题',
    difficulty: '核心必背',
    title: '绿水青山就是金山银山与美丽中国建设',
    prompt: '【论述题】人与自然和谐共生是中国式现代化的重要特征。请阐述“绿水青山就是金山银山”的深刻内涵，并结合我国实际行动说明如何推进生态文明建设与“双碳”目标。',
    targetModules: ['M3', 'M1'],
    targetChapters: ['ch12', 'ch02', 'ch06'],
    linkedQuestionIds: ['ch12-q01', 'ch12-q02', 'ch12-q03'],
    pointPool: [
      { id: 'p1', text: '深刻内涵：经济发展与生态环境保护不是对立关系，而是辩证统一关系；保护生态环境就是保护生产力，改善生态环境就是发展生产力', correct: true, pageRef: 'P248', chapter: '第十二章' },
      { id: 'p2', text: '把生态文明建设摆在全局工作的突出位置，坚持节约优先、保护优先、自然恢复为主的方针', correct: true, pageRef: 'P249', chapter: '第十二章' },
      { id: 'p3', text: '坚持山水林田湖草沙一体化保护和系统治理，深入打好蓝天、碧水、净土保卫战', correct: true, pageRef: 'P253', chapter: '第十二章' },
      { id: 'p4', text: '积极稳妥推进碳达峰碳中和（先立后破、有计划分步骤实施），加快发展方式绿色转型', correct: true, pageRef: 'P255', chapter: '第十二章' },
      { id: 'p5', text: '用最严格制度最严密法治保护生态环境，共建清洁美丽世界', correct: true, pageRef: 'P258', chapter: '第十二章' },
      { id: 'd1', text: '实现“双碳”目标应立即全面关停传统能源，不顾能源安全搞运动式“减碳”', correct: false, whyWrong: '教材明确指出：推进碳达峰碳中和必须坚持先立后破、通盘谋划，坚决防止运动式“减碳”。' },
      { id: 'd2', text: '绿水青山就是金山银山意味着为了保护生态可以停止一切经济增长', correct: false, whyWrong: '正确理念是在保护中发展、在发展中保护，实现高质量发展与高水平保护协同共进。' },
    ],
    crossChapterElevation: '呼应【经济桥】与前年论述题蓝本：结合第6章“绿色发展理念”与第2章“人与自然和谐共生的现代化”，写出“理念定性 + 实际行动（污染防治/生态修复/双碳）+ 全球贡献”三段式满分结构。',
  },
  {
    id: 'drill-09',
    type: '跨章材料题',
    difficulty: '高频重点',
    title: '【跨章材料】统筹发展和安全、强军兴军与构建人类命运共同体',
    material: '材料摘编：当前世界百年未有之大变局加速演进，地缘冲突、科技博弈、粮食能源安全等传统与非传统安全威胁交织。中国坚持统筹发展和安全，加快把人民军队建成世界一流军队；同时坚定奉行独立自主的和平外交政策，推动高质量共建“一带一路”，提出全球发展倡议、全球安全倡议、全球文明倡议，为动荡世界注入稳定性和正能量。',
    prompt: '【材料分析题】面对变乱交织的世界，中国是如何统筹“总体国家安全观（对内护航）”与“推动构建人类命运共同体（对外塑造）”的？',
    targetModules: ['M4', 'M1'],
    targetChapters: ['ch13', 'ch14', 'ch16'],
    linkedQuestionIds: ['ch13-q01', 'ch14-q01', 'ch16-q02', 'ch16-q04'],
    pointPool: [
      { id: 'p1', text: '总体国家安全观：以人民安全为宗旨、以政治安全为根本、以经济安全为基础、以军事科技文化社会安全为保障、以促进国际安全为依托', correct: true, pageRef: 'P265', chapter: '第十三章' },
      { id: 'p2', text: '统筹发展和安全：发展是安全的基础，安全是发展的条件，以新安全格局保障新发展格局', correct: true, pageRef: 'P268', chapter: '第十三章' },
      { id: 'p3', text: '强国必须强军，军强才能国安；坚持党对人民军队的绝对领导，全面推进政治建军、改革强军、科技强军、人才强军、依法治军', correct: true, pageRef: 'P278', chapter: '第十四章' },
      { id: 'p4', text: '推动构建人类命运共同体（习近平外交思想的核心理念）：建设持久和平、普遍安全、共同繁荣、开放包容、清洁美丽的世界', correct: true, pageRef: 'P327', chapter: '第十六章' },
      { id: 'p5', text: '弘扬全人类共同价值，落实全球发展倡议、全球安全倡议、全球文明倡议，推动高质量共建“一带一路”', correct: true, pageRef: 'P330', chapter: '第十六章' },
      { id: 'd1', text: '总体国家安全观以军事安全为根本、以经济安全为宗旨', correct: false, whyWrong: '切勿混淆！教材原文为：以人民安全为宗旨，以政治安全为根本，以经济安全为基础。' },
      { id: 'd2', text: '中国推动构建人类命运共同体旨在输出中国模式、谋求地区霸权', correct: false, whyWrong: '中国坚定走和平发展道路，永远不称霸、永远不搞扩张，不输出模式。' },
    ],
    crossChapterElevation: '直接打通【世界桥】：导论（百年变局）→ 第13章（总体国家安全观）→ 第14章（世界一流军队）→ 第16章（人类命运共同体），展现宏观统筹视野。',
  },
  {
    id: 'drill-10',
    type: '论述题',
    difficulty: '核心必背',
    title: '全面从严治党、政治建设统领与“第二个答案”自我革命',
    prompt: '【论述题】全面建设社会主义现代化国家，关键在党。请结合教材论述为什么说勇于自我革命是我们党跳出治乱兴衰历史周期率的第二个答案，以及新时代如何把党的政治建设摆在首位、推进全面从严治党？',
    targetModules: ['M4', 'M2'],
    targetChapters: ['ch17', 'ch03'],
    linkedQuestionIds: ['ch17-q01', 'ch17-q02', 'ch17-q04'],
    pointPool: [
      { id: 'p1', text: '全面从严治党是新时代党的建设的鲜明主题，坚持党要管党、全面从严治党是根本方针', correct: true, pageRef: 'P342', chapter: '第十七章' },
      { id: 'p2', text: '两个答案：第一个答案是“让人民来监督政府”（民主），第二个答案是“自我革命”，一外一内相辅相成', correct: true, pageRef: 'P356', chapter: '第十七章' },
      { id: 'p3', text: '把党的政治建设摆在首位（党的根本性建设，决定党的建设方向和效果），首要任务是保证全党服从中央、维护党中央权威和集中统一领导', correct: true, pageRef: 'P346', chapter: '第十七章' },
      { id: 'p4', text: '以伟大的自我革命引领伟大的社会革命，坚持不敢腐、不能腐、不想腐一体推进', correct: true, pageRef: 'P354', chapter: '第十七章' },
      { id: 'p5', text: '健全全面从严治党体系，时刻保持解决大党独有难题的清醒和坚定', correct: true, pageRef: 'P358', chapter: '第十七章' },
      { id: 'd1', text: '全面从严治党已经取得压倒性胜利，可以歇歇脚、松口气了', correct: false, whyWrong: '教材强调：全面从严治党永远在路上，党的自我革命永远在路上，决不能有松劲歇脚、疲劳厌战的情绪。' },
      { id: 'd2', text: '党的作风建设是党的根本性建设，应摆在党的政治建设之前', correct: false, whyWrong: '教材明确：党的政治建设是党的根本性建设，必须把党的政治建设摆在首位。' },
    ],
    crossChapterElevation: '收官压轴【治理桥闭环】：第17章自我革命回应第3章党的领导，最终保证第1/2章中国式现代化和民族复兴伟业行稳致远！',
  },
];

writeJson('exam_drills.json', {
  title: '习概全书审题拆解与采分点组装实战库（覆盖M1–M4四大板块）',
  totalDrills: examDrills.length,
  drills: examDrills,
});

// Summary report
const noClozeCount = textbookReviewBank.questions.filter(
  (q) => q.answerPoints.reduce((acc, p) => acc + (p.match(/\{\{.+?\}\}/g) || []).length, 0) === 0
).length;
console.log('✅ Enriched data built successfully!');
console.log(`   - Review questions: ${textbookReviewBank.questions.length} (missing cloze: ${noClozeCount})`);
console.log(`   - Knowledge graph: ${graphNodes.length} nodes, ${graphEdges.length} edges`);
console.log(`   - Exam drills: ${examDrills.length} cases across M1–M4`);
console.log(`   - Cross links built for 69 essays ↔ 33 concepts ↔ 151 MCQs`);
