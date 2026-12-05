// 今日：ローテーションから今日のメニューを表示して開始
import * as store from '../store.js';
import { nextTemplate, createSession } from '../logic.js';
import { lastPerformance, suggest } from '../progression.js';
import { schemeLabel } from '../defaults.js';
import { esc, fmtNum, fmtDate, today } from '../util.js';
import { exName, partChip, templateParts, go } from '../ui.js';

let chosen = null; // ユーザーが選び直したメニュー（null = ローテーション通り）

function previewItem(it) {
  const ex = store.getExercise(it.exId);
  if (!ex) return '';
  const prev = lastPerformance(store.sessions(), it.exId);
  const sug = suggest(ex, prev?.entry, it.reps, it.type);
  const w = sug.weights.filter((x) => x != null);
  const prevW = prev ? Math.max(...prev.entry.sets.map((s) => s.w ?? -Infinity)) : null;
  const topNow = w.length ? (ex.equip === 'assist' ? Math.min(...w) : Math.max(...w)) : null;
  const weightLine =
    topNow != null
      ? `<span class="w-now">${fmtNum(topNow)}kg</span>${
          sug.tone === 'up' && Number.isFinite(prevW) ? `<span class="up">↑ 前回 ${fmtNum(prevW)}kg</span>` : ''
        }`
      : '<span class="muted">重量未設定</span>';
  const memo = prev?.entry.memo ? `<div class="prev-memo">📝 ${esc(prev.entry.memo)}</div>` : '';
  return `<li class="pv">
    <div class="pv-head"><b>${esc(ex.name)}</b><span class="tag">${esc(schemeLabel(it.type, it.reps))}</span></div>
    <div class="pv-sub">${weightLine}</div>
    ${memo}
  </li>`;
}

export function render() {
  const active = store.activeSession();
  const nt = nextTemplate();
  const tpl = chosen ? store.getTemplate(chosen) : nt?.template;
  const hasHistory = store.sessions().some((s) => s.status === 'done');

  const activeCard = active
    ? `<section class="card active-card">
        <div class="muted">トレーニング中 · ${fmtDate(active.date)}</div>
        <h2>${esc(active.name)}</h2>
        <button class="btn primary block" data-action="resume" data-id="${active.id}">続きから記録する</button>
      </section>`
    : '';

  const rot = nt
    ? `<div class="rotation">${nt.rotation
        .map((id, i) => {
          const t = store.getTemplate(id);
          return `<button class="rot ${i === nt.index ? 'next' : ''}" data-action="pick" data-id="${id}">${esc(t.name)}</button>`;
        })
        .join('<span class="arrow">→</span>')}</div>`
    : '';

  const menu = tpl
    ? `<section class="card">
        <div class="row between">
          <div>
            <div class="muted">${chosen && chosen !== nt?.template.id ? '選び直したメニュー' : '今日のメニュー（ローテーション）'}</div>
            <h2>${esc(tpl.name)} ${templateParts(tpl).map(partChip).join('')}</h2>
          </div>
        </div>
        <ul class="preview">${tpl.items.map(previewItem).join('')}</ul>
        ${
          active
            ? '<p class="muted small">記録中のトレーニングを完了すると、新しく開始できます。</p>'
            : `<button class="btn primary block big" data-action="start" data-id="${tpl.id}">このメニューで開始</button>`
        }
        ${chosen ? '<button class="btn ghost block" data-action="reset-pick">ローテーション通りに戻す</button>' : ''}
      </section>`
    : '<section class="card"><p>メニューがありません。設定からメニューを作成してください。</p></section>';

  const others = `<details class="card">
      <summary>別のメニュー / フリーで記録</summary>
      <div class="stack">
        ${store
          .templates()
          .map((t) => `<button class="btn" data-action="pick" data-id="${t.id}">${esc(t.name)}</button>`)
          .join('')}
        <button class="btn" data-action="start-free" ${active ? 'disabled' : ''}>フリー（種目を自分で追加）</button>
      </div>
    </details>`;

  const onboarding = !hasHistory
    ? `<section class="card hint">
        <h3>はじめに</h3>
        <p>スプレッドシートの記録を読み込むと、前回の重量から今日の重量を提案できます。</p>
        <button class="btn" data-action="go" data-to="#/import">スプレッドシートを読み込む</button>
      </section>`
    : '';

  return `
    <header class="page-head"><h1>${fmtDate(today())}</h1>${rot}</header>
    ${activeCard}${onboarding}${menu}${others}`;
}

export const actions = {
  resume: (el) => go(`#/session/${el.dataset.id}`),
  start: (el) => {
    const s = createSession(el.dataset.id);
    chosen = null;
    go(`#/session/${s.id}`);
  },
  'start-free': () => {
    const s = createSession(null);
    go(`#/session/${s.id}`);
  },
  pick: (el, ctx) => {
    chosen = el.dataset.id;
    ctx.rerender();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  },
  'reset-pick': (_el, ctx) => {
    chosen = null;
    ctx.rerender();
  },
  go: (el) => go(el.dataset.to),
};
