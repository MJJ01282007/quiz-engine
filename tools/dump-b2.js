const fs=require('fs'), path=require('path');
global.window = global;
require(path.join(__dirname,'..','js','bank-default.js'));
const raw = global.BUILTIN_BANK;
const B = Array.isArray(raw) ? raw : ((raw && raw.questions) || []);
const lines = B.map(q=>(q.category||'')+'｜'+(q.stem||'').slice(0,60));
fs.writeFileSync(path.join(__dirname,'..','..','_stems.txt'), lines.join('\n'),'utf8');
console.log('B', B.length, 'written', lines.length);
