// 種目一覧と種目ごとの成長グラフ・メモ
import * as store from '../store.js';
import { history, topSet, isBetter } from '../progression.js';
import { PARTS, EQUIP } from '../defaults.js';
import { lineChart } from '../chart.js';
import { esc, fmtNum, fmtDate } from '../util.js';
import { setsSummary, partChip } from '../ui.js';

export function renderList() {
  const sess = store.sessions();
  const stats = {};
  sess.forEach((s) =>
    (s.entries || []).forEach((e) => {
      const st = (stats[e.exId] ||= { count: 0, last: null });
      st.count++;
      if (!st.last || s.date > st.last) st.last = s.date;
    }),
  );
  const byPart = {};
  store.exercises().forEach((e) => (byPart[e.part] ||= []).push(e));
  const groups = Object.entries(PARTS)
    .filter(([p]) => byPart[p])
    .map(([p, def]) => {
      const items = byPart[p]
        .sort((a, b) => (stats[b.id]?.last || '').localeCompare(stats[a.id]?.last || ''))
        .map((e) => {
          const st = stats[e.id];
          return `<li><a class="ex-row" href="#/exercise/${e.id}">
            <span>${esc(e.name)}</span>
            <span class="muted small">${st ? `${st.count}回 · ${fmtDate(st.last)}` : '記録なし'}</span>
          </a></li>`;
        })
        .join('');
      return `<section class="card"><h3>${partChip(p)} ${def.label}</h3><ul class="ex-list">${items}</ul></section>`;
    })
    .join('');
  return `<header class="page-head"><h1>種目</h1><p class="muted small">種目を選ぶと、最大重量の推移とメモを見られます</p></header>${groups}`;
}

export function renderDetail(params) {
  const ex = store.getExercise(params[0]);
  if (!ex) return '<section class="card"><p>種目が見つかりません</p></section>';
  const assist = ex.equip === 'assist';
  const hist = history(store.sessions(), ex.id).filter((h) => h.session.status === 'done' || h.entry.sets.some((x) => x.w != null));

  // 1日1点：その日の最大重量（アシストは最小）とその回数
  let best = null;
  const points = [];
  hist.forEach(({ session, entry }) => {
    const t = topSet(entry, ex.equip);
    if (!t) return;
    const pr = isBetter(t, best, assist);
    if (pr) best = { ...t, date: session.date };
    points.push({ date: session.date, y: t.w, label: t.r != null ? `${fmtNum(t.w)}×${t.r}` : `${fmtNum(t.w)}`, pr });
  });

  const first = points[0];
  const lastPt = points[points.length - 1];
  const growth =
    first && lastPt && first !== lastPt
      ? (() => {
          const d = Math.round((lastPt.y - first.y) * 100) / 100;
          const good = assist ? d < 0 : d > 0;
          return `<span class="${good ? 'good' : d === 0 ? '' : 'bad'}">${d > 0 ? '+' : ''}${fmtNum(d)}kg</span>`;
        })()
      : '<span class="muted">—</span>';

  const memos = hist
    .filter((h) => h.entry.memo)
    .reverse()
    .map((h) => `<li><span class="muted small">${fmtDate(h.session.date, true)}</span><div>${esc(h.entry.memo)}</div></li>`)
    .join('');

  const rows = [...hist]
    .reverse()
    .map(
      (h) => `<li><a href="#/session/${h.session.id}" class="hist-row">
        <span class="muted small">${fmtDate(h.session.date)}</span>
        <span class="sets-inline">${setsSummary(h.entry.sets, { showTarget: true }) || '<span class="muted">—</span>'}</span>
      </a></li>`,
    )
    .join('');

  return `
    <header class="page-head">
      <a class="back" href="#/exercises">‹ 種目</a>
      <h1>${esc(ex.name)}</h1>
      <div class="row gap">${partChip(ex.part)}<span class="tag">${EQUIP[ex.equip]?.label || ''}</span>
      <a class="small" href="#/exercise-edit/${ex.id}">編集</a></div>
      ${ex.cue ? `<div class="cue">${esc(ex.cue)}</div>` : ''}
    </header>
    <section class="card stats">
      <div><div class="muted small">自己ベスト</div><b class="big-num">${best ? `${fmtNum(best.w)}kg${best.r != null ? `×${best.r}` : ''}` : '—'}</b><div class="muted small">${best ? fmtDate(best.date, true) : ''}</div></div>
      <div><div class="muted small">前回</div><b class="big-num">${lastPt ? `${lastPt.label}` : '—'}</b><div class="muted small">${lastPt ? fmtDate(lastPt.date) : ''}</div></div>
      <div><div class="muted small">伸び</div><b class="big-num">${growth}</b><div class="muted small">${first ? `${fmtDate(first.date)}比` : ''}</div></div>
    </section>
    <section class="card">
      <h3>最大重量の推移 ${assist ? '<span class="muted small">（アシスト：下に行くほど成長）</span>' : ''}</h3>
      ${lineChart(points, { unit: 'kg', invert: assist, color: PARTS[ex.part]?.color })}
      <p class="muted small">点の数字は「その日の最大重量×回数」。大きい点は自己ベスト更新日。</p>
    </section>
    <section class="card">
      <h3>メモ</h3>
      ${memos ? `<ul class="memo-list">${memos}</ul>` : '<p class="muted">メモはまだありません</p>'}
    </section>
    <section class="card">
      <h3>全記録</h3>
      ${rows ? `<ul class="hist-list">${rows}</ul>` : '<p class="muted">記録はまだありません</p>'}
    </section>`;
}
