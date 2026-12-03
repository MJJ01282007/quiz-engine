#!/usr/bin/env node
/**
 * make-default.js — 把最终题库打包成 js/bank-default.js（挂到 window.BUILTIN_BANK）
 * 这样直接双击 index.html（file:// 协议）也能加载，不依赖 fetch。
 * 用法：node tools/make-default.js bank_final.json js/bank-default.js
 */
const fs = require('fs');

const src = process.argv[2] || 'bank_final.json';
const out = process.argv[3] || 'js/bank-default.js';
const bank = JSON.parse(fs.readFileSync(src, 'utf8'));

const body = `/* 内置题库（由 tools/make-default.js 生成，勿手改） */\nwindow.BUILTIN_BANK = ${JSON.stringify(bank)};\n`;
fs.writeFileSync(out, body, 'utf8');
console.log(`${out}  ${(bank.questions || []).length} 题  ${(Buffer.byteLength(body) / 1024).toFixed(0)} KB`);
