const fs = require('fs');
const p = 'css/style.css';
const css = `

/* =========================================================
 * 题型筛选 / 搜索面板 / 统计报告
 * ========================================================= */
.filters { display: flex; align-items: center; gap: 10px; margin: 0 0 12px; padding: 0 2px; }
.filters-label { font-size: 12px; color: var(--muted); flex: 0 0 auto; letter-spacing: .5px; }
.chips { display: flex; gap: 6px; flex-wrap: wrap; }
.chip {
  border: 1px solid var(--line); background: var(--card); color: var(--text-2);
  font-size: 12.5px; padding: 4px 13px; border-radius: 99px; font-family: inherit;
  transition: all .12s ease;
}
.chip:hover { border-color: #c3cee6; }
.chip.active { background: var(--brand); border-color: var(--brand); color: #fff; font-weight: 600; }
.chip .cnt { opacity: .7; margin-left: 4px; font-size: 11.5px; }

.search {
  position: fixed; inset: 0; z-index: 110; background: rgba(16, 24, 40, .42);
  display: flex; align-items: flex-start; justify-content: center; padding: 64px 16px 16px;
}
.search-panel {
  width: min(720px, 100%); max-height: 78vh; background: var(--card);
  border-radius: 16px; box-shadow: var(--shadow-lg);
  display: flex; flex-direction: column; overflow: hidden;
}
.search-head { display: flex; align-items: center; gap: 8px; padding: 12px 14px; border-bottom: 1px solid var(--line); }
#searchInput {
  flex: 1; border: 0; outline: 0; background: transparent;
  font-size: 16px; color: var(--text); font-family: inherit;
}
#searchInput::placeholder { color: var(--muted); }
.search-body { overflow: auto; padding: 12px 14px 18px; -webkit-overflow-scrolling: touch; }
.sr-group { font-size: 12px; color: var(--muted); margin: 12px 2px 8px; letter-spacing: .5px; }
.sr-term {
  padding: 10px 12px; border: 1px solid var(--line); border-radius: 12px;
  margin-bottom: 8px; cursor: pointer; transition: border-color .12s ease;
}
.sr-term:hover { border-color: #c3cee6; }
.sr-term b { color: var(--brand); font-size: 14px; }
.sr-term .sr-def { margin: 6px 0 0; font-size: 13.5px; color: var(--text-2); line-height: 1.7; }
.sr-term .sr-more { margin-top: 6px; font-size: 12.5px; color: var(--muted); }
.sr-term .sr-more i { font-style: normal; color: var(--warn); }
.sr-q { display: flex; gap: 10px; padding: 9px 10px; border-radius: 10px; cursor: pointer; align-items: baseline; }
.sr-q:hover { background: var(--brand-soft); }
.sr-q .n { color: var(--brand); font-size: 12px; flex: 0 0 auto; font-variant-numeric: tabular-nums; }
.sr-q .t { font-size: 13.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--text-2); }
.sr-empty { color: var(--muted); text-align: center; padding: 34px 0; font-size: 14px; }

.report { margin-top: 16px; font-size: 13px; color: var(--text-2); }
.report h5 { margin: 0 0 8px; font-size: 12px; color: var(--muted); font-weight: 600; letter-spacing: .5px; }
.rp-row { display: flex; justify-content: space-between; padding: 7px 0; border-bottom: 1px dashed var(--line); }
.rp-row:last-child { border-bottom: 0; }
.rp-row .rp-bar { flex: 1; margin: 0 12px; height: 5px; border-radius: 4px; background: var(--line); align-self: center; overflow: hidden; }
.rp-row .rp-bar i { display: block; height: 100%; background: var(--ok); }

@media (max-width: 860px) {
  .search { padding: 0; }
  .search-panel { width: 100%; height: 100%; max-height: none; border-radius: 0; }
  .filters { margin-bottom: 10px; }
  .chip { padding: 4px 11px; font-size: 12px; }
}
`;
fs.writeFileSync(p, fs.readFileSync(p, 'utf8') + css, 'utf8');
console.log('css appended');
