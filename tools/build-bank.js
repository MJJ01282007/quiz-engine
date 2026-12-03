#!/usr/bin/env node
/**
 * build-bank.js — 用 core.js 的 parseTextBank 把纯文本题库转成标准 JSON 题库
 * 用法：node tools/build-bank.js bank_raw.txt 输出.json [题库名]
 */
const fs = require('fs');
const path = require('path');
const QCore = require(path.join(__dirname, '..', 'js', 'core.js'));

const src = process.argv[2] || 'bank_raw.txt';
const out = process.argv[3] || 'questions.json';
const name = process.argv[4] || '导入题库';

const text = fs.readFileSync(src, 'utf8');
const r = QCore.parseTextBank(text);

// 选择题解析按关键词简单切分：若解析里出现 "A项"/"A 项" 等，仍保留在整题解析中（不强行拆分）
const clean = r.questions.map((q) => ({
  type: q.type,
  stem: q.stem,
  options: q.options,
  answer: q.answer,
  analysis: q.analysis,
  optionAnalysis: q.optionAnalysis,
  keywords: q.keywords,
  tags: q.tags || [],
  category: q.category || '',
  difficulty: q.difficulty || 0
}));

fs.writeFileSync(out, JSON.stringify({ name, version: '2.0', questions: clean }, null, 2), 'utf8');

console.log(`解析成功 ${clean.length} 题`);
if (r.skipped.length) {
  console.log(`跳过 ${r.skipped.length} 题：`);
  r.skipped.slice(0, 10).forEach((s) => console.log('  - ' + s));
}
const noAna = clean.filter((q) => !q.analysis).length;
const noOptAna = clean.filter((q) => !Object.keys(q.optionAnalysis || {}).length).length;
console.log(`无整题解析 ${noAna} 题；无选项解析 ${noOptAna} 题`);
