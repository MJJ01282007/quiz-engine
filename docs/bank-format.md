# 题库格式

`bank_final.json` 就是一份普通 JSON，顶层三个键：

```json
{
  "name": "题库名称（显示在设置里）",
  "version": 1,
  "questions": [ ... ]
}
```

## 单题字段

```json
{
  "type": "single",
  "stem": "题干文本",
  "options": [
    {"key": "A", "text": "选项一"},
    {"key": "B", "text": "选项二"}
  ],
  "answer": ["A"],
  "analysis": "整题解析：思路 + 考点",
  "optionAnalysis": {
    "A": "这个选项为什么对",
    "B": "这个选项错在哪"
  },
  "keywords": ["关键词1", "关键词2"],
  "tags": [],
  "category": "所属章节",
  "difficulty": 0
}
```

| 字段 | 类型 | 说明 |
|---|---|---|
| `type` | string | `single` 单选 / `multiple` 多选 / `judge` 判断 |
| `stem` | string | 题干。可以含换行 `\n` |
| `options` | array | 选项，`key` 是 `A`–`H`；判断题固定 `A=正确`、`B=错误` |
| `answer` | array | **始终是数组**，单选也写 `["A"]`；判断题写 `["B"]` |
| `analysis` | string | 整题解析，会显示在「双层解析」的第一层 |
| `optionAnalysis` | object | 每个选项的独立解析，键要和 `options[].key` 对得上；缺的项不显示 |
| `keywords` | array | 会被自动加下划线并弹知识卡片 |
| `tags` | array | 自定义标签，暂时只做存储 |
| `category` | string | 章节/分类名，用于题型筛选和统计 |
| `difficulty` | number | `0` 不标；`1`–`3` 显示难度点 |

## 导入方式

界面右上角「导入」有三种：

1. **粘贴 Word 文本**：直接把老师在 Word 里的题目粘进去，引擎会按「1. 题干 / A. 选项 / 答案：」这类模式切分。识别不了的条目会列出来让你手改。
2. **导入 JSON**：选上面格式的文件；可选「追加到现有题库」或「整体替换」。
3. **下载 JSON 模板**：导出当前题库当模板，照着改最快。

## 最小可用题库

只要 `stem` + `options` + `answer` 三个字段，其余全可以省：

```json
{
  "name": "临时测试",
  "version": 1,
  "questions": [
    {
      "type": "single",
      "stem": "1+1=?",
      "options": [{"key": "A", "text": "2"}, {"key": "B", "text": "3"}],
      "answer": ["A"]
    }
  ]
}
```
