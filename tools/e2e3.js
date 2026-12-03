// 题型筛选 / 搜索 / 只重置进度 —— 回归
const { spawn } = require('child_process');
const os = require('os');

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const URL = 'file:///C:/Users/MENG/Documents/deepseek-harness/default-workspace/quiz/index.html';
const PORT = 9600 + Math.floor(Math.random() * 150);

const child = spawn(EDGE, [
  '--headless=new', '--disable-gpu', `--remote-debugging-port=${PORT}`,
  '--no-first-run', '--no-default-browser-check',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  '--user-data-dir=' + os.tmpdir() + '\\edge-e2e3-' + process.pid,
  URL
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const SCRIPT = `(() => {
  const R = [];
  const ok = (n, p, i) => R.push({ name: n, pass: !!p, info: i === undefined ? '' : String(i) });
  const q = (s) => document.querySelector(s);
  const qa = (s) => Array.prototype.slice.call(document.querySelectorAll(s));
  const chip = (t) => qa('.chip').filter(b => b.getAttribute('data-type') === t)[0];
  try {
    ok('题型筛选条渲染', qa('.chip').length >= 3, qa('.chip').map(b => b.textContent).join(' | '));

    // 多选题筛选
    const before = q('#qNo').textContent;
    chip('multiple').click();
    ok('切到多选题后队列收敛', /\\/ 27 题/.test(q('#qNo').textContent), before + ' → ' + q('#qNo').textContent);
    ok('多选题标签正确', q('#qType').textContent === '多选题', q('#qType').textContent);
    ok('多选题只出多选题', window.QuizApp.getCurrent().type === 'multiple', window.QuizApp.getCurrent().type);

    // 切回全部
    chip('all').click();
    ok('切回全部恢复总数', /\\/ 130 题/.test(q('#qNo').textContent), q('#qNo').textContent);

    // 搜索：默认热门术语
    q('#btnSearch').click();
    ok('搜索面板打开', q('#search').hidden === false);
    ok('默认展示术语', qa('.sr-term').length > 0, qa('.sr-term').length + ' 条');

    // 搜「淬火」
    const inp = q('#searchInput');
    inp.value = '淬火';
    inp.dispatchEvent(new Event('input'));
    const terms = qa('.sr-term').length, qs = qa('.sr-q').length;
    ok('搜索结果含术语', terms > 0, terms + ' 条术语');
    ok('搜索结果含题目', qs > 0, qs + ' 道题');
    const hasDef = qa('.sr-term').some(el => el.textContent.length > 20);
    ok('术语带释义正文', hasDef);

    // 点题目跳转
    const target = qa('.sr-q')[0];
    const qid = target.getAttribute('data-qid');
    target.click();
    ok('点结果关闭搜索', q('#search').hidden === true);
    ok('跳转到目标题', window.QuizApp.getCurrent().id === qid, q('#qNo').textContent);
    ok('跳转后按原题库定位', window.QuizApp.getCurrent().stem.length > 0);

    // 只重置进度
    window.confirm = () => true;
    window.QuizApp.setMode('order');
    qa('.opt')[0].click();
    q('#btnSubmit').click();
    q('#btnFav').click();
    const progBefore = Object.keys(window.QuizApp.getState().progress).length;
    const favBefore = window.QuizApp.getState().fav.length;
    q('#btnMenu').click();
    qa('.tab').filter(t => t.getAttribute('data-tab') === 'data')[0].click();
    q('#btnResetProgress').click();
    const st = window.QuizApp.getState();
    ok('重置前进度非空', progBefore > 0, progBefore + ' 条');
    ok('只重置进度：progress 清空', Object.keys(st.progress).length === 0);
    ok('只重置进度：收藏保留', st.fav.length === favBefore && favBefore > 0, st.fav.length);
    ok('统计报告渲染', q('#report').innerHTML.indexOf('按题型统计') !== -1);
  } catch (e) {
    R.push({ name: 'EXCEPTION ' + e.message, pass: false, info: '' });
  }
  return R;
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
  await sleep(1500);
  await send('Runtime.evaluate', { expression: 'localStorage.clear()' });
  await send('Page.enable', {});
  await send('Page.reload', { ignoreCache: true });
  await sleep(2200);

  const r = await send('Runtime.evaluate', { expression: SCRIPT, returnByValue: true });
  const rows = (r.result.result && r.result.result.value) || [];
  let fail = 0;
  for (const row of rows) {
    if (!row.pass) fail++;
    console.log(`${row.pass ? 'PASS' : 'FAIL'}  ${row.name}${row.info ? '   [' + row.info + ']' : ''}`);
  }
  console.log(`\n${rows.length - fail}/${rows.length} 通过`);
  ws.close();
  child.kill();
  process.exit(fail ? 1 : 0);
})();
