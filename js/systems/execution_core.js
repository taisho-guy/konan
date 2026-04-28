// js/systems/execution_core.js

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
}

function closeDrawer() {
    UI.drawer.classList.remove('open');
    UI.scrim.classList.remove('open');
}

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
