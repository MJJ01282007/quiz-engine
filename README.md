# quiz-engine · 通用题库引擎

一个能塞任意学科题库的纯前端刷题引擎：双击 `index.html` 就能用，不需要服务器、不需要账号，所有数据（进度、错题、收藏、设置）只存在你浏览器的 localStorage 里，不上传任何地方。

**题库不随仓库发布。** 仓库里只有 5 道示例题，用来演示界面；想看自己的内容，用自带的导入器把题库灌进去（Word 粘文本 / JSON 文件 / 一份 JSON 模板，见下文）。

![界面预览](docs/screenshot.png)

## 功能

| 能力 | 说明 |
|---|---|
| 题型 | 单选、多选、判断（判断题内部按 `A=正确 / B=错误` 处理） |
| 逐选项解析 | 每个选项单独一段解析，对错原因分别写；另有整题解析 |
| 关键词浮层 | 题干/选项里的术语自动加下划线，点开弹知识卡片（定义 / 考点 / 易错） |
| 错题本 | 答错自动收录，重做后答对可移出；支持「错题模式」专项刷 |
| 收藏 | 星标收藏，收藏模式单独刷 |
| 章节筛选 | 按 `chapter` 字段生成章节胶囊，配合题型筛选使用 |
| 题库导入 | Word 文本粘贴、JSON 文件导入（追加或替换）、JSON 模板下载 |
| 背题模式 | 直接给答案 + 解析常驻，适合考前过一遍 |
| 统计 | 正确率、今日答题数、章节正确率 |
| 搜索 | 全文搜索题干、选项、解析、关键词 |
| 显示设置 | 三档字号、夜间模式、答对自动跳下一题 |

键盘：`1`–`9` 选项、`Enter` 提交 / 下一题、`←` `→` 上/下一题。

## 快速开始

1. 下载仓库（`git clone` 或直接下载 zip 解压）。
2. 双击 `index.html`。`file://` 直接打开即可，不需要起服务。
3. 点右上角「⋯」→「导入题库」，选一种方式把题目灌进去。
4. 开始刷。进度自动存本地，关掉浏览器再打开还在。

想用本地服务器（可选，功能完全一样）：

```bash
python -m http.server 8000
# 然后浏览 http://127.0.0.1:8000/index.html
```

## 目录结构

```
index.html              单页入口，所有视图都在这一个文件里
css/style.css           样式（含夜间模式、响应式）
js/core.js              纯逻辑：判题、题库规范化、关键词分词、转义（被单元测试覆盖）
js/app.js               界面与交互层
js/bank-default.js      内置示例题库（5 题，可整份替换）
js/bank-demo.js         演示题库（3 题，导入器演示用）
js/glossary.js          内置术语词条
js/knowledge.js         由题目和词条生成的索引数据
js/figures.js           图鉴图片数据（空，自行填充 base64）
js/atlas.js             图谱数据（空，自行填充）
tests/core.test.js      单元测试（node --test）
tools/e2e.js            e2e 回归（Edge headless）
tools/e2e2.js           第二组 e2e 回归（夜间/字号/背题/自动跳转）
tools/build-knowledge.js 由 bank-default.js + glossary.js 重新生成 knowledge.js
docs/bank-format.md     题库字段完整说明
```

## 接自己的题库

### 1. JSON 格式

顶层两个键：`name` 和 `questions`（也可以直接给一个题目数组）。

```json
{
  "name": "题库名称",
  "version": 1,
  "questions": [
    {
      "id": "q1",
      "type": "single",
      "stem": "题干文本，可以带换行\n第二行",
      "options": [
        { "key": "A", "text": "选项一" },
        { "key": "B", "text": "选项二" },
        { "key": "C", "text": "选项三" },
        { "key": "D", "text": "选项四" }
      ],
      "answer": ["A"],
      "analysis": "整题解析：思路 + 考点",
      "optionAnalysis": {
        "A": "为什么对",
        "B": "错在哪",
        "C": "错在哪",
        "D": "错在哪"
      },
      "chapter": "第一章",
      "keywords": ["术语一", "术语二"]
    }
  ]
}
```

字段速查（完整版见 [docs/bank-format.md](docs/bank-format.md)）：

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `id` | string | 否 | 唯一标识；缺省按顺序生成 |
| `type` | string | 否 | `single` / `multiple` / `judge`，缺省按答案推断 |
| `stem` | string | 是 | 题干 |
| `options` | array | 是 | `{key, text}`，key 用 `A`–`H` |
| `answer` | array | 是 | **永远是数组**，单选也写 `["A"]` |
| `analysis` | string | 否 | 整题解析 |
| `optionAnalysis` | object | 否 | 逐选项解析，键与 `options[].key` 对应 |
| `chapter` | string | 否 | 章节名，用于筛选与统计（也接受 `category`） |
| `keywords` | array | 否 | 字符串或 `{term, alias, definition, examPoint, pitfall, extra}` 对象 |
| `tags` | array | 否 | 自定义标签 |
| `difficulty` | number | 否 | `0`–`3` |

### 2. Word 文本导入

把 Word 里的题目复制成纯文本，粘进导入框即可，识别规则：

```
一、单选题
1．题干文本（　）
A．选项一
B．选项二
答案：A
[解析]：解析文字

二、多选题
1、题干文本：
A 选项一
B 选项二
C 选项三
答案：AB
```

- 题型小标题认：单选题 / 单项选择题 / 多选题 / 多项选择题 / 不定项选择题 / 判断题 / 主观题
- 选项分隔符认 `．` `.` `、` `)` `）` `:` `：` 或空格
- 答案行 `答案：` / `正确答案：` 都认；判断题的 `对/错/√/×/正确/错误` 会映射到 `A/B`
- 解析行 `[解析]：` / `解析：` 都认
- 切不出来的条目会在导入结果里列出来，可以改完再导一次

### 3. 代码接口 `QuizApp.replaceBank()`

页面加载后 `window.QuizApp` 可用，控制台或自己的脚本里直接调用：

```js
// 整体替换题库（不清空已有进度；旧题目的进度按 id 保留）
QuizApp.replaceBank(questions, '题库名称');

// 追加题目到当前题库
QuizApp.importQuestions(questions, '题库名称');

// 其他常用
QuizApp.getBank();        // 当前题库对象 { name, source, questions }
QuizApp.getCurrent();     // 当前题目
QuizApp.getState();       // { progress, wrong, fav, settings, session }
```

`replaceBank` 接受数组，也接受 `{name, questions}` 对象。传进去的题目会先过 `QCore.normalizeQuestion()` 做字段规范化，所以最简只需要 `stem` + `options` + `answer`。

### 4. 换掉内置示例题库

- `js/bank-default.js`：改 `window.BUILTIN_BANK = { name, version, questions }`，等于换掉首屏题库。
- `js/glossary.js`：术语条目数组，字段 `term / alias / definition / examPoint / pitfall / extra`，换成自己学科的词即可。
- 改完 `bank-default.js` 后跑一次 `node tools/build-knowledge.js`，`js/knowledge.js` 会按章节重新生成。
- `js/figures.js`、`js/atlas.js` 默认是空的，需要图鉴/图谱时按文件内注释填数据。

## 测试

```bash
node --test tests/core.test.js     # 42 项单元测试（判题/规范化/分词/转义）
node tools/e2e.js                  # 20 项 e2e（作答/收藏/错题/随机/设置/重置）
node tools/e2e2.js                 # 17 项 e2e（结论条/背题/字号/夜间/自动跳转）
```

e2e 需要本机装有 Microsoft Edge，脚本用 `--headless=new` 跑真实页面。

## 扩展接口

```js
QuizApp.on('ready', fn)            // 题库加载完成
QuizApp.on('submit', fn)           // 提交作答
QuizApp.on('question', fn)         // 切题
QuizApp.getCurrent()               // 当前题
QuizApp.importQuestions(list, name) // 代码方式追加题目
QuizApp.replaceBank(list, name)       // 代码方式整体替换
```

## 数据与隐私

- localStorage 键名：`quizapp.data.v2`（进度/错题/收藏/设置）、`quizapp.bank.v3`（导入的题库）、`quizapp.userGloss.v1`（自定义词条）、`quizapp.hint.sample.v1`（示例提示条关闭状态）。
- 没有任何网络请求，没有埋点，没有账号体系。换浏览器或清缓存 = 数据清零，重要题库请自己留一份 JSON。

## 相关项目

同系列的独立小工具，每个都能单独用：

| 项目 | 干什么 |
| --- | --- |
| [quiz-core](https://github.com/MJJ01282007/quiz-core) | 题库引擎内核：校验/判分/解析拆分/关键词/统计 |

本项目的定位：题库刷题引擎：导入题库、判分、解析、错题本（纯前端）。

## License

MIT
