// 用 CDP 截图（可先执行一段 JS，用于触发交互态）。
// 用法：node tools/cdp-shot.js <url> <out.png> [preScript] [waitMs] [width] [height]
const { spawn } = require('child_process');
const fs = require('fs');
const os = require('os');

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const [url, out, pre, waitArg, wArg, hArg] = process.argv.slice(2);
const waitMs = Number(waitArg || 1200);
const width = Number(wArg || 1400);
const height = Number(hArg || 1000);
const PORT = 9334 + Math.floor(Math.random() * 200);
const PROFILE = os.tmpdir() + '\\edge-cdp-shot-' + process.pid;

const child = spawn(EDGE, [
  '--headless=new', '--disable-gpu', '--hide-scrollbars', `--remote-debugging-port=${PORT}`,
  '--no-first-run', '--no-default-browser-check', '--user-data-dir=' + PROFILE,
  `--window-size=${width},${height}`, url
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  let target = null;
  for (let i = 0; i < 40 && !target; i++) {
    await sleep(250);
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const pages = list.filter((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      target = pages.find((t) => t.url.includes('index.html')) || pages[0];
    } catch (e) { /* not up */ }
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
  await send('Page.enable', {});
  await send('Page.reload', { ignoreCache: true });
  await sleep(waitMs);

  if (pre) {
    const r = await send('Runtime.evaluate', { expression: pre, returnByValue: true, awaitPromise: true });
    if (r.result && r.result.exceptionDetails) {
      console.error('PRE EXC', r.result.exceptionDetails.exception && r.result.exceptionDetails.exception.description);
    }
    await sleep(300);
  }

  const shot = await send('Page.captureScreenshot', { format: 'png' });
  if (!shot.result || !shot.result.data) { console.error('no image'); child.kill(); process.exit(1); }
  fs.writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
  console.log(out, fs.statSync(out).size, 'bytes');
  ws.close();
  child.kill();
  process.exit(0);
})();
