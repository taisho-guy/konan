marked?.setOptions({
    gfm: true,
    breaks: true,
    pedantic: false
});

const UI = {
    html: document.documentElement,
    body: document.body,
    drawer: document.getElementById('nav-drawer'),
    scrim: document.getElementById('scrim'),
    mainContent: document.querySelector('.main-content'),
    homeView: document.getElementById('home-view'),
    contentContainer: document.getElementById('content-container')
};

let _collator = null;

function getCollator() {
    return _collator || (_collator = new Intl.Collator('ja', {
        numeric: true,
        sensitivity: 'base'
    }));
}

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

let directoriesData = null;

let isSearchIndexLoaded = false;

const menuBtn = document.getElementById('menu-btn');

let animationObserver = null;

const RETRY_COOLDOWN_MS = 2000; // 2秒

function initTheme() {
    try {
        const savedTheme = (window._cachedTheme = window._cachedTheme || localStorage.getItem('theme')) ||
            (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
        applyTheme(savedTheme);
    } catch (e) {
        console.warn('localStorage is not available, falling back to OS preference.', e);
        const fallbackTheme = window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
        applyTheme(fallbackTheme);
    }
}

function applyTheme(theme) {
    const isDark = theme === 'dark';
    UI.html.setAttribute('data-theme', theme);
    try {
        window._cachedTheme = theme;
        setTimeout(() => localStorage.setItem('theme', theme), 0); // 非同期IO化
    } catch (e) {
        console.warn('Failed to save theme to localStorage.', e);
    }

    document.querySelectorAll('.theme-toggle-btn').forEach(btn => {
        const iconEl = btn.querySelector('.theme-icon');
        const labelEl = btn.querySelector('.theme-label');

        if (iconEl) {
            iconEl.innerText = isDark ? btn.dataset.darkIcon : btn.dataset.lightIcon;
        }
        if (labelEl) {
            labelEl.innerText = isDark ? btn.dataset.darkLabel : btn.dataset.lightLabel;
        }
        const ariaLabel = isDark ? btn.dataset.darkAriaLabel : btn.dataset.lightAriaLabel;
        btn.setAttribute('aria-label', ariaLabel);
    });
}

const unifiedThemeController = (e) => {
    if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
    if (e.type === 'click') e.preventDefault();

    const currentTheme = UI.html.getAttribute('data-theme');
    const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';

    UI.body.classList.add('theme-transitioning');

    applyTheme(nextTheme);

    setTimeout(() => {
        UI.body.classList.remove('theme-transitioning');
    }, 250);
};

function setupImageFallback(container) {
    container.querySelectorAll('img').forEach(img => {
        img.onerror = () => {
            img.src = 'logo.svg'; // フォールバック画像
            img.classList.add('image-fallback');
            img.alt = '画像読み込み失敗';
        };
    });
}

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
            const res = await fetch('list.json');
            if (!res.ok) throw new Error('list.json not found');
            const rawData = await res.json();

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

        } catch (err) {
            showSnackbar('基本データの取得に失敗', '再試行', loadContent);
            throw err;
        }
    }
    return directoriesData;
}

function toggleDrawer() {
    const isOpening = !UI.drawer.classList.contains('open');
    UI.drawer.classList.toggle('open');
    UI.scrim.classList.toggle('open');
    if (window.innerWidth <= 840) {
        document.body.style.overflow = isOpening ? 'hidden' : '';
    }
}

function closeDrawer() {
    UI.drawer.classList.remove('open');
    UI.scrim.classList.remove('open');
    document.body.style.overflow = '';
}

function orchestrateElements(container) {
    if (!container) return;

    const currentRoot = window.innerWidth > 840 ? document.querySelector('.main-content') : null;
    if (animationObserver) {
        animationObserver.disconnect();
        animationObserver = null;
    }
    if (true) {
        if (!animationObserver) animationObserver = new IntersectionObserver((entries, obs) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    const target = entry.target;
                    requestAnimationFrame(() => {
                        target.classList.add('visible');
                        setTimeout(() => {
                            target.classList.add('interactive');
                        }, 600);
                    });
                    obs.unobserve(target);
                }
            });
        }, {
            root: currentRoot,
            rootMargin: '0px 0px -50px 0px',
            threshold: 0.1
        });
    }

    const targets = container.querySelectorAll('.hero-section > *, .info-card, .markdown-body h2, .markdown-body p, .markdown-body li, .accordion-item');

    targets.forEach((el, index) => {
        el.classList.remove('visible', 'reveal-item', 'interactive', 'anim-slide-up', 'anim-zoom-in', 'anim-slide-left', 'anim-pop');
        void el.offsetWidth; // リフローを強制

        el.classList.add('reveal-item');

        el.classList.add('anim-slide-up');

        requestAnimationFrame(() => {
            animationObserver.unobserve(el);
            animationObserver.observe(el);
        });
    });
}

async function lazyLoadAccordionContent(contentDiv) {
    if (!contentDiv || contentDiv.innerHTML.trim() !== '' || !contentDiv.dataset.file) {
        return; // 既に読み込み済みか、ファイル指定がない場合は何もしない
    }

    const rawPath = contentDiv.dataset.file;
    const encodedPath = rawPath.split('/').map(encodeURIComponent).join('/');
    const url = `contents/${encodedPath}`;
    const loadContent = () => renderMarkdownContent(url, contentDiv, loadContent);
    await loadContent();
}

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
                    const timer = setTimeout(() => onOpenEnd(null), 400);
                });
            } else {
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

function controlledRetry(actionFn) {
    const now = Date.now();
    let lastRetry = 0;
    try {
        lastRetry = parseInt(localStorage.getItem('last_retry_timestamp') || '0', 10);
    } catch (e) {}

    if (now - lastRetry < RETRY_COOLDOWN_MS) {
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

    container.classList.remove('show');

    container.textContent = '';
    const msgSpan = document.createElement('span');
    msgSpan.className = 'snackbar-text';
    msgSpan.textContent = message;
    container.appendChild(msgSpan);
    if (actionLabel) {
        const actionBtn = document.createElement('button');
        actionBtn.id = 'snackbar-action-btn';
        actionBtn.className = 'snackbar-action';
        actionBtn.textContent = actionLabel;
        container.appendChild(actionBtn);
    }

    const actionBtn = container.querySelector('#snackbar-action-btn');
    if (actionBtn && actionFn) {
        actionBtn.onclick = (e) => {
            e.preventDefault();
            container.classList.remove('show');
            controlledRetry(actionFn);
        };
    }

    requestAnimationFrame(() => {
        container.classList.add('show');
    });

    if (container.timer) clearTimeout(container.timer);
    container.timer = setTimeout(() => {
        container.classList.remove('show');
    }, 5000);
}

function getSkeletonUI(type = 'detail') {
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

                rows.sort((a, b) => {
                    const aText = a.cells[index].textContent.trim();
                    const bText = b.cells[index].textContent.trim();
                    return isAscending ?
                        aText.localeCompare(bText, undefined, {
                            numeric: true
                        }) :
                        bText.localeCompare(aText, undefined, {
                            numeric: true
                        });
                });

                headers.forEach(h => h.dataset.order = '');
                header.dataset.order = isAscending ? 'asc' : 'desc';

                tbody.style.opacity = '0';
                setTimeout(() => {
                    tbody.append(...rows);
                    tbody.style.opacity = '1';
                }, 150);
            });
        });
    });
}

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

            const prevOverflow = document.body.style.overflow;
            let closed = false;
            const close = () => {
                if (closed) return;
                closed = true;
                overlay.classList.remove('active');
                overlay.addEventListener('transitionend', () => {
                    if (document.body.contains(overlay)) document.body.removeChild(overlay);
                    document.body.style.overflow = prevOverflow;
                    document.removeEventListener('keydown', onKeyDown);
                }, {
                    once: true
                });
            };
            const onKeyDown = (e) => {
                if (e.key === 'Escape') close();
            }; // Escape で閉じる
            overlay.addEventListener('click', close);
            document.addEventListener('keydown', onKeyDown);
            setTimeout(() => overlay.classList.add('active'), 10);
        });
    });
}

function _wrapTablesInDOM(element) {
    element.querySelectorAll('table').forEach(table => {
        if (table.parentElement && table.parentElement.classList.contains('table-wrapper')) return;
        const wrapper = document.createElement('div');
        wrapper.className = 'table-wrapper';
        table.parentNode.insertBefore(wrapper, table);
        wrapper.appendChild(table);
    });
}

async function renderMarkdownContent(url, targetElement, onRetry) {
    targetElement.innerHTML = getSkeletonUI('detail');
    try {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const mdText = await res.text();
        const rawHTML = marked.parse(mdText);
        const sanitizedHTML = DOMPurify.sanitize(rawHTML);
        const parser = new DOMParser();
        const doc = parser.parseFromString(sanitizedHTML, 'text/html');
        doc.querySelectorAll('blockquote').forEach(bq => {
            bq.style.position = 'relative';
            const icon = document.createElement('span');
            icon.className = 'material-symbols-outlined';
            icon.textContent = 'format_quote';
            icon.style.cssText = 'position: absolute; top: -12px; left: 24px; background: var(--md-sys-color-primary); color: var(--md-sys-color-on-primary); width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; border-radius: var(--shape-small); font-size: 20px;';
            bq.insertBefore(icon, bq.firstChild);
        });
        _wrapTablesInDOM(doc.body);
        targetElement.replaceChildren(...Array.from(doc.body.childNodes));
        enableTableSorting(targetElement);
        setupImageFallback(targetElement);
        enableImageLightbox(targetElement);
        return mdText;
    } catch (err) {
        console.error(err);
        targetElement.innerHTML = `<div class="error-state">
            <span class="material-symbols-outlined">error</span>
            <p>コンテンツの取得に失敗しました。</p>
        </div>`;
        if (onRetry) showSnackbar('コンテンツの取得に失敗', '再試行', onRetry);
        return null;
    }
}

async function loadContent() { // Bug 1: asyncキーワードを維持
    if (animationObserver) {
        animationObserver.disconnect();
        animationObserver = null;
    }

    UI.mainContent.classList.add('loading');
    setTimeout(async () => {
        UI.mainContent.scrollTo({
            top: 0,
            behavior: 'instant'
        });
        if (window.innerWidth <= 840) closeDrawer();

        const hash = window.location.hash || '#home';
        const [baseHash, subPath] = hash.slice(1).split('/');

        updateActiveNav('#' + baseHash); // Bug 1: '#'+baseHashの形式を維持

        if (hash === '#home' || hash === '') {
            UI.homeView.style.display = 'flex';
            UI.contentContainer.style.display = 'none';
            document.title = 'ホーム | 鹿児島県立甲南高等学校';
        } else {
            UI.homeView.style.display = 'none';
            UI.contentContainer.style.display = 'block';

            const sectionDir = sectionMap[baseHash] || baseHash;
            const pageTitleBase = sectionTitles[baseHash] || 'ページ';

            if (!subPath) {
                UI.contentContainer.innerHTML = `<div class="content-wrapper"><h1 class="section-title">${pageTitleBase}</h1><div class="list-controls">${getSkeletonUI('list-controls')}</div><div id="accordion-list-container" class="accordion-list">${getSkeletonUI('accordion-list')}</div></div>`;
            } else {
                UI.contentContainer.innerHTML = `<div class="detail-header"><button class="back-btn" id="back-btn-detail"><span class="material-symbols-outlined">arrow_back</span></button><h2 class="detail-title skeleton skeleton-title" style="width: 60%; margin: 0;"></h2></div><div class="detail-body">${getSkeletonUI('detail')}</div>`;
                UI.contentContainer.querySelector('#back-btn-detail')?.addEventListener('click', handleBackAction);
            }

            try {
                const directories = await fetchDirectories();

                if (!directories[sectionDir] || directories[sectionDir].length === 0) {
                    throw new Error('Section empty or not found');
                }

                if (!subPath) {
                    const currentItems = directories[sectionDir];

                    const years = [...new Set(currentItems.map(item => {
                        const match = item.modified ? item.modified.match(/(\d{4})/) : null;
                        return match ? match[1] : null;
                    }).filter(y => y))].sort((a, b) => b - a);

                    let listHTML = `<div class="content-wrapper"><h1 class="section-title">${pageTitleBase}</h1>`;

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
                                <span class="material-symbols-outlined" style="position: absolute; right: 16px; top: 50%; transform: translateY(-50%); color: var(--md-sys-color-on-surface-variant); pointer-events: none; font-size: 24px;">expand_more</span>
                            </div>
                            <div class="select-wrapper">
                                <span class="material-symbols-outlined select-icon">calendar_month</span>
                                <select id="filter-year-select" class="control-select" aria-label="期間で絞り込み">
                                    <option value="all">すべての期間</option>
                                    ${years.map(y => `<option value="${y}">${y}年</option>`).join('')}
                                </select>
                                <span class="material-symbols-outlined" style="position: absolute; right: 16px; top: 50%; transform: translateY(-50%); color: var(--md-sys-color-on-surface-variant); pointer-events: none; font-size: 24px;">expand_more</span>
                            </div>
                        </div>
                    </div>`;

                    listHTML += `<div id="accordion-list-container" class="accordion-list"></div></div>`;
                    UI.contentContainer.innerHTML = listHTML;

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
                        orchestrateElements(container);

                        updateSentinel(container);
                    };

                    const renderList = () => {
                        const container = document.getElementById('accordion-list-container');
                        if (!container) return;

                        const searchInput = document.getElementById('list-search-input');
                        const searchTerm = searchInput ? searchInput.value.toLowerCase() : '';
                        const sortType = document.getElementById('sort-select').value;
                        const filterYear = document.getElementById('filter-year-select').value;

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

                        filtered.sort((a, b) => {
                            const tA = a.timestamp || 0;
                            const tB = b.timestamp || 0;

                            if (sortType === 'date-desc') return tB - tA;
                            if (sortType === 'date-asc') return tA - tB;
                            if (sortType === 'name-asc') return getCollator().compare(a.name, b.name);
                            return 0;
                        });

                        currentFilteredItems = filtered;
                        renderBatch(container, true);
                    };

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

                    const searchInput = document.getElementById('list-search-input');
                    const clearBtn = document.getElementById('search-clear-btn');

                    if (searchInput) {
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

                    renderList();

                    document.title = `${pageTitleBase} | 鹿児島県立甲南高等学校`;
                    enableTableSorting(UI.contentContainer);
                    enableImageLightbox(UI.contentContainer);

                } else {
                    let targetFile = decodeURIComponent(subPath);
                    if (!targetFile.endsWith('.md')) targetFile += '.md';

                    const item = directories[sectionDir].find(i => i.file === targetFile);
                    if (!item) throw new Error('File not found');

                    UI.contentContainer.innerHTML = `
                        <div class="detail-header">
                            <button class="back-btn" id="back-btn-detail">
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
                        const mdText = await renderMarkdownContent(url, bodyDiv, loadDetailContent);
                        if (!mdText) return;

                        const lines = mdText.split('\n');
                        const headingMatch = lines.find(l => l.match(/^#\s+(.+)/));
                        const pageTitle = headingMatch ? headingMatch.match(/^#\s+(.+)/)[1] : item.name;
                        const descLine = lines.find(l => l.trim().length > 0 && !l.startsWith('#')) || '';
                        const _rawDesc = descLine.replace(/[\[\]#*`]/g, '');
                        const pageDesc = _rawDesc.length > 120 ? _rawDesc.slice(0, 120) + '...' : _rawDesc;

                        document.title = `${pageTitle} | 鹿児島県立甲南高等学校`;
                        const metaDesc = document.querySelector('meta[name="description"]');
                        if (metaDesc) metaDesc.setAttribute('content', pageDesc);

                        orchestrateElements(bodyDiv);
                    }
                    loadDetailContent();
                }

            } catch (err) {
                console.error(err);
                UI.contentContainer.innerHTML = `<h2>エラー</h2><p>ページの読み込みに失敗しました（${err.message}）。</p>`;
                document.title = `エラー | 鹿児島県立甲南高等学校`;
            }
        }
        UI.mainContent.classList.remove('loading');
        orchestrateElements(UI.mainContent);
    }, 250); // Match CSS transition duration
}

function updateActiveNav(activeHash) {
    const navItems = document.querySelectorAll('.nav-item');
    const indicator = document.getElementById('nav-indicator');
    let activeItem = null;

    const currentBase = activeHash.split('/')[0];

    navItems.forEach(item => {
        const itemHref = item.getAttribute('href');
        const isActive = itemHref === currentBase;
        item.classList.toggle('active', isActive);
        if (isActive) activeItem = item;
        const icon = item.querySelector('.material-symbols-outlined');
        if (icon) {
            icon.style.fontVariationSettings = isActive ? "'FILL' 1" : "'FILL' 0";
        }
    });

    if (!indicator) return;

    if (!activeItem) {
        indicator.style.opacity = '0';
        return;
    }

    document.fonts.ready.then(() => {
        const top = activeItem.offsetTop;
        const height = activeItem.offsetHeight;
        indicator.style.transform = `translateY(${top}px)`;
        indicator.style.height = `${height}px`;
        indicator.style.opacity = '1';
    });
}

function initThemeButtons() {
    document.querySelectorAll('.theme-toggle-btn').forEach(btn => {
        btn.addEventListener('click', unifiedThemeController);
        btn.addEventListener('keydown', unifiedThemeController);
    });
}
window.addEventListener('DOMContentLoaded', () => {
    initTheme();
    loadContent();
    initThemeButtons(); // これを必ず呼ぶ

    requestAnimationFrame(() => document.body.classList.remove('no-transition'));
});

window.addEventListener('hashchange', () => loadContent()); // Bug 1: アロー関数でラップしてHashChangeEventが引数に渡らないようにする

function handleBackAction() {
    const hash = window.location.hash || '#home';
    const baseHash = hash.slice(1).split('/')[0];
    if (history.length > 1 && document.referrer && new URL(document.referrer).origin === location.origin) {
        window.history.back();
    } else {
        location.hash = '#' + (sectionMap[baseHash] !== undefined ? baseHash : 'home');
    }
};

if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js', {
            scope: './'
        }).then(reg => {
            console.log('SW registered');
            // If the SW is updated, automatically refresh the page to show new UI
            reg.addEventListener('updatefound', () => {
                const newWorker = reg.installing;
                newWorker.addEventListener('statechange', () => {
                    if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                        console.log('New update available, reloading...');
                        window.location.reload();
                    }
                });
            });
        }).catch(err => console.log('SW registration failed', err));
    });
}

if (menuBtn) menuBtn.addEventListener('click', toggleDrawer);

UI.scrim.addEventListener('click', closeDrawer);

UI.contentContainer.addEventListener('toggle', async (e) => {
    if (e.target.tagName !== 'DETAILS') return;

    const details = e.target;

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
        const loadAccordionContent = () => renderMarkdownContent(url, contentDiv, loadAccordionContent);
        loadAccordionContent();
    }
}, {
    capture: true
});

document.addEventListener('DOMContentLoaded', () => {
    const scrollTopBtn = document.getElementById('scroll-top-btn');
    if (scrollTopBtn) {
        scrollTopBtn.addEventListener('click', () => {
            window.scrollTo({
                top: 0,
                behavior: 'smooth'
            });
            UI.mainContent.scrollTo({
                top: 0,
                behavior: 'smooth'
            });
        });
    }
});

document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-hash]');
    if (btn) location.hash = btn.dataset.hash;
});

document.addEventListener('DOMContentLoaded', () => {
    const mobileScrollBtn = document.getElementById('mobile-scroll-top-btn');
    if (mobileScrollBtn) {
        mobileScrollBtn.addEventListener('click', () => {
            window.scrollTo({
                top: 0,
                behavior: 'smooth'
            });
            UI.mainContent.scrollTo({
                top: 0,
                behavior: 'smooth'
            });
        });
    }
});
