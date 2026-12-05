// 起動・画面切り替え・イベントの振り分け
import * as store from './store.js';
import * as timer from './timer.js';
import * as home from './views/home.js';
import * as session from './views/session.js';
import * as hist from './views/history.js';
import * as exv from './views/exercises.js';
import * as settings from './views/settings.js';
import * as imp from './views/import.js';

// 画面定義：render / クリック操作 / 変更操作 / 入力
const routes = {
  '': { tab: 'home', render: home.render, actions: home.actions },
  session: { tab: 'home', render: session.render, actions: session.actions, change: session.changeActions, input: session.onInput },
  history: { tab: 'history', render: hist.render, actions: hist.actions },
  exercises: { tab: 'exercises', render: exv.renderList },
  exercise: { tab: 'exercises', render: exv.renderDetail },
  settings: { tab: 'settings', render: settings.render, actions: settings.actions, change: settings.changeActions },
  template: {
    tab: 'settings',
    render: settings.renderTemplate,
    actions: settings.templateActions,
    change: settings.templateChangeActions,
    input: settings.onTemplateInput,
  },
  'exercise-edit': {
    tab: 'settings',
    render: settings.renderExerciseEdit,
    actions: settings.exerciseActions,
    change: settings.exerciseChangeActions,
    input: settings.onExerciseInput,
  },
  import: { tab: 'settings', render: imp.render, actions: imp.actions, change: imp.changeActions, input: imp.onInput },
};

const view = document.getElementById('view');
let route = null;
let params = [];
let pendingRender = false;

function parseHash() {
  const parts = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
  const name = parts[0] || '';
  return { name: routes[name] ? name : '', params: parts.slice(1) };
}

const ctx = { rerender: () => render() };

function render({ scrollTop = false } = {}) {
  const { name, params: p } = parseHash();
  route = routes[name];
  params = p;
  const y = window.scrollY;
  try {
    view.innerHTML = route.render(params, ctx);
  } catch (e) {
    console.error(e);
    view.innerHTML = `<section class="card"><p>表示中にエラーが発生しました：${String(e.message || e)}</p><a href="#/">今日へ戻る</a></section>`;
  }
  document.querySelectorAll('.tabbar a').forEach((a) => a.classList.toggle('on', a.dataset.tab === route.tab));
  if (scrollTop) window.scrollTo(0, 0);
  else window.scrollTo(0, y);
  updateSyncBadge();
}

/** 入力中に再描画するとキーボードが閉じるので、入力欄からフォーカスが外れるまで待つ */
function requestRender() {
  const a = document.activeElement;
  if (a && view.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && a.type !== 'file') {
    pendingRender = true;
    return;
  }
  render();
}
view.addEventListener('focusout', () => {
  if (!pendingRender) return;
  setTimeout(() => {
    const a = document.activeElement;
    if (a && view.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return;
    pendingRender = false;
    render();
  }, 50);
});

view.addEventListener('click', (e) => {
  const el = e.target.closest('[data-action]');
  if (!el || !view.contains(el)) return;
  const fn = route?.actions?.[el.dataset.action];
  if (fn) {
    e.preventDefault();
    fn(el, ctx, e);
  }
});
view.addEventListener('change', (e) => {
  const el = e.target.closest('[data-action-change]');
  if (el) {
    const fn = route?.change?.[el.dataset.actionChange];
    if (fn) fn(el, ctx, e);
    return;
  }
  if (route?.input && e.target.matches('input,textarea')) route.input(e.target, ctx);
});
view.addEventListener('input', (e) => {
  if (e.target.closest('[data-action-change]')) return;
  if (route?.input && e.target.matches('input,textarea')) route.input(e.target, ctx);
});

// 数字入力欄はタップで全選択（重量を打ち直しやすく）
view.addEventListener('focusin', (e) => {
  if (e.target.matches('input[inputmode="decimal"], input[inputmode="numeric"]')) {
    setTimeout(() => e.target.select?.(), 0);
  }
});

function updateSyncBadge() {
  const b = document.getElementById('sync-badge');
  if (!b) return;
  b.className = `sync-badge st-${store.sync.status}`;
  b.title = store.sync.message;
}

window.addEventListener('hashchange', () => render({ scrollTop: true }));
store.onChange(() => {
  requestRender();
  updateSyncBadge();
});
document.addEventListener('pointerdown', timer.unlockAudio, { once: true });

// 記録中は画面を消さない（対応端末のみ）
let wakeLock = null;
async function keepAwake() {
  try {
    if (store.activeSession() && 'wakeLock' in navigator && !wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => (wakeLock = null));
    }
  } catch {
    /* noop */
  }
}
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && keepAwake());
document.addEventListener('click', keepAwake);

// 起動
store.load();
timer.mount(document.getElementById('timer'));
render({ scrollTop: true });
store.initRemote();

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('./sw.js').catch((e) => console.warn('SW登録失敗', e));
}
