#!/usr/bin/env node
/**
 * merge-proof.js —— 把校对后的整题解析合并回题库。
 * 用法：node tools/merge-proof.js bank_final.json tools/proof-A.json tools/proof-B.json ...
 */
const fs = require('fs');

const src = process.argv[2];
const proofs = process.argv.slice(3);
const bank = JSON.parse(fs.readFileSync(src, 'utf8'));
const qs = bank.questions;

let changed = 0;
const detail = [];
for (const p of proofs) {
  if (!fs.existsSync(p)) { console.log('跳过（不存在）:', p); continue; }
  const list = JSON.parse(fs.readFileSync(p, 'utf8'));
  for (const item of list) {
    const q = qs[item.i];
    if (!q) { console.log('题号越界:', item.i); continue; }
    if (!item.analysis || item.analysis.length < 20) { console.log('解析过短，跳过:', item.i); continue; }
    q.analysis = String(item.analysis).trim();
    changed++;
    detail.push(item.i);
  }
}

bank.name = bank.name && bank.name !== '导入题库'
  ? bank.name
  : '工程材料与成形技术 · 习题库（131 题）';
bank.version = bank.version || 1;
fs.writeFileSync(src, JSON.stringify(bank, null, 2), 'utf8');
console.log(`题库 ${qs.length} 题；替换整题解析 ${changed} 题：${detail.join(', ')}`);
