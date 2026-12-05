// インターバルタイマー。終了時刻を保存するので、アプリを閉じても残り時間は正しい。
const KEY = 'tl:timer:v1';
let state = load();
let tickId = null;
let audioCtx = null;
let el = null;

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || 'null');
  } catch {
    return null;
  }
}
function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* noop */
  }
}

export function unlockAudio() {
  try {
    audioCtx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch {
    /* noop */
  }
}

function beep() {
  try {
    unlockAudio();
    const t0 = audioCtx.currentTime;
    [0, 0.25, 0.5].forEach((d) => {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, t0 + d);
      g.gain.exponentialRampToValueAtTime(0.4, t0 + d + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + d + 0.18);
      o.connect(g).connect(audioCtx.destination);
      o.start(t0 + d);
      o.stop(t0 + d + 0.2);
    });
  } catch {
    /* noop */
  }
  if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
}

export function start(sec) {
  state = { endAt: Date.now() + sec * 1000, total: sec, fired: false };
  save();
  run();
}
export function adjust(sec) {
  if (!state) return;
  state.endAt += sec * 1000;
  state.total = Math.max(1, state.total + sec);
  state.fired = false;
  save();
  render();
}
export function stop() {
  state = null;
  save();
  render();
}

const fmt = (ms) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

function render() {
  if (!el) return;
  if (!state) {
    el.hidden = true;
    document.body.classList.remove('has-timer');
    return;
  }
  const left = state.endAt - Date.now();
  if (left <= 0 && !state.fired) {
    state.fired = true;
    save();
    beep();
  }
  if (left < -60000) return stop();
  el.hidden = false;
  document.body.classList.add('has-timer');
  const ratio = Math.max(0, Math.min(1, left / (state.total * 1000)));
  el.classList.toggle('done', left <= 0);
  el.innerHTML = `
    <div class="timer-bar" style="--p:${ratio}"></div>
    <div class="timer-row">
      <span class="timer-label">${left <= 0 ? '休憩終了！' : '休憩'}</span>
      <span class="timer-time">${left <= 0 ? '0:00' : fmt(left)}</span>
      <button data-timer="-15">−15</button>
      <button data-timer="15">＋15</button>
      <button data-timer="stop" aria-label="タイマーを止める">✕</button>
    </div>`;
}

function run() {
  clearInterval(tickId);
  render();
  if (state) tickId = setInterval(render, 250);
}

export function mount(node) {
  el = node;
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-timer]');
    if (!b) return;
    const v = b.dataset.timer;
    if (v === 'stop') stop();
    else adjust(Number(v));
  });
  run();
}
