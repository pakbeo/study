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
    const protectedText = String(mdText || "").replace(/(\$\$[\s\S]*?\$\$|\$[^\n$]+?\$)/g, (m) => {
      mathBlocks.push(m);
      return `%%%MATH${mathBlocks.length - 1}%%%`;
    });
    let html = marked.parse(protectedText);
    html = html.replace(/%%%MATH(\d+)%%%/g, (_, i) => mathBlocks[i]);
    container.innerHTML = html;
    renderMath(container);
  }

  function buildTOC(contentEl, tocContainer) {
    const headings = contentEl.querySelectorAll("h2");
    if (headings.length < 2) {
      tocContainer.style.display = "none";
      return;
    }
    const linksHtml = Array.from(headings)
      .map((h, i) => {
        const id = `note-sec-${i}`;
        h.id = id;
        return `<a href="javascript:void(0)" data-target="${id}">${h.textContent}</a>`;
      })
      .join("");

    tocContainer.innerHTML = `
      <div class="toc-title">Mục lục nhanh</div>
      <div class="toc-links">${linksHtml}</div>
    `;
    tocContainer.querySelectorAll("a").forEach((a) => {
      a.onclick = () => {
        const el = document.getElementById(a.dataset.target);
        if (el) el.scrollIntoView({ behavior: "smooth" });
      };
    });
  }

  async function open(file, subject, rootEl) {
    rootEl.innerHTML = `<div class="panel"><p>Đang tải tài liệu...</p></div>`;
    try {
      const res = await fetch(`content/notes/${file}?t=${Date.now()}`);
      if (!res.ok) throw new Error("Không tìm thấy file kiến thức.");
      const md = await res.text();

      rootEl.innerHTML = `
        <div class="toolbar">
          <a href="#" class="btn-outline btn-sm">← Trang chủ</a>
          <span class="badge badge-note">${subject || "Kiến thức"}</span>
        </div>
        <div class="toc-box" id="note-toc"></div>
        <article class="panel markdown-body" id="note-content"></article>
      `;

      const contentEl = document.getElementById("note-content");
      renderMarkdownWithMath(md, contentEl);
      buildTOC(contentEl, document.getElementById("note-toc"));
      window.scrollTo({ top: 0 });
    } catch (err) {
      rootEl.innerHTML = `<div class="panel"><p>Lỗi: ${err.message}</p><a href="#" class="btn-outline btn-sm">Quay lại</a></div>`;
    }
  }

  return { open, renderMarkdownWithMath, renderMath };
})();