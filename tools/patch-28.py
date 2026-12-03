# -*- coding: utf-8 -*-
"""2.8：修章节筛选没反应 + 章节按第一/二/三章排序"""
import io, os

base = r"C:\Users\MENG\Documents\deepseek-harness\default-workspace\quiz"
app_p = os.path.join(base, "js", "app.js")
app = io.open(app_p, encoding="utf-8").read()

# ---------- 1. 章节 chips 排序（按中文数字） ----------
old = """    var keys = Object.keys(cnt);
    if (keys.length < 2) { el.filtersCh.hidden = true; return; }"""
new = """    var keys = Object.keys(cnt);
    keys.sort(function (a, b) { return chapOrder(a) - chapOrder(b) || a.localeCompare(b, 'zh'); });
    if (keys.length < 2) { el.filtersCh.hidden = true; return; }"""
if 'chapOrder' not in app:
    app = app.replace(old, new, 1)
    HELPER = """
  // 章节名排序：第一章 < 第二章 < ... < 成形部分 < 未分类
  function chapOrder(name) {
    var m = String(name || '').match(/第([一二三四五六七八九十]+)章/);
    if (!m) return 90;
    var cn = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10 };
    return cn[m[1]] || 50;
  }

  function renderChapterChips() {"""
    app = app.replace("  function renderChapterChips() {", HELPER, 1)

# ---------- 2. 补上 chapterChips 的点击绑定 ----------
if 'chapterChips.addEventListener' not in app:
    # 挂在题型 chips 的绑定之后
    anchor = """    var chips = $('#typeChips');
    if (chips) chips.addEventListener('click', function (e) {
      var b = e.target.closest('.chip');
      if (!b) return;
      var t = b.getAttribute('data-type');
      if (t) setTypeFilter(t);
    });"""
    add = anchor + """

    var chChips = $('#chapterChips');
    if (chChips) chChips.addEventListener('click', function (e) {
      var b = e.target.closest('.chip');
      if (!b) return;
      var c = b.getAttribute('data-chap');
      if (c) setChapterFilter(c);
    });"""
    if anchor in app:
        app = app.replace(anchor, add, 1)
    else:
        # 兜底：找 typeChips 那段的实际写法
        i = app.find("data-type")
        print("WARN: anchor not matched, data-type at", i)

io.open(app_p, "w", encoding="utf-8").write(app)
print("2.8 done")
