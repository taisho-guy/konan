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

const collator = new Intl.Collator('ja', { numeric: true, sensitivity: 'base' });

/**
 * 1. テーマ・パーソナライゼーション
 */
function initTheme() {
    try {
        // プライベートブラウジング等でlocalStorageが使えない場合のエラーを捕捉
        const savedTheme = localStorage.getItem('theme') || 
            (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
        applyTheme(savedTheme);
    } catch (e) {
        console.warn('localStorage is not available, falling back to OS preference.', e);
        // localStorageが利用できない場合、OSの設定にフォールバック
        const fallbackTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
        applyTheme(fallbackTheme);
    }
}

/**
 * 修正：テーマ適用の洗練（リフローを削除し、変数の同期のみに特化）
 */
function applyTheme(theme) {
    const isDark = theme === 'dark';
    UI.html.setAttribute('data-theme', theme);
    try {
        // こちらも同様にエラーを捕捉
        localStorage.setItem('theme', theme);
    } catch (e) {
        console.warn('Failed to save theme to localStorage.', e);
    }

    // テキストとアイコンの同期：HTMLのdata属性から文字列を取得し、ハードコーディングを排除
    document.querySelectorAll('.theme-toggle-btn').forEach(btn => {
        const iconEl = btn.querySelector('.theme-icon');
        const labelEl = btn.querySelector('.theme-label');

        if (iconEl) {
            iconEl.innerText = isDark ? btn.dataset.darkIcon : btn.dataset.lightIcon;
        }
        if (labelEl) {
            labelEl.innerText = isDark ? btn.dataset.darkLabel : btn.dataset.lightLabel;
        }
        // アクセシビリティ向上：aria-labelも動的に更新し、ボタンのアクションを明確に伝える
        const ariaLabel = isDark ? btn.dataset.darkAriaLabel : btn.dataset.lightAriaLabel;
        btn.setAttribute('aria-label', ariaLabel);
    });
}

/**
 * 徹底簡素化：テーマコントローラー（フェードのみ）
 */
const unifiedThemeController = (e) => {
    if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
    if (e.type === 'click') e.preventDefault();

    const currentTheme = UI.html.getAttribute('data-theme');
    const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';

    // 1. 遷移用クラスを付与（これによりポインタイベントがnoneになる）
    UI.body.classList.add('theme-transitioning');

    // 2. テーマ適用
    applyTheme(nextTheme);

    // 3. アニメーション完了後にクラスを削除し、入力を復帰
    setTimeout(() => {
        UI.body.classList.remove('theme-transitioning');
    }, 250);
};

// DOM Elements
// Config
const sectionMap = {
    'news': 'news',
    'blog': 'blog',
    'about': 'about',
    'inquiry': 'ssh',
    'ForOthers': 'ForOthers'
};

const sectionTitles = {
    'news': '新着情報',
    'blog': 'ブログ',
    'about': '学校紹介',
    'inquiry': '探究活動',
    'ForOthers': 'その他'
};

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
let isSearchIndexLoaded = false;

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
}

function closeDrawer() {
    UI.drawer.classList.remove('open');
    UI.scrim.classList.remove('open');
}

const menuBtn = document.getElementById('menu-btn');
if (menuBtn) menuBtn.addEventListener('click', toggleDrawer);
UI.scrim.addEventListener('click', closeDrawer);

// --- Event Delegation for Accordion Lazy Load ---
// loadContentの外に出して、イベントリスナーが重複登録されるのを防ぐ
// 'toggle'イベントはバブリングしないため、イベント委譲にはキャプチャフェーズの利用が必須です。
// { capture: true } を指定することで、<details>要素で発生したtoggleイベントを親要素で捕捉します。
UI.contentContainer.addEventListener('toggle', async (e) => {
    // イベントのターゲットが<details>要素でない場合は無視
    if (e.target.tagName !== 'DETAILS') return;

    const details = e.target;

    // --- Accessibility Enhancement ---
    // <details>の開閉状態をaria-expanded属性で明示的に支援技術へ伝達する。
    // これにより、古い支援技術でも状態が確実に伝わる。
    const summary = details.querySelector('summary');
    if (summary) {
        summary.setAttribute('aria-expanded', details.open);
    }
    if (!details.open) return; // アコーディオンが開かれた時のみ処理を実行

    const contentDiv = details.querySelector('.accordion-content');
    if (contentDiv && contentDiv.innerHTML.trim() === '' && contentDiv.dataset.file) {
        const rawPath = contentDiv.dataset.file;
        const encodedPath = rawPath.split('/').map(encodeURIComponent).join('/');
        const url = `contents/${encodedPath}`;

        const loadAccordionContent = async () => {
            contentDiv.innerHTML = getSkeletonUI('detail');
            try {
                const res = await fetch(url);
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const mdText = await res.text();
                // XSS脆弱性対策：markedで生成したHTMLをDOMPurifyでサニタイズ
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
            <p>読み込みに失敗しました。</p>
        </div>`;
                showSnackbar('コンテンツの取得に失敗', '再試行', loadAccordionContent);
            }
        }
        loadAccordionContent();
    }
}, { capture: true });

/**
 * MD3 Dynamic Interaction Suite
 */

/**
 * Motion Orchestration Logic
 */
// グローバルなObserverインスタンス（シングルトン）
let animationObserver = null;

function orchestrateElements(container) {
  if (!container) return;

  // Observerが未生成の場合のみ初期化
  if (!animationObserver) {
      animationObserver = new IntersectionObserver((entries, obs) => {
        entries.forEach(entry => {
          if (entry.isIntersecting) {
            const target = entry.target;
            // 表示されたらクラスを追加
            requestAnimationFrame(() => {
              target.classList.add('visible');
              // アニメーション完了後(0.6秒後)にインタラクション用クラスを付与し、!importantなtransitionを解除する
              setTimeout(() => {
                target.classList.add('interactive');
              }, 600);
            });
            // 一度表示したら監視を停止（パフォーマンス最適化）
            obs.unobserve(target);
          }
        });
      }, {
        root: window.innerWidth > 840 ? document.querySelector('.main-content') : null,
        rootMargin: '0px 0px -50px 0px',
        threshold: 0.1
      });
  }

  // アニメーション対象のセレクタリスト
  const targets = container.querySelectorAll('.hero-section > *, .info-card, .markdown-body h2, .markdown-body p, .markdown-body li, .accordion-item');
  
  targets.forEach((el, index) => {
    // リセット：既存のアニメーションクラスを削除して再アニメーションを可能にする
    el.classList.remove('visible', 'reveal-item', 'interactive', 'anim-slide-up', 'anim-zoom-in', 'anim-slide-left', 'anim-pop');
    void el.offsetWidth; // リフローを強制

    // 基本クラスを追加
    el.classList.add('reveal-item');
    
    // アニメーションタイプを統一（スライドアップ）
    el.classList.add('anim-slide-up');

    // ブラウザが初期状態(opacity: 0)を認識してから監視を開始する
    requestAnimationFrame(() => {
        // 重複監視を防ぐため、一度解除してから登録
        animationObserver.unobserve(el);
        animationObserver.observe(el);
    });
  });
}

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
function initAccordionAnimation() {
    const detailsElements = document.querySelectorAll('details.accordion-item');

    detailsElements.forEach((detail) => {
        const summary = detail.querySelector('summary');
        const contentWrapper = detail.querySelector('.accordion-content-wrapper');

        if (!summary || !contentWrapper || summary.dataset.animationAttached) return;
        summary.dataset.animationAttached = 'true';

        summary.addEventListener('click', (e) => {
            e.preventDefault();
            if (detail.classList.contains('is-animating')) return;

            const willOpen = !detail.open;
            summary.setAttribute('aria-expanded', willOpen);

            if (willOpen) {
                // --- 開く動作 ---
                detail.classList.add('is-animating'); // 連打防止ロック
                const contentDiv = detail.querySelector('.accordion-content');

                lazyLoadAccordionContent(contentDiv).finally(() => {
                    detail.setAttribute('open', '');
                    
                    const onOpenEnd = (evt) => {
                        if (evt && evt.target !== contentWrapper) return;
                        detail.classList.remove('is-animating');
                        contentWrapper.removeEventListener('transitionend', onOpenEnd);
                        if (timer) clearTimeout(timer);
                    };

                    contentWrapper.addEventListener('transitionend', onOpenEnd);
                    // セーフティタイマー (transitionendが発火しない場合の保険)
                    const timer = setTimeout(() => onOpenEnd(null), 400);
                });
            } else {
                // --- 閉じる動作 ---
                detail.classList.add('is-animating', 'closing');
                
                const onCloseEnd = (evt) => {
                    if (evt && evt.target !== contentWrapper) return;
                    detail.removeAttribute('open');
                    detail.classList.remove('is-animating', 'closing');
                    contentWrapper.removeEventListener('transitionend', onCloseEnd);
                    if (timer) clearTimeout(timer);
                };

                contentWrapper.addEventListener('transitionend', onCloseEnd);
                const timer = setTimeout(() => onCloseEnd(null), 400);
            }
        });
    });
}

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
function controlledRetry(actionFn) {
    const now = Date.now();
    let lastRetry = 0;
    try {
        lastRetry = parseInt(localStorage.getItem('last_retry_timestamp') || '0', 10);
    } catch (e) {
        // localStorageが無効な場合は制限なし（またはメモリフォールバック）となるが、ここでは続行
    }

    if (now - lastRetry < RETRY_COOLDOWN_MS) {
        // ユーザーにクールダウン中であることを通知
        showSnackbar('クールダウン中です。少し待ってから再試行してください。');
        return;
    }

    try {
        localStorage.setItem('last_retry_timestamp', now.toString());
    } catch (e) {
        console.warn('Failed to save retry timestamp.', e);
    }

    actionFn();
}

function showSnackbar(message, actionLabel, actionFn) {
    let container = document.getElementById('snackbar-container');
    if (!container) {
        container = document.createElement('div');
        container.id = 'snackbar-container';
        document.body.appendChild(container);
    }

    // クリーンアップ：古いクラスを削除
    container.classList.remove('show');
    
    container.innerHTML = `
        <span class="snackbar-text">${message}</span>
        ${actionLabel ? `<button id="snackbar-action-btn" class="snackbar-action">${actionLabel}</button>` : ''}
    `;

    // ボタンが存在する場合、イベントリスナーを再登録
    const actionBtn = container.querySelector('#snackbar-action-btn');
    if (actionBtn && actionFn) {
        actionBtn.onclick = (e) => {
            e.preventDefault();
            container.classList.remove('show');
            // 連打防止機構を介してアクションを実行
            controlledRetry(actionFn);
        };
    }

    // 表示（ブラウザの描画タイミングを考慮して2段階で実行）
    requestAnimationFrame(() => {
        container.classList.add('show');
    });

    // 自動非表示
    if (container.timer) clearTimeout(container.timer);
    container.timer = setTimeout(() => {
        container.classList.remove('show');
    }, 5000);
}
/**
 * スケルトンHTMLの生成
 */
function getSkeletonUI(type = 'detail') {
    // 現状、詳細表示のみのため'detail'固定
    return `
        <div class="skeleton skeleton-title"></div>
        <div class="skeleton skeleton-text" style="width: 90%"></div>
        <div class="skeleton skeleton-text" style="width: 95%"></div>
        <div class="skeleton skeleton-text" style="width: 70%"></div>
        <div class="skeleton skeleton-image"></div>
        <div class="skeleton skeleton-text"></div>
        <div class="skeleton skeleton-text" style="width: 80%"></div>
    `;
}

// 1. テーブルソート機能の有効化
function enableTableSorting(container) {
    const tables = container.querySelectorAll('table');
    tables.forEach(table => {
        const headers = table.querySelectorAll('th');
        headers.forEach((header, index) => {
            header.style.cursor = 'pointer';
            header.addEventListener('click', () => {
                const tbody = table.tBodies[0];
                if (!tbody) return;
                const rows = Array.from(tbody.rows);
                const isAscending = header.dataset.order !== 'asc';
                
                // ソートロジック
                rows.sort((a, b) => {
                    const aText = a.cells[index].textContent.trim();
                    const bText = b.cells[index].textContent.trim();
                    return isAscending 
                        ? aText.localeCompare(bText, undefined, {numeric: true})
                        : bText.localeCompare(aText, undefined, {numeric: true});
                });

                // ヘッダーの状態更新
                headers.forEach(h => h.dataset.order = '');
                header.dataset.order = isAscending ? 'asc' : 'desc';

                // MD3モーション: 一度透明にしてから再配置
                tbody.style.opacity = '0';
                setTimeout(() => {
                    tbody.append(...rows);
                    tbody.style.opacity = '1';
                }, 150);
            });
        });
    });
}

// 2. MD3 フルスクリーンダイアログ (画像拡大)
function enableImageLightbox(container) {
    const images = container.querySelectorAll('img');
    images.forEach(img => {
        img.style.cursor = 'zoom-in';
        img.addEventListener('click', () => {
            const overlay = document.createElement('div');
            overlay.className = 'md3-lightbox-overlay';
            overlay.innerHTML = `<img src="${img.src}" class="md3-lightbox-content">`;
            document.body.appendChild(overlay);
            document.body.style.overflow = 'hidden';

            let closed = false; // ダブルクリック二重呼び出し防止
            const close = () => {
                if (closed) return;
                closed = true;
                overlay.classList.remove('active');
                overlay.addEventListener('transitionend', () => {
                    if (document.body.contains(overlay)) document.body.removeChild(overlay);
                    document.body.style.overflow = '';
                    document.removeEventListener('keydown', onKeyDown);
                }, { once: true });
            };
            const onKeyDown = (e) => { if (e.key === 'Escape') close(); }; // Escape で閉じる
            overlay.addEventListener('click', close);
            document.addEventListener('keydown', onKeyDown);
            setTimeout(() => overlay.classList.add('active'), 10);
        });
    });
}
async function loadContent() {
    // ページ遷移時に animationObserver をリセット（root を再評価するため）
    if (animationObserver) {
        animationObserver.disconnect();
        animationObserver = null;
    }

    UI.mainContent.classList.add('loading');
    // Wait for fade-out animation to complete
    setTimeout(async () => {
        if (window.innerWidth <= 840) closeDrawer();

        const hash = window.location.hash || '#home';
        
        // コンテンツが切り替わる前にスクロール位置をリセット
        UI.mainContent.scrollTo(0, 0);
        if (window.innerWidth <= 840) {
            window.scrollTo({ top: 0, behavior: 'instant' }); // モバイルではwindowを瞬時にトップへ
        }

        if (hash === '#home' || hash === '') {
            UI.homeView.style.display = 'flex';
            UI.contentContainer.style.display = 'none';
            document.title = 'ホーム | 鹿児島県立甲南高等学校';
            updateActiveNav('#home');
        } else {
            UI.homeView.style.display = 'none';
            UI.contentContainer.style.display = 'block';

            const [baseHash, subPath] = hash.slice(1).split('/'); // e.g., news/ファイル名
            const sectionDir = sectionMap[baseHash] || baseHash;
            const pageTitleBase = sectionTitles[baseHash] || 'ページ';

            updateActiveNav('#' + baseHash);

            // コンテンツ読み込み前にスケルトンUIを表示
            if (!subPath) {
                UI.contentContainer.innerHTML = `<div class="content-wrapper"><h1 class="section-title">${pageTitleBase}</h1><div class="list-controls">${getSkeletonUI('list-controls')}</div><div id="accordion-list-container" class="accordion-list">${getSkeletonUI('accordion-list')}</div></div>`;
            } else {
                UI.contentContainer.innerHTML = `<div class="detail-header"><button class="back-btn" onclick="handleBackAction()"><span class="material-symbols-outlined">arrow_back</span></button><h2 class="detail-title skeleton skeleton-title" style="width: 60%; margin: 0;"></h2></div><div class="detail-body">${getSkeletonUI('detail')}</div>`;
            }

            try {
                const directories = await fetchDirectories();

                if (!directories[sectionDir] || directories[sectionDir].length === 0) {
                    throw new Error('Section empty or not found');
                }

                if (!subPath) {
                    // === 一覧表示（アコーディオン）===
                    const currentItems = directories[sectionDir];
                    
                    // 年月フィルタ用の選択肢生成
                    const years = [...new Set(currentItems.map(item => {
                        const match = item.modified ? item.modified.match(/(\d{4})/) : null;
                        return match ? match[1] : null;
                    }).filter(y => y))].sort((a, b) => b - a);

                    let listHTML = `<div class="content-wrapper"><h1 class="section-title">${pageTitleBase}</h1>`;

                    // コントロールエリア（検索 + フィルタ + ソート）
                    listHTML += `
                    <div class="list-controls">
                        <div class="search-bar-wrapper">
                            <span class="material-symbols-outlined search-icon">search</span>
                            <input type="text" id="list-search-input" class="search-input" placeholder="キーワードで検索..." aria-label="検索">
                            <button id="search-clear-btn" class="search-clear-btn" aria-label="検索キーワードを消去">
                                <span class="material-symbols-outlined">close</span>
                            </button>
                        </div>
                        <div class="filter-sort-group">
                            <div class="select-wrapper">
                                <span class="material-symbols-outlined select-icon">sort</span>
                                <select id="sort-select" class="control-select" aria-label="並び替え">
                                    <option value="date-desc">新しい順</option>
                                    <option value="date-asc">古い順</option>
                                    <option value="name-asc">名前順</option>
                                </select>
                            </div>
                            <div class="select-wrapper">
                                <span class="material-symbols-outlined select-icon">calendar_month</span>
                                <select id="filter-year-select" class="control-select" aria-label="期間で絞り込み">
                                    <option value="all">すべての期間</option>
                                    ${years.map(y => `<option value="${y}">${y}年</option>`).join('')}
                                </select>
                            </div>
                        </div>
                    </div>`;

                    listHTML += `<div id="accordion-list-container" class="accordion-list"></div></div>`;
                    UI.contentContainer.innerHTML = listHTML;

                    // --- インクリメンタル・レンダリング（無限スクロール）の状態管理 ---
                    let currentFilteredItems = [];
                    let currentRenderCount = 0;
                    let sentinelObserver = null; // Observer増殖リーク防止
                    const BATCH_SIZE = 20;

                    const renderBatch = (container, isReset = false) => {
                        if (isReset) {
                            if (sentinelObserver) { sentinelObserver.disconnect(); sentinelObserver = null; }
                            container.innerHTML = '';
                            currentRenderCount = 0;
                        }
                        
                        const nextBatch = currentFilteredItems.slice(currentRenderCount, currentRenderCount + BATCH_SIZE);
                        if (nextBatch.length === 0 && currentRenderCount === 0) {
                            container.innerHTML = `<div class="error-state"><p>該当する記事が見つかりません。</p></div>`;
                            return;
                        }

                        const html = nextBatch.map(item => {
                            const filePath = `${sectionDir}/${item.file}`;
                            return `
                            <details class="accordion-item">
                                <summary class="accordion-summary" aria-expanded="false">
                                    <span class="accordion-title">${item.name}</span>
                                    <span class="accordion-date">${item.modified || ''}</span>
                                    <span class="accordion-indicator material-symbols-outlined">expand_more</span>
                                </summary>
                                <div class="accordion-content-wrapper"><div class="accordion-content-inner"><div class="accordion-content" data-file="${filePath}"></div></div></div>
                            </details>`;
                        }).join('');

                        container.insertAdjacentHTML('beforeend', html);
                        currentRenderCount += nextBatch.length;

                        initAccordionAnimation();
                        // 新しく追加された要素に対してのみアニメーション監視を行うのが理想だが、
                        // 簡易実装としてコンテナ全体を再監視（既存のvisibleクラス付きは無視されるため軽量）
                        orchestrateElements(container);

                        updateSentinel(container);
                    };

                    // リスト描画・フィルタリングロジック
                    const renderList = () => {
                        const container = document.getElementById('accordion-list-container');
                        if (!container) return;

                        const searchInput = document.getElementById('list-search-input');
                        const searchTerm = searchInput ? searchInput.value.toLowerCase() : '';
                        const sortType = document.getElementById('sort-select').value;
                        const filterYear = document.getElementById('filter-year-select').value;

                        // 1. フィルタリング
                        let filtered = currentItems.filter(item => {
                            const matchesSearch = !searchTerm || 
                                item.name.toLowerCase().includes(searchTerm) || 
                                (item.modified && item.modified.includes(searchTerm)) ||
                                (item.searchIndex && item.searchIndex.toLowerCase().includes(searchTerm));

                            let matchesYear = true;
                            if (filterYear !== 'all') {
                                matchesYear = (item.modified || '').includes(filterYear);
                            }
                            return matchesSearch && matchesYear;
                        });

                        // 2. ソート
                        filtered.sort((a, b) => {
                            const tA = a.timestamp || 0;
                            const tB = b.timestamp || 0;
                            
                            if (sortType === 'date-desc') return tB - tA;
                            if (sortType === 'date-asc') return tA - tB;
                            if (sortType === 'name-asc') return collator.compare(a.name, b.name);
                            return 0;
                        });

                        // 3. バッチレンダリング開始
                        currentFilteredItems = filtered;
                        renderBatch(container, true);
                    };

                    // 無限スクロール用センチネル（監視対象）の管理
                    const updateSentinel = (container) => {
                        let sentinel = document.getElementById('list-sentinel');
                        if (!sentinel) {
                            sentinel = document.createElement('div');
                            sentinel.id = 'list-sentinel';
                            sentinel.style.height = '20px';
                            sentinel.style.width = '100%';
                            
                            sentinelObserver = new IntersectionObserver(entries => {
                                if (entries[0].isIntersecting && currentRenderCount < currentFilteredItems.length) {
                                    renderBatch(container, false);
                                }
                            }, { rootMargin: '200px' });
                            sentinelObserver.observe(sentinel);
                            container.appendChild(sentinel);
                        } else {
                            container.appendChild(sentinel); // 末尾に移動
                            sentinel.style.display = currentRenderCount >= currentFilteredItems.length ? 'none' : 'block';
                        }
                    };

                    // イベントリスナー
                    const searchInput = document.getElementById('list-search-input');
                    const clearBtn = document.getElementById('search-clear-btn');
                    
                    if (searchInput) {
                        // 検索入力欄にフォーカスした時だけインデックスをロード
                        searchInput.addEventListener('focus', loadSearchIndex, { once: true });

                        searchInput.addEventListener('input', (e) => {
                            clearBtn.style.display = e.target.value.length > 0 ? 'flex' : 'none';
                            renderList();
                        });
                    }
                    if (clearBtn) {
                        clearBtn.addEventListener('click', () => {
                            searchInput.value = '';
                            clearBtn.style.display = 'none';
                            renderList();
                            searchInput.focus();
                        });
                    }
                    document.getElementById('sort-select').addEventListener('change', renderList);
                    document.getElementById('filter-year-select').addEventListener('change', renderList);

                    // 初回実行
                    renderList();

                    document.title = `${pageTitleBase} | 鹿児島県立甲南高等学校`;
                    enableTableSorting(UI.contentContainer);
                    enableImageLightbox(UI.contentContainer);

                } else {
                    // === 詳細表示 ===
                    let targetFile = decodeURIComponent(subPath);
                    if (!targetFile.endsWith('.md')) targetFile += '.md';

                    const item = directories[sectionDir].find(i => i.file === targetFile);
                    if (!item) throw new Error('File not found');

                    UI.contentContainer.innerHTML = `
                        <div class="detail-header">
                            <button class="back-btn" onclick="handleBackAction()">
                                <span class="material-symbols-outlined">arrow_back</span>
                            </button>
                            <h2 class="detail-title">${item.name}</h2>
                        </div>
                        <div class="detail-body">
                            ${getSkeletonUI('detail')}
                        </div>`;

                    const bodyDiv = UI.contentContainer.querySelector('.detail-body');
                    const encodedPath = `${sectionDir}/${encodeURIComponent(targetFile)}`;
                    const url = `contents/${encodedPath}`;

                    const loadDetailContent = async () => {
                        try {
                            const res = await fetch(url);
                            if (!res.ok) throw new Error(`HTTP ${res.status}`);
                            const mdText = await res.text();

                            // --- 【戦略的追加】動的メタデータ注入 ---
                            const lines = mdText.split('\n');
                            // タイトル抽出（# で始まる行、なければファイル名）
                            const headingMatch = lines.find(l => l.match(/^#\s+(.+)/));
                            const pageTitle = headingMatch ? headingMatch.match(/^#\s+(.+)/)[1] : item.name;
                            // 説明文抽出（最初の空でない、見出しでない行）
                            const descLine = lines.find(l => l.trim().length > 0 && !l.startsWith('#')) || '';
                            const _rawDesc = descLine.replace(/[\[\]#*`]/g, '');
                            const pageDesc = _rawDesc.length > 120 ? _rawDesc.slice(0, 120) + '...' : _rawDesc;

                            document.title = `${pageTitle} | 鹿児島県立甲南高等学校`;
                            const metaDesc = document.querySelector('meta[name="description"]');
                            if (metaDesc) metaDesc.setAttribute('content', pageDesc);

                            // XSS脆弱性対策：markedで生成したHTMLをDOMPurifyでサニタイズ
                            const rawHTML = marked.parse(mdText);
                            const sanitizedHTML = DOMPurify.sanitize(rawHTML);
                            bodyDiv.innerHTML = sanitizedHTML.replace(/<table>/g, '<div class="table-wrapper"><table>').replace(/<\/table>/g, '</table></div>');
                            enableTableSorting(bodyDiv);
                            setupImageFallback(bodyDiv); // 画像フォールバック適用
                            enableImageLightbox(bodyDiv);
                            orchestrateElements(bodyDiv);
                        } catch (err) {
                            console.error(err);
                            bodyDiv.innerHTML = `<div class="error-state">
            <span class="material-symbols-outlined">error</span>
            <p>読み込みに失敗しました。</p>
        </div>`;
                            showSnackbar('ページの取得に失敗', '再試行', loadDetailContent);
                        }
                    }
                    loadDetailContent();
                }

            } catch (err) {
                console.error(err);
                UI.contentContainer.innerHTML = `<h2>エラー</h2><p>ページの読み込みに失敗しました（${err.message}）。</p>`;
                document.title = `エラー | 鹿児島県立甲南高等学校`;
            }
        }
        // スクロール位置は既にリセット済み
        UI.mainContent.classList.remove('loading');
        orchestrateElements(UI.mainContent);
    }, 250); // Match CSS transition duration
}

function updateActiveNav(activeHash) {
    const navItems = document.querySelectorAll('.nav-item');
    const indicator = document.getElementById('nav-indicator');
    let activeItem = null;

    navItems.forEach(item => {
        const isActive = item.getAttribute('href') === activeHash;
        item.classList.toggle('active', isActive);
        
        if (isActive) {
            activeItem = item;
        }

        // アイコンのFill/Outline切り替え（MD3の詳細）
        const icon = item.querySelector('.material-symbols-outlined');
        if (icon) {
            icon.style.fontVariationSettings = isActive ? "'FILL' 1" : "'FILL' 0";
        }
    });

    // インジケーターの位置を更新
    if (activeItem && indicator) {
        indicator.style.opacity = '1';
        // item.offsetTop は親要素のパディング込の相対位置なのでそのまま利用可能
        const top = activeItem.offsetTop; // nav-itemの親要素に対する相対位置
        const height = activeItem.offsetHeight;
        indicator.style.transform = `translateY(${top}px)`;
        indicator.style.height = `${height}px`;
    } else if (indicator) {
        indicator.style.opacity = '0';
    }
}

// 全てのテーマボタン（ドロワー内、ボトムバー内）に一括適用
/**
 * 修正：初期化関数（DOMContentLoaded 内で確実に実行）
 */
function initThemeButtons() {
    document.querySelectorAll('.theme-toggle-btn').forEach(btn => {
        btn.addEventListener('click', unifiedThemeController);
        // アクセシビリティ対応：Enterキーでも動作
        btn.addEventListener('keydown', unifiedThemeController);
    });
}
window.addEventListener('DOMContentLoaded', () => {
    initTheme();
    loadContent();
    initThemeButtons(); // これを必ず呼ぶ

    // FOUC防止：初期化が完了したので、トランジションを有効にするクラスを削除
    // requestAnimationFrameを使い、最初の描画後にクラスを削除することで、テーマ適用時の不要なアニメーションを防ぐ
    requestAnimationFrame(() => document.body.classList.remove('no-transition'));
});

/**
 * Predictive Back Gesture Support
 */
window.addEventListener('hashchange', (e) => {
    // 戻る動作の瞬間にコンテンツを少し縮小させ、奥行きを出す
    UI.mainContent.classList.add('predictive-back-preview');
    
    setTimeout(() => {
        loadContent(); // 実際のコンテンツ読み込み
        UI.mainContent.classList.remove('predictive-back-preview');
    }, 150);
});

// ナビゲーションの「戻る」ボタンもブラウザ履歴を正しく利用するように修正
const handleBackAction = () => {
    const hash = window.location.hash || '#home';
    const baseHash = hash.slice(1).split('/')[0];
    // 同一オリジン内の履歴がある場合のみ back()、なければセクション一覧へ
    if (history.length > 1 && document.referrer && new URL(document.referrer).origin === location.origin) {
        window.history.back();
    } else {
        location.hash = '#' + (sectionMap[baseHash] !== undefined ? baseHash : 'home');
    }
};

/**
 * 3. Service Workerの登録
 */
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        // 修正：絶対パス'/sw.js'から相対パス'./sw.js'に変更。
        // これにより、サイトがサブディレクトリ（例: user.github.io/project/）にデプロイされた場合でも、
        // Service Workerが正しく登録されるようになります。
        // scope: './' は、Service Workerがサイト全体を制御できるようにするための明示的な指定です。
        navigator.serviceWorker.register('./sw.js', { scope: './' }).then(reg => console.log('SW registered')).catch(err => console.log('SW registration failed', err));
    });
}