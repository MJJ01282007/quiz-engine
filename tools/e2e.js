// 端到端功能回归（同步执行，避免 headless 定时器节流）。
// 用法：node tools/e2e.js
const { spawn } = require('child_process');
const os = require('os');

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const path = require('path');
const URL = require('url').pathToFileURL(
  path.join(__dirname, '..', 'index.html')).href;
const PORT = 9500 + Math.floor(Math.random() * 300);

const child = spawn(EDGE, [
  '--headless=new', '--disable-gpu', `--remote-debugging-port=${PORT}`,
  '--no-first-run', '--no-default-browser-check',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  '--user-data-dir=' + os.tmpdir() + '\\edge-e2e-' + process.pid,
  URL
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const SCRIPT = `(() => {
  const R = [];
  // 仓库自带的是 5 道示例题；随机/覆盖类断言需要更大的题库，先换成一组合成题
  try {
    if (window.QuizApp && QuizApp.getBank && QuizApp.getBank().questions.length < 30) {
      var GEN = [];
      for (var gi = 0; gi < 40; gi++) {
        GEN.push({ id: 'g' + gi, type: 'single', stem: '测试题 ' + (gi + 1) + '：下列哪一项正确？',
          options: [{ key: 'A', text: '甲' }, { key: 'B', text: '乙' }, { key: 'C', text: '丙' }, { key: 'D', text: '丁' }],
          answer: ['C'], analysis: '测试解析 ' + (gi + 1) + '。',
          optionAnalysis: { A: '正确', B: '错在乙', C: '错在丙', D: '错在丁' },
          keywords: [], tags: ['测试'], category: '测试', difficulty: 1 });
      }
      QuizApp.replaceBank(GEN, '合成题库（测试）');
    }
  } catch (e) {}
  const ok = (name, pass, info) => R.push({ name: name, pass: !!pass, info: info === undefined ? '' : String(info) });
  const q = (s) => document.querySelector(s);
  const qa = (s) => Array.prototype.slice.call(document.querySelectorAll(s));
  const txt = (s) => (q(s) ? q(s).textContent.trim() : '');
  const byText = (t) => qa('button').filter(function (b) { return b.textContent.trim() === t; })[0];
  try {
    ok('初始题号 1', txt('#qNo').indexOf('1') === 0 || /第\\s*1\\b/.test(txt('#qNo')), txt('#qNo'));
    ok('选项渲染 4 个', qa('.opt').length === 4, qa('.opt').length);
    ok('顶栏显示题库名', txt('#bankName').length > 2, txt('#bankName'));

    // 1) 未选答案提交
    q('#btnSubmit').click();
    ok('未选答案提交被拦截并提示', !q('#hint').hidden && txt('#hint').length > 0, txt('#hint'));
    ok('未选答案不产生进度', /已答\\s*0\\s*\\//.test(document.body.textContent), txt('#progressText'));

    // 2) 选第一个选项并提交
    qa('.opt')[0].click();
    q('#btnSubmit').click();
    ok('提交后进度 +1', /1\\s*\\//.test(txt('#progressText')), txt('#progressText'));
    ok('提交后解析自动展开', !q('#analysis').hidden);
    ok('选项出现判题着色', qa('.opt.correct, .opt.missed, .opt.wrong').length > 0, qa('.opt.correct, .opt.missed, .opt.wrong').length);

    // 3) 收藏
    q('#btnFav').click();
    ok('收藏计数 +1', txt('#favBadge') === '1', txt('#favBadge'));
    ok('收藏写入 localStorage', !!localStorage.getItem('quizapp.data.v2'));

    // 4) 解析收起/展开
    q('#btnAnalysis').click();
    var collapsed = q('#analysis').hidden;
    q('#btnAnalysis').click();
    ok('解析可收起可再展开', collapsed && !q('#analysis').hidden);

    // 5) 随机模式不重复
    var randBtn = byText('随机');
    ok('存在随机模式按钮', !!randBtn);
    if (randBtn) {
      randBtn.click();
      var seen = {};
      var dup = 0;
      for (var i = 0; i < 25; i++) {
        var no = txt('#qNo');
        if (seen[no]) dup++;
        seen[no] = 1;
        var nextBtn = byText('下一题');
        if (nextBtn) nextBtn.click();
      }
      ok('随机模式连续 25 题无重复', dup === 0, 'dup=' + dup + ' 覆盖=' + Object.keys(seen).length);
    }

    // 6) 错题本模式
    var orderBtn = byText('顺序');
    if (orderBtn) orderBtn.click();
    q('#btnWrongBook').click();
    ok('错题本模式进度按错题统计', /^错题\\s*1\\s*\\/\\s*1$/.test(txt('#progressText')), txt('#progressText'));
    ok('错题本队列只含答错题', /第\\s*1\\s*\\/\\s*1\\s*题/.test(txt('#qNo')), txt('#qNo'));

    // 7) 设置面板与重置入口
    q('#btnMenu').click();
    var resetBtn = qa('button').filter(function (b) { return /重置/.test(b.textContent); })[0];
    ok('设置面板有重置入口', !!resetBtn);
    ok('设置面板有 4 个标签页', qa('.tab, .modal-tab, [data-tab]').length >= 4, qa('.tab, .modal-tab, [data-tab]').length);

    // 8) 刷新后数据不丢（关掉面板写盘）
    if (resetBtn) {
      var panel = q('#btnMenu');
      if (panel) panel.click();
    }
    var raw = localStorage.getItem('quizapp.data.v2');
    var data = raw ? JSON.parse(raw) : null;
    ok('localStorage 结构含 progress', !!(data && (data.progress || data.favs || data.wrong)), raw ? Object.keys(data).join(',') : 'empty');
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
  await send('Runtime.evaluate', { expression: 'localStorage.clear(); "cleared"' });

  const res = await send('Runtime.evaluate', { expression: SCRIPT, returnByValue: true });
  if (res.timeout) { console.error('evaluate timed out'); child.kill(); process.exit(1); }
  const payload = res.result || {};
  if (payload.exceptionDetails) {
    console.error('EXC', JSON.stringify(payload.exceptionDetails).slice(0, 600));
    child.kill();
    process.exit(1);
  }
  const rows = (payload.result && payload.result.value) || [];
  let fail = 0;
  for (const r of rows) {
    if (!r.pass) fail++;
    console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.name}${r.info ? '   [' + r.info + ']' : ''}`);
  }
  console.log(`\n${rows.length - fail}/${rows.length} 通过`);

  // --- 刷新持久化：reload 后收藏/错题/进度必须还在 ---
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.method === 'Page.javascriptDialogOpening') {
      ws.send(JSON.stringify({ id: 9999, method: 'Page.handleJavaScriptDialog', params: { accept: true } }));
    }
  });
  await send('Page.enable', {});
  await send('Page.reload', { ignoreCache: true });
  await sleep(1600);
  const persist = await send('Runtime.evaluate', {
    expression: `JSON.stringify({fav: (document.querySelector('#favBadge')||{}).textContent, wrong: (document.querySelector('#wrongBadge')||{}).textContent, prog: (document.querySelector('#progressText')||{}).textContent})`,
    returnByValue: true
  });
  const pv = JSON.parse(persist.result.result.value);
  const keepOk = pv.fav === '1' && pv.wrong === '1' && /1\s*\//.test(pv.prog);
  rows.push({ name: ' reload 后收藏/错题/进度保留', pass: keepOk, info: JSON.stringify(pv) });
  if (!keepOk) fail++;

  // --- 重置数据 ---
  await send('Runtime.evaluate', { expression: `document.querySelector('#btnMenu').click(); 1`, returnByValue: true });
  await sleep(200);
  const resetRes = await send('Runtime.evaluate', {
    expression: `(() => {
      const btns = [...document.querySelectorAll('button')];
      const r = btns.find(b => /重置刷题记录|重置全部|清空全部/.test(b.textContent));
      if (!r) return 'no-reset-btn';
      r.click();
      return 'clicked';
    })()`,
    returnByValue: true
  });
  console.log('重置按钮：', resetRes.result.result.value);
  await sleep(300);
  const afterReset = await send('Runtime.evaluate', {
    expression: `JSON.stringify({fav: (document.querySelector('#favBadge')||{}).textContent, wrong: (document.querySelector('#wrongBadge')||{}).textContent, prog: (document.querySelector('#progressText')||{}).textContent})`,
    returnByValue: true
  });
  const av = JSON.parse(afterReset.result.result.value);
  const resetOk = av.fav === '0' && av.wrong === '0';
  rows.push({ name: '重置数据后收藏/错题清零', pass: resetOk, info: JSON.stringify(av) });
  if (!resetOk) fail++;
  rows.filter(r => !r.pass).forEach(r => console.log('FAIL ', r.name, r.info || ''));
  console.log(`${rows.length - fail}/${rows.length} 通过（含持久化与重置）`);
  ws.close();
  child.kill();
  process.exit(fail ? 1 : 0);
})();
