// js/systems/data_fetcher.js
// 非同期データ取得システム

// 画像読み込みエラー時のフォールバック処理
function setupImageFallback(container) {
    container.querySelectorAll('img').forEach(img => {
        img.onerror = () => {
            img.src = 'logo.svg'; // フォールバック画像
            img.classList.add('image-fallback');
            img.alt = '画像読み込み失敗';
        };
    });
}

// 検索インデックスの非同期ロード
async function loadSearchIndex() {
    if (isSearchIndexLoaded) return;
    try {
        const res = await fetch('search_index.json');
        if (!res.ok) return;
        const searchData = await res.json();

        const mergeTask = () => {
            Object.keys(searchData).forEach(cat => {
                const items = searchData[cat];
                const dirCat = directoriesData[cat];
                if (dirCat) {
                    dirCat.forEach(item => {
                        if (items[item.file]) item.searchIndex = items[item.file];
                    });
                }
            });
            isSearchIndexLoaded = true;
            console.log('Search index loaded and merged.');

            const searchInput = document.getElementById('list-search-input');
            if (searchInput && searchInput.value) {
                searchInput.dispatchEvent(new Event('input'));
            }
        };

        if ('requestIdleCallback' in window) {
            window.requestIdleCallback(mergeTask);
        } else {
            setTimeout(mergeTask, 1);
        }
    } catch (e) {
        console.warn('Background search index load failed:', e);
    }
}

async function fetchDirectories() {
    if (!directoriesData) {
        try {
            // 軽量版JSONをロード
            const res = await fetch('list.json');
            if (!res.ok) throw new Error('list.json not found');
            const rawData = await res.json();

            // 短縮キーをアプリケーション用キーに展開（互換性維持）
            directoriesData = {};
            for (const [cat, items] of Object.entries(rawData)) {
                directoriesData[cat] = items.map(item => ({
                    file: item.f,
                    name: item.n,
                    modified: item.d,
                    timestamp: item.t,
                    searchIndex: '' // 初期状態は空、後でバックグラウンドロード
                }));
            }

            // 検索インデックスは検索バーフォーカス時にロードするため、ここではロードしない

        } catch (err) {
            showSnackbar('基本データの取得に失敗', '再試行', loadContent);
            throw err;
        }
    }
    return directoriesData;
}
