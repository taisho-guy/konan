// js/systems/animation.js
// アニメーション・アコーディオン制御

function orchestrateElements(container) {
    if (!container) return;

    // ビューポート変化時にrootを再評価するためObserverを毎回再生成
    const currentRoot = window.innerWidth > 840 ? document.querySelector('.main-content') : null;
    if (animationObserver) {
        animationObserver.disconnect();
        animationObserver = null;
    }
    if (true) {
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
            root: currentRoot,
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
