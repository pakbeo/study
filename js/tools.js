window.NamTools = (() => {
  /* =========================================================
     1. Deterministic Seeded Random (cho Trộn đề & Thách đấu)
     ========================================================= */
  function hashSeed(input) {
    const str = String(input ?? "namfarm");
    let h = 2166136261 >>> 0;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function createRng(seed) {
    let a = typeof seed === "number" ? (seed >>> 0) : hashSeed(seed);
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function seededShuffle(arr, seed) {
    const rng = createRng(seed);
    const out = [...arr];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  function randomSeedCode() {
    return String(Math.floor(100000 + Math.random() * 900000));
  }

  /* =========================================================
     2. Challenge URL Encoder / Decoder (UTF-8 Safe Base64URL)
     ========================================================= */
  function encodeChallenge(payload) {
    try {
      const bytes = new TextEncoder().encode(JSON.stringify(payload));
      let bin = "";
      bytes.forEach((b) => { bin += String.fromCharCode(b); });
      return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    } catch (_) {
      return "";
    }
  }

  function decodeChallenge(str) {
    try {
      let b64 = String(str || "").replace(/-/g, "+").replace(/_/g, "/");
      while (b64.length % 4) b64 += "=";
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      return JSON.parse(new TextDecoder().decode(bytes));
    } catch (_) {
      return null;
    }
  }

  /* =========================================================
     3. Score Card PNG Generator (HTML5 Canvas)
     ========================================================= */
  function drawRoundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  function wrapCanvasText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
    const words = String(text || "").split(/\s+/);
    let line = "";
    let lines = [];
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = w;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    if (maxLines && lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      lines[maxLines - 1] = lines[maxLines - 1].replace(/\s*\S*$/, "…");
    }
    lines.forEach((ln, idx) => ctx.fillText(ln, x, y + idx * lineHeight));
    return lines.length;
  }

  function getRankInfo(scoreNum) {
    if (scoreNum >= 9.0) return { grade: "S", label: "Xuất sắc", color: "#2d7a5b", bg: "#dff3ea" };
    if (scoreNum >= 8.0) return { grade: "A", label: "Rất tốt", color: "#2f6f8f", bg: "#e0f0f7" };
    if (scoreNum >= 6.5) return { grade: "B", label: "Khá vững", color: "#9c6b1f", bg: "#f9eed7" };
    if (scoreNum >= 5.0) return { grade: "C", label: "Đạt yêu cầu", color: "#8c5b3f", bg: "#f4e7df" };
    return { grade: "D", label: "Cần cày thêm", color: "#a84444", bg: "#f9e3e3" };
  }

  function renderScoreCardCanvas(opts) {
    const W = 1080;
    const H = 640;
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d");

    const scoreNum = Number(opts.score10 || 0);
    const rank = getRankInfo(scoreNum);
    const playerName = opts.playerName || "Bạn học NamFarm";
    const subject = opts.subject || "Luyện đề";
    const title = opts.title || "Bài luyện tập";
    const detail = opts.detail || "";
    const timeStr = opts.timeStr || "00:00";
    const challengeLine = opts.challengeLine || "";
    const dateStr = new Date().toLocaleDateString("vi-VN");

    // Chill Warm Sage-Paper Background
    const grad = ctx.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, "#244c3f");
    grad.addColorStop(0.55, "#2f6454");
    grad.addColorStop(1, "#38646e");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    // Subtle decorative circles
    ctx.fillStyle = "rgba(255, 255, 255, 0.06)";
    ctx.beginPath();
    ctx.arc(W - 90, 90, 210, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(110, H - 50, 160, 0, Math.PI * 2);
    ctx.fill();

    // Inner Paper Card
    drawRoundRect(ctx, 44, 44, W - 88, H - 88, 28);
    ctx.fillStyle = "#fcfbf8";
    ctx.fill();

    // Top row: Brand + Date
    drawRoundRect(ctx, 84, 82, 168, 42, 12);
    ctx.fillStyle = "#e4f0eb";
    ctx.fill();
    ctx.fillStyle = "#2d6a54";
    ctx.font = "800 20px 'Be Vietnam Pro', system-ui, sans-serif";
    ctx.fillText("🌱 NamFarm", 104, 110);

    ctx.fillStyle = "#6c7a74";
    ctx.font = "600 18px 'Be Vietnam Pro', system-ui, sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(`${subject}  •  ${dateStr}`, W - 84, 109);
    ctx.textAlign = "left";

    // Player Name & Quiz Title
    ctx.fillStyle = "#5f6c66";
    ctx.font = "600 20px 'Be Vietnam Pro', system-ui, sans-serif";
    ctx.fillText(`Kết quả của ${playerName}`, 84, 174);

    ctx.fillStyle = "#1f2924";
    ctx.font = "800 32px 'Be Vietnam Pro', system-ui, sans-serif";
    const linesUsed = wrapCanvasText(ctx, title, 84, 218, W - 360, 42, 2);

    // Rank Badge on right
    const badgeX = W - 246;
    const badgeY = 160;
    drawRoundRect(ctx, badgeX, badgeY, 162, 174, 24);
    ctx.fillStyle = rank.bg;
    ctx.fill();
    ctx.strokeStyle = rank.color;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = rank.color;
    ctx.textAlign = "center";
    ctx.font = "800 84px 'Be Vietnam Pro', system-ui, sans-serif";
    ctx.fillText(rank.grade, badgeX + 81, badgeY + 106);
    ctx.font = "700 19px 'Be Vietnam Pro', system-ui, sans-serif";
    ctx.fillText(rank.label, badgeX + 81, badgeY + 146);
    ctx.textAlign = "left";

    // Score Display
    const scoreY = 238 + linesUsed * 42 + 46;
    ctx.fillStyle = "#2f6b56";
    ctx.font = "800 78px 'Be Vietnam Pro', system-ui, sans-serif";
    ctx.fillText(`${opts.score10}`, 84, scoreY);
    const scoreW = ctx.measureText(`${opts.score10}`).width;

    ctx.fillStyle = "#7c8a84";
    ctx.font = "700 32px 'Be Vietnam Pro', system-ui, sans-serif";
    ctx.fillText(" / 10 điểm", 84 + scoreW, scoreY - 4);

    // Stats Pills
    const statsY = scoreY + 34;
    ctx.fillStyle = "#4b5852";
    ctx.font = "600 21px 'Be Vietnam Pro', system-ui, sans-serif";
    ctx.fillText(`${detail}   •   Thời gian: ${timeStr}`, 84, statsY);

    // Optional Challenge Comparison Strip
    if (challengeLine) {
      drawRoundRect(ctx, 84, statsY + 26, W - 168, 54, 14);
      ctx.fillStyle = "#f2eee6";
      ctx.fill();
      ctx.fillStyle = "#2b4d40";
      ctx.font = "700 19px 'Be Vietnam Pro', system-ui, sans-serif";
      ctx.fillText(`⚔️ ${challengeLine}`, 106, statsY + 60);
    }

    // Footer divider & caption
    ctx.strokeStyle = "#e6e1d6";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(84, H - 102);
    ctx.lineTo(W - 84, H - 102);
    ctx.stroke();

    ctx.fillStyle = "#7a8781";
    ctx.font = "600 17px 'Be Vietnam Pro', system-ui, sans-serif";
    ctx.fillText("Cày kiến thức chill cùng bạn bè tại NamFarm", 84, H - 68);

    ctx.textAlign = "right";
    ctx.fillText("github.com/pakbeo/study", W - 84, H - 68);
    ctx.textAlign = "left";

    return canvas;
  }

  function openScoreCardModal(opts) {
    const modalRoot = document.getElementById("modal-root");
    if (!modalRoot) return;
    const canvas = renderScoreCardCanvas(opts);
    const dataUrl = canvas.toDataURL("image/png");

    modalRoot.innerHTML = `
      <div class="modal-backdrop" id="sc-backdrop">
        <div class="modal-box modal-wide" role="dialog" aria-modal="true">
          <div class="modal-head">
            <h3>Thẻ ảnh kết quả NamFarm</h3>
            <button class="icon-btn" id="sc-close" aria-label="Đóng">✕</button>
          </div>
          <div class="sc-preview-wrap">
            <img src="${dataUrl}" alt="Thẻ kết quả" class="sc-preview-img" />
          </div>
          <div class="sc-modal-actions">
            <button class="btn" id="sc-download">Tải ảnh PNG</button>
            <button class="btn-outline" id="sc-copy-img">Copy ảnh gửi Zalo/Mess</button>
          </div>
        </div>
      </div>
    `;

    const close = () => { modalRoot.innerHTML = ""; };
    document.getElementById("sc-close").onclick = close;
    document.getElementById("sc-backdrop").onclick = (e) => {
      if (e.target.id === "sc-backdrop") close();
    };

    document.getElementById("sc-download").onclick = () => {
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `namfarm-score-${Date.now()}.png`;
      a.click();
      window.showToast("Đã tải thẻ ảnh kết quả!");
    };

    document.getElementById("sc-copy-img").onclick = async () => {
      try {
        if (!navigator.clipboard || typeof ClipboardItem === "undefined") {
          throw new Error("Trình duyệt không hỗ trợ copy ảnh trực tiếp.");
        }
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
        await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
        window.showToast("Đã copy ảnh! Dán (Ctrl+V) vào Zalo/Messenger ngay.");
      } catch (_) {
        window.showToast("Trình duyệt chưa hỗ trợ copy ảnh, hãy bấm Tải ảnh PNG nhé.");
      }
    };
  }

  /* =========================================================
     4. Floating Scratchpad (Bảng nháp vẽ tay nổi)
     ========================================================= */
  const Scratchpad = (() => {
    let isOpen = false;
    let isTransparent = false;
    let isExpanded = false;
    let tool = "pen"; // "pen" | "eraser"
    let penColor = "#24312b";
    let penWidth = 2.6;
    let drawing = false;
    let lastPt = null;
    let canvas = null;
    let ctx = null;
    let history = [];

    function getDefaultInk() {
      return document.documentElement.getAttribute("data-theme") === "dark" ? "#e6ece8" : "#24312b";
    }

    function snapshot() {
      if (!canvas) return;
      if (history.length >= 20) history.shift();
      history.push(canvas.toDataURL());
    }

    function restoreSnapshot(dataUrl) {
      if (!canvas || !ctx) return;
      const img = new Image();
      img.onload = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      };
      img.src = dataUrl;
    }

    function resizeCanvasPreserve() {
      if (!canvas || !ctx) return;
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const prev = canvas.width && canvas.height ? canvas.toDataURL() : null;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      if (prev) {
        const img = new Image();
        img.onload = () => ctx.drawImage(img, 0, 0, rect.width, rect.height);
        img.src = prev;
      }
    }

    function getPoint(e) {
      const rect = canvas.getBoundingClientRect();
      return { x: e.clientX - rect.left, y: e.clientY - rect.top };
    }

    function bindCanvasEvents() {
      canvas.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 && e.pointerType === "mouse") return;
        snapshot();
        drawing = true;
        canvas.setPointerCapture(e.pointerId);
        lastPt = getPoint(e);
        ctx.beginPath();
        ctx.arc(lastPt.x, lastPt.y, (tool === "eraser" ? 12 : penWidth) / 2, 0, Math.PI * 2);
        if (tool === "eraser") {
          ctx.globalCompositeOperation = "destination-out";
          ctx.fill();
        } else {
          ctx.globalCompositeOperation = "source-over";
          ctx.fillStyle = penColor;
          ctx.fill();
        }
      });

      canvas.addEventListener("pointermove", (e) => {
        if (!drawing || !lastPt) return;
        const pt = getPoint(e);
        ctx.beginPath();
        ctx.moveTo(lastPt.x, lastPt.y);
        ctx.lineTo(pt.x, pt.y);
        if (tool === "eraser") {
          ctx.globalCompositeOperation = "destination-out";
          ctx.lineWidth = 18;
        } else {
          ctx.globalCompositeOperation = "source-over";
          ctx.strokeStyle = penColor;
          ctx.lineWidth = penWidth;
        }
        ctx.stroke();
        lastPt = pt;
      });

      const stop = () => {
        drawing = false;
        lastPt = null;
        if (ctx) ctx.globalCompositeOperation = "source-over";
      };
      canvas.addEventListener("pointerup", stop);
      canvas.addEventListener("pointercancel", stop);
    }

    function mount() {
      const root = document.getElementById("scratchpad-root");
      if (!root) return;
      penColor = getDefaultInk();

      root.innerHTML = `
        <div class="sp-panel" id="sp-panel">
          <div class="sp-toolbar">
            <div class="sp-tools-left">
              <strong style="font-size:0.84rem;margin-right:4px;">Nháp</strong>
              <button class="sp-swatch active" data-sp-color="ink" title="Mực mặc định" style="background:${penColor};"></button>
              <button class="sp-swatch" data-sp-color="#3b7a64" title="Xanh lá dịu" style="background:#3b7a64;"></button>
              <button class="sp-swatch" data-sp-color="#c2594a" title="Đỏ đất" style="background:#c2594a;"></button>
              <button class="sp-swatch" data-sp-color="#3b6ea5" title="Xanh lam" style="background:#3b6ea5;"></button>
              <button class="sp-btn" id="sp-eraser" title="Tẩy">Tẩy</button>
              <button class="sp-btn" id="sp-undo" title="Hoàn tác">↺</button>
              <button class="sp-btn" id="sp-clear" title="Xóa hết">Xóa</button>
            </div>
            <div class="sp-tools-right">
              <button class="sp-btn" id="sp-trans" title="Nền trong suốt để nháp đè lên đề">Mờ</button>
              <button class="sp-btn" id="sp-expand" title="Phóng to / Thu nhỏ">⤢</button>
              <button class="sp-btn" id="sp-close" title="Đóng bảng nháp">✕</button>
            </div>
          </div>
          <div class="sp-canvas-wrap">
            <canvas id="sp-canvas"></canvas>
          </div>
        </div>
      `;

      const panel = document.getElementById("sp-panel");
      canvas = document.getElementById("sp-canvas");
      ctx = canvas.getContext("2d");
      bindCanvasEvents();
      setTimeout(resizeCanvasPreserve, 30);

      root.querySelectorAll(".sp-swatch").forEach((sw) => {
        sw.onclick = () => {
          tool = "pen";
          penColor = sw.dataset.spColor === "ink" ? getDefaultInk() : sw.dataset.spColor;
          root.querySelectorAll(".sp-swatch").forEach((s) => s.classList.remove("active"));
          sw.classList.add("active");
          document.getElementById("sp-eraser").classList.remove("active");
        };
      });

      document.getElementById("sp-eraser").onclick = (e) => {
        tool = tool === "eraser" ? "pen" : "eraser";
        e.currentTarget.classList.toggle("active", tool === "eraser");
      };

      document.getElementById("sp-undo").onclick = () => {
        if (!history.length) return;
        const prev = history.pop();
        restoreSnapshot(prev);
      };

      document.getElementById("sp-clear").onclick = () => {
        if (!canvas || !ctx) return;
        snapshot();
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      };

      document.getElementById("sp-trans").onclick = (e) => {
        isTransparent = !isTransparent;
        panel.classList.toggle("sp-transparent", isTransparent);
        e.currentTarget.classList.toggle("active", isTransparent);
      };

      document.getElementById("sp-expand").onclick = (e) => {
        isExpanded = !isExpanded;
        panel.classList.toggle("sp-expanded", isExpanded);
        e.currentTarget.classList.toggle("active", isExpanded);
        setTimeout(resizeCanvasPreserve, 60);
      };

      document.getElementById("sp-close").onclick = () => toggle(false);
    }

    function toggle(forceState) {
      const next = typeof forceState === "boolean" ? forceState : !isOpen;
      isOpen = next;
      const root = document.getElementById("scratchpad-root");
      const btn = document.getElementById("scratchpad-btn");
      if (btn) btn.classList.toggle("active-ok", isOpen);

      if (isOpen) {
        if (!document.getElementById("sp-panel")) mount();
        else {
          document.getElementById("sp-panel").style.display = "flex";
          setTimeout(resizeCanvasPreserve, 30);
        }
      } else if (root && document.getElementById("sp-panel")) {
        document.getElementById("sp-panel").style.display = "none";
      }
    }

    return { toggle };
  })();

  return {
    hashSeed,
    createRng,
    seededShuffle,
    randomSeedCode,
    encodeChallenge,
    decodeChallenge,
    openScoreCardModal,
    Scratchpad
  };
})();