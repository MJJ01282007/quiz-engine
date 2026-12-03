/* 生成 js/knowledge.js：按章节分组，并把术语库词条关联到出现它的章节 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
global.window = global;
require(path.join(root, 'js', 'bank-default.js'));
const glossary = require(path.join(root, 'js', 'glossary.js'));

const bank = global.BUILTIN_BANK;
if (!bank || !Array.isArray(glossary)) {
  console.error('缺少题库或术语库', !!bank, Array.isArray(glossary));
  process.exit(1);
}

function chapterRank(name) {
  const m = name.match(/第([一二三四五六七八九十]+)章/);
  if (!m) return 50;
  const map = { 一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 };
  return map[m[1]] || 99;
}

const groups = new Map();
for (const q of bank.questions) {
  const ch = (q.category || '未分类').trim();
  if (!groups.has(ch)) groups.set(ch, []);
  groups.get(ch).push(q);
}

const chapters = [...groups.keys()]
  .sort((a, b) => chapterRank(a) - chapterRank(b) || a.localeCompare(b, 'zh'))
  .map(name => {
    const qs = groups.get(name);
    const text = qs.map(q =>
      [q.stem, q.analysis, ...Object.values(q.optionAnalysis || {})].join(' ')
    ).join(' ');
    const terms = glossary.filter(g =>
      text.includes(g.term) || (g.alias || []).some(a => a && a.length > 1 && text.includes(a))
    ).map(g => ({
      term: g.term, alias: g.alias || [], definition: g.definition,
      examPoint: g.examPoint || '', pitfall: g.pitfall || '', extra: g.extra || ''
    }));
    return { name, count: qs.length, terms };
  });

const used = new Set();
chapters.forEach(c => c.terms.forEach(t => used.add(t.term)));
const rest = glossary.filter(g => !used.has(g.term)).map(g => ({
  term: g.term, alias: g.alias || [], definition: g.definition,
  examPoint: g.examPoint || '', pitfall: g.pitfall || '', extra: g.extra || ''
}));
if (rest.length) chapters.push({ name: '通用术语', count: 0, terms: rest });

fs.writeFileSync(
  path.join(root, 'js', 'knowledge.js'),
  '/* 自动生成，勿手改：章节 -> 知识点词条 */\nwindow.KNOWLEDGE = ' +
    JSON.stringify({ version: 1, chapters }, null, 1) + ';\n',
  'utf8'
);

console.log('章节', chapters.length, '词条', chapters.reduce((a, c) => a + c.terms.length, 0));
chapters.forEach(c => console.log('  ', c.name, c.count + '题', c.terms.length + '条'));
