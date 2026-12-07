// オフライン対応：自分のファイルは「ネット優先・失敗したらキャッシュ」、CDNは「キャッシュ優先」
const CACHE = 'training-log-v5';
const SHELL = [
  './', './index.html', './manifest.webmanifest', './css/app.css',
  './js/app.js', './js/store.js', './js/config.js', './js/defaults.js', './js/util.js', './js/ui.js',
  './js/logic.js', './js/progression.js', './js/importer.js', './js/chart.js', './js/timer.js',
  './js/views/home.js', './js/views/session.js', './js/views/history.js', './js/views/exercises.js',
  './js/views/settings.js', './js/views/import.js', './js/version.js',
  './icons/icon-192.png', './icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  // cache: 'reload' でブラウザのHTTPキャッシュを使わず、必ず最新のファイルを取りに行く
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === location.origin) {
    // GitHub Pagesは最大10分キャッシュするため、毎回サーバーに更新を確認する
    e.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match('./index.html'))),
    );
  } else if (url.hostname === 'cdn.jsdelivr.net') {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
            return res;
          }),
      ),
    );
  }
  // Supabase API などはそのまま通す
});
