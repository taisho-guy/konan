// js/systems/markdown_renderer.js
// Markdown→DOMレンダリング共通処理 (string regex禁止・DOMParser使用)

function _wrapTablesInDOM(element) {
    element.querySelectorAll('table').forEach(table => {
        if (table.parentElement && table.parentElement.classList.contains('table-wrapper')) return;
        const wrapper = document.createElement('div');
        wrapper.className = 'table-wrapper';
        table.parentNode.insertBefore(wrapper, table);
        wrapper.appendChild(table);
    });
}

// url: フェッチ先URL
// targetElement: 結果を書き込むDOM要素
// onRetry: 失敗時にSnackbarへ渡す再試行コールバック
// 戻り値: 成功時はmdTextの文字列、失敗時はnull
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
