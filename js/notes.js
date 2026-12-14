const NotesModule = (() => {
  function renderMath(el) {
    if (window.renderMathInElement) {
      window.renderMathInElement(el, {
        delimiters: [
          { left: "$$", right: "$$", display: true },
          { left: "$", right: "$", display: false }
        ],
        throwOnError: false
      });
    }
  }

  function renderMarkdownWithMath(mdText, container) {
    const mathBlocks = [];
    const protectedText = mdText.replace(/(\$\$[\s\S]*?\$\$|\$[^\n$]+?\$)/g, (m) => {
      mathBlocks.push(m);
      return `%%%MATH${mathBlocks.length - 1}%%%`;
    });
    let html = marked.parse(protectedText);
    html = html.replace(/%%%MATH(\d+)%%%/g, (_, i) => mathBlocks[i]);
    container.innerHTML = html;
    renderMath(container);
  }

  async function open(file, title, rootEl) {
    rootEl.innerHTML = `<p>Đang tải tài liệu...</p>`;
    try {
      const res = await fetch(`content/notes/${file}?t=${Date.now()}`);
      if (!res.ok) throw new Error("Không tìm thấy file kiến thức.");
      const md = await res.text();
      rootEl.innerHTML = `
        <div class="toolbar">
          <a href="#" class="btn-outline" style="text-decoration:none;">← Quay lại trang chủ</a>
          <span class="badge">${title || ""}</span>
        </div>
        <article class="panel markdown-body" id="note-content"></article>
      `;
      renderMarkdownWithMath(md, document.getElementById("note-content"));
    } catch (err) {
      rootEl.innerHTML = `<div class="panel"><p>Lỗi: ${err.message}</p><a href="#">Quay lại</a></div>`;
    }
  }

  return { open, renderMarkdownWithMath, renderMath };
})();