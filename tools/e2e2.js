// 新增交互的回归：结论条 / 背题 / 字号 / 夜间 / 勾选保留 / 自动跳转
// 用法：node tools/e2e2.js
const { spawn } = require('child_process');
const os = require('os');

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const path = require('path');
const URL = require('url').pathToFileURL(
  path.join(__dirname, '..', 'index.html')).href;
const PORT = 9800 + Math.floor(Math.random() * 150);

const child = spawn(EDGE, [
  '--headless=new', '--disable-gpu', `--remote-debugging-port=${PORT}`,
  '--no-first-run', '--no-default-browser-check',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  '--user-data-dir=' + os.tmpdir() + '\\edge-e2e2-' + process.pid,
  URL
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const STEP1 = `(() => {
  const R = [];
  const ok = (n, p, i) => R.push({ name: n, pass: !!p, info: i === undefined ? '' : String(i) });
  const q = (s) => document.querySelector(s);
  const qa = (s) => Array.prototype.slice.call(document.querySelectorAll(s));
  try {
    // 结论条：未提交时隐藏
    ok('未提交不显示结论条', q('#verdict').hidden === true);

    // 答错 → 结论条出现并给出正确答案
    qa('.opt')[0].click();
    q('#btnSubmit').click();
    const v = q('#verdict');
    ok('提交后出现结论条', v.hidden === false, v.textContent.trim());
    ok('结论条含正确答案', /正确答案/.test(v.textContent), v.textContent.replace(/\\s+/g, ' ').slice(0, 60));
    ok('答错时结论条是红色态', v.className.indexOf('bad') !== -1, v.className);

    // 勾选保留：先回到未提交状态（换一题）
    q('#btnNext').click();
    qa('.opt')[1].click();
    q('#btnNext').click();          // 切走
    q('#btnPrev').click();          // 切回来
    const picked = qa('.opt.picked').length;
    ok('切题后未提交的勾选保留', picked === 1, 'picked=' + picked);

    // 点题号开答题卡
    q('#qNo').click();
    ok('点题号打开答题卡', q('#sheet').hidden === false);
    q('#sheetClose').click();

    // 背题模式
    const studyBtn = qa('.mode').filter(b => b.getAttribute('data-mode') === 'study')[0];
    studyBtn.click();
    ok('背题：结论条为说明态', q('#verdict').className.indexOf('study') !== -1, q('#verdict').textContent.trim().slice(0, 30));
    ok('背题：解析常驻展开', q('#analysis').hidden === false);
    ok('背题：隐藏查看解析按钮', q('#btnAnalysis').hidden === true);
    ok('背题：主按钮变下一题', q('#btnSubmit').textContent.trim() === '下一题');
    const greenAll = qa('.opt.correct').length;
    const ansLen = (window.QuizApp.getCurrent().answer || []).length;
    ok('背题：正确选项高亮数量一致', greenAll === ansLen, greenAll + '/' + ansLen);

    // 字号 / 夜间
    q('#btnMenu').click();
    qa('.tab').filter(t => t.getAttribute('data-tab') === 'display')[0].click();
    qa('#segFs [data-fs]').filter(b => b.getAttribute('data-fs') === '3')[0].click();
    ok('字号切到大档', document.documentElement.getAttribute('data-fs') === '3', document.documentElement.getAttribute('data-fs'));
    qa('#segTheme [data-theme]').filter(b => b.getAttribute('data-theme') === 'dark')[0].click();
    ok('夜间模式生效', document.documentElement.getAttribute('data-theme') === 'dark');
    const bg = getComputedStyle(document.body).backgroundColor;
    const lum = (bg.match(/\\d+/g) || []).slice(0, 3).reduce((a, b) => a + Number(b), 0) / 3;
    ok('夜间背景变深', lum < 80, bg + ' 亮度=' + Math.round(lum));
    // 自动跳转开关
    qa('#segAutoNext [data-auto]').filter(b => b.getAttribute('data-auto') === '1')[0].click();
    ok('自动跳转开关可开', window.QuizApp.getState().settings.autoNext === true);
    q('#modalClose').click();

    // 回到顺序模式，准备测自动跳转
    qa('.mode').filter(b => b.getAttribute('data-mode') === 'order')[0].click();
    const before = q('#qNo').textContent;
    const cur = window.QuizApp.getCurrent();
    cur.answer.forEach(k => {
      const o = qa('.opt').filter(x => x.getAttribute('data-key') === k)[0];
      if (o) o.click();
    });
    q('#btnSubmit').click();
    R.push({ name: '__before__', pass: true, info: before });
  } catch (e) {
    R.push({ name: 'EXCEPTION ' + e.message, pass: false, info: '' });
  }
  return R;
})()`;

const STEP2 = `(() => {
  const qno = document.querySelector('#qNo').textContent;
  const data = JSON.parse(localStorage.getItem('quizapp.data.v2') || '{}');
  return { qno: qno, fs: document.documentElement.getAttribute('data-fs'), theme: document.documentElement.getAttribute('data-theme'), autoNext: (data.settings || {}).autoNext };
})()`;

(async () => {
  let target = null;
  for (let i = 0; i < 40 && !target; i++) {
    await sleep(250);
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const pages = list.filter((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      target = pages.find((t) => t.url.includes('index.html')) || pages[0];
    } catch (e) { /* wait */ }
  }
  if (!target) { console.error('CDP not reachable'); child.kill(); process.exit(1); }

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  const send = (method, params) => new Promise((resolve) => {
    const id = send.n = (send.n || 0) + 1;
    const timer = setTimeout(() => resolve({ timeout: true }), 20000);
    const onMsg = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id === id) { clearTimeout(timer); ws.removeEventListener('message', onMsg); resolve(m); }
    };
    ws.addEventListener('message', onMsg);
    ws.send(JSON.stringify({ id, method, params }));
  });

  await new Promise((r) => ws.addEventListener('open', r));
  await sleep(1600);
  await send('Runtime.evaluate', { expression: 'localStorage.clear()' });

  const r1 = await send('Runtime.evaluate', { expression: STEP1, returnByValue: true });
  if (r1.timeout) { console.error('step1 timeout'); child.kill(); process.exit(1); }
  const rows = (r1.result.result && r1.result.result.value) || [];
  const before = (rows.find((r) => r.name === '__before__') || {}).info || '';
  const visible = rows.filter((r) => r.name !== '__before__');

  await sleep(1400);
  const r2 = await send('Runtime.evaluate', { expression: STEP2, returnByValue: true });
  const after = (r2.result.result && r2.result.result.value) || {};

  visible.push({
    name: '答对后自动跳到下一题',
    pass: after.qno !== before && /第 2 /.test(after.qno),
    info: before + ' → ' + after.qno
  });
  visible.push({ name: '字号/夜间/开关写入本地', pass: after.fs === '3' && after.theme === 'dark' && after.autoNext === true, info: JSON.stringify(after) });

  let fail = 0;
  for (const r of visible) {
    if (!r.pass) fail++;
    console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name}${r.info ? '   [' + r.info + ']' : ''}`);
  }
  console.log(`\n${visible.length - fail}/${visible.length} 通过`);
  ws.close();
  child.kill();
  process.exit(fail ? 1 : 0);
})();
