// js/memory/state_layout.js
// グローバル状態・定数・DOMキャッシュ
// 責務: UI参照キャッシュ | セクション設定 | 可変グローバルフラグ | Library設定

// --- Library設定 ---
marked?.setOptions({
    gfm: true,
    breaks: true,
    pedantic: false
});

// --- DOMキャッシュ ---
const UI = {
    html: document.documentElement,
    body: document.body,
    drawer: document.getElementById('nav-drawer'),
    scrim: document.getElementById('scrim'),
    mainContent: document.querySelector('.main-content'),
    homeView: document.getElementById('home-view'),
    contentContainer: document.getElementById('content-container')
};

// 遅延評価(Lazy Allocation)に変更
let _collator = null;

function getCollator() {
    return _collator || (_collator = new Intl.Collator('ja', {
        numeric: true,
        sensitivity: 'base'
    }));
}
/*
    numeric: true,
    */

// --- セクション設定 ---
const sectionMap = {
    'news': 'news',
    'blog': 'blog',
    'about': 'about',
    'inquiry': 'ssh',
    'reunion': 'reunion',
    'ForOthers': 'ForOthers'
};

const sectionTitles = {
    'news': '新着情報',
    'blog': 'ブログ',
    'about': '学校紹介',
    'inquiry': '探究活動',
    'reunion': '同窓会',
    'ForOthers': 'その他'
};

// ディレクトリデータのキャッシュ
// fetchDirectories()の結果キャッシュ。data_fetcher.jsが書き込む
let directoriesData = null;

// 検索インデックスのロード済みフラグ
let isSearchIndexLoaded = false;

const menuBtn = document.getElementById('menu-btn');

/**
 * MD3 Dynamic Interaction Suite
 */
/**
 * Motion Orchestration Logic
 */
// グローバルなObserverインスタンス（シングルトン）
let animationObserver = null;

/**
 * 2. MD3 Snackbar & Controlled Retry Logic
 */
// --- Retry Control Logic ---
// 再試行の連打による無限リクエストループを防ぐための制御フラグとクールダウン時間
const RETRY_COOLDOWN_MS = 2000; // 2秒
