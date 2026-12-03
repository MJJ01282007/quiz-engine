#!/usr/bin/env node
/**
 * split-batches.js — 把题库切成若干批，供人工/子代理补写「选项级解析 + 关键词」
 * 用法：node tools/split-batches.js bank_import.json tools/batches 27
 */
const fs = require('fs');
const path = require('path');

const src = process.argv[2] || 'bank_import.json';
const outDir = process.argv[3] || 'tools/batches';
const size = Number(process.argv[4] || 27);

const bank = JSON.parse(fs.readFileSync(src, 'utf8'));
const list = bank.questions || bank;
fs.mkdirSync(outDir, { recursive: true });

let n = 0;
for (let i = 0; i < list.length; i += size) {
  n += 1;
  const slice = list.slice(i, i + size).map((q, k) => ({
    i: k,
    type: q.type,
    stem: q.stem,
    options: q.options.map((o) => `${o.key}. ${o.text}`),
    answer: q.answer.join(''),
    analysis: q.analysis,
  }));
  const file = path.join(outDir, `batch-${n}.json`);
  fs.writeFileSync(file, JSON.stringify(slice, null, 2), 'utf8');
  console.log(`${file}  ${slice.length} 题  全局起点 ${i}`);
}
console.log(`共 ${n} 批，总题 ${list.length}`);
