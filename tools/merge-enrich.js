#!/usr/bin/env node
/**
 * merge-enrich.js — 把分批补写的「选项解析 + 关键词」合并回题库
 * 用法：node tools/merge-enrich.js bank_import.json tools/batches 27 out.json
 */
const fs = require('fs');
const path = require('path');

const bankPath = process.argv[2] || 'bank_import.json';
const dir = process.argv[3] || 'tools/batches';
const size = Number(process.argv[4] || 27);
const outPath = process.argv[5] || 'bank_final.json';

const bank = JSON.parse(fs.readFileSync(bankPath, 'utf8'));
const list = bank.questions || bank;

let files = fs.readdirSync(dir).filter((f) => /^enrich-\d+\.json$/.test(f))
  .sort((a, b) => parseInt(a.match(/\d+/)[0]) - parseInt(b.match(/\d+/)[0]));

let merged = 0;
const missing = [];
files.forEach((f, idx) => {
  const batchNo = parseInt(f.match(/\d+/)[0]);
  const offset = (batchNo - 1) * size;
  let arr;
  try { arr = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { console.log(`! ${f} JSON 解析失败: ${e.message}`); return; }
  if (!Array.isArray(arr)) { console.log(`! ${f} 不是数组`); return; }
  arr.forEach((item) => {
    const gi = offset + Number(item.i);
    const q = list[gi];
    if (!q) return;
    if (item.optionAnalysis && typeof item.optionAnalysis === 'object') {
      const oa = {};
      Object.keys(item.optionAnalysis).forEach((k) => {
        const kk = String(k).toUpperCase().replace(/[^A-H]/g, '');
        const v = String(item.optionAnalysis[k] || '').trim();
        if (kk && v) oa[kk] = v;
      });
      q.optionAnalysis = Object.assign({}, q.optionAnalysis || {}, oa);
    }
    if (Array.isArray(item.keywords) && item.keywords.length) {
      q.keywords = item.keywords.map(String).map((s) => s.trim()).filter(Boolean);
    }
    merged += 1;
  });
});

list.forEach((q, i) => {
  if (!q.optionAnalysis || !Object.keys(q.optionAnalysis).length) missing.push(i + 1);
  if (!q.keywords || !q.keywords.length) missing.push('kw:' + (i + 1));
});

const out = bank.questions ? Object.assign({}, bank, { questions: list }) : { name: '题库', version: '2.0', questions: list };
fs.writeFileSync(outPath, JSON.stringify(out, null, 2), 'utf8');
console.log(`合并 ${files.length} 批，${merged} 条记录 -> ${outPath}`);
console.log(`总题 ${list.length}；仍缺选项解析 ${list.filter((q) => !q.optionAnalysis || !Object.keys(q.optionAnalysis).length).length} 题；缺关键词 ${list.filter((q) => !q.keywords || !q.keywords.length).length} 题`);
