// 把 index.html 引用的 css/js 全部内联，产出安卓壳用的单文件 assets/index.html
// 用法：node tools/inline-assets.js <源目录> <输出目录>
const fs = require('fs');
const path = require('path');

const srcDir = process.argv[2] || '.';
const outDir = process.argv[3] || 'dist';

let html = fs.readFileSync(path.join(srcDir, 'index.html'), 'utf8');

// 1) 内联 CSS
html = html.replace(/<link[^>]+href=["']([^"']+\.css)["'][^>]*>/g, (m, href) => {
  const file = path.join(srcDir, href);
  const css = fs.readFileSync(file, 'utf8');
  return '<style>\n' + css + '\n</style>';
});

// 2) 内联 JS（按出现顺序替换，保持依赖顺序）
html = html.replace(/<script[^>]+src=["']([^"']+\.js)["'][^>]*>\s*<\/script>/g, (m, src) => {
  const file = path.join(srcDir, src);
  const js = fs.readFileSync(file, 'utf8');
  if (js.indexOf('</script') !== -1) {
    throw new Error('脚本里含有 </script 字面量，无法安全内联：' + src);
  }
  return '<script>\n/* ' + src + ' */\n' + js + '\n</script>';
});

if (/<script[^>]+src=/.test(html) || /<link[^>]+href=/.test(html)) {
  throw new Error('还有未内联的外部资源');
}

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'index.html'), html, 'utf8');
console.log('内联完成：' + path.join(outDir, 'index.html') + '  ' + Buffer.byteLength(html) + ' 字节');
