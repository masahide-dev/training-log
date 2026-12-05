// セッション作成・完了などのアプリのルール
import * as store from './store.js';
import { uid, today } from './util.js';
import { lastPerformance, suggest, topSet, personalBest, isBetter } from './progression.js';
import { PARTS } from './defaults.js';

/** ローテーションの次のメニュー */
export function nextTemplate() {
  const st = store.settings();
  const rot = (st.rotation || []).filter((id) => store.getTemplate(id));
  if (!rot.length) return null;
  const idx = ((st.nextIndex || 0) % rot.length + rot.length) % rot.length;
  return { template: store.getTemplate(rot[idx]), index: idx, rotation: rot };
}

/** テンプレートの1種目からセッション用エントリーを作る（前回記録から重量を提案） */
export function makeEntry(exId, { type = 'straight', reps = [10, 10, 10, 10], note = '', alts = [] } = {}, excludeSessionId = null) {
  const ex = store.getExercise(exId);
  const prev = ex ? lastPerformance(store.sessions(), exId, excludeSessionId) : null;
  const sug = ex ? suggest(ex, prev?.entry, reps, type) : { weights: reps.map(() => null), message: '', tone: 'new' };
  return {
    id: uid('en'),
    exId,
    type,
    note,
    alts,
    memo: '',
    hint: sug.message,
    tone: sug.tone,
    prevSessionId: prev?.session.id || null,
    sets: reps.map((r, i) => ({ w: sug.weights[i] ?? null, r: null, target: r, done: false })),
  };
}

export function createSession(templateId = null, date = today()) {
  const tpl = templateId ? store.getTemplate(templateId) : null;
  const s = {
    id: uid('ss'),
    date,
    templateId: tpl?.id || null,
    name: tpl?.name || 'フリー',
    status: 'active',
    started_at: new Date().toISOString(),
    note: '',
    entries: [],
  };
  if (tpl) s.entries = tpl.items.map((it) => makeEntry(it.exId, it));
  store.put('sessions', s);
  return s;
}

/** 代替種目に入れ替え（または任意の種目に変更） */
export function swapEntry(session, entryIdx, newExId, reps = null, type = null) {
  const old = session.entries[entryIdx];
  const alt = (old.alts || []).find((a) => a.exId === newExId);
  // 元の種目を代替リストに残して、戻せるようにする
  const backAlts = [
    ...(old.alts || []).filter((a) => a.exId !== newExId),
    { exId: old.exId, reps: old.sets.map((s) => s.target), type: old.type },
  ];
  const nr = reps || alt?.reps || old.sets.map((s) => s.target);
  const ne = makeEntry(newExId, { type: type || alt?.type || old.type, reps: nr, note: old.note, alts: backAlts }, session.id);
  ne.memo = old.memo;
  session.entries[entryIdx] = ne;
}

export function sessionParts(s) {
  const set = new Set();
  (s.entries || []).forEach((e) => {
    const ex = store.getExercise(e.exId);
    if (ex && (e.sets || []).some((x) => x.w != null || x.r != null || x.done)) set.add(ex.part);
  });
  if (!set.size)
    (s.entries || []).forEach((e) => {
      const ex = store.getExercise(e.exId);
      if (ex) set.add(ex.part);
    });
  return Object.keys(PARTS).filter((p) => set.has(p));
}

/** 完了：ローテーションを進め、自己ベストを返す */
export function finishSession(s) {
  s.status = 'done';
  s.finished_at = new Date().toISOString();
  // ✓していない・回数も入れていないセット（提案重量が入っているだけ）は落とす
  s.entries.forEach((e) => {
    e.sets = e.sets.filter((x) => x.done || x.r != null);
  });
  s.entries = s.entries.filter((e) => e.sets.length || e.memo);

  const prs = [];
  s.entries.forEach((e) => {
    const ex = store.getExercise(e.exId);
    if (!ex) return;
    const t = topSet(e, ex.equip);
    const pb = personalBest(store.sessions(), e.exId, ex.equip, s.id);
    if (t && pb && isBetter(t, pb, ex.equip === 'assist')) prs.push({ ex, t, pb });
  });

  store.put('sessions', s);
  advanceRotation(s.templateId, s.date);
  return prs;
}

/** 実施したメニューの次へローテーションを進める（最新の日付の記録のときだけ） */
export function advanceRotation(templateId, date) {
  const st = { ...store.settings() };
  const rot = st.rotation || [];
  const idx = rot.indexOf(templateId);
  if (idx < 0) return;
  const newer = store.sessions().some((x) => x.status === 'done' && x.date > date);
  if (newer) return;
  st.nextIndex = (idx + 1) % rot.length;
  store.put('settings', st);
}
