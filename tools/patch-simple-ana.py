# -*- coding: utf-8 -*-
"""解析分「简记 / 详解」两层：默认一句话能背下来，想看细节再展开。"""
import io, os, re

base = r"C:\Users\MENG\Documents\deepseek-harness\default-workspace\quiz"
html_p = os.path.join(base, "index.html")
css_p = os.path.join(base, "css", "style.css")
app_p = os.path.join(base, "js", "app.js")

html = io.open(html_p, encoding="utf-8").read()
css = io.open(css_p, encoding="utf-8").read()
app = io.open(app_p, encoding="utf-8").read()

# ---------- 1. HTML：解析区加切换条与简记容器 ----------
if 'id="anaSimple"' not in html:
    old = '''    <div class="analysis" id="analysis" hidden>
      <div class="ana-head">
        <span class="ana-head-txt">解析</span>
        <button class="ana-fold" id="btnFold">收起</button>
      </div>'''
    new = '''    <div class="analysis" id="analysis" hidden>
      <div class="ana-head">
        <span class="ana-head-txt">解析</span>
        <span class="ana-switch" id="anaSwitch">
          <button class="ana-sw-btn on" data-ana="simple">简记</button>
          <button class="ana-sw-btn" data-ana="full">详解</button>
        </span>
        <button class="ana-fold" id="btnFold">收起</button>
      </div>
      <div class="ana-simple" id="anaSimple"></div>'''
    html = html.replace(old, new, 1)

# 详解区的两块包一层，便于整块显隐
if 'id="anaFull"' not in html:
    # 把「整题解析」和「选项分点解析」两个 ana-block 包进 anaFull
    m = re.search(r'(<div class="ana-block">\s*<div class="ana-title"><span class="dot dot-brand"></span>整题解析</div>)', html)
    if m:
        html = html.replace(m.group(1), '<div id="anaFull" hidden>\n' + m.group(1), 1)
    # 在选项解析块结束处补 </div>
    m2 = re.search(r'(<div class="ana-body" id="anaOptions"></div>\s*</div>)', html)
    if m2:
        html = html.replace(m2.group(1), m2.group(1) + '\n      </div>', 1)

# ---------- 2. CSS ----------
CSS = '''
/* ===== 解析：简记 / 详解 ===== */
.ana-switch{display:inline-flex;gap:2px;background:rgba(0,0,0,.05);border-radius:999px;padding:2px;margin-left:auto;margin-right:8px}
.ana-sw-btn{border:0;background:transparent;font-size:12.5px;padding:4px 12px;border-radius:999px;color:#666}
.ana-sw-btn.on{background:#fff;color:#111;font-weight:600;box-shadow:0 1px 3px rgba(0,0,0,.12)}
.ana-simple{padding:14px 16px;font-size:15px;line-height:1.7;color:#1f2430;background:linear-gradient(0deg,rgba(47,107,255,.05),rgba(47,107,255,.05))}
.ana-simple b{color:#2f6bff}
.ana-simple .ans{display:inline-block;background:#2f6bff;color:#fff;border-radius:6px;padding:1px 8px;margin-right:8px;font-weight:600;font-size:14px}
'''
if 'ana-switch' not in css:
    css = css.rstrip() + "\n" + CSS
    io.open(css_p, "w", encoding="utf-8").write(css)

# ---------- 3. app.js ----------
if 'function simpleAna(' not in app:
    JS = '''
  /* 一句话简记：答案为先，后接解析的第一句话，够背就行 */
  function simpleAna(q) {
    var raw = String(q.analysis || '').replace(/\\s+/g, '');
    var ansArr = Array.isArray(q.answer) ? q.answer : [String(q.answer || '')];
    var ansTxt;
    if (q.type === 'judge') {
      ansTxt = (ansArr[0] === 'A' || ansArr[0] === 'T' || ansArr[0] === '对') ? '对' : '错';
    } else {
      ansTxt = ansArr.join('、');
    }
    var core = '';
    if (raw) {
      var m = raw.match(/^[^。；;！!？?]{6,56}/);
      core = m ? m[0] : raw.slice(0, 56);
      if (core.length < raw.length) core += '…';
    }
    return { ans: ansTxt, core: core };
  }

  function renderSimpleAna(q) {
    var s = simpleAna(q);
    el.anaSimple.innerHTML =
      '<span class="ans">答案 ' + C.escapeHtml(s.ans) + '</span>' +
      (s.core ? C.renderKeywordHtml(s.core, kwList(q)) : '<span class="empty-ana">本题无解析</span>');
  }

  function setAnaMode(mode) {
    App.view.anaMode = mode;
    var sw = $('#anaSwitch');
    if (sw) {
      Array.prototype.forEach.call(sw.querySelectorAll('.ana-sw-btn'), function (b) {
        b.classList.toggle('on', b.getAttribute('data-ana') === mode);
      });
    }
    var simple = $('#anaSimple'), full = $('#anaFull');
    if (simple) simple.hidden = mode !== 'simple';
    if (full) full.hidden = mode !== 'full';
  }

  function bindAnaSwitch() {
    var sw = $('#anaSwitch');
    if (!sw) return;
    sw.addEventListener('click', function (e) {
      var b = e.target.closest('.ana-sw-btn');
      if (!b) return;
      setAnaMode(b.getAttribute('data-ana'));
    });
  }
'''
    app = app.replace("  function renderAnalysis(q) {", JS + "\n  function renderAnalysis(q) {", 1)

# renderAnalysis 里调用简记渲染 + 应用模式
app = app.replace(
    "    el.anaMain.innerHTML = q.analysis",
    "    renderSimpleAna(q);\n    setAnaMode(App.view.anaMode || 'simple');\n\n    el.anaMain.innerHTML = q.analysis",
    1
)

# 默认模式
if 'anaMode' not in app.split('function renderAnalysis')[0]:
    app = app.replace("  function bind() {", "  function bind() {\n    bindAnaSwitch();\n    App.view.anaMode = App.view.anaMode || 'simple';", 1)

io.open(html_p, "w", encoding="utf-8").write(html)
io.open(app_p, "w", encoding="utf-8").write(app)
print("ok")
for k in ['anaSimple', 'anaFull', 'anaSwitch', 'simpleAna', 'setAnaMode', 'bindAnaSwitch']:
    print(k, html.count(k) + app.count(k))
