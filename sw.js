// sw.js
// キャッシュバージョン: デプロイ時に更新して全クライアントの旧キャッシュを強制破棄する
const CACHE_VERSION = 'v20260428-3';
const CACHE_NAME = `konan-hs-${CACHE_VERSION}`;

const STATIC_ASSETS = [
    './',
    './index.html',
    './manifest.json',
    './favicon.svg',
    './badge.svg',
    './logo.svg',
    './name.svg',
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
    './js/systems/markdown_renderer.js',
    './js/events/command_queue.js',
];

self.addEventListener('install', (event) => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE_NAME);
        const results = await Promise.allSettled(
            STATIC_ASSETS.map(url => cache.add(url))
        );
        const failed = results
            .map((r, i) => (r.status === 'rejected' ? STATIC_ASSETS[i] : null))
            .filter(Boolean);
        if (failed.length > 0) {
            console.warn('[SW] プリキャッシュ部分失敗 (続行):', failed);
        }
        await self.skipWaiting();
    })());
});

self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(
            keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key))
        );
        await self.clients.claim();
    })());
});

self.addEventListener('message', (event) => {
    if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
    const {
        request
    } = event;
    const url = new URL(request.url);

    if (request.method !== 'GET' || url.origin !== self.location.origin) return;

    const path = url.pathname;

    if (path.endsWith('list.json') || path.endsWith('search_index.json') || path.startsWith('/contents/')) {
        const networkFetch = fetch(request).then(async res => {
            if (res.ok) {
                const cache = await caches.open(CACHE_NAME);
                await cache.put(request, res.clone());
            }
            return res;
        }).catch(() => null);

        event.waitUntil(networkFetch);
        event.respondWith(
            caches.open(CACHE_NAME).then(async cache => {
                const cached = await cache.match(request, {
                    ignoreVary: true
                });
                if (cached) return cached;
                const res = await networkFetch;
                if (res) return res;
                return new Response(JSON.stringify({
                    error: 'offline'
                }), {
                    status: 503,
                    headers: {
                        'Content-Type': 'application/json; charset=utf-8'
                    },
                });
            })
        );
        return;
    }

    if (/\.(png|jpg|jpeg|gif|webp)$/i.test(path)) {
        event.respondWith(
            fetch(request).then(res => {
                if (res.ok) caches.open(CACHE_NAME).then(cache => cache.put(request, res.clone()));
                return res;
            }).catch(async () => {
                const cached = await caches.match(request, {
                    ignoreVary: true
                });
                return cached ?? new Response('', {
                    status: 503
                });
            })
        );
        return;
    }

    event.respondWith(
        caches.match(request, {
            ignoreVary: true
        }).then(cached => {
            if (cached) return cached;
            return fetch(request).then(res => {
                if (res.ok) caches.open(CACHE_NAME).then(cache => cache.put(request, res.clone()));
                return res;
            }).catch(() => new Response('', {
                status: 503
            }));
        })
    );
});
