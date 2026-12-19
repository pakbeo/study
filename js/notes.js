const NotesModule = (() => {
  let fontScale = Number(localStorage.getItem("studyhub_font") || "1");
  let scrollHandler = null;
  let searchMarks = [];
  let currentMarkIdx = -1;

  function cleanup() {
    if (scrollHandler) {
      window.removeEventListener("scroll", scrollHandler);
      scrollHandler = null;
    }
    searchMarks = [];
    currentMarkIdx = -1;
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

  function clearHighlights(container) {
    container.querySelectorAll("mark.note-hl").forEach((mark) => {
      mark.replaceWith(document.createTextNode(mark.textContent));
    });
    container.normalize();
    searchMarks = [];
    currentMarkIdx = -1;
  }

  function highlightInNote(container, query) {
    clearHighlights(container);
    const q = query.trim();
    if (q.length < 2) return 0;

    const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(escaped, "gi");
    const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!node.nodeValue || !node.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        if (node.parentElement?.closest(".katex, script, style, mark")) return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });

    const textNodes = [];
    let n;
    while ((n = walker.nextNode())) textNodes.push(n);

    textNodes.forEach((node) => {
      const text = node.nodeValue;
      regex.lastIndex = 0;
      if (!regex.test(text)) return;
      regex.lastIndex = 0;

      const frag = document.createDocumentFragment();
      let lastIdx = 0;
      let match;
      while ((match = regex.exec(text)) !== null) {
        if (match.index > lastIdx) {
          frag.appendChild(document.createTextNode(text.slice(lastIdx, match.index)));
        }
        const mark = document.createElement("mark");
        mark.className = "note-hl";
        mark.textContent = match[0];
        frag.appendChild(mark);
        searchMarks.push(mark);
        lastIdx = match.index + match[0].length;
      }
      if (lastIdx < text.length) {
        frag.appendChild(document.createTextNode(text.slice(lastIdx)));
      }
      node.parentNode.replaceChild(frag, node);
    });

    if (searchMarks.length > 0) {
      jumpToMark(0);
    }
    return searchMarks.length;
  }

  function jumpToMark(idx) {
    if (!searchMarks.length) return;
    if (currentMarkIdx >= 0 && searchMarks[currentMarkIdx]) {
      searchMarks[currentMarkIdx].classList.remove("current");
    }
    currentMarkIdx = (idx + searchMarks.length) % searchMarks.length;
    const target = searchMarks[currentMarkIdx];
    target.classList.add("current");
    target.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function buildTOC(contentEl, tocContainer) {
    const headings = contentEl.querySelectorAll("h2");
    if (headings.length < 1) {
      tocContainer.innerHTML = `<div style="font-size:0.82rem;color:var(--muted);">Tài liệu này chưa có mục lớn (H2).</div>`;
      return [];
    }
    const linksHtml = Array.from(headings)
      .map((h, i) => {
        const id = `note-sec-${i}`;
        h.id = id;
        return `<a href="javascript:void(0)" data-target="${id}">${window.StudyStore.escapeHtml(h.textContent)}</a>`;
      })
      .join("");

    tocContainer.innerHTML = `<div class="toc-links">${linksHtml}</div>`;
    tocContainer.querySelectorAll("a").forEach((a) => {
      a.onclick = () => {
        const el = document.getElementById(a.dataset.target);
        if (el) el.scrollIntoView({ behavior: "smooth" });
      };
    });
    return Array.from(headings);
  }

  function applyFont(contentEl) {
    contentEl.style.setProperty("--note-size", `${fontScale}rem`);
    localStorage.setItem("studyhub_font", String(fontScale));
  }

  async function open(file, item, rootEl) {
    cleanup();
    const subject = item?.subject || "Kiến thức";
    const title = item?.title || file;
    const esc = window.StudyStore.escapeHtml;

    rootEl.innerHTML = `<div class="panel"><p>Đang tải tài liệu...</p></div>`;
    try {
      const res = await fetch(`content/notes/${file}?t=${Date.now()}`);
      if (!res.ok) throw new Error("Không tìm thấy file kiến thức.");
      const md = await res.text();

      window.StudyStore.setRecent({
        type: "note",
        subject,
        title,
        href: `#note=${encodeURIComponent(file)}`
      });

      const isRead = window.StudyStore.isNoteRead(file);
      const manifest = window.StudyStore.getManifest();
      const relatedQuizzes = (manifest.quizzes || []).filter((q) => q.subject === subject);

      rootEl.innerHTML = `
        <div class="read-progress" id="read-progress"></div>

        <nav class="breadcrumb">
          <a href="#">Trang chủ</a>
          <span>/</span>
          <a href="#subject=${encodeURIComponent(subject)}">${esc(subject)}</a>
          <span>/</span>
          <span class="crumb-current">${esc(title)}</span>
        </nav>

        <div class="toolbar">
          <a href="#subject=${encodeURIComponent(subject)}" class="btn-outline btn-sm">← Môn ${esc(subject)}</a>
          <div class="font-controls">
            <button class="btn-outline btn-sm ${isRead ? "active-ok" : ""}" id="btn-toggle-read">
              ${isRead ? "✓ Đã học xong" : "Đánh dấu đã học"}
            </button>
            <button class="btn-outline btn-sm" id="font-dec" title="Thu nhỏ chữ">A-</button>
            <button class="btn-outline btn-sm" id="font-inc" title="Phóng to chữ">A+</button>
          </div>
        </div>

        <div class="note-layout">
          <aside class="note-sidebar">
            <div class="toc-title">Tìm trong bài</div>
            <div class="note-search-box">
              <input type="text" class="note-search-input" id="note-search-input" placeholder="Gõ từ khóa..." />
              <button class="btn-outline btn-sm" id="note-search-next" title="Kết quả tiếp" style="padding:5px 8px;display:none;">↓</button>
            </div>
            <div id="note-search-meta" style="font-size:0.76rem;color:var(--muted);margin:-8px 0 12px;"></div>

            <div class="toc-title">Mục lục bài học</div>
            <div id="note-toc"></div>
          </aside>

          <div>
            <article class="panel markdown-body" id="note-content"></article>

            ${relatedQuizzes.length ? `
              <div class="related-box">
                <div class="section-head" style="margin-top:0;">
                  <div class="section-head-left">
                    <h2>Luyện tập ngay môn ${esc(subject)}</h2>
                    <span class="count-pill">${relatedQuizzes.length} đề</span>
                  </div>
                </div>
                <div class="grid">
                  ${relatedQuizzes
                    .map(
                      (q) => `
                    <a class="card" href="#quiz=${encodeURIComponent(q.file)}">
                      <div class="card-top"><span class="badge">${esc(q.subject)}</span></div>
                      <h3>${esc(q.title)}</h3>
                      <p>${esc(q.desc || "")}</p>
                      <div class="card-foot"><span>Làm đề ngay</span><span>→</span></div>
                    </a>`
                    )
                    .join("")}
                </div>
              </div>
            ` : ""}
          </div>
        </div>
      `;

      const contentEl = document.getElementById("note-content");
      applyFont(contentEl);
      renderMarkdownWithMath(md, contentEl);
      const headings = buildTOC(contentEl, document.getElementById("note-toc"));

      // Toggle read button
      const readBtn = document.getElementById("btn-toggle-read");
      readBtn.onclick = () => {
        const nowRead = window.StudyStore.toggleNoteRead(file);
        readBtn.classList.toggle("active-ok", nowRead);
        readBtn.textContent = nowRead ? "✓ Đã học xong" : "Đánh dấu đã học";
        window.showToast(nowRead ? "Đã lưu tiến độ học bài này!" : "Đã bỏ đánh dấu đã học");
      };

      // Font scale
      document.getElementById("font-dec").onclick = () => {
        fontScale = Math.max(0.85, +(fontScale - 0.08).toFixed(2));
        applyFont(contentEl);
      };
      document.getElementById("font-inc").onclick = () => {
        fontScale = Math.min(1.3, +(fontScale + 0.08).toFixed(2));
        applyFont(contentEl);
      };

      // Search inside note
      const searchInput = document.getElementById("note-search-input");
      const searchNextBtn = document.getElementById("note-search-next");
      const searchMeta = document.getElementById("note-search-meta");
      let searchDebounce = null;

      searchInput.oninput = () => {
        clearTimeout(searchDebounce);
        searchDebounce = setTimeout(() => {
          const val = searchInput.value;
          const total = highlightInNote(contentEl, val);
          if (val.trim().length < 2) {
            searchMeta.textContent = "";
            searchNextBtn.style.display = "none";
          } else {
            searchMeta.textContent = total ? `Tìm thấy ${total} vị trí` : "Không có kết quả khớp";
            searchNextBtn.style.display = total > 1 ? "inline-flex" : "none";
          }
        }, 200);
      };
      searchNextBtn.onclick = () => jumpToMark(currentMarkIdx + 1);

      // Reading progress & Active TOC highlight
      const bar = document.getElementById("read-progress");
      const tocLinks = Array.from(document.querySelectorAll("#note-toc a"));
      scrollHandler = () => {
        const docH = document.documentElement.scrollHeight - window.innerHeight;
        const pct = docH > 0 ? Math.min(100, Math.max(0, (window.scrollY / docH) * 100)) : 0;
        if (bar) bar.style.width = `${pct}%`;

        let activeIdx = 0;
        headings.forEach((h, i) => {
          if (h.getBoundingClientRect().top <= 130) activeIdx = i;
        });
        tocLinks.forEach((a, i) => a.classList.toggle("active", i === activeIdx));
      };
      window.addEventListener("scroll", scrollHandler, { passive: true });
      window.scrollTo({ top: 0 });
    } catch (err) {
      rootEl.innerHTML = `<div class="panel"><p>Lỗi: ${esc(err.message)}</p><a href="#" class="btn-outline btn-sm">Quay lại</a></div>`;
    }
  }

  return { open, renderMarkdownWithMath, renderMath, cleanup };
})();