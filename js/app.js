const appEl = document.getElementById("app");
const copyBtn = document.getElementById("copy-link-btn");
const themeBtn = document.getElementById("theme-toggle");
const topBtn = document.getElementById("back-to-top");
const toastEl = document.getElementById("toast");

let manifest = { notes: [], quizzes: [] };
let activeSubject = "Tất cả";
let searchQuery = "";
let toastTimer = null;

window.showToast = (msg) => {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2200);
};

const SUN_ICON = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`;
const MOON_ICON = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`;

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  themeBtn.innerHTML = theme === "dark" ? SUN_ICON : MOON_ICON;
  localStorage.setItem("studyhub_theme", theme);
}

applyTheme(localStorage.getItem("studyhub_theme") || "light");

themeBtn.onclick = () => {
  const cur = document.documentElement.getAttribute("data-theme");
  const next = cur === "dark" ? "light" : "dark";
  applyTheme(next);
  window.showToast(next === "dark" ? "Đã bật giao diện Tối" : "Đã bật giao diện Sáng");
};

window.addEventListener("scroll", () => {
  topBtn.classList.toggle("show", window.scrollY > 360);
});
topBtn.onclick = () => window.scrollTo({ top: 0, behavior: "smooth" });

copyBtn.onclick = async () => {
  await navigator.clipboard.writeText(window.location.href);
  window.showToast("Đã copy link chia sẻ!");
};

function getSavedScores() {
  try {
    return JSON.parse(localStorage.getItem("studyhub_scores") || "{}");
  } catch (_) {
    return {};
  }
}

function renderCards() {
  const container = document.getElementById("cards-container");
  if (!container) return;

  const qText = searchQuery.trim().toLowerCase();
  const scores = getSavedScores();

  const matchFn = (item) => {
    const subOk = activeSubject === "Tất cả" || item.subject === activeSubject;
    const textOk =
      !qText ||
      (item.title || "").toLowerCase().includes(qText) ||
      (item.desc || "").toLowerCase().includes(qText) ||
      (item.subject || "").toLowerCase().includes(qText);
    return subOk && textOk;
  };

  const notes = manifest.notes.filter(matchFn);
  const quizzes = manifest.quizzes.filter(matchFn);

  container.innerHTML = `
    <div class="section-head">
      <h2>Tổng hợp kiến thức</h2>
      <span class="count-pill">${notes.length}</span>
    </div>
    <div class="grid">
      ${
        notes.length
          ? notes
              .map(
                (n) => `
          <a class="card" href="#note=${encodeURIComponent(n.file)}">
            <div class="card-top">
              <span class="badge badge-note">${n.subject}</span>
            </div>
            <h3>${n.title}</h3>
            <p>${n.desc || ""}</p>
            <div class="card-foot">
              <span>Đọc tóm tắt</span>
              <span>→</span>
            </div>
          </a>`
              )
              .join("")
          : `<div class="panel" style="grid-column:1/-1;color:var(--muted);">Không tìm thấy bài tổng hợp phù hợp.</div>`
      }
    </div>

    <div class="section-head">
      <h2>Đề luyện tập & Quiz</h2>
      <span class="count-pill">${quizzes.length}</span>
    </div>
    <div class="grid">
      ${
        quizzes.length
          ? quizzes
              .map((q) => {
                const record = scores[q.file];
                return `
          <a class="card" href="#quiz=${encodeURIComponent(q.file)}">
            <div class="card-top">
              <span class="badge">${q.subject}</span>
              ${record ? `<span class="badge badge-score">Cao nhất: ${record.best}đ</span>` : ""}
            </div>
            <h3>${q.title}</h3>
            <p>${q.desc || ""}</p>
            <div class="card-foot">
              <span>${record ? `Đã làm ${record.attempts} lần • Làm lại` : "Bắt đầu làm bài"}</span>
              <span>→</span>
            </div>
          </a>`;
              })
              .join("")
          : `<div class="panel" style="grid-column:1/-1;color:var(--muted);">Không tìm thấy đề luyện tập phù hợp.</div>`
      }
    </div>
  `;
}

function renderHome() {
  copyBtn.style.display = "none";
  const scores = getSavedScores();
  const completedCount = manifest.quizzes.filter((q) => scores[q.file]).length;

  const subjects = [
    "Tất cả",
    ...new Set([
      ...manifest.notes.map((x) => x.subject),
      ...manifest.quizzes.map((x) => x.subject)
    ])
  ];

  appEl.innerHTML = `
    <section class="hero">
      <div>
        <span class="hero-tag">Study Hub • Ôn thi chủ động</span>
        <h1>Không gian ôn tập & Luyện đề</h1>
        <p>Tổng hợp nhanh lý thuyết trọng tâm và làm trắc nghiệm có chấm điểm, giải thích chi tiết từng câu.</p>
      </div>
      <div class="hero-stats">
        <div class="stat-pill">
          <strong>${manifest.notes.length}</strong>
          <span>Tài liệu</span>
        </div>
        <div class="stat-pill">
          <strong>${manifest.quizzes.length}</strong>
          <span>Bộ đề Quiz</span>
        </div>
        <div class="stat-pill">
          <strong>${completedCount}/${manifest.quizzes.length}</strong>
          <span>Đã hoàn thành</span>
        </div>
      </div>
    </section>

    <div class="controls-bar">
      <div class="search-wrap">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
        <input type="text" class="search-input" id="search-input" value="${searchQuery}" placeholder="Tìm môn học, tên bài, chủ đề..." />
      </div>
      <div class="filter-bar" id="filter-bar">
        ${subjects
          .map(
            (s) =>
              `<button class="chip ${s === activeSubject ? "active" : ""}" data-sub="${s}">${s}</button>`
          )
          .join("")}
      </div>
    </div>

    <div id="cards-container"></div>
  `;

  document.getElementById("search-input").oninput = (e) => {
    searchQuery = e.target.value;
    renderCards();
  };

  document.querySelectorAll(".chip").forEach((btn) => {
    btn.onclick = () => {
      activeSubject = btn.dataset.sub;
      document.querySelectorAll(".chip").forEach((b) => b.classList.toggle("active", b.dataset.sub === activeSubject));
      renderCards();
    };
  });

  renderCards();
}

function handleRoute() {
  QuizModule.cleanup();
  NotesModule.cleanup();
  const hash = window.location.hash;
  if (hash.startsWith("#note=")) {
    const file = decodeURIComponent(hash.slice(6));
    const item = manifest.notes.find((n) => n.file === file);
    copyBtn.style.display = "inline-flex";
    NotesModule.open(file, item ? item.subject : "Kiến thức", appEl);
  } else if (hash.startsWith("#quiz=")) {
    const file = decodeURIComponent(hash.slice(6));
    copyBtn.style.display = "inline-flex";
    QuizModule.open(file, appEl);
  } else {
    renderHome();
  }
}

async function init() {
  try {
    const res = await fetch(`content/manifest.json?t=${Date.now()}`);
    manifest = await res.json();
    window.addEventListener("hashchange", handleRoute);
    handleRoute();
  } catch (err) {
    appEl.innerHTML = `<div class="panel">Không đọc được <code>content/manifest.json</code>. Hãy kiểm tra lại đường dẫn file trên GitHub.</div>`;
  }
}

init();