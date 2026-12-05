// 設定：ローテーション・メニュー編集・種目編集・タイマー・同期・バックアップ
import * as store from '../store.js';
import { APP_VERSION } from '../version.js';
import { EQUIP, SET_TYPES, schemeLabel } from '../defaults.js';
import { esc, fmtNum, toNum, uid, debounce, normalizeWidth } from '../util.js';
import { exName, exerciseOptions, partOptions, equipOptions, templateParts, partChip, toast, go } from '../ui.js';

// ---------- 設定トップ ----------
export function render() {
  const st = store.settings();
  const rot = st.rotation || [];
  const tpls = store.templates();
  const cfg = store.getRemoteConfig();
  const s = store.sync;

  const rotation = rot
    .map((id, i) => {
      const t = store.getTemplate(id);
      if (!t) return '';
      return `<li class="rot-item ${i === (st.nextIndex || 0) % rot.length ? 'next' : ''}">
        <button class="rot-pick" data-action="set-next" data-i="${i}" title="次のメニューにする">${i + 1}. ${esc(t.name)} ${
          i === (st.nextIndex || 0) % rot.length ? '<span class="tag">次</span>' : ''
        }</button>
        <span class="row">
          <button class="btn tiny" data-action="rot-move" data-i="${i}" data-d="-1" aria-label="上へ">↑</button>
          <button class="btn tiny" data-action="rot-move" data-i="${i}" data-d="1" aria-label="下へ">↓</button>
          <button class="btn tiny" data-action="rot-del" data-i="${i}" aria-label="ローテーションから外す">✕</button>
        </span>
      </li>`;
    })
    .join('');

  const syncBox = !store.remoteConfigured()
    ? `<p class="small">Supabaseの「Project URL」と「anon public key」を入力すると、iPhoneとPCで同じデータを見られます。</p>
       <label class="block">Project URL<input type="url" id="sb-url" value="${esc(cfg.url)}" placeholder="https://xxxx.supabase.co" autocomplete="off"></label>
       <label class="block">anon public key<input type="text" id="sb-key" value="${esc(cfg.key)}" autocomplete="off"></label>
       <button class="btn" data-action="save-sb">保存して接続</button>`
    : s.user
      ? `<p><span class="status st-${s.status}">${esc(s.message)}</span></p>
         <div class="row gap"><button class="btn" data-action="sync-now">今すぐ同期</button>
         <button class="btn ghost" data-action="signout">ログアウト</button></div>`
      : `<p><span class="status st-${s.status}">${esc(s.message)}</span></p>
         <p class="muted small">接続先：${esc(cfg.url)}</p>
         <label class="block">メールアドレス<input type="email" id="sb-email" autocomplete="username"></label>
         <label class="block">パスワード<input type="password" id="sb-pass" autocomplete="current-password"></label>
         <div class="row gap"><button class="btn primary" data-action="signin">ログイン</button>
         <button class="btn" data-action="signup">新規登録</button></div>
         <details class="small"><summary>接続先を変更</summary>
           <label class="block">Project URL<input type="url" id="sb-url" value="${esc(cfg.url)}"></label>
           <label class="block">anon public key<input type="text" id="sb-key" value="${esc(cfg.key)}"></label>
           <button class="btn tiny" data-action="save-sb">保存</button></details>`;

  return `
    <header class="page-head"><h1>設定</h1></header>

    <section class="card">
      <h3>ローテーション</h3>
      <p class="muted small">トレーニングを完了すると次のメニューに進みます。名前をタップすると「次」を変更できます。</p>
      <ol class="rot-list">${rotation}</ol>
      <label class="block">ローテーションに追加
        <select data-action-change="rot-add"><option value="">選択…</option>${tpls
          .map((t) => `<option value="${t.id}">${esc(t.name)}</option>`)
          .join('')}</select></label>
    </section>

    <section class="card">
      <h3>メニュー（種目・セット・レップ）</h3>
      <ul class="link-list">${tpls
        .map(
          (t) => `<li><a href="#/template/${t.id}"><span>${esc(t.name)} ${templateParts(t).map(partChip).join('')}</span><span class="muted small">${t.items.length}種目 ›</span></a></li>`,
        )
        .join('')}</ul>
      <button class="btn" data-action="new-template">＋ 新しいメニュー</button>
    </section>

    <section class="card">
      <h3>種目</h3>
      <p class="muted small">部位・器具・提案時に上げる重量・フォームの注意点を編集できます。</p>
      <label class="block">種目を編集<select data-action-change="edit-ex"><option value="">選択…</option>${exerciseOptions()}</select></label>
      <button class="btn" data-action="new-ex">＋ 新しい種目</button>
    </section>

    <section class="card">
      <h3>休憩タイマー</h3>
      <label class="block">セット完了時に自動で開始する秒数
        <select data-action-change="rest">${[45, 60, 75, 90, 120, 150, 180, 240]
          .map((v) => `<option value="${v}" ${v === (st.restSec || 90) ? 'selected' : ''}>${v}秒</option>`)
          .join('')}</select></label>
    </section>

    <section class="card">
      <h3>データ同期（Supabase）</h3>
      ${syncBox}
    </section>

    <section class="card">
      <h3>データの読み込み・バックアップ</h3>
      <div class="stack">
        <button class="btn" data-action="go" data-to="#/import">スプレッドシート（CSV）を読み込む</button>
        <button class="btn" data-action="export">バックアップを保存（JSON）</button>
        <label class="btn file-btn">バックアップから復元<input type="file" accept=".json,application/json" data-action-change="restore" hidden></label>
      </div>
    </section>
    <p class="muted small center">バージョン ${APP_VERSION}</p>`;
}

const putSettings = (patch) => store.put('settings', { ...store.settings(), ...patch });

export const actions = {
  go: (el) => go(el.dataset.to),
  'set-next': (el) => putSettings({ nextIndex: +el.dataset.i }),
  'rot-move': (el) => {
    const rot = [...store.settings().rotation];
    const i = +el.dataset.i;
    const j = i + Number(el.dataset.d);
    if (j < 0 || j >= rot.length) return;
    [rot[i], rot[j]] = [rot[j], rot[i]];
    putSettings({ rotation: rot });
  },
  'rot-del': (el) => {
    const rot = [...store.settings().rotation];
    rot.splice(+el.dataset.i, 1);
    const st = store.settings();
    putSettings({ rotation: rot, nextIndex: Math.min(st.nextIndex || 0, Math.max(0, rot.length - 1)) });
  },
  'new-template': () => {
    const t = { id: uid('tpl'), name: '新しいメニュー', items: [] };
    store.put('templates', t);
    go(`#/template/${t.id}`);
  },
  'new-ex': () => {
    const e = { id: uid('ex'), name: '新しい種目', part: 'chest', equip: 'machine', inc: EQUIP.machine.inc, cue: '', aliases: [] };
    store.put('exercises', e);
    go(`#/exercise-edit/${e.id}`);
  },
  'save-sb': async () => {
    const url = document.getElementById('sb-url').value;
    const key = document.getElementById('sb-key').value;
    if (!url.trim() || !key.trim()) return toast('URLとキーを入力してください');
    store.setRemoteConfig(url, key);
    toast('保存しました。再読み込みします');
    setTimeout(() => location.reload(), 800);
  },
  signin: async () => {
    try {
      await store.signIn(document.getElementById('sb-email').value.trim(), document.getElementById('sb-pass').value);
      toast('ログインしました。同期します');
    } catch (e) {
      toast(`ログイン失敗：${esc(e.message)}`, 4000);
    }
  },
  signup: async () => {
    try {
      const r = await store.signUp(document.getElementById('sb-email').value.trim(), document.getElementById('sb-pass').value);
      toast(r.session ? '登録しました' : '確認メールを送りました。メールのリンクを開いてから、ここでログインしてください', 6000);
    } catch (e) {
      toast(`登録失敗：${esc(e.message)}`, 4000);
    }
  },
  signout: async () => {
    if (!confirm('ログアウトしますか？（この端末のデータは残ります）')) return;
    await store.signOut();
  },
  'sync-now': () => store.runSync(),
  export: () => {
    const blob = new Blob([store.exportJson()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `training-log-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 1000);
  },
};

export const changeActions = {
  'rot-add': (el) => {
    if (!el.value) return;
    putSettings({ rotation: [...(store.settings().rotation || []), el.value] });
  },
  'edit-ex': (el) => el.value && go(`#/exercise-edit/${el.value}`),
  rest: (el) => putSettings({ restSec: Number(el.value) }),
  restore: async (el) => {
    const f = el.files?.[0];
    if (!f) return;
    try {
      store.importJson(await f.text());
      toast('復元しました');
    } catch (e) {
      toast(`復元できませんでした：${esc(e.message)}`);
    }
  },
};

// ---------- メニュー（テンプレート）編集 ----------
let tplCur = null;
const saveTpl = debounce(() => tplCur && store.put('templates', tplCur, { silent: true }), 500);

const repsText = (reps) => {
  if (!reps?.length) return '';
  return reps.every((r) => r === reps[0]) ? `${reps.length}×${reps[0]}` : reps.join(',');
};
export function parseReps(text) {
  const s = normalizeWidth(text).trim();
  const m = s.match(/^(\d+)\s*[×xX*]\s*(\d+)$/);
  if (m) return Array(Math.min(+m[1], 12)).fill(+m[2]);
  const list = s.split(/[,、\s-]+/).map(Number).filter((n) => Number.isFinite(n) && n > 0);
  return list.length ? list : null;
}

export function renderTemplate(params) {
  const t = store.getTemplate(params[0]);
  if (!t) return '<section class="card"><p>メニューが見つかりません</p></section>';
  tplCur = t;
  const items = t.items
    .map(
      (it, i) => `<section class="card tpl-item">
      <div class="row between"><b>${i + 1}. ${esc(exName(it.exId))}</b>
        <span class="row">
          <button class="btn tiny" data-action="it-move" data-i="${i}" data-d="-1" aria-label="上へ">↑</button>
          <button class="btn tiny" data-action="it-move" data-i="${i}" data-d="1" aria-label="下へ">↓</button>
          <button class="btn tiny danger" data-action="it-del" data-i="${i}" aria-label="削除">✕</button>
        </span></div>
      <label class="block">種目<select data-action-change="it-ex" data-i="${i}">${exerciseOptions(it.exId)}</select></label>
      <div class="grid2">
        <label class="block">セットの組み方<select data-action-change="it-type" data-i="${i}">${Object.entries(SET_TYPES)
          .map(([k, v]) => `<option value="${k}" ${k === it.type ? 'selected' : ''}>${v}</option>`)
          .join('')}</select></label>
        <label class="block">レップ（例 4×8 / 15,12,10,8）<input type="text" data-tin="reps" data-i="${i}" value="${esc(repsText(it.reps))}" inputmode="text"></label>
      </div>
      <div class="muted small">→ ${esc(schemeLabel(it.type, it.reps))}</div>
      <label class="block">この日のポイント（記録画面に表示）<input type="text" data-tin="note" data-i="${i}" value="${esc(it.note || '')}"></label>
      <div class="alts-edit">
        <span class="muted small">代替種目：</span>
        ${(it.alts || [])
          .map((a, k) => `<span class="tag">${esc(exName(a.exId))} <button class="x-btn" data-action="alt-del" data-i="${i}" data-k="${k}" aria-label="代替を削除">×</button></span>`)
          .join('') || '<span class="muted small">なし</span>'}
        <select class="small-select" data-action-change="alt-add" data-i="${i}"><option value="">＋代替を追加</option>${exerciseOptions()}</select>
      </div>
    </section>`,
    )
    .join('');
  return `
    <header class="page-head">
      <a class="back" href="#/settings">‹ 設定</a>
      <label class="block">メニュー名<input type="text" data-tin="name" value="${esc(t.name)}"></label>
    </header>
    ${items}
    <section class="card">
      <label class="block">種目を追加<select data-action-change="it-add"><option value="">選択…</option>${exerciseOptions()}</select></label>
    </section>
    <div class="row between pad">
      <button class="btn danger" data-action="tpl-del">このメニューを削除</button>
      <button class="btn primary" data-action="go" data-to="#/settings">完了</button>
    </div>`;
}

export function onTemplateInput(el) {
  const t = tplCur;
  if (!t) return;
  const f = el.dataset.tin;
  if (f === 'name') t.name = el.value;
  else {
    const it = t.items[+el.dataset.i];
    if (f === 'note') it.note = el.value;
    if (f === 'reps') {
      const r = parseReps(el.value);
      if (r) it.reps = r;
    }
  }
  saveTpl();
}

const tplCommit = () => store.put('templates', tplCur);

export const templateActions = {
  go: (el) => {
    store.put('templates', tplCur);
    go(el.dataset.to);
  },
  'it-move': (el) => {
    const i = +el.dataset.i;
    const j = i + Number(el.dataset.d);
    if (j < 0 || j >= tplCur.items.length) return;
    [tplCur.items[i], tplCur.items[j]] = [tplCur.items[j], tplCur.items[i]];
    tplCommit();
  },
  'it-del': (el) => {
    if (!confirm('この種目をメニューから外しますか？')) return;
    tplCur.items.splice(+el.dataset.i, 1);
    tplCommit();
  },
  'alt-del': (el) => {
    tplCur.items[+el.dataset.i].alts.splice(+el.dataset.k, 1);
    tplCommit();
  },
  'tpl-del': () => {
    if (!confirm(`「${tplCur.name}」を削除しますか？`)) return;
    const st = store.settings();
    const rot = (st.rotation || []).filter((id) => id !== tplCur.id);
    store.put('settings', { ...st, rotation: rot, nextIndex: Math.min(st.nextIndex || 0, Math.max(0, rot.length - 1)) });
    store.remove('templates', tplCur.id);
    go('#/settings');
  },
};

export const templateChangeActions = {
  'it-ex': (el) => {
    tplCur.items[+el.dataset.i].exId = el.value;
    tplCommit();
  },
  'it-type': (el) => {
    tplCur.items[+el.dataset.i].type = el.value;
    tplCommit();
  },
  'it-add': (el) => {
    if (!el.value) return;
    tplCur.items.push({ exId: el.value, type: 'straight', reps: [10, 10, 10, 10], note: '', alts: [] });
    tplCommit();
  },
  'alt-add': (el) => {
    if (!el.value) return;
    const it = tplCur.items[+el.dataset.i];
    (it.alts ||= []).push({ exId: el.value, reps: [...it.reps], type: it.type });
    tplCommit();
  },
};

// ---------- 種目編集 ----------
let exCur = null;
const saveEx = debounce(() => exCur && store.put('exercises', exCur, { silent: true }), 500);

export function renderExerciseEdit(params) {
  const e = store.getExercise(params[0]);
  if (!e) return '<section class="card"><p>種目が見つかりません</p></section>';
  exCur = e;
  return `
    <header class="page-head"><a class="back" href="#/exercise/${e.id}">‹ ${esc(e.name)}</a><h1>種目を編集</h1></header>
    <section class="card">
      <label class="block">名前<input type="text" data-xin="name" value="${esc(e.name)}"></label>
      <div class="grid2">
        <label class="block">部位<select data-action-change="ex-part">${partOptions(e.part)}</select></label>
        <label class="block">器具<select data-action-change="ex-equip">${equipOptions(e.equip)}</select></label>
      </div>
      <label class="block">提案で1回に上げる重量（kg）<input type="text" inputmode="decimal" data-xin="inc" value="${fmtNum(e.inc)}"></label>
      <label class="block">フォームの注意点（毎回表示）<textarea rows="3" data-xin="cue">${esc(e.cue || '')}</textarea></label>
      <label class="block">別名（スプレッドシート読込時に同じ種目として扱う名前。カンマ区切り）<input type="text" data-xin="aliases" value="${esc((e.aliases || []).join(', '))}"></label>
    </section>
    <div class="row between pad">
      <button class="btn danger" data-action="ex-del">この種目を削除</button>
      <button class="btn primary" data-action="ex-done">完了</button>
    </div>`;
}

export function onExerciseInput(el) {
  const f = el.dataset.xin;
  if (f === 'inc') {
    const v = toNum(el.value);
    if (v != null) exCur.inc = v;
  } else if (f === 'aliases')
    exCur.aliases = el.value
      .split(/[,、]/)
      .map((s) => s.trim())
      .filter(Boolean);
  else exCur[f] = el.value;
  saveEx();
}

export const exerciseActions = {
  'ex-done': () => {
    store.put('exercises', exCur);
    history.length > 1 ? history.back() : go('#/settings');
  },
  'ex-del': () => {
    const used = store.templates().some((t) => t.items.some((it) => it.exId === exCur.id));
    if (!confirm(`「${exCur.name}」を削除しますか？${used ? '\n※メニューで使われています' : ''}\n（過去の記録は残ります）`)) return;
    store.remove('exercises', exCur.id);
    go('#/settings');
  },
};
export const exerciseChangeActions = {
  'ex-part': (el) => {
    exCur.part = el.value;
    store.put('exercises', exCur);
  },
  'ex-equip': (el) => {
    const oldDefault = EQUIP[exCur.equip]?.inc;
    exCur.equip = el.value;
    if (exCur.inc === oldDefault) exCur.inc = EQUIP[el.value].inc;
    store.put('exercises', exCur);
  },
};
