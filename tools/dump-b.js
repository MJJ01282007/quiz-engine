const fs=require('fs'), path=require('path');
global.window = global;
const raw = require(path.join(__dirname,'..','js','bank-default.js'));
const B = Array.isArray(raw) ? raw : (raw.questions||[]);
console.log('B', B.length, 'first keys', Object.keys(B[0]||{}));
const lines = B.map(q=>(q.category||'')+'｜'+(q.stem||'').slice(0,60));
fs.writeFileSync(path.join(__dirname,'..','..','_stems.txt'), lines.join('\n'),'utf8');
console.log('written', lines.length);
