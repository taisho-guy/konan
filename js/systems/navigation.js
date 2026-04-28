// js/systems/navigation.js
// ナビゲーション・ドロワー制御

// --- Mobile Navigation Logic ---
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
