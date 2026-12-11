import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, 'data');
const PUBLIC_DIR = path.join(__dirname, 'public');
const PROGRESS_PATH = path.join(DATA_DIR, 'user_progress.json');
const PORT = Number(process.env.PORT || 3088);

const readJson = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), 'utf-8'));

const manifest = readJson('manifest.json');
const syllabusToc = readJson('syllabus_toc.json');
const knowledgeBase = readJson('knowledge_base.json');
const searchChunks = readJson('search_chunks.json');
const coreConcepts = readJson('core_concepts_index.json');
const mcqBank = readJson('mcq_bank_151.json');
const pastExam = readJson('past_exam_2024_fall.json');
const macroArchitecture = readJson('macro_architecture.json');
const textbookReviewBank = readJson('textbook_review_answers.json');
const knowledgeGraph = readJson('knowledge_graph.json');
const crossLinks = readJson('cross_links.json');
const examDrills = readJson('exam_drills.json');
const atomNetwork = readJson('atom_network.json');

const kbById = new Map(knowledgeBase.map((u) => [u.id, u]));
const chunkIndexById = new Map(searchChunks.map((c, idx) => [c.chunkId, idx]));

function readProgress() {
  try {
    const p = JSON.parse(fs.readFileSync(PROGRESS_PATH, 'utf-8'));
    p.mcq = p.mcq || { round: 1, answered: {}, wrongIds: [], starIds: [] };
    p.mcq.answered = p.mcq.answered || {};
    p.mcq.wrongIds = p.mcq.wrongIds || [];
    p.mcq.starIds = p.mcq.starIds || [];
    p.reviewMastery = p.reviewMastery || {};
    p.reviewMeta = p.reviewMeta || {};
    p.drillHistory = p.drillHistory || {};
    p.sprintTasks = p.sprintTasks || {};
    p.preferences = p.preferences || { theme: 'light', recallLevel: 2, focusMode: false };
    return p;
  } catch {
    return {
      examDate: '2026-12-13',
      mcq: { round: 1, answered: {}, wrongIds: [], starIds: [] },
      reviewMastery: {},
      reviewMeta: {},
      drillHistory: {},
      sprintTasks: {},
      preferences: { theme: 'light', recallLevel: 2, focusMode: false },
    };
  }
}

function writeProgress(data) {
  const payload = JSON.stringify(data, null, 2);
  const tmp = `${PROGRESS_PATH}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 7)}.tmp`;
  try {
    fs.writeFileSync(tmp, payload, 'utf-8');
    let renamed = false;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        fs.renameSync(tmp, PROGRESS_PATH);
        renamed = true;
        break;
      } catch (err) {
        if (err && (err.code === 'EPERM' || err.code === 'EBUSY' || err.code === 'EACCES') && attempt < 2) {
          continue;
        }
        // Fallback for Windows file-lock contention on rename
        fs.writeFileSync(PROGRESS_PATH, payload, 'utf-8');
        renamed = true;
        break;
      }
    }
    if (!renamed) fs.writeFileSync(PROGRESS_PATH, payload, 'utf-8');
  } finally {
    try {
      if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
    } catch {
      // ignore temp cleanup errors
    }
  }
}

function searchAll(rawQuery) {
  const q = (rawQuery || '').trim();
  if (!q) return { query: '', chunks: [], mcqs: [], reviewQuestions: [], concepts: [] };
  const terms = q.split(/\s+/).filter(Boolean);

  const scoreText = (text) => {
    let score = 0;
    for (const t of terms) {
      if (text.includes(t)) {
        score += 10;
        let idx = text.indexOf(t);
        let hits = 0;
        while (idx !== -1 && hits < 5) {
          hits++;
          idx = text.indexOf(t, idx + t.length);
        }
        score += hits * 2;
      }
    }
    return score;
  };

  const chunkMatches = [];
  for (const c of searchChunks) {
    const s = scoreText(c.text + ' ' + c.breadcrumb.join(' '));
    if (s > 0) chunkMatches.push({ score: s, ...c });
  }
  chunkMatches.sort((a, b) => b.score - a.score);

  const mcqMatches = [];
  for (const m of mcqBank.questions) {
    const hay = m.stem + ' ' + m.options.map((o) => o.text).join(' ') + ' ' + (m.textbookExcerpt || '');
    const s = scoreText(hay);
    if (s > 0) mcqMatches.push({ score: s, ...m });
  }
  mcqMatches.sort((a, b) => b.score - a.score);

  const reviewMatches = [];
  for (const rq of textbookReviewBank.questions) {
    const hay = rq.question + ' ' + rq.chapterTitle + ' ' + (rq.mnemonic || '') + ' ' + rq.answerPoints.join(' ');
    const s = scoreText(hay);
    if (s > 0) reviewMatches.push({ score: s, ...rq });
  }
  reviewMatches.sort((a, b) => b.score - a.score);

  const conceptMatches = [];
  for (const c of coreConcepts) {
    const hay = c.name + ' ' + c.summary + ' ' + (c.keywords || []).join(' ');
    const s = scoreText(hay);
    if (s > 0) conceptMatches.push({ score: s, ...c });
  }
  conceptMatches.sort((a, b) => b.score - a.score);

  return {
    query: q,
    chunks: chunkMatches.slice(0, 25),
    mcqs: mcqMatches.slice(0, 20),
    reviewQuestions: reviewMatches.slice(0, 15),
    concepts: conceptMatches.slice(0, 12),
  };
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function sendJson(res, status, payload) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(JSON.stringify(payload));
}

const server = http.createServer((req, res) => {
  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = urlObj.pathname;

  if (req.method === 'GET' && pathname === '/api/health') {
    return sendJson(res, 200, {
      ok: true,
      version: '3.0.0',
      node: process.version,
      stats: manifest.stats,
      mcqs: mcqBank.totalQuestions,
      reviewQuestions: textbookReviewBank.totalQuestions,
      graphNodes: knowledgeGraph.nodes.length,
      graphEdges: knowledgeGraph.edges.length,
      examDrills: examDrills.totalDrills,
    });
  }

  if (req.method === 'GET' && pathname === '/api/bootstrap') {
    return sendJson(res, 200, {
      manifest,
      syllabusToc,
      mcqBank,
      macroArchitecture,
      textbookReviewBank,
      coreConcepts,
      pastExam,
      knowledgeGraph,
      crossLinks,
      examDrills,
      atomNetwork,
      progress: readProgress(),
    });
  }

  if (req.method === 'GET' && pathname.startsWith('/api/chapter/')) {
    const raw = pathname.slice('/api/chapter/'.length).trim();
    let id;
    try {
      id = decodeURIComponent(raw);
    } catch {
      return sendJson(res, 400, { error: 'Invalid URI encoding' });
    }
    const unit = kbById.get(id);
    if (!unit) return sendJson(res, 404, { error: 'Chapter not found' });
    return sendJson(res, 200, unit);
  }

  if (req.method === 'GET' && pathname.startsWith('/api/chunk/')) {
    const raw = pathname.slice('/api/chunk/'.length).trim();
    let chunkId;
    try {
      chunkId = decodeURIComponent(raw);
    } catch {
      return sendJson(res, 400, { error: 'Invalid URI encoding' });
    }
    const idx = chunkIndexById.get(chunkId);
    if (idx === undefined) return sendJson(res, 404, { error: 'Chunk not found' });
    const chunk = searchChunks[idx];
    const prevChunk = idx > 0 && searchChunks[idx - 1].chapterId === chunk.chapterId ? searchChunks[idx - 1] : null;
    const nextChunk = idx < searchChunks.length - 1 && searchChunks[idx + 1].chapterId === chunk.chapterId ? searchChunks[idx + 1] : null;
    return sendJson(res, 200, { chunk, prevChunk, nextChunk });
  }

  if (req.method === 'GET' && pathname === '/api/search') {
    return sendJson(res, 200, searchAll(urlObj.searchParams.get('q') || ''));
  }

  if (req.method === 'POST' && pathname === '/api/progress') {
    const chunks = [];
    let totalBytes = 0;
    let tooLarge = false;
    req.on('data', (chunk) => {
      if (tooLarge) return;
      totalBytes += chunk.length;
      if (totalBytes > 2_000_000) {
        tooLarge = true;
        sendJson(res, 413, { error: 'Payload too large' });
        req.resume();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooLarge) return;
      let parsed;
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        parsed = JSON.parse(raw || '{}');
      } catch {
        return sendJson(res, 400, { error: 'Invalid JSON payload' });
      }
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        return sendJson(res, 400, { error: 'Progress payload must be a JSON object' });
      }
      try {
        writeProgress(parsed);
        sendJson(res, 200, { ok: true });
      } catch (err) {
        console.error('Failed to write user_progress.json:', err);
        sendJson(res, 500, { error: 'Failed to persist progress' });
      }
    });
    return;
  }

  if (pathname.startsWith('/api/')) {
    return sendJson(res, 404, { error: 'API endpoint not found' });
  }

  const safePath = pathname === '/' ? '/index.html' : pathname;
  const filePath = path.normalize(path.join(PUBLIC_DIR, safePath));
  if (!(filePath === PUBLIC_DIR || filePath.startsWith(PUBLIC_DIR + path.sep))) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Not Found');
    }
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(content);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🚀 习概复习实验室 v3.0（交互知识图谱 · 三级主动回忆 · 跨章实战演练）已启动！`);
  console.log(`   本地访问: http://localhost:${PORT}`);
  console.log(`   Node ${process.version} | 图谱节点: ${knowledgeGraph.nodes.length} | 课后大题: ${textbookReviewBank.totalQuestions} | 实战演练: ${examDrills.totalDrills} | 必考选择: ${mcqBank.totalQuestions}\n`);
});
