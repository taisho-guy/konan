// js/systems/theme.js
// テーマ切り替えシステム

/**
 * 1. テーマ・パーソナライゼーション
 */
function initTheme() {
    try {
        // プライベートブラウジング等でlocalStorageが使えない場合のエラーを捕捉
        const savedTheme = (window._cachedTheme = window._cachedTheme || localStorage.getItem('theme')) ||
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
        window._cachedTheme = theme;
        setTimeout(() => localStorage.setItem('theme', theme), 0); // 非同期IO化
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
