# -*- coding: utf-8 -*-
"""2.7：章节切换后自动定位
   1) 知识面板：点章节 chip → 列表回到顶部 + chip 自身滚进视野
   2) 思维导图：点章节展开 → 视图自动平移到该章节
"""
import io, os

base = r"C:\Users\MENG\Documents\deepseek-harness\default-workspace\quiz"
app_p = os.path.join(base, "js", "app.js")
app = io.open(app_p, encoding="utf-8").read()

# ---------- 1. 知识面板 chip 滚进视野 ----------
old1 = """      KW_STATE.chapter = parseInt(b.getAttribute('data-ch'), 10) || 0;
      renderKnowChips();
      renderKnowList();
      var list = $('#kwpList');
      if (list) list.scrollTop = 0;"""
new1 = """      KW_STATE.chapter = parseInt(b.getAttribute('data-ch'), 10) || 0;
      renderKnowChips();
      renderKnowList();
      var list = $('#kwpList');
      if (list) list.scrollTop = 0;
      // 让被点的 chip 自己滚进视野（chips 是横向滚动的）
      setTimeout(function () {
        var cur = document.querySelector('.kwp-chip.active');
        if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest', inline: 'center' });
      }, 0);"""
if 'scrollIntoView' not in app:
    app = app.replace(old1, new1, 1)

# ---------- 2. 思维导图：点章节后自动平移 ----------
# 2a. MapState 增加 focus 字段
app = app.replace(
    "var MapState = { open: {}, scale: 1, tx: 0, ty: 0, built: false };",
    "var MapState = { open: {}, scale: 1, tx: 0, ty: 0, built: false, focus: null };", 1)

# 2b. chap 分支里记录 focus，并在重建后滚动
old2 = """      if (n.kind === 'chap') {
        MapState.open[n.data.name] = !MapState.open[n.data.name];
        buildMap();
        applyMapTransform();
      } else if (n.kind === 'term') {"""
new2 = """      if (n.kind === 'chap') {
        MapState.open[n.data.name] = !MapState.open[n.data.name];
        MapState.focus = n.data.name;
        buildMap();
        focusMapNode(n.data.name);
      } else if (n.kind === 'term') {"""
app = app.replace(old2, new2, 1)

# 2c. 新增 focusMapNode
if 'function focusMapNode' not in app:
    FN = """
  // 把某个章节节点平移到视野中央（只调 ty，横向不动）
  function focusMapNode(name) {
    var stage = document.getElementById('mapStage');
    var svg = document.getElementById('mapSvg');
    if (!stage || !svg || !MapState.nodes) return;
    var target = null;
    for (var i = 0; i < MapState.nodes.length; i++) {
      var n = MapState.nodes[i];
      if (n.kind === 'chap' && n.data && n.data.name === name) { target = n; break; }
    }
    if (!target) { applyMapTransform(); return; }
    var h = stage.clientHeight;
    var s = MapState.scale || 1;
    // 希望该节点中心落在视野 40% 高度处
    MapState.ty = h * 0.4 - target.y * s;
    // 夹住，别把内容拖出屏幕太多
    var svgH = (+svg.getAttribute('height')) * s;
    if (svgH > h) {
      var minTy = h - svgH - 20;
      if (MapState.ty < minTy) MapState.ty = minTy;
      if (MapState.ty > 20) MapState.ty = 20;
    }
    applyMapTransform();
  }

  function bindMap() {"""
    app = app.replace("function bindMap() {", FN.strip() + "\n", 1)

io.open(app_p, "w", encoding="utf-8").write(app)
print("2.7 done")
