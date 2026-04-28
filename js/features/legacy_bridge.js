// js/features/legacy_bridge.js

// --- Library Configurations ---

// Marked.js Configuration
// gfm: true - GitHub Flavored Markdownを有効化（テーブル、打ち消し線など）
// breaks: true - 改行を<br>タグに変換し、直感的な文章作成をサポート
// pedantic: false - GFMとの互換性を保つため、厳密なMarkdown仕様には準拠しない
// DOMPurifyで別途サニタイズするため、markedの'sanitize'オプション（廃止）は不要です。
marked.setOptions({
    gfm: true,
    breaks: true,
    pedantic: false
});

// --- Global Caches & Constants ---
const UI = {
html: document.documentElement,
body: document.body,
drawer: document.getElementById('nav-drawer'),
scrim: document.getElementById('scrim'),
mainContent: document.querySelector('.main-content'),
homeView: document.getElementById('home-view'),
contentContainer: document.getElementById('content-container')
};

);

/**
 * 1. テーマ・パーソナライゼーション
 */

/**
 * 修正：テーマ適用の洗練（リフローを削除し、変数の同期のみに特化）
 */

/**
 * 徹底簡素化：テーマコントローラー（フェードのみ）
 */

;

// DOM Elements
// Config
const sectionMap = {
    'news': 'news',
    'blog': 'blog',
    'about': 'about',
    'inquiry': 'ssh',
    'reunion': 'reunion',
    'ForOthers': 'ForOthers'
};

;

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
// ディレクトリデータのキャッシュ
let directoriesData = null;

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
// --- Mobile Navigation Logic ---
function toggleDrawer() {
    UI.drawer.classList.toggle('open');
    UI.scrim.classList.toggle('open');
}, {
    capture: true
}
);

/**
 * MD3 Dynamic Interaction Suite
 */

/**
 * Motion Orchestration Logic
 */

// グローバルなObserverインスタンス（シングルトン）
let animationObserver = null;

/**
 * アコーディオン内のコンテンツを遅延読み込みする
 * @param {HTMLElement} contentDiv - コンテンツを挿入するdiv要素
 */

async function lazyLoadAccordionContent(contentDiv) {
    if (!contentDiv || contentDiv.innerHTML.trim() !== '' || !contentDiv.dataset.file) {
        return; // 既に読み込み済みか、ファイル指定がない場合は何もしない
    }

    const rawPath = contentDiv.dataset.file;
    const encodedPath = rawPath.split('/').map(encodeURIComponent).join('/');
    const url = `contents/${encodedPath}`;

    const loadContent = async () => {
        contentDiv.innerHTML = getSkeletonUI('detail');
        try {
            const res = await fetch(url);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const mdText = await res.text();
            const rawHTML = marked.parse(mdText);
            const sanitizedHTML = DOMPurify.sanitize(rawHTML);
            contentDiv.innerHTML = sanitizedHTML.replace(/<table>/g, '<div class="table-wrapper"><table>').replace(/<\/table>/g, '</table></div>');
            enableTableSorting(contentDiv);
            setupImageFallback(contentDiv); // 画像フォールバック適用
            enableImageLightbox(contentDiv);
        } catch (err) {
            console.error(err);
            contentDiv.innerHTML = `<div class="error-state">
                <span class="material-symbols-outlined">error</span>
                <p>コンテンツの読み込みに失敗しました。</p>
            </div>`;
            showSnackbar('コンテンツの取得に失敗', '再試行', loadContent);
        }
    };
    await loadContent();
}
/**
 * アコーディオンのスムーズな開閉アニメーションと遅延読み込みを制御する
 */

/**
 * 2. MD3 Snackbar & Controlled Retry Logic
 */

// --- Retry Control Logic ---
// 再試行の連打による無限リクエストループを防ぐための制御フラグとクールダウン時間
const RETRY_COOLDOWN_MS = 2000; // 2秒

/**
 * 再試行アクションを制御するラッパー関数。
 * クールダウン期間を設け、ユーザーによるリクエストの連打を防止する。
 * 修正：localStorageを使用して、ページリロード後もクールダウンを維持する（F5連打対策）。
 * @param {Function} actionFn - 実行する再試行アクション。
 */

/**
 * スケルトンHTMLの生成
 */
