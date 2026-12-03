// 用 CDP 在 headless Edge 里执行一段 JS 并打印结果。
// 用法：node tools/cdp.js "<url>" "<expression>" [waitMs]
const { spawn } = require('child_process');

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const url = process.argv[2];
const expr = process.argv[3];
const waitMs = Number(process.argv[4] || 1500);
const PORT = 9333;

const child = spawn(EDGE, [
  '--headless=new', '--disable-gpu', `--remote-debugging-port=${PORT}`,
  '--no-first-run', '--user-data-dir=' + require('os').tmpdir() + '\\edge-cdp-prof',
  url
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  let target = null;
  for (let i = 0; i < 40 && !target; i++) {
    await sleep(250);
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      target = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
    } catch (e) { /* not up yet */ }
  }
  if (!target) { console.error('CDP not reachable'); child.kill(); process.exit(1); }

  const ws = new WebSocket(target.webSocketDebuggerUrl);
  const send = (method, params) => new Promise((resolve) => {
    const id = send.n = (send.n || 0) + 1;
    const onMsg = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id === id) { ws.removeEventListener('message', onMsg); resolve(m); }
    };
    ws.addEventListener('message', onMsg);
    ws.send(JSON.stringify({ id, method, params }));
  });

  await new Promise((r) => ws.addEventListener('open', r));
  await sleep(waitMs);
  const res = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (res.result && res.result.exceptionDetails) console.error('EXC', JSON.stringify(res.result.exceptionDetails).slice(0, 400));
  else console.log(JSON.stringify(res.result && res.result.result && res.result.result.value, null, 1));
  ws.close();
  child.kill();
  process.exit(0);
})();
