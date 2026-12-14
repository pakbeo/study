const QuizModule = (() => {
  let currentFile = "";
  let currentData = null;
  let questions = [];
  let mode = "exam"; // "exam" | "practice"
  let graded = false;
  let showWrongOnly = false;
  let timerId = null;
  let seconds = 0;

  function cleanup() {
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
  }

  function normalize(str) {
    return String(str || "").trim().replace(/,/g, ".").replace(/\s+/g, "").toLowerCase();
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
    const m = String(Math.floor(sec / 60)).padStart(2, "0");
    const s = String(sec % 60).padStart(2, "0");
    return `${m}:${s}`;
  }

  function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function saveBestScore(file, score10) {
    try {
      const raw = JSON.parse(localStorage.getItem("studyhub_scores") || "{}");
      const prev = raw[file];
      const num = Number(score10);
      if (!prev || num >= prev.best) {
        raw[file] = { best: num, attempts: (prev?.attempts || 0) + 1 };
      } else {
        raw[file] = { best: prev.best, attempts: prev.attempts + 1 };
      }
      localStorage.setItem("studyhub_scores", JSON.stringify(raw));
    } catch (_) {}
  }

  function startTimer() {
    cleanup();
    seconds = 0;
    const el = document.getElementById("quiz-timer");
    if (el) el.textContent = "00:00";
    timerId = setInterval(() => {
      seconds++;
      const t = document.getElementById("quiz-timer");
      if (t) t.textContent = formatTime(seconds);
    }, 1000);
  }

  function isQuestionAnswered(q, idx) {
    const type = q.type || "mcq";
    if (type === "mcq") return !!document.querySelector(`input[name="q-${idx}"]:checked`);
    if (type === "tf") {
      return q.statements.some((_, si) => !!document.querySelector(`input[name="tf-${idx}-${si}"]:checked`));
    }
    if (type === "short") {
      const inp = document.getElementById(`short-${idx}`);
      return inp && inp.value.trim().length > 0;
    }
    return false;
  }

  function updateProgress() {
    let answered = 0;
    questions.forEach((q, idx) => {
      const done = isQuestionAnswered(q, idx);
      if (done) answered++;
      const dot = document.getElementById(`nav-dot-${idx}`);
      if (dot && !dot.classList.contains("correct") && !dot.classList.contains("wrong") && !dot.classList.contains("partial")) {
        dot.classList.toggle("done", done);
      }
    });
    const pct = questions.length ? Math.round((answered / questions.length) * 100) : 0;
    const txt = document.getElementById("progress-text");
    const bar = document.getElementById("progress-fill");
    if (txt) txt.textContent = `Đã làm ${answered} / ${questions.length} câu (${pct}%)`;
    if (bar) bar.style.width = `${pct}%`;
  }

  function gradeOne(idx) {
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
        if (chosen && (chosen.value === "true") === st.answer) {
          row.classList.add("correct");
          rightCount++;
        } else {
          row.classList.add("wrong");
        }
      });
      score = rightCount / q.statements.length;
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

    if (dot) {
      dot.classList.remove("done", "correct", "wrong", "partial");
      dot.classList.add(status);
    }
    if (box) box.dataset.status = status;

    const exp = document.getElementById(`exp-${idx}`);
    if (exp) exp.style.display = "block";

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
  }

  function gradeAll() {
    graded = true;
    cleanup();
    let earned = 0;
    let wrongCount = 0;

    questions.forEach((_, idx) => {
      const s = gradeOne(idx);
      earned += s;
      if (s < 1) wrongCount++;
    });

    const total = questions.length;
    const score10 = ((earned / total) * 10).toFixed(2);
    saveBestScore(currentFile, score10);

    document.getElementById("score-area").innerHTML = `
      <div class="score-card">
        <div>
          <div class="score-big">${score10} / 10 điểm</div>
          <div class="score-sub">
            Đạt ${earned.toFixed(2).replace(/\.00$/, "")} / ${total} câu • Thời gian: ${formatTime(seconds)}
          </div>
        </div>
        <div class="score-actions">
          ${
            wrongCount > 0
              ? `<button class="btn-outline btn-sm" id="btn-filter-wrong">Chỉ xem câu chưa đúng (${wrongCount})</button>`
              : `<span class="badge badge-score">Tuyệt đối 100%!</span>`
          }
          <button class="btn btn-sm" id="btn-retry-top">Làm lại đề</button>
        </div>
      </div>
    `;

    const filterBtn = document.getElementById("btn-filter-wrong");
    if (filterBtn) {
      filterBtn.onclick = () => {
        showWrongOnly = !showWrongOnly;
        filterBtn.textContent = showWrongOnly
          ? `Hiện tất cả (${total} câu)`
          : `Chỉ xem câu chưa đúng (${wrongCount})`;
        applyWrongFilter();
      };
    }
    document.getElementById("btn-retry-top").onclick = () => renderQuestions(document.getElementById("app"));
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function renderQuestions(rootEl) {
    graded = false;
    showWrongOnly = false;
    const letters = ["A", "B", "C", "D", "E", "F"];
    const typeLabel = { mcq: "Trắc nghiệm", tf: "Đúng / Sai", short: "Trả lời ngắn" };

    let listHtml = "";
    questions.forEach((q, idx) => {
      const type = q.type || "mcq";
      listHtml += `<div class="q-box" id="qbox-${idx}">`;
      listHtml += `
        <div class="q-meta">
          <span class="q-num">Câu ${idx + 1}</span>
          <span class="q-type-tag">${typeLabel[type] || "Câu hỏi"}</span>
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
              <span><strong>${String.fromCharCode(97 + si)})</strong> ${formatInline(st.text)}</span>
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
            ${
              mode === "practice"
                ? `<button class="btn-outline btn-sm btn-check-one" data-idx="${idx}">Kiểm tra</button>`
                : ""
            }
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

    rootEl.innerHTML = `
      <div class="toolbar">
        <a href="#" class="btn-outline btn-sm">← Trang chủ</a>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn-outline btn-sm" id="btn-shuffle">Đảo câu hỏi</button>
          <button class="btn-outline btn-sm" id="btn-reset">Làm lại</button>
        </div>
      </div>

      <div class="quiz-header-card">
        <div class="quiz-header-top">
          <div>
            <h2>${currentData.title}</h2>
            <p>${currentData.description || ""}</p>
          </div>
          <div class="mode-switch">
            <button class="mode-btn ${mode === "exam" ? "active" : ""}" id="mode-exam">Thi thử</button>
            <button class="mode-btn ${mode === "practice" ? "active" : ""}" id="mode-practice">Luyện tập (xem ngay)</button>
          </div>
        </div>
        <div class="progress-meta">
          <span id="progress-text">Đã làm 0 / ${questions.length} câu (0%)</span>
          <span>Thời gian: <strong id="quiz-timer">00:00</strong></span>
        </div>
        <div class="progress-track"><div class="progress-fill" id="progress-fill"></div></div>
      </div>

      <div id="score-area"></div>

      <div class="quiz-layout">
        <div>
          <div id="quiz-list">${listHtml}</div>
          <div style="text-align:center;margin-top:22px;">
            <button class="btn" id="btn-submit" style="padding:12px 34px;font-size:1rem;">Nộp bài & Chấm điểm</button>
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
            <span class="legend-item"><i class="legend-swatch" style="background:var(--ok-bg);border:1px solid var(--ok-border)"></i>Đúng</span>
            <span class="legend-item"><i class="legend-swatch" style="background:var(--err-bg);border:1px solid var(--err-border)"></i>Sai</span>
          </div>
          <button class="btn" id="btn-submit-side" style="width:100%;margin-top:14px;">Nộp bài</button>
        </aside>
      </div>
    `;

    questions.forEach((q, idx) => {
      if (q.explain) {
        NotesModule.renderMarkdownWithMath(
          `**Lời giải:** ${q.explain}`,
          document.getElementById(`exp-${idx}`)
        );
      }
    });
    NotesModule.renderMath(document.getElementById("quiz-list"));

    const quizListEl = document.getElementById("quiz-list");
    quizListEl.addEventListener("change", (e) => {
      updateProgress();
      if (mode === "practice" && e.target.type === "radio" && e.target.name.startsWith("q-")) {
        const idx = Number(e.target.dataset.qidx);
        gradeOne(idx);
      }
    });
    quizListEl.addEventListener("input", (e) => {
      if (e.target.classList.contains("short-input")) updateProgress();
    });

    document.querySelectorAll(".btn-check-one").forEach((btn) => {
      btn.onclick = () => gradeOne(Number(btn.dataset.idx));
    });

    document.querySelectorAll(".nav-dot").forEach((dot) => {
      dot.onclick = () => {
        const target = document.getElementById(`qbox-${dot.dataset.jump}`);
        if (target) {
          target.classList.remove("hidden-item");
          target.scrollIntoView({ behavior: "smooth" });
        }
      };
    });

    document.getElementById("mode-exam").onclick = () => {
      if (mode !== "exam") { mode = "exam"; renderQuestions(rootEl); }
    };
    document.getElementById("mode-practice").onclick = () => {
      if (mode !== "practice") { mode = "practice"; renderQuestions(rootEl); }
    };

    document.getElementById("btn-submit").onclick = gradeAll;
    document.getElementById("btn-submit-side").onclick = gradeAll;
    document.getElementById("btn-reset").onclick = () => renderQuestions(rootEl);
    document.getElementById("btn-shuffle").onclick = () => {
      questions = shuffle(questions);
      renderQuestions(rootEl);
    };

    startTimer();
  }

  async function open(file, rootEl) {
    cleanup();
    currentFile = file;
    rootEl.innerHTML = `<div class="panel"><p>Đang tải đề thi...</p></div>`;
    try {
      const res = await fetch(`content/quizzes/${file}?t=${Date.now()}`);
      if (!res.ok) throw new Error("Không tìm thấy file đề thi.");
      currentData = await res.json();
      questions = [...currentData.questions];
      renderQuestions(rootEl);
      window.scrollTo({ top: 0 });
    } catch (err) {
      rootEl.innerHTML = `<div class="panel"><p>Lỗi: ${err.message}</p><a href="#" class="btn-outline btn-sm">Quay lại</a></div>`;
    }
  }

  return { open, cleanup };
})();