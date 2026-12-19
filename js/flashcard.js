const FlashcardsModule = (() => {
  let deckKey = "";
  let currentSubject = "";
  let currentTitle = "";
  let currentDesc = "";
  let sourceQuizFile = "";
  let allCards = [];
  let cards = [];
  let currentIdx = 0;
  let isFlipped = false;
  let activeTopic = "Tất cả";
  let activeStatus = "all"; // "all" | "unseen" | "review" | "known"
  let keyHandler = null;

  function cleanup() {
    if (keyHandler) {
      window.removeEventListener("keydown", keyHandler);
      keyHandler = null;
    }
  }

  function makeCardId(key, idx, text) {
    const raw = `${key}::${idx}::${String(text || "").slice(0, 60)}`;
    let hash = 0;
    for (let i = 0; i < raw.length; i++) {
      hash = (hash * 31 + raw.charCodeAt(i)) | 0;
    }
    return `fc_${Math.abs(hash).toString(36)}`;
  }

  function extractTopic(q) {
    if (q.topic) return q.topic;
    if (q.lesson) return q.lesson;
    const text = String(q.question || q.front || "");
    const baiMatch = text.match(/^\[\s*(Bài\s*\d+|Chương\s*\d+|Chủ đề\s*\d+)/i);
    if (baiMatch) return baiMatch[1].replace(/\s+/g, " ");
    if (/^\[\s*(P\s*1|P\.?\s*I(?!I)|Phần\s*1|Phần\s*I(?!I))/i.test(text)) return "Phần I";
    if (/^\[\s*(P\s*2|P\.?\s*II(?!I)|Phần\s*2|Phần\s*II(?!I))/i.test(text)) return "Phần II";
    if (/^\[\s*(P\s*3|P\.?\s*III|Phần\s*3|Phần\s*III)/i.test(text)) return "Phần III";
    return "Tổng hợp";
  }

  function formatInline(str) {
    if (!str) return "";
    const math = [];
    let safe = String(str).replace(/(\$\$[\s\S]*?\$\$|\$[^\n$]+?\$)/g, (m) => {
      math.push(m);
      return `%%%M${math.length - 1}%%%`;
    });
    safe = safe
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.+?)\*/g, "<em>$1</em>");
    return safe.replace(/%%%M(\d+)%%%/g, (_, i) => math[i]);
  }

  function shuffleArray(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function getProgressMap() {
    if (window.StudyStore?.getFlashcardProgress) {
      return window.StudyStore.getFlashcardProgress(deckKey);
    }
    try {
      const all = JSON.parse(localStorage.getItem("studyhub_flashcards") || "{}");
      return all[deckKey] || {};
    } catch (_) {
      return {};
    }
  }

  function setCardStatus(cardId, status) {
    if (window.StudyStore?.setFlashcardStatus) {
      window.StudyStore.setFlashcardStatus(deckKey, cardId, status);
      return;
    }
    try {
      const all = JSON.parse(localStorage.getItem("studyhub_flashcards") || "{}");
      if (!all[deckKey]) all[deckKey] = {};
      all[deckKey][cardId] = status;
      localStorage.setItem("studyhub_flashcards", JSON.stringify(all));
    } catch (_) {}
  }

  function clearDeckProgress() {
    if (window.StudyStore?.clearFlashcardProgress) {
      window.StudyStore.clearFlashcardProgress(deckKey);
      return;
    }
    try {
      const all = JSON.parse(localStorage.getItem("studyhub_flashcards") || "{}");
      delete all[deckKey];
      localStorage.setItem("studyhub_flashcards", JSON.stringify(all));
    } catch (_) {}
  }

  function convertQuizToCards(questions, file) {
    const letters = ["A", "B", "C", "D", "E", "F"];
    return (questions || []).map((q, idx) => {
      const type = q.type || "mcq";
      let frontHtml = `<div class="fc-question">${formatInline(q.question)}</div>`;
      let backAnswerHtml = "";

      if (type === "mcq" && Array.isArray(q.options)) {
        frontHtml += `<ul class="fc-options-preview">${q.options
          .map((opt, oi) => `<li><strong>${letters[oi]}.</strong> ${formatInline(opt)}</li>`)
          .join("")}</ul>`;
        const ansText = q.options[q.answer] ?? "";
        backAnswerHtml = `<div class="fc-answer-pill">Đáp án ${letters[q.answer] || ""}: ${formatInline(ansText)}</div>`;
      } else if (type === "tf" && Array.isArray(q.statements)) {
        frontHtml += `<ul class="fc-options-preview">${q.statements
          .map((st, si) => `<li><strong>${String.fromCharCode(97 + si)})</strong> ${formatInline(st.text)}</li>`)
          .join("")}</ul>`;
        backAnswerHtml = `<div class="fc-tf-key">${q.statements
          .map(
            (st, si) =>
              `<span class="fc-tf-chip ${st.answer ? "is-true" : "is-false"}">${String.fromCharCode(97 + si)}) ${
                st.answer ? "Đúng" : "Sai"
              }</span>`
          )
          .join("")}</div>`;
      } else if (type === "short") {
        const accepted = Array.isArray(q.answer) ? q.answer[0] : q.answer;
        backAnswerHtml = `<div class="fc-answer-pill">Đáp án: ${formatInline(String(accepted ?? ""))}</div>`;
      }

      return {
        id: makeCardId(file, idx, q.question),
        topic: extractTopic(q),
        typeLabel: { mcq: "Trắc nghiệm", tf: "Đúng / Sai", short: "Trả lời ngắn" }[type] || "Thẻ nhớ",
        frontHtml,
        backAnswerHtml,
        explain: q.explain || ""
      };
    });
  }

  function convertCustomDeckToCards(rawCards, file) {
    return (rawCards || []).map((c, idx) => ({
      id: makeCardId(file, idx, c.front),
      topic: c.topic || "Tổng hợp",
      typeLabel: c.tag || "Flashcard",
      frontHtml: `<div class="fc-question">${formatInline(c.front)}</div>`,
      backAnswerHtml: `<div class="fc-answer-pill">${formatInline(c.back)}</div>`,
      explain: c.note || c.explain || ""
    }));
  }

  function getFilteredCards() {
    const progress = getProgressMap();
    return allCards.filter((c) => {
      const topicOk = activeTopic === "Tất cả" || c.topic === activeTopic;
      const st = progress[c.id] || "unseen";
      const statusOk =
        activeStatus === "all" ||
        (activeStatus === "known" && st === "known") ||
        (activeStatus === "review" && st === "review") ||
        (activeStatus === "unseen" && st !== "known");
      return topicOk && statusOk;
    });
  }

  function renderCardOnly() {
    const stageEl = document.getElementById("fc-stage");
    const posEl = document.getElementById("fc-pos");
    const prevBtn = document.getElementById("fc-prev");
    const nextBtn = document.getElementById("fc-next");
    const barFill = document.getElementById("fc-session-fill");
    if (!stageEl) return;

    if (!cards.length) {
      stageEl.innerHTML = `
        <div class="panel fc-empty">
          <h3>Không còn thẻ nào trong bộ lọc này!</h3>
          <p style="color:var(--muted);">Bạn đã xem xong hoặc lọc hết các thẻ ở mục này. Hãy chuyển sang "Tất cả" hoặc chọn bài khác.</p>
          <button class="btn btn-sm" id="fc-show-all-btn">Hiện tất cả thẻ (${allCards.length})</button>
        </div>
      `;
      document.getElementById("fc-show-all-btn").onclick = () => {
        activeTopic = "Tất cả";
        activeStatus = "all";
        cards = getFilteredCards();
        currentIdx = 0;
        isFlipped = false;
        render(document.getElementById("app"));
      };
      if (posEl) posEl.textContent = "0 / 0";
      if (prevBtn) prevBtn.disabled = true;
      if (nextBtn) nextBtn.disabled = true;
      if (barFill) barFill.style.width = "100%";
      return;
    }

    if (currentIdx >= cards.length) currentIdx = cards.length - 1;
    if (currentIdx < 0) currentIdx = 0;

    const card = cards[currentIdx];
    const progress = getProgressMap();
    const status = progress[card.id] || "unseen";
    const esc = window.StudyStore.escapeHtml;

    const statusBadge =
      status === "known"
        ? `<span class="badge badge-score">✓ Đã thuộc</span>`
        : status === "review"
        ? `<span class="badge badge-draft">↺ Cần ôn lại</span>`
        : `<span class="badge badge-muted">Mới</span>`;

    stageEl.innerHTML = `
      <div class="fc-scene" id="fc-scene">
        <div class="fc-card ${isFlipped ? "is-flipped" : ""}" id="fc-card" tabindex="0" role="button" aria-label="Nhấn để lật thẻ">
          <div class="fc-face fc-front">
            <div class="fc-face-top">
              <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                <span class="q-num">Thẻ ${currentIdx + 1}/${cards.length}</span>
                <span class="q-topic-tag">${esc(card.topic)}</span>
                <span class="q-type-tag">${esc(card.typeLabel)}</span>
              </div>
              ${statusBadge}
            </div>
            <div class="fc-face-body">${card.frontHtml}</div>
            <div class="fc-face-hint">Nhấn vào thẻ hoặc bấm <strong>Space</strong> để xem đáp án ↻</div>
          </div>

          <div class="fc-face fc-back">
            <div class="fc-face-top">
              <span class="badge badge-score">Đáp án & Lời giải</span>
              ${statusBadge}
            </div>
            <div class="fc-face-body">
              ${card.backAnswerHtml}
              <div class="fc-explain" id="fc-explain-box"></div>
            </div>
            <div class="fc-face-hint">Chọn <strong>Cần ôn (1)</strong> hoặc <strong>Đã thuộc (2)</strong> bên dưới</div>
          </div>
        </div>
      </div>
    `;

    const explainBox = document.getElementById("fc-explain-box");
    if (card.explain && explainBox) {
      NotesModule.renderMarkdownWithMath(`**Giải thích:** ${card.explain}`, explainBox);
    } else if (explainBox) {
      explainBox.style.display = "none";
    }
    NotesModule.renderMath(stageEl);

    document.getElementById("fc-card").onclick = () => toggleFlip();

    if (posEl) posEl.textContent = `Thẻ ${currentIdx + 1} / ${cards.length}`;
    if (prevBtn) prevBtn.disabled = currentIdx <= 0;
    if (nextBtn) nextBtn.disabled = currentIdx >= cards.length - 1;
    if (barFill) {
      const pct = Math.round(((currentIdx + 1) / cards.length) * 100);
      barFill.style.width = `${pct}%`;
    }
  }

  function toggleFlip() {
    if (!cards.length) return;
    isFlipped = !isFlipped;
    document.getElementById("fc-card")?.classList.toggle("is-flipped", isFlipped);
  }

  function markCurrent(status) {
    if (!cards.length) return;
    const card = cards[currentIdx];
    setCardStatus(card.id, status);

    if (activeStatus === "unseen" && status === "known") {
      cards.splice(currentIdx, 1);
      if (currentIdx >= cards.length) currentIdx = Math.max(0, cards.length - 1);
    } else if (activeStatus === "review" && status === "known") {
      cards.splice(currentIdx, 1);
      if (currentIdx >= cards.length) currentIdx = Math.max(0, cards.length - 1);
    } else if (currentIdx < cards.length - 1) {
      currentIdx++;
    } else {
      window.showToast("Đã hết lượt thẻ hiện tại!");
    }

    isFlipped = false;
    updateSummaryCounters();
    renderCardOnly();
  }

  function updateSummaryCounters() {
    const progress = getProgressMap();
    let known = 0;
    let review = 0;
    allCards.forEach((c) => {
      if (progress[c.id] === "known") known++;
      else if (progress[c.id] === "review") review++;
    });
    const pct = allCards.length ? Math.round((known / allCards.length) * 100) : 0;
    const statEl = document.getElementById("fc-mastery-text");
    if (statEl) {
      statEl.textContent = `Đã thuộc ${known}/${allCards.length} thẻ (${pct}%) • Cần ôn: ${review}`;
    }
    const chipAll = document.getElementById("fc-st-all");
    const chipUnseen = document.getElementById("fc-st-unseen");
    const chipReview = document.getElementById("fc-st-review");
    const chipKnown = document.getElementById("fc-st-known");
    if (chipAll) chipAll.textContent = `Tất cả (${allCards.length})`;
    if (chipUnseen) chipUnseen.textContent = `Chưa thuộc (${allCards.length - known})`;
    if (chipReview) chipReview.textContent = `Cần ôn (${review})`;
    if (chipKnown) chipKnown.textContent = `Đã thuộc (${known})`;
  }

  function render(rootEl) {
    cleanup();
    const esc = window.StudyStore.escapeHtml;
    const topicCounts = new Map();
    allCards.forEach((c) => topicCounts.set(c.topic, (topicCounts.get(c.topic) || 0) + 1));
    const topics = ["Tất cả", ...topicCounts.keys()];
    const hasMultipleTopics = topicCounts.size > 1;

    rootEl.innerHTML = `
      <nav class="breadcrumb">
        <a href="#">Trang chủ</a>
        <span>/</span>
        <a href="#subject=${encodeURIComponent(currentSubject)}">${esc(currentSubject)}</a>
        <span>/</span>
        <span class="crumb-current">Flashcards • ${esc(currentTitle)}</span>
      </nav>

      <div class="toolbar">
        <a href="#subject=${encodeURIComponent(currentSubject)}" class="btn-outline btn-sm">← Môn ${esc(currentSubject)}</a>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          ${sourceQuizFile ? `<a href="#quiz=${encodeURIComponent(sourceQuizFile)}" class="btn-outline btn-sm">Làm đề Quiz này →</a>` : ""}
          <button class="btn-outline btn-sm" id="fc-shuffle">Xáo trộn thẻ</button>
          <button class="btn-outline btn-sm" id="fc-reset-progress">Đặt lại đã thuộc</button>
        </div>
      </div>

      <div class="quiz-header-card">
        <div class="quiz-header-top">
          <div>
            <span class="badge badge-note" style="margin-bottom:6px;">Chế độ Flashcards</span>
            <h2>${esc(currentTitle)}</h2>
            <p>${esc(currentDesc)}</p>
          </div>
        </div>
        <div class="progress-meta">
          <span id="fc-mastery-text"></span>
          <strong id="fc-pos"></strong>
        </div>
        <div class="progress-track"><div class="progress-fill" id="fc-session-fill"></div></div>
      </div>

      <div class="topic-filter-box">
        <div class="topic-row">
          <span class="topic-row-label">Trạng thái:</span>
          <button class="chip-xs ${activeStatus === "all" ? "active" : ""}" id="fc-st-all" data-fcst="all"></button>
          <button class="chip-xs ${activeStatus === "unseen" ? "active" : ""}" id="fc-st-unseen" data-fcst="unseen"></button>
          <button class="chip-xs ${activeStatus === "review" ? "active" : ""}" id="fc-st-review" data-fcst="review"></button>
          <button class="chip-xs ${activeStatus === "known" ? "active" : ""}" id="fc-st-known" data-fcst="known"></button>
        </div>

        ${hasMultipleTopics ? `
          <div class="topic-row">
            <span class="topic-row-label">Phân bài:</span>
            ${topics
              .map((t) => {
                const cnt = t === "Tất cả" ? allCards.length : topicCounts.get(t);
                return `<button class="chip-xs ${t === activeTopic ? "active" : ""}" data-fctopic="${esc(t)}">${esc(t)} (${cnt})</button>`;
              })
              .join("")}
          </div>
        ` : ""}
      </div>

      <div id="fc-stage"></div>

      <div class="fc-controls">
        <button class="btn-outline" id="fc-prev">← Trước</button>
        <div class="fc-rate-group">
          <button class="btn-outline fc-btn-review" id="fc-mark-review">↺ Cần ôn lại</button>
          <button class="btn fc-btn-known" id="fc-mark-known">✓ Đã thuộc</button>
        </div>
        <button class="btn-outline" id="fc-next">Tiếp →</button>
      </div>

      <div class="kbd-hint">
        Phím tắt: <strong>Space</strong> lật thẻ • <strong>← / →</strong> chuyển thẻ • <strong>1</strong> Cần ôn • <strong>2</strong> Đã thuộc
      </div>
    `;

    updateSummaryCounters();
    renderCardOnly();

    document.getElementById("fc-prev").onclick = () => {
      if (currentIdx > 0) {
        currentIdx--;
        isFlipped = false;
        renderCardOnly();
      }
    };
    document.getElementById("fc-next").onclick = () => {
      if (currentIdx < cards.length - 1) {
        currentIdx++;
        isFlipped = false;
        renderCardOnly();
      }
    };
    document.getElementById("fc-mark-review").onclick = () => markCurrent("review");
    document.getElementById("fc-mark-known").onclick = () => markCurrent("known");

    document.getElementById("fc-shuffle").onclick = () => {
      cards = shuffleArray(cards);
      currentIdx = 0;
      isFlipped = false;
      renderCardOnly();
      window.showToast("Đã xáo trộn thứ tự thẻ!");
    };

    document.getElementById("fc-reset-progress").onclick = () => {
      if (!confirm("Đặt lại toàn bộ trạng thái Đã thuộc / Cần ôn của bộ thẻ này?")) return;
      clearDeckProgress();
      cards = getFilteredCards();
      currentIdx = 0;
      isFlipped = false;
      updateSummaryCounters();
      renderCardOnly();
      window.showToast("Đã đặt lại tiến độ bộ thẻ.");
    };

    document.querySelectorAll("[data-fcst]").forEach((btn) => {
      btn.onclick = () => {
        activeStatus = btn.dataset.fcst;
        document.querySelectorAll("[data-fcst]").forEach((b) => b.classList.toggle("active", b.dataset.fcst === activeStatus));
        cards = getFilteredCards();
        currentIdx = 0;
        isFlipped = false;
        renderCardOnly();
      };
    });

    document.querySelectorAll("[data-fctopic]").forEach((btn) => {
      btn.onclick = () => {
        activeTopic = btn.dataset.fctopic;
        document.querySelectorAll("[data-fctopic]").forEach((b) => b.classList.toggle("active", b.dataset.fctopic === activeTopic));
        cards = getFilteredCards();
        currentIdx = 0;
        isFlipped = false;
        renderCardOnly();
      };
    });

    keyHandler = (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.code === "Space") {
        e.preventDefault();
        toggleFlip();
      } else if (e.key === "ArrowLeft" && currentIdx > 0) {
        currentIdx--;
        isFlipped = false;
        renderCardOnly();
      } else if (e.key === "ArrowRight" && currentIdx < cards.length - 1) {
        currentIdx++;
        isFlipped = false;
        renderCardOnly();
      } else if (e.key === "1") {
        markCurrent("review");
      } else if (e.key === "2") {
        markCurrent("known");
      }
    };
    window.addEventListener("keydown", keyHandler);
  }

  async function openFromQuiz(file, item, rootEl) {
    cleanup();
    deckKey = `quiz:${file}`;
    sourceQuizFile = file;
    currentSubject = item?.subject || "Ôn tập";
    activeTopic = "Tất cả";
    activeStatus = "all";
    currentIdx = 0;
    isFlipped = false;

    rootEl.innerHTML = `<div class="panel"><p>Đang chuẩn bị bộ thẻ Flashcards...</p></div>`;
    try {
      const res = await fetch(`content/quizzes/${file}?t=${Date.now()}`);
      if (!res.ok) throw new Error("Không tìm thấy dữ liệu đề để tạo thẻ.");
      const data = await res.json();

      currentTitle = item?.title || data.title || file;
      currentDesc = data.description || "Lật thẻ để ôn nhanh lý thuyết, đáp án và lời giải chi tiết.";
      allCards = convertQuizToCards(data.questions, file);
      cards = getFilteredCards();

      window.StudyStore.setRecent({
        type: "flashcards",
        subject: currentSubject,
        title: `Flashcards: ${currentTitle}`,
        href: `#flashcards=quiz:${encodeURIComponent(file)}`
      });

      render(rootEl);
      window.scrollTo({ top: 0 });
    } catch (err) {
      rootEl.innerHTML = `<div class="panel"><p>Lỗi: ${window.StudyStore.escapeHtml(err.message)}</p><a href="#" class="btn-outline btn-sm">Quay lại</a></div>`;
    }
  }

  async function openDeck(file, item, rootEl) {
    cleanup();
    deckKey = `deck:${file}`;
    sourceQuizFile = "";
    currentSubject = item?.subject || "Ôn tập";
    activeTopic = "Tất cả";
    activeStatus = "all";
    currentIdx = 0;
    isFlipped = false;

    rootEl.innerHTML = `<div class="panel"><p>Đang tải bộ Flashcards...</p></div>`;
    try {
      const res = await fetch(`content/flashcards/${file}?t=${Date.now()}`);
      if (!res.ok) throw new Error("Không tìm thấy file Flashcards.");
      const data = await res.json();

      currentTitle = item?.title || data.title || file;
      currentDesc = data.description || "";
      allCards = convertCustomDeckToCards(data.cards, file);
      cards = getFilteredCards();

      window.StudyStore.setRecent({
        type: "flashcards",
        subject: currentSubject,
        title: `Flashcards: ${currentTitle}`,
        href: `#flashcards=deck:${encodeURIComponent(file)}`
      });

      render(rootEl);
      window.scrollTo({ top: 0 });
    } catch (err) {
      rootEl.innerHTML = `<div class="panel"><p>Lỗi: ${window.StudyStore.escapeHtml(err.message)}</p><a href="#" class="btn-outline btn-sm">Quay lại</a></div>`;
    }
  }

  return { openFromQuiz, openDeck, cleanup };
})();