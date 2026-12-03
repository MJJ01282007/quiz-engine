/* =========================================================================
 * app.js — 界面与交互层
 * 依赖：core.js（QCore）、bank-demo.js（DEMO_BANK）
 * ========================================================================= */
(function () {
  'use strict';

  var C = window.QCore;
  var LS_DATA = 'quizapp.data.v2';
  var LS_BANK = 'quizapp.bank.v3';
  var LS_HINT = 'quizapp.hint.sample.v1';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* ======================= 状态 ======================= */

  var App = {
    bank: { name: '', source: 'builtin', questions: [] },
    data: {
      progress: {},          // { qid: { sel:[], ok:bool, ts:number } }
      wrong: [],             // [qid]
      wrongFix: {},          // { qid: 连对次数 }
      fav: [],               // [qid]
      settings: {
        mode: 'order',
        removeWrongOnCorrect: true,
        fontSize: 2,          // 1 小 / 2 中 / 3 大
        theme: 'light',       // light / dark
        autoNext: false       // 答对后自动翻页
      }
    },
    session: { mode: 'order', queue: [], pos: 0, picks: {}, typeFilter: 'all', chapterFilter: 'all', undoneOnly: false },
    view: { submitted: false, expanded: false, selected: [], oaFilter: 'all' },
    kwOpen: null
  };

  /* ======================= 存储 ======================= */

  function safeGet(key) {
    try { return JSON.parse(localStorage.getItem(key) || 'null'); }
    catch (e) { return null; }
  }

  function safeSet(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); return true; }
    catch (e) {
      toast('本地存储空间不足，本次记录未保存');
      return false;
    }
  }

  function saveData() { safeSet(LS_DATA, App.data); }
  function saveBank() { safeSet(LS_BANK, App.bank); }

  function loadAll() {
    var d = safeGet(LS_DATA);
    if (d && typeof d === 'object') {
      App.data.progress = d.progress && typeof d.progress === 'object' ? d.progress : {};
      App.data.wrong = Array.isArray(d.wrong) ? d.wrong.filter(function (x) { return typeof x === 'string'; }) : [];
      App.data.fav = Array.isArray(d.fav) ? d.fav.filter(function (x) { return typeof x === 'string'; }) : [];
      App.data.wrongFix = (d.wrongFix && typeof d.wrongFix === 'object') ? d.wrongFix : {};
      if (d.settings) {
        if (d.settings.mode) App.data.settings.mode = d.settings.mode;
        if (typeof d.settings.removeWrongOnCorrect === 'boolean') {
          App.data.settings.removeWrongOnCorrect = d.settings.removeWrongOnCorrect;
        }
        if (d.settings.fontSize) App.data.settings.fontSize = d.settings.fontSize;
        if (d.settings.theme) App.data.settings.theme = d.settings.theme;
        if (typeof d.settings.autoNext === 'boolean') App.data.settings.autoNext = d.settings.autoNext;
      }
    }

    var b = safeGet(LS_BANK);
    if (b && Array.isArray(b.questions) && b.questions.length) {
      var nb = C.normalizeBank(b.questions);
      if (nb.questions.length) {
        App.bank = {
          name: b.name || '导入题库',
          source: b.source || 'imported',
          questions: nb.questions
        };
        return;
      }
    }
    useDemoBank();
  }

  function useDemoBank() {
    var src = (window.BUILTIN_BANK && window.BUILTIN_BANK.questions && window.BUILTIN_BANK.questions.length)
      ? window.BUILTIN_BANK
      : (window.DEMO_BANK || null);
    var nb = C.normalizeBank((src && src.questions) || []);
    App.bank = {
      name: (src && src.name) || '示例题库',
      source: 'builtin',
      questions: nb.questions
    };
  }

  /* ======================= 会话队列 ======================= */

  function wrongSet() { return App.data.wrong; }
  function favSet() { return App.data.fav; }

  function buildQueue(keepPos) {
    var curId = keepPos && App.session.queue[App.session.pos] ? App.session.queue[App.session.pos].id : null;
    var mode = App.session.mode;
    var all = App.bank.questions;
    var queue;
    if (mode === 'random') {
      queue = C.shuffle(all);
    } else if (mode === 'wrong') {
      var w = wrongSet();
      queue = all.filter(function (q) { return w.indexOf(q.id) !== -1; });
    } else if (mode === 'fav') {
      var f = favSet();
      queue = all.filter(function (q) { return f.indexOf(q.id) !== -1; });
    } else {
      // order / study 都按原顺序
      queue = all.slice();
    }
    // 题型筛选
    var tf = App.session.typeFilter || 'all';
    if (tf !== 'all') {
      queue = queue.filter(function (q) { return q.type === tf; });
    }
    // 只做未做过
    if (App.session.undoneOnly) {
      queue = queue.filter(function (q) { return !App.data.progress[q.id]; });
    }
    // 章节筛选
    var cf = App.session.chapterFilter || 'all';
    if (cf !== 'all') {
      queue = queue.filter(function (q) { return (q.category || '未分类') === cf; });
    }
    App.session.queue = queue;
    if (keepPos && curId) {
      var ni = -1;
      for (var i = 0; i < queue.length; i++) { if (queue[i].id === curId) { ni = i; break; } }
      App.session.pos = ni >= 0 ? ni : 0;
    } else {
      App.session.pos = 0;
    }
    if (App.session.pos >= queue.length) App.session.pos = Math.max(0, queue.length - 1);
  }

  function isStudy() { return App.session.mode === 'study'; }

  /* 切题前保存未提交的勾选，回来还能接着选 */
  function stashPick() {
    var q = current();
    if (!q || App.view.submitted) return;
    if (App.view.selected.length) App.session.picks[q.id] = App.view.selected.slice();
    else delete App.session.picks[q.id];
  }

  function setMode(mode) {
    if (mode === 'wrong' && App.data.wrong.length === 0) {
      // 仍允许进入，展示空状态
    }
    stashPick();
    App.session.mode = mode;
    App.data.settings.mode = mode;
    App.view.submitted = false;
    App.view.expanded = false;
    App.view.selected = [];
    saveData();
    buildQueue(false);
    syncModeButtons();
    render();
  }

  function current() {
    return App.session.queue[App.session.pos] || null;
  }

  function progressOf(q) {
    return q ? App.data.progress[q.id] || null : null;
  }

  /* ======================= 渲染 ======================= */

  var el = {};

  function cacheDom() {
    el.bankName = $('#bankName');
    el.bankMeta = $('#bankMeta');
    el.sampleHint = $('#sampleHint');
    el.sampleHintClose = $('#sampleHintClose');
    el.progressFill = $('#progressFill');
    el.progressText = $('#progressText');
    el.modes = $('#modes');
    el.wrongBadge = $('#wrongBadge');
    el.favBadge = $('#favBadge');
    el.card = $('#card');
    el.empty = $('#empty');
    el.qNo = $('#qNo');
    el.qType = $('#qType');
    el.qStat = $('#qStat');
    el.stem = $('#stem');
    el.options = $('#options');
    el.hint = $('#hint');
    el.btnSubmit = $('#btnSubmit');
    el.btnPrev = $('#btnPrev');
    el.btnNext = $('#btnNext');
    el.btnAnalysis = $('#btnAnalysis');
    el.btnWrongBook = $('#btnWrongBook');
    el.btnFav = $('#btnFav');
    el.jumpInput = $('#jumpInput');
    el.verdict = $('#verdict');
    el.btnFold = $('#btnFold');
    el.analysis = $('#analysis');
    el.anaMain = $('#anaMain');
    el.anaOptions = $('#anaOptions');
    el.anaSimple = $('#anaSimple');
    el.anaSwitch = $('#anaSwitch');
    el.kwpop = $('#kwpop');
    el.toast = $('#toast');
    el.sheet = $('#sheet');
    el.sheetGrid = $('#sheetGrid');
    el.modal = $('#modal');
    el.typeChips = $('#typeChips');
    el.search = $('#search');
    el.searchInput = $('#searchInput');
    el.searchBody = $('#searchBody');
    el.report = $('#report');
    el.chapterChips = $('#chapterChips');
    el.filtersCh = $('#filtersCh');
    el.dsRate = $('#dsRate');
    el.dsToday = $('#dsToday');
    el.chapStat = $('#chapStat');
    el.relKw = $('#relKw');
    el.studyAsk = $('#studyAsk');
  }

  /* 字号 / 夜间模式 / 各开关的落地与回显 */
  function applyDisplay() {
    var s = App.data.settings;
    var fs = s.fontSize || 2;
    var theme = s.theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-fs', String(fs));
    document.documentElement.setAttribute('data-theme', theme);

    function mark(sel, attr, val) {
      $$(sel).forEach(function (b) {
        b.classList.toggle('active', b.getAttribute(attr) === String(val));
      });
    }
    mark('#segFs [data-fs]', 'data-fs', fs);
    mark('#segTheme [data-theme]', 'data-theme', theme);
    mark('#segAutoNext [data-auto]', 'data-auto', s.autoNext ? 1 : 0);
    mark('#segRemoveWrong [data-rm]', 'data-rm', s.removeWrongOnCorrect ? 1 : 0);
  }

  function syncModeButtons() {
    $$('.mode', el.modes).forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-mode') === App.session.mode);
    });
  }

  /* ======================= 题型筛选 ======================= */

  var TYPE_NAME = { single: '单选题', multiple: '多选题', judge: '判断题' };

  function renderFilters() {
    if (!el.typeChips) return;
    var counts = { all: App.bank.questions.length };
    App.bank.questions.forEach(function (q) {
      counts[q.type] = (counts[q.type] || 0) + 1;
    });
    var undoneN = App.bank.questions.filter(function (q) { return !App.data.progress[q.id]; }).length;
    var list = [{ key: 'all', label: '全部' }];
    list.push({ key: '__undone', label: '未做', n: undoneN });
    ['single', 'multiple', 'judge'].forEach(function (t) {
      if (counts[t]) list.push({ key: t, label: TYPE_NAME[t] || t });
    });
    // 题库里出现非常规类型时也列出来
    Object.keys(counts).forEach(function (t) {
      if (t !== 'all' && !TYPE_NAME[t] && counts[t]) list.push({ key: t, label: t });
    });
    var cur = App.session.typeFilter || 'all';
    el.typeChips.innerHTML = list.map(function (o) {
      var n = (o.n != null) ? o.n : counts[o.key];
      var on = (o.key === '__undone') ? !!App.session.undoneOnly : (o.key === cur && !App.session.undoneOnly);
      return '<button class="chip' + (on ? ' active' : '') + '" data-type="' + o.key + '">' +
        o.label + '<span class="cnt">' + n + '</span></button>';
    }).join('');
  }


  // 章节名排序：第一章 < 第二章 < ... < 未分类
  function chapOrder(name) {
    var m = String(name || '').match(/第([一二三四五六七八九十]+)章/);
    if (!m) return 90;
    var cn = { '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9, '十': 10 };
    return cn[m[1]] || 50;
  }

  function renderChapterChips() {
    if (!el.chapterChips) return;
    var cnt = {};
    App.bank.questions.forEach(function (q) {
      var c = q.category || '未分类';
      cnt[c] = (cnt[c] || 0) + 1;
    });
    var keys = Object.keys(cnt);
    keys.sort(function (a, b) { return chapOrder(a) - chapOrder(b) || a.localeCompare(b, 'zh'); });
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

  function setTypeFilter(t) {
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
    App.session.typeFilter = t;
    buildQueue(true);
    render();
    if (!App.session.queue.length) toast('这个题型下没有题目');
  }

  /* ======================= 示例题库提示条 ======================= */

  function hintDismissed() {
    return !!safeGet(LS_HINT);
  }

  function syncSampleHint() {
    if (!el.sampleHint) return;
    el.sampleHint.hidden = !(App.bank.source === 'builtin' && !hintDismissed());
  }

  function dismissSampleHint() {
    safeSet(LS_HINT, 1);
    if (el.sampleHint) el.sampleHint.hidden = true;
  }

  function renderTop() {
    syncSampleHint();
    var total = App.bank.questions.length;
    var done = 0, right = 0;
    // 错题本 / 收藏模式下，进度按当前范围统计，避免「已答 1 / 130」看不出还剩几道错题
    var scopeIds = App.session.mode === 'wrong' ? App.data.wrong
      : App.session.mode === 'fav' ? App.data.fav : null;
    var scopeSet = null;
    if (scopeIds) {
      scopeSet = Object.create(null);
      App.bank.questions.forEach(function (q) {
        if (scopeIds.indexOf(q.id) !== -1) scopeSet[q.id] = 1;
      });
    }
    App.bank.questions.forEach(function (q) {
      if (scopeSet && !scopeSet[q.id]) return;
      var p = App.data.progress[q.id];
      if (p) { done++; if (p.ok) right++; }
    });
    var scopeTotal = scopeSet ? Object.keys(scopeSet).length : total;
    el.bankName.textContent = App.bank.name || '未命名题库';
    el.bankMeta.textContent = total + ' 题' + (done ? ' · 正确率 ' + Math.round(right / done * 100) + '%' : '');
    var pct = scopeTotal ? (done / scopeTotal * 100) : 0;
    el.progressFill.style.width = pct.toFixed(1) + '%';
    el.progressText.textContent = (scopeSet ? (App.session.mode === 'wrong' ? '错题 ' : '收藏 ') : '已答 ') +
      done + ' / ' + scopeTotal;

    var inBank = {};
    App.bank.questions.forEach(function (q) { inBank[q.id] = 1; });
    var w = App.data.wrong.filter(function (id) { return inBank[id]; }).length;
    var f = App.data.fav.filter(function (id) { return inBank[id]; }).length;
    el.wrongBadge.textContent = w;
    el.favBadge.textContent = f;
  }

  function renderEmpty(kind) {
    el.card.hidden = true;
    el.empty.hidden = false;
    var html;
    if (!App.bank.questions.length) {
      html = '<div class="big">📚</div><p>当前题库没有题目</p><p>点击右上角「⋯」导入你的题库</p>';
    } else if (kind === 'wrong') {
      html = '<div class="big">✅</div><p>错题本是空的</p><p>答错的题目会自动收进这里</p>';
    } else if (kind === 'fav') {
      html = '<div class="big">⭐</div><p>还没有收藏题目</p><p>点击题目右上角的星标收藏</p>';
    } else {
      html = '<div class="big">📭</div><p>这里暂时没有题目</p>';
    }
    el.empty.innerHTML = html;
  }

  function render() {
    renderTop();
    syncModeButtons();
    renderFilters();
    renderChapterChips();
    syncStudyAsk();

    var q = current();
    if (!q) {
      renderEmpty(App.session.mode);
      return;
    }
    el.card.hidden = false;
    el.empty.hidden = true;

    var p = progressOf(q);
    // 换题时才重置视图状态；同题重绘保留"已提交/解析展开"状态
    if (App.view.qid !== q.id) {
      App.view.qid = q.id;
      if (isStudy()) {
        App.view.submitted = true;
        App.view.selected = q.answer.slice();
        App.view.expanded = true;
      } else {
        App.view.submitted = !!p;
        App.view.selected = p ? p.sel.slice() : (App.session.picks[q.id] || []).slice();
        App.view.expanded = false;
      }
    }
    // 背题模式始终按「答案已揭晓」渲染
    if (isStudy()) {
      App.view.submitted = true;
      App.view.expanded = true;
      App.view.selected = q.answer.slice();
    }

    // 头部
    el.qNo.textContent = '第 ' + (App.session.pos + 1) + ' / ' + App.session.queue.length + ' 题';
    el.qType.textContent = q.type === 'multiple' ? '多选题' : '单选题';
    if (isStudy()) {
      el.qStat.textContent = '背题';
      el.qStat.className = 'qstat';
    } else if (p) {
      el.qStat.textContent = p.ok ? '已答对' : '已答错';
      el.qStat.className = 'qstat ' + (p.ok ? 'ok' : 'bad');
    } else {
      el.qStat.textContent = '未作答';
      el.qStat.className = 'qstat';
    }

    // 收藏
    var isFav = App.data.fav.indexOf(q.id) !== -1;
    el.btnFav.classList.toggle('on', isFav);
    el.btnFav.textContent = isFav ? '★' : '☆';

    // 题干（关键词高亮）
    var _qp = document.getElementById('qPath');
    if (_qp) {
      var _idx = -1;
      for (var _i = 0; _i < App.bank.questions.length; _i++) {
        if (App.bank.questions[_i].id === q.id) { _idx = _i; break; }
      }
      _qp.textContent = (q.category || '未分类') + ' · 全库第 ' + (_idx + 1) + ' 题';
    }
    el.stem.innerHTML = C.renderKeywordHtml(q.stem, kwList(q));
    // 配图：题干里提到相图/如图 且有对应图时插入
    var _fig = figOf(q);
    if (_fig) {
      el.stem.innerHTML += '<div class="qfig"><img alt="配图" src="' + _fig + '"></div>';
    }

    renderOptions(q);
    renderVerdict(q);
    renderAnalysis(q);
    renderActions(q);
    closeKw();
  }

  /* 选项下方的判题结论条：不用往下滚就知道对错 */
  function renderVerdict(q) {
    if (isStudy()) {
      el.verdict.className = 'verdict study';
      el.verdict.innerHTML = '<span class="v-icon">📖</span><span>背题模式 · 答案已给出</span>' +
        '<span class="v-ans">正确选项：' + q.answer.join('') + '</span>';
      el.verdict.hidden = false;
      return;
    }
    if (!App.view.submitted) { el.verdict.hidden = true; return; }
    var g = C.gradeQuestion(q, App.view.selected);
    if (g.correct) {
      el.verdict.className = 'verdict ok';
      el.verdict.innerHTML = '<span class="v-icon">✓</span><span>回答正确</span>' +
        '<span class="v-ans">正确答案：' + q.answer.join('') + '</span>';
    } else {
      el.verdict.className = 'verdict bad';
      el.verdict.innerHTML = '<span class="v-icon">✕</span><span>回答错误</span>' +
        '<span class="v-ans">正确答案：' + q.answer.join('') + ' · 你选了：' + (g.selected.join('') || '未选') + '</span>';
    }
    el.verdict.hidden = false;
  }

  /* 选项配图：题干里写「图 A / 图 B」时，把对应的示意图贴在选项下面 */
  var OPT_FIG = { 'A': 'ferrite', 'B': 'pearlite', 'C': 'pearlite2', 'D': 'hypo' };
  function optFig(text) {
    var m = /图\s*([A-D\uFF21-\uFF3A])/.exec(String(text || ''));
    if (!m) return null;
    var ch = m[1];
    var code = ch.charCodeAt(0);
    if (code >= 0xFF21 && code <= 0xFF3A) ch = String.fromCharCode(code - 0xFEE0);
    var key = OPT_FIG[ch];
    if (!key) return null;
    return (typeof FIGURES !== 'undefined' && FIGURES[key]) || null;
  }

  function renderOptions(q) {
    var submitted = App.view.submitted;
    var selected = App.view.selected;
    var study = isStudy();
    el.options.className = 'options' + (q.type === 'multiple' ? ' multi' : ' single') +
      (study ? ' study' : '') +
      (submitted && !study && C.gradeQuestion(q, selected).correct ? ' right' : '');
    el.options.innerHTML = q.options.map(function (o) {
      var cls = 'opt';
      if (study) {
        cls += ' locked';
        if (q.answer.indexOf(o.key) !== -1) cls += ' correct';
      } else if (submitted) {
        cls += ' locked';
        var isAns = q.answer.indexOf(o.key) !== -1;
        var isSel = selected.indexOf(o.key) !== -1;
        if (isAns && isSel) cls += ' correct';
        else if (isAns && !isSel) cls += ' missed';
        else if (!isAns && isSel) cls += ' wrong';
      } else if (selected.indexOf(o.key) !== -1) {
        cls += ' picked';
      }
      var _ofig = optFig(o.text);
      return '<div class="' + cls + '" data-key="' + o.key + '">' +
        '<span class="key">' + o.key + '</span>' +
        '<span class="txt">' + C.renderKeywordHtml(o.text, kwList(q)) + '</span>' +
        (_ofig ? '<div class="optfig"><img alt="" src="' + _ofig + '"></div>' : '') +
        '</div>';
    }).join('');
  }


  /* 一句话简记：答案为先，后接解析的第一句话，够背就行 */
  function simpleAna(q) {
    var raw = String(q.analysis || '').replace(/\s+/g, '');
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
    var simple = $('#anaSimple'), key = $('#anaKey'), full = $('#anaFull');
    if (simple) simple.hidden = mode !== 'simple';
    if (key) key.hidden = mode !== 'key';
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

// 根据题干判断用哪张配图
  function figOf(q) {
    if (!q || typeof FIGURES === 'undefined') return null;
    var t = String(q.stem || '');
    if (/相图/.test(t) && FIGURES.fe_c) return FIGURES.fe_c;
    return null;
  }

  function renderRelatedKw(q) {
    var box = $('#relKw');
    if (!box) return;
    var list = (typeof kwList === 'function') ? kwList(q) : [];
    if (!list || !list.length) { box.hidden = true; return; }
    box.hidden = false;
    box.innerHTML = '<b>本题涉及</b>' + list.map(function (k) {
      var t = (k && typeof k === 'object') ? (k.term || '') : String(k || '');
      if (!t) return '';
      return '<a href="javascript:;" data-relkw="' + C.escapeHtml(t) + '">' + C.escapeHtml(t) + '</a>';
    }).join('');
  }

  /* 整题解析：按句渲染，含正确答案的句子加浅底高亮，便于扫读 */
  function renderAnaMain(q) {
    if (!q.analysis) return '<span class="empty-ana">本题未提供整题解析</span>';
    var kws = kwList(q);
    var ansWords = [];
    (q.options || []).forEach(function (o) {
      if (q.answer.indexOf(o.key) !== -1 && o.text) ansWords.push(String(o.text));
    });
    var sents = String(q.analysis).match(/[^。；;\n]+[。；;\n]?/g) || [String(q.analysis)];
    return sents.map(function (s) {
      var hit = false;
      for (var i = 0; i < ansWords.length; i++) {
        var w = ansWords[i];
        if (w && w.length >= 2 && s.indexOf(w) !== -1) { hit = true; break; }
      }
      var inner = C.renderKeywordHtml(s, kws);
      return hit ? '<span class="ana-hit">' + inner + '</span>' : inner;
    }).join('');
  }

  /* 选项分点解析：按「全部 / 只看正确项 / 只看干扰项」筛选，并标出自己选的那项 */
  function renderOptAnalysis(q) {
    var box = $('#anaOptions');
    if (!box) return;
    var f = App.view.oaFilter || 'all';
    var picked = (App.view.selected || []).slice();
    var rows = (q.options || []).map(function (o) {
      var isAns = q.answer.indexOf(o.key) !== -1;
      if (f === 'right' && !isAns) return '';
      if (f === 'wrong' && isAns) return '';
      var chosen = picked.indexOf(o.key) !== -1;
      var txt = q.optionAnalysis && q.optionAnalysis[o.key];
      var cls = 'opt-ana-item' + (isAns ? ' is-right' : ' is-wrong');
      if (App.view.submitted && chosen) cls += isAns ? ' picked-right' : ' picked-wrong';
      var mine = (App.view.submitted && chosen) ? (isAns ? ' · 你选对了' : ' · 你选了此项') : '';
      return '<div class="' + cls + '">' +
        '<span class="oa-key ' + (isAns ? 'ok' : 'bad') + '">' + C.escapeHtml(o.key) + '</span>' +
        '<span class="oa-txt"><i class="oa-tag">' + (isAns ? '正确答案' : '干扰项') + mine + '</i>' +
        (txt ? C.renderKeywordHtml(txt, kwList(q)) : '<span class="empty-ana">本题未提供该项解析</span>') +
        '</span></div>';
    }).join('');
    box.innerHTML = rows || '<span class="empty-ana">这一档没有内容</span>';
    var fbox = $('#oaFilter');
    if (fbox) {
      Array.prototype.forEach.call(fbox.querySelectorAll('.oa-f-btn'), function (b) {
        b.classList.toggle('on', b.getAttribute('data-oaf') === f);
      });
    }
  }

  function renderAnalysis(q) {
    renderSimpleAna(q);
    renderKeyAna(q);
    renderRelatedKw(q);
    setAnaMode(App.view.anaMode || 'key');

    el.anaMain.innerHTML = renderAnaMain(q);
    renderOptAnalysis(q);

    el.analysis.hidden = !App.view.expanded;
    el.btnAnalysis.textContent = App.view.expanded ? '收起解析' : '查看解析';
    el.btnAnalysis.hidden = isStudy();
    el.btnFold.hidden = !App.view.expanded || isStudy();
  }

  function renderActions(q) {
    el.btnSubmit.textContent = (App.view.submitted || isStudy()) ? '下一题' : '提交答案';
    el.btnPrev.disabled = App.session.pos <= 0;
    el.btnNext.disabled = App.session.pos >= App.session.queue.length - 1;
    // 提交后主按钮已变成「下一题」，操作条里的同名按钮隐藏，避免两个一模一样的按钮
    el.btnNext.hidden = App.view.submitted || isStudy();
    el.btnWrongBook.hidden = isStudy();
  }

  /* ======================= 交互 ======================= */

  function studyMark(ok) {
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

  function selectOption(key) {
    var q = current();
    if (!q || App.view.submitted) return;
    if (q.type === 'multiple') {
      var i = App.view.selected.indexOf(key);
      if (i === -1) App.view.selected.push(key);
      else App.view.selected.splice(i, 1);
    } else {
      App.view.selected = [key];
    }
    App.view.selected.sort();
    renderOptions(q);
    hideHint();
  }

  function submit() {
    var q = current();
    if (!q) return;

    if (isStudy()) { next(); return; }
    if (App.view.submitted) { next(); return; }

    if (App.view.selected.length === 0) {
      showHint('请先选择一个答案再提交');
      toast('请先选择一个答案');
      return;
    }

    var g = C.gradeQuestion(q, App.view.selected);
    App.data.progress[q.id] = {
      sel: g.selected.slice().sort(),
      ok: g.correct,
      ts: Date.now()
    };

    // 错题本：答错立即收；答对要先连对 2 次才移出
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
    }
    delete App.session.picks[q.id];

    saveData();
    App.view.submitted = true;
    App.view.expanded = true;
    render();
    toast(g.correct ? '回答正确' : '答错了，已加入错题本');

    // 答对自动翻页
    if (g.correct && App.data.settings.autoNext) {
      clearTimeout(submit._t);
      submit._t = setTimeout(function () {
        if (App.view.submitted && App.session.mode !== 'study') next();
      }, 800);
    }
  }

  function next() {
    if (App.session.pos >= App.session.queue.length - 1) {
      if (App.session.mode === 'random') {
        toast('本轮已完成，点击「随机」开启新一轮');
      } else {
        toast('已经是最后一题了');
      }
      return;
    }
    stashPick();
    App.session.pos++;
    render();
  }

  function prev() {
    if (App.session.pos <= 0) return;
    stashPick();
    App.session.pos--;
    render();
  }

  function goTo(pos) {
    if (pos < 0 || pos >= App.session.queue.length) return;
    stashPick();
    App.session.pos = pos;
    render();
  }

  function toggleFav() {
    var q = current();
    if (!q) return;
    var i = App.data.fav.indexOf(q.id);
    if (i === -1) { App.data.fav.push(q.id); toast('已收藏'); }
    else { App.data.fav.splice(i, 1); toast('已取消收藏'); }
    saveData();
    renderTop();
    el.btnFav.classList.toggle('on', i === -1);
    el.btnFav.textContent = i === -1 ? '★' : '☆';
    if (App.session.mode === 'fav') {
      buildQueue(true);
      render();
    }
  }

  function toggleAnalysis() {
    if (isStudy()) { toast('背题模式下解析常驻显示'); return; }
    App.view.expanded = !App.view.expanded;
    el.analysis.hidden = !App.view.expanded;
    el.btnAnalysis.textContent = App.view.expanded ? '收起解析' : '查看解析';
    el.btnFold.hidden = !App.view.expanded;
    if (App.view.expanded) el.analysis.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }

  /* ======================= 搜索：术语 + 题目 ======================= */

  function openSearch() {
    el.search.hidden = false;
    el.searchInput.value = '';
    renderSearch('');
    setTimeout(function () { try { el.searchInput.focus(); } catch (e) { } }, 30);
  }

  function closeSearch() { el.search.hidden = true; }

  /* 术语总表：只收「有释义」的词条。
     题库关键词本身只存词、不带释义，能对上词条库的就用词条库的完整释义；对不上的不进搜索列表（避免一堆空卡片）。 */
  function allTerms() {
    var gmap = Object.create(null);
    GlossList.forEach(function (g) { if (g && g.term) gmap[g.term] = g; });

    var out = [], seen = Object.create(null);
    function push(e) {
      if (!e || !e.term || seen[e.term]) return;
      if (!e.definition || String(e.definition).length < 8) return;
      seen[e.term] = 1;
      out.push(e);
    }

    App.bank.questions.forEach(function (q) {
      (q.keywords || []).forEach(function (k) {
        if (!k || !k.term) return;
        if (k.definition && String(k.definition).length >= 8) { push(k); return; }
        var g = gmap[k.term];
        if (g) push(g);
      });
    });
    GlossList.forEach(push);
    return out;
  }

  function renderSearch(kw) {
    var q = (kw || '').trim().toLowerCase();
    var html = '';

    if (!q) {
      // 空输入：给热门术语当入口
      var hot = allTerms().slice(0, 10);
      html += '<div class="sr-group">常考术语 · 点进题目里也能直接点词</div>';
      html += hot.map(termCard).join('');
      el.searchBody.innerHTML = html;
      return;
    }

    var kwRaw = (kw || '').trim();
    var terms = allTerms().filter(function (e) {
      var hay = (e.term + ' ' + (e.alias || []).join(' ') + ' ' + (e.definition || '')).toLowerCase();
      return hay.indexOf(q) !== -1;
    });
    // 词条名/别名命中排在「释义里顺带提到」的前面
    function score(e) {
      var s = 0;
      if (e.term === kwRaw) s += 6;
      else if (e.term.toLowerCase().indexOf(q) !== -1) s += 4;
      (e.alias || []).forEach(function (a) {
        if (String(a).toLowerCase().indexOf(q) !== -1) s += 2;
      });
      if (String(e.definition || '').toLowerCase().indexOf(q) !== -1) s += 1;
      return s;
    }
    terms.sort(function (a, b) { return score(b) - score(a); });
    terms = terms.slice(0, 8);

    var qs = [];
    App.bank.questions.forEach(function (qq) {
      var hay = [qq.stem || '', qq.analysis || '',
        (qq.options || []).map(function (o) { return o.text; }).join(' ')].join(' ').toLowerCase();
      if (hay.indexOf(q) !== -1) qs.push(qq);
    });

    if (terms.length) {
      html += '<div class="sr-group">术语释义 · ' + terms.length + ' 条</div>';
      html += terms.map(termCard).join('');
    }
    if (qs.length) {
      html += '<div class="sr-group">相关题目 · ' + qs.length + ' 道</div>';
      html += qs.slice(0, 40).map(function (qq) {
        var idx = App.bank.questions.indexOf(qq) + 1;
        return '<div class="sr-q" data-qid="' + qq.id + '">' +
          '<span class="n">' + idx + '.</span>' +
          '<span class="t">' + C.escapeHtml(qq.stem) + '</span></div>';
      }).join('');
    }
    if (!terms.length && !qs.length) {
      html = '<div class="sr-empty">没找到「' + C.escapeHtml(kw) + '」<br>换个说法试试，比如「概念」「定义」「易混点」</div>';
    }
    el.searchBody.innerHTML = html;
  }

  function termCard(e) {
    var def = e.definition || '（题库未提供释义，可在题目解析里看上下文）';
    var extra = '';
    if (e.examPoint) extra += '<div class="sr-more">考点：' + C.escapeHtml(e.examPoint) + '</div>';
    if (e.pitfall) extra += '<div class="sr-more"><i>易错</i>：' + C.escapeHtml(e.pitfall) + '</div>';
    if (e.extra) extra += '<div class="sr-more">拓展：' + C.escapeHtml(e.extra) + '</div>';
    return '<div class="sr-term"><b>' + C.escapeHtml(e.term) + '</b>' +
      '<p class="sr-def">' + C.escapeHtml(def) + '</p>' + extra + '</div>';
  }

  /* 从搜索结果跳到题目：先在当前队列找，找不到就回到顺序模式再找 */
  function gotoQuestion(qid) {
    closeSearch();
    var pos = -1, i;
    for (i = 0; i < App.session.queue.length; i++) {
      if (App.session.queue[i].id === qid) { pos = i; break; }
    }
    if (pos === -1) {
      App.session.typeFilter = 'all';
      if (App.session.mode !== 'order' && App.session.mode !== 'study') App.session.mode = 'order';
      App.view.qid = null;
      buildQueue(false);
      for (i = 0; i < App.session.queue.length; i++) {
        if (App.session.queue[i].id === qid) { pos = i; break; }
      }
    }
    if (pos >= 0) {
      App.session.pos = pos;
      render();
      el.card.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
  }

  /* ======================= 统计报告 ======================= */

  function renderReport() {
    if (!el.report) return;
    var total = {}, done = {}, right = {};
    App.bank.questions.forEach(function (q) {
      total[q.type] = (total[q.type] || 0) + 1;
      var p = App.data.progress[q.id];
      if (p) {
        done[q.type] = (done[q.type] || 0) + 1;
        if (p.ok) right[q.type] = (right[q.type] || 0) + 1;
      }
    });
    var keys = Object.keys(total);
    if (!keys.length) { el.report.innerHTML = ''; return; }
    el.report.innerHTML = '<h5>按题型统计</h5>' + keys.map(function (t) {
      var d = done[t] || 0, r = right[t] || 0;
      var pct = d ? Math.round(r / d * 100) : 0;
      var barW = total[t] ? Math.round(d / total[t] * 100) : 0;
      return '<div class="rp-row"><span>' + (TYPE_NAME[t] || t) + '</span>' +
        '<span class="rp-bar"><i style="width:' + barW + '%"></i></span>' +
        '<span>' + d + '/' + total[t] + ' · ' + pct + '%</span></div>';
    }).join('');
  }

  function renderChapStat() {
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

  function resetProgress() {
    if (!window.confirm('只清空答题进度？\n（错题本、收藏、设置都会保留）')) return;
    App.data.progress = {};
    App.session.picks = {};
    App.view.qid = null;
    saveData();
    buildQueue(true);
    render();
    if (!el.modal.hidden) refreshManage();
    toast('答题进度已清空');
  }

  function showHint(msg) {
    el.hint.textContent = msg;
    el.hint.hidden = false;
    clearTimeout(showHint._t);
    showHint._t = setTimeout(hideHint, 2800);
  }

  function hideHint() { el.hint.hidden = true; }

  var toastTimer = null;
  function toast(msg) {
    el.toast.textContent = msg;
    el.toast.hidden = false;
    el.toast.style.animation = 'none';
    void el.toast.offsetWidth;
    el.toast.style.animation = '';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.hidden = true; }, 1900);
  }

  /* ======================= 关键词弹窗 ======================= */

  /* 本机词条：用户自己补的释义，只存 localStorage，不写回题库文件 */
  var LS_GLOSS = 'quizapp.userGloss.v1';
  var UserGloss = {};

  function loadUserGloss() {
    var o = safeGet(LS_GLOSS);
    UserGloss = (o && typeof o === 'object') ? o : {};
  }
  function saveUserGloss() { safeSet(LS_GLOSS, UserGloss || {}); }

  function kwData(term) {
    var q = current();
    if (q && q.keywords) {
      for (var i = 0; i < q.keywords.length; i++) {
        if (q.keywords[i].term === term && q.keywords[i].definition) return q.keywords[i];
      }
    }
    var g = glossOf(term);
    if (g) return g;
    if (q && q.keywords) {
      for (var j = 0; j < q.keywords.length; j++) {
        if (q.keywords[j].term === term) return q.keywords[j];
      }
    }
    return { term: term };
  }

  /* 术语库：题库自带关键词之外，再把全局词条库里在本题文本中出现的术语挂上 */
  var GlossMap = null, GlossList = [];

  function initGloss() {
    loadUserGloss();
    var g = ((typeof window !== 'undefined' && window.GLOSSARY) || []).slice();
    Object.keys(UserGloss).forEach(function (t) {
      var e = UserGloss[t];
      if (e && (e.definition || e.examPoint || e.pitfall || e.extra)) {
        g.push({ term: t, alias: e.alias || [], definition: e.definition,
                 examPoint: e.examPoint, pitfall: e.pitfall, extra: e.extra, user: 1 });
      }
    });
    if (!g.length) { GlossList = []; GlossMap = null; return; }
    GlossList = g;
    GlossMap = {};
    g.forEach(function (e) {
      if (!e || !e.term) return;
      if (!GlossMap[e.term]) GlossMap[e.term] = e;
      (e.alias || []).forEach(function (a) {
        if (a && a.length >= 2 && !GlossMap[a]) GlossMap[a] = e;
      });
    });
  }

  function glossOf(term) {
    return (GlossMap && GlossMap[term]) || null;
  }

  function kwList(q) {
    if (!q) return [];
    var out = [], seen = {};
    (q.keywords || []).forEach(function (k) {
      if (k && k.term && !seen[k.term]) { out.push(k); seen[k.term] = 1; }
    });
    if (!GlossList.length) return out;
    var hay = [q.stem || '', q.analysis || '']
      .concat((q.options || []).map(function (o) { return o.text; }))
      .join('\n');
    GlossList.forEach(function (e) {
      if (!e || !e.term || seen[e.term]) return;
      var hit = hay.indexOf(e.term) !== -1;
      if (!hit && e.alias) {
        hit = e.alias.some(function (a) { return a && a.length >= 2 && hay.indexOf(a) !== -1; });
      }
      if (hit) { out.push(e); seen[e.term] = 1; }
    });
    return out;
  }

  function openKw(term, anchor) {
    var k = kwData(term);
    var esc = C.escapeHtml;
    var empty = !(k.definition || k.examPoint || k.pitfall || k.extra);
    function row(label, cls, val) {
      return '<div class="kw-row"><span class="kw-label ' + cls + '">' + label + '</span>' +
        '<span class="kw-val">' + (val ? esc(val) : '<span class="na">暂未提供</span>') + '</span></div>';
    }
    el.kwpop.innerHTML =
      '<h4>' + esc(k.term) + '<button class="close" data-close="1" aria-label="关闭">✕</button></h4>' +
      (empty ? '<div class="kw-empty">题库里没有这个词条。补一条吧，只存在本机浏览器，导出题库时可带走。</div>' : '') +
      row('定义', 'l1', k.definition) +
      row('考点', 'l2', k.examPoint) +
      row('易错点', 'l3', k.pitfall) +
      row('拓展', 'l4', k.extra) +
      '<div class="kw-foot"><button class="kw-edit" data-kwedit="' + esc(k.term) + '">' +
      (empty ? '＋ 补充这条释义' : '编辑释义') + '</button></div>';

    el.kwpop.hidden = false;
    el.kwpop.style.visibility = 'hidden';
    placeKw(anchor);
    el.kwpop.style.visibility = 'visible';
    App.kwOpen = term;
  }

  /* 词条编辑态：四项可选填，保存进本机词条库 */
  function openKwEdit(term) {
    var k = kwData(term);
    var esc = C.escapeHtml;
    function field(label, key, val) {
      return '<label class="kw-ef"><span>' + label + '</span>' +
        '<textarea data-kwk="' + key + '" rows="' + (key === 'definition' ? 4 : 2) + '">' +
        esc(val || '') + '</textarea></label>';
    }
    el.kwpop.innerHTML =
      '<h4>' + esc(k.term) + '<button class="close" data-close="1" aria-label="关闭">✕</button></h4>' +
      field('定义', 'definition', k.definition) +
      field('考点', 'examPoint', k.examPoint) +
      field('易错点', 'pitfall', k.pitfall) +
      field('拓展', 'extra', k.extra) +
      '<div class="kw-foot">' +
      '<button class="kw-save" data-kwsave="' + esc(k.term) + '">保存到本机</button>' +
      '<button class="kw-cancel" data-kwcancel="' + esc(k.term) + '">取消</button>' +
      '</div>';
    App.kwOpen = term;
  }

  function saveKwEdit(term, box, anchor) {
    var o = { definition: '', examPoint: '', pitfall: '', extra: '' };
    Array.prototype.forEach.call(box.querySelectorAll('[data-kwk]'), function (t) {
      o[t.getAttribute('data-kwk')] = t.value.trim();
    });
    if (!(o.definition || o.examPoint || o.pitfall || o.extra)) {
      delete UserGloss[term];
    } else {
      UserGloss[term] = o;
    }
    saveUserGloss();
    initGloss();
    toast('释义已存到本机');
    openKw(term, anchor || box);
    var q = current();
    if (q) renderAnalysis(q);
  }

  function placeKw(anchor) {
    var r = anchor.getBoundingClientRect();
    var vw = window.innerWidth;
    var vh = window.innerHeight;
    var cardR = el.card.getBoundingClientRect();
    var spaceRight = vw - cardR.right;
    var spaceLeft = cardR.left;
    var spaceBelow = vh - cardR.bottom;

    el.kwpop.style.maxHeight = '';
    var pw = el.kwpop.offsetWidth;
    var ph = el.kwpop.offsetHeight;

    // 左右都塞不下时，靠卡片下方安放；先把高度压进可用空间，保证整块可见且不压题
    if (spaceRight < pw + 16 && spaceLeft < pw + 16 && spaceBelow >= 200) {
      var limit = Math.min(460, spaceBelow - 20);
      if (ph > limit) {
        el.kwpop.style.maxHeight = Math.max(200, limit) + 'px';
        ph = el.kwpop.offsetHeight;
      }
    }

    var left, top;

    if (spaceRight >= pw + 16) {
      // 1) 题卡右侧整块空白：贴右侧，完全不遮挡题目
      left = cardR.right + 14;
      top = clamp(r.top + r.height / 2 - ph / 3, 12, vh - ph - 12);
    } else if (spaceLeft >= pw + 16) {
      // 2) 题卡左侧空白
      left = cardR.left - pw - 14;
      top = clamp(r.top + r.height / 2 - ph / 3, 12, vh - ph - 12);
    } else if (spaceBelow >= ph + 12) {
      // 3) 题卡下方空白：落在卡片外面，同样不压题
      left = clamp(r.left + r.width / 2 - pw / 2, 12, vw - pw - 12);
      top = cardR.bottom + 12;
    } else {
      // 4) 空间都不够：贴 anchor 下方，超出则上翻，始终夹在视口内
      left = clamp(r.left + r.width / 2 - pw / 2, 12, vw - pw - 12);
      top = r.bottom + 10;
      if (top + ph > vh - 12) {
        var up = r.top - ph - 10;
        top = up >= 12 ? up : Math.max(12, vh - ph - 12);
      }
    }

    el.kwpop.style.left = Math.round(left) + 'px';
    el.kwpop.style.top = Math.round(top) + 'px';
  }

  function clamp(v, lo, hi) {
    return Math.min(Math.max(lo, v), Math.max(lo, hi));
  }

  function closeKw() {
    if (el.kwpop) el.kwpop.hidden = true;
    App.kwOpen = null;
  }

  /* ======================= 答题卡 ======================= */

  function openSheet() {
    var rows = App.session.queue.map(function (q, i) {
      var p = App.data.progress[q.id];
      var cls = 'sheet-cell' + (p ? (p.ok ? ' ok' : ' bad') : '') + (i === App.session.pos ? ' cur' : '');
      var fav = App.data.fav.indexOf(q.id) !== -1 ? '<span class="fav">★</span>' : '';
      return '<button class="' + cls + '" data-pos="' + i + '">' + (i + 1) + fav + '</button>';
    }).join('');
    el.sheetGrid.innerHTML = rows || '<div style="color:#9aa1ad;font-size:13px">暂无题目</div>';
    el.sheet.hidden = false;
  }

  function closeSheet() { el.sheet.hidden = true; }

  /* ======================= 导入 / 导出 ======================= */

  function appendQuestions(list, name) {
    var seen = {};
    App.bank.questions.forEach(function (q) { seen[q.id] = 1; });
    var added = 0;
    list.forEach(function (q) {
      if (seen[q.id]) return;
      seen[q.id] = 1;
      App.bank.questions.push(q);
      added++;
    });
    if (name) App.bank.name = name;
    App.bank.source = 'imported';
    saveBank();
    buildQueue(true);
    render();
    return added;
  }

  function replaceBank(list, name) {
    var nb = C.normalizeBank(list);
    if (!nb.questions.length) return { ok: false, msg: '没有可导入的有效题目' };
    App.bank = { name: name || '导入题库', source: 'imported', questions: nb.questions };
    saveBank();
    buildQueue(false);
    render();
    return { ok: true, count: nb.questions.length, errors: nb.errors };
  }

  function showImportResult(html) {
    var box = $('#importResult');
    box.hidden = false;
    box.innerHTML = html;
  }

  function handleTextImport() {
    var text = $('#importText').value;
    if (!text.trim()) { showImportResult('<b class="bad">请先粘贴题目文本</b>'); return; }
    var r = C.parseTextBank(text);
    if (!r.questions.length) {
      showImportResult('<b class="bad">未识别到有效题目</b><br>请确认格式：题号．题干 / A．选项 / 答案：X / [解析]：…');
      return;
    }
    var added = appendQuestions(r.questions, null);
    var msg = '<b class="ok">成功解析 ' + r.questions.length + ' 题，新增 ' + added + ' 题</b>';
    if (added < r.questions.length) msg += '（' + (r.questions.length - added) + ' 题为重复题，已跳过）';
    if (r.skipped.length) {
      msg += '<br><span style="color:#b45309">跳过 ' + r.skipped.length + ' 题：' +
        C.escapeHtml(r.skipped.slice(0, 5).join('；')) + (r.skipped.length > 5 ? ' …' : '') + '</span>';
    }
    showImportResult(msg);
    $('#importText').value = '';
    toast('已导入 ' + added + ' 题');
  }

  function handleJsonImport(text, fileName) {
    var raw;
    try { raw = JSON.parse(text); }
    catch (e) { showImportResult('<b class="bad">JSON 解析失败：' + C.escapeHtml(e.message) + '</b>'); return; }

    var list = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.questions) ? raw.questions : null);
    var name = (!Array.isArray(raw) && raw && raw.name) ? raw.name : (fileName || '导入题库');
    if (!list) { showImportResult('<b class="bad">格式不正确：应为题目数组或 { questions: [...] }</b>'); return; }

    var nb = C.normalizeBank(list);
    if (!nb.questions.length) {
      showImportResult('<b class="bad">没有有效题目</b><br>' + C.escapeHtml(nb.errors.slice(0, 5).join('；')));
      return;
    }
    var added = appendQuestions(nb.questions, null);
    var msg = '<b class="ok">导入 ' + nb.questions.length + ' 题，新增 ' + added + ' 题</b>（题库：' + C.escapeHtml(name) + '）';
    if (nb.errors.length) msg += '<br><span style="color:#b45309">' + nb.errors.length + ' 条无效：' + C.escapeHtml(nb.errors.slice(0, 3).join('；')) + '</span>';
    showImportResult(msg);
    toast('已导入 ' + added + ' 题');
  }

  function download(filename, content, mime) {
    var blob = new Blob([content], { type: mime || 'application/json;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
  }

  function exportBank() {
    var data = {
      name: App.bank.name,
      version: '2.0',
      exportedAt: new Date().toISOString(),
      questions: App.bank.questions.map(function (q) {
        return {
          type: q.type, stem: q.stem, options: q.options, answer: q.answer,
          analysis: q.analysis, optionAnalysis: q.optionAnalysis,
          keywords: q.keywords, tags: q.tags, category: q.category, difficulty: q.difficulty
        };
      })
    };
    download('题库_' + App.bank.name.replace(/[\\/:*?"<>|]/g, '_') + '.json', JSON.stringify(data, null, 2));
    toast('题库已导出');
  }

  function exportWrong() {
    var qs = App.bank.questions.filter(function (q) {
      return App.data.wrong.indexOf(q.id) !== -1;
    });
    if (!qs.length) { toast('错题本是空的'); return; }
    var out = qs.map(function (q) {
      var p = App.data.progress[q.id];
      return {
        type: q.type, stem: q.stem, options: q.options,
        answer: q.answer, yourAnswer: p ? p.sel : [],
        analysis: q.analysis, optionAnalysis: q.optionAnalysis,
        keywords: q.keywords
      };
    });
    download('错题本_' + new Date().toISOString().slice(0, 10) + '.json', JSON.stringify(out, null, 2));
    toast('已导出 ' + out.length + ' 道错题');
  }

  function downloadTemplate() {
    var tpl = [{
      type: 'single',
      stem: '示例：下列学习方式中，最符合「主动回忆」的是（　）',
      options: [
        { key: 'A', text: '合上资料，凭记忆写出要点' },
        { key: 'B', text: '把资料再从头读一遍' },
        { key: 'C', text: '用荧光笔把重点涂满' },
        { key: 'D', text: '把讲义按顺序整理成电子版' }
      ],
      answer: ['A'],
      analysis: '主动回忆是先合上材料、主动把内容从记忆里「取」出来，再对照检查。它比重读、划线更能暴露真实缺口。',
      optionAnalysis: {
        A: '正确。先取后验，是主动回忆的核心动作。',
        B: '重读属于被动输入，容易产生「看懂了」的错觉。',
        C: '划线只是标记位置，不产生提取练习。',
        D: '整理属于加工材料，仍然没有从记忆中提取。'
      },
      keywords: [{
        term: '主动回忆',
        definition: '在不看材料的情况下尝试复述或写出内容，再回头核对的学习方法。',
        examPoint: '与重读、划线、整理笔记等被动方式的区别。',
        pitfall: '易把「读起来很熟」当成「已经记住」。',
        extra: '配合间隔重复使用，长期保持率最高。'
      }],
      tags: ['学习方法'],
      difficulty: 1,
      category: '示例章节 A'
    }];
    download('题库模板.json', JSON.stringify(tpl, null, 2));
    toast('模板已下载');
  }

  function resetData() {
    if (!window.confirm('确定要重置全部刷题数据吗？\n（答题记录、错题本、收藏都会被清空，题库保留）')) return;
    App.data.progress = {};
    App.data.wrong = [];
    App.data.fav = [];
    saveData();
    buildQueue(false);
    render();
    toast('刷题数据已重置');
  }

  function resetBank() {
    if (!window.confirm('恢复内置示例题库？当前导入的题库将被替换（刷题记录保留，按题目自动匹配）。')) return;
    useDemoBank();
    saveBank();
    buildQueue(false);
    render();
    toast('已恢复示例题库');
  }

  /* ======================= 弹窗 - 设置 ======================= */

  function openModal(tab) {
    el.modal.hidden = false;
    switchTab(tab || 'import');
    refreshManage();
  }
  function closeModal() { el.modal.hidden = true; }

  function switchTab(name) {
    $$('.tab').forEach(function (t) { t.classList.toggle('active', t.getAttribute('data-tab') === name); });
    $$('.tab-body').forEach(function (b) { b.hidden = b.getAttribute('data-body') !== name; });
  }

  function refreshManage() {
    $('#mgName').textContent = App.bank.name || '未命名题库';
    $('#mgCount').textContent = App.bank.questions.length + ' 题';
    $('#mgSource').textContent = App.bank.source === 'builtin' ? '内置示例' : '用户导入';

    var done = 0, right = 0;
    App.bank.questions.forEach(function (q) {
      var p = App.data.progress[q.id];
      if (p) { done++; if (p.ok) right++; }
    });
    $('#dsDone').textContent = done;
    $('#dsRight').textContent = right;
    $('#dsWrong').textContent = App.data.wrong.length;
    $('#dsFav').textContent = App.data.fav.length;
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
    var _due = 0, _now = Date.now();
    Object.keys(App.data.progress).forEach(function (k) {
      var p = App.data.progress[k];
      if (!p) return;
      var inWrong = App.data.wrong.indexOf(k) !== -1;
      var age = _now - (p.ts || 0);
      if (inWrong || (!p.ok && age > 3600e3)) _due++;
    });
    var _dd = document.getElementById('dsDue');
    if (_dd) _dd.textContent = _due;
    renderChapStat();
    renderReport();
  }

  /* ======================= 事件绑定 ======================= */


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

// ===== 更新日志面板 =====
  function openLog() {
    var p = $('#logPanel');
    if (p) { p.hidden = false; document.body.classList.add('noscroll'); }
  }
  function closeLog() {
    var p = $('#logPanel');
    if (p) { p.hidden = true; document.body.classList.remove('noscroll'); }
  }
  function bindLog() {
    var b = $('#btnLog');
    if (b) b.addEventListener('click', openLog);
    var c = $('#logClose');
    if (c) c.addEventListener('click', closeLog);
    var p = $('#logPanel');
    if (p) p.addEventListener('click', function (e) { if (e.target === p) closeLog(); });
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

  function bind() {
    bindAnaSwitch();
    App.view.anaMode = App.view.anaMode || 'key';
    bindKnow();
    bindLog();
    bindMap();
    // 模式切换
    el.modes.addEventListener('click', function (e) {
      var b = e.target.closest('.mode');
      if (b) setMode(b.getAttribute('data-mode'));
    });

    // 选项点击
    el.options.addEventListener('click', function (e) {
      var o = e.target.closest('.opt');
      if (!o) return;
      selectOption(o.getAttribute('data-key'));
    });

    // 关键词点击
    el.card.addEventListener('click', function (e) {
      var kw = e.target.closest('.kw');
      if (kw) {
        e.stopPropagation();
        openKw(kw.getAttribute('data-term'), kw);
        return;
      }
      if (!e.target.closest('#kwpop')) closeKw();
    });

    el.kwpop.addEventListener('click', function (e) {
      var ed = e.target.closest('[data-kwedit]');
      if (ed) { openKwEdit(ed.getAttribute('data-kwedit')); return; }
      var sv = e.target.closest('[data-kwsave]');
      if (sv) {
        saveKwEdit(sv.getAttribute('data-kwsave'), el.kwpop, sv);
        return;
      }
      var cn = e.target.closest('[data-kwcancel]');
      if (cn) { openKw(cn.getAttribute('data-kwcancel'), cn); return; }
      if (e.target.closest('[data-close]')) closeKw();
    });

    /* 选项分点解析的筛选 */
    document.addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('.oa-f-btn') : null;
      if (!b) return;
      App.view.oaFilter = b.getAttribute('data-oaf') || 'all';
      var cq = current();
      if (cq) renderOptAnalysis(cq);
    });

    document.addEventListener('click', function (e) {
      if (el.kwpop.hidden) return;
      if (e.target.closest('#kwpop') || e.target.closest('.kw')) return;
      closeKw();
    });

    window.addEventListener('scroll', function () {
      if (!el.kwpop.hidden) closeKw();
    }, true);

    window.addEventListener('resize', function () {
      if (!el.kwpop.hidden) closeKw();
    });

    // 操作按钮
    el.btnSubmit.addEventListener('click', submit);
    el.btnNext.addEventListener('click', next);
    el.btnPrev.addEventListener('click', prev);
    el.btnAnalysis.addEventListener('click', toggleAnalysis);
    el.btnFold.addEventListener('click', toggleAnalysis);
    el.btnFav.addEventListener('click', toggleFav);
    el.btnWrongBook.addEventListener('click', function () { setMode('wrong'); });

    // 题号即入口：点一下开答题卡，省掉输入框
    el.qNo.addEventListener('click', openSheet);

    // 显示设置
    $('#segFs').addEventListener('click', function (e) {
      var b = e.target.closest('[data-fs]');
      if (!b) return;
      App.data.settings.fontSize = parseInt(b.getAttribute('data-fs'), 10);
      saveData();
      applyDisplay();
    });
    $('#segTheme').addEventListener('click', function (e) {
      var b = e.target.closest('[data-theme]');
      if (!b) return;
      App.data.settings.theme = b.getAttribute('data-theme');
      saveData();
      applyDisplay();
    });
    $('#segAutoNext').addEventListener('click', function (e) {
      var b = e.target.closest('[data-auto]');
      if (!b) return;
      App.data.settings.autoNext = b.getAttribute('data-auto') === '1';
      saveData();
      applyDisplay();
    });
    $('#segRemoveWrong').addEventListener('click', function (e) {
      var b = e.target.closest('[data-rm]');
      if (!b) return;
      App.data.settings.removeWrongOnCorrect = b.getAttribute('data-rm') === '1';
      saveData();
      applyDisplay();
    });

    // 题型筛选
    el.typeChips.addEventListener('click', function (e) {
      var b = e.target.closest('.chip');
      if (!b) return;
      setTypeFilter(b.getAttribute('data-type'));
    });

    // 章节筛选
    if (el.chapterChips) el.chapterChips.addEventListener('click', function (e) {
      var b = e.target.closest('.chip');
      if (!b) return;
      setChapterFilter(b.getAttribute('data-chap'));
    });

    // 搜索
    $('#btnSearch').addEventListener('click', openSearch);
    $('#searchClose').addEventListener('click', closeSearch);
    el.search.addEventListener('click', function (e) {
      if (e.target === el.search) { closeSearch(); return; }
      var q = e.target.closest('.sr-q');
      if (q) { gotoQuestion(q.getAttribute('data-qid')); }
    });
    el.searchInput.addEventListener('input', function () { renderSearch(el.searchInput.value); });

    // 重置进度（只清 record）
    document.addEventListener('click', function (e) {
      var a = e.target.closest('[data-relkw]');
      if (!a) return;
      e.preventDefault();
      openKw(a.getAttribute('data-relkw'), a);
    });
    var _sa = document.getElementById('studyAsk');
    if (_sa) _sa.addEventListener('click', function (e) {
      var b = e.target.closest('[data-study]');
      if (!b) return;
      studyMark(b.getAttribute('data-study') === '1');
    });
    $('#btnResetProgress').addEventListener('click', resetProgress);

    // 答题卡
    $('#btnSheet').addEventListener('click', openSheet);
    $('#sheetClose').addEventListener('click', closeSheet);
    el.sheet.addEventListener('click', function (e) {
      if (e.target === el.sheet) { closeSheet(); return; }
      var cell = e.target.closest('.sheet-cell');
      if (cell) { goTo(parseInt(cell.getAttribute('data-pos'), 10)); closeSheet(); }
    });

    // 设置弹窗
    $('#btnMenu').addEventListener('click', function () { openModal('import'); });
    $('#modalClose').addEventListener('click', closeModal);
    el.modal.addEventListener('click', function (e) { if (e.target === el.modal) closeModal(); });
    $('#tabs').addEventListener('click', function (e) {
      var t = e.target.closest('.tab');
      if (t) switchTab(t.getAttribute('data-tab'));
    });

    $('#btnParseText').addEventListener('click', handleTextImport);
    $('#btnTemplate').addEventListener('click', downloadTemplate);
    $('#btnExportBank').addEventListener('click', exportBank);
    $('#btnExportWrong').addEventListener('click', exportWrong);
    $('#btnResetBank').addEventListener('click', resetBank);
    $('#btnResetData').addEventListener('click', resetData);

    $('#btnPickFile').addEventListener('click', function () { $('#fileInput').click(); });
    $('#fileInput').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      var reader = new FileReader();
      reader.onload = function () { handleJsonImport(String(reader.result), f.name.replace(/\.json$/i, '')); };
      reader.readAsText(f, 'utf-8');
      e.target.value = '';
    });

    // 拖拽 JSON 导入
    document.addEventListener('dragover', function (e) { e.preventDefault(); });
    document.addEventListener('drop', function (e) {
      e.preventDefault();
      var f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (!f) return;
      if (!/\.json$/i.test(f.name)) { toast('只支持拖入 JSON 题库文件'); return; }
      var reader = new FileReader();
      reader.onload = function () {
        openModal('import');
        handleJsonImport(String(reader.result), f.name.replace(/\.json$/i, ''));
      };
      reader.readAsText(f, 'utf-8');
    });

    // 键盘
    document.addEventListener('keydown', function (e) {
      var tag = (e.target.tagName || '').toLowerCase();

      // 搜索：Ctrl/⌘+K 或 / 唤起
      if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        if (el.search.hidden) openSearch(); else closeSearch();
        return;
      }
      if (tag === 'input' || tag === 'textarea') {
        if (e.key === 'Escape') { e.target.blur(); if (!el.search.hidden) closeSearch(); }
        return;
      }
      if (e.key === '/' && el.search.hidden && el.modal.hidden && el.sheet.hidden) {
        e.preventDefault();
        openSearch();
        return;
      }

      if (e.key === 'Escape') {
        if (!el.search.hidden) { closeSearch(); return; }
        if (!el.kwpop.hidden) { closeKw(); return; }
        if (!el.modal.hidden) { closeModal(); return; }
        if (!el.sheet.hidden) { closeSheet(); return; }
      }
      if (!el.modal.hidden || !el.sheet.hidden || !el.search.hidden) return;

      var q = current();
      if (!q) return;

      if (/^[1-8]$/.test(e.key)) {
        var idx = parseInt(e.key, 10) - 1;
        if (q.options[idx]) { selectOption(q.options[idx].key); e.preventDefault(); }
        return;
      }
      var k = e.key.toUpperCase();
      if (/^[A-H]$/.test(k) && q.options.some(function (o) { return o.key === k; })) {
        selectOption(k);
        e.preventDefault();
        return;
      }
      if (e.key === 'Enter') {
        if (!App.view.submitted) submit();
        else next();
        e.preventDefault();
        return;
      }
      if (e.key === 'ArrowLeft') { prev(); e.preventDefault(); }
      if (e.key === 'ArrowRight') { next(); e.preventDefault(); }
    });

    window.addEventListener('beforeunload', function () { saveData(); });
  }

  /* ======================= 扩展接口（预留） =======================
   * 下面这些钩子/方法是为后续功能预留的稳定接入点：
   *
   *  1) 计时模拟考试：Exam.start({ duration: 3600 })  → 可用 App.bank.questions 建卷，
   *     用 Extensions.emit('exam:tick', {...}) 驱动倒计时 UI，交卷时调用 submit() 的判题逻辑。
   *  2) 难度标签：题目已有 difficulty 字段（1-3），筛选时在 buildQueue 中追加过滤条件即可。
   *  3) 知识点分类刷题：题目已有 tags/category 字段，可按 tag 过滤 buildQueue。
   *  4) Excel 题库导入：引入 SheetJS(xlsx) 后，把工作表读成对象数组，
   *     交给 Core.normalizeBank() 即可复用现有导入与校验流程。
   *  5) 错题导出：已实现 exportWrong()，可在此基础扩展为带用户作答痕迹的报表。
   * ================================================================= */

  var Extensions = {
    _hooks: {},
    on: function (name, fn) {
      (this._hooks[name] = this._hooks[name] || []).push(fn);
      return this;
    },
    emit: function (name, payload) {
      (this._hooks[name] || []).forEach(function (fn) {
        try { fn(payload); } catch (err) { console.warn('[extension]', name, err); }
      });
    }
  };

  /* 安卓壳的返回键：true = 已消费（关掉了浮层），false = 交给系统退出 */
  window.__androidBack = function () {
    if (el.search && !el.search.hidden) { closeSearch(); return true; }
    if (App.kwOpen) { closeKw(); return true; }
    if (el.sheet && !el.sheet.hidden) { closeSheet(); return true; }
    if (el.modal && !el.modal.hidden) { closeModal(); return true; }
    if (window.AndroidHost && window.AndroidHost.exit) { window.AndroidHost.exit(); return true; }
    return false;
  };

  window.QuizApp = {
    // 数据访问
    getBank: function () { return App.bank; },
    getState: function () { return App.data; },
    getCurrent: current,
    // 题库操作
    importQuestions: function (list, name) { return appendQuestions(C.normalizeBank(list).questions, name); },
    replaceBank: replaceBank,
    // 会话操作
    setMode: setMode,
    goTo: goTo,
    grade: function (selected) { return C.gradeQuestion(current(), selected); },
    // 扩展点
    Extensions: Extensions,
    core: C
  };

  /* ======================= 启动 ======================= */


  /* ======================= 知识图谱 ======================= */
  var MapState = { open: {}, scale: 1, tx: 0, ty: 0, built: false, focus: null };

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
    nodes.unshift({ kind: 'root', label: '题库知识结构', sub: '', x: PADX, y: rootY, w: rootW, h: rootH, data: null });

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
        MapState.focus = n.data.name;
        buildMap();
        focusMapNode(n.data.name);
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

  function init() {
    cacheDom();
    initGloss();
    loadAll();
    if (el.sampleHintClose) el.sampleHintClose.addEventListener('click', dismissSampleHint);
    App.session.mode = App.data.settings.mode || 'order';
    applyDisplay();
    buildQueue(false);
    bind();
    render();
    Extensions.emit('ready', { bank: App.bank });
    devAutotest();
  }

  /* 开发自测钩子（正常使用不受影响）：index.html#auto=right / #auto=wrong / #auto=kw / #auto=sheet */
  function devAutotest() {
    var m = /^#auto=(\w+)/.exec(location.hash || '');
    if (!m) return;
    var mode = m[1];
    setTimeout(function () {
      var q = current();
      if (!q) return;
      if (mode === 'kw') {
        var k = document.querySelector('.kw');
        if (k) k.click();
        return;
      }
      if (mode === 'sheet') {
        var btn = document.querySelector('[data-act="sheet"], #btnSheet, .btn-sheet');
        if (btn) btn.click();
        return;
      }
      var keys = (q.options || []).map(function (o) { return o.key; });
      var picks = mode === 'right'
        ? (q.answer || []).slice()
        : keys.filter(function (kk) { return (q.answer || []).indexOf(kk) < 0; });
      if (!picks.length) picks = keys.slice(0, 1);
      (q.type === 'multiple' ? picks : picks.slice(0, 1)).forEach(function (kk) { selectOption(kk); });
      submit();
    }, 250);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
