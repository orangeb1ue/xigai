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

// Load immutable knowledge base files into memory once (instant <5ms queries)
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), 'utf-8'));

const manifest = readJson('manifest.json');
const syllabusToc = readJson('syllabus_toc.json');
const knowledgeBase = readJson('knowledge_base.json');
const searchChunks = readJson('search_chunks.json');
const coreConcepts = readJson('core_concepts_index.json');
const mcqBank = readJson('mcq_bank_151.json');
const essayBank = readJson('essay_sprint_bank.json');
const pastExam = readJson('past_exam_2024_fall.json');

const kbById = new Map(knowledgeBase.map((u) => [u.id, u]));

function readProgress() {
  try {
    return JSON.parse(fs.readFileSync(PROGRESS_PATH, 'utf-8'));
  } catch {
    return {
      examDate: '2026-12-13',
      mcq: { round: 1, answered: {}, wrongIds: [], starIds: [] },
      essays: {},
      sprintTasks: {}
    };
  }
}

function writeProgress(data) {
  fs.writeFileSync(PROGRESS_PATH, JSON.stringify(data, null, 2), 'utf-8');
}

function searchAll(rawQuery) {
  const q = (rawQuery || '').trim();
  if (!q) return { query: '', chunks: [], mcqs: [], essays: [], concepts: [] };
  const terms = q.split(/\s+/).filter(Boolean);

  const scoreText = (text) => {
    let score = 0;
    for (const t of terms) {
      if (text.includes(t)) {
        score += 10;
        // Count extra occurrences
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

  const essayMatches = [];
  for (const e of essayBank.essays) {
    const hay = e.title + ' ' + e.chapterLabel + ' ' + e.points.join(' ');
    const s = scoreText(hay);
    if (s > 0) essayMatches.push({ score: s, ...e });
  }
  essayMatches.sort((a, b) => b.score - a.score);

  const conceptMatches = [];
  for (const c of coreConcepts) {
    const hay = c.name + ' ' + c.summary + ' ' + c.keywords.join(' ');
    const s = scoreText(hay);
    if (s > 0) conceptMatches.push({ score: s, ...c });
  }
  conceptMatches.sort((a, b) => b.score - a.score);

  return {
    query: q,
    chunks: chunkMatches.slice(0, 25),
    mcqs: mcqMatches.slice(0, 20),
    essays: essayMatches.slice(0, 10),
    concepts: conceptMatches.slice(0, 10),
  };
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

const server = http.createServer((req, res) => {
  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = urlObj.pathname;

  // API Routes
  if (req.method === 'GET' && pathname === '/api/health') {
    return sendJson(res, 200, {
      ok: true,
      node: process.version,
      stats: manifest.stats,
      mcqs: mcqBank.totalQuestions,
      essays: essayBank.essays.length,
    });
  }

  if (req.method === 'GET' && pathname === '/api/bootstrap') {
    return sendJson(res, 200, {
      manifest,
      syllabusToc,
      mcqBank,
      essayBank,
      coreConcepts,
      pastExam,
      progress: readProgress(),
    });
  }

  if (req.method === 'GET' && pathname.startsWith('/api/chapter/')) {
    const id = pathname.replace('/api/chapter/', '').trim();
    const unit = kbById.get(id);
    if (!unit) return sendJson(res, 404, { error: 'Chapter not found' });
    return sendJson(res, 200, unit);
  }

  if (req.method === 'GET' && pathname === '/api/search') {
    const q = urlObj.searchParams.get('q') || '';
    return sendJson(res, 200, searchAll(q));
  }

  if (req.method === 'POST' && pathname === '/api/progress') {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 2_000_000) req.destroy();
    });
    req.on('end', () => {
      try {
        const parsed = JSON.parse(raw || '{}');
        writeProgress(parsed);
        sendJson(res, 200, { ok: true });
      } catch (err) {
        sendJson(res, 400, { error: 'Invalid JSON payload' });
      }
    });
    return;
  }

  // Static files in public/
  const safePath = pathname === '/' ? '/index.html' : pathname;
  const filePath = path.normalize(path.join(PUBLIC_DIR, safePath));
  if (!filePath.startsWith(PUBLIC_DIR)) {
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
  console.log(`\n🚀 习概 3 天冲刺复习实验室 & 备考总控已启动！`);
  console.log(`   本地访问: http://localhost:${PORT}`);
  console.log(`   Node 版本: ${process.version} | 教材切片: ${searchChunks.length} | 必考选择: ${mcqBank.totalQuestions} | 预测大题: ${essayBank.essays.length}\n`);
});
