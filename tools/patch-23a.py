# -*- coding: utf-8 -*-
"""2.3：章节筛选 + 知识点挂题 + 搜索定位 + 背题改造 + 进度统计"""
import io, os, re

base = r"C:\Users\MENG\Documents\deepseek-harness\default-workspace\quiz"
html_p = os.path.join(base, "index.html")
css_p = os.path.join(base, "css", "style.css")
app_p = os.path.join(base, "js", "app.js")

html = io.open(html_p, encoding="utf-8").read()
css = io.open(css_p, encoding="utf-8").read()
app = io.open(app_p, encoding="utf-8").read()

# ============ 1. HTML：章节筛选行 + 统计容器 ============
if 'id="chapterChips"' not in html:
    html = html.replace(
        '    <div class="chips" id="typeChips"></div>\n  </div>',
        '    <div class="chips" id="typeChips"></div>\n  </div>\n\n'
        '  <div class="filters" id="filtersCh" hidden>\n'
        '    <span class="filters-label">章节</span>\n'
        '    <div class="chips" id="chapterChips"></div>\n  </div>', 1)

if 'id="dsRate"' not in html:
    html = html.replace(
        '      <div class="kv"><span>收藏</span><b id="dsFav">0</b></div>',
        '      <div class="kv"><span>收藏</span><b id="dsFav">0</b></div>\n'
        '      <div class="kv"><span>正确率</span><b id="dsRate">—</b></div>\n'
        '      <div class="kv"><span>今日已答</span><b id="dsToday">0</b></div>\n'
        '      <div class="chapstat" id="chapStat"></div>', 1)

# ============ 2. CSS ============
CSS = '''
/* 章节筛选行 */
#filtersCh{margin-top:2px}
/* 解答页：本题涉及的知识点 */
.rel-kw{margin-top:10px;padding:10px 12px;border-radius:12px;background:rgba(64,120,255,.06);font-size:13px;line-height:1.9}
.rel-kw b{font-weight:600;color:#3a72d0;margin-right:6px}
.rel-kw a{display:inline-block;margin:2px 6px 2px 0;padding:2px 9px;border-radius:999px;background:#fff;color:#2f6bd8;text-decoration:none;box-shadow:0 0 0 1px rgba(64,120,255,.18)}
/* 章节掌握度 */
.chapstat{margin:12px 0 4px}
.chapstat .cs-row{display:flex;align-items:center;gap:10px;margin:7px 0;font-size:13px}
.chapstat .cs-name{flex:0 0 96px;color:#5b6270;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.chapstat .cs-bar{flex:1;height:8px;border-radius:99px;background:rgba(0,0,0,.07);overflow:hidden}
.chapstat .cs-bar i{display:block;height:100%;border-radius:99px;background:linear-gradient(90deg,#4f8cff,#12a150)}
.chapstat .cs-num{flex:0 0 64px;text-align:right;color:#8a909c;font-variant-numeric:tabular-nums}
/* 背题按钮 */
.study-ask{display:flex;gap:10px;margin-top:12px}
.study-ask .btn{flex:1}
'''
if '.chapstat' not in css:
    css = css.rstrip() + "\n" + CSS
    io.open(css_p, "w", encoding="utf-8").write(css)

# ============ 3. app.js ============
# 3.1 session 增加 chapterFilter
app = app.replace(
    "session: { mode: 'order', queue: [], pos: 0, picks: {}, typeFilter: 'all' },",
    "session: { mode: 'order', queue: [], pos: 0, picks: {}, typeFilter: 'all', chapterFilter: 'all' },", 1)

# 3.2 buildQueue 加章节过滤
app = app.replace(
    """    // 题型筛选
    var tf = App.session.typeFilter || 'all';
    if (tf !== 'all') {
      queue = queue.filter(function (q) { return q.type === tf; });
    }""",
    """    // 题型筛选
    var tf = App.session.typeFilter || 'all';
    if (tf !== 'all') {
      queue = queue.filter(function (q) { return q.type === tf; });
    }
    // 章节筛选
    var cf = App.session.chapterFilter || 'all';
    if (cf !== 'all') {
      queue = queue.filter(function (q) { return (q.category || '未分类') === cf; });
    }""", 1)

# 3.3 renderFilters 追加章节 chips
app = app.replace(
    "  function setTypeFilter(t) {",
    """  function renderChapterChips() {
    if (!el.chapterChips) return;
    var cnt = {};
    App.bank.questions.forEach(function (q) {
      var c = q.category || '未分类';
      cnt[c] = (cnt[c] || 0) + 1;
    });
    var keys = Object.keys(cnt);
    if (keys.length < 2) { el.filtersCh.hidden = true; return; }
    el.filtersCh.hidden = false;
    var list = [{ key: 'all', label: '全部', n: App.bank.questions.length }];
    keys.forEach(function (k) { list.push({ key: k, label: k, n: cnt[k] }); });
    var cur = App.session.chapterFilter || 'all';
    el.chapterChips.innerHTML = list.map(function (o) {
      return '<button class="chip' + (o.key === cur ? ' active' : '') +
        '" data-chap="' + C.escapeHtml(o.key) + '">' + C.escapeHtml(o.label) +
        '<span class="cnt">' + o.n + '</span></button>';
    }).join('');
  }

  function setChapterFilter(c) {
    if (App.session.chapterFilter === c) return;
    stashPick();
    App.session.chapterFilter = c;
    buildQueue(true);
    render();
    renderChapterChips();
    if (!App.session.queue.length) toast('这个章节下没有题目');
  }

  function setTypeFilter(t) {""", 1)

# 3.4 cacheDom 里补 chapterChips / filtersCh / dsRate / dsToday / chapStat
app = app.replace(
    "typeChips: $('#typeChips'),",
    "typeChips: $('#typeChips'),\n    chapterChips: $('#chapterChips'),\n    filtersCh: $('#filtersCh'),", 1)
app = app.replace(
    "dsFav: $('#dsFav'),",
    "dsFav: $('#dsFav'),\n    dsRate: $('#dsRate'),\n    dsToday: $('#dsToday'),\n    chapStat: $('#chapStat'),", 1)

# 3.5 render 里调用 renderChapterChips
app = app.replace("    renderFilters();", "    renderFilters();\n    renderChapterChips();", 1)

# 3.6 解析下方挂「本题涉及」
app = app.replace(
    "  function renderAnalysis(q) {",
    """  function renderRelatedKw(q) {
    var box = $('#relKw');
    if (!box) return;
    var list = (typeof kwList === 'function') ? kwList(q) : [];
    if (!list || !list.length) { box.hidden = true; return; }
    box.hidden = false;
    box.innerHTML = '<b>本题涉及</b>' + list.map(function (t) {
      return '<a href="javascript:;" data-relkw="' + C.escapeHtml(t) + '">' + C.escapeHtml(t) + '</a>';
    }).join('');
  }

  function renderAnalysis(q) {""", 1)

# HTML 里加 relKw 容器（放解析区末尾）
if 'id="relKw"' not in html:
    html = html.replace(
        '      </div>\n      </div>\n    </div>\n\n  </section>',
        '      </div>\n      </div>\n      <div class="rel-kw" id="relKw" hidden></div>\n    </div>\n\n  </section>', 1)

app = app.replace("    renderKeyAna(q);", "    renderKeyAna(q);\n    renderRelatedKw(q);", 1)

# 3.7 renderReport 加正确率 / 今日 / 章节掌握度
app = app.replace(
    "  function resetProgress() {",
    """  function renderChapStat() {
    if (!el.chapStat) return;
    var map = {};
    App.bank.questions.forEach(function (q) {
      var c = q.category || '未分类';
      if (!map[c]) map[c] = { n: 0, done: 0, ok: 0 };
      map[c].n++;
      var p = App.data.progress[q.id];
      if (p) { map[c].done++; if (p.ok) map[c].ok++; }
    });
    var keys = Object.keys(map);
    if (keys.length < 2) { el.chapStat.innerHTML = ''; return; }
    el.chapStat.innerHTML = '<div class="ana-title" style="margin-bottom:6px"><span class="dot dot-brand"></span>章节掌握度</div>' +
      keys.map(function (k) {
        var m = map[k];
        var pct = m.done ? Math.round(m.ok / m.done * 100) : 0;
        return '<div class="cs-row"><span class="cs-name">' + C.escapeHtml(k) + '</span>' +
          '<span class="cs-bar"><i style="width:' + pct + '%"></i></span>' +
          '<span class="cs-num">' + m.ok + '/' + m.n + '　' + pct + '%</span></div>';
      }).join('');
  }

  function resetProgress() {""", 1)

app = app.replace(
    "    el.dsFav.textContent = App.data.fav.length;",
    """    el.dsFav.textContent = App.data.fav.length;
    var done = 0, ok = 0, today = 0, t0 = new Date(); t0.setHours(0, 0, 0, 0);
    Object.keys(App.data.progress).forEach(function (k) {
      var p = App.data.progress[k];
      done++; if (p.ok) ok++;
      if (p.ts && p.ts >= t0.getTime()) today++;
    });
    if (el.dsRate) el.dsRate.textContent = done ? Math.round(ok / done * 100) + '%' : '—';
    if (el.dsToday) el.dsToday.textContent = today;
    renderChapStat();""", 1)

# 3.8 搜索跳转后提示题号与章节
app = app.replace(
    "  function gotoQuestion(qid) {",
    """  function gotoQuestion(qid) {""", 1)

io.open(html_p, "w", encoding="utf-8").write(html)
io.open(app_p, "w", encoding="utf-8").write(app)
print("patch 2.3 part1 done")
