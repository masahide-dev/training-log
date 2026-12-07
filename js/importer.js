// スプレッドシート（CSV/TSV）の読み込み
// 1行 = 1日。「日付, 種目, レップ設定, 重量(実回数), 種目, レップ設定, 重量, …」の形を想定。
// 例: 23,27,32(7),32(6)  → 括弧内は目標と違った実際の回数。括弧がなければ目標回数を達成とみなす。
import { normalizeWidth, nameKey, addDays, round2, fmtNum } from './util.js';

// ---------- CSV/TSV ----------
export function parseDelimited(text) {
  const delim = text.includes('\t') ? '\t' : ',';
  const rows = [];
  let row = [];
  let cell = '';
  let inQ = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else inQ = false;
      } else cell += c;
    } else if (c === '"' && cell.trim() === '') {
      inQ = true;
      cell = '';
    } else if (c === delim) {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

// ---------- 日付 ----------
export function parseDate(s) {
  const m = normalizeWidth(s).match(/(\d{4})\D+(\d{1,3})\D+(\d{1,3})/);
  if (!m) return null;
  const y = +m[1];
  const mo = +m[2];
  const d = +m[3];
  if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

// ---------- レップ設定 ----------
const TIMES = /[×xX*＊✖]/;

export function parseScheme(raw) {
  const s = normalizeWidth(raw || '').replace(/️/g, '').trim();
  if (!s) return null;
  const m = s.match(/(\d+)\s*[×xX*✖]\s*(\d+)/);
  if (/ピラミッド/.test(s)) {
    const reps = s.match(/(\d{1,2})\s*回/);
    return { type: 'pyramid', reps: Array(6).fill(reps ? +reps[1] : 12), raw: s };
  }
  if (m) {
    const a = +m[1];
    const b = +m[2];
    let sets = a;
    let reps = b;
    if (a > 6 && b <= 6) {
      sets = b;
      reps = a;
    }
    sets = Math.min(Math.max(sets, 1), 10);
    return { type: 'straight', reps: Array(sets).fill(reps), raw: s };
  }
  const list = s.match(/^\d+(\s*[,、]\s*\d+)+$/);
  if (list) {
    const reps = s.split(/[,、]/).map((x) => +x.trim());
    const same = reps.every((r) => r === reps[0]);
    return { type: same ? 'straight' : 'ascending', reps, raw: s };
  }
  if (/^\d+$/.test(s)) return { type: 'straight', reps: [+s], raw: s };
  return { type: 'custom', reps: [], raw: s };
}

// ---------- 重量と実回数 ----------
/** 「23,27,32(7),32(6))」→ [{w:23},{w:27},{w:32,r:7},{w:32,r:6}] と メモ文字列 */
export function parseResults(raw) {
  let s = normalizeWidth(raw || '')
    .replace(/、/g, ',')
    .replace(/\n/g, ' ')
    .trim();
  const memo = [];
  if (!s) return { tokens: [], memo: '', dotSplit: false };

  // 括弧を考慮して区切る（カンマ・空白・括弧の直後のピリオド）
  const pieces = [];
  let cur = '';
  let depth = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '(') depth++;
    if (c === ')') depth = Math.max(0, depth - 1);
    const sep = depth === 0 && (c === ',' || c === ' ' || (c === '.' && s[i - 1] === ')'));
    if (sep) {
      if (cur.trim()) pieces.push(cur.trim());
      cur = '';
    } else cur += c;
  }
  if (cur.trim()) pieces.push(cur.trim());

  // 「45.50.55」のようにピリオドで区切られたものを分割
  const expanded = [];
  let dotSplit = false;
  pieces.forEach((p) => {
    const m = p.match(/^(\d+(?:\.\d+){2,})(\(.*)?$/);
    if (m) {
      const parts = m[1].split('.');
      parts.forEach((x, k) => expanded.push(k === parts.length - 1 ? x + (m[2] || '') : x));
      dotSplit = true;
    } else expanded.push(p);
  });

  const tokens = [];
  expanded.forEach((p) => {
    const m = p.match(/^(\d+(?:\.\d+)?)(?:\(([^)]*)\)?)?\)*(.*)$/);
    if (!m) {
      memo.push(p.replace(/[()]/g, ''));
      return;
    }
    const t = { w: +m[1], raw: p };
    if (m[2] !== undefined) {
      const rm = m[2].trim().match(/^(\d+)\s*(.*)$/);
      if (rm) {
        t.r = +rm[1];
        if (rm[2]) memo.push(rm[2]);
      } else if (m[2].trim()) memo.push(m[2].trim());
    }
    const trail = (m[3] || '').replace(/[()]/g, '').trim();
    if (trail) memo.push(trail);
    tokens.push(t);
  });

  // 「51,4」「43,9」のように小数点をカンマで打ったものを結合（スミスのバー11.4kg由来）
  const merged = [];
  tokens.forEach((t) => {
    const prev = merged[merged.length - 1];
    const digit = /^\d(\(|$)/.test(t.raw);
    if (
      prev &&
      digit &&
      prev.r === undefined &&
      Number.isInteger(prev.w) &&
      prev.w >= 10 &&
      !/\./.test(prev.raw) &&
      ((t.w === 4 && [1, 6].includes(prev.w % 10)) || (t.w === 9 && [3, 8].includes(prev.w % 10)))
    ) {
      prev.w = round2(prev.w + t.w / 10);
      prev.raw += ',' + t.raw;
      if (t.r !== undefined) prev.r = t.r;
      prev.merged = true;
      return;
    }
    merged.push(t);
  });

  return { tokens: merged, memo: memo.join(' / '), dotSplit };
}

// ---------- 種目名 ----------
const isScheme = (s) => TIMES.test(s) || /^\d/.test(s);
const hasLetters = (s) => /[ぁ-んァ-ヶ一-龠々a-zA-Zー]/.test(s);
export const isNameCell = (raw) => {
  const s = normalizeWidth(raw || '').trim();
  return !!s && hasLetters(s) && !isScheme(s) && !/ピラミッド|ドロップ|セット/.test(s);
};

/** 「ペックフライ,イス4」「インクダンベルプレス(スミスの方が良いかも)」→ 名前とメモに分ける */
export function splitName(raw) {
  let s = normalizeWidth(raw || '').replace(/\s+/g, ' ').trim();
  const memo = [];
  s = s.replace(/\(([^)]*)\)/g, (_, inner) => {
    if (inner.trim()) memo.push(inner.trim());
    return '';
  });
  const comma = s.search(/[,、]/);
  if (comma > 0) {
    memo.push(s.slice(comma + 1).trim());
    s = s.slice(0, comma);
  }
  const place = s.match(/^(.*?)(場所\s*\d+|イス\s*\d+)$/);
  if (place && place[1]) {
    memo.push(place[2]);
    s = place[1];
  }
  return { name: s.trim(), memo: memo.filter(Boolean).join(' / ') };
}

/** 「レッグカール15*4 32,36,36」のように1セルに詰まったものを3セルに */
function expandCells(cells) {
  const out = [];
  cells.forEach((c) => {
    const s = normalizeWidth(c || '').trim();
    const m = s.match(/^([^\d×*✖]*?[ぁ-んァ-ヶ一-龠ー]+)\s*(\d+\s*[×xX*✖]\s*\d+)\s+(.+)$/);
    if (m) out.push(m[1], m[2], m[3]);
    else out.push(c);
  });
  return out;
}

const PART_RULES = [
  [/リア|デルト|ラテラル|ショルダー|フェイスプル|フロントレイズ|アップライト/, 'shoulder'],
  [/腹筋|アブ|クランチ|レッグレイズ|プランク/, 'abs'],
  [/バイセップ|カール(?!.*レッグ)|ハンマー/, 'biceps'],
  [/トライセップ|フレンチ|スカル|ディップス|プッシュダウン|キックバック/, 'triceps'],
  [/デッド|デット/, 'back'],
  [/レッグ|スクワット|ランジ|カーフ/, 'legs'],
  [/ロウ|ロー|ラット|懸垂|チンニング|シュラッグ|プルオーバー|プルダウン/, 'back'],
  [/ベンチ|チェスト|フライ|ペック|プレス|ディップ/, 'chest'],
];
const EQUIP_RULES = [
  [/スミス/, 'smith'],
  [/ダンベル/, 'dumbbell'],
  [/ケーブル|ロープ|プーリー|ラット|フェイスプル|プルダウン|プッシュダウン/, 'cable'],
  [/バーベル|ベンチプレス|デット|ベントオーバー/, 'barbell'],
  [/懸垂|チンニング/, 'assist'],
  [/腹筋|ディップス/, 'bodyweight'],
];
export const guessPart = (name) => {
  if (/レッグカール|レッグエクステンション|レッグプレス/.test(name)) return 'legs';
  return (PART_RULES.find(([re]) => re.test(name)) || [null, 'chest'])[1];
};
export const guessEquip = (name) => (EQUIP_RULES.find(([re]) => re.test(name)) || [null, 'machine'])[1];

/** 名前から既存種目を探す（名前・別名の正規化一致） */
export function matchExercise(name, exerciseList) {
  const key = nameKey(name);
  if (!key) return null;
  for (const ex of exerciseList) {
    if (nameKey(ex.name) === key) return ex.id;
    if ((ex.aliases || []).some((a) => nameKey(a) === key)) return ex.id;
  }
  return null;
}

// ---------- 全体 ----------
/**
 * @returns {{sessions: Array, names: Array<{name, count, exId}>}}
 * sessions[].entries[] = { name, rawName, scheme, rawScheme, rawResult, sets:[{w,r,target,inferred}], memo, warnings[] }
 */
export function parseSheet(text, exerciseList = []) {
  const rows = parseDelimited(text.replace(/^﻿/, ''));
  const sessions = [];
  let prevDate = null;

  rows.forEach((cellsRaw, rowIdx) => {
    const cells = expandCells(cellsRaw);
    const origDate = parseDate(cells[0] || '');
    if (!origDate) return; // 見出し行など
    let date = origDate;
    const warnings = [];
    if (prevDate && date < prevDate) {
      date = addDays(prevDate, 1);
      warnings.push(`日付が前の行より前（${cells[0].trim()}）→ ${date} と推定`);
    }
    prevDate = date;

    const entries = [];
    let i = 1;
    while (i < cells.length) {
      const cell = cells[i];
      if (!isNameCell(cell)) {
        i++;
        continue;
      }
      // 次の種目名セルまで最大2セルを取る
      const rest = [];
      let j = i + 1;
      while (j < cells.length && rest.length < 2 && !isNameCell(cells[j])) {
        rest.push(cells[j]);
        j++;
      }
      let rawScheme = '';
      let rawResult = '';
      if (rest.length === 2) [rawScheme, rawResult] = rest;
      else if (rest.length === 1) rawResult = rest[0];
      const entry = buildEntry(cell, rawScheme, rawResult);
      // 種目名だけで記録のないもの（予定だけ書いた日など）は除外
      if (entry.sets.length || entry.memo) entries.push(entry);
      i = j;
    }
    if (!entries.length) return;
    sessions.push({ key: `r${rowIdx}`, date, origDate, warnings, entries });
  });

  // 種目ごとの重量の中央値から極端な値を警告
  const byName = {};
  sessions.forEach((s) =>
    s.entries.forEach((e) => {
      (byName[e.name] ||= []).push(...e.sets.map((x) => x.w).filter((w) => w != null));
    }),
  );
  const median = (arr) => {
    const a = [...arr].sort((x, y) => x - y);
    return a.length ? a[Math.floor(a.length / 2)] : null;
  };
  sessions.forEach((s) =>
    s.entries.forEach((e) => {
      const med = median(byName[e.name] || []);
      e.sets.forEach((st, k) => {
        if (st.w != null && med && (st.w > med * 3 || st.w > 400)) {
          e.warnings.push(`${k + 1}セット目 ${fmtNum(st.w)}kg は打ち間違いの可能性`);
        }
      });
    }),
  );

  // 種目名一覧
  const counts = {};
  sessions.forEach((s) => s.entries.forEach((e) => (counts[e.name] = (counts[e.name] || 0) + 1)));
  const names = Object.entries(counts)
    .map(([name, count]) => ({ name, count, exId: matchExercise(name, exerciseList) }))
    .sort((a, b) => b.count - a.count);

  return { sessions, names };
}

function buildEntry(rawName, rawScheme, rawResult) {
  const { name, memo: nameMemo } = splitName(rawName);
  const scheme = parseScheme(rawScheme);
  const { tokens, memo: resMemo, dotSplit } = parseResults(rawResult);
  const warnings = [];
  const targets = scheme?.reps || [];
  const pyramid = scheme?.type === 'pyramid';
  const sets = [];
  tokens.forEach((t, k) => {
    // 設定セット数を超えて、前のセットより軽いもの → ドロップセットとみなす
    const prevW = sets.length ? sets[sets.length - 1].w : null;
    if (!pyramid && targets.length && k >= targets.length && prevW != null && t.w < prevW) {
      sets.push({ w: t.w, r: t.r !== undefined ? t.r : null, target: null, drop: true });
      return;
    }
    const target = targets.length ? targets[Math.min(k, targets.length - 1)] : null;
    const r = t.r !== undefined ? t.r : target;
    sets.push({ w: t.w, r, target, inferred: t.r === undefined });
  });
  const extra = sets.filter((x) => !x.drop).length;
  if (dotSplit) warnings.push('「45.50.55」のようなピリオド区切りを分けて読みました');
  if (tokens.some((t) => t.merged)) warnings.push('「51,4」のようなカンマを小数点として読みました');
  if (targets.length && extra > targets.length && !pyramid)
    warnings.push(`記録が${extra}セットあり、設定（${targets.length}セット）より多い。アップ（準備運動）のセットなら消してください`);
  if (rawResult.trim() && !tokens.length) warnings.push('重量を読み取れませんでした');
  if (!targets.length && tokens.length && tokens.every((t) => t.r === undefined))
    warnings.push('レップ設定がないため回数は空欄');
  return {
    name,
    rawName: String(rawName).trim(),
    scheme,
    rawScheme: String(rawScheme || '').trim(),
    rawResult: String(rawResult || '').trim(),
    sets,
    memo: [nameMemo, resMemo].filter(Boolean).join(' / '),
    warnings,
  };
}

// ---------- 確認画面での編集用：「60×8, 55×7」形式 ----------
// 先頭の D はドロップセット（例 D30×8）
export const setsToText = (sets) =>
  sets.map((s) => (s.drop ? 'D' : '') + (s.r != null ? `${fmtNum(s.w ?? '')}×${s.r}` : fmtNum(s.w ?? ''))).join(', ');

export function textToSets(text, targets = []) {
  return normalizeWidth(text || '')
    .split(/[,、\s]+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map((tok, k) => {
      const m = tok.match(/^([dDＤ])?(\d+(?:\.\d+)?)?\s*(?:[×xX*]\s*(\d+))?$/);
      if (!m) return null;
      const drop = !!m[1];
      const target = !drop && targets.length ? targets[Math.min(k, targets.length - 1)] : null;
      const set = { w: m[2] != null ? +m[2] : null, r: m[3] != null ? +m[3] : null, target };
      if (drop) set.drop = true;
      return set;
    })
    .filter(Boolean);
}
