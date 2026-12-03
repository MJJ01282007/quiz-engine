/* 图鉴数据：默认留空。
   把自己的图片以 data URL 形式写进 figures.js 的 window.FIGURES，
   再按下面的结构往 window.ATLAS 里加条目即可：

   {
     id: 'my-figure',
     file: 'FIGURES 里的键名',
     title: '标题',
     what: '这张图讲什么',
     marks: [['标注', '说明']],
     zones: [['编号', '说明']],
     tip: '记忆要点'
   }

   window.ATLAS_FIGKEY 用于把题目标识映射到 FIGURES 的键，未配置时保持为空对象。 */

window.ATLAS = [];
window.ATLAS_FIGKEY = {};
