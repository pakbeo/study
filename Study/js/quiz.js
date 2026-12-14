const QuizModule = (() => {
  let currentData = null;
  let questions = [];

  function normalize(str) {
    return String(str || "").trim().replace(/,/g, ".").toLowerCase();
  }

  function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function renderQuestions(rootEl) {
    const letters = ["A", "B", "C", "D", "E", "F"];
    let html = `
      <div class="toolbar">
        <a href="#" class="btn-outline" style="text-decoration:none;">← Quay lại</a>
        <div style="display:flex;gap:8px;">
          <button class="btn-outline" id="btn-shuffle">Đảo câu hỏi</button>
          <button class="btn-outline" id="btn-reset">Làm lại</button>
        </div>
      </div>
      <div class="panel" style="margin-bottom:18px;">
        <h2 style="margin:0 0 6px;">${currentData.title}</h2>
        <p style="margin:0;color:var(--muted);">${currentData.description || ""}</p>
      </div>
      <div id="score-area"></div>
      <div id="quiz-list">
    `;

    questions.forEach((q, idx) => {
      const type = q.type || "mcq";
      html += `<div class="q-box" id="qbox-${idx}">`;
      html += `<div class="q-header">Câu ${idx + 1}: ${q.question}</div>`;

      if (type === "mcq") {
        q.options.forEach((opt, oi) => {
          html += `
            <label class="opt" id="opt-${idx}-${oi}">
              <input type="radio" name="q-${idx}" value="${oi}" />
              <span><strong>${letters[oi]}.</strong> ${opt}</span>
            </label>`;
        });
      } else if (type === "tf") {
        q.statements.forEach((st, si) => {
          html += `
            <div class="tf-row" id="tf-${idx}-${si}">
              <span><strong>${String.fromCharCode(97 + si)})</strong> ${st.text}</span>
              <div class="tf-controls">
                <label><input type="radio" name="tf-${idx}-${si}" value="true" /> Đúng</label>
                <label><input type="radio" name="tf-${idx}-${si}" value="false" /> Sai</label>
              </div>
            </div>`;
        });
      } else if (type === "short") {
        html += `
          <input type="text" class="short-input" id="short-${idx}" placeholder="Nhập đáp án..." />
          <div id="short-feedback-${idx}" style="margin-top:8px;font-weight:600;"></div>
        `;
      }

      if (q.explain) {
        html += `<div class="explain" id="exp-${idx}"></div>`;
      }
      html += `</div>`;
    });

    html += `
      </div>
      <div style="text-align:center;margin-top:20px;">
        <button class="btn" id="btn-submit" style="padding:12px 32px;font-size:1rem;">Nộp bài & Chấm điểm</button>
      </div>
    `;

    rootEl.innerHTML = html;

    questions.forEach((q, idx) => {
      if (q.explain) {
        NotesModule.renderMarkdownWithMath(
          `**Lời giải:** ${q.explain}`,
          document.getElementById(`exp-${idx}`)
        );
      }
    });
    NotesModule.renderMath(document.getElementById("quiz-list"));

    document.getElementById("btn-submit").onclick = gradeQuiz;
    document.getElementById("btn-reset").onclick = () => renderQuestions(rootEl);
    document.getElementById("btn-shuffle").onclick = () => {
      questions = shuffle(questions);
      renderQuestions(rootEl);
    };
  }

  function gradeQuiz() {
    let earned = 0;
    const total = questions.length;

    questions.forEach((q, idx) => {
      const type = q.type || "mcq";

      if (type === "mcq") {
        const chosen = document.querySelector(`input[name="q-${idx}"]:checked`);
        q.options.forEach((_, oi) => {
          const el = document.getElementById(`opt-${idx}-${oi}`);
          el.classList.remove("correct", "wrong");
          if (oi === q.answer) el.classList.add("correct");
        });
        if (chosen) {
          const val = Number(chosen.value);
          if (val === q.answer) earned += 1;
          else document.getElementById(`opt-${idx}-${val}`).classList.add("wrong");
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
        earned += rightCount / q.statements.length;
      } else if (type === "short") {
        const input = document.getElementById(`short-${idx}`);
        const fb = document.getElementById(`short-feedback-${idx}`);
        const accepted = Array.isArray(q.answer) ? q.answer : [q.answer];
        const isRight = accepted.some((a) => normalize(a) === normalize(input.value));
        if (isRight) {
          earned += 1;
          fb.style.color = "var(--ok-text)";
          fb.textContent = "✓ Chính xác!";
        } else {
          fb.style.color = "var(--err-text)";
          fb.textContent = `✗ Đáp án đúng: ${accepted[0]}`;
        }
      }

      const exp = document.getElementById(`exp-${idx}`);
      if (exp) exp.style.display = "block";
    });

    const score10 = ((earned / total) * 10).toFixed(2);
    document.getElementById("score-area").innerHTML = `
      <div class="score-banner">
        Kết quả: ${earned.toFixed(2).replace(/\.00$/, "")} / ${total} câu — Quy đổi hệ 10: ${score10} điểm
      </div>
    `;
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function open(file, rootEl) {
    rootEl.innerHTML = `<p>Đang tải đề thi...</p>`;
    try {
      const res = await fetch(`content/quizzes/${file}?t=${Date.now()}`);
      if (!res.ok) throw new Error("Không tìm thấy file đề thi.");
      currentData = await res.json();
      questions = [...currentData.questions];
      renderQuestions(rootEl);
    } catch (err) {
      rootEl.innerHTML = `<div class="panel"><p>Lỗi: ${err.message}</p><a href="#">Quay lại</a></div>`;
    }
  }

  return { open };
})();