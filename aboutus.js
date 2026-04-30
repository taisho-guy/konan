// aboutus.js
// プロフィールページ専用の軽量スクリプト
// テーマ切替とアニメーション初期化のみを担当

const UI = {
    html: document.documentElement,
    body: document.body
};

function applyTheme(theme) {
    const isDark = theme === 'dark';
    UI.html.setAttribute('data-theme', theme);
    try {
        localStorage.setItem('theme', theme);
    } catch (e) {}

    const iconEl = document.querySelector('.theme-icon');
    if (iconEl) {
        iconEl.innerText = isDark ? 'light_mode' : 'dark_mode';
    }
}

function initTheme() {
    let savedTheme = 'light';
    try {
        savedTheme = localStorage.getItem('theme') || (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    } catch (e) {}
    applyTheme(savedTheme);
}

document.addEventListener('DOMContentLoaded', () => {
    initTheme();

    const themeBtn = document.querySelector('.theme-toggle-btn');
    if (themeBtn) {
        themeBtn.addEventListener('click', () => {
            const currentTheme = UI.html.getAttribute('data-theme');
            const nextTheme = currentTheme === 'dark' ? 'light' : 'dark';
            UI.body.classList.add('theme-transitioning');
            applyTheme(nextTheme);
            setTimeout(() => {
                UI.body.classList.remove('theme-transitioning');
            }, 250);
        });
    }

    requestAnimationFrame(() => {
        document.body.classList.remove('no-transition');
    });
});
