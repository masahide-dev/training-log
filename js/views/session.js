// トレーニング記録画面（記録中・過去の記録の編集の両方）
import * as store from '../store.js';
import * as timer from '../timer.js';
import { makeEntry, swapEntry, finishSession } from '../logic.js';
import { lastPerformance } from '../progression.js';
import { schemeLabel } from '../defaults.js';
import { esc, fmtNum, fmtDate, toNum, debounce } from '../util.js';
import { exName, exerciseOptions, setsSummary, toast, go } from '../ui.js';

let current = null;
const saveSoon = debounce(() => current && store.put('sessions', current, { silent: true }), 600);

function entryCard(s, e, i) {
  const ex = store.getExercise(e.exId);
  const prev = lastPerformance(store.sessions(), e.exId, s.id, s.date);
  const cue = [e.note, ex?.cue].filter(Boolean).map(esc).join('<br>');
  const label = schemeLabel(e.type, e.sets.map((x) => x.target).filter((x) => x != null));
  const assist = ex?.equip === 'assist';

  let no = 0;
  const rows = e.sets
    .map(
      (st, k) => `<div class="set-row ${st.done ? 'done' : ''} ${st.drop ? 'drop' : ''}">
        <span class="set-no">${st.drop ? 'D' : ++no}</span>
        <label class="field w"><input type="text" inputmode="decimal" enterkeyhint="next" data-in="w" data-e="${i}" data-s="${k}" value="${fmtNum(st.w)}" placeholder="—" aria-label="${k + 1}セット目 重量"><span>${assist ? '補助' : 'kg'}</span></label>
        <span class="x">×</span>
        <label class="field r"><input type="text" inputmode="numeric" enterkeyhint="done" data-in="r" data-e="${i}" data-s="${k}" value="${st.r ?? ''}" placeholder="${st.drop ? '' : st.target ?? ''}" aria-label="${k + 1}セット目 回数"><span>回</span></label>
        <button class="check" data-action="done" data-e="${i}" data-s="${k}" aria-label="${k + 1}セット目 完了">✓</button>
      </div>`,
    )
    .join('');

  const alts = (e.alts || []).length
    ? `<div class="alts">${e.alts
        .map((a) => `<button class="btn tiny" data-action="swap" data-e="${i}" data-ex="${a.exId}">⇄ ${esc(exName(a.exId))}に変更</button>`)
        .join('')}</div>`
    : '';

  return `<section class="card ex-card" id="entry-${i}">
    <div class="ex-head">
      <div>
        <h3><a href="#/exercise/${e.exId}">${esc(exName(e.exId))}</a></h3>
        ${label ? `<span class="tag">${esc(label)}</span>` : ''}
      </div>
      <details class="menu">
        <summary aria-label="種目の操作">⋯</summary>
        <div class="menu-body">
          <button data-action="move" data-e="${i}" data-d="-1">↑ 上へ</button>
          <button data-action="move" data-e="${i}" data-d="1">↓ 下へ</button>
          <label>種目を変更<select data-action-change="change-ex" data-e="${i}"><option value="">選択…</option>${exerciseOptions()}</select></label>
          <button class="danger" data-action="remove-entry" data-e="${i}">この種目を削除</button>
        </div>
      </details>
    </div>
    ${cue ? `<div class="cue">${cue}</div>` : ''}
    ${
      prev
        ? `<div class="prev"><span class="muted">前回 ${fmtDate(prev.session.date)}</span> ${setsSummary(prev.entry.sets, { showTarget: true })}
           ${prev.entry.memo ? `<div class="prev-memo">📝 ${esc(prev.entry.memo)}</div>` : ''}</div>`
        : ''
    }
    ${e.hint && s.status === 'active' ? `<div class="hint tone-${e.tone || 'keep'}">${esc(e.hint)}</div>` : ''}
    ${alts}
    <div class="sets">${rows}</div>
    <div class="row gap">
      <button class="btn small" data-action="add-set" data-e="${i}">＋ セット</button>
      <button class="btn small" data-action="add-drop" data-e="${i}" title="重量を下げてすぐ続けるセット。提案の判定には使いません">＋ ドロップ</button>
      ${e.sets.length ? `<button class="btn small ghost" data-action="del-set" data-e="${i}">− セット</button>` : ''}
    </div>
    <textarea class="memo" rows="2" data-in="memo" data-e="${i}" placeholder="この種目のメモ（次回この種目で表示されます）">${esc(e.memo || '')}</textarea>
  </section>`;
}

export function render(params) {
  const s = store.getSession(params[0]);
  if (!s) return '<section class="card"><p>記録が見つかりません。</p><a href="#/">今日へ戻る</a></section>';
  current = s;
  const editing = s.status === 'done';
  const restSec = store.settings().restSec || 90;
  return `
    <header class="page-head">
      <div class="row between">
        <div>
          <div class="muted">${editing ? '記録を編集' : 'トレーニング中'}</div>
          <h1>${esc(s.name)}</h1>
        </div>
        <input type="date" class="date" data-in="date" value="${s.date}" aria-label="日付">
      </div>
      <div class="row gap wrap timers">
        <span class="muted small">休憩タイマー</span>
        ${[60, 90, 120, 180]
          .map((sec) => `<button class="btn tiny ${sec === restSec ? 'on' : ''}" data-action="timer" data-sec="${sec}">${sec}秒</button>`)
          .join('')}
      </div>
    </header>
    ${s.entries.map((e, i) => entryCard(s, e, i)).join('')}
    <section class="card">
      <label class="block">種目を追加
        <select data-action-change="add-entry"><option value="">選択…</option>${exerciseOptions()}</select>
      </label>
      <label class="block">今日全体のメモ
        <textarea rows="2" data-in="note" placeholder="体調・睡眠など">${esc(s.note || '')}</textarea>
      </label>
    </section>
    <div class="finish-bar">
      ${
        editing
          ? `<button class="btn danger" data-action="delete-session">この記録を削除</button>
             <button class="btn primary" data-action="close">保存して戻る</button>`
          : `<button class="btn ghost" data-action="discard">破棄</button>
             <button class="btn primary big" data-action="finish">トレーニング完了</button>`
      }
    </div>`;
}

export function onInput(el) {
  const s = current;
  if (!s) return;
  const f = el.dataset.in;
  const e = s.entries[+el.dataset.e];
  if (f === 'w' || f === 'r') {
    const st = e.sets[+el.dataset.s];
    const v = toNum(el.value);
    st[f] = f === 'r' && v != null ? Math.round(v) : v;
  } else if (f === 'memo') e.memo = el.value;
  else if (f === 'note') s.note = el.value;
  else if (f === 'date' && el.value) s.date = el.value;
  saveSoon();
}

function commit(ctx) {
  store.put('sessions', current, { silent: true });
  ctx.rerender();
}

export const actions = {
  done: (el, ctx) => {
    const e = current.entries[+el.dataset.e];
    const st = e.sets[+el.dataset.s];
    st.done = !st.done;
    if (st.done) {
      if (st.r == null && st.target != null && !st.drop) st.r = st.target;
      if (st.w == null && +el.dataset.s > 0 && !st.drop) st.w = e.sets[+el.dataset.s - 1].w;
      timer.unlockAudio();
      // ドロップセットは休憩なしで続けるので、タイマーは次のセットが続くときだけ
      const next = e.sets[+el.dataset.s + 1];
      if (current.status === 'active' && !next?.drop) timer.start(store.settings().restSec || 90);
      else if (next?.drop) timer.stop();
    }
    commit(ctx);
  },
  'add-set': (el, ctx) => {
    const e = current.entries[+el.dataset.e];
    const last = [...e.sets].reverse().find((x) => !x.drop);
    e.sets.push({ w: last?.w ?? null, r: null, target: last?.target ?? null, done: false });
    commit(ctx);
  },
  'add-drop': (el, ctx) => {
    current.entries[+el.dataset.e].sets.push({ w: null, r: null, target: null, done: false, drop: true });
    commit(ctx);
  },
  'del-set': (el, ctx) => {
    current.entries[+el.dataset.e].sets.pop();
    commit(ctx);
  },
  move: (el, ctx) => {
    const i = +el.dataset.e;
    const j = i + Number(el.dataset.d);
    if (j < 0 || j >= current.entries.length) return;
    [current.entries[i], current.entries[j]] = [current.entries[j], current.entries[i]];
    commit(ctx);
  },
  'remove-entry': (el, ctx) => {
    if (!confirm('この種目を今日の記録から削除しますか？')) return;
    current.entries.splice(+el.dataset.e, 1);
    commit(ctx);
  },
  swap: (el, ctx) => {
    swapEntry(current, +el.dataset.e, el.dataset.ex);
    commit(ctx);
  },
  timer: (el) => {
    timer.unlockAudio();
    timer.start(Number(el.dataset.sec));
  },
  finish: () => {
    const done = current.entries.some((e) => e.sets.some((x) => x.w != null || x.r != null));
    if (!done && !confirm('記録が入っていません。このまま完了しますか？')) return;
    const prs = finishSession(current);
    timer.stop();
    if (prs.length)
      toast(`🎉 自己ベスト更新：${prs.map((p) => `${esc(p.ex.name)} ${fmtNum(p.t.w)}kg${p.t.r != null ? `×${p.t.r}` : ''}`).join('、')}`, 5000);
    else toast('お疲れさまでした！記録を保存しました');
    go('#/history');
  },
  discard: () => {
    if (!confirm('このトレーニングを破棄しますか？（記録は削除されます）')) return;
    store.remove('sessions', current.id);
    timer.stop();
    go('#/');
  },
  'delete-session': () => {
    if (!confirm('この日の記録を削除しますか？')) return;
    store.remove('sessions', current.id);
    go('#/history');
  },
  close: () => {
    store.put('sessions', current);
    toast('保存しました');
    history.length > 1 ? history.back() : go('#/history');
  },
};

export const changeActions = {
  'add-entry': (el, ctx) => {
    if (!el.value) return;
    // 前回この種目をやったときのセット数・目標回数を引き継ぐ
    const prev = lastPerformance(store.sessions(), el.value, current.id);
    const reps = prev ? prev.entry.sets.map((x) => x.target ?? x.r ?? 10) : [10, 10, 10, 10];
    current.entries.push(makeEntry(el.value, { type: prev?.entry.type || 'straight', reps }, current.id));
    commit(ctx);
    requestAnimationFrame(() => document.getElementById(`entry-${current.entries.length - 1}`)?.scrollIntoView({ behavior: 'smooth' }));
  },
  'change-ex': (el, ctx) => {
    if (!el.value) return;
    swapEntry(current, +el.dataset.e, el.value);
    commit(ctx);
  },
};
