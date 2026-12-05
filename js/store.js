// データ層：端末(localStorage)に即保存し、Supabaseにログインしていれば同期する。
// 同期は「updated_at が新しい方を採用」する単純なルール。
import { DEFAULT_EXERCISES, DEFAULT_TEMPLATES, DEFAULT_SETTINGS } from './defaults.js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

const DATA_KEY = 'tl:data:v1';
const PENDING_KEY = 'tl:pending:v1';
const CFG_KEY = 'tl:supabase:v1';
const SUPABASE_CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';

export const KINDS = ['exercises', 'templates', 'sessions', 'settings'];
export const TABLES = {
  exercises: 'training_exercises',
  templates: 'training_templates',
  sessions: 'training_sessions',
  settings: 'training_settings',
};

const SEED_TIME = '2000-01-01T00:00:00.000Z';

export const db = { exercises: {}, templates: {}, sessions: {}, settings: {} };
let pending = new Set();
const listeners = new Set();

export const sync = { status: 'local', message: 'この端末にだけ保存中', user: null, lastSync: null };

export function onChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function emit() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch (e) {
      console.error(e);
    }
  });
}

function safeGet(key) {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function safeSet(key, val) {
  try {
    localStorage.setItem(key, val);
  } catch (e) {
    console.warn('localStorage 書き込み失敗', e);
  }
}

function persist() {
  safeSet(DATA_KEY, JSON.stringify(db));
  safeSet(PENDING_KEY, JSON.stringify([...pending]));
}

export function load() {
  const raw = safeGet(DATA_KEY);
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      KINDS.forEach((k) => (db[k] = parsed[k] || {}));
    } catch (e) {
      console.error('データ読込失敗', e);
    }
  }
  try {
    pending = new Set(JSON.parse(safeGet(PENDING_KEY) || '[]'));
  } catch {
    pending = new Set();
  }
  seedIfEmpty();
}

function seedIfEmpty() {
  let changed = false;
  if (!Object.keys(db.exercises).length) {
    DEFAULT_EXERCISES.forEach((e) => (db.exercises[e.id] = { ...e, updated_at: SEED_TIME }));
    changed = true;
  }
  if (!Object.keys(db.templates).length) {
    DEFAULT_TEMPLATES.forEach((t) => (db.templates[t.id] = structuredClone({ ...t, updated_at: SEED_TIME })));
    changed = true;
  }
  if (!db.settings.main) {
    db.settings.main = { ...DEFAULT_SETTINGS, updated_at: SEED_TIME };
    changed = true;
  }
  if (changed) persist();
}

// ---------- 読み出し ----------
const alive = (o) => o && !o.deleted;

export const getExercise = (id) => db.exercises[id];
export const exercises = () =>
  Object.values(db.exercises)
    .filter(alive)
    .sort((a, b) => a.name.localeCompare(b.name, 'ja'));
export const getTemplate = (id) => (alive(db.templates[id]) ? db.templates[id] : null);
export const templates = () => Object.values(db.templates).filter(alive);
export const settings = () => db.settings.main || { ...DEFAULT_SETTINGS };
export const getSession = (id) => (alive(db.sessions[id]) ? db.sessions[id] : null);

/** セッションを日付の新しい順で */
export const sessions = () =>
  Object.values(db.sessions)
    .filter(alive)
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.started_at || '').localeCompare(a.started_at || ''));

export const activeSession = () => sessions().find((s) => s.status === 'active') || null;

// ---------- 書き込み ----------
export function put(kind, obj, { silent = false } = {}) {
  obj.updated_at = new Date().toISOString();
  db[kind][obj.id] = obj;
  pending.add(`${kind}:${obj.id}`);
  persist();
  scheduleSync();
  if (!silent) emit();
  return obj;
}

export function putMany(kind, list) {
  const now = new Date().toISOString();
  list.forEach((obj) => {
    obj.updated_at = now;
    db[kind][obj.id] = obj;
    pending.add(`${kind}:${obj.id}`);
  });
  persist();
  scheduleSync();
  emit();
}

export function remove(kind, id) {
  const o = db[kind][id];
  if (!o) return;
  put(kind, { ...o, deleted: true });
}

export function exportJson() {
  return JSON.stringify({ app: 'training-log', version: 1, exported_at: new Date().toISOString(), data: db }, null, 2);
}

export function importJson(text) {
  const parsed = JSON.parse(text);
  const data = parsed.data || parsed;
  KINDS.forEach((k) => {
    Object.values(data[k] || {}).forEach((obj) => {
      const cur = db[k][obj.id];
      if (!cur || (obj.updated_at || '') > (cur.updated_at || '')) {
        db[k][obj.id] = obj;
        pending.add(`${k}:${obj.id}`);
      }
    });
  });
  persist();
  scheduleSync();
  emit();
}

// ---------- Supabase 同期 ----------
let sb = null;
let syncing = false;
let syncAgain = false;
let syncTimer = null;

/**
 * Supabaseの接続先URLを https://xxxx.supabase.co の形に揃える
 * - 後ろの /rest/v1/ などを取り除く
 * - ダッシュボードのURL（supabase.com/dashboard/project/xxxx）が貼られたらプロジェクトURLに直す
 */
export function normalizeSupabaseUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  const dash = s.match(/supabase\.com\/dashboard\/project\/([a-z0-9]+)/i);
  if (dash) return `https://${dash[1].toLowerCase()}.supabase.co`;
  try {
    return new URL(/^https?:\/\//.test(s) ? s : `https://${s}`).origin;
  } catch {
    return s;
  }
}

export function getRemoteConfig() {
  try {
    const saved = JSON.parse(safeGet(CFG_KEY) || 'null');
    if (saved && saved.url && saved.key) return { url: normalizeSupabaseUrl(saved.url), key: saved.key.trim() };
  } catch {
    /* noop */
  }
  return { url: normalizeSupabaseUrl(SUPABASE_URL), key: SUPABASE_ANON_KEY.trim() };
}

export function setRemoteConfig(url, key) {
  safeSet(CFG_KEY, JSON.stringify({ url: normalizeSupabaseUrl(url), key: key.trim() }));
}

export const remoteConfigured = () => {
  const c = getRemoteConfig();
  return !!(c.url && c.key);
};

function setStatus(status, message) {
  sync.status = status;
  sync.message = message;
  emit();
}

export async function initRemote() {
  if (!remoteConfigured()) {
    setStatus('local', 'この端末にだけ保存中（Supabase未設定）');
    return;
  }
  try {
    const { createClient } = await import(SUPABASE_CDN);
    const cfg = getRemoteConfig();
    sb = createClient(cfg.url, cfg.key, { auth: { persistSession: true, autoRefreshToken: true } });
    const { data } = await sb.auth.getSession();
    sync.user = data.session?.user || null;
    sb.auth.onAuthStateChange((_event, session) => {
      const was = sync.user?.id;
      sync.user = session?.user || null;
      if (sync.user && sync.user.id !== was) runSync();
      if (!sync.user) setStatus('signedout', 'ログインしていません（端末に保存中）');
    });
    if (sync.user) runSync();
    else setStatus('signedout', 'ログインしていません（端末に保存中）');
  } catch (e) {
    console.error(e);
    setStatus('error', 'Supabaseに接続できません（端末に保存中）');
  }
}

export async function signIn(email, password) {
  if (!sb) await initRemote();
  if (!sb) throw new Error('Supabaseが設定されていません');
  const { error } = await sb.auth.signInWithPassword({ email, password });
  if (error) throw error;
}

export async function signUp(email, password) {
  if (!sb) await initRemote();
  if (!sb) throw new Error('Supabaseが設定されていません');
  const { data, error } = await sb.auth.signUp({ email, password });
  if (error) throw error;
  return data;
}

export async function signOut() {
  if (sb) await sb.auth.signOut();
}

export function scheduleSync(ms = 1500) {
  if (!sb || !sync.user) return;
  clearTimeout(syncTimer);
  syncTimer = setTimeout(runSync, ms);
}

async function pullKind(kind) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb
      .from(TABLES[kind])
      .select('id,data,updated_at,deleted')
      .range(from, from + 999);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 1000) break;
  }
  return rows;
}

export async function runSync() {
  if (!sb || !sync.user) return;
  if (syncing) {
    syncAgain = true;
    return;
  }
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    setStatus('offline', 'オフライン（端末に保存中。電波が戻ると同期）');
    return;
  }
  syncing = true;
  setStatus('syncing', '同期中…');
  try {
    // 1) 取得してマージ
    let changed = false;
    for (const kind of KINDS) {
      const rows = await pullKind(kind);
      const remoteIds = new Set();
      for (const row of rows) {
        remoteIds.add(row.id);
        const local = db[kind][row.id];
        const remote = { ...row.data, id: row.id, updated_at: row.updated_at, deleted: row.deleted };
        if (!local || (remote.updated_at || '') > (local.updated_at || '')) {
          db[kind][row.id] = remote;
          pending.delete(`${kind}:${row.id}`);
          changed = true;
        }
      }
      // 端末にしかないデータ（初期メニューやログイン前の記録）はアップロード対象に
      Object.keys(db[kind]).forEach((id) => {
        if (!remoteIds.has(id)) pending.add(`${kind}:${id}`);
      });
    }
    // 2) 送信
    const byKind = {};
    pending.forEach((key) => {
      const i = key.indexOf(':');
      const kind = key.slice(0, i);
      const id = key.slice(i + 1);
      if (!db[kind]?.[id]) return pending.delete(key);
      (byKind[kind] ||= []).push(id);
    });
    for (const [kind, ids] of Object.entries(byKind)) {
      for (let i = 0; i < ids.length; i += 200) {
        const chunk = ids.slice(i, i + 200);
        const rows = chunk.map((id) => {
          const obj = db[kind][id];
          const row = {
            user_id: sync.user.id,
            id,
            data: obj,
            updated_at: obj.updated_at || new Date().toISOString(),
            deleted: !!obj.deleted,
          };
          if (kind === 'sessions') row.date = obj.date || null;
          return row;
        });
        const { error } = await sb.from(TABLES[kind]).upsert(rows, { onConflict: 'user_id,id' });
        if (error) throw error;
        chunk.forEach((id) => pending.delete(`${kind}:${id}`));
      }
    }
    persist();
    sync.lastSync = new Date();
    setStatus('synced', `同期済み（${sync.user.email}）`);
    if (changed) emit();
  } catch (e) {
    console.error(e);
    persist();
    setStatus('error', `同期エラー：${e.message || e}（端末には保存済み）`);
  } finally {
    syncing = false;
    if (syncAgain) {
      syncAgain = false;
      scheduleSync(500);
    }
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => scheduleSync(300));
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') scheduleSync(300);
  });
}
