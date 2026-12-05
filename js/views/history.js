// 履歴：カレンダー（鍛えた部位の色）と記録一覧
import * as store from '../store.js';
import { sessionParts } from '../logic.js';
import { PARTS } from '../defaults.js';
import { esc, fmtDate, ymd, today } from '../util.js';
import { partDot, partChip, exName, go } from '../ui.js';

let month = null; // Date (1日)
let selected = null;

function calendar(byDate) {
  const y = month.getFullYear();
  const m = month.getMonth();
  const first = new Date(y, m, 1);
  const days = new Date(y, m + 1, 0).getDate();
  const cells = [];
  for (let i = 0; i < first.getDay(); i++) cells.push('<div class="cal-cell empty"></div>');
  const t = today();
  for (let d = 1; d <= days; d++) {
    const key = ymd(new Date(y, m, d));
    const list = byDate[key] || [];
    const parts = [...new Set(list.flatMap(sessionParts))];
    cells.push(`<button class="cal-cell ${list.length ? 'has' : ''} ${key === t ? 'today' : ''} ${key === selected ? 'sel' : ''}" data-action="day" data-d="${key}">
      <span class="cal-d">${d}</span>
      <span class="cal-dots">${parts.map(partDot).join('')}</span>
    </button>`);
  }
  const count = Object.keys(byDate).filter((k) => k.startsWith(`${y}-${String(m + 1).padStart(2, '0')}`)).length;
  return `<section class="card">
    <div class="row between cal-nav">
      <button class="btn tiny" data-action="month" data-d="-1" aria-label="前の月">‹</button>
      <b>${y}年${m + 1}月 <span class="muted small">${count}日トレーニング</span></b>
      <button class="btn tiny" data-action="month" data-d="1" aria-label="次の月">›</button>
    </div>
    <div class="cal-grid">${['日', '月', '火', '水', '木', '金', '土'].map((w) => `<div class="cal-w">${w}</div>`).join('')}${cells.join('')}</div>
    <div class="legend">${Object.keys(PARTS).map((p) => `${partDot(p)}${PARTS[p].label}`).join(' ')}</div>
  </section>`;
}

function sessionRow(s) {
  const names = s.entries.map((e) => exName(e.exId)).slice(0, 4).join('、');
  return `<li><a class="sess-row" href="#/session/${s.id}">
    <div><b>${fmtDate(s.date)}</b> ${esc(s.name)} ${s.status === 'active' ? '<span class="tag live">記録中</span>' : ''}</div>
    <div class="row gap">${sessionParts(s).map(partChip).join('')}</div>
    <div class="muted small ellipsis">${esc(names)}${s.entries.length > 4 ? ` ほか${s.entries.length - 4}種目` : ''}</div>
  </a></li>`;
}

export function render() {
  if (!month) {
    const d = new Date();
    month = new Date(d.getFullYear(), d.getMonth(), 1);
  }
  const all = store.sessions();
  const byDate = {};
  all.forEach((s) => (byDate[s.date] ||= []).push(s));
  const list = selected ? byDate[selected] || [] : all.slice(0, 30);
  return `
    <header class="page-head"><h1>履歴</h1></header>
    ${calendar(byDate)}
    <section class="card">
      <div class="row between"><h3>${selected ? fmtDate(selected, true) : '最近の記録'}</h3>
      ${selected ? '<button class="btn tiny" data-action="clear">すべて表示</button>' : ''}</div>
      ${list.length ? `<ul class="sess-list">${list.map(sessionRow).join('')}</ul>` : '<p class="muted">記録はありません</p>'}
    </section>`;
}

export const actions = {
  month: (el, ctx) => {
    month = new Date(month.getFullYear(), month.getMonth() + Number(el.dataset.d), 1);
    selected = null;
    ctx.rerender();
  },
  day: (el, ctx) => {
    const list = store.sessions().filter((s) => s.date === el.dataset.d);
    if (list.length === 1) return go(`#/session/${list[0].id}`);
    selected = selected === el.dataset.d ? null : el.dataset.d;
    ctx.rerender();
  },
  clear: (_el, ctx) => {
    selected = null;
    ctx.rerender();
  },
};
