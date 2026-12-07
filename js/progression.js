// 前回の記録を探し、次回の重量を提案する（ダブルプログレッション）
import { round2, fmtNum } from './util.js';

/**
 * 指定種目の直近の記録を返す
 * @param {Array} sessionList 新しい順に並んだセッション
 */
export function lastPerformance(sessionList, exId, excludeSessionId = null, beforeDate = null) {
  for (const s of sessionList) {
    if (s.id === excludeSessionId) continue;
    if (beforeDate && s.date > beforeDate) continue;
    const entry = (s.entries || []).find((e) => e.exId === exId && (e.sets || []).some((st) => st.w != null || st.r != null));
    if (entry) return { session: s, entry };
  }
  return null;
}

/** 種目の全履歴（古い順） */
export function history(sessionList, exId) {
  const out = [];
  for (const s of sessionList) {
    (s.entries || []).forEach((e) => {
      if (e.exId === exId) out.push({ session: s, entry: e });
    });
  }
  return out.reverse();
}

/** 1回のセッションでの代表値：最大重量（アシストは最小）とその回数 */
export function topSet(entry, equip) {
  // 回数が分からない記録（読込データ）も重量としては数える
  const sets = (entry.sets || []).filter((s) => s.w != null && !s.drop && (s.r == null || s.r > 0));
  if (!sets.length) return null;
  const assist = equip === 'assist';
  const rr = (s) => s.r ?? 0;
  let best = sets[0];
  for (const s of sets) {
    if (assist ? s.w < best.w || (s.w === best.w && rr(s) > rr(best)) : s.w > best.w || (s.w === best.w && rr(s) > rr(best)))
      best = s;
  }
  return { w: best.w, r: best.r ?? null };
}

const isBetter = (a, b, assist) => {
  if (!b) return true;
  const ar = a.r ?? 0;
  const br = b.r ?? 0;
  if (assist) return a.w < b.w || (a.w === b.w && ar > br);
  return a.w > b.w || (a.w === b.w && ar > br);
};

/** 自己ベスト（最大重量×回数） */
export function personalBest(sessionList, exId, equip, excludeSessionId = null) {
  let best = null;
  for (const s of sessionList) {
    if (s.id === excludeSessionId) continue;
    (s.entries || []).forEach((e) => {
      if (e.exId !== exId) return;
      const t = topSet(e, equip);
      if (t && isBetter(t, best, equip === 'assist')) best = { ...t, date: s.date };
    });
  }
  return best;
}

export { isBetter };

/**
 * 次回の提案
 * @param {object} ex 種目
 * @param {object|null} prevEntry 前回のエントリー
 * @param {number[]} targets 今回の目標回数（セットごと）
 * @param {string} type straight | ascending | pyramid | custom
 * @returns {{weights:(number|null)[], message:string, tone:'up'|'keep'|'down'|'new'}}
 */
export function suggest(ex, prevEntry, targets, type = 'straight') {
  const n = targets.length;
  if (!prevEntry) {
    return { weights: Array(n).fill(null), message: '初回：フォームを確認しながら重量を決めよう', tone: 'new' };
  }
  const assist = ex.equip === 'assist';
  const dir = assist ? -1 : 1;
  const inc = Number(ex.inc) || 0;
  // ドロップセットは提案の判定に使わない
  const prev = (prevEntry.sets || []).filter((s) => s.w != null && !s.drop);
  if (!prev.length) {
    return { weights: Array(n).fill(null), message: '前回の重量の記録なし', tone: 'new' };
  }
  const pick = (i) => prev[Math.min(i, prev.length - 1)];
  const tgt = (i) => {
    const p = prev[i];
    return p && p.target != null ? p.target : targets[Math.min(i, n - 1)];
  };

  const hit = prev.slice(0, n).map((s, i) => s.r != null && s.r >= tgt(i));
  const shortSets = prev
    .slice(0, n)
    .map((s, i) => ({ i, diff: s.r == null ? 0 : s.r - tgt(i) }))
    .filter((x) => x.diff < 0);
  const roomy = prev.slice(0, n).some((s, i) => s.r != null && s.r >= tgt(i) + 3);
  const step = (w) => Math.max(0, round2(w + dir * inc));
  const incLabel = `${assist ? '−' : '+'}${fmtNum(inc)}kg`;

  const sameTarget = targets.every((t) => t === targets[0]);
  if (type === 'straight' && sameTarget) {
    const allHit = prev.length >= n && hit.every(Boolean);
    if (allHit && inc > 0) {
      return {
        weights: targets.map((_, i) => step(pick(i).w)),
        message: `全セット目標達成 → ${incLabel}${roomy ? '（余裕あり。2段階上げてもOK）' : ''}`,
        tone: 'up',
      };
    }
    const weights = targets.map((_, i) => pick(i).w);
    const first = shortSets.find((x) => x.i === 0);
    if (first && first.diff <= -3) {
      return {
        weights,
        message: `1セット目から${-first.diff}回不足 → 同じ重量でフォーム重視。続くなら一段下げる`,
        tone: 'down',
      };
    }
    const missed = shortSets.map((x) => `${x.i + 1}セット目 ${x.diff}回`).join('、');
    return {
      weights,
      message: missed ? `前回未達（${missed}）→ 同じ重量で回数を伸ばす` : '同じ重量で全セット目標回数を狙う',
      tone: 'keep',
    };
  }

  // ピラミッド：重さの並びを崩さないよう、全セット達成で全体を一段上げる
  if (type === 'pyramid') {
    const allHit = prev.length >= n && hit.every(Boolean);
    return allHit && inc > 0
      ? { weights: targets.map((_, i) => step(pick(i).w)), message: `全セット目標達成 → 全体を ${incLabel}`, tone: 'up' }
      : {
          weights: targets.map((_, i) => pick(i).w),
          message: shortSets.length
            ? `未達 ${shortSets.length}セット → 同じ重さの並びで全セット${targets[0]}回を狙う`
            : '同じ重さの並びで全セット目標回数を狙う',
          tone: 'keep',
        };
  }

  // アセンディング／カスタム：セットごとに判定
  const weights = targets.map((_, i) => {
    const p = pick(i);
    const ok = i < prev.length && hit[i];
    return ok && inc > 0 ? step(p.w) : p.w;
  });
  const ups = hit.filter(Boolean).length;
  let message;
  if (ups === 0) message = '前回はどのセットも目標未達 → 同じ重量で回数を伸ばす';
  else if (ups >= Math.min(n, prev.length)) message = `全セット目標達成 → 各セット ${incLabel}`;
  else message = `目標を達成したセットだけ ${incLabel}（${hit.map((h, i) => (h ? i + 1 : null)).filter(Boolean).join('・')}セット目）`;
  return { weights, message, tone: ups ? 'up' : 'keep' };
}
