// スプレッドシート読込 → 種目名の対応づけ → 内容確認・修正 → 取り込み
import * as store from '../store.js';
import { parseSheet, setsToText, textToSets, guessPart, guessEquip } from '../importer.js';
import { advanceRotation } from '../logic.js';
import { EQUIP } from '../defaults.js';
import { esc, fmtDate, uid, nameKey } from '../util.js';
import { exerciseOptions, partOptions, equipOptions, toast, go } from '../ui.js';

let imp = null; // { sessions, names, map: {name: exId|'new'}, newDefs: {name:{part,equip}} }

function inferTemplate(entries, map) {
  let best = null;
  let bestScore = 0;
  store.templates().forEach((t) => {
    const ids = new Set(t.items.flatMap((it) => [it.exId, ...(it.alts || []).map((a) => a.exId)]));
    const score = entries.filter((e) => ids.has(map[e.name])).length;
    if (score > bestScore) {
      best = t.id;
      bestScore = score;
    }
  });
  return best;
}

function start(text) {
  const r = parseSheet(text, store.exercises());
  if (!r.sessions.length) {
    toast('日付のある行が見つかりませんでした。1列目が日付（例 2026/10/01）になっているか確認してください', 5000);
    return;
  }
  const map = {};
  const newDefs = {};
  r.names.forEach((n) => {
    map[n.name] = n.exId || 'new';
    newDefs[n.name] = { part: guessPart(n.name), equip: guessEquip(n.name) };
  });
  r.sessions.forEach((s) => {
    s.templateId = inferTemplate(s.entries, map);
    s.entries.forEach((e) => (e.text = setsToText(e.sets)));
  });
  imp = { ...r, map, newDefs };
}

function step1() {
  return `<section class="card">
    <h3>1. ファイルを選ぶ</h3>
    <p class="small">Googleスプレッドシートで <b>ファイル → ダウンロード → カンマ区切り形式（.csv）</b> を選び、保存したファイルを選んでください。
    1行が1日で、「日付・種目・レップ設定・重量」の順に並んでいる形に対応しています。重量の後ろの括弧（例 <code>32(7)</code>）は実際の回数として読みます。</p>
    <label class="btn primary file-btn">CSV / TSV ファイルを選ぶ<input type="file" accept=".csv,.tsv,.txt,text/csv,text/plain" data-action-change="file" hidden></label>
    <details><summary class="small">または、セルをコピーして貼り付け</summary>
      <textarea id="paste" rows="6" placeholder="スプレッドシートで範囲を選んでコピー → ここに貼り付け"></textarea>
      <button class="btn" data-action="parse-paste">読み込む</button>
    </details>
  </section>`;
}

function mappingSection() {
  const rows = imp.names
    .map((n) => {
      const v = imp.map[n.name];
      const def = imp.newDefs[n.name];
      return `<li class="map-row">
        <div><b>${esc(n.name)}</b> <span class="muted small">${n.count}日分</span></div>
        <select data-action-change="map" data-name="${esc(n.name)}">
          <option value="new" ${v === 'new' ? 'selected' : ''}>＋ 新しい種目として登録</option>
          <option value="skip" ${v === 'skip' ? 'selected' : ''}>取り込まない</option>
          ${exerciseOptions(v)}
        </select>
        ${
          v === 'new'
            ? `<div class="grid2"><select data-action-change="newpart" data-name="${esc(n.name)}">${partOptions(def.part)}</select>
               <select data-action-change="newequip" data-name="${esc(n.name)}">${equipOptions(def.equip)}</select></div>`
            : ''
        }
      </li>`;
    })
    .join('');
  return `<section class="card">
    <h3>2. 種目名の対応を確認</h3>
    <p class="small muted">同じ種目なのに名前が違うもの（例：シーテッドロウ → ローロー）は、既存の種目を選ぶと1つのグラフにまとまります。</p>
    <ul class="map-list">${rows}</ul>
  </section>`;
}

function sessionsSection() {
  const tplOpts = (sel) =>
    `<option value="">その他</option>` +
    store
      .templates()
      .map((t) => `<option value="${t.id}" ${t.id === sel ? 'selected' : ''}>${esc(t.name)}</option>`)
      .join('');
  const warnCount = imp.sessions.reduce((n, s) => n + s.warnings.length + s.entries.reduce((m, e) => m + e.warnings.length, 0), 0);
  const cards = imp.sessions
    .map((s, si) => {
      const ents = s.entries
        .map((e, ei) => {
          const mapped = imp.map[e.name];
          const skip = mapped === 'skip';
          return `<div class="imp-entry ${skip ? 'skip' : ''} ${e.warnings.length ? 'warn' : ''}">
            <div class="row between"><b>${esc(e.name)}</b>
              <button class="x-btn" data-action="del-entry" data-s="${si}" data-e="${ei}" aria-label="この種目を除外">×</button></div>
            <div class="raw small">元：${esc(e.rawScheme)}｜${esc(e.rawResult) || '（空欄）'}</div>
            <label class="block small">重量×回数（カンマ区切り。先頭に D でドロップセット）<input type="text" data-iin="sets" data-s="${si}" data-e="${ei}" value="${esc(e.text)}"></label>
            <label class="block small">メモ<input type="text" data-iin="memo" data-s="${si}" data-e="${ei}" value="${esc(e.memo)}"></label>
            ${e.warnings.map((w) => `<div class="warn-msg">⚠ ${esc(w)}</div>`).join('')}
          </div>`;
        })
        .join('');
      return `<details class="card imp-sess" ${s.warnings.length || s.entries.some((e) => e.warnings.length) ? 'open' : ''}>
        <summary><b>${fmtDate(s.date, true)}</b> <span class="muted small">${s.entries.length}種目</span>
          ${s.warnings.length || s.entries.some((e) => e.warnings.length) ? '<span class="tag warn-tag">要確認</span>' : ''}</summary>
        ${s.warnings.map((w) => `<div class="warn-msg">⚠ ${esc(w)}</div>`).join('')}
        <div class="grid2">
          <label class="block small">日付<input type="date" data-iin="date" data-s="${si}" value="${s.date}"></label>
          <label class="block small">メニュー<select data-action-change="tpl" data-s="${si}">${tplOpts(s.templateId)}</select></label>
        </div>
        ${ents}
        <button class="btn tiny danger" data-action="del-sess" data-s="${si}">この日を取り込まない</button>
      </details>`;
    })
    .join('');
  return `<section class="card">
      <h3>3. 内容を確認・修正</h3>
      <p class="small">${imp.sessions.length}日分を読み取りました。${warnCount ? `<b class="warn-text">⚠ 要確認 ${warnCount}件</b>（自動で開いています）。` : ''}
      元のスプレッドシートと見比べて、違っていれば直してください。回数が書かれていないセットは目標回数を達成したものとして入れています。</p>
    </section>
    ${cards}
    <div class="finish-bar"><button class="btn ghost" data-action="cancel">やめる</button>
    <button class="btn primary big" data-action="commit">${imp.sessions.length}日分を取り込む</button></div>`;
}

export function render() {
  return `<header class="page-head"><a class="back" href="#/settings">‹ 設定</a><h1>スプレッドシート読込</h1></header>
    ${imp ? mappingSection() + sessionsSection() : step1()}`;
}

export function onInput(el) {
  const s = imp?.sessions[+el.dataset.s];
  if (!s) return;
  const f = el.dataset.iin;
  if (f === 'date') s.date = el.value;
  else {
    const e = s.entries[+el.dataset.e];
    if (f === 'sets') e.text = el.value;
    if (f === 'memo') e.memo = el.value;
  }
}

function commit() {
  // 新しい種目を作成
  const exIdFor = {};
  const newEx = [];
  const touched = {};
  Object.entries(imp.map).forEach(([name, v]) => {
    if (v === 'skip') return;
    if (v === 'new') {
      const def = imp.newDefs[name];
      const ex = { id: uid('ex'), name, part: def.part, equip: def.equip, inc: EQUIP[def.equip].inc, cue: '', aliases: [] };
      newEx.push(ex);
      exIdFor[name] = ex.id;
    } else {
      exIdFor[name] = v;
      const ex = store.getExercise(v);
      // 名前が違えば別名として覚える（次回の読込で自動で対応）
      if (ex && nameKey(ex.name) !== nameKey(name) && !(ex.aliases || []).some((a) => nameKey(a) === nameKey(name))) {
        touched[v] ||= { ...ex, aliases: [...(ex.aliases || [])] };
        touched[v].aliases.push(name);
      }
    }
  });
  if (newEx.length) store.putMany('exercises', newEx);
  if (Object.keys(touched).length) store.putMany('exercises', Object.values(touched));

  const sessions = imp.sessions
    .map((s) => {
      const entries = s.entries
        .filter((e) => exIdFor[e.name])
        .map((e) => {
          const targets = e.scheme?.reps || [];
          const sets = textToSets(e.text, targets).map((x) => ({ ...x, done: true }));
          return { id: uid('en'), exId: exIdFor[e.name], type: e.scheme?.type === 'custom' ? 'custom' : e.scheme?.type || 'straight', memo: e.memo, sets };
        })
        .filter((e) => e.sets.length || e.memo);
      const tpl = s.templateId ? store.getTemplate(s.templateId) : null;
      return {
        // 同じ日付を再読込したときに重複しないよう、日付と行から決まるID
        id: `imp-${s.date}-${s.key}`,
        date: s.date,
        templateId: tpl?.id || null,
        name: tpl?.name || '記録',
        status: 'done',
        source: 'import',
        note: '',
        entries,
      };
    })
    .filter((s) => s.entries.length);
  store.putMany('sessions', sessions);

  // ローテーション：最後に取り込んだ日のメニューの次へ
  const last = [...sessions].sort((a, b) => b.date.localeCompare(a.date))[0];
  if (last?.templateId) advanceRotation(last.templateId, last.date);

  imp = null;
  toast(`${sessions.length}日分を取り込みました${newEx.length ? `（新しい種目 ${newEx.length}件）` : ''}`, 4000);
  go('#/');
}

export const actions = {
  'parse-paste': (_el, ctx) => {
    const t = document.getElementById('paste').value;
    if (!t.trim()) return toast('貼り付けてください');
    start(t);
    ctx.rerender();
  },
  'del-entry': (el, ctx) => {
    imp.sessions[+el.dataset.s].entries.splice(+el.dataset.e, 1);
    ctx.rerender();
  },
  'del-sess': (el, ctx) => {
    imp.sessions.splice(+el.dataset.s, 1);
    ctx.rerender();
  },
  cancel: (_el, ctx) => {
    if (!confirm('読み込みをやめますか？')) return;
    imp = null;
    ctx.rerender();
  },
  commit: () => {
    const bad = imp.sessions.filter((s) => !s.date);
    if (bad.length) return toast('日付が空の日があります');
    if (!confirm(`${imp.sessions.length}日分を取り込みます。よろしいですか？`)) return;
    commit();
  },
};

export const changeActions = {
  file: async (el, ctx) => {
    const f = el.files?.[0];
    if (!f) return;
    let text = await f.text();
    // Excel由来のShift_JIS対策：文字化けしていたら読み直す
    if (/�/.test(text)) {
      try {
        text = new TextDecoder('shift_jis').decode(await f.arrayBuffer());
      } catch {
        /* noop */
      }
    }
    start(text);
    ctx.rerender();
  },
  map: (el, ctx) => {
    imp.map[el.dataset.name] = el.value;
    imp.sessions.forEach((s) => {
      if (!s.tplManual) s.templateId = inferTemplate(s.entries, imp.map);
    });
    ctx.rerender();
  },
  newpart: (el) => (imp.newDefs[el.dataset.name].part = el.value),
  newequip: (el) => (imp.newDefs[el.dataset.name].equip = el.value),
  tpl: (el) => {
    const s = imp.sessions[+el.dataset.s];
    s.templateId = el.value || null;
    s.tplManual = true;
  },
};

