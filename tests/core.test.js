'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

const core = require(path.join(__dirname, '..', 'js', 'core.js'));
const {
  normalizeQuestion,
  normalizeBank,
  gradeQuestion,
  tokenizeByKeywords,
  renderKeywordHtml,
  parseTextBank,
  escapeHtml,
  uniq
} = core;

/* ------------------------------------------------------------------ */
describe('normalizeQuestion', () => {
  test('题干缺失返回 ok:false / 缺少题干', () => {
    const r = normalizeQuestion({ options: { A: '甲', B: '乙' }, answer: 'A' });
    assert.equal(r.ok, false);
    assert.equal(r.reason, '缺少题干');
    assert.equal(r.question, undefined);
  });

  test('题干只有空白也判定缺失', () => {
    const r = normalizeQuestion({ stem: '   ', options: { A: '甲', B: '乙' }, answer: 'A' });
    assert.equal(r.ok, false);
    assert.equal(r.reason, '缺少题干');
  });

  test('正常单选：题干/选项/答案/type 全部归一', () => {
    const r = normalizeQuestion({
      stem: '钢铁淬火后得到的主要组织是（ ）',
      options: { A: '马氏体', B: '奥氏体', C: '珠光体' },
      answer: 'A',
      analysis: '淬火得到马氏体。'
    });
    assert.equal(r.ok, true);
    const q = r.question;
    assert.equal(q.type, 'single');
    assert.equal(q.stem, '钢铁淬火后得到的主要组织是（ ）');
    assert.deepEqual(q.options, [
      { key: 'A', text: '马氏体' },
      { key: 'B', text: '奥氏体' },
      { key: 'C', text: '珠光体' }
    ]);
    assert.deepEqual(q.answer, ['A']);
    assert.equal(q.analysis, '淬火得到马氏体。');
    assert.equal(typeof q.id, 'string');
    assert.ok(q.id.length > 1);
  });

  test('选项写成 {A:"…"} 对象', () => {
    const r = normalizeQuestion({ stem: '题目', options: { A: '甲', B: '乙' }, answer: 'B' });
    assert.equal(r.ok, true);
    assert.deepEqual(r.question.options, [
      { key: 'A', text: '甲' },
      { key: 'B', text: '乙' }
    ]);
    assert.deepEqual(r.question.answer, ['B']);
    assert.equal(r.question.type, 'single');
  });

  test('选项写成数组 [{key,text}]', () => {
    const r = normalizeQuestion({
      stem: '题目',
      options: [{ key: 'A', text: '甲' }, { key: 'B', text: '乙' }, { key: 'C', text: '丙' }],
      answer: 'B'
    });
    assert.equal(r.ok, true);
    assert.deepEqual(r.question.options.map((o) => o.key), ['A', 'B', 'C']);
    assert.deepEqual(r.question.options.map((o) => o.text), ['甲', '乙', '丙']);
    assert.deepEqual(r.question.answer, ['B']);
  });

  test('选项数组里缺 key 时按位置补 A/B/C', () => {
    const r = normalizeQuestion({ stem: '题目', options: ['甲', '乙', '丙'], answer: 'C' });
    assert.equal(r.ok, true);
    assert.deepEqual(r.question.options, [
      { key: 'A', text: '甲' },
      { key: 'B', text: '乙' },
      { key: 'C', text: '丙' }
    ]);
    assert.deepEqual(r.question.answer, ['C']);
    assert.equal(r.question.type, 'single');
  });

  test('答案 "A" → ["A"]', () => {
    const r = normalizeQuestion({ stem: '题目', options: { A: '甲', B: '乙' }, answer: 'A' });
    assert.deepEqual(r.question.answer, ['A']);
  });

  test('答案 "ABC" → ["A","B","C"] 且类型为 multiple', () => {
    const r = normalizeQuestion({ stem: '题目', options: { A: '甲', B: '乙', C: '丙', D: '丁' }, answer: 'ABC' });
    assert.equal(r.ok, true);
    assert.deepEqual(r.question.answer, ['A', 'B', 'C']);
    assert.equal(r.question.type, 'multiple');
  });

  test('答案 "A、B、C" → ["A","B","C"]', () => {
    const r = normalizeQuestion({ stem: '题目', options: { A: '甲', B: '乙', C: '丙', D: '丁' }, answer: 'A、B、C' });
    assert.equal(r.ok, true);
    assert.deepEqual(r.question.answer, ['A', 'B', 'C']);
    assert.equal(r.question.type, 'multiple');
  });

  test('type=single 但答案多字母 → 自动纠正为 multiple', () => {
    const r = normalizeQuestion({
      stem: '题目',
      type: 'single',
      options: { A: '甲', B: '乙', C: '丙' },
      answer: 'AC'
    });
    assert.equal(r.ok, true);
    assert.equal(r.question.type, 'multiple');
    assert.deepEqual(r.question.answer, ['A', 'C']);
  });

  test('判断题 "√" → 生成 正确/错误 两选项且答案为 A', () => {
    const r = normalizeQuestion({ stem: '淬火可以提高钢的硬度。', answer: '√' });
    assert.equal(r.ok, true);
    assert.deepEqual(r.question.options, [
      { key: 'A', text: '正确' },
      { key: 'B', text: '错误' }
    ]);
    assert.deepEqual(r.question.answer, ['A']);
  });

  test('判断题 "对" → 答案为 A', () => {
    const r = normalizeQuestion({ stem: '回火可以消除内应力。', answer: '对' });
    assert.equal(r.ok, true);
    assert.deepEqual(r.question.options.map((o) => o.text), ['正确', '错误']);
    assert.deepEqual(r.question.answer, ['A']);
  });

  test('判断题 "错" → 答案为 B', () => {
    const r = normalizeQuestion({ stem: '淬火后不需要回火。', answer: '错' });
    assert.equal(r.ok, true);
    assert.deepEqual(r.question.options.map((o) => o.text), ['正确', '错误']);
    assert.deepEqual(r.question.answer, ['B']);
  });

  test('答案字母不在选项范围 → ok:false / 答案不在选项范围内', () => {
    const r = normalizeQuestion({ stem: '题目', options: { A: '甲', B: '乙' }, answer: 'D' });
    assert.equal(r.ok, false);
    assert.equal(r.reason, '答案不在选项范围内');
  });

  test('选项不足两个 → ok:false / 选项不足两个', () => {
    const r = normalizeQuestion({ stem: '题目', options: { A: '只有一个' }, answer: 'A' });
    assert.equal(r.ok, false);
    assert.equal(r.reason, '选项不足两个');
  });

  test('空选项文本被过滤后只剩一个 → ok:false', () => {
    const r = normalizeQuestion({ stem: '题目', options: { A: '甲', B: '   ', C: '' }, answer: 'A' });
    assert.equal(r.ok, false);
    assert.equal(r.reason, '选项不足两个');
  });
});

/* ------------------------------------------------------------------ */
describe('normalizeBank', () => {
  test('过滤非法项并记录错误', () => {
    const { questions, errors } = normalizeBank([
      { stem: '合法题', options: { A: '甲', B: '乙' }, answer: 'A' },
      { options: { A: '甲', B: '乙' }, answer: 'A' }, // 缺题干
      { stem: '选项不足', options: { A: '甲' }, answer: 'A' },
      { stem: '答案越界', options: { A: '甲', B: '乙' }, answer: 'E' },
      { stem: '合法题二', options: { A: '甲', B: '乙' }, answer: 'B' }
    ]);
    assert.equal(questions.length, 2);
    assert.deepEqual(questions.map((q) => q.stem), ['合法题', '合法题二']);
    assert.equal(errors.length, 3);
    assert.equal(errors[0], '第 2 条：缺少题干');
    assert.equal(errors[1], '第 3 条：选项不足两个');
    assert.equal(errors[2], '第 4 条：答案不在选项范围内');
  });

  test('相同 id 去重，只保留第一条', () => {
    const { questions, errors } = normalizeBank([
      { id: 'dup-1', stem: '第一次出现', options: { A: '甲', B: '乙' }, answer: 'A' },
      { id: 'dup-1', stem: '第二次出现应被丢弃', options: { A: '丙', B: '丁' }, answer: 'B' },
      { id: 'uniq-2', stem: '另一题', options: { A: '甲', B: '乙' }, answer: 'A' }
    ]);
    assert.equal(questions.length, 2);
    assert.deepEqual(questions.map((q) => q.id), ['dup-1', 'uniq-2']);
    assert.equal(questions[0].stem, '第一次出现');
    assert.deepEqual(errors, []);
  });

  test('非数组入参按单条处理', () => {
    const { questions } = normalizeBank({ stem: '单条', options: { A: '甲', B: '乙' }, answer: 'A' });
    assert.equal(questions.length, 1);
    assert.equal(questions[0].stem, '单条');
  });
});

/* ------------------------------------------------------------------ */
describe('gradeQuestion', () => {
  const make = (raw) => {
    const r = normalizeQuestion(raw);
    assert.equal(r.ok, true);
    return r.question;
  };

  test('单选对：correct=true 且回带 selected/correctKeys', () => {
    const q = make({ stem: '题', options: { A: '甲', B: '乙', C: '丙' }, answer: 'B' });
    const res = gradeQuestion(q, 'B');
    assert.equal(res.correct, true);
    assert.deepEqual(res.selected, ['B']);
    assert.deepEqual(res.correctKeys, ['B']);
  });

  test('单选错：correct=false', () => {
    const q = make({ stem: '题', options: { A: '甲', B: '乙', C: '丙' }, answer: 'B' });
    const res = gradeQuestion(q, ['A']);
    assert.equal(res.correct, false);
    assert.deepEqual(res.selected, ['A']);
  });

  test('多选全对', () => {
    const q = make({ stem: '题', options: { A: '甲', B: '乙', C: '丙', D: '丁' }, answer: 'ACD' });
    const res = gradeQuestion(q, ['A', 'C', 'D']);
    assert.equal(res.correct, true);
    assert.deepEqual(res.correctKeys, ['A', 'C', 'D']);
  });

  test('多选漏选算错', () => {
    const q = make({ stem: '题', options: { A: '甲', B: '乙', C: '丙', D: '丁' }, answer: 'ACD' });
    assert.equal(gradeQuestion(q, ['A', 'C']).correct, false);
    assert.equal(gradeQuestion(q, ['A']).correct, false);
  });

  test('多选多选算错', () => {
    const q = make({ stem: '题', options: { A: '甲', B: '乙', C: '丙', D: '丁' }, answer: 'ACD' });
    assert.equal(gradeQuestion(q, ['A', 'B', 'C', 'D']).correct, false);
  });

  test('选择顺序不同（["C","A"] vs ["A","C"]）判对', () => {
    const q = make({ stem: '题', options: { A: '甲', B: '乙', C: '丙' }, answer: 'AC' });
    const res = gradeQuestion(q, ['C', 'A']);
    assert.equal(res.correct, true);
    assert.deepEqual(res.selected, ['C', 'A']);
  });

  test('小写字母输入被归一为大写后仍判对', () => {
    const q = make({ stem: '题', options: { A: '甲', B: '乙', C: '丙' }, answer: 'AC' });
    assert.equal(gradeQuestion(q, ['a', 'c']).correct, true);
  });

  test('未作答（空数组）算错', () => {
    const q = make({ stem: '题', options: { A: '甲', B: '乙' }, answer: 'A' });
    const res = gradeQuestion(q, []);
    assert.equal(res.correct, false);
    assert.deepEqual(res.selected, []);
  });
});

/* ------------------------------------------------------------------ */
describe('tokenizeByKeywords', () => {
  test('普通文本按关键词切分', () => {
    const tokens = tokenizeByKeywords('今天学习淬火工艺', ['淬火']);
    assert.deepEqual(tokens, [
      { type: 'text', text: '今天学习' },
      { type: 'kw', text: '淬火', term: '淬火' },
      { type: 'text', text: '工艺' }
    ]);
  });

  test('无关键词时整段作为一个 text token', () => {
    assert.deepEqual(tokenizeByKeywords('纯文本', []), [{ type: 'text', text: '纯文本' }]);
    assert.deepEqual(tokenizeByKeywords('', ['淬火']), []);
  });

  test('长词优先：「表面淬火」整体命中而不是「淬火」', () => {
    const tokens = tokenizeByKeywords('表面淬火处理', [{ term: '淬火' }, { term: '表面淬火' }]);
    assert.deepEqual(tokens, [
      { type: 'kw', text: '表面淬火', term: '表面淬火' },
      { type: 'text', text: '处理' }
    ]);
  });

  test('alias 别名命中，term 回落为主词', () => {
    const tokens = tokenizeByKeywords('淬硬性好的钢', [{ term: '淬火', alias: ['淬硬'] }]);
    assert.deepEqual(tokens, [
      { type: 'kw', text: '淬硬', term: '淬火' },
      { type: 'text', text: '性好的钢' }
    ]);
  });

  test('renderKeywordHtml 转义并输出带 data-term 的 span', () => {
    const html = renderKeywordHtml('a<b,淬火', [{ term: '淬火' }]);
    assert.equal(html, 'a&lt;b,<span class="kw" data-term="淬火" tabindex="0">淬火</span>');
  });
});

/* ------------------------------------------------------------------ */
describe('parseTextBank', () => {
  const BANK = [
    '注意事项：本卷共 3 题，请认真作答，不要提前翻页。',
    '一、单选题',
    '1．钢铁淬火后得到的主要组织是（ ）',
    'A．马氏体',
    'B．奥氏体',
    'C．珠光体',
    'D．铁素体',
    '答案：A',
    '[解析] 淬火得到马氏体。',
    '2．下列属于表面淬火的是（ ）',
    'A．感应加热淬火',
    'B．完全退火',
    'C．正火',
    'D．回火',
    '答案：B',
    '二、多选题',
    '3．淬火的目的包括（ ）',
    'A．提高硬度',
    'B．提高耐磨性',
    'C．降低强度',
    'D．获得马氏体组织',
    '答案：ABD',
    '[解析] 淬火提高硬度和耐磨性，获得马氏体。'
  ].join('\n');

  test('题数 / 题型 / 答案数组 / 选项 / 解析', () => {
    const r = parseTextBank(BANK);
    assert.equal(r.errors.length, 0);
    assert.deepEqual(r.skipped, []);
    assert.equal(r.questions.length, 3);

    const [q1, q2, q3] = r.questions;

    assert.equal(q1.type, 'single');
    assert.equal(q1.stem, '钢铁淬火后得到的主要组织是（ ）');
    assert.deepEqual(q1.options.map((o) => o.key), ['A', 'B', 'C', 'D']);
    assert.deepEqual(q1.options.map((o) => o.text), ['马氏体', '奥氏体', '珠光体', '铁素体']);
    assert.deepEqual(q1.answer, ['A']);
    assert.equal(q1.analysis, '淬火得到马氏体。');

    assert.equal(q2.type, 'single');
    assert.equal(q2.stem, '下列属于表面淬火的是（ ）');
    assert.deepEqual(q2.answer, ['B']);
    assert.equal(q2.analysis, '');

    assert.equal(q3.type, 'multiple');
    assert.equal(q3.stem, '淬火的目的包括（ ）');
    assert.deepEqual(q3.options.map((o) => o.text), ['提高硬度', '提高耐磨性', '降低强度', '获得马氏体组织']);
    assert.deepEqual(q3.answer, ['A', 'B', 'D']);
    assert.equal(q3.analysis, '淬火提高硬度和耐磨性，获得马氏体。');
  });

  test('题型标题之前的「注意事项」说明行被丢弃', () => {
    const r = parseTextBank(BANK);
    assert.equal(r.questions.length, 3);
    r.questions.forEach((q) => {
      assert.ok(!q.stem.includes('注意事项'), '题干不应包含说明行：' + q.stem);
      assert.ok(!q.stem.includes('本卷共'));
    });
    assert.ok(!JSON.stringify(r.questions).includes('不要提前翻页'));
    assert.equal(r.questions[0].stem, '钢铁淬火后得到的主要组织是（ ）');
  });

  test('===FILE: 第一章=== 分块：标记不进题干，category 写入', () => {
    const text = [
      '===FILE: 第一章 金属学基础===',
      '一、单选题',
      '1．题目甲（ ）',
      'A．甲选项',
      'B．乙选项',
      '答案：A',
      '2．题目乙（ ）',
      'A．丙选项',
      'B．丁选项',
      '答案：B'
    ].join('\n');
    const r = parseTextBank(text);
    assert.equal(r.questions.length, 2);
    assert.equal(r.questions[0].stem, '题目甲（ ）');
    assert.equal(r.questions[1].stem, '题目乙（ ）');
    assert.equal(r.questions[0].category, '第一章 金属学基础');
    assert.equal(r.questions[1].category, '第一章 金属学基础');
    r.questions.forEach((q) => assert.ok(!q.stem.includes('===FILE')));
  });

  test('多块文本各自带 category，互不串味', () => {
    const text = [
      '===FILE: 第一章===',
      '一、单选题',
      '1．第一章的题（ ）',
      'A．甲',
      'B．乙',
      '答案：A',
      '===FILE: 第二章.docx===',
      '一、单选题',
      '1．第二章的题（ ）',
      'A．丙',
      'B．丁',
      '答案：B'
    ].join('\n');
    const r = parseTextBank(text);
    assert.equal(r.questions.length, 2);
    assert.equal(r.questions[0].category, '第一章');
    assert.equal(r.questions[1].category, '第二章');
    assert.deepEqual(r.questions[1].answer, ['B']);
  });
});

/* ------------------------------------------------------------------ */
// 曾经的真实缺陷，现已修复；保留为回归测试。
describe('回归：原型链 / 判断题映射', () => {
  test('BUG-1 uniq 不会被 Object 原型属性名吞掉', () => {
    assert.deepEqual(uniq(['toString', 'a', 'b', 'a']), ['toString', 'a', 'b']);
    assert.deepEqual(uniq(['constructor', 'valueOf']), ['constructor', 'valueOf']);
  });

  test('BUG-2 normalizeBank 的 id 撞原型属性名时不丢题', () => {
    const r = normalizeBank([
      { id: 'toString', stem: '题目一', options: { A: '甲', B: '乙' }, answer: 'A' },
      { id: 'constructor', stem: '题目二', options: { A: '甲', B: '乙' }, answer: 'B' }
    ]);
    assert.equal(r.questions.length, 2);
  });

  test('BUG-3 显式「正确/错误」选项时 对/错/√/× 映射为 A/B', () => {
    const t1 = normalizeQuestion({ stem: '判断题', options: { A: '正确', B: '错误' }, answer: '√' });
    assert.equal(t1.ok, true);
    assert.deepEqual(t1.question.answer, ['A']);

    const t2 = normalizeQuestion({ stem: '判断题', options: { A: '正确', B: '错误' }, answer: '错' });
    assert.equal(t2.ok, true);
    assert.deepEqual(t2.question.answer, ['B']);

    const t3 = normalizeQuestion({ stem: '判断题', options: { A: '错误', B: '正确' }, answer: '对' });
    assert.deepEqual(t3.question.answer, ['B']);
  });
});

/* ------------------------------------------------------------------ */
describe('escapeHtml', () => {
  test('<script> 被转义', () => {
    assert.equal(escapeHtml('<script>alert(1)</script>'), '&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  test('& 被转义且不重复转义已转义实体', () => {
    assert.equal(escapeHtml('a & b'), 'a &amp; b');
    assert.equal(escapeHtml('&amp;'), '&amp;amp;');
  });

  test('引号与 null/undefined 处理', () => {
    assert.equal(escapeHtml('"双" \'单\''), '&quot;双&quot; &#39;单&#39;');
    assert.equal(escapeHtml(null), '');
    assert.equal(escapeHtml(undefined), '');
    assert.equal(escapeHtml(0), '0');
  });
});
