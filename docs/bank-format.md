# 题库格式

题库就是一个普通 JSON，顶层三个键：

```json
{
  "name": "题库名称（显示在设置里）",
  "version": 1,
  "questions": [ ... ]
}
```

导入时也可以直接给一个题目数组，引擎会当作 `questions` 处理。

## 单题字段

```json
{
  "id": "q1",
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
  "chapter": "所属章节",
  "difficulty": 0
}
```

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `id` | string | 否 | 唯一标识；缺省按顺序生成，重复 id 视为重复题被去重 |
| `type` | string | 否 | `single` 单选 / `multiple` 多选 / `judge` 判断，缺省按答案推断 |
| `stem` | string | 是 | 题干。可以含换行 `\n` |
| `options` | array | 是 | 选项，`key` 是 `A`–`H`；判断题固定 `A=正确`、`B=错误` |
| `answer` | array | 是 | **始终是数组**，单选也写 `["A"]`；判断题写 `["B"]` |
| `analysis` | string | 否 | 整题解析，显示在「双层解析」的第一层 |
| `optionAnalysis` | object | 否 | 每个选项的独立解析，键要和 `options[].key` 对得上；缺的项不显示 |
| `keywords` | array | 否 | 字符串数组，或 `{term, alias, definition, examPoint, pitfall, extra}` 对象数组；会被自动加下划线并弹知识卡片 |
| `tags` | array | 否 | 自定义标签，暂时只做存储 |
| `chapter` | string | 否 | 章节/分类名，用于章节筛选和统计。也接受 `category`、`章节`、`分类` |
| `difficulty` | number | 否 | `0` 不标；`1`–`3` 显示难度点 |

## 导入方式

界面右上角「⋯」→「导入题库」，有四种：

1. **粘贴 Word 文本**：把题目文本直接粘进去，引擎按「1. 题干 / A. 选项 / 答案：」这类模式切分。识别不了的条目会列出来。
2. **导入 JSON**：选上面格式的文件；可选「追加到现有题库」或「整体替换」。
3. **下载 JSON 模板**：下载一份带 `id`、`keywords`、`chapter` 的示例，照着改最快。
4. **代码接口**：`QuizApp.replaceBank(list, name)` 整体替换，`QuizApp.importQuestions(list, name)` 追加。

### Word 文本的识别规则

```
一、单选题
1．光合作用的主要产物是（　）。
A．氧气和有机物
B．二氧化碳和水
答案：A
[解析]：绿色植物利用光能……

二、多选题
1、下列属于主动回忆的做法有：
A 合上书复述
B 做自测题
C 反复抄写
答案：AB
```

- 题型小标题支持：单选题 / 单项选择题 / 多选题 / 多项选择题 / 不定项选择题 / 判断题 / 主观题
- 选项分隔符支持 `．` `.` `、` `)` `）` `:` `：` 或空格
- 答案行 `答案：` `正确答案：` 都认；判断题写 `对/错/√/×/正确/错误` 映射到 A/B
- 解析行 `[解析]：` `解析：` 都认
- 题型小标题之前的说明行会被丢弃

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
