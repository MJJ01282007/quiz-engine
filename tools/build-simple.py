# -*- coding: utf-8 -*-
"""为每题生成一句「简记」：答案 + 最能说明问题的那一句。"""
import io, json, re, os

base = r"C:\Users\MENG\Documents\deepseek-harness\default-workspace\quiz"
src = os.path.join(base, "js", "bank-default.js")
s = io.open(src, encoding="utf-8").read()
bank = json.loads(s[s.index('{'):].rstrip().rstrip(';'))

def sents(t):
    t = t.replace("\n", "")
    parts = re.split(r"[。；;！!？?]", t)
    return [p.strip() for p in parts if len(p.strip()) >= 6]

def pick(q):
    ana = q.get("analysis") or ""
    ss = sents(ana)
    if not ss:
        return ana[:50]
    # 答案选项的文本，用来判断哪句最相关
    keys = q.get("answer") or []
    ans_text = ""
    for o in q.get("options", []):
        if o["key"] in keys:
            ans_text += o["text"]
    # 打分：含答案词 + 含定义动词 + 长度适中
    def score(sn):
        sc = 0
        if ans_text and any(w and w in sn for w in re.split(r"[、，,]", ans_text) if len(w) >= 2):
            sc += 3
        for w in ("是", "指", "表示", "称为", "属于", "由于", "因为", "所以", "应", "需"):
            if w in sn:
                sc += 1
        if 12 <= len(sn) <= 55:
            sc += 2
        return sc
    best = max(ss, key=score)
    best = best[:56] + ("…" if len(best) > 56 else "")
    return best

out = {}
for q in bank["questions"]:
    out[q["id"]] = pick(q)

txt = "/* 自动生成：每题一句话简记 */\nwindow.SIMPLE_ANA = " + \
      json.dumps(out, ensure_ascii=False, indent=0) + ";\n"
io.open(os.path.join(base, "js", "simple-ana.js"), "w", encoding="utf-8").write(txt)

print("生成", len(out), "条")
for i, (k, v) in enumerate(list(out.items())[:6]):
    print(" ", k, v)
