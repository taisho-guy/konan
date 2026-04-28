// js/systems/snackbar.js
// スナックバー・リトライ制御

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
