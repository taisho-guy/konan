// sw.js
// キャッシュバージョン: デプロイ時に更新して全クライアントの旧キャッシュを強制破棄する
const CACHE_VERSION = 'v20260428-2';
const CACHE_NAME = `konan-hs-${CACHE_VERSION}`;

// 静的プリキャッシュアセット
// デプロイ時にファイルを追加・削除した場合はここも必ず更新する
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

// ===== install: 静的アセットのプリキャッシュ =====
self.addEventListener('install', (event) => {
    event.waitUntil((async () => {
        const cache = await caches.open(CACHE_NAME);
        // Promise.allSettled: 1件失敗でもインストールを継続し、失敗リストをまとめてログ
        const results = await Promise.allSettled(
            STATIC_ASSETS.map(url => cache.add(url))
        );
        const failed = results
            .map((r, i) => (r.status === 'rejected' ? STATIC_ASSETS[i] : null))
            .filter(Boolean);
        if (failed.length > 0) {
            console.warn('[SW] プリキャッシュ部分失敗 (続行):', failed);
        }
        // skipWaiting: 旧 SW を即座に退役させ新 SW を有効化する
        // clients.claim() と組み合わせることで、リロードなしで全タブが新 SW に切り替わる
        await self.skipWaiting();
    })());
});

// ===== activate: 旧キャッシュ削除 + ページ制御の取得 =====
self.addEventListener('activate', (event) => {
    event.waitUntil((async () => {
        const keys = await caches.keys();
        await Promise.all(
            keys
                .filter(key => key !== CACHE_NAME)
                .map(key => {
                    console.log('[SW] 旧キャッシュ削除:', key);
                    return caches.delete(key);
                })
        );
        // 新しい SW が既存ページを即座に制御する
        await self.clients.claim();
    })());
});

// ===== message: クライアントからの制御指示 =====
self.addEventListener('message', (event) => {
    // SKIP_WAITING: 更新通知 UI からの明示的な更新要求
    if (event.data?.type === 'SKIP_WAITING') {
        self.skipWaiting();
    }
});

// ===== fetch: ルーティングと戦略の振り分け =====
self.addEventListener('fetch', (event) => {
    const { request } = event;
    const url = new URL(request.url);

    // [P5][P6] 外部ドメイン・非GETは SW を完全スルー (opaque response を掴まない)
    if (request.method !== 'GET' || url.origin !== self.location.origin) return;

    const path = url.pathname;

    // 動的コンテンツ (記事一覧 / 検索インデックス / 記事 MD)
    // 戦略: Stale-While-Revalidate
    //   → キャッシュを即返しつつバックグラウンドで更新 (速度と鮮度を両立)
    if (
        path.endsWith('list.json') ||
        path.endsWith('search_index.json') ||
        path.startsWith('/contents/')
    ) {
        // [P8] networkFetch を event handler の同期コンテキストで生成し
        //      event.waitUntil に渡すことで SW の生存期間を延長する
        const networkFetch = fetch(request)
            .then(async res => {
                if (res.ok) {
                    const cache = await caches.open(CACHE_NAME);
                    await cache.put(request, res.clone());
                }
                return res;
            })
            .catch(() => null);

        event.waitUntil(networkFetch);
        event.respondWith(
            caches.open(CACHE_NAME).then(async cache => {
                // [P9] ignoreVary: true で Vary ヘッダーによるキャッシュ不一致を防止
                const cached = await cache.match(request, { ignoreVary: true });
                if (cached) return cached;

                // キャッシュなし → ネットワーク結果を待つ
                const res = await networkFetch;
                if (res) return res;

                // オフライン + キャッシュなし → 最小限の JSON エラーレスポンスを返す
                return new Response(JSON.stringify({ error: 'offline' }), {
                    status: 503,
                    headers: { 'Content-Type': 'application/json; charset=utf-8' },
                });
            })
        );
        return;
    }

    // 記事内の画像 (contents/ 以外の動的画像)
    // 戦略: Network First → キャッシュフォールバック (更新頻度が高い)
    if (/\.(png|jpg|jpeg|gif|webp)$/i.test(path)) {
        event.respondWith(
            fetch(request)
                .then(res => {
                    if (res.ok) {
                        caches.open(CACHE_NAME).then(cache => cache.put(request, res.clone()));
                    }
                    return res;
                })
                .catch(async () => {
                    const cached = await caches.match(request, { ignoreVary: true });
                    return cached ?? new Response('', { status: 503 });
                })
        );
        return;
    }

    // [P2] 静的アセット (CSS / JS / SVG / HTML / manifest)
    // 戦略: Cache First (プリキャッシュ済みのため常にキャッシュを優先)
    //   → badge.svg / logo.svg / name.svg も Cache First になり初回 SW 有効化後は即表示
    event.respondWith(
        caches.match(request, { ignoreVary: true }).then(cached => {
            if (cached) return cached;
            return fetch(request).then(res => {
                if (res.ok) {
                    caches.open(CACHE_NAME).then(cache => cache.put(request, res.clone()));
                }
                return res;
            }).catch(() => new Response('', { status: 503 }));
        })
    );
});
