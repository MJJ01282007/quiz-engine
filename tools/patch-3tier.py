# -*- coding: utf-8 -*-
"""解析三层：简记（一句话）/ 精析（每个选项对错原因）/ 详解（原文）"""
import io, os, re

base = r"C:\Users\MENG\Documents\deepseek-harness\default-workspace\quiz"
html_p = os.path.join(base, "index.html")
css_p = os.path.join(base, "css", "style.css")
app_p = os.path.join(base, "js", "app.js")

html = io.open(html_p, encoding="utf-8").read()
css = io.open(css_p, encoding="utf-8").read()
app = io.open(app_p, encoding="utf-8").read()

# ---------- HTML：加第三个按钮 + 精析容器 ----------
if 'data-ana="key"' not in html:
    html = html.replace(
        '<button class="ana-sw-btn" data-ana="full">详解</button>',
        '<button class="ana-sw-btn" data-ana="key">精析</button>\n'
        '          <button class="ana-sw-btn" data-ana="full">详解</button>', 1)

if 'id="anaKey"' not in html:
    html = html.replace(
        '<div class="ana-simple" id="anaSimple"></div>',
        '<div class="ana-simple" id="anaSimple"></div>\n'
        '      <div class="ana-key" id="anaKey" hidden></div>', 1)

# ---------- CSS ----------
CSS = '''
/* 精析：逐项对错 */
.ana-key{padding:10px 14px 14px}
.ak-item{display:flex;gap:10px;padding:9px 2px;border-bottom:1px dashed rgba(0,0,0,.06);font-size:14px;line-height:1.65}
.ak-item:last-child{border-bottom:0}
.ak-key{flex:0 0 26px;height:26px;border-radius:8px;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:13px}
.ak-key.ok{background:rgba(18,161,80,.12);color:#12a150}
.ak-key.bad{background:rgba(224,64,64,.10);color:#d33}
.ak-txt{flex:1;color:#2a2f3a}
.ak-txt em{font-style:normal;font-weight:700;color:#12a150}
.ak-txt s{text-decoration:none;font-weight:700;color:#d33}
'''
if 'ana-key{' not in css:
    css = css.rstrip() + "\n" + CSS
    io.open(css_p, "w", encoding="utf-8").write(css)

# ---------- app.js：替换 simpleAna，加 renderKeyAna，扩 setAnaMode ----------
# 1) 替换 simpleAna 的取句逻辑（打分挑最相关句）
old_simple = re.search(r"  function simpleAna\(q\) \{[\s\S]*?\n  \}\n", app)
NEW_SIMPLE = '''  function simpleAna(q) {
    var raw = String(q.analysis || '').replace(/\\s+/g, '');
    var ansArr = Array.isArray(q.answer) ? q.answer : [String(q.answer || '')];
    var ansTxt = q.type === 'judge'
      ? ((ansArr[0] === 'A' || ansArr[0] === 'T' || ansArr[0] === '对') ? '对' : '错')
      : ansArr.join('、');
    var core = '';
    if (raw) {
      var ss = raw.split(/[。；;！!？?]/).filter(function (x) { return x && x.length >= 6; });
      if (!ss.length) ss = [raw];
      var ansText = '';
      (q.options || []).forEach(function (o) {
        if (ansArr.indexOf(o.key) !== -1) ansText += o.text + '、';
      });
      var words = ansText.split(/[、，,（）()]/).filter(function (w) { return w && w.length >= 2; });
      function sc(s) {
        var v = 0;
        words.forEach(function (w) { if (s.indexOf(w) !== -1) v += 3; });
        ['是', '指', '表示', '称为', '属于', '由于', '因为', '所以', '应', '需'].forEach(function (w) {
          if (s.indexOf(w) !== -1) v += 1;
        });
        if (s.length >= 12 && s.length <= 55) v += 2;
        return v;
      }
      core = ss.slice().sort(function (a, b) { return sc(b) - sc(a); })[0];
      if (core.length > 56) core = core.slice(0, 56) + '…';
    }
    return { ans: ansTxt, core: core };
  }
'''
if old_simple:
    app = app[:old_simple.start()] + NEW_SIMPLE + app[old_simple.end():]

# 2) 加 renderKeyAna
if 'function renderKeyAna(' not in app:
    KEYJS = '''
  function renderKeyAna(q) {
    var box = $('#anaKey');
    if (!box) return;
    var oa = q.optionAnalysis || {};
    var html = (q.options || []).map(function (o) {
      var ok = q.answer.indexOf(o.key) !== -1;
      var txt = oa[o.key] || '';
      var brief = txt;
      if (brief.length > 60) {
        var cut = brief.split(/[。；;]/)[0];
        brief = (cut && cut.length >= 8 ? cut : brief.slice(0, 60)) + '…';
      }
      return '<div class="ak-item">' +
        '<span class="ak-key ' + (ok ? 'ok' : 'bad') + '">' + o.key + '</span>' +
        '<span class="ak-txt">' +
          (ok ? '<em>对</em>　' : '<s>错</s>　') +
          C.escapeHtml(brief || '（未提供该项说明）') +
        '</span></div>';
    }).join('');
    box.innerHTML = html;
  }
'''
    app = app.replace("  function renderSimpleAna(q) {", KEYJS + "\n  function renderSimpleAna(q) {", 1)

# 3) setAnaMode 支持三层
old_mode = re.search(r"  function setAnaMode\(mode\) \{[\s\S]*?\n  \}\n", app)
NEW_MODE = '''  function setAnaMode(mode) {
    App.view.anaMode = mode;
    var sw = $('#anaSwitch');
    if (sw) {
      Array.prototype.forEach.call(sw.querySelectorAll('.ana-sw-btn'), function (b) {
        b.classList.toggle('on', b.getAttribute('data-ana') === mode);
      });
    }
    var simple = $('#anaSimple'), key = $('#anaKey'), full = $('#anaFull');
    if (simple) simple.hidden = mode !== 'simple';
    if (key) key.hidden = mode !== 'key';
    if (full) full.hidden = mode !== 'full';
  }
'''
if old_mode:
    app = app[:old_mode.start()] + NEW_MODE + app[old_mode.end():]

# 4) renderAnalysis 里调用 renderKeyAna，默认改成精析
app = app.replace("    renderSimpleAna(q);", "    renderSimpleAna(q);\n    renderKeyAna(q);", 1)
app = app.replace("setAnaMode(App.view.anaMode || 'simple');", "setAnaMode(App.view.anaMode || 'key');", 1)
app = app.replace("App.view.anaMode = App.view.anaMode || 'simple';", "App.view.anaMode = App.view.anaMode || 'key';", 1)
# 默认高亮也改成 key
app = app.replace("data-ana=\"simple\">简记</button>", "data-ana=\"key\">精析</button>", 0)  # 占位，HTML 里改

html = html.replace('<button class="ana-sw-btn on" data-ana="simple">简记</button>',
                    '<button class="ana-sw-btn" data-ana="simple">简记</button>\n'
                    '          <button class="ana-sw-btn on" data-ana="key">精析</button>', 1)

io.open(html_p, "w", encoding="utf-8").write(html)
io.open(app_p, "w", encoding="utf-8").write(app)
print("ok")
for k in ['anaKey', 'renderKeyAna', '精析']:
    print(k, html.count(k) + app.count(k))
