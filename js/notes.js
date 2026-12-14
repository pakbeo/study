const NotesModule = (() => {
  let fontScale = Number(localStorage.getItem("studyhub_font") || "1");
  let scrollHandler = null;

  function cleanup() {
    if (scrollHandler) {
      window.removeEventListener("scroll", scrollHandler);
      scrollHandler = null;
    }
  }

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

  function applyFont(contentEl) {
    contentEl.style.setProperty("--note-size", `${fontScale}rem`);
    localStorage.setItem("studyhub_font", String(fontScale));
  }

  async function open(file, subject, rootEl) {
    cleanup();
    rootEl.innerHTML = `<div class="panel"><p>Đang tải tài liệu...</p></div>`;
    try {
      const res = await fetch(`content/notes/${file}?t=${Date.now()}`);
      if (!res.ok) throw new Error("Không tìm thấy file kiến thức.");
      const md = await res.text();

      rootEl.innerHTML = `
        <div class="read-progress" id="read-progress"></div>
        <div class="toolbar">
          <a href="#" class="btn-outline btn-sm">← Trang chủ</a>
          <div class="font-controls">
            <span class="badge badge-note">${subject || "Kiến thức"}</span>
            <button class="btn-outline btn-sm" id="font-dec" title="Thu nhỏ chữ">A-</button>
            <button class="btn-outline btn-sm" id="font-inc" title="Phóng to chữ">A+</button>
          </div>
        </div>
        <div class="toc-box" id="note-toc"></div>
        <article class="panel markdown-body" id="note-content"></article>
      `;

      const contentEl = document.getElementById("note-content");
      applyFont(contentEl);
      renderMarkdownWithMath(md, contentEl);
      buildTOC(contentEl, document.getElementById("note-toc"));

      document.getElementById("font-dec").onclick = () => {
        fontScale = Math.max(0.85, +(fontScale - 0.08).toFixed(2));
        applyFont(contentEl);
      };
      document.getElementById("font-inc").onclick = () => {
        fontScale = Math.min(1.3, +(fontScale + 0.08).toFixed(2));
        applyFont(contentEl);
      };

      const bar = document.getElementById("read-progress");
      scrollHandler = () => {
        const docH = document.documentElement.scrollHeight - window.innerHeight;
        const pct = docH > 0 ? Math.min(100, Math.max(0, (window.scrollY / docH) * 100)) : 0;
        if (bar) bar.style.width = `${pct}%`;
      };
      window.addEventListener("scroll", scrollHandler, { passive: true });
      window.scrollTo({ top: 0 });
    } catch (err) {
      rootEl.innerHTML = `<div class="panel"><p>Lỗi: ${err.message}</p><a href="#" class="btn-outline btn-sm">Quay lại</a></div>`;
    }
  }

  return { open, renderMarkdownWithMath, renderMath, cleanup };
})();