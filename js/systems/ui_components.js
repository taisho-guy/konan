// js/systems/ui_components.js
// UIコンポーネント (テーブルソート・ライトボックス)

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
                    return isAscending ?
                        aText.localeCompare(bText, undefined, {
                            numeric: true
                        }) :
                        bText.localeCompare(aText, undefined, {
                            numeric: true
                        });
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
