const fs=require('fs'), path=require('path');
global.window=global;
require(path.join(__dirname,'..','js','glossary.js'));
const G = global.GLOSSARY;
console.log('type', Array.isArray(G)?'array':typeof G);
if (!Array.isArray(G)) console.log('keys', Object.keys(G||{}).slice(0,8));
const arr = Array.isArray(G)?G:(G.terms||G.list||[]);
console.log('n', arr.length, 'sample', JSON.stringify(arr[0]||{}).slice(0,200));
fs.writeFileSync(path.join(__dirname,'..','..','_terms.txt'), arr.map(t=>t.term+'｜'+(t.definition||'').slice(0,60)).join('\n'),'utf8');
