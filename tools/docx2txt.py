# -*- coding: utf-8 -*-
"""
docx2txt.py —— 把 docx 题库里的题目文本抽取成纯文本，交给 js 端的
parseTextBank 统一解析，避免两套解析逻辑。

用法：
    python tools/docx2txt.py <输入目录或文件> <输出txt>

输出格式：每个 docx 前插入一行  ===FILE: 文件名===  作为分块标记。
"""
import os
import sys
import glob

try:
    import docx
except ImportError:
    sys.exit("需要 python-docx：pip install python-docx")


def extract(path):
    d = docx.Document(path)
    lines = []
    for p in d.paragraphs:
        t = p.text.replace("\u00a0", " ").rstrip()
        if t.strip():
            lines.append(t.strip())
    # 表格里的题也抓一下（部分题库用表格排版）
    for tb in d.tables:
        for row in tb.rows:
            cells = [c.text.strip() for c in row.cells if c.text.strip()]
            if cells:
                lines.append(" ".join(cells))
    return lines


def main():
    src = sys.argv[1] if len(sys.argv) > 1 else "."
    out = sys.argv[2] if len(sys.argv) > 2 else "bank_raw.txt"

    if os.path.isdir(src):
        files = sorted(glob.glob(os.path.join(src, "*.docx")))
    else:
        files = [src]

    all_lines = []
    for f in files:
        if os.path.basename(f).startswith("~$"):
            continue
        all_lines.append("===FILE: %s===" % os.path.splitext(os.path.basename(f))[0])
        all_lines.extend(extract(f))
        all_lines.append("")

    with open(out, "w", encoding="utf-8") as fh:
        fh.write("\n".join(all_lines))
    print("extracted %d files -> %s (%d lines)" % (len(files), out, len(all_lines)))


if __name__ == "__main__":
    main()
