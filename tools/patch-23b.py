# -*- coding: utf-8 -*-
"""2.3 第二批：修 cacheDom + 统计 + 背题改造"""
import io, os

base = r"C:\Users\MENG\Documents\deepseek-harness\default-workspace\quiz"
app_p = os.path.join(base, "js", "app.js")
html_p = os.path.join(base, "index.html")

app = io.open(app_p, encoding="utf-8").read()
html = io.open(html_p, encoding="utf-8").read()

# ---------- A. cacheDom 补新元素 ----------
if "el.chapterChips" not in app:
    app = app.replace(
        "    el.report = $('#report');\n  }",
        "    el.report = $('#report');\n"
        "    el.chapterChips = $('#chapterChips');\n"
        "    el.filtersCh = $('#filtersCh');\n"
        "    el.dsRate = $('#dsRate');\n"
        "    el.dsToday = $('#dsToday');\n"
        "    el.chapStat = $('#chapStat');\n"
        "    el.relKw = $('#relKw');\n"
        "    el.studyAsk = $('#studyAsk');\n  }", 1)

# ---------- B. renderChapStat ----------
if "function renderChapStat" not in app:
    app = app.replace(
        "  function resetProgress() {",
        """  function renderChapStat() {
    var box = document.getElementById('chapStat');
    if (!box) return;
    var map = {};
    App.bank.questions.forEach(function (q) {
      var c = q.category || '未分类';
      if (!map[c]) map[c] = { n: 0, done: 0, ok: 0 };
      map[c].n++;
      var p = App.data.progress[q.id];
      if (p) { map[c].done++; if (p.ok) map[c].ok++; }
    });
    var keys = Object.keys(map);
    if (keys.length < 2) { box.innerHTML = ''; return; }
    box.innerHTML = '<div class="ana-title" style="margin-bottom:6px"><span class="dot dot-brand"></span>章节掌握度</div>' +
      keys.map(function (k) {
        var m = map[k];
        var pct = m.done ? Math.round(m.ok / m.done * 100) : 0;
        return '<div class="cs-row"><span class="cs-name">' + C.escapeHtml(k) + '</span>' +
          '<span class="cs-bar"><i style="width:' + pct + '%"></i></span>' +
          '<span class="cs-num">' + m.ok + '/' + m.n + '　' + pct + '%</span></div>';
      }).join('');
  }

  function resetProgress() {""", 1)

# ---------- C. renderReport 统计（直接查 DOM） ----------
old = "    $('#dsFav').textContent = App.data.fav.length;"
if "dsRate'" not in app and "dsRate" not in app.split(old)[-1][:300] if old in app else True:
    new = """    $('#dsFav').textContent = App.data.fav.length;
    var _done = 0, _ok = 0, _today = 0, _t0 = new Date(); _t0.setHours(0, 0, 0, 0);
    Object.keys(App.data.progress).forEach(function (k) {
      var p = App.data.progress[k];
      _done++; if (p.ok) _ok++;
      if (p.ts && p.ts >= _t0.getTime()) _today++;
    });
    var _r = document.getElementById('dsRate');
    if (_r) _r.textContent = _done ? Math.round(_ok / _done * 100) + '%' : '—';
    var _td = document.getElementById('dsToday');
    if (_td) _td.textContent = _today;
    renderChapStat();"""
    if old in app:
        app = app.replace(old, new, 1)

# ---------- D. 背题：studyMark + 显示控制（不动原 renderActions） ----------
if "function studyMark" not in app:
    app = app.replace(
        "  function selectOption(key) {",
        """  function studyMark(ok) {
    var q = current();
    if (!q) return;
    if (!ok) {
      var w = wrongSet();
      if (w.indexOf(q.id) === -1) { w.push(q.id); saveData(); renderTop(); }
      toast('已加入错题本');
    } else {
      App.data.progress[q.id] = { sel: q.answer.slice(), ok: true, ts: Date.now(), study: 1 };
      saveData();
    }
    next();
  }

  function syncStudyAsk() {
    var box = document.getElementById('studyAsk');
    if (!box) return;
    box.hidden = !isStudy();
  }

  function selectOption(key) {""", 1)

# 在 render() 末尾调用 syncStudyAsk
app = app.replace("    renderFilters();\n    renderChapterChips();",
                  "    renderFilters();\n    renderChapterChips();\n    syncStudyAsk();", 1)

# ---------- E. HTML 加 studyAsk 容器 ----------
if 'id="studyAsk"' not in html:
    html = html.replace(
        '      <button class="btn" id="btnWrongBook">错题本</button>\n    </div>',
        '      <button class="btn" id="btnWrongBook">错题本</button>\n    </div>\n\n'
        '    <div class="study-ask" id="studyAsk" hidden>\n'
        '      <button class="btn primary" data-study="1">记住了</button>\n'
        '      <button class="btn danger" data-study="0">没记住</button>\n'
        '    </div>', 1)

# 绑定 studyAsk 点击（在 bind() 末尾之前插入）
if "data-study" not in app.split("function bind()")[-1][:4000]:
    app = app.replace(
        "    $('#btnResetProgress').addEventListener('click', resetProgress);",
        "    var _sa = document.getElementById('studyAsk');\n"
        "    if (_sa) _sa.addEventListener('click', function (e) {\n"
        "      var b = e.target.closest('[data-study]');\n"
        "      if (!b) return;\n"
        "      studyMark(b.getAttribute('data-study') === '1');\n"
        "    });\n"
        "    $('#btnResetProgress').addEventListener('click', resetProgress);", 1)

io.open(app_p, "w", encoding="utf-8").write(app)
io.open(html_p, "w", encoding="utf-8").write(html)
print("part2 done")
for k in ['renderChapStat', 'studyMark', 'syncStudyAsk', 'el.studyAsk']:
    print(k, app.count(k))
