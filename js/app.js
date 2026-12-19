const appEl = document.getElementById("app");
const copyBtn = document.getElementById("copy-link-btn");
const themeBtn = document.getElementById("theme-toggle");
const backupBtn = document.getElementById("backup-btn");
const topBtn = document.getElementById("back-to-top");
const toastEl = document.getElementById("toast");
const modalRoot = document.getElementById("modal-root");
const mistakesBadge = document.getElementById("mistakes-badge");

let manifest = { notes: [], quizzes: [], flashcards: [] };
let searchQuery = "";
let subjectTab = "all"; // "all" | "notes" | "quizzes" | "flashcards"
let toastTimer = null;

window.showToast = (msg) => {
  if (!toastEl) return;
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove("show"), 2300);
};

/* ---------- Shared Store & Utilities ---------- */
window.StudyStore = (() => {
  const KEYS = {
    scores: "studyhub_scores",
    readNotes: "studyhub_read_notes",
    drafts: "studyhub_drafts",
    mistakes: "studyhub_mistakes",
    flashcards: "studyhub_flashcards",
    recent: "studyhub_recent"
  };

  function readJson(key, fallback) {
    try {
      const val = localStorage.getItem(key);
      return val ? JSON.parse(val) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function writeJson(key, data) {
    try {
      localStorage.setItem(key, JSON.stringify(data));
    } catch (_) {}
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function getSubjectMeta(subject) {
    const s = String(subject || "").toLowerCase();
    if (s.includes("sinh")) {
      return {
        color: "#059669",
        icon: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 15c6.667-6 13.333 0 20-6"/><path d="M9 22c1.798-1.998 2.518-3.995 2.807-5.993"/><path d="M15 2c-1.798 1.998-2.518 3.995-2.807 5.993"/><path d="m17 6-2.5-2.5"/><path d="m14 8-1-1"/><path d="m7 18 2.5 2.5"/><path d="m3.5 14.5.5.5"/><path d="m20 9 .5.5"/><path d="m6.5 12.5 1 1"/><path d="m16.5 10.5 1 1"/><path d="m10 16 1.5 1.5"/></svg>`
      };
    }
    if (s.includes("hóa") || s.includes("hoa")) {
      return {
        color: "#4f46e5",
        icon: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 2v7.527a2 2 0 0 1-.211.896L4.72 20.55a1 1 0 0 0 .9 1.45h12.76a1 1 0 0 0 .9-1.45l-5.069-10.127A2 2 0 0 1 14 9.527V2"/><path d="M8.5 2h7"/><path d="M7 16h10"/></svg>`
      };
    }
    if (s.includes("toán") || s.includes("toan")) {
      return {
        color: "#ea580c",
        icon: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="M8 12h8"/><path d="M12 8v8"/></svg>`
      };
    }
    if (s.includes("lý") || s.includes("vật") || s.includes("ly")) {
      return {
        color: "#0284c7",
        icon: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="2"/><path d="M20.2 20.2c2.04-2.03.02-7.36-4.5-11.9-4.54-4.52-9.87-6.54-11.9-4.5-2.04 2.03-.02 7.36 4.5 11.9 4.54 4.52 9.87 6.54 11.9 4.5Z"/><path d="M15.7 15.7c4.52-4.54 6.54-9.87 4.5-11.9-2.03-2.04-7.36-.02-11.9 4.5-4.52 4.54-6.54 9.87-4.5 11.9 2.03 2.04 7.36.02 11.9-4.5Z"/></svg>`
      };
    }
    if (s.includes("anh") || s.includes("english")) {
      return {
        color: "#db2777",
        icon: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"/><path d="M2 12h20"/></svg>`
      };
    }
    return {
      color: "#0d9488",
      icon: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>`
    };
  }

  function refreshTopbarBadges() {
    const count = getMistakes().length;
    if (mistakesBadge) {
      mistakesBadge.textContent = String(count);
      mistakesBadge.style.display = count > 0 ? "inline-flex" : "none";
    }
  }

  function getScores() { return readJson(KEYS.scores, {}); }
  function saveScore(file, score10) {
    const all = getScores();
    const prev = all[file];
    const num = Number(score10);
    all[file] = {
      best: prev ? Math.max(prev.best, num) : num,
      last: num,
      attempts: (prev?.attempts || 0) + 1,
      updatedAt: Date.now()
    };
    writeJson(KEYS.scores, all);
  }

  function getReadNotes() { return readJson(KEYS.readNotes, {}); }
  function isNoteRead(file) { return !!getReadNotes()[file]; }
  function toggleNoteRead(file) {
    const all = getReadNotes();
    if (all[file]) delete all[file];
    else all[file] = Date.now();
    writeJson(KEYS.readNotes, all);
    return !!all[file];
  }

  function getDrafts() { return readJson(KEYS.drafts, {}); }
  function getDraft(file) { return getDrafts()[file] || null; }
  function saveDraft(file, data) {
    const all = getDrafts();
    all[file] = { ...data, updatedAt: Date.now() };
    writeJson(KEYS.drafts, all);
  }
  function clearDraft(file) {
    const all = getDrafts();
    if (all[file]) {
      delete all[file];
      writeJson(KEYS.drafts, all);
    }
  }

  function getMistakes(subject) {
    const list = readJson(KEYS.mistakes, []);
    if (!subject || subject === "Tất cả") return list;
    return list.filter((m) => m.subject === subject);
  }
  function addMistake(entry) {
    const list = readJson(KEYS.mistakes, []);
    const idx = list.findIndex((m) => m.id === entry.id);
    if (idx >= 0) {
      list[idx].wrongCount = (list[idx].wrongCount || 1) + 1;
      list[idx].lastWrongAt = Date.now();
      list[idx].questionObj = entry.questionObj;
    } else {
      list.unshift({ ...entry, wrongCount: 1, lastWrongAt: Date.now() });
    }
    writeJson(KEYS.mistakes, list.slice(0, 300));
    refreshTopbarBadges();
  }
  function removeMistakes(ids) {
    const idSet = new Set(ids);
    const list = readJson(KEYS.mistakes, []).filter((m) => !idSet.has(m.id));
    writeJson(KEYS.mistakes, list);
    refreshTopbarBadges();
  }

  function getAllFlashcards() { return readJson(KEYS.flashcards, {}); }
  function getFlashcardProgress(deckKey) { return getAllFlashcards()[deckKey] || {}; }
  function setFlashcardStatus(deckKey, cardId, status) {
    const all = getAllFlashcards();
    if (!all[deckKey]) all[deckKey] = {};
    all[deckKey][cardId] = status;
    writeJson(KEYS.flashcards, all);
  }
  function clearFlashcardProgress(deckKey) {
    const all = getAllFlashcards();
    if (all[deckKey]) {
      delete all[deckKey];
      writeJson(KEYS.flashcards, all);
    }
  }
  function getKnownCardsCount(deckKey) {
    const all = getAllFlashcards();
    if (deckKey) {
      return Object.values(all[deckKey] || {}).filter((v) => v === "known").length;
    }
    return Object.values(all).reduce(
      (sum, deck) => sum + Object.values(deck || {}).filter((v) => v === "known").length,
      0
    );
  }

  function getRecent() { return readJson(KEYS.recent, null); }
  function setRecent(item) { writeJson(KEYS.recent, { ...item, at: Date.now() }); }

  function exportAll() {
    return {
      app: "NamFarm",
      version: 5,
      exportedAt: new Date().toISOString(),
      scores: getScores(),
      readNotes: getReadNotes(),
      drafts: getDrafts(),
      mistakes: getMistakes(),
      flashcards: getAllFlashcards(),
      recent: getRecent()
    };
  }

  function importAll(payload) {
    if (!payload || typeof payload !== "object") throw new Error("File sao lưu không hợp lệ.");
    if (payload.scores) writeJson(KEYS.scores, payload.scores);
    if (payload.readNotes) writeJson(KEYS.readNotes, payload.readNotes);
    if (payload.drafts) writeJson(KEYS.drafts, payload.drafts);
    if (Array.isArray(payload.mistakes)) writeJson(KEYS.mistakes, payload.mistakes);
    if (payload.flashcards) writeJson(KEYS.flashcards, payload.flashcards);
    if (payload.recent) writeJson(KEYS.recent, payload.recent);
    refreshTopbarBadges();
  }

  function clearAll() {
    Object.values(KEYS).forEach((k) => localStorage.removeItem(k));
    refreshTopbarBadges();
  }

  return {
    escapeHtml,
    getSubjectMeta,
    getManifest: () => manifest,
    refreshTopbarBadges,
    getScores, saveScore,
    getReadNotes, isNoteRead, toggleNoteRead,
    getDrafts, getDraft, saveDraft, clearDraft,
    getMistakes, addMistake, removeMistakes,
    getAllFlashcards, getFlashcardProgress, setFlashcardStatus, clearFlashcardProgress, getKnownCardsCount,
    getRecent, setRecent,
    exportAll, importAll, clearAll
  };
})();

/* ---------- Theme & Global UI ---------- */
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
  try {
    await navigator.clipboard.writeText(window.location.href);
    window.showToast("Đã copy link chia sẻ!");
  } catch (_) {
    window.showToast("Không thể copy tự động trên trình duyệt này.");
  }
};

/* ---------- Backup / Restore Modal ---------- */
function closeModal() {
  modalRoot.innerHTML = "";
}

function openBackupModal() {
  const scoresCount = Object.keys(StudyStore.getScores()).length;
  const readCount = Object.keys(StudyStore.getReadNotes()).length;
  const knownCards = StudyStore.getKnownCardsCount();
  const mistakesCount = StudyStore.getMistakes().length;

  modalRoot.innerHTML = `
    <div class="modal-backdrop" id="modal-backdrop">
      <div class="modal-box" role="dialog" aria-modal="true">
        <div class="modal-head">
          <h3>Kho dữ liệu NamFarm</h3>
          <button class="icon-btn" id="modal-close" aria-label="Đóng">✕</button>
        </div>
        <div class="modal-stats">
          <div class="modal-stat"><strong>${readCount}</strong><span>Bài đã đọc</span></div>
          <div class="modal-stat"><strong>${scoresCount}</strong><span>Đề đã làm</span></div>
          <div class="modal-stat"><strong>${knownCards}</strong><span>Thẻ đã thuộc</span></div>
          <div class="modal-stat"><strong>${mistakesCount}</strong><span>Câu hay sai</span></div>
        </div>
        <div class="modal-actions">
          <button class="btn" id="btn-export-data">Tải file sao lưu (.json)</button>
          <label class="btn-outline" style="width:100%;">
            Khôi phục từ file (.json)
            <input type="file" id="input-import-data" accept="application/json" style="display:none;" />
          </label>
          <button class="btn-outline danger" id="btn-clear-data">Xóa toàn bộ tiến độ trên máy này</button>
        </div>
      </div>
    </div>
  `;

  document.getElementById("modal-close").onclick = closeModal;
  document.getElementById("modal-backdrop").onclick = (e) => {
    if (e.target.id === "modal-backdrop") closeModal();
  };

  document.getElementById("btn-export-data").onclick = () => {
    const data = StudyStore.exportAll();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `namfarm-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    window.showToast("Đã tải file sao lưu tiến độ NamFarm!");
  };

  document.getElementById("input-import-data").onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      StudyStore.importAll(JSON.parse(text));
      closeModal();
      handleRoute();
      window.showToast("Khôi phục dữ liệu thành công!");
    } catch (err) {
      window.showToast("Lỗi khôi phục: " + err.message);
    }
  };

  document.getElementById("btn-clear-data").onclick = () => {
    if (confirm("Bạn có chắc chắn muốn xóa toàn bộ điểm số, bài đã đọc, thẻ đã thuộc, bản nháp và sổ tay câu sai?")) {
      StudyStore.clearAll();
      closeModal();
      handleRoute();
      window.showToast("Đã xóa sạch tiến độ học tập.");
    }
  };
}

backupBtn.onclick = openBackupModal;

/* ---------- Card Render Helpers ---------- */
function renderNoteCard(n, readNotes) {
  const isRead = !!readNotes[n.file];
  const esc = StudyStore.escapeHtml;
  return `
    <a class="card" href="#note=${encodeURIComponent(n.file)}">
      <div class="card-top">
        <span class="badge badge-note">${esc(n.subject)}</span>
        ${isRead ? `<span class="badge badge-score">✓ Đã học</span>` : `<span class="badge badge-muted">Lý thuyết</span>`}
      </div>
      <h3>${esc(n.title)}</h3>
      <p>${esc(n.desc || "")}</p>
      <div class="card-foot">
        <span>${isRead ? "Ôn lại lý thuyết" : "Đọc tóm tắt"}</span>
        <span>→</span>
      </div>
    </a>
  `;
}

function renderQuizCard(q, scores, drafts) {
  const record = scores[q.file];
  const draft = drafts[q.file];
  const draftCount = draft && draft.answers ? Object.keys(draft.answers).length : 0;
  const knownCount = StudyStore.getKnownCardsCount(`quiz:${q.file}`);
  const esc = StudyStore.escapeHtml;

  let statusBadge = "";
  if (draftCount > 0) {
    statusBadge = `<span class="badge badge-draft">Đang làm dở (${draftCount} câu)</span>`;
  } else if (record) {
    statusBadge = `<span class="badge badge-score">Cao nhất: ${record.best}đ</span>`;
  }

  return `
    <div class="card-box">
      <a class="card-main-link" href="#quiz=${encodeURIComponent(q.file)}">
        <div class="card-top">
          <span class="badge">${esc(q.subject)}</span>
          ${statusBadge}
        </div>
        <h3>${esc(q.title)}</h3>
        <p>${esc(q.desc || "")}</p>
      </a>
      <div class="card-foot-dual">
        <a class="card-action-primary" href="#quiz=${encodeURIComponent(q.file)}">
          <span>${draftCount > 0 ? "Tiếp tục làm đề" : record ? `Làm lại (${record.attempts} lần)` : "Làm đề ngay"}</span>
          <span>→</span>
        </a>
        <a class="btn-fc-mini" href="#flashcards=quiz:${encodeURIComponent(q.file)}" title="Học bộ câu hỏi này dưới dạng thẻ lật">
          <span>Flashcards${knownCount > 0 ? ` (${knownCount}✓)` : ""}</span>
        </a>
      </div>
    </div>
  `;
}

function renderCustomDeckCard(d) {
  const knownCount = StudyStore.getKnownCardsCount(`deck:${d.file}`);
  const esc = StudyStore.escapeHtml;
  return `
    <a class="card" href="#flashcards=deck:${encodeURIComponent(d.file)}">
      <div class="card-top">
        <span class="badge badge-fc">${esc(d.subject)}</span>
        ${knownCount > 0 ? `<span class="badge badge-score">Đã thuộc ${knownCount} thẻ</span>` : `<span class="badge badge-muted">Flashcards</span>`}
      </div>
      <h3>${esc(d.title)}</h3>
      <p>${esc(d.desc || "")}</p>
      <div class="card-foot" style="color:#059669;">
        <span>Lật thẻ ôn nhanh</span>
        <span>→</span>
      </div>
    </a>
  `;
}

function getAllSubjects() {
  return [
    ...new Set([
      ...(manifest.notes || []).map((x) => x.subject),
      ...(manifest.quizzes || []).map((x) => x.subject),
      ...(manifest.flashcards || []).map((x) => x.subject)
    ])
  ];
}

/* ---------- Home Dashboard (Subject Hub) ---------- */
function renderHomeContent() {
  const container = document.getElementById("home-dynamic");
  if (!container) return;

  const esc = StudyStore.escapeHtml;
  const qText = searchQuery.trim().toLowerCase();
  const scores = StudyStore.getScores();
  const readNotes = StudyStore.getReadNotes();
  const drafts = StudyStore.getDrafts();

  if (qText) {
    const matchFn = (item) =>
      (item.title || "").toLowerCase().includes(qText) ||
      (item.desc || "").toLowerCase().includes(qText) ||
      (item.subject || "").toLowerCase().includes(qText);

    const notes = (manifest.notes || []).filter(matchFn);
    const quizzes = (manifest.quizzes || []).filter(matchFn);
    const decks = (manifest.flashcards || []).filter(matchFn);

    container.innerHTML = `
      <div class="section-head">
        <div class="section-head-left">
          <h2>Kết quả tìm kiếm cho "${esc(searchQuery)}"</h2>
          <span class="count-pill">${notes.length + quizzes.length + decks.length}</span>
        </div>
      </div>

      ${notes.length ? `
        <div class="section-head" style="margin-top:14px;">
          <div class="section-head-left"><h2>Lý thuyết</h2><span class="count-pill">${notes.length}</span></div>
        </div>
        <div class="grid">${notes.map((n) => renderNoteCard(n, readNotes)).join("")}</div>
      ` : ""}

      ${quizzes.length ? `
        <div class="section-head">
          <div class="section-head-left"><h2>Đề luyện tập & Flashcards</h2><span class="count-pill">${quizzes.length}</span></div>
        </div>
        <div class="grid">${quizzes.map((q) => renderQuizCard(q, scores, drafts)).join("")}</div>
      ` : ""}

      ${decks.length ? `
        <div class="section-head">
          <div class="section-head-left"><h2>Bộ thẻ Flashcards riêng</h2><span class="count-pill">${decks.length}</span></div>
        </div>
        <div class="grid">${decks.map((d) => renderCustomDeckCard(d)).join("")}</div>
      ` : ""}

      ${!notes.length && !quizzes.length && !decks.length ? `
        <div class="panel" style="color:var(--muted);text-align:center;">
          Không tìm thấy môn học, bài lý thuyết hoặc bộ đề nào khớp với từ khóa.
        </div>
      ` : ""}
    `;
    return;
  }

  const subjects = getAllSubjects();
  const subjectCardsHtml = subjects
    .map((sub) => {
      const meta = StudyStore.getSubjectMeta(sub);
      const subNotes = (manifest.notes || []).filter((n) => n.subject === sub);
      const subQuizzes = (manifest.quizzes || []).filter((q) => q.subject === sub);
      const subDecks = (manifest.flashcards || []).filter((d) => d.subject === sub);
      const totalItems = subNotes.length + subQuizzes.length;
      const doneNotes = subNotes.filter((n) => readNotes[n.file]).length;
      const doneQuizzes = subQuizzes.filter((q) => scores[q.file]).length;
      const pct = totalItems ? Math.round(((doneNotes + doneQuizzes) / totalItems) * 100) : 0;

      const avgList = subQuizzes.map((q) => scores[q.file]?.best).filter((v) => typeof v === "number");
      const avgStr = avgList.length ? `${(avgList.reduce((a, b) => a + b, 0) / avgList.length).toFixed(1)}đ TB` : "Chưa có điểm";

      const previewItems = [...subNotes.slice(0, 1), ...subQuizzes.slice(0, 2)].slice(0, 3);
      const subMetaExtra = subDecks.length ? ` • ${subDecks.length} bộ thẻ` : "";

      return `
        <a class="subject-card" href="#subject=${encodeURIComponent(sub)}" style="--sub-color:${meta.color};">
          <div class="subject-card-head">
            <div class="subject-avatar">${meta.icon}</div>
            <div>
              <h3>${esc(sub)}</h3>
              <div class="subject-submeta">${subNotes.length} lý thuyết • ${subQuizzes.length} bộ đề${subMetaExtra}</div>
            </div>
          </div>

          <div class="subject-preview-list">
            ${previewItems
              .map(
                (it) => `<div class="subject-preview-item"><span class="preview-dot"></span><span>${esc(it.title)}</span></div>`
              )
              .join("")}
          </div>

          <div class="subject-progress-wrap">
            <div class="subject-progress-row">
              <span>Tiến độ (${doneNotes + doneQuizzes}/${totalItems})</span>
              <span>${pct}% • ${avgStr}</span>
            </div>
            <div class="mini-track"><div class="mini-fill" style="width:${pct}%;"></div></div>
          </div>

          <div class="subject-foot">
            <span>Vào cày môn ${esc(sub)}</span>
            <span>→</span>
          </div>
        </a>
      `;
    })
    .join("");

  container.innerHTML = `
    <div class="section-head">
      <div class="section-head-left">
        <h2>Các luống môn học</h2>
        <span class="count-pill">${subjects.length} môn</span>
      </div>
    </div>
    <div class="subject-grid">${subjectCardsHtml}</div>
  `;
}

function renderHome() {
  copyBtn.style.display = "none";
  const esc = StudyStore.escapeHtml;
  const scores = StudyStore.getScores();
  const readNotes = StudyStore.getReadNotes();
  const recent = StudyStore.getRecent();
  const mistakes = StudyStore.getMistakes();
  const knownCards = StudyStore.getKnownCardsCount();

  const completedQuizzes = (manifest.quizzes || []).filter((q) => scores[q.file]).length;
  const completedNotes = (manifest.notes || []).filter((n) => readNotes[n.file]).length;

  let quickStripHtml = "";
  if (recent || mistakes.length > 0) {
    quickStripHtml = `<div class="quick-strip">`;
    if (recent && recent.href) {
      quickStripHtml += `
        <a class="quick-banner" href="${esc(recent.href)}">
          <div class="quick-banner-left">
            <div class="quick-icon">
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polygon points="6 3 20 12 6 21 6 3"/></svg>
            </div>
            <div style="min-width:0;">
              <div class="quick-label">Học tiếp gần nhất • ${esc(recent.subject || "")}</div>
              <div class="quick-title">${esc(recent.title || "Tiếp tục bài học")}</div>
            </div>
          </div>
          <span style="font-weight:700;color:var(--primary);flex-shrink:0;">Mở →</span>
        </a>
      `;
    }
    if (mistakes.length > 0) {
      quickStripHtml += `
        <a class="quick-banner warn-banner" href="#mistakes">
          <div class="quick-banner-left">
            <div class="quick-icon">
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>
            </div>
            <div style="min-width:0;">
              <div class="quick-label">Sổ tay lỗi sai</div>
              <div class="quick-title">Bạn còn ${mistakes.length} câu cần ôn lại</div>
            </div>
          </div>
          <span style="font-weight:700;color:var(--warn);flex-shrink:0;">Ôn ngay →</span>
        </a>
      `;
    }
    quickStripHtml += `</div>`;
  }

  appEl.innerHTML = `
    <section class="hero">
      <div>
        <span class="hero-tag">NamFarm • Cày kiến thức & Luyện đề</span>
        <h1>Nông trại ôn thi của Nam</h1>
        <p>Chọn môn học để xem lý thuyết trọng tâm, lật Flashcards ghi nhớ nhanh và luyện đề theo từng bài/chuyên đề.</p>
      </div>
      <div class="hero-stats">
        <div class="stat-pill">
          <strong>${completedNotes}/${(manifest.notes || []).length}</strong>
          <span>Lý thuyết</span>
        </div>
        <div class="stat-pill">
          <strong>${completedQuizzes}/${(manifest.quizzes || []).length}</strong>
          <span>Bộ đề Quiz</span>
        </div>
        <div class="stat-pill">
          <strong>${knownCards}</strong>
          <span>Thẻ đã thuộc</span>
        </div>
      </div>
    </section>

    ${quickStripHtml}

    <div class="controls-bar">
      <div class="search-wrap" style="max-width:100%;">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
        <input type="text" class="search-input" id="search-input" value="${esc(searchQuery)}" placeholder="Tìm nhanh môn học, chương, bài lý thuyết hoặc bộ đề..." />
      </div>
    </div>

    <div id="home-dynamic"></div>
  `;

  document.getElementById("search-input").oninput = (e) => {
    searchQuery = e.target.value;
    renderHomeContent();
  };

  renderHomeContent();
}

/* ---------- Subject Detail View (Phân bài theo từng môn) ---------- */
function renderSubject(subject) {
  copyBtn.style.display = "inline-flex";
  const esc = StudyStore.escapeHtml;
  const meta = StudyStore.getSubjectMeta(subject);
  const scores = StudyStore.getScores();
  const readNotes = StudyStore.getReadNotes();
  const drafts = StudyStore.getDrafts();

  const subNotes = (manifest.notes || []).filter((n) => n.subject === subject);
  const subQuizzes = (manifest.quizzes || []).filter((q) => q.subject === subject);
  const subDecks = (manifest.flashcards || []).filter((d) => d.subject === subject);
  const subMistakes = StudyStore.getMistakes(subject);

  const doneNotes = subNotes.filter((n) => readNotes[n.file]).length;
  const doneQuizzes = subQuizzes.filter((q) => scores[q.file]).length;

  function drawSubjectBody(filterText = "") {
    const q = filterText.trim().toLowerCase();
    const match = (it) => !q || (it.title || "").toLowerCase().includes(q) || (it.desc || "").toLowerCase().includes(q);
    const notes = subNotes.filter(match);
    const quizzes = subQuizzes.filter(match);
    const decks = subDecks.filter(match);
    const bodyEl = document.getElementById("subject-body");
    if (!bodyEl) return;

    const showNotes = subjectTab === "all" || subjectTab === "notes";
    const showQuizzes = subjectTab === "all" || subjectTab === "quizzes";
    const showDecks = (subjectTab === "all" || subjectTab === "flashcards") && decks.length > 0;

    bodyEl.innerHTML = `
      ${showNotes ? `
        <div class="section-head">
          <div class="section-head-left">
            <h2>1. Lý thuyết trọng tâm</h2>
            <span class="count-pill">${notes.length}</span>
          </div>
        </div>
        <div class="grid">
          ${notes.length ? notes.map((n) => renderNoteCard(n, readNotes)).join("") : `<div class="panel" style="grid-column:1/-1;color:var(--muted);">Chưa có bài lý thuyết phù hợp.</div>`}
        </div>
      ` : ""}

      ${showQuizzes ? `
        <div class="section-head">
          <div class="section-head-left">
            <h2>${showNotes ? "2. " : ""}Luyện đề & Flashcards theo bài</h2>
            <span class="count-pill">${quizzes.length}</span>
          </div>
        </div>
        <div class="grid">
          ${quizzes.length ? quizzes.map((qz) => renderQuizCard(qz, scores, drafts)).join("") : `<div class="panel" style="grid-column:1/-1;color:var(--muted);">Chưa có bộ đề luyện tập phù hợp.</div>`}
        </div>
      ` : ""}

      ${showDecks ? `
        <div class="section-head">
          <div class="section-head-left">
            <h2>Bộ thẻ Flashcards chuyên đề</h2>
            <span class="count-pill">${decks.length}</span>
          </div>
        </div>
        <div class="grid">
          ${decks.map((d) => renderCustomDeckCard(d)).join("")}
        </div>
      ` : ""}
    `;
  }

  appEl.innerHTML = `
    <nav class="breadcrumb">
      <a href="#">Trang chủ</a>
      <span>/</span>
      <span class="crumb-current">${esc(subject)}</span>
    </nav>

    <section class="subject-banner" style="--sub-color:${meta.color};">
      <div class="subject-banner-left">
        <div class="subject-banner-icon">${meta.icon}</div>
        <div>
          <h1>${esc(subject)}</h1>
          <p>Đã học ${doneNotes}/${subNotes.length} tài liệu lý thuyết • Hoàn thành ${doneQuizzes}/${subQuizzes.length} bộ đề</p>
        </div>
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        ${subMistakes.length > 0 ? `<a href="#mistakes=${encodeURIComponent(subject)}" class="btn-outline btn-sm" style="background:rgba(255,255,255,0.16);border-color:rgba(255,255,255,0.35);color:#fff;">Ôn ${subMistakes.length} câu sai môn này</a>` : ""}
        <a href="#" class="btn-outline btn-sm" style="background:rgba(255,255,255,0.12);border-color:rgba(255,255,255,0.3);color:#fff;">← Đổi môn</a>
      </div>
    </section>

    <div class="controls-bar">
      <div class="search-wrap">
        <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
        <input type="text" class="search-input" id="subject-search" placeholder="Tìm bài học, chương trong môn ${esc(subject)}..." />
      </div>
      <div class="filter-bar">
        <button class="chip ${subjectTab === "all" ? "active" : ""}" data-tab="all">Tất cả (${subNotes.length + subQuizzes.length + subDecks.length})</button>
        <button class="chip ${subjectTab === "notes" ? "active" : ""}" data-tab="notes">Lý thuyết (${subNotes.length})</button>
        <button class="chip ${subjectTab === "quizzes" ? "active" : ""}" data-tab="quizzes">Luyện đề (${subQuizzes.length})</button>
        ${subDecks.length ? `<button class="chip ${subjectTab === "flashcards" ? "active" : ""}" data-tab="flashcards">Flashcards (${subDecks.length})</button>` : ""}
      </div>
    </div>

    <div id="subject-body"></div>
  `;

  const subSearchEl = document.getElementById("subject-search");
  subSearchEl.oninput = (e) => drawSubjectBody(e.target.value);

  document.querySelectorAll("[data-tab]").forEach((btn) => {
    btn.onclick = () => {
      subjectTab = btn.dataset.tab;
      document.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("active", b.dataset.tab === subjectTab));
      drawSubjectBody(subSearchEl.value);
    };
  });

  drawSubjectBody();
  window.scrollTo({ top: 0 });
}

/* ---------- Router ---------- */
function handleRoute() {
  QuizModule.cleanup();
  NotesModule.cleanup();
  if (window.FlashcardsModule?.cleanup) FlashcardsModule.cleanup();
  StudyStore.refreshTopbarBadges();

  const hash = window.location.hash;
  if (hash.startsWith("#subject=")) {
    const sub = decodeURIComponent(hash.slice(9));
    subjectTab = "all";
    renderSubject(sub);
  } else if (hash.startsWith("#note=")) {
    const file = decodeURIComponent(hash.slice(6));
    const item = (manifest.notes || []).find((n) => n.file === file) || { file, subject: "Kiến thức", title: file };
    copyBtn.style.display = "inline-flex";
    NotesModule.open(file, item, appEl);
  } else if (hash.startsWith("#quiz=")) {
    const file = decodeURIComponent(hash.slice(6));
    const item = (manifest.quizzes || []).find((q) => q.file === file) || { file, subject: "Luyện đề", title: file };
    copyBtn.style.display = "inline-flex";
    QuizModule.open(file, item, appEl);
  } else if (hash.startsWith("#flashcards=")) {
    const raw = hash.slice(12);
    copyBtn.style.display = "inline-flex";
    if (raw.startsWith("deck:")) {
      const file = decodeURIComponent(raw.slice(5));
      const item = (manifest.flashcards || []).find((d) => d.file === file) || { file, subject: "Flashcards", title: file };
      FlashcardsModule.openDeck(file, item, appEl);
    } else {
      const file = decodeURIComponent(raw.startsWith("quiz:") ? raw.slice(5) : raw);
      const item = (manifest.quizzes || []).find((q) => q.file === file) || { file, subject: "Ôn tập", title: file };
      FlashcardsModule.openFromQuiz(file, item, appEl);
    }
  } else if (hash === "#mistakes" || hash.startsWith("#mistakes=")) {
    const sub = hash.startsWith("#mistakes=") ? decodeURIComponent(hash.slice(10)) : "Tất cả";
    copyBtn.style.display = "none";
    QuizModule.openMistakes(sub, appEl);
  } else {
    renderHome();
  }
}

async function init() {
  try {
    const res = await fetch(`content/manifest.json?t=${Date.now()}`);
    const data = await res.json();
    manifest = {
      notes: data.notes || [],
      quizzes: data.quizzes || [],
      flashcards: data.flashcards || []
    };
    window.addEventListener("hashchange", handleRoute);
    handleRoute();
  } catch (err) {
    appEl.innerHTML = `<div class="panel">Không đọc được <code>content/manifest.json</code>. Hãy kiểm tra lại đường dẫn file trên GitHub.</div>`;
  }
}

init();