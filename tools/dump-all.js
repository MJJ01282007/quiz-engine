const fs=require('fs'), path=require('path');
global.window = global;
const G = require(path.join(__dirname,'..','js','glossary.js'));
const raw = require(path.join(__dirname,'..','js','bank-default.js')) || global.BUILTIN_BANK;
const B = Array.isArray(raw) ? raw : (raw.questions||[]);
fs.writeFileSync(path.join(__dirname,'..','..','_terms.txt'), G.map(t=>t.term+'｜'+(t.definition||'').slice(0,50)).join('\n'),'utf8');
fs.writeFileSync(path.join(__dirname,'..','..','_stems.txt'), B.map(q=>(q.category||'')+'｜'+(q.stem||'').slice(0,60)).join('\n'),'utf8');
console.log('terms', G.length, 'bank', B.length);
