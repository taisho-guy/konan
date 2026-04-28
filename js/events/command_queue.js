// js/events/command_queue.js
// トップレベルイベントリスナー登録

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
}, {
    capture: true
});
