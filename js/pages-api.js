const files = {
  manifest:'manifest', syllabusToc:'syllabus_toc', mcqBank:'mcq_bank_151',
  macroArchitecture:'macro_architecture', textbookReviewBank:'textbook_review_answers',
  coreConcepts:'core_concepts_index', pastExam:'past_exam_2024_fall',
  knowledgeGraph:'knowledge_graph', crossLinks:'cross_links', examDrills:'exam_drills',
  atomNetwork:'atom_network', locations:'locations',
};
let cache;
function data() {
  return cache ??= Promise.all(Object.entries(files).map(async ([key, file]) => {
    const url = new URL('../data/' + file + '.json', import.meta.url);
    const r = await fetch(url);
    if (!r.ok) throw new Error(file + ': ' + r.status);
    return [key, await r.json()];
  })).then(Object.fromEntries);
}
function progress() {
  const fresh = {
    examDate:'2026-12-13', mcq:{round:1,answered:{},wrongIds:[],starIds:[]},
    reviewMastery:{}, reviewMeta:{}, drillHistory:{}, sprintTasks:{},
    preferences:{theme:'light',recallLevel:2,focusMode:false},
  };
  try { return {...fresh, ...JSON.parse(localStorage.getItem('xigai_pages_progress_v1') || '{}')}; }
  catch { return fresh; }
}
const tip = '公开复习版仅保留目录与页码，请对照纸质教材。';
const json = (x, status=200) => new Response(JSON.stringify(x), {
  status, headers:{'Content-Type':'application/json'},
});
export async function pagesFetch(request) {
  const u = new URL(request, location.href);
  const d = await data();
  if (u.pathname === '/api/bootstrap') {
    const {locations, ...payload} = d;
    return json({...payload, progress:progress()});
  }
  const route = u.pathname.match(/^\/api\/(chapter|chunk)\/(.+)$/);
  if (route) {
    let id;
    try { id = decodeURIComponent(route[2]); }
    catch { return json({error:'Invalid reference'},400); }
    if (route[1] === 'chapter') {
      const unit = d.syllabusToc.find(v=>v.id===id);
      return unit ? json({...unit,introParagraphs:[tip]}) : json({error:'Not found'},404);
    }
    const chunk = d.locations.find(v=>v.chunkId===id);
    return chunk ? json({chunk:{...chunk,text:tip},prevChunk:null,nextChunk:null}) : json({error:'Not found'},404);
  }
  if (u.pathname === '/api/search') {
    const query = (u.searchParams.get('q')??'').trim();
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const rank = (xs, info, limit) => xs.map(x=>{
      const hay=info(x).toLowerCase();
      return {...x, score:words.reduce((n,w)=>n+Number(hay.includes(w)),0)};
    }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,limit);
    return json({query,
      chunks:rank(d.locations,x=>x.breadcrumb.join(' '),25).map(x=>({...x,text:tip})),
      mcqs:rank(d.mcqBank.questions,x=>x.stem+' '+x.options.map(o=>o.text).join(' '),20),
      reviewQuestions:rank(d.textbookReviewBank.questions,x=>x.question+' '+x.chapterTitle+' '+x.answerPoints.join(' '),15),
      concepts:rank(d.coreConcepts,x=>x.name+' '+x.summary+' '+(x.keywords??[]).join(' '),12),
    });
  }
  return json({error:'Not found'},404);
}
