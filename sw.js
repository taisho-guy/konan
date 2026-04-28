const CACHE_NAME = 'konan-cache-2026042801'; // レガシーファイル排除・再構成 // Cache version updated to force refresh
const ASSETS = [
    './',
    './index.html',
    './css/theme_variables.css',
    './css/base_layout.css',
    './css/components.css',
    './js/memory/state_layout.js',
    './js/systems/theme.js',
    './js/systems/data_fetcher.js',
    './js/systems/navigation.js',
    './js/systems/animation.js',
    './js/systems/snackbar.js',
    './js/systems/ui_components.js',
    './js/systems/content_loader.js',
    './js/events/command_queue.js',
    './logo.svg',
    './badge.svg',
    './name.svg',
    './favicon.svg',
    './manifest.json',
];

self.addEventListener('install', (e) => {
    e.waitUntil(
        caches.open(CACHE_NAME)
        .then(cache =>
            Promise.all(
                ASSETS.map(url =>
                    cache.add(url).catch(err => console.warn('SW: キャッシュ失敗', url, err))
                )
            )
        )
        .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (e) => {
    e.waitUntil(
        caches.keys().then((keyList) => {
            return Promise.all(keyList.map((key) => {
                // 新しいキャッシュ名と異なる古いキャッシュ（キャッシュゾンビ）はすべて削除する
                if (key !== CACHE_NAME) {
                    console.log('Service Worker: Deleting old cache', key);
                    return caches.delete(key);
                }
            }));
        }).then(() => self.clients.claim()) // 新しいSWが即座にページを制御できるようにする
    );
});

self.addEventListener('fetch', (e) => {
    // 動的コンテンツ（API、Markdown、画像）には「Network falling back to cache」戦略を適用
    // 画像拡張子を追加し、記事内の画像もキャッシュされるように修正
    const _reqPath = new URL(e.request.url).pathname;
    if (_reqPath.endsWith('.json') || e.request.url.includes('contents/') || /\.(png|jpg|jpeg|gif|webp|svg)$/i.test(_reqPath)) {
        e.respondWith(
            caches.open(CACHE_NAME).then(cache => {
                return fetch(e.request).then(networkResponse => {
                    // 致命的な欠陥の修正：404や500などのエラーレスポンスをキャッシュしないようにする
                    if (networkResponse && networkResponse.ok) {
                        // 成功レスポンス(200-299)のみキャッシュに保存する
                        // レスポンスはストリームなので、キャッシュ用とブラウザ用にクローンが必要
                        cache.put(e.request, networkResponse.clone());
                    }
                    return networkResponse;
                }).catch(() => {
                    // ネットワーク取得に失敗した場合（オフライン時）、キャッシュからコンテンツを返す
                    return cache.match(e.request);
                });
            })
        );
        return;
    }
    // その他の静的アセット（フォント、外部ライブラリ等）には「Cache First, then Network」戦略を適用
    // 最初にキャッシュを確認し、なければネットワークから取得。その際、成功したレスポンスをキャッシュに保存する。
    e.respondWith(
        caches.match(e.request).then(cachedResponse => {
            return cachedResponse || fetch(e.request).then(networkResponse => {
                // ネットワークから正常に取得できた場合のみキャッシュに保存
                if (networkResponse && networkResponse.ok) {
                    return caches.open(CACHE_NAME).then(cache => {
                        cache.put(e.request, networkResponse.clone());
                        return networkResponse;
                    });
                }
                return networkResponse;
            });
        })
    );
});
