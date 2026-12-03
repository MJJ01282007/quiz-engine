# -*- coding: utf-8 -*-
"""用 CDP 驱动 headless Edge，验证答题页交互并截图。
用法：python tools/cdp-verify.py http://127.0.0.1:8765/index.html out.png
"""
import base64, json, os, socket, struct, subprocess, sys, time, urllib.request

EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
PORT = 9223


def ws_connect(url):
    u = url[5:]
    host_port, path = u.split("/", 1)
    path = "/" + path
    host, port = host_port.split(":")
    s = socket.create_connection((host, int(port)), timeout=15)
    key = base64.b64encode(os.urandom(16)).decode()
    req = ("GET %s HTTP/1.1\r\nHost: %s\r\nUpgrade: websocket\r\n"
           "Connection: Upgrade\r\nSec-WebSocket-Key: %s\r\n"
           "Sec-WebSocket-Version: 13\r\n\r\n" % (path, host_port, key))
    s.sendall(req.encode())
    buf = b""
    while b"\r\n\r\n" not in buf:
        buf += s.recv(4096)
    return s


def ws_send(s, obj):
    data = json.dumps(obj).encode()
    n = len(data)
    hdr = bytearray([0x81])
    mask = os.urandom(4)
    if n < 126:
        hdr.append(0x80 | n)
    elif n < 65536:
        hdr.append(0x80 | 126); hdr += struct.pack(">H", n)
    else:
        hdr.append(0x80 | 127); hdr += struct.pack(">Q", n)
    hdr += mask
    s.sendall(bytes(hdr) + bytes(b ^ mask[i % 4] for i, b in enumerate(data)))


def ws_recv(s):
    def rn(n):
        out = b""
        while len(out) < n:
            c = s.recv(n - len(out))
            if not c:
                raise EOFError
            out += c
        return out
    while True:
        b1, b2 = rn(2)
        op = b1 & 0x0F
        ln = b2 & 0x7F
        if ln == 126:
            ln = struct.unpack(">H", rn(2))[0]
        elif ln == 127:
            ln = struct.unpack(">Q", rn(8))[0]
        if b2 & 0x80:
            rn(4)
        payload = rn(ln)
        if op == 1:
            return json.loads(payload.decode("utf-8"))


class CDP:
    def __init__(self, url):
        self.s = ws_connect(url)
        self.id = 0

    def call(self, method, **params):
        self.id += 1
        ws_send(self.s, {"id": self.id, "method": method, "params": params})
        while True:
            msg = ws_recv(self.s)
            if msg.get("id") == self.id:
                return msg

    def js(self, expr):
        r = self.call("Runtime.evaluate", expression=expr, awaitPromise=True,
                      returnByValue=True)
        return r.get("result", {}).get("result", {}).get("value")


def main():
    url = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8765/index.html"
    out = sys.argv[2] if len(sys.argv) > 2 else "_cdp.png"
    prof = os.path.join(os.environ["TEMP"], "edge-cdp-prof")
    p = subprocess.Popen([EDGE, "--headless=new", "--disable-gpu", "--hide-scrollbars",
                          "--remote-debugging-port=%d" % PORT,
                          "--user-data-dir=" + prof, "--window-size=430,1000",
                          "--no-first-run", "--no-default-browser-check", url],
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        ws_url = None
        for _ in range(40):
            time.sleep(0.5)
            try:
                data = json.loads(urllib.request.urlopen(
                    "http://127.0.0.1:%d/json" % PORT, timeout=2).read().decode())
                for t in data:
                    if t.get("type") == "page" and t.get("webSocketDebuggerUrl") \
                            and "index.html" in (t.get("url") or ""):
                        ws_url = t["webSocketDebuggerUrl"]; break
                if ws_url:
                    break
            except Exception:
                pass
        if not ws_url:
            print("CDP 端口没起来"); return 1
        c = CDP(ws_url)
        c.call("Page.enable")
        c.call("Runtime.enable")
        time.sleep(1.2)
        # 清掉本地缓存，保证每次都从第 1 题、未作答状态开始
        c.js("localStorage.clear(); 1")
        c.call("Page.reload")
        time.sleep(2.0)

        steps = [
            ("选中第一个选项", "document.querySelectorAll('.opt')[0].click(); 'ok'"),
            ("提交", "document.getElementById('btnSubmit').click(); 'ok'"),
            ("展开解析", "document.getElementById('btnAnalysis').click(); 'ok'"),
            ("展开状态", """(function(){
              var a=document.getElementById('analysis'), b=document.getElementById('btnAnalysis');
              return 'hidden='+a.hidden+' btn='+b.textContent+' rect='+Math.round(a.getBoundingClientRect().height);
            })()"""),
            ("切详解", "document.querySelector('[data-ana=\"full\"]').click(); 'ok'"),
            ("只看干扰项", "document.querySelector('[data-oaf=\"wrong\"]').click(); 'ok'"),
            ("统计", """(function(){
              var w=document.getElementById('anaOptions');
              var tag=w.querySelectorAll('.oa-tag').length;
              var pick=w.querySelectorAll('.picked-wrong').length;
              var hit=document.querySelectorAll('.ana-hit').length;
              var fbtn=document.querySelectorAll('.oa-f-btn').length;
              var order='';
              for(var i=0;i<w.children.length;i++){
                var k=w.children[i].querySelector('.oa-key');
                if(k) order+=k.textContent;
              }
              return 'tags='+tag+' pickedWrong='+pick+' hit='+hit+' filters='+fbtn+' shown='+order;
            })()"""),
            ("恢复全部", "document.querySelector('[data-oaf=\"all\"]').click(); 'ok'"),
            ("点关键词开词条", """(function(){
              var kw=document.querySelector('.kw')||document.querySelector('[data-term]');
              if(kw){kw.click();return 'clicked';}
              return 'no-kw';
            })()"""),
            ("词条内容", """(function(){
              var p=document.getElementById('kwpop');
              if(p.hidden) return 'popup hidden';
              return (p.querySelector('h4')||{}).textContent+' | rows='+p.querySelectorAll('.kw-row').length
                +' | edit='+(p.querySelector('.kw-edit')?1:0)+' | empty='+(p.querySelector('.kw-empty')?1:0);
            })()"""),
            ("点编辑释义", """(function(){
              var b=document.querySelector('.kw-edit'); if(!b) return 'no-btn';
              b.click(); return 'clicked';
            })()"""),
            ("编辑态字段", """(function(){
              var p=document.getElementById('kwpop');
              return 'fields='+p.querySelectorAll('[data-kwk]').length+' save='+(p.querySelector('.kw-save')?1:0);
            })()"""),
        ]
        for name, expr in steps:
            print(name, "=>", c.js(expr))
            time.sleep(0.35)

        shot = c.call("Page.captureScreenshot", format="png", captureBeyondViewport=True)
        data = shot.get("result", {}).get("data")
        if data:
            with open(out, "wb") as f:
                f.write(base64.b64decode(data))
            print("saved", out, os.path.getsize(out), "bytes")

        # 再滚到解析区截一张，专门看分点解析/筛选条的呈现
        c.js("(function(){var a=document.getElementById('analysis');"
             "if(a){a.scrollIntoView({block:'start'});}return 1;})()")
        time.sleep(0.6)
        shot2 = c.call("Page.captureScreenshot", format="png")
        d2 = shot2.get("result", {}).get("data")
        if d2:
            out2 = out.replace(".png", "-ana.png")
            with open(out2, "wb") as f:
                f.write(base64.b64decode(d2))
            print("saved", out2, os.path.getsize(out2), "bytes")
        errs = c.js("(window.__errs||[]).join('|')")
        print("errors:", errs)
    finally:
        p.terminate()
    return 0


if __name__ == "__main__":
    sys.exit(main())
