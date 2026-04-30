
const CACHE_NAME = 'konan-cache-v1';

// アプリのコアファイル（App Shell）
const APP_SHELL = [
    './',
    './index.html',
    './style.css',
    './script.js',
    './manifest.json'
];

self.addEventListener('install', (event) => {
    self.skipWaiting(); // 即座に最新のSWをアクティブ化
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) => Promise.all(
            keys.map((key) => {
                if (key !== CACHE_NAME) return caches.delete(key);
            })
        )).then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const req = event.request;
    const url = new URL(req.url);

    // GETリクエスト以外はバイパス
    if (req.method !== 'GET') return;

    // JSON や Markdown などのデータリクエスト: Network First, fallback to Cache
    if (url.pathname.endsWith('.json') || url.pathname.endsWith('.md')) {
        event.respondWith(
            fetch(req).then((res) => {
                const clone = res.clone();
                caches.open(CACHE_NAME).then((cache) => cache.put(req, clone));
                return res;
            }).catch(() => caches.match(req))
        );
        return;
    }

    // 静的アセット (App Shell, 画像等): Stale-While-Revalidate
    event.respondWith(
        caches.match(req).then((cachedRes) => {
            const fetchPromise = fetch(req).then((networkRes) => {
                if (networkRes.ok) {
                    caches.open(CACHE_NAME).then((cache) => cache.put(req, networkRes.clone()));
                }
                return networkRes;
            }).catch(() => null); // オフライン時は何もしない

            return cachedRes || fetchPromise;
        })
    );
});
