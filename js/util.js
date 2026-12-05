// 共通ユーティリティ

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export const uid = (prefix = 'id') =>
  `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

const pad = (n) => String(n).padStart(2, '0');

/** ローカル日付を YYYY-MM-DD で返す */
export const ymd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

export const today = () => ymd(new Date());

export const parseYmd = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const addDays = (s, n) => {
  const d = parseYmd(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
};

const WD = ['日', '月', '火', '水', '木', '金', '土'];
export const fmtDate = (s, withYear = false) => {
  if (!s) return '';
  const d = parseYmd(s);
  const base = `${d.getMonth() + 1}/${d.getDate()}(${WD[d.getDay()]})`;
  return withYear ? `${d.getFullYear()}/${base}` : base;
};

/** 数値を表示用に（末尾の0を落とす） */
export const fmtNum = (n) => {
  if (n === null || n === undefined || n === '' || Number.isNaN(n)) return '';
  return String(Math.round(Number(n) * 100) / 100);
};

export const round2 = (n) => Math.round(n * 100) / 100;

export const toNum = (v) => {
  if (v === null || v === undefined) return null;
  const s = String(v).trim().replace(/[０-９．]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(',', '.');
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};

export const debounce = (fn, ms) => {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
};

/** 全角英数・記号を半角に */
export const normalizeWidth = (s) => String(s ?? '').normalize('NFKC');

/** 種目名のマッチング用キー */
export const nameKey = (s) =>
  normalizeWidth(s)
    .toLowerCase()
    .replace(/[\s・･\-ー＿_]/g, '')
    .replace(/[()（）]/g, '');
