// 画面共通の部品
import * as store from './store.js';
import { PARTS, EQUIP } from './defaults.js';
import { esc, fmtNum } from './util.js';

export const exName = (id) => store.getExercise(id)?.name || '（削除された種目）';

export const partChip = (p) =>
  PARTS[p] ? `<span class="chip" style="--c:${PARTS[p].color}">${PARTS[p].label}</span>` : '';

export const partDot = (p) => (PARTS[p] ? `<i class="dot" style="--c:${PARTS[p].color}" title="${PARTS[p].label}"></i>` : '');

export function templateParts(tpl) {
  const set = new Set();
  (tpl?.items || []).forEach((it) => {
    const ex = store.getExercise(it.exId);
    if (ex) set.add(ex.part);
  });
  return Object.keys(PARTS).filter((p) => set.has(p));
}

/** 部位ごとにグループ化した種目セレクト */
export function exerciseOptions(selected = '') {
  const byPart = {};
  store.exercises().forEach((e) => (byPart[e.part] ||= []).push(e));
  return Object.entries(PARTS)
    .filter(([p]) => byPart[p])
    .map(
      ([p, def]) =>
        `<optgroup label="${def.label}">${byPart[p]
          .map((e) => `<option value="${e.id}" ${e.id === selected ? 'selected' : ''}>${esc(e.name)}</option>`)
          .join('')}</optgroup>`,
    )
    .join('');
}

export function partOptions(selected) {
  return Object.entries(PARTS)
    .map(([k, v]) => `<option value="${k}" ${k === selected ? 'selected' : ''}>${v.label}</option>`)
    .join('');
}
export function equipOptions(selected) {
  return Object.entries(EQUIP)
    .map(([k, v]) => `<option value="${k}" ${k === selected ? 'selected' : ''}>${v.label}</option>`)
    .join('');
}

/** 「60×8 · 60×8 · 55×7」 */
export function setsSummary(sets, { showTarget = false } = {}) {
  return (sets || [])
    .filter((s) => s.w != null || s.r != null)
    .map((s) => {
      const miss = s.r != null && s.target != null && s.r < s.target;
      const over = s.r != null && s.target != null && s.r > s.target;
      const r = s.r != null ? `×${s.r}` : '';
      const cls = s.drop ? 'drop' : miss ? 'miss' : over ? 'over' : '';
      if (s.drop) return `<span class="set drop" title="ドロップセット">↓${fmtNum(s.w)}${r}</span>`;
      const tgt = showTarget && s.target != null && s.r !== s.target ? `<small>/${s.target}</small>` : '';
      return `<span class="set ${cls}">${fmtNum(s.w)}${r}${tgt}</span>`;
    })
    .join('<span class="sep">·</span>');
}

export function toast(msg, ms = 2500) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.innerHTML = msg;
  t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => (t.hidden = true), ms);
}

export const go = (hash) => {
  if (location.hash === hash) window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = hash;
};
