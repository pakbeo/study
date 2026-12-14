const appEl = document.getElementById("app");
const copyBtn = document.getElementById("copy-link-btn");
let manifest = { notes: [], quizzes: [] };
let activeSubject = "Tất cả";

copyBtn.onclick = async () => {
  await navigator.clipboard.writeText(window.location.href);
  copyBtn.textContent = "Đã copy link!";
  setTimeout(() => (copyBtn.textContent = "Copy link trang này"), 1500);
};

function renderHome() {
  copyBtn.style.display = "none";
  const subjects = [
    "Tất cả",
    ...new Set([
      ...manifest.notes.map((x) => x.subject),
      ...manifest.quizzes.map((x) => x.subject)
    ])
  ];

  const filterFn = (item) => activeSubject === "Tất cả" || item.subject === activeSubject;
  const notes = manifest.notes.filter(filterFn);
  const quizzes = manifest.quizzes.filter(filterFn);

  appEl.innerHTML = `
    <div class="filter-bar">
      ${subjects
        .map(
          (s) =>
            `<button class="chip ${s === activeSubject ? "active" : ""}" data-sub="${s}">${s}</button>`
        )
        .join("")}
    </div>

    <h2 class="section-title">Tổng hợp kiến thức (${notes.length})</h2>
    <div class="grid">
      ${
        notes.length
          ? notes
              .map(
                (n) => `
          <a class="card" href="#note=${encodeURIComponent(n.file)}">
            <span class="badge">${n.subject}</span>
            <h3>${n.title}</h3>
            <p>${n.desc || ""}</p>
          </a>`
              )
              .join("")
          : `<p style="color:var(--muted);">Chưa có bài tổng hợp nào.</p>`
      }
    </div>

    <h2 class="section-title">Đề luyện tập & Quiz (${quizzes.length})</h2>
    <div class="grid">
      ${
        quizzes.length
          ? quizzes
              .map(
                (q) => `
          <a class="card" href="#quiz=${encodeURIComponent(q.file)}">
            <span class="badge">${q.subject}</span>
            <h3>${q.title}</h3>
            <p>${q.desc || ""}</p>
          </a>`
              )
              .join("")
          : `<p style="color:var(--muted);">Chưa có đề nào.</p>`
      }
    </div>
  `;

  document.querySelectorAll(".chip").forEach((btn) => {
    btn.onclick = () => {
      activeSubject = btn.dataset.sub;
      renderHome();
    };
  });
}

function handleRoute() {
  const hash = window.location.hash;
  if (hash.startsWith("#note=")) {
    const file = decodeURIComponent(hash.slice(6));
    const item = manifest.notes.find((n) => n.file === file);
    copyBtn.style.display = "inline-block";
    NotesModule.open(file, item ? item.subject : "Kiến thức", appEl);
  } else if (hash.startsWith("#quiz=")) {
    const file = decodeURIComponent(hash.slice(6));
    copyBtn.style.display = "inline-block";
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
    appEl.innerHTML = `<div class="panel">Không đọc được <code>content/manifest.json</code>. Hãy chạy bằng Live Server hoặc mở trên GitHub Pages.</div>`;
  }
}

init();