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
  let autoFlipTimer = null;
  let sessionAttempts = new Map(); // cardId -> attempt result

  function clearAutoFlip() {
    if (autoFlipTimer) {
      clearTimeout(autoFlipTimer);
      autoFlipTimer = null;
    }
  }

  function cleanup() {
    clearAutoFlip();
    if (keyHandler) {
      window.removeEventListener("keydown", keyHandler);
      keyHandler = null;
    }
  }

  function normalize(str) {
    return String(str || "").trim().replace(/,/g, ".").replace(/\s+/g, "").toLowerCase();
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
    return (questions || []).map((q, idx) => {
      const type = q.type || "mcq";
      return {
        id: makeCardId(file, idx, q.question),
        type,
        topic: extractTopic(q),
        typeLabel: { mcq: "Trắc nghiệm", tf: "Đúng / Sai", short: "Trả lời ngắn" }[type] || "Thẻ nhớ",
        question: q.question || "",
        options: Array.isArray(q.options) ? q.options : [],
        statements: Array.isArray(q.statements) ? q.statements : [],
        answer: q.answer,
        explain: q.explain || ""
      };
    });
  }

  function convertCustomDeckToCards(rawCards, file) {
    return (rawCards || []).map((c, idx) => ({
      id: makeCardId(file, idx, c.front),
      type: "custom",
      topic: c.topic || "Tổng hợp",
      typeLabel: c.tag || "Flashcard",
      question: c.front || "",
      backText: c.back || "",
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

  function buildFrontHtml(card, attempt) {
    const letters = ["A", "B", "C", "D", "E", "F"];
    let html = `<div class="fc-question">${formatInline(card.question)}</div>`;

    if (card.type === "mcq") {
      html += `<div class="fc-opt-list">`;
      card.options.forEach((opt, oi) => {
        let cls = "fc-opt-btn";
        if (attempt) {
          cls += " is-locked";
          if (oi === card.answer) cls += " is-correct";
          else if (oi === attempt.chosen) cls += " is-wrong";
        }
        html += `
          <button type="button" class="${cls}" data-oi="${oi}" ${attempt ? "disabled" : ""}>
            <span class="fc-opt-letter">${letters[oi]}</span>
            <span class="fc-opt-text">${formatInline(opt)}</span>
          </button>
        `;
      });
      html += `</div>`;
    } else if (card.type === "tf") {
      html += `<div class="fc-tf-list">`;
      card.statements.forEach((st, si) => {
        const picked = attempt?.picks?.[si];
        let rowCls = "fc-tf-item";
        if (attempt) {
          rowCls += picked === st.answer ? " is-correct" : " is-wrong";
        }
        html += `
          <div class="${rowCls}" data-si="${si}">
            <div class="fc-tf-stmt"><strong>${String.fromCharCode(97 + si)})</strong> ${formatInline(st.text)}</div>
            <div class="fc-tf-btns">
              <button type="button" class="fc-tf-pick ${picked === true ? "selected" : ""}" data-si="${si}" data-val="true" ${attempt ? "disabled" : ""}>Đúng</button>
              <button type="button" class="fc-tf-pick ${picked === false ? "selected" : ""}" data-si="${si}" data-val="false" ${attempt ? "disabled" : ""}>Sai</button>
            </div>
          </div>
        `;
      });
      html += `</div>`;
      if (!attempt) {
        html += `<div class="fc-check-row"><button type="button" class="btn btn-sm" id="fc-check-tf">Kiểm tra & Lật thẻ</button></div>`;
      }
    } else if (card.type === "short") {
      const esc = window.StudyStore.escapeHtml;
      const val = attempt ? esc(attempt.inputText || "") : "";
      html += `
        <div class="fc-short-box">
          <input type="text" class="short-input" id="fc-short-input" value="${val}" placeholder="Nhập đáp án rồi nhấn Enter..." ${attempt ? "disabled" : ""} />
          ${!attempt ? `<button type="button" class="btn btn-sm" id="fc-check-short">Kiểm tra</button>` : ""}
        </div>
      `;
    }
    return html;
  }

  function buildBackFeedbackHtml(card, attempt) {
    if (!attempt) return "";
    const letters = ["A", "B", "C", "D", "E", "F"];
    const esc = window.StudyStore.escapeHtml;

    if (card.type === "mcq") {
      const chosenText = formatInline(card.options[attempt.chosen] ?? "");
      if (attempt.isCorrect) {
        return `<div class="fc-result-banner is-ok">✓ Chính xác! Bạn đã chọn <strong>${letters[attempt.chosen]}.</strong> ${chosenText}</div>`;
      }
      return `<div class="fc-result-banner is-err">✗ Bạn đã chọn sai: <strong>${letters[attempt.chosen]}.</strong> ${chosenText}</div>`;
    }

    if (card.type === "tf") {
      const rightCount = attempt.rightCount;
      const total = card.statements.length;
      const cls = rightCount === total ? "is-ok" : "is-err";
      const itemsHtml = card.statements
        .map((st, si) => {
          const picked = attempt.picks[si];
          const pickedStr = picked === true ? "Đúng" : picked === false ? "Sai" : "Chưa chọn";
          const ok = picked === st.answer;
          return `<span class="fc-tf-compare ${ok ? "ok" : "err"}">${String.fromCharCode(97 + si)}) Bạn chọn: <strong>${pickedStr}</strong> ${ok ? "✓" : "✗"}</span>`;
        })
        .join("");
      return `
        <div class="fc-result-banner ${cls}">
          <div>${rightCount === total ? "✓ Chính xác cả" : "✗ Bạn làm đúng"} <strong>${rightCount}/${total} ý</strong></div>
          <div class="fc-tf-compare-list">${itemsHtml}</div>
        </div>
      `;
    }

    if (card.type === "short") {
      const shown = esc(attempt.inputText || "(bỏ trống)");
      if (attempt.isCorrect) {
        return `<div class="fc-result-banner is-ok">✓ Chính xác! Bạn đã nhập: <strong>${shown}</strong></div>`;
      }
      return `<div class="fc-result-banner is-err">✗ Chưa đúng! Bạn đã nhập: <strong>${shown}</strong></div>`;
    }
    return "";
  }

  function buildBackAnswerHtml(card) {
    const letters = ["A", "B", "C", "D", "E", "F"];
    if (card.type === "mcq") {
      const ansText = card.options[card.answer] ?? "";
      return `<div class="fc-answer-pill">Đáp án đúng (${letters[card.answer] || ""}): ${formatInline(ansText)}</div>`;
    }
    if (card.type === "tf") {
      return `<div class="fc-tf-key">${card.statements
        .map(
          (st, si) =>
            `<span class="fc-tf-chip ${st.answer ? "is-true" : "is-false"}">${String.fromCharCode(97 + si)}) ${
              st.answer ? "Đúng" : "Sai"
            }</span>`
        )
        .join("")}</div>`;
    }
    if (card.type === "short") {
      const accepted = Array.isArray(card.answer) ? card.answer[0] : card.answer;
      return `<div class="fc-answer-pill">Đáp án đúng: ${formatInline(String(accepted ?? ""))}</div>`;
    }
    return `<div class="fc-answer-pill">${formatInline(card.backText || "")}</div>`;
  }

  function handleMcqPick(card, oi) {
    if (sessionAttempts.has(card.id)) return;
    const isCorrect = oi === card.answer;
    sessionAttempts.set(card.id, { type: "mcq", chosen: oi, isCorrect });

    // Highlight immediately on front face before flipping
    document.querySelectorAll(".fc-opt-btn").forEach((btn) => {
      const idx = Number(btn.dataset.oi);
      btn.disabled = true;
      btn.classList.add("is-locked");
      if (idx === card.answer) btn.classList.add("is-correct");
      else if (idx === oi && !isCorrect) btn.classList.add("is-wrong");
    });

    // Inject feedback into back face
    const fbEl = document.getElementById("fc-back-feedback");
    if (fbEl) {
      fbEl.innerHTML = buildBackFeedbackHtml(card, sessionAttempts.get(card.id));
      NotesModule.renderMath(fbEl);
    }
    const retryBtn = document.getElementById("fc-retry-card");
    if (retryBtn) retryBtn.style.display = "inline-flex";

    clearAutoFlip();
    autoFlipTimer = setTimeout(() => {
      isFlipped = true;
      document.getElementById("fc-card")?.classList.add("is-flipped");
    }, 520);
  }

  function renderCardOnly() {
    clearAutoFlip();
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
    const attempt = sessionAttempts.get(card.id) || null;
    const esc = window.StudyStore.escapeHtml;

    const statusBadge =
      status === "known"
        ? `<span class="badge badge-score">✓ Đã thuộc</span>`
        : status === "review"
        ? `<span class="badge badge-draft">↺ Cần ôn lại</span>`
        : `<span class="badge badge-muted">Mới</span>`;

    stageEl.innerHTML = `
      <div class="fc-scene" id="fc-scene">
        <div class="fc-card ${isFlipped ? "is-flipped" : ""}" id="fc-card" tabindex="0">
          <div class="fc-face fc-front">
            <div class="fc-face-top">
              <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;">
                <span class="q-num">Thẻ ${currentIdx + 1}/${cards.length}</span>
                <span class="q-topic-tag">${esc(card.topic)}</span>
                <span class="q-type-tag">${esc(card.typeLabel)}</span>
              </div>
              ${statusBadge}
            </div>
            <div class="fc-face-body">${buildFrontHtml(card, attempt)}</div>
            <div class="fc-face-hint">
              ${card.type === "custom" ? "Nhấn vào thẻ hoặc bấm <strong>Space</strong> để xem đáp án ↻" : "Chọn trực tiếp đáp án để kiểm tra — hoặc nhấn vùng trống / <strong>Space</strong> để lật xem luôn ↻"}
            </div>
          </div>

          <div class="fc-face fc-back">
            <div class="fc-face-top">
              <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
                <span class="badge badge-score">Đáp án & Lời giải</span>
                <button type="button" class="btn-outline btn-sm" id="fc-retry-card" style="padding:3px 9px;font-size:0.75rem;${attempt ? "" : "display:none;"}">Chọn lại thẻ này</button>
              </div>
              ${statusBadge}
            </div>
            <div class="fc-face-body">
              <div id="fc-back-feedback">${buildBackFeedbackHtml(card, attempt)}</div>
              ${buildBackAnswerHtml(card)}
              <div class="fc-explain" id="fc-explain-box"></div>
            </div>
            <div class="fc-face-hint">Chọn <strong>Cần ôn (1)</strong> hoặc <strong>Đã thuộc (2)</strong> bên dưới • Nhấn thẻ để lật lại</div>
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

    // Card flip on clicking empty areas
    document.getElementById("fc-card").onclick = (e) => {
      if (e.target.closest("button, input, label, .fc-short-box")) return;
      toggleFlip();
    };

    // Retry current card button
    const retryBtn = document.getElementById("fc-retry-card");
    if (retryBtn) {
      retryBtn.onclick = (e) => {
        e.stopPropagation();
        sessionAttempts.delete(card.id);
        isFlipped = false;
        renderCardOnly();
      };
    }

    // Bind MCQ option clicks
    if (card.type === "mcq") {
      stageEl.querySelectorAll(".fc-opt-btn").forEach((btn) => {
        btn.onclick = (e) => {
          e.stopPropagation();
          handleMcqPick(card, Number(btn.dataset.oi));
        };
      });
    }

    // Bind TF selection & check
    if (card.type === "tf" && !attempt) {
      const picks = {};
      stageEl.querySelectorAll(".fc-tf-pick").forEach((btn) => {
        btn.onclick = (e) => {
          e.stopPropagation();
          const si = Number(btn.dataset.si);
          const val = btn.dataset.val === "true";
          picks[si] = val;
          stageEl.querySelectorAll(`.fc-tf-pick[data-si="${si}"]`).forEach((b) => {
            b.classList.toggle("selected", b === btn);
          });
        };
      });

      const checkTfBtn = document.getElementById("fc-check-tf");
      if (checkTfBtn) {
        checkTfBtn.onclick = (e) => {
          e.stopPropagation();
          let rightCount = 0;
          card.statements.forEach((st, si) => {
            if (picks[si] === st.answer) rightCount++;
          });
          sessionAttempts.set(card.id, {
            type: "tf",
            picks,
            rightCount,
            isCorrect: rightCount === card.statements.length
          });
          isFlipped = true;
          renderCardOnly();
        };
      }
    }

    // Bind Short answer check
    if (card.type === "short" && !attempt) {
      const inp = document.getElementById("fc-short-input");
      const checkBtn = document.getElementById("fc-check-short");
      const submitShort = () => {
        const rawVal = inp ? inp.value.trim() : "";
        const accepted = Array.isArray(card.answer) ? card.answer : [card.answer];
        const isCorrect = rawVal.length > 0 && accepted.some((a) => normalize(a) === normalize(rawVal));
        sessionAttempts.set(card.id, { type: "short", inputText: rawVal, isCorrect });
        isFlipped = true;
        renderCardOnly();
      };
      if (checkBtn) {
        checkBtn.onclick = (e) => {
          e.stopPropagation();
          submitShort();
        };
      }
      if (inp) {
        inp.onclick = (e) => e.stopPropagation();
        inp.onkeydown = (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            submitShort();
          }
        };
      }
    }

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
    clearAutoFlip();
    isFlipped = !isFlipped;
    document.getElementById("fc-card")?.classList.toggle("is-flipped", isFlipped);
  }

  function markCurrent(status) {
    if (!cards.length) return;
    clearAutoFlip();
    const card = cards[currentIdx];
    setCardStatus(card.id, status);

    if ((activeStatus === "unseen" || activeStatus === "review") && status === "known") {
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
            <span class="badge badge-fc" style="margin-bottom:6px;">Flashcards Tương Tác</span>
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
        Phím tắt: <strong>1–4</strong> chọn A–D (mặt trước) • <strong>Space</strong> lật thẻ • <strong>1 / 2</strong> đánh dấu Cần ôn / Đã thuộc (mặt sau) • <strong>← / →</strong> chuyển thẻ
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
      sessionAttempts.clear();
      cards = shuffleArray(cards);
      currentIdx = 0;
      isFlipped = false;
      renderCardOnly();
      window.showToast("Đã xáo trộn thứ tự thẻ!");
    };

    document.getElementById("fc-reset-progress").onclick = () => {
      if (!confirm("Đặt lại toàn bộ trạng thái Đã thuộc / Cần ôn của bộ thẻ này?")) return;
      clearDeckProgress();
      sessionAttempts.clear();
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
      } else if (!isFlipped && ["1", "2", "3", "4"].includes(e.key)) {
        const card = cards[currentIdx];
        if (card && card.type === "mcq" && !sessionAttempts.has(card.id)) {
          const oi = Number(e.key) - 1;
          if (oi < card.options.length) handleMcqPick(card, oi);
        }
      } else if (isFlipped && e.key === "1") {
        markCurrent("review");
      } else if (isFlipped && e.key === "2") {
        markCurrent("known");
      }
    };
    window.addEventListener("keydown", keyHandler);
  }

  async function openFromQuiz(file, item, rootEl) {
    cleanup();
    sessionAttempts.clear();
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
      currentDesc = data.description || "Chọn đáp án trực tiếp hoặc lật thẻ để xem lời giải chi tiết.";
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
    sessionAttempts.clear();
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