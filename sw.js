// sw.js: Markdownと画像ファイルのみをキャッシュする最小構成

const CACHE_NAME = 'konan-content-cache-v4';

self.addEventListener('install', (event) => {
    self.skipWaiting(); // 即座に最新のSWをアクティブ化
});

self.addEventListener('activate', (event) => {
    // 古いバージョンのキャッシュを全て破棄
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

    if (req.method !== 'GET') return;

    // キャッシュ対象: Markdown と 画像ファイル
    const isCacheable = url.pathname.match(/\.(md|png|jpg|jpeg|svg|gif|webp|avif)$/i);

    if (isCacheable) {
        // Stale-While-Revalidate (キャッシュを返しつつ、裏で最新版を取得してキャッシュ更新)
        event.respondWith(
            caches.match(req).then((cachedRes) => {
                const fetchPromise = fetch(req).then((networkRes) => {
                    if (networkRes.ok) {
                        caches.open(CACHE_NAME).then((cache) => cache.put(req, networkRes.clone()));
                    }
                    return networkRes;
                }); // nullを返さずPromiseをそのまま伝搬させる

                return cachedRes || fetchPromise.catch(() => caches.match(req));
            })
        );
        return;
    }

    // HTML, CSS, JS, JSON などはキャッシュせず常にネットワークから取得 (Network Only)
    event.respondWith(fetch(req).catch(() => caches.match(req)));
});
