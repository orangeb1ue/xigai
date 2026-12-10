import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pastEssayIds, findPassage } from '../public/js/navigation.js';
import { state, SPRINT_TASKS } from '../public/js/state.js';
import { getFilteredEssays } from '../public/js/essays.js';

const data = name => JSON.parse(readFileSync(new URL('../data/' + name + '.json', import.meta.url), 'utf8'));
const bank = data('textbook_review_answers');
const essays = new Map(bank.questions.map(q => [q.id, q]));
const chunks = new Map(data('search_chunks').map(c => [c.chunkId, c]));
const concepts = new Map(data('core_concepts_index').map(c => [c.conceptId, c]));
const mcqs = new Map(data('mcq_bank_151').questions.map(q => [q.id, q]));

test('past papers link to an answer covering the specific topic in the right chapter', () => {
  const topics = {
    'past-01': ['两个维护'], 'past-02': ['新发展理念'], 'past-03': ['四个全面', '战略目标', '战略举措'],
    'past-04': ['绿水青山'], 'past-05': ['两个结合'], 'past-06': ['人民福祉', '党的领导'],
  };
  for (const item of data('past_exam_2024_fall').items) {
    const q = essays.get(pastEssayIds[item.id]);
    assert.equal(q?.chapterId, item.chapterId, item.title);
    for (const word of topics[item.id]) assert.ok(q.answerPoints.join('').includes(word), word);
  }
});

test('sprint links cover all core and composite essays without overlap', () => {
  state.data = { textbookReviewBank: bank };
  const seen = new Set();
  const sizes = SPRINT_TASKS.filter(t => t.action.type === 'essays').map(({ action }) => {
    state.essayMod = action.mod;
    state.essayLayer = action.layer;
    const questions = getFilteredEssays();
    for (const q of questions) {
      assert.ok(!seen.has(q.id), q.id);
      seen.add(q.id);
    }
    return questions.length;
  });
  assert.deepEqual(sizes, [10, 12, 7, 40]);
  assert.equal(seen.size, essays.size);
});

test('every passage maps to its own paragraphs even with earlier matching terms', () => {
  for (const u of data('knowledge_base')) {
    const texts = [...u.introParagraphs, ...u.subsections.flatMap(s => s.paragraphs),
      ...u.sections.flatMap(s => [...s.introParagraphs, ...s.subsections.flatMap(t => t.paragraphs)]), u.summary].filter(Boolean);
    const paragraphs = texts.map(textContent => ({ textContent, querySelector: () => true }));
    let offset = 0;
    for (const c of chunks.values()) {
      if (c.chapterId !== u.id) continue;
      assert.equal(findPassage(paragraphs, c.text), paragraphs[offset], c.chunkId);
      offset += c.text.split(/\n+/).length;
    }
    assert.equal(offset, texts.length, u.id);
  }
});

test('cross-links, drills, and textbook references resolve to existing destinations', () => {
  const links = data('cross_links');
  for (const [key, source, target] of [
    ['questionToConcepts', essays, concepts], ['conceptToQuestions', concepts, essays],
    ['questionToMcqs', essays, mcqs], ['mcqToQuestions', mcqs, essays],
    ['conceptToMcqs', concepts, mcqs], ['questionToRelatedQuestions', essays, essays],
  ]) {
    for (const [id, refs] of Object.entries(links[key])) {
      assert.ok(source.has(source === mcqs ? Number(id) : id), key + ' ' + id);
      for (const ref of refs) assert.ok(target.has(ref.id ?? ref), key + ' ' + id);
    }
  }
  for (const q of essays.values()) {
    for (const ev of q.textbookEvidence) assert.ok(chunks.has(ev.chunkId), q.id);
    for (const id of q.assemblyFormula?.atomIds || []) assert.equal(essays.get(id)?.layer, 'atom');
  }
  for (const d of data('exam_drills').drills) {
    for (const id of d.linkedQuestionIds) assert.ok(essays.has(id), id);
  }
  for (const m of mcqs.values()) assert.equal(chunks.get(m.chunkId)?.chapterId, m.chapterId);
  for (const c of concepts.values()) assert.equal(chunks.get(c.primaryChunkIds[0])?.chapterId, c.primaryChapterId);
});
