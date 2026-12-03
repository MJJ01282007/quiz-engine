# -*- coding: utf-8 -*-
"""2.6：可交互思维导图（SVG 横向树：中心 → 章节 → 词条）"""
import io, os

base = r"C:\Users\MENG\Documents\deepseek-harness\default-workspace\quiz"
app_p = os.path.join(base, "js", "app.js")
html_p = os.path.join(base, "index.html")
css_p = os.path.join(base, "css", "style.css")

app = io.open(app_p, encoding="utf-8").read()
html = io.open(html_p, encoding="utf-8").read()
css = io.open(css_p, encoding="utf-8").read()

# ============ HTML ============
if 'id="mapPanel"' not in html:
    html = html.replace(
        '      <button class="icon-btn" id="btnKnow" title="知识点（按章节）">知</button>',
        '      <button class="icon-btn" id="btnKnow" title="知识点（按章节）">知</button>\n'
        '      <button class="icon-btn" id="btnMap" title="知识图谱">图</button>', 1)

    html = html.replace(
        '<!-- ============ 设置 / 导入弹窗 ============ -->',
        '''<!-- ============ 思维导图 ============ -->
<div class="mappanel" id="mapPanel" hidden>
  <div class="map-head">
    <strong>知识图谱</strong>
    <span class="map-tip">点章节展开 · 点词条看详情 · 可拖拽缩放</span>
    <button class="icon-btn sm" id="mapZoomOut" title="缩小">−</button>
    <button class="icon-btn sm" id="mapZoomIn" title="放大">+</button>
    <button class="icon-btn sm" id="mapFit" title="复位">⤢</button>
    <button class="icon-btn sm" id="mapClose" title="关闭">✕</button>
  </div>
  <div class="map-stage" id="mapStage">
    <svg class="map-svg" id="mapSvg" xmlns="http://www.w3.org/2000/svg"></svg>
  </div>
</div>

<!-- ============ 设置 / 导入弹窗 ============ -->''', 1)

# ============ CSS ============
CSS = '''
/* 知识图谱 */
.mappanel{position:fixed;inset:0;z-index:60;background:#f6f7f9;display:flex;flex-direction:column}
.map-head{display:flex;align-items:center;gap:8px;padding:10px 14px;background:#fff;border-bottom:1px solid rgba(0,0,0,.07)}
.map-head strong{font-size:15px}
.map-tip{flex:1;font-size:12px;color:#9aa1ad}
.map-stage{flex:1;overflow:hidden;position:relative;cursor:grab;touch-action:none}
.map-stage.dragging{cursor:grabbing}
.map-svg{position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform}
.map-node{cursor:pointer}
.map-node rect{transition:opacity .15s}
.map-node:hover rect{opacity:.85}
.map-link{fill:none;stroke:#cfd6e2;stroke-width:1.4}
.map-link.on{stroke:#7ea8e8;stroke-width:2}
.map-t-root rect{fill:#2f6bd8}
.map-t-root text{fill:#fff;font-weight:700}
.map-t-chap rect{fill:#eaf1fe;stroke:#a9c4f0}
.map-t-chap text{fill:#24509c;font-weight:600}
.map-t-term rect{fill:#fff;stroke:#dfe4ec}
.map-t-term text{fill:#3a4150}
'''

if '.mappanel' not in css:
    css = css.rstrip() + "\n" + CSS
    io.open(css_p, "w", encoding="utf-8").write(css)

# ============ JS ============
if 'function openMap' not in app:
    JS = r'''
  /* ======================= 知识图谱 ======================= */
  var MapState = { open: {}, scale: 1, tx: 0, ty: 0, built: false };

  function openMap() {
    var p = document.getElementById('mapPanel');
    if (!p) return;
    p.hidden = false;
    if (!MapState.built) { buildMap(); MapState.built = true; }
    setTimeout(fitMap, 30);
  }

  function closeMap() {
    var p = document.getElementById('mapPanel');
    if (p) p.hidden = true;
  }

  function buildMap() {
    var svg = document.getElementById('mapSvg');
    if (!svg || typeof KNOWLEDGE === 'undefined') return;
    var chs = (KNOWLEDGE.chapters || []);
    var NW = 168, NH = 30, GAPY = 11, LX = 210, PADX = 24, PADY = 24;
    var rootW = 108, rootH = 34;
    var nodes = [], links = [];
    var curY = PADY;
    var rootY = 0;

    chs.forEach(function (ch, ci) {
      var open = !!MapState.open[ch.name];
      var terms = ch.terms || [];
      var blockH = NH;
      if (open && terms.length) blockH = terms.length * (NH + GAPY) - GAPY;
      var chY = curY + blockH / 2;
      nodes.push({ kind: 'chap', label: ch.name, sub: terms.length + ' 条', x: PADX + rootW + LX, y: chY, w: NW, h: NH, data: ch });
      links.push({ x1: PADX + rootW, y1: 0, x2: PADX + rootW + LX, y2: chY, on: open });
      if (open) {
        terms.forEach(function (t, ti) {
          var ty = curY + ti * (NH + GAPY) + NH / 2;
          nodes.push({ kind: 'term', label: t.term, sub: '', x: PADX + rootW + LX * 2, y: ty, w: NW, h: NH, data: t });
          links.push({ x1: PADX + rootW + LX + NW, y1: chY, x2: PADX + rootW + LX * 2, y2: ty, on: true });
        });
      }
      curY += blockH + GAPY * 2 + 14;
    });

    rootY = (PADY + curY - 14) / 2;
    links.forEach(function (l) { l.y1 = (l.y1 === 0) ? rootY : l.y1; });
    // 修正：根节点 y
    links.forEach(function (l) {
      if (l.y1 === rootY) return;
    });
    nodes.unshift({ kind: 'root', label: '工程材料与成形', sub: '', x: PADX, y: rootY, w: rootW, h: rootH, data: null });

    var W = PADX + rootW + LX * 2 + NW + PADX;
    var H = Math.max(curY + PADY, rootY + 60);
    svg.setAttribute('width', W);
    svg.setAttribute('height', H);
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);

    var html = [];
    links.forEach(function (l, i) {
      var x1 = l.x1, y1 = l.y1, x2 = l.x2, y2 = l.y2;
      var mx = (x1 + x2) / 2;
      html.push('<path class="map-link' + (l.on ? ' on' : '') + '" d="M' + x1 + ',' + y1 +
        ' C' + mx + ',' + y1 + ' ' + mx + ',' + y2 + ' ' + x2 + ',' + y2 + '"/>');
    });
    nodes.forEach(function (n, i) {
      var cls = 'map-node map-t-' + n.kind;
      var x = n.x, y = n.y - n.h / 2;
      html.push('<g class="' + cls + '" data-i="' + i + '">' +
        '<rect x="' + x + '" y="' + y + '" width="' + n.w + '" height="' + n.h + '" rx="' + (n.kind === 'root' ? 10 : 8) + '"/>' +
        '<text x="' + (x + 12) + '" y="' + (n.y + 5) + '" font-size="' + (n.kind === 'root' ? 13 : 12.5) + '">' +
        escapeXml(n.label.length > 13 ? n.label.slice(0, 13) + '…' : n.label) + '</text>' +
        (n.sub ? '<text x="' + (x + n.w - 10) + '" y="' + (n.y + 5) + '" font-size="11" text-anchor="end" fill="' +
          (n.kind === 'root' ? '#cfe0ff' : '#93a0b5') + '">' + escapeXml(n.sub) + '</text>' : '') +
        '</g>');
    });
    svg.innerHTML = html.join('');
    MapState.nodes = nodes;

    svg.onclick = function (e) {
      var g = e.target.closest('.map-node');
      if (!g) return;
      var n = MapState.nodes[+g.getAttribute('data-i')];
      if (!n) return;
      if (n.kind === 'chap') {
        MapState.open[n.data.name] = !MapState.open[n.data.name];
        buildMap();
        applyMapTransform();
      } else if (n.kind === 'term') {
        openKw(n.data.term, null);
      }
    };
  }

  function escapeXml(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[c];
    });
  }

  function applyMapTransform() {
    var svg = document.getElementById('mapSvg');
    if (!svg) return;
    svg.style.transform = 'translate(' + MapState.tx + 'px,' + MapState.ty + 'px) scale(' + MapState.scale + ')';
  }

  function fitMap() {
    var stage = document.getElementById('mapStage');
    var svg = document.getElementById('mapSvg');
    if (!stage || !svg) return;
    var W = +svg.getAttribute('width'), sw = stage.clientWidth;
    var s = Math.min(sw / (W + 20), 1);
    MapState.scale = s > 0.3 ? s : 0.3;
    MapState.tx = 6;
    MapState.ty = 6;
    applyMapTransform();
  }

  function bindMap() {
    var b = document.getElementById('btnMap');
    if (b) b.addEventListener('click', openMap);
    var c = document.getElementById('mapClose');
    if (c) c.addEventListener('click', closeMap);
    var zi = document.getElementById('mapZoomIn');
    if (zi) zi.addEventListener('click', function () { MapState.scale = Math.min(MapState.scale * 1.2, 2.4); applyMapTransform(); });
    var zo = document.getElementById('mapZoomOut');
    if (zo) zo.addEventListener('click', function () { MapState.scale = Math.max(MapState.scale / 1.2, 0.25); applyMapTransform(); });
    var ft = document.getElementById('mapFit');
    if (ft) ft.addEventListener('click', fitMap);

    var stage = document.getElementById('mapStage');
    if (!stage) return;
    var drag = null;
    stage.addEventListener('pointerdown', function (e) {
      if (e.target.closest('.map-node')) return;
      drag = { x: e.clientX, y: e.clientY, tx: MapState.tx, ty: MapState.ty };
      stage.classList.add('dragging');
      stage.setPointerCapture(e.pointerId);
    });
    stage.addEventListener('pointermove', function (e) {
      if (!drag) return;
      MapState.tx = drag.tx + (e.clientX - drag.x);
      MapState.ty = drag.ty + (e.clientY - drag.y);
      applyMapTransform();
    });
    stage.addEventListener('pointerup', function () { drag = null; stage.classList.remove('dragging'); });
    stage.addEventListener('pointercancel', function () { drag = null; stage.classList.remove('dragging'); });
    stage.addEventListener('wheel', function (e) {
      if (!e.ctrlKey) return;
      e.preventDefault();
      MapState.scale = Math.max(0.25, Math.min(2.4, MapState.scale * (e.deltaY > 0 ? 0.9 : 1.1)));
      applyMapTransform();
    }, { passive: false });
  }

  function init() {'''
    app = app.replace("  function init() {", JS, 1)
    # 在 bind() 里调用 bindMap()
    app = app.replace("    bindKnow();", "    bindKnow();\n    bindMap();", 1)

io.open(app_p, "w", encoding="utf-8").write(app)
io.open(html_p, "w", encoding="utf-8").write(html)
print("2.6 done")
