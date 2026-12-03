# -*- coding: utf-8 -*-
"""2.5：四项优化 —— 错题连续答对两次才移出 / 未做筛选 / 章节题号路径 / 复习提醒"""
import io, os

base = r"C:\Users\MENG\Documents\deepseek-harness\default-workspace\quiz"
app_p = os.path.join(base, "js", "app.js")
html_p = os.path.join(base, "index.html")
css_p = os.path.join(base, "css", "style.css")

app = io.open(app_p, encoding="utf-8").read()
html = io.open(html_p, encoding="utf-8").read()
css = io.open(css_p, encoding="utf-8").read()

# ============ 1. 错题本：连续答对 2 次才移出 ============
old = """    // 错题本：只收答错的
    var wi = App.data.wrong.indexOf(q.id);
    if (g.correct) {
      if (wi !== -1 && App.data.settings.removeWrongOnCorrect) App.data.wrong.splice(wi, 1);
    } else {
      if (wi === -1) App.data.wrong.push(q.id);
    }"""
new = """    // 错题本：答错立即收；答对要先连对 2 次才移出
    var wi = App.data.wrong.indexOf(q.id);
    var rec = App.data.wrongFix || (App.data.wrongFix = {});
    if (g.correct) {
      if (wi !== -1 && App.data.settings.removeWrongOnCorrect) {
        rec[q.id] = (rec[q.id] || 0) + 1;
        if (rec[q.id] >= 2) {
          App.data.wrong.splice(wi, 1);
          delete rec[q.id];
          toast('这题连对两次，已移出错题本');
        } else {
          toast('答对了，再对一次就移出错题本');
        }
      }
    } else {
      if (wi === -1) App.data.wrong.push(q.id);
      rec[q.id] = 0;
    }"""
if 'wrongFix' not in app:
    app = app.replace(old, new, 1)
    app = app.replace("wrong: [],             // [qid]", "wrong: [],             // [qid]\n      wrongFix: {},          // { qid: 连对次数 }", 1)

# loadAll 里补 wrongFix 读取
app = app.replace(
    "      App.data.fav = Array.isArray(d.fav) ? d.fav.filter(function (x) { return typeof x === 'string'; }) : [];",
    "      App.data.fav = Array.isArray(d.fav) ? d.fav.filter(function (x) { return typeof x === 'string'; }) : [];\n"
    "      App.data.wrongFix = (d.wrongFix && typeof d.wrongFix === 'object') ? d.wrongFix : {};", 1)

# ============ 2. 未做筛选 ============
old_q = """    // 章节筛选
    var cf = App.session.chapterFilter || 'all';"""
new_q = """    // 只做未做过
    if (App.session.undoneOnly) {
      queue = queue.filter(function (q) { return !App.data.progress[q.id]; });
    }
    // 章节筛选
    var cf = App.session.chapterFilter || 'all';"""
if 'undoneOnly' not in app:
    app = app.replace(old_q, new_q, 1)
    app = app.replace(
        "session: { mode: 'order', queue: [], pos: 0, picks: {}, typeFilter: 'all', chapterFilter: 'all' },",
        "session: { mode: 'order', queue: [], pos: 0, picks: {}, typeFilter: 'all', chapterFilter: 'all', undoneOnly: false },", 1)

# 题型 chips 里加「未做」
old_f = """    var list = [{ key: 'all', label: '全部' }];
    ['single', 'multiple', 'judge'].forEach(function (t) {
      if (counts[t]) list.push({ key: t, label: TYPE_NAME[t] || t });
    });"""
new_f = """    var undoneN = App.bank.questions.filter(function (q) { return !App.data.progress[q.id]; }).length;
    var list = [{ key: 'all', label: '全部' }];
    list.push({ key: '__undone', label: '未做', n: undoneN });
    ['single', 'multiple', 'judge'].forEach(function (t) {
      if (counts[t]) list.push({ key: t, label: TYPE_NAME[t] || t });
    });"""
if '__undone' not in app:
    app = app.replace(old_f, new_f, 1)
    # 渲染时处理 __undone
    app = app.replace(
        """    el.typeChips.innerHTML = list.map(function (o) {
      return '<button class="chip' + (o.key === cur ? ' active' : '') + '" data-type="' + o.key + '">' +
        o.label + '<span class="cnt">' + counts[o.key] + '</span></button>';
    }).join('');""",
        """    el.typeChips.innerHTML = list.map(function (o) {
      var n = (o.n != null) ? o.n : counts[o.key];
      var on = (o.key === '__undone') ? !!App.session.undoneOnly : (o.key === cur && !App.session.undoneOnly);
      return '<button class="chip' + (on ? ' active' : '') + '" data-type="' + o.key + '">' +
        o.label + '<span class="cnt">' + n + '</span></button>';
    }).join('');""", 1)
    # setTypeFilter 处理 __undone
    app = app.replace(
        """  function setTypeFilter(t) {
    if (App.session.typeFilter === t) return;
    stashPick();
    App.session.typeFilter = t;""",
        """  function setTypeFilter(t) {
    if (t === '__undone') {
      stashPick();
      App.session.undoneOnly = !App.session.undoneOnly;
      buildQueue(true);
      render();
      renderFilters();
      if (!App.session.queue.length) toast('没有未做过的题了');
      return;
    }
    if (App.session.typeFilter === t && !App.session.undoneOnly) return;
    stashPick();
    App.session.undoneOnly = false;
    App.session.typeFilter = t;""", 1)

# ============ 3. 题干上方显示「章节 · 第几题」 ============
if 'id="qPath"' not in html:
    html = html.replace(
        '    <div class="stem" id="stem"></div>',
        '    <div class="qpath" id="qPath"></div>\n\n    <div class="stem" id="stem"></div>', 1)

CSS_QPATH = '''
.qpath{font-size:12px;color:#9aa1ad;margin:-4px 0 10px;letter-spacing:.2px}
'''
if '.qpath{' not in css:
    css = css.rstrip() + "\n" + CSS_QPATH
    io.open(css_p, "w", encoding="utf-8").write(css)

app = app.replace(
    "    el.stem.innerHTML = C.renderKeywordHtml(q.stem, kwList(q));",
    """    var _qp = document.getElementById('qPath');
    if (_qp) {
      var _idx = -1;
      for (var _i = 0; _i < App.bank.questions.length; _i++) {
        if (App.bank.questions[_i].id === q.id) { _idx = _i; break; }
      }
      _qp.textContent = (q.category || '未分类') + ' · 全库第 ' + (_idx + 1) + ' 题';
    }
    el.stem.innerHTML = C.renderKeywordHtml(q.stem, kwList(q));""", 1)

# ============ 4. 复习提醒（简单版：按错误次数 + 时间排序） ============
if 'dsDue' not in html:
    html = html.replace(
        '      <div class="kv"><span>今日已答</span><b id="dsToday">0</b></div>',
        '      <div class="kv"><span>今日已答</span><b id="dsToday">0</b></div>\n'
        '      <div class="kv"><span>待复习</span><b id="dsDue">0</b></div>', 1)

if 'dsDue' not in app:
    app = app.replace(
        "    renderChapStat();",
        """    var _due = 0, _now = Date.now();
    Object.keys(App.data.progress).forEach(function (k) {
      var p = App.data.progress[k];
      if (!p) return;
      var inWrong = App.data.wrong.indexOf(k) !== -1;
      var age = _now - (p.ts || 0);
      if (inWrong || (!p.ok && age > 3600e3)) _due++;
    });
    var _dd = document.getElementById('dsDue');
    if (_dd) _dd.textContent = _due;
    renderChapStat();""", 1)

io.open(app_p, "w", encoding="utf-8").write(app)
io.open(html_p, "w", encoding="utf-8").write(html)
print("2.5 done")
