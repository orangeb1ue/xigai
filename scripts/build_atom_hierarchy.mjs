import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, '..', 'data');

const readJson = (name) => JSON.parse(fs.readFileSync(path.join(DATA_DIR, name), 'utf-8'));
const writeJson = (name, obj) => fs.writeFileSync(path.join(DATA_DIR, name), JSON.stringify(obj, null, 2) + '\n', 'utf-8');

const tr = readJson('textbook_review_answers.json');
const macro = readJson('macro_architecture.json');

// ==================== 1. DEFINE 29 IRREDUCIBLE FOUNDATION ATOMS (ALL 18 UNITS COVERED, ZERO EXCLUSION) ====================
const ATOMS = {
  // M1: 总 · 思想旗帜 (5核)
  'ch00-q01': { short: '两个结合与当代马克思主义', role: '全书理论总密码' },
  'ch00-q02': { short: '科学体系与六个必须坚持', role: '世界观与方法论总纲' },
  'ch01-q02': { short: '新时代与社会主要矛盾', role: '历史方位总坐标' },
  'ch01-q04': { short: '五位一体与四个全面', role: '总体布局与战略布局' },
  'ch02-q03': { short: '中国式现代化特征与本质', role: '全书中心任务主轴' },

  // M2: 魂 · 核心立场与动力 (5核)
  'ch03-q01': { short: '党的全面领导最大优势', role: '根本政治保证底座' },
  'ch03-q03': { short: '党中央集中统一与两个维护', role: '最高政治原则' },
  'ch04-q01': { short: '以人民为中心根本立场', role: '全书价值红线' },
  'ch04-q04': { short: '全体人民共同富裕', role: '本质要求与奋斗方向' },
  'ch05-q02': { short: '全面深化改革总目标', role: '制度完善与治理现代化' },

  // M3: 体 · 五位一体与科教支撑 (12核)
  'ch06-q01': { short: '新发展理念与高质量发展', role: '首要任务核心原理' },
  'ch06-q02': { short: '社会主义基本经济制度', role: '经济制度基石' },
  'ch06-q03': { short: '加快构建新发展格局', role: '经济战略基点' },
  'ch07-q01': { short: '教育科技人才一体支撑', role: '基础性战略性支撑' },
  'ch08-q02': { short: '全过程人民民主三特征', role: '社会主义民主本质属性' },
  'ch08-q03': { short: '人民当家作主制度体系', role: '政治制度四梁八柱' },
  'ch09-q02': { short: '中国特色社会主义法治道路', role: '全面依法治国唯一正道' },
  'ch09-q03': { short: '中国特色社会主义法治体系', role: '依法治国总抓手五大体系' },
  'ch10-q01': { short: '文化自信深沉力量', role: '精神命脉与文化根基' },
  'ch11-q02': { short: '保障和改善民生着力点', role: '民生建设实操骨架' },
  'ch11-q03': { short: '共建共治共享社会治理', role: '基层治理现代化格局' },
  'ch12-q01': { short: '生态兴则文明兴与两山理念', role: '生态文明核心辩证法' },

  // M4: 保 · 安全强军统一外交与自我革命 (7核)
  'ch13-q02': { short: '总体国家安全观丰富内涵', role: '安全底线总遵循' },
  'ch14-q02': { short: '新时代强军目标', role: '强军兴军战略指向' },
  'ch14-q03': { short: '党对人民军队绝对领导', role: '建军之本与强军之魂' },
  'ch15-q01': { short: '一国与两制准确关系', role: '港澳台方针根本原则' },
  'ch16-q03': { short: '构建人类命运共同体', role: '外交思想核心理念' },
  'ch17-q02': { short: '把党的政治建设摆在首位', role: '党的根本性建设' },
  'ch17-q04': { short: '伟大自我革命第二个答案', role: '跳出历史周期率密钥' },
};

// ==================== 2. DEFINE ASSEMBLY RECIPES FOR ALL 40 COMPOSITE QUESTIONS ====================
const COMPOSITES = {
  'ch01-q01': { atoms: ['ch01-q02', 'ch03-q01'], hook: '从历史逻辑（站起来→富起来→强起来）与制度优势总结中国特色社会主义根本成就' },
  'ch01-q03': { atoms: ['ch00-q01', 'ch10-q01'], hook: '道路/理论/制度/文化四个自信有机统一，文化自信是更基础、更广泛、更深厚的自信' },
  'ch02-q01': { atoms: ['ch02-q03', 'ch04-q01'], hook: '中国梦本质是国家富强、民族振兴、人民幸福，把个人梦融入国家梦、民族梦' },
  'ch02-q02': { atoms: ['ch01-q02', 'ch02-q03'], hook: '全面建成小康社会是第一个百年奋斗目标，为“两步走”基本实现现代化奠定坚实基础' },
  'ch02-q04': { atoms: ['ch02-q03', 'ch00-q01'], hook: '打破“现代化=西方化”迷思，以五大特征拓展发展中国家路径，创造人类文明新形态' },

  'ch03-q02': { atoms: ['ch03-q01', 'ch03-q03'], hook: '体现在党的领导是全面的、系统的、整体的，覆盖改革发展稳定、内政外交国防、治党治国治军' },
  'ch03-q04': { atoms: ['ch03-q03', 'ch05-q02'], hook: '通过健全党中央议事协调与决策执行机制，把党的领导制度优势转化为国家治理效能' },
  'ch04-q02': { atoms: ['ch04-q01', 'ch11-q02'], hook: '围绕幼有所育、学有所教、劳有所得、病有所医等民生关切，不断增强获得感幸福感安全感' },
  'ch04-q03': { atoms: ['ch04-q01', 'ch17-q04'], hook: '以人民满意度为根本评判标准，永葆“赶考”的清醒和坚定，接受人民监督' },
  'ch05-q01': { atoms: ['ch05-q02', 'ch01-q04'], hook: '改革开放是决定当代中国命运的关键一招，坚持守正创新、问题导向，破除体制机制障碍' },
  'ch05-q03': { atoms: ['ch05-q02', 'ch03-q01'], hook: '把我国制度显著优势（党的领导、集中力量办大事、人民当家作主等）转化为治理效能' },
  'ch05-q04': { atoms: ['ch05-q02', 'ch06-q03'], hook: '推进高水平对外开放、稳步扩大制度型开放，以高水平开放促进深层次改革与高质量发展' },

  'ch06-q04': { atoms: ['ch06-q01', 'ch06-q03', 'ch04-q04'], hook: '三大实操抓手：实体经济与先进制造业（产业）+ 粮食安全与脱贫攻坚成果（振兴）+ 区域重大战略（协调）' },
  'ch07-q02': { atoms: ['ch07-q01', 'ch04-q01'], hook: '立德树人根本任务、办好人民满意的教育、加快建设高质量教育体系' },
  'ch07-q03': { atoms: ['ch07-q01', 'ch06-q01', 'ch13-q02'], hook: '打赢关键核心技术攻坚战、强化国家战略科技力量、健全新型举国体制，牢牢掌握发展主动权' },
  'ch07-q04': { atoms: ['ch07-q01', 'ch03-q01'], hook: '坚持党管人才原则、全方位培养引进用好人才，加快建设世界重要人才中心和创新高地' },
  'ch08-q01': { atoms: ['ch08-q03', 'ch08-q02', 'ch03-q01'], hook: '政治制度根植中国历史文化与国情，绝不照搬西方模式，坚持党的领导、人民当家作主、依法治国有机统一' },
  'ch08-q04': { atoms: ['ch08-q02', 'ch03-q01'], hook: '统战本质是大团结大联合，促进政党/民族/宗教/阶层/海内外同胞五大关系和谐，画出最大同心圆' },
  'ch09-q01': { atoms: ['ch09-q02', 'ch05-q02'], hook: '法治是治国理政基本方式，推进国家治理体系和治理能力现代化离不开法治固根本、稳预期、利长远' },
  'ch09-q04': { atoms: ['ch09-q03', 'ch09-q02'], hook: '坚持依法治国/依法执政/依法行政共同推进，法治国家/法治政府/法治社会一体建设，科学立法严格执法公正司法全民守法' },
  'ch10-q02': { atoms: ['ch10-q01', 'ch03-q01'], hook: '牢牢掌握党对意识形态工作领导权，坚持马克思主义指导地位根本制度，守好网络意识形态主阵地' },
  'ch10-q03': { atoms: ['ch10-q01', 'ch00-q01'], hook: '弘扬伟大建党精神，广泛践行社会主义核心价值观，筑牢全民族团结奋斗的精神支柱' },
  'ch10-q04': { atoms: ['ch10-q01', 'ch00-q01'], hook: '立足“第二个结合”，古为今用、推陈出新，推动创造性转化、创新性发展，建设中华民族现代文明' },
  'ch10-q05': { atoms: ['ch10-q01', 'ch12-q01'], hook: '坚持保护第一、合理利用，让博物馆文物、大地遗产、古籍文字“活”起来，守住中华文脉' },
  'ch11-q01': { atoms: ['ch04-q01', 'ch11-q02', 'ch04-q04'], hook: '在发展中保障和改善民生，坚持尽力而为、量力而行，把人民幸福作为现代化建设的出发点与落脚点' },
  'ch12-q02': { atoms: ['ch12-q01', 'ch06-q01'], hook: '加快形成绿色生产方式和生活方式，坚持先立后破、积极稳妥推进碳达峰碳中和，发展绿色低碳产业' },
  'ch12-q03': { atoms: ['ch12-q01', 'ch16-q03'], hook: '共建清洁美丽世界，积极参与全球气候治理，落实双碳承诺，推动全球可持续发展' },

  'ch13-q01': { atoms: ['ch13-q02', 'ch01-q02'], hook: '国家安全内涵外延空前丰富，传统安全与非传统安全威胁交织，必须居安思危、增强忧患意识' },
  'ch13-q03': { atoms: ['ch13-q02', 'ch06-q01'], hook: '发展是安全的基础，安全是发展的条件；以新安全格局保障新发展格局，实现高质量发展与高水平安全良性互动' },
  'ch13-q04': { atoms: ['ch13-q02', 'ch03-q01'], hook: '政治安全决定和影响其他各领域安全，核心是政权安全和制度安全，最根本的是维护党的领导和社会主义制度' },
  'ch14-q01': { atoms: ['ch14-q02', 'ch13-q02'], hook: '巩固国防和强大人民军队是民族复兴的战略支撑，统筹经济建设和国防建设，如期实现建军一百年奋斗目标' },
  'ch14-q04': { atoms: ['ch14-q02', 'ch14-q03'], hook: '政治建军（立军之本）+ 改革强军（必由之路）+ 科技强军（核心战斗力）+ 人才强军（要在得人）+ 依法治军（基本方式），聚焦备战打仗' },
  'ch15-q02': { atoms: ['ch15-q01', 'ch06-q03'], hook: '支持港澳融入国家发展大局（粤港澳大湾区建设），发挥“背靠祖国、联通世界”独特优势' },
  'ch15-q03': { atoms: ['ch15-q01', 'ch02-q03'], hook: '新时代党解决台湾问题的总体方略：坚持一个中国原则和“九二共识”，和平统一、一国两制，坚决反对“台独”分裂和外来干涉' },
  'ch16-q01': { atoms: ['ch16-q03', 'ch01-q02'], hook: '国际力量对比深刻调整、科技革命加速演进、全球性挑战频发，统筹国内国际两个大局' },
  'ch16-q02': { atoms: ['ch16-q03', 'ch13-q02'], hook: '坚持和平发展道路、独立自主原则、和平共处五项原则，坚决捍卫国家主权安全发展利益' },
  'ch16-q04': { atoms: ['ch16-q03', 'ch06-q01', 'ch13-q02'], hook: '全球发展倡议（发展）+ 全球安全倡议（安全）+ 全球文明倡议（文明），弘扬全人类共同价值，提供三大战略引领' },
  'ch16-q05': { atoms: ['ch16-q03', 'ch05-q02'], hook: '共商共建共享全球治理观，维护以联合国为核心的国际体系，推动高质量共建“一带一路”' },
  'ch17-q01': { atoms: ['ch17-q04', 'ch03-q01'], hook: '全面从严治党是新时代党的建设鲜明主题和根本方针，应对“四大考验”“四种危险”，为民族复兴提供坚强政治保证' },
  'ch17-q03': { atoms: ['ch17-q04', 'ch17-q02'], hook: '反腐败是最彻底的自我革命，不敢腐（惩治震慑）+ 不能腐（制度约束）+ 不想腐（思想觉悟）同时发力、同向发力、综合发力' },
};

// Verify every single one of the 69 questions is accounted for!
const qById = new Map(tr.questions.map((q) => [q.id, q]));
const atomUnlocks = {};
Object.keys(ATOMS).forEach((aid) => { atomUnlocks[aid] = []; });

let atomCount = 0;
let compCount = 0;

for (const q of tr.questions) {
  if (ATOMS[q.id]) {
    q.layer = 'atom';
    q.atomShortName = ATOMS[q.id].short;
    q.atomRole = ATOMS[q.id].role;
    delete q.assemblyFormula;
    atomCount++;
  } else if (COMPOSITES[q.id]) {
    const cfg = COMPOSITES[q.id];
    q.layer = 'composite';
    q.assemblyFormula = {
      atomIds: cfg.atoms,
      atoms: cfg.atoms.map((aid) => ({
        id: aid,
        short: ATOMS[aid].short,
        chapterTitle: qById.get(aid)?.chapterTitle || '',
      })),
      actionHook: cfg.hook,
    };
    cfg.atoms.forEach((aid) => {
      if (atomUnlocks[aid]) {
        atomUnlocks[aid].push({
          id: q.id,
          chapterTitle: q.chapterTitle,
          question: q.question,
        });
      }
    });
    compCount++;
  } else {
    throw new Error(`Unclassified question: ${q.id}`);
  }
}

// Attach reverse unlocks to every atom
for (const q of tr.questions) {
  if (q.layer === 'atom') {
    q.unlocks = atomUnlocks[q.id] || [];
    q.leverageCount = q.unlocks.length;
  }
}

writeJson('textbook_review_answers.json', tr);

// ==================== 3. BUILD ATOM BACKBONE NETWORK FOR GRAPH VIEW #3 ====================
// Direct semantic edges connecting the 29 Foundation Atoms across the 4 pillars (总 -> 魂 -> 体 -> 保)
const atomEdges = [
  // M1 internal + M1 -> M2/M3
  { source: 'ch00-q01', target: 'ch00-q02', label: '凝练为科学体系', type: 'causal' },
  { source: 'ch00-q02', target: 'ch01-q02', label: '立足新时代坐标', type: 'hierarchy' },
  { source: 'ch01-q02', target: 'ch01-q04', label: '展开总体战略布局', type: 'hierarchy' },
  { source: 'ch01-q04', target: 'ch02-q03', label: '聚焦中国式现代化', type: 'mainline' },
  { source: 'ch00-q01', target: 'ch10-q01', label: '第二个结合筑牢文化自信', type: 'causal' },

  // M2 Core & Soul radiating into M3 & M4
  { source: 'ch03-q01', target: 'ch03-q03', label: '最高政治原则', type: 'hierarchy' },
  { source: 'ch03-q01', target: 'ch09-q02', label: '社会主义法治之魂', type: 'causal' },
  { source: 'ch03-q01', target: 'ch14-q03', label: '党对军队绝对领导', type: 'causal' },
  { source: 'ch03-q01', target: 'ch17-q02', label: '政治建设统领党建', type: 'causal' },
  { source: 'ch04-q01', target: 'ch04-q04', label: '推进共同富裕', type: 'support' },
  { source: 'ch04-q01', target: 'ch08-q02', label: '政治上人民当家作主', type: 'support' },
  { source: 'ch04-q01', target: 'ch11-q02', label: '社会上保障改善民生', type: 'support' },
  { source: 'ch04-q01', target: 'ch13-q02', label: '以人民安全为宗旨', type: 'support' },
  { source: 'ch05-q02', target: 'ch06-q02', label: '完善基本经济制度', type: 'support' },
  { source: 'ch05-q02', target: 'ch11-q03', label: '社会治理现代化', type: 'support' },

  // M1 ch02-q03 (中国式现代化) radiating to M3 & M4
  { source: 'ch02-q03', target: 'ch06-q01', label: '首要任务：高质量发展', type: 'mainline' },
  { source: 'ch02-q03', target: 'ch07-q01', label: '科教人才战略支撑', type: 'mainline' },
  { source: 'ch02-q03', target: 'ch12-q01', label: '人与自然和谐共生', type: 'mainline' },
  { source: 'ch02-q03', target: 'ch16-q03', label: '走和平发展道路', type: 'mainline' },

  // M3 internal synergy
  { source: 'ch06-q01', target: 'ch06-q03', label: '构建新发展格局', type: 'support' },
  { source: 'ch06-q01', target: 'ch07-q01', label: '创新驱动科技自立', type: 'support' },
  { source: 'ch06-q01', target: 'ch12-q01', label: '绿色转型双碳协同', type: 'support' },
  { source: 'ch08-q02', target: 'ch08-q03', label: '制度体系保障民主', type: 'hierarchy' },
  { source: 'ch09-q02', target: 'ch09-q03', label: '五大法治体系总抓手', type: 'hierarchy' },

  // M4 internal & closing loop back to M2/M1
  { source: 'ch13-q02', target: 'ch14-q02', label: '强军保障国家安全', type: 'cross_progress' },
  { source: 'ch13-q02', target: 'ch16-q03', label: '统筹国内国际两个大局', type: 'cross_progress' },
  { source: 'ch15-q01', target: 'ch02-q03', label: '祖国完全统一民族复兴', type: 'cross_progress' },
  { source: 'ch17-q02', target: 'ch17-q04', label: '引领伟大自我革命', type: 'causal' },
  { source: 'ch17-q04', target: 'ch03-q01', label: '跳出周期率永葆执政力', type: 'causal' },
];

const atomNodes = Object.entries(ATOMS).map(([id, meta]) => {
  const q = qById.get(id);
  return {
    id,
    moduleId: q.moduleId,
    chapterId: q.chapterId,
    chapterTitle: q.chapterTitle,
    short: meta.short,
    role: meta.role,
    question: q.question,
    mnemonic: q.mnemonic,
    leverageCount: q.leverageCount || 0,
    unlockIds: (q.unlocks || []).map((u) => u.id),
  };
});

writeJson('atom_network.json', {
  version: '3.3.0',
  totalAtoms: atomCount,
  totalComposites: compCount,
  nodes: atomNodes,
  edges: atomEdges,
});

console.log(`✅ Built Two-Layer Knowledge Compilation System: ${atomCount} Foundation Atoms → ${compCount} Composite Assemblies (${atomEdges.length} backbone edges)`);
