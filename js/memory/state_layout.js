// js/memory/state_layout.js
// グローバル状態・定数・DOMキャッシュ (SoA移行前の初期レイアウト)

// --- Library Configurations ---
// Marked.js Configuration
// gfm: true - GitHub Flavored Markdownを有効化（テーブル、打ち消し線など）
// breaks: true - 改行を<br>タグに変換し、直感的な文章作成をサポート
// pedantic: false - GFMとの互換性を保つため、厳密なMarkdown仕様には準拠しない
// DOMPurifyで別途サニタイズするため、markedの'sanitize'オプション（廃止）は不要です。
if (typeof marked !== 'undefined') marked.setOptions({
    gfm: true,
    breaks: true,
    pedantic: false
})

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

const collator = new Intl.Collator('ja', {
    numeric: true,
    sensitivity: 'base'
});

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

const sectionTitles = {
    'news': '新着情報',
    'blog': 'ブログ',
    'about': '学校紹介',
    'inquiry': '探究活動',
    'reunion': '同窓会',
    'ForOthers': 'その他'
};

// ディレクトリデータのキャッシュ
let directoriesData = null;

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
