// js/systems/content_loader.js
// コンテンツ遅延ロード・レンダリングシステム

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
        const [baseHash, subPath] = hash.slice(1).split('/');

        // コンテンツ読み込みの待ち時間を待たずに、インジケーターを即座に動かす
        updateActiveNav('#' + baseHash);

        // コンテンツが切り替わる前にスクロール位置をリセット
        UI.mainContent.scrollTo(0, 0);
        if (window.innerWidth <= 840) {
            window.scrollTo({
                top: 0,
                behavior: 'instant'
            }); // モバイルではwindowを瞬時にトップへ
        }

        if (hash === '#home' || hash === '') {
            UI.homeView.style.display = 'flex';
            UI.contentContainer.style.display = 'none';
            document.title = 'ホーム | 鹿児島県立甲南高等学校';
        } else {
            UI.homeView.style.display = 'none';
            UI.contentContainer.style.display = 'block';

            const sectionDir = sectionMap[baseHash] || baseHash;
            const pageTitleBase = sectionTitles[baseHash] || 'ページ';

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
                            if (sentinelObserver) {
                                sentinelObserver.disconnect();
                                sentinelObserver = null;
                            }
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
                            }, {
                                rootMargin: '200px'
                            });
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
                        searchInput.addEventListener('focus', loadSearchIndex, {
                            once: true
                        });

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

    // 現在のURLハッシュのベース部分を取得 (例: #news/abc -> #news)
    const currentBase = activeHash.split('/')[0];

    navItems.forEach(item => {
        // 完全一致、またはベース部分が一致する場合にアクティブとする
        const itemHref = item.getAttribute('href');
        const isActive = itemHref === currentBase;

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
window.handleBackAction = handleBackAction;

/**
 * 3. Service Workerの登録
 */
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        // 修正：絶対パス'/sw.js'から相対パス'./sw.js'に変更。
        // これにより、サイトがサブディレクトリ（例: user.github.io/project/）にデプロイされた場合でも、
        // Service Workerが正しく登録されるようになります。
        // scope: './' は、Service Workerがサイト全体を制御できるようにするための明示的な指定です。
        navigator.serviceWorker.register('./sw.js', {
            scope: './'
        }).then(reg => console.log('SW registered')).catch(err => console.log('SW registration failed', err));
    });
}
