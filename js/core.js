/* =========================================================================
 * core.js — 纯逻辑层（无 DOM 依赖，可在 Node 中单测）
 * 负责：题库规范化 / 文本题库解析 / 判题 / 关键词分词 / 洗牌
 * ========================================================================= */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.QCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var LETTERS = 'ABCDEFGHIJKLMNOP';

  /* ---------------- 基础工具 ---------------- */

  function escapeHtml(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // djb2 -> base36，用于生成稳定 id（同一题重复导入 id 不变，刷题记录不丢）
  function hash(str) {
    var h = 5381;
    for (var i = 0; i < str.length; i++) h = ((h << 5) + h + str.charCodeAt(i)) | 0;
    return (h >>> 0).toString(36);
  }

  function uniq(arr) {
    var seen = Object.create(null), out = [];
    for (var i = 0; i < arr.length; i++) {
      var v = arr[i];
      if (v == null || v === '') continue;
      if (seen[v]) continue;
      seen[v] = 1;
      out.push(v);
    }
    return out;
  }

  function pick(obj) {
    for (var i = 1; i < arguments.length; i++) {
      var k = arguments[i];
      if (obj && obj[k] !== undefined && obj[k] !== null && obj[k] !== '') return obj[k];
    }
    return undefined;
  }

  function asArray(v) {
    if (v == null) return [];
    return Array.isArray(v) ? v.slice() : [v];
  }

  /* ---------------- 题库规范化 ---------------- */

  /**
   * 把任意来源的一条数据规范化为标准题目对象
   * 兼容字段名：stem/题干/question/title；optionA/options.A/a
   * 返回 { ok:boolean, question?, reason? }
   */
  function normalizeQuestion(raw, index) {
    if (!raw || typeof raw !== 'object') return { ok: false, reason: '不是对象' };

    var stem = String(pick(raw, 'stem', '题干', 'question', 'title', 'content', 'body') || '').trim();
    if (!stem) return { ok: false, reason: '缺少题干' };

    // 选项：数组 [{key,text}] / {A:'...'} / {A:{text}} / optionA..optionH
    var optMap = {};
    var optsRaw = pick(raw, 'options', '选项', 'choices', 'opts');
    if (Array.isArray(optsRaw)) {
      optsRaw.forEach(function (o, i) {
        if (o == null) return;
        if (typeof o === 'string') {
          optMap[LETTERS[i]] = o;
        } else if (typeof o === 'object') {
          var k = String(pick(o, 'key', 'label', 'letter', 'id') || LETTERS[i]).toUpperCase().replace(/[^A-H]/g, '');
          optMap[k || LETTERS[i]] = String(pick(o, 'text', 'content', 'value', 'label') || '');
        }
      });
    } else if (optsRaw && typeof optsRaw === 'object') {
      Object.keys(optsRaw).forEach(function (k) {
        var kk = String(k).toUpperCase().replace(/[^A-H]/g, '');
        if (!kk) return;
        var v = optsRaw[k];
        optMap[kk] = typeof v === 'object' && v ? String(pick(v, 'text', 'content', 'value') || '') : String(v == null ? '' : v);
      });
    } else {
      LETTERS.split('').forEach(function (L) {
        var v = pick(raw, 'option' + L, 'option_' + L, L.toLowerCase(), L);
        if (v !== undefined) optMap[L] = String(v);
      });
    }

    var options = Object.keys(optMap)
      .sort()
      .filter(function (k) { return String(optMap[k]).trim() !== ''; })
      .map(function (k) { return { key: k, text: String(optMap[k]).trim() }; });

    // 答案
    var ansRaw = pick(raw, 'answer', '答案', 'correct', 'standardAnswer', 'key');
    var answer = [];
    if (Array.isArray(ansRaw)) {
      answer = ansRaw.map(function (x) { return String(x).trim().toUpperCase(); });
    } else if (ansRaw != null) {
      var s = String(ansRaw).toUpperCase();
      if (/^[A-H][A-H\s,、/]*$/.test(s)) {
        answer = s.replace(/[^A-H]/g, '').split('');
      } else {
        answer = [s];
      }
    }
    answer = uniq(answer);

    // 判断题自适应：答案为 对/错/√/× 时映射到「正确 / 错误」选项
    if (answer.length === 1) {
      var a0 = answer[0];
      var isTrue = /^(对|正确|是|√|T|TRUE|Y|YES)$/i.test(a0);
      var isFalse = /^(错|错误|否|×|X|F|FALSE|N|NO)$/i.test(a0);
      if (isTrue || isFalse) {
        if (options.length === 0) {
          options = [{ key: 'A', text: '正确' }, { key: 'B', text: '错误' }];
          answer = [isTrue ? 'A' : 'B'];
        } else {
          var wantKey = null;
          for (var oi = 0; oi < options.length; oi++) {
            var ot = String(options[oi].text == null ? '' : options[oi].text).trim();
            if (isTrue && /^(正确|对|是|√|T|TRUE)$/i.test(ot)) { wantKey = options[oi].key; break; }
            if (isFalse && /^(错误|错|否|×|F|FALSE)$/i.test(ot)) { wantKey = options[oi].key; break; }
          }
          if (wantKey) answer = [wantKey];
        }
      }
    }

    if (options.length < 2) return { ok: false, reason: '选项不足两个' };
    if (answer.length === 0) return { ok: false, reason: '缺少答案' };

    var keys = options.map(function (o) { return o.key; });
    answer = answer.filter(function (a) { return keys.indexOf(a) !== -1; });
    if (answer.length === 0) return { ok: false, reason: '答案不在选项范围内' };

    var type = String(pick(raw, 'type', '题型') || '').toLowerCase();
    if (!/^(single|multiple|judge)$/.test(type)) {
      if (answer.length > 1) type = 'multiple';
      else if (options.length === 2 && /^(正确|错误)$/.test(options[0].text) && /^(正确|错误)$/.test(options[1].text)) type = 'judge';
      else type = 'single';
    }
    // 答案个数与题型自洽：标为单选但答案多个 → 按多选处理
    if (type === 'single' && answer.length > 1) type = 'multiple';
    if (type === 'judge') type = 'single';

    // 选项解析
    var oaRaw = pick(raw, 'optionAnalysis', '选项解析', 'optionAnalysisMap', 'analysisPerOption');
    var optionAnalysis = {};
    if (oaRaw && typeof oaRaw === 'object' && !Array.isArray(oaRaw)) {
      Object.keys(oaRaw).forEach(function (k) {
        var kk = String(k).toUpperCase().replace(/[^A-H]/g, '');
        if (kk && String(oaRaw[k] || '').trim()) optionAnalysis[kk] = String(oaRaw[k]).trim();
      });
    } else if (Array.isArray(oaRaw)) {
      oaRaw.forEach(function (item, i) {
        if (item && typeof item === 'object') {
          var k = String(pick(item, 'key', 'letter', 'option') || LETTERS[i]).toUpperCase().replace(/[^A-H]/g, '');
          var t = String(pick(item, 'analysis', 'text', 'content', 'reason') || '').trim();
          if (k && t) optionAnalysis[k] = t;
        }
      });
    }

    // 关键词
    var kwRaw = pick(raw, 'keywords', '关键词', 'knowledgePoints', 'points');
    var keywords = [];
    asArray(kwRaw).forEach(function (k) {
      if (k == null) return;
      if (typeof k === 'string') {
        var t = k.trim();
        if (t) keywords.push({ term: t, definition: '', examPoint: '', pitfall: '', extra: '' });
      } else if (typeof k === 'object') {
        var term = String(pick(k, 'term', 'word', 'name', '关键词', 'title') || '').trim();
        if (!term) return;
        keywords.push({
          term: term,
          definition: String(pick(k, 'definition', '释义', 'desc', 'meaning') || '').trim(),
          examPoint: String(pick(k, 'examPoint', '考点', 'point') || '').trim(),
          pitfall: String(pick(k, 'pitfall', '易错点', 'trap', 'warning') || '').trim(),
          extra: String(pick(k, 'extra', '拓展', 'extension', 'more') || '').trim()
        });
      }
    });
    // 去重 + 长词优先（避免短词抢占长词）
    var seenTerm = {};
    keywords = keywords.filter(function (k) {
      if (seenTerm[k.term]) return false;
      seenTerm[k.term] = 1;
      return true;
    }).sort(function (a, b) { return b.term.length - a.term.length; });

    var id = String(pick(raw, 'id') || '').trim() ||
      'q' + hash(stem + '|' + options.map(function (o) { return o.key + o.text; }).join('|'));

    return {
      ok: true,
      question: {
        id: id,
        type: type,
        stem: stem,
        options: options,
        answer: answer,
        analysis: String(pick(raw, 'analysis', '解析', 'explain', 'explanation', '整题解析') || '').trim(),
        optionAnalysis: optionAnalysis,
        keywords: keywords,
        tags: asArray(pick(raw, 'tags', '标签')).map(String).filter(Boolean),
        category: String(pick(raw, 'category', '分类', 'chapter', '章节') || '').trim(),
        difficulty: Number(pick(raw, 'difficulty', '难度') || 0) || 0,
        _index: index
      }
    };
  }

  /**
   * 批量校验 + 去重
   */
  function normalizeBank(list) {
    var out = [], errors = [], seen = Object.create(null);
    asArray(list).forEach(function (raw, i) {
      var r = normalizeQuestion(raw, i);
      if (!r.ok) { errors.push('第 ' + (i + 1) + ' 条：' + r.reason); return; }
      if (seen[r.question.id]) return; // 同 id 视为重复题
      seen[r.question.id] = 1;
      out.push(r.question);
    });
    return { questions: out, errors: errors };
  }

  /* ---------------- 判题 ---------------- */

  function sameSet(a, b) {
    if (a.length !== b.length) return false;
    var s = {};
    a.forEach(function (x) { s[x] = 1; });
    return b.every(function (x) { return s[x] === 1; });
  }

  function gradeQuestion(q, selected) {
    var sel = uniq(asArray(selected).map(function (x) { return String(x).toUpperCase(); }));
    return {
      correct: sameSet(sel, q.answer),
      selected: sel,
      correctKeys: q.answer.slice()
    };
  }

  /* ---------------- 关键词分词 ---------------- */

  /**
   * 将文本按关键词切成片段：[{type:'text'|'kw', text, term?}]
   * 纯字符串处理，不含 HTML，渲染层自行转义
   */
  function tokenizeByKeywords(text, keywords) {
    var src = String(text == null ? '' : text);
    if (!src) return [];
    var map = {}; // 匹配串 -> 主 term
    (keywords || []).forEach(function (k) {
      var term = typeof k === 'string' ? k : k.term;
      if (!term || term.length < 2) return;
      map[term] = term;
      var alias = (k && k.alias) || [];
      alias.forEach(function (a) {
        if (a && a.length >= 2 && !map[a]) map[a] = term;
      });
    });
    var terms = Object.keys(map).sort(function (a, b) { return b.length - a.length; });
    if (!terms.length) return [{ type: 'text', text: src }];

    var out = [], buf = '', i = 0;
    while (i < src.length) {
      var hit = null;
      for (var j = 0; j < terms.length; j++) {
        if (src.substr(i, terms[j].length) === terms[j]) { hit = terms[j]; break; }
      }
      if (hit) {
        if (buf) { out.push({ type: 'text', text: buf }); buf = ''; }
        out.push({ type: 'kw', text: hit, term: map[hit] });
        i += hit.length;
      } else {
        buf += src[i];
        i++;
      }
    }
    if (buf) out.push({ type: 'text', text: buf });
    return out;
  }

  function renderKeywordHtml(text, keywords) {
    return tokenizeByKeywords(text, keywords).map(function (t) {
      if (t.type === 'kw') {
        return '<span class="kw" data-term="' + escapeHtml(t.term) + '" tabindex="0">' + escapeHtml(t.text) + '</span>';
      }
      return escapeHtml(t.text);
    }).join('');
  }

  /* ---------------- 洗牌 / 抽题 ---------------- */

  function shuffle(arr, rng) {
    var a = arr.slice();
    var r = typeof rng === 'function' ? rng : Math.random;
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(r() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  /* ---------------- 文本题库解析 ---------------- */

  var RE_SECTION = /^[一二三四五六七八九十]+\s*[、.．]\s*(单项选择题|单选题|多项选择题|多选题|不定项选择题|判断题|填空题|简答题|计算题|名词解释|问答题)/;
  var RE_INDEX = /^(\d+)\s*[．.、)）]\s*(.*)$/;
  var RE_OPTION = /^([A-H])(?:[．.、)）:：]|\s+)\s*(.*)$/;
  var RE_FILE = /^===\s*FILE\s*[:：]\s*(.*?)\s*===$/;
  var RE_ANSWER = /^(?:参考)?答案\s*[:：]?\s*(.+)$/;
  var RE_ANALYSIS_START = /^[\[【]\s*解\s*析\s*[\]】]\s*[:：]?\s*(.*)$/;
  var RE_ANALYSIS_PLAIN = /^解\s*析\s*[:：]\s*(.*)$/;
  var RE_OPT_ANALYSIS = /^[\[【]\s*(?:选项解析|分点解析|逐项解析)\s*[\]】]\s*[:：]?\s*(.*)$/;
  var RE_KEYWORDS = /^[\[【]?\s*关键词\s*[\]】]?\s*[:：]\s*(.+)$/;

  /**
   * 解析纯文本题库（支持从 Word 直接复制的题目）
   * 返回 { questions, errors, skipped }
   */
  function parseTextBank(text) {
    var lines = String(text || '').replace(/\r/g, '').split('\n');
    var questions = [], errors = [], skipped = [];

    // 按 ===FILE: xxx=== 切块；无标记时整份当一块
    var blocks = [], fileName = '', buf = [];
    for (var i = 0; i < lines.length; i++) {
      var rawLine = lines[i].trim();
      var mf = rawLine.match(RE_FILE);
      if (mf) {
        blocks.push({ name: fileName, lines: buf });
        fileName = mf[1].replace(/\.docx?$/i, '');
        buf = [];
      } else {
        buf.push(lines[i]);
      }
    }
    blocks.push({ name: fileName, lines: buf });

    blocks.forEach(function (block) {
      var body = [];
      block.lines.forEach(function (s) {
        var t = s.replace(/\u00a0/g, ' ').trim();
        if (t) body.push(t);
      });
      if (!body.length) return;

      // 该块若含“一、单选题”这类题型标题，则标题之前的内容（导入说明/注意事项）全部丢弃
      var hasHead = false;
      for (var k = 0; k < body.length; k++) {
        if (RE_SECTION.test(body[k])) { hasHead = true; break; }
      }
      var started = !hasHead;
      var section = 'single';
      var cur = null, mode = 'stem', lastOptKey = null;

      function newQuestion() {
        return { stem: '', options: {}, answer: '', analysis: '', optionAnalysis: {}, keywords: [], type: section, category: block.name };
      }

      function flush() {
        if (!cur) return;
        var q = cur;
        cur = null;
        if (!q.stem.trim()) return;
        var payload = {
          type: q.type === 'multiple' ? 'multiple' : 'single',
          stem: q.stem.trim(),
          options: q.options,
          answer: q.answer,
          analysis: q.analysis.trim(),
          optionAnalysis: q.optionAnalysis,
          keywords: q.keywords,
          category: q.category || ''
        };
        var r = normalizeQuestion(payload, questions.length);
        if (r.ok) questions.push(r.question);
        else skipped.push(q.stem.slice(0, 24) + ' …(' + r.reason + ')');
      }

      for (var j = 0; j < body.length; j++) {
        var line = body[j];

        var mSec = line.match(RE_SECTION);
        if (mSec) {
          flush();
          lastOptKey = null;
          var name = mSec[1];
          if (/多选|不定项/.test(name)) section = 'multiple';
          else if (/判断/.test(name)) section = 'judge';
          else section = 'single';
          mode = 'stem';
          started = true;
          continue;
        }
        if (!started) continue;

        var mIdx = line.match(RE_INDEX);
        if (mIdx && !RE_OPTION.test(line) && !/^\d+[.．]\d/.test(line)) {
          flush();
          lastOptKey = null;
          cur = newQuestion();
          cur.stem = mIdx[2] || '';
          mode = 'stem';
          continue;
        }

        var mOpt = line.match(RE_OPTION);
        if (mOpt && cur && mode !== 'analysis') {
          lastOptKey = mOpt[1];
          cur.options[lastOptKey] = mOpt[2] || ('图 ' + lastOptKey);
          mode = 'option';
          continue;
        }

        var mAns = line.match(RE_ANSWER);
        if (mAns && cur && mode !== 'analysis' && mode !== 'optAnalysis') {
          cur.answer = mAns[1].trim();
          mode = 'answer';
          continue;
        }

        var mAna = line.match(RE_ANALYSIS_START) || line.match(RE_ANALYSIS_PLAIN);
        if (mAna && cur) {
          cur.analysis = mAna[1] || '';
          mode = 'analysis';
          continue;
        }

        var mOA = line.match(RE_OPT_ANALYSIS);
        if (mOA && cur) {
          var rest = mOA[1] || '';
          mode = 'optAnalysis';
          if (rest) {
            var mo = rest.match(RE_OPTION);
            if (mo) cur.optionAnalysis[mo[1]] = mo[2];
          }
          continue;
        }

        var mKw = line.match(RE_KEYWORDS);
        if (mKw && cur) {
          cur.keywords = mKw[1].split(/[、,，;；\s]+/).map(function (s) { return s.trim(); }).filter(Boolean);
          mode = 'keywords';
          continue;
        }

        // 续行
        if (!cur) continue;
        if (mode === 'analysis') {
          cur.analysis += (cur.analysis ? '\n' : '') + line;
        } else if (mode === 'optAnalysis') {
          var mo2 = line.match(RE_OPTION);
          if (mo2) cur.optionAnalysis[mo2[1]] = mo2[2];
          else if (Object.keys(cur.optionAnalysis).length) {
            var lastK = Object.keys(cur.optionAnalysis).pop();
            cur.optionAnalysis[lastK] += line;
          }
        } else if (mode === 'option' && lastOptKey) {
          cur.options[lastOptKey] += line;
        } else if (mode === 'stem') {
          cur.stem += line;
        }
      }
      flush();
    });

    return { questions: questions, errors: errors, skipped: skipped };
  }

  return {
    LETTERS: LETTERS,
    escapeHtml: escapeHtml,
    hash: hash,
    uniq: uniq,
    asArray: asArray,
    normalizeQuestion: normalizeQuestion,
    normalizeBank: normalizeBank,
    gradeQuestion: gradeQuestion,
    tokenizeByKeywords: tokenizeByKeywords,
    renderKeywordHtml: renderKeywordHtml,
    shuffle: shuffle,
    parseTextBank: parseTextBank
  };
});
