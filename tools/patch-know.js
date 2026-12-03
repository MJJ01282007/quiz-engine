# -*- coding: utf-8 -*-
"""给刷题 App 加「知识点」模块 + 主界面重置进度入口。"""
import io, re, os

base = r"C:\Users\MENG\Documents\deepseek-harness\default-workspace\quiz"
html_p = os.path.join(base, "index.html")
css_p = os.path.join(base, "css", "style.css")
app_p = os.path.join(base, "js", "app.js")

html = io.open(html_p, encoding="utf-8").read()
css = io.open(css_p, encoding="utf-8").read()
app = io.open(app_p, encoding="utf-8").read()

# ---------- 1. 工具栏加「知识」按钮 ----------
if 'id="btnKnow"' not in html:
    old = '<button class="icon-btn" id="btnSearch" title="搜术语与题目（Ctrl+K）">搜</button>'
    new = ('<button class="icon-btn" id="btnKnow" title="知识点（按章节）">知</button>\n'
           '      ' + old)
    html = html.replace(old, new, 1)

# ---------- 2. 引入 knowledge.js ----------
if 'js/knowledge.js' not in html:
    html = html.replace('<script src="js/bank-demo.js"></script>',
                        '<script src="js/bank-demo.js"></script>\n<script src="js/knowledge.js"></script>', 1)

# ---------- 3. 知识点面板 DOM ----------
if 'id="kwpanel"' not in html:
    panel = '''
<!-- ============ 知识点面板 ============ -->
<div class="kwpanel" id="kwpanel" hidden>
  <div class="kwp-inner">
    <div class="kwp-head">
      <strong>知识点 · 按章节</strong>
      <button class="icon-btn sm" id="kwpClose" aria-label="关闭">✕</button>
    </div>
    <div class="kwp-chips" id="kwpChips"></div>
    <div class="kwp-list" id="kwpList"></div>
    <div class="kwp-foot">
      <button class="btn danger sm" id="kwpReset">只重置答题进度</button>
    </div>
  </div>
</div>
'''
    html = html.replace('<div class="kwpop" id="kwpop" hidden></div>',
                        '<div class="kwpop" id="kwpop" hidden></div>\n' + panel, 1)

# ---------- 4. CSS ----------
CSS = '''
/* ===== 知识点面板 ===== */
.kwpanel{position:fixed;inset:0;z-index:9000;background:rgba(15,18,24,.45);backdrop-filter:blur(2px);display:flex;align-items:flex-end;justify-content:center}
.kwpanel[hidden]{display:none}
.kwp-inner{width:100%;max-width:680px;max-height:88vh;background:var(--card,#fff);border-radius:16px 16px 0 0;display:flex;flex-direction:column;box-shadow:0 -8px 32px rgba(0,0,0,.18)}
@media(min-width:700px){.kwp-inner{border-radius:16px;margin-bottom:24px}}
.kwp-head{display:flex;align-items:center;justify-content:space-between;padding:14px 16px 10px;border-bottom:1px solid var(--line,#eee)}
.kwp-head strong{font-size:15px}
.kwp-chips{display:flex;gap:8px;overflow-x:auto;padding:10px 16px;border-bottom:1px solid var(--line,#eee);scrollbar-width:none}
.kwp-chips::-webkit-scrollbar{display:none}
.kwp-chip{flex:0 0 auto;padding:6px 12px;border-radius:999px;border:1px solid var(--line,#e5e5e5);background:transparent;font-size:13px;color:var(--text,#333);white-space:nowrap}
.kwp-chip.active{background:var(--brand,#2f6bff);border-color:var(--brand,#2f6bff);color:#fff}
.kwp-list{flex:1;overflow-y:auto;padding:6px 8px 12px;-webkit-overflow-scrolling:touch}
.kwp-item{border-bottom:1px solid var(--line,#f0f0f0)}
.kwp-term{width:100%;text-align:left;background:none;border:0;padding:13px 10px;font-size:15px;font-weight:600;color:var(--text,#222);display:flex;justify-content:space-between;align-items:center;gap:10px}
.kwp-term .arrow{color:var(--muted,#999);font-size:12px;transition:transform .18s}
.kwp-item.open .kwp-term .arrow{transform:rotate(90deg)}
.kwp-body{display:none;padding:0 10px 14px}
.kwp-item.open .kwp-body{display:block}
.kwp-body .kw-row{display:flex;gap:10px;padding:6px 0;font-size:13.5px;line-height:1.65}
.kwp-body .kw-label{flex:0 0 52px;font-weight:600;color:var(--muted,#888)}
.kwp-body .kw-label.l1{color:#2f6bff}
.kwp-body .kw-label.l2{color:#12a150}
.kwp-body .kw-label.l3{color:#e08000}
.kwp-body .kw-label.l4{color:#8a5cf6}
.kwp-foot{padding:10px 16px calc(12px + env(safe-area-inset-bottom));border-top:1px solid var(--line,#eee)}
.kwp-foot .btn{width:100%}
.btn.sm{padding:8px 14px;font-size:13.5px}
'''
if '知识点面板' not in css:
    css = css.rstrip() + "\n" + CSS
    io.open(css_p, "w", encoding="utf-8").write(css)

# ---------- 5. app.js 逻辑 ----------
if 'function openKnow(' not in app:
    JS = '''
  /* ======================= 知识点面板 ======================= */
  var KW_STATE = { chapter: 0 };

  function openKnow() {
    var panel = $('#kwpanel');
    if (!panel) return;
    panel.hidden = false;
    renderKnowChips();
    renderKnowList();
  }

  function closeKnow() {
    var panel = $('#kwpanel');
    if (panel) panel.hidden = true;
  }

  function renderKnowChips() {
    var box = $('#kwpChips');
    var K = window.KNOWLEDGE;
    if (!box || !K) return;
    box.innerHTML = K.chapters.map(function (c, i) {
      return '<button class="kwp-chip' + (i === KW_STATE.chapter ? ' active' : '') +
             '" data-ch="' + i + '">' + C.escapeHtml(c.name) +
             '<span style="opacity:.6;margin-left:4px">' + c.terms.length + '</span></button>';
    }).join('');
  }

  function renderKnowList() {
    var box = $('#kwpList');
    var K = window.KNOWLEDGE;
    if (!box || !K) return;
    var ch = K.chapters[KW_STATE.chapter];
    if (!ch) { box.innerHTML = ''; return; }
    if (!ch.terms.length) {
      box.innerHTML = '<p style="padding:24px 12px;color:#999;font-size:14px">这一章还没有关联的知识点。</p>';
      return;
    }
    box.innerHTML = ch.terms.map(function (t, i) {
      var rows = [['定义', 'l1', t.definition], ['考点', 'l2', t.examPoint],
                  ['易错点', 'l3', t.pitfall], ['拓展', 'l4', t.extra]]
        .filter(function (r) { return r[2]; })
        .map(function (r) {
          return '<div class="kw-row"><span class="kw-label ' + r[1] + '">' + r[0] +
                 '</span><span class="kw-val">' + C.escapeHtml(r[2]) + '</span></div>';
        }).join('');
      return '<div class="kwp-item" data-i="' + i + '">' +
             '<button class="kwp-term" data-toggle="' + i + '">' +
             '<span>' + C.escapeHtml(t.term) + '</span><span class="arrow">▸</span></button>' +
             '<div class="kwp-body">' + rows + '</div></div>';
    }).join('');
  }

  function bindKnow() {
    var btn = $('#btnKnow');
    if (btn) btn.addEventListener('click', openKnow);
    var close = $('#kwpClose');
    if (close) close.addEventListener('click', closeKnow);
    var panel = $('#kwpanel');
    if (panel) panel.addEventListener('click', function (e) {
      if (e.target === panel) closeKnow();
    });
    var chips = $('#kwpChips');
    if (chips) chips.addEventListener('click', function (e) {
      var b = e.target.closest('.kwp-chip');
      if (!b) return;
      KW_STATE.chapter = parseInt(b.getAttribute('data-ch'), 10) || 0;
      renderKnowChips();
      renderKnowList();
      var list = $('#kwpList');
      if (list) list.scrollTop = 0;
    });
    var list = $('#kwpList');
    if (list) list.addEventListener('click', function (e) {
      var b = e.target.closest('.kwp-term');
      if (!b) return;
      var item = b.parentNode;
      item.classList.toggle('open');
    });
    var reset = $('#kwpReset');
    if (reset) reset.addEventListener('click', resetProgress);
  }
'''
    # 插到 bind() 之前，并在 bind() 开头调用
    marker = "  function bind() {"
    if marker in app and 'bindKnow();' not in app:
        app = app.replace(marker, JS + "\n" + marker + "\n    bindKnow();", 1)

io.open(html_p, "w", encoding="utf-8").write(html)
io.open(app_p, "w", encoding="utf-8").write(app)
print("patched html/css/js")
print("btnKnow", 'id="btnKnow"' in html)
print("knowledge.js", 'js/knowledge.js' in html)
print("kwpanel", 'id="kwpanel"' in html)
print("openKnow", 'function openKnow(' in app)
print("bindKnow call", app.count("bindKnow();"))
