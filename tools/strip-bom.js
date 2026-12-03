const fs = require('fs');
const p = process.argv[2];
let s = fs.readFileSync(p, 'utf8');
const before = (s.match(/\uFEFF/g) || []).length;
s = s.replace(/\uFEFF/g, '');
fs.writeFileSync(p, s, 'utf8');
const after = (fs.readFileSync(p, 'utf8').match(/\uFEFF/g) || []).length;
console.log('BOM before=' + before + ' after=' + after + ' bytes=' + Buffer.byteLength(s));
