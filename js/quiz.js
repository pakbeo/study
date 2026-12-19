const QuizModule = (() => {
  let currentFile = "";
  let currentSubject = "";
  let currentData = null;
  let originalQuestions = [];
  let questions = [];
  let isMistakeMode = false;

  let activeTopic = "Tất cả";
  let activeType = "all"; // "all" | "mcq" | "tf" | "short"
  let mode = "exam"; // "exam" | "practice"
  let viewMode = "all"; // "all" | "focus"
  let scoringMode = "thpt2025"; // "thpt2025" | "uniform"
  let timeLimitMin = 0; // 0 = count up, > 0 = countdown minutes

  let focusIdx = 0;
  let flagged = new Set();
  let gradedResults = new Map(); // idx -> { score, status }
  let isSubmitted = false;
  let showWrongOnly = false;
  let timerId = null;
  let keyHandler = null;
  let seconds = 0;
  let restoredDraftInfo = null;

  function cleanup() {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
    if (keyHandler) {
      window.removeEventListener("keydown", keyHandler);
      keyHandler = null;
    }
  }

  function normalize(str) {
    return String(str || "").trim().replace(/,/g, ".").replace(/\s+/g, "").toLowerCase();
  }

  function makeMistakeId(sourceFile, qText) {
    const raw = `${sourceFile}::${String(qText || "").slice(0, 120)}`;
    let hash = 0;
    for (let i = 0; i < raw.length; i++) {
      hash = (hash * 31 + raw.charCodeAt(i)) | 0;
    }
    return `m_${Math.abs(hash).toString(36)}`;
  }

  function extractTopic(q) {
    if (q.topic) return q.topic;
    if (q.lesson) return q.lesson;
    const text = String(q.question || "");
    const baiMatch = text.match(/^\[\s*(Bài\s*\d+|Chương\s*\d+|Chủ đề\s*\d+)/i);
    if (baiMatch) return baiMatch[1].replace(/\s+/g, " ");

    const partMatch = text.match(/^\[\s*(P\s*1|P\.?\s*I(?!I)|Phần\s*1|Phần\s*I(?!I))/i);
    if (partMatch) return "Phần I";
    const part2Match = text.match(/^\[\s*(P\s*2|P\.?\s*II(?!I)|Phần\s*2|Phần\s*II(?!I))/i);
    if (part2Match) return "Phần II";
    const part3Match = text.match(/^\[\s*(P\s*3|P\.?\s*III|Phần\s*3|Phần\s*III)/i);
    if (part3Match) return "Phần III";

    const typeMap = { mcq: "Trắc nghiệm", tf: "Đúng / Sai", short: "Trả lời ngắn" };
    return typeMap[q.type || "mcq"] || "Tổng hợp";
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

  function formatTime(sec) {
    const sAbs = Math.max(0, sec);
    const m = String(Math.floor(sAbs / 60)).padStart(2, "0");
    const s = String(sAbs % 60).padStart(2, "0");
    return `${m}:${s}`;
  }

  function shuffleArray(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function shuffleQuestionsAndOptions(list) {
    return shuffleArray(list).map((q) => {
      const type = q.type || "mcq";
      if (type !== "mcq" || !Array.isArray(q.options)) return { ...q };
      const mapped = q.options.map((text, idx) => ({ text, isCorrect: idx === q.answer }));
      const mixed = shuffleArray(mapped);
      return {
        ...q,
        options: mixed.map((x) => x.text),
        answer: mixed.findIndex((x) => x.isCorrect)
      };
    });
  }

  /* ---------- Answer State & Auto-save Draft ---------- */
  function readAnswerState(q, idx) {
    const type = q.type || "mcq";
    if (type === "mcq") {
      const checked = document.querySelector(`input[name="q-${idx}"]:checked`);
      return checked ? { state: "done", value: Number(checked.value) } : { state: "empty", value: null };
    }
    if (type === "tf") {
      const vals = {};
      let count = 0;
      q.statements.forEach((_, si) => {
        const c = document.querySelector(`input[name="tf-${idx}-${si}"]:checked`);
        if (c) {
          vals[si] = c.value;
          count++;
        }
      });
      if (count === 0) return { state: "empty", value: null };
      return { state: count === q.statements.length ? "done" : "partial", value: vals };
    }
    if (type === "short") {
      const inp = document.getElementById(`short-${idx}`);
      const v = inp ? inp.value.trim() : "";
      return v.length > 0 ? { state: "done", value: v } : { state: "empty", value: null };
    }
    return { state: "empty", value: null };
  }

  function hasAnyAnswer() {
    return questions.some((q, idx) => readAnswerState(q, idx).state !== "empty");
  }

  function persistDraft() {
    if (isMistakeMode || isSubmitted || !currentFile) return;
    if (questions.length !== originalQuestions.length) return;
    const answers = {};
    questions.forEach((q, idx) => {
      const st = readAnswerState(q, idx);
      if (st.state !== "empty") {
        answers[q._origIdx] = st.value;
      }
    });
    if (Object.keys(answers).length === 0) {
      window.StudyStore.clearDraft(currentFile);
      return;
    }
    const flaggedOrig = Array.from(flagged).map((i) => questions[i]?._origIdx).filter((v) => v !== undefined);
    window.StudyStore.saveDraft(currentFile, {
      answers,
      flagged: flaggedOrig,
      seconds,
      mode
    });
  }

  function applyDraftToDOM(draft) {
    if (!draft || !draft.answers) return 0;
    let restored = 0;
    questions.forEach((q, idx) => {
      const val = draft.answers[q._origIdx];
      if (val === undefined || val === null) return;
      const type = q.type || "mcq";
      if (type === "mcq") {
        const radio = document.querySelector(`input[name="q-${idx}"][value="${val}"]`);
        if (radio) { radio.checked = true; restored++; }
      } else if (type === "tf" && typeof val === "object") {
        let hit = false;
        Object.entries(val).forEach(([si, v]) => {
          const radio = document.querySelector(`input[name="tf-${idx}-${si}"][value="${v}"]`);
          if (radio) { radio.checked = true; hit = true; }
        });
        if (hit) restored++;
      } else if (type === "short") {
        const inp = document.getElementById(`short-${idx}`);
        if (inp) { inp.value = String(val); restored++; }
      }
    });

    if (Array.isArray(draft.flagged)) {
      const flagSet = new Set(draft.flagged);
      questions.forEach((q, idx) => {
        if (flagSet.has(q._origIdx)) {
          flagged.add(idx);
          document.getElementById(`flag-btn-${idx}`)?.classList.add("active");
          document.getElementById(`qbox-${idx}`)?.classList.add("is-flagged");
          document.getElementById(`nav-dot-${idx}`)?.classList.add("flagged");
        }
      });
    }
    return restored;
  }

  /* ---------- Timer ---------- */
  function startTimer(initialSec = 0) {
    if (timerId) clearInterval(timerId);
    seconds = initialSec;
    const renderClock = () => {
      const el = document.getElementById("quiz-timer");
      const pill = document.getElementById("timer-pill");
      if (!el) return;
      if (timeLimitMin > 0) {
        const remain = timeLimitMin * 60 - seconds;
        el.textContent = formatTime(remain);
        if (pill) pill.classList.toggle("urgent", remain <= 60);
        if (remain <= 0) {
          clearInterval(timerId);
          timerId = null;
          window.showToast("Hết giờ làm bài! Hệ thống tự động chấm điểm.");
          gradeAll();
        }
      } else {
        el.textContent = formatTime(seconds);
        if (pill) pill.classList.remove("urgent");
      }
    };
    renderClock();
    timerId = setInterval(() => {
      seconds++;
      renderClock();
    }, 1000);
  }

  /* ---------- Progress & Focus Mode ---------- */
  function updateProgress() {
    let answered = 0;
    questions.forEach((q, idx) => {
      const st = readAnswerState(q, idx).state;
      if (st === "done") answered++;
      const dot = document.getElementById(`nav-dot-${idx}`);
      if (dot && !gradedResults.has(idx)) {
        dot.classList.toggle("done", st === "done");
        dot.classList.toggle("in-progress", st === "partial");
      }
    });
    const pct = questions.length ? Math.round((answered / questions.length) * 100) : 0;
    const txt = document.getElementById("progress-text");
    const bar = document.getElementById("progress-fill");
    if (txt) txt.textContent = `Đã làm ${answered} / ${questions.length} câu (${pct}%)`;
    if (bar) bar.style.width = `${pct}%`;
  }

  function getVisibleIndices() {
    const res = [];
    questions.forEach((_, idx) => {
      const box = document.getElementById(`qbox-${idx}`);
      if (box && !box.classList.contains("hidden-item")) res.push(idx);
    });
    return res;
  }

  function updateFocusView() {
    const listEl = document.getElementById("quiz-list");
    const focusBar = document.getElementById("focus-nav-bar");
    const kbdHint = document.getElementById("kbd-hint");
    if (!listEl) return;

    const isFocus = viewMode === "focus";
    listEl.classList.toggle("focus-mode", isFocus);
    if (focusBar) focusBar.style.display = isFocus ? "flex" : "none";
    if (kbdHint) kbdHint.style.display = isFocus ? "block" : "none";

    document.querySelectorAll(".nav-dot").forEach((d) => d.classList.remove("current-focus"));
    if (!isFocus) return;

    const visible = getVisibleIndices();
    if (!visible.length) return;
    if (!visible.includes(focusIdx)) focusIdx = visible[0];

    questions.forEach((_, idx) => {
      const box = document.getElementById(`qbox-${idx}`);
      if (box) box.classList.toggle("focus-active", idx === focusIdx);
    });
    document.getElementById(`nav-dot-${focusIdx}`)?.classList.add("current-focus");

    const pos = visible.indexOf(focusIdx);
    const label = document.getElementById("focus-pos-label");
    const prevBtn = document.getElementById("focus-prev");
    const nextBtn = document.getElementById("focus-next");
    if (label) label.textContent = `Câu ${focusIdx + 1} (${pos + 1}/${visible.length})`;
    if (prevBtn) prevBtn.disabled = pos <= 0;
    if (nextBtn) nextBtn.disabled = pos >= visible.length - 1;
  }

  /* ---------- Grading ---------- */
  function lockQuestionInputs(idx) {
    const box = document.getElementById(`qbox-${idx}`);
    if (!box) return;
    box.querySelectorAll("input").forEach((inp) => { inp.disabled = true; });
    box.querySelectorAll(".opt").forEach((opt) => opt.classList.add("locked"));
    const checkBtn = box.querySelector(".btn-check-one");
    if (checkBtn) checkBtn.style.display = "none";
  }

  function gradeOne(idx) {
    if (gradedResults.has(idx)) {
      return gradedResults.get(idx).score;
    }

    const q = questions[idx];
    const type = q.type || "mcq";
    const dot = document.getElementById(`nav-dot-${idx}`);
    const box = document.getElementById(`qbox-${idx}`);
    let score = 0;
    let status = "wrong";

    if (type === "mcq") {
      const chosen = document.querySelector(`input[name="q-${idx}"]:checked`);
      q.options.forEach((_, oi) => {
        const el = document.getElementById(`opt-${idx}-${oi}`);
        el.classList.remove("correct", "wrong");
        if (oi === q.answer) el.classList.add("correct");
      });
      if (chosen) {
        const val = Number(chosen.value);
        if (val === q.answer) {
          score = 1;
          status = "correct";
        } else {
          document.getElementById(`opt-${idx}-${val}`).classList.add("wrong");
        }
      }
    } else if (type === "tf") {
      let rightCount = 0;
      q.statements.forEach((st, si) => {
        const row = document.getElementById(`tf-${idx}-${si}`);
        row.classList.remove("correct", "wrong");
        const chosen = document.querySelector(`input[name="tf-${idx}-${si}"]:checked`);
        const isCorrect = chosen && (chosen.value === "true") === st.answer;
        if (isCorrect) {
          row.classList.add("correct");
          rightCount++;
        } else {
          row.classList.add("wrong");
        }
        const textSpan = row.querySelector(".tf-text");
        if (textSpan && !textSpan.querySelector(".tf-ans-tag")) {
          const tag = document.createElement("span");
          tag.className = "tf-ans-tag";
          tag.textContent = `Đáp án: ${st.answer ? "Đúng" : "Sai"}`;
          textSpan.appendChild(tag);
        }
      });

      if (scoringMode === "thpt2025" && q.statements.length === 4) {
        score = [0, 0.1, 0.25, 0.5, 1][rightCount];
      } else {
        score = rightCount / q.statements.length;
      }
      status = rightCount === q.statements.length ? "correct" : rightCount > 0 ? "partial" : "wrong";
    } else if (type === "short") {
      const input = document.getElementById(`short-${idx}`);
      const fb = document.getElementById(`short-feedback-${idx}`);
      const accepted = Array.isArray(q.answer) ? q.answer : [q.answer];
      const isRight = accepted.some((a) => normalize(a) === normalize(input.value));
      if (isRight) {
        score = 1;
        status = "correct";
        fb.style.color = "var(--ok)";
        fb.textContent = "✓ Chính xác!";
      } else {
        fb.style.color = "var(--err)";
        fb.textContent = `✗ Đáp án đúng: ${accepted[0]}`;
      }
    }

    lockQuestionInputs(idx);
    gradedResults.set(idx, { score, status });

    if (dot) {
      dot.classList.remove("done", "in-progress", "correct", "wrong", "partial");
      dot.classList.add(status);
    }
    if (box) box.dataset.status = status;

    const exp = document.getElementById(`exp-${idx}`);
    if (exp) exp.style.display = "block";

    // Auto-record wrong questions to Mistake Bank
    if (!isMistakeMode && score < 1 && currentFile) {
      const { _origIdx, _topic, _mistakeId, ...cleanQ } = q;
      window.StudyStore.addMistake({
        id: makeMistakeId(currentFile, cleanQ.question),
        subject: currentSubject || "Khác",
        sourceFile: currentFile,
        sourceTitle: currentData?.title || currentFile,
        questionObj: cleanQ
      });
    }

    return score;
  }

  function applyWrongFilter() {
    questions.forEach((_, idx) => {
      const box = document.getElementById(`qbox-${idx}`);
      if (!box) return;
      if (showWrongOnly) {
        box.classList.toggle("hidden-item", box.dataset.status === "correct");
      } else {
        box.classList.remove("hidden-item");
      }
    });
    updateFocusView();
  }

  function gradeAll() {
    if (isSubmitted) return;
    isSubmitted = true;
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }

    let earned = 0;
    const missedQuestions = [];
    const masteredMistakeIds = [];

    questions.forEach((q, idx) => {
      const s = gradeOne(idx);
      earned += s;
      if (s < 1) missedQuestions.push(q);
      else if (isMistakeMode && q._mistakeId) masteredMistakeIds.push(q._mistakeId);
    });

    const total = questions.length;
    const score10 = total ? ((earned / total) * 10).toFixed(2) : "0.00";
    const isFullExam = !isMistakeMode && total === originalQuestions.length;

    if (isFullExam) {
      window.StudyStore.saveScore(currentFile, score10);
      window.StudyStore.clearDraft(currentFile);
    }

    const submitMain = document.getElementById("btn-submit");
    const submitSide = document.getElementById("btn-submit-side");
    if (submitMain) { submitMain.disabled = true; submitMain.textContent = "Đã nộp bài"; }
    if (submitSide) { submitSide.disabled = true; submitSide.textContent = "Đã nộp bài"; }

    const earnedStr = earned.toFixed(2).replace(/\.00$/, "");
    const timeStr = formatTime(seconds);

    document.getElementById("score-area").innerHTML = `
      <div class="score-card">
        <div>
          <div class="score-big">${score10} / 10 điểm</div>
          <div class="score-sub">
            Đạt ${earnedStr} / ${total} điểm câu • Thời gian: ${timeStr}
            ${scoringMode === "thpt2025" ? " • Thang Đúng/Sai THPT 2025" : ""}
            ${!isFullExam && !isMistakeMode ? " • (Phiên lọc bài — không ghi đè điểm cả đề)" : ""}
          </div>
        </div>
        <div class="score-actions">
          <button class="btn-outline btn-sm" id="btn-copy-score">Copy kết quả</button>
          ${isMistakeMode && masteredMistakeIds.length > 0 ? `<button class="btn btn-sm" id="btn-clear-mastered">Gỡ ${masteredMistakeIds.length} câu đã làm đúng khỏi sổ tay</button>` : ""}
          ${missedQuestions.length > 0 ? `
            <button class="btn-outline btn-sm" id="btn-filter-wrong">Xem câu chưa đúng (${missedQuestions.length})</button>
            <button class="btn-outline btn-sm" id="btn-retry-wrong">Ôn lại ${missedQuestions.length} câu sai</button>
          ` : `<span class="badge badge-score">Tuyệt đối 100%!</span>`}
          <button class="btn btn-sm" id="btn-retry-top">${isMistakeMode ? "Làm lại sổ tay" : "Làm lại đề này"}</button>
        </div>
      </div>
    `;

    document.getElementById("btn-copy-score").onclick = async () => {
      const summary = `${currentData.title}: ${score10}/10 điểm (${earnedStr}/${total}) • Thời gian ${timeStr}`;
      await navigator.clipboard.writeText(summary);
      window.showToast("Đã copy kết quả vào bộ nhớ tạm!");
    };

    const clearMasteredBtn = document.getElementById("btn-clear-mastered");
    if (clearMasteredBtn) {
      clearMasteredBtn.onclick = () => {
        window.StudyStore.removeMistakes(masteredMistakeIds);
        window.showToast(`Đã gỡ ${masteredMistakeIds.length} câu đã thuộc khỏi sổ tay!`);
        openMistakes(currentSubject || "Tất cả", document.getElementById("app"));
      };
    }

    const filterBtn = document.getElementById("btn-filter-wrong");
    if (filterBtn) {
      filterBtn.onclick = () => {
        showWrongOnly = !showWrongOnly;
        filterBtn.textContent = showWrongOnly
          ? `Hiện tất cả (${total} câu)`
          : `Xem câu chưa đúng (${missedQuestions.length})`;
        applyWrongFilter();
      };
    }

    const retryWrongBtn = document.getElementById("btn-retry-wrong");
    if (retryWrongBtn) {
      retryWrongBtn.onclick = () => {
        questions = missedQuestions;
        renderQuestions(document.getElementById("app"));
        window.showToast(`Đang ôn lại ${missedQuestions.length} câu chưa đúng`);
      };
    }

    document.getElementById("btn-retry-top").onclick = () => {
      applyFiltersAndRender(document.getElementById("app"), false);
    };

    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  /* ---------- Topic & Type Filtering ---------- */
  function getFilteredBaseQuestions() {
    return originalQuestions.filter((q) => {
      const topicOk = activeTopic === "Tất cả" || q._topic === activeTopic;
      const typeOk = activeType === "all" || (q.type || "mcq") === activeType;
      return topicOk && typeOk;
    });
  }

  function applyFiltersAndRender(rootEl, shouldRestoreDraft = false) {
    questions = getFilteredBaseQuestions();
    renderQuestions(rootEl, shouldRestoreDraft);
  }

  /* ---------- Render Main Quiz Screen ---------- */
  function renderQuestions(rootEl, shouldRestoreDraft = false) {
    cleanup();
    flagged = new Set();
    gradedResults = new Map();
    isSubmitted = false;
    showWrongOnly = false;
    focusIdx = 0;
    restoredDraftInfo = null;

    const esc = window.StudyStore.escapeHtml;
    const letters = ["A", "B", "C", "D", "E", "F"];
    const typeLabel = { mcq: "Trắc nghiệm", tf: "Đúng / Sai", short: "Trả lời ngắn" };

    // Build topic & type counts from originalQuestions
    const topicCounts = new Map();
    const typeCounts = { mcq: 0, tf: 0, short: 0 };
    originalQuestions.forEach((q) => {
      topicCounts.set(q._topic, (topicCounts.get(q._topic) || 0) + 1);
      const t = q.type || "mcq";
      if (typeCounts[t] !== undefined) typeCounts[t]++;
    });
    const topics = ["Tất cả", ...topicCounts.keys()];
    const hasMultipleTopics = topicCounts.size > 1;
    const hasMultipleTypes = Object.values(typeCounts).filter((c) => c > 0).length > 1;

    let listHtml = "";
    questions.forEach((q, idx) => {
      const type = q.type || "mcq";
      listHtml += `<div class="q-box" id="qbox-${idx}">`;
      listHtml += `
        <div class="q-meta">
          <div class="q-meta-left">
            <span class="q-num">Câu ${idx + 1}</span>
            <span class="q-topic-tag">${esc(q._topic)}</span>
            <span class="q-type-tag">${typeLabel[type] || "Câu hỏi"}</span>
          </div>
          <div style="display:flex;gap:6px;align-items:center;">
            ${isMistakeMode && q._mistakeId ? `<button type="button" class="flag-btn btn-remove-mistake" data-mid="${esc(q._mistakeId)}" title="Gỡ khỏi sổ tay">✓ Đã thuộc</button>` : ""}
            <button type="button" class="flag-btn" id="flag-btn-${idx}" data-idx="${idx}" title="Đánh dấu xem lại">⚑ Xem lại</button>
          </div>
        </div>
        <div class="q-header">${formatInline(q.question)}</div>
      `;

      if (type === "mcq") {
        q.options.forEach((opt, oi) => {
          listHtml += `
            <label class="opt" id="opt-${idx}-${oi}">
              <input type="radio" name="q-${idx}" value="${oi}" data-qidx="${idx}" />
              <span><strong>${letters[oi]}.</strong> ${formatInline(opt)}</span>
            </label>`;
        });
      } else if (type === "tf") {
        q.statements.forEach((st, si) => {
          listHtml += `
            <div class="tf-row" id="tf-${idx}-${si}">
              <span class="tf-text"><strong>${String.fromCharCode(97 + si)})</strong> ${formatInline(st.text)}</span>
              <div class="tf-controls">
                <label class="tf-pill"><input type="radio" name="tf-${idx}-${si}" value="true" data-qidx="${idx}" /> Đúng</label>
                <label class="tf-pill"><input type="radio" name="tf-${idx}-${si}" value="false" data-qidx="${idx}" /> Sai</label>
              </div>
            </div>`;
        });
        if (mode === "practice") {
          listHtml += `<button class="btn-outline btn-sm btn-check-one" data-idx="${idx}" style="margin-top:6px;">Kiểm tra câu này</button>`;
        }
      } else if (type === "short") {
        listHtml += `
          <div class="short-wrap">
            <input type="text" class="short-input" id="short-${idx}" data-qidx="${idx}" placeholder="Nhập đáp án..." />
            ${mode === "practice" ? `<button class="btn-outline btn-sm btn-check-one" data-idx="${idx}">Kiểm tra</button>` : ""}
          </div>
          <div id="short-feedback-${idx}" style="margin-top:8px;font-weight:700;font-size:0.9rem;"></div>
        `;
      }

      if (q.explain) {
        listHtml += `<div class="explain" id="exp-${idx}"></div>`;
      }
      listHtml += `</div>`;
    });

    const navDots = questions
      .map((_, i) => `<button class="nav-dot" id="nav-dot-${i}" data-jump="${i}">${i + 1}</button>`)
      .join("");

    const backHref = isMistakeMode ? "#" : `#subject=${encodeURIComponent(currentSubject)}`;
    const backText = isMistakeMode ? "← Trang chủ" : `← Môn ${esc(currentSubject)}`;

    rootEl.innerHTML = `
      <nav class="breadcrumb">
        <a href="#">Trang chủ</a>
        <span>/</span>
        ${isMistakeMode ? `<span class="crumb-current">Sổ tay câu sai</span>` : `
          <a href="#subject=${encodeURIComponent(currentSubject)}">${esc(currentSubject)}</a>
          <span>/</span>
          <span class="crumb-current">${esc(currentData.title)}</span>
        `}
      </nav>

      <div class="toolbar">
        <a href="${backHref}" class="btn-outline btn-sm">${backText}</a>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn-outline btn-sm" id="btn-shuffle">Đảo câu & đáp án</button>
          <button class="btn-outline btn-sm" id="btn-reset">Làm lại</button>
        </div>
      </div>

      <div class="quiz-header-card">
        <div class="quiz-header-top">
          <div>
            <h2>${esc(currentData.title)}</h2>
            <p>${esc(currentData.description || "")}</p>
          </div>
          <div class="mode-switch">
            <button class="mode-btn ${mode === "exam" ? "active" : ""}" id="mode-exam">Thi thử</button>
            <button class="mode-btn ${mode === "practice" ? "active" : ""}" id="mode-practice">Luyện tập</button>
          </div>
        </div>

        <div class="quiz-options-row">
          <div class="mode-switch" title="Kiểu hiển thị">
            <button class="mode-btn ${viewMode === "all" ? "active" : ""}" id="view-all">Cả đề</button>
            <button class="mode-btn ${viewMode === "focus" ? "active" : ""}" id="view-focus">Từng câu</button>
          </div>

          <select class="select-pill" id="select-timer" title="Chế độ đồng hồ">
            <option value="0" ${timeLimitMin === 0 ? "selected" : ""}>Bấm giờ tự do</option>
            <option value="15" ${timeLimitMin === 15 ? "selected" : ""}>Đếm ngược 15 phút</option>
            <option value="30" ${timeLimitMin === 30 ? "selected" : ""}>Đếm ngược 30 phút</option>
            <option value="45" ${timeLimitMin === 45 ? "selected" : ""}>Đếm ngược 45 phút</option>
            <option value="50" ${timeLimitMin === 50 ? "selected" : ""}>Đếm ngược 50 phút</option>
          </select>

          <select class="select-pill" id="select-scoring" title="Cách tính điểm câu Đúng/Sai">
            <option value="thpt2025" ${scoringMode === "thpt2025" ? "selected" : ""}>Đúng/Sai: Chuẩn THPT 2025</option>
            <option value="uniform" ${scoringMode === "uniform" ? "selected" : ""}>Đúng/Sai: Chia đều (0.25/ý)</option>
          </select>
        </div>

        <div class="progress-meta">
          <span id="progress-text">Đã làm 0 / ${questions.length} câu (0%)</span>
          <span class="timer-pill" id="timer-pill">
            <span>${timeLimitMin > 0 ? "Còn lại:" : "Thời gian:"}</span>
            <strong id="quiz-timer">00:00</strong>
          </span>
        </div>
        <div class="progress-track"><div class="progress-fill" id="progress-fill"></div></div>
      </div>

      ${(hasMultipleTopics || hasMultipleTypes) ? `
        <div class="topic-filter-box">
          ${hasMultipleTopics ? `
            <div class="topic-row">
              <span class="topic-row-label">Phân bài:</span>
              ${topics
                .map((t) => {
                  const cnt = t === "Tất cả" ? originalQuestions.length : topicCounts.get(t);
                  return `<button class="chip-xs ${t === activeTopic ? "active" : ""}" data-topic="${esc(t)}">${esc(t)} (${cnt})</button>`;
                })
                .join("")}
            </div>
          ` : ""}

          ${hasMultipleTypes ? `
            <div class="topic-row">
              <span class="topic-row-label">Dạng câu:</span>
              <button class="chip-xs ${activeType === "all" ? "active" : ""}" data-qtype="all">Tất cả (${originalQuestions.length})</button>
              ${typeCounts.mcq ? `<button class="chip-xs ${activeType === "mcq" ? "active" : ""}" data-qtype="mcq">Trắc nghiệm (${typeCounts.mcq})</button>` : ""}
              ${typeCounts.tf ? `<button class="chip-xs ${activeType === "tf" ? "active" : ""}" data-qtype="tf">Đúng/Sai (${typeCounts.tf})</button>` : ""}
              ${typeCounts.short ? `<button class="chip-xs ${activeType === "short" ? "active" : ""}" data-qtype="short">Trả lời ngắn (${typeCounts.short})</button>` : ""}
            </div>
          ` : ""}
        </div>
      ` : ""}

      <div id="draft-banner-area"></div>
      <div id="score-area"></div>

      ${questions.length === 0 ? `
        <div class="panel" style="text-align:center;color:var(--muted);">
          Không có câu hỏi nào khớp với bộ lọc hiện tại.
          <div style="margin-top:12px;"><button class="btn-outline btn-sm" id="btn-clear-filters">Hiện lại tất cả câu hỏi</button></div>
        </div>
      ` : `
        <div class="quiz-layout">
          <div>
            <div id="quiz-list">${listHtml}</div>

            <div class="focus-nav-bar" id="focus-nav-bar" style="display:none;">
              <button class="btn-outline btn-sm" id="focus-prev">← Câu trước</button>
              <strong id="focus-pos-label" style="font-size:0.88rem;"></strong>
              <button class="btn-outline btn-sm" id="focus-next">Câu tiếp →</button>
            </div>
            <div class="kbd-hint" id="kbd-hint" style="display:none;">
              Phím tắt: <strong>← / →</strong> chuyển câu • <strong>1–4</strong> chọn A–D • <strong>F</strong> đánh dấu xem lại
            </div>

            <div style="text-align:center;margin-top:22px;">
              <button class="btn" id="btn-submit" style="padding:12px 34px;font-size:0.98rem;">Nộp bài & Chấm điểm</button>
            </div>
          </div>

          <aside class="quiz-sidebar">
            <div class="nav-title">
              <span>Bảng câu hỏi</span>
              <span style="color:var(--muted);font-size:0.8rem;">${questions.length} câu</span>
            </div>
            <div class="nav-grid">${navDots}</div>
            <div class="nav-legend">
              <span class="legend-item"><i class="legend-swatch" style="background:var(--primary-soft);border:1px solid var(--primary)"></i>Đã làm</span>
              <span class="legend-item"><i class="legend-swatch" style="background:#f59e0b"></i>Xem lại</span>
              <span class="legend-item"><i class="legend-swatch" style="background:var(--ok-bg);border:1px solid var(--ok-border)"></i>Đúng</span>
              <span class="legend-item"><i class="legend-swatch" style="background:var(--err-bg);border:1px solid var(--err-border)"></i>Sai</span>
            </div>
            <button class="btn" id="btn-submit-side" style="width:100%;margin-top:14px;">Nộp bài</button>
          </aside>
        </div>
      `}
    `;

    // Render math & explanations
    const quizListEl = document.getElementById("quiz-list");
    if (quizListEl) {
      questions.forEach((q, idx) => {
        if (q.explain) {
          NotesModule.renderMarkdownWithMath(
            `**Lời giải:** ${q.explain}`,
            document.getElementById(`exp-${idx}`)
          );
        }
      });
      NotesModule.renderMath(quizListEl);

      // Restore draft if available
      let initialSeconds = 0;
      if (shouldRestoreDraft && !isMistakeMode && questions.length === originalQuestions.length) {
        const savedDraft = window.StudyStore.getDraft(currentFile);
        if (savedDraft) {
          const count = applyDraftToDOM(savedDraft);
          if (count > 0) {
            initialSeconds = savedDraft.seconds || 0;
            document.getElementById("draft-banner-area").innerHTML = `
              <div class="draft-banner">
                <span>Đã khôi phục bài làm dở gần nhất (${count}/${questions.length} câu).</span>
                <button class="btn-outline btn-sm" id="btn-discard-draft">Xóa nháp & làm mới</button>
              </div>
            `;
            document.getElementById("btn-discard-draft").onclick = () => {
              window.StudyStore.clearDraft(currentFile);
              applyFiltersAndRender(rootEl, false);
              window.showToast("Đã xóa bản nháp và bắt đầu mới.");
            };
          }
        }
      }

      updateProgress();
      updateFocusView();
      startTimer(initialSeconds);

      quizListEl.addEventListener("change", (e) => {
        updateProgress();
        persistDraft();
        if (mode === "practice" && e.target.type === "radio" && e.target.name.startsWith("q-")) {
          gradeOne(Number(e.target.dataset.qidx));
        }
      });
      quizListEl.addEventListener("input", (e) => {
        if (e.target.classList.contains("short-input")) {
          updateProgress();
          persistDraft();
        }
      });

      document.querySelectorAll(".flag-btn:not(.btn-remove-mistake)").forEach((btn) => {
        btn.onclick = () => {
          const idx = Number(btn.dataset.idx);
          const box = document.getElementById(`qbox-${idx}`);
          const dot = document.getElementById(`nav-dot-${idx}`);
          if (flagged.has(idx)) {
            flagged.delete(idx);
            btn.classList.remove("active");
            box?.classList.remove("is-flagged");
            dot?.classList.remove("flagged");
          } else {
            flagged.add(idx);
            btn.classList.add("active");
            box?.classList.add("is-flagged");
            dot?.classList.add("flagged");
          }
          persistDraft();
        };
      });

      document.querySelectorAll(".btn-remove-mistake").forEach((btn) => {
        btn.onclick = () => {
          window.StudyStore.removeMistakes([btn.dataset.mid]);
          window.showToast("Đã gỡ câu này khỏi sổ tay câu sai!");
          openMistakes(currentSubject || "Tất cả", rootEl);
        };
      });

      document.querySelectorAll(".btn-check-one").forEach((btn) => {
        btn.onclick = () => gradeOne(Number(btn.dataset.idx));
      });

      document.querySelectorAll(".nav-dot").forEach((dot) => {
        dot.onclick = () => {
          const idx = Number(dot.dataset.jump);
          if (viewMode === "focus") {
            const target = document.getElementById(`qbox-${idx}`);
            if (target) target.classList.remove("hidden-item");
            focusIdx = idx;
            updateFocusView();
          } else {
            const target = document.getElementById(`qbox-${idx}`);
            if (target) {
              target.classList.remove("hidden-item");
              target.scrollIntoView({ behavior: "smooth" });
            }
          }
        };
      });

      // Focus navigation buttons
      document.getElementById("focus-prev").onclick = () => {
        const visible = getVisibleIndices();
        const pos = visible.indexOf(focusIdx);
        if (pos > 0) { focusIdx = visible[pos - 1]; updateFocusView(); }
      };
      document.getElementById("focus-next").onclick = () => {
        const visible = getVisibleIndices();
        const pos = visible.indexOf(focusIdx);
        if (pos >= 0 && pos < visible.length - 1) { focusIdx = visible[pos + 1]; updateFocusView(); }
      };

      // Keyboard shortcuts for Focus mode
      keyHandler = (e) => {
        if (viewMode !== "focus") return;
        const tag = document.activeElement?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;

        const visible = getVisibleIndices();
        const pos = visible.indexOf(focusIdx);
        if (e.key === "ArrowRight" && pos >= 0 && pos < visible.length - 1) {
          focusIdx = visible[pos + 1];
          updateFocusView();
        } else if (e.key === "ArrowLeft" && pos > 0) {
          focusIdx = visible[pos - 1];
          updateFocusView();
        } else if (e.key.toLowerCase() === "f") {
          document.getElementById(`flag-btn-${focusIdx}`)?.click();
        } else if (["1", "2", "3", "4"].includes(e.key)) {
          const optIdx = Number(e.key) - 1;
          const radio = document.querySelector(`input[name="q-${focusIdx}"][value="${optIdx}"]`);
          if (radio && !radio.disabled) {
            radio.checked = true;
            radio.dispatchEvent(new Event("change", { bubbles: true }));
          }
        }
      };
      window.addEventListener("keydown", keyHandler);

      document.getElementById("btn-submit").onclick = gradeAll;
      document.getElementById("btn-submit-side").onclick = gradeAll;
    }

    const clearFiltersBtn = document.getElementById("btn-clear-filters");
    if (clearFiltersBtn) {
      clearFiltersBtn.onclick = () => {
        activeTopic = "Tất cả";
        activeType = "all";
        applyFiltersAndRender(rootEl, false);
      };
    }

    // Topic & Type filter bindings
    const confirmResetIfNeeded = () => !hasAnyAnswer() || isSubmitted || confirm("Đổi bộ lọc sẽ tạo phiên làm mới. Bạn có muốn tiếp tục?");

    document.querySelectorAll("[data-topic]").forEach((btn) => {
      btn.onclick = () => {
        if (btn.dataset.topic === activeTopic) return;
        if (!confirmResetIfNeeded()) return;
        activeTopic = btn.dataset.topic;
        applyFiltersAndRender(rootEl, false);
      };
    });
    document.querySelectorAll("[data-qtype]").forEach((btn) => {
      btn.onclick = () => {
        if (btn.dataset.qtype === activeType) return;
        if (!confirmResetIfNeeded()) return;
        activeType = btn.dataset.qtype;
        applyFiltersAndRender(rootEl, false);
      };
    });

    // Mode / View / Timer / Scoring controls
    document.getElementById("mode-exam").onclick = () => {
      if (mode === "exam") return;
      if (hasAnyAnswer() && !isSubmitted && !confirm("Chuyển sang chế độ Thi thử sẽ làm mới các câu đang chọn?")) return;
      mode = "exam";
      renderQuestions(rootEl, false);
    };
    document.getElementById("mode-practice").onclick = () => {
      if (mode === "practice") return;
      if (hasAnyAnswer() && !isSubmitted && !confirm("Chuyển sang chế độ Luyện tập sẽ làm mới các câu đang chọn?")) return;
      mode = "practice";
      renderQuestions(rootEl, false);
    };

    document.getElementById("view-all").onclick = () => {
      viewMode = "all";
      document.getElementById("view-all").classList.add("active");
      document.getElementById("view-focus").classList.remove("active");
      updateFocusView();
    };
    document.getElementById("view-focus").onclick = () => {
      viewMode = "focus";
      document.getElementById("view-focus").classList.add("active");
      document.getElementById("view-all").classList.remove("active");
      updateFocusView();
    };

    document.getElementById("select-timer").onchange = (e) => {
      timeLimitMin = Number(e.target.value);
      if (!isSubmitted) startTimer(0);
    };
    document.getElementById("select-scoring").onchange = (e) => {
      scoringMode = e.target.value;
      window.showToast(
        scoringMode === "thpt2025"
          ? "Đã chọn thang Đúng/Sai THPT 2025 (0.1 – 0.25 – 0.5 – 1.0đ)"
          : "Đã chọn thang Đúng/Sai chia đều (0.25đ/ý)"
      );
    };

    document.getElementById("btn-reset").onclick = () => {
      if (hasAnyAnswer() && !isSubmitted && !confirm("Đặt lại toàn bộ bài làm hiện tại?")) return;
      if (!isMistakeMode) window.StudyStore.clearDraft(currentFile);
      applyFiltersAndRender(rootEl, false);
      window.showToast("Đã đặt lại toàn bộ bài làm");
    };

    document.getElementById("btn-shuffle").onclick = () => {
      if (hasAnyAnswer() && !isSubmitted && !confirm("Đảo câu sẽ làm mới các lựa chọn hiện tại. Tiếp tục?")) return;
      questions = shuffleQuestionsAndOptions(questions);
      renderQuestions(rootEl, false);
      window.showToast("Đã đảo ngẫu nhiên câu hỏi và đáp án!");
    };
  }

  /* ---------- Entry: Open Normal Quiz ---------- */
  async function open(file, item, rootEl) {
    cleanup();
    isMistakeMode = false;
    currentFile = file;
    currentSubject = item?.subject || "Luyện đề";
    activeTopic = "Tất cả";
    activeType = "all";
    timeLimitMin = 0;

    rootEl.innerHTML = `<div class="panel"><p>Đang tải đề thi...</p></div>`;
    try {
      const res = await fetch(`content/quizzes/${file}?t=${Date.now()}`);
      if (!res.ok) throw new Error("Không tìm thấy file đề thi.");
      currentData = await res.json();

      originalQuestions = (currentData.questions || []).map((q, i) => ({
        ...q,
        _origIdx: i,
        _topic: extractTopic(q)
      }));

      window.StudyStore.setRecent({
        type: "quiz",
        subject: currentSubject,
        title: item?.title || currentData.title,
        href: `#quiz=${encodeURIComponent(file)}`
      });

      applyFiltersAndRender(rootEl, true);
      window.scrollTo({ top: 0 });
    } catch (err) {
      rootEl.innerHTML = `<div class="panel"><p>Lỗi: ${window.StudyStore.escapeHtml(err.message)}</p><a href="#" class="btn-outline btn-sm">Quay lại</a></div>`;
    }
  }

  /* ---------- Entry: Open Mistake Bank ---------- */
  function openMistakes(subject, rootEl) {
    cleanup();
    isMistakeMode = true;
    currentFile = "__mistakes__";
    currentSubject = subject || "Tất cả";
    activeTopic = "Tất cả";
    activeType = "all";
    timeLimitMin = 0;
    mode = "practice";

    const allMistakes = window.StudyStore.getMistakes();
    const esc = window.StudyStore.escapeHtml;

    if (!allMistakes.length) {
      rootEl.innerHTML = `
        <nav class="breadcrumb"><a href="#">Trang chủ</a><span>/</span><span class="crumb-current">Sổ tay câu sai</span></nav>
        <div class="panel" style="text-align:center;padding:40px 24px;">
          <h2 style="margin-top:0;">Sổ tay câu sai đang trống!</h2>
          <p style="color:var(--muted);">Khi bạn làm đề luyện tập, những câu trả lời chưa đúng sẽ tự động được lưu vào đây để bạn ôn lại.</p>
          <a href="#" class="btn btn-sm" style="margin-top:10px;">Về trang chủ chọn đề</a>
        </div>
      `;
      return;
    }

    const filtered = window.StudyStore.getMistakes(currentSubject);
    const listToUse = filtered.length ? filtered : allMistakes;

    currentData = {
      title: currentSubject === "Tất cả" ? "Sổ tay câu hay sai (Tất cả môn)" : `Sổ tay câu hay sai — ${currentSubject}`,
      description: `Gồm ${listToUse.length} câu từng làm chưa đúng. Làm đúng lại rồi bấm gỡ khỏi sổ tay để theo dõi tiến bộ.`
    };

    originalQuestions = listToUse.map((m, i) => ({
      ...m.questionObj,
      _origIdx: i,
      _mistakeId: m.id,
      _topic: m.subject || extractTopic(m.questionObj)
    }));

    applyFiltersAndRender(rootEl, false);
    window.scrollTo({ top: 0 });
  }

  return { open, openMistakes, cleanup };
})();