const KEYS = {
  liked: "gf_liked_v2",
  avatar: "gf_avatar_v2",
  messages: "gf_msgs_v2",
  feedCache: "gf_feed_cache_v2"
};

const SWEET_CAPTIONS = [
  "Always my favorite memory 💕",
  "Captured with love ✨",
  "Pure happiness right here 🌸",
  "Every moment with you is special 💖",
  "Saved forever in our space 🌙",
  "Little smile, big memories 😊"
];

function createFallbackAvatar() {
  const c = document.createElement("canvas");
  c.width = 160;
  c.height = 160;
  const ctx = c.getContext("2d");
  ctx.fillStyle = "#18181f";
  ctx.fillRect(0, 0, 160, 160);
  ctx.fillStyle = "#f43f5e";
  ctx.beginPath();
  ctx.arc(80, 58, 28, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(80, 145, 52, Math.PI, 0);
  ctx.fill();
  return c.toDataURL("image/png");
}

const SAFE_AVATAR = createFallbackAvatar();

let selectedFiles = [];
let isUploading = false;
let elapsedTimer = null;
let feedItems = [];
let messagesList = [];
let activeFilter = "all";
let gameScore = 0;
let gameLeft = 20;
let gameLoopTimer = null;
let gameRunning = false;

function getAvatarSrc() {
  return localStorage.getItem(KEYS.avatar) || SAFE_AVATAR;
}

function applyAvatars() {
  const src = getAvatarSrc();
  ["homeAvatar", "topAvatar", "profileAvatar"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) el.src = src;
  });
}

document.getElementById("avatarPicker").addEventListener("change", (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas");
      c.width = 240;
      c.height = 240;
      const ctx = c.getContext("2d");
      const side = Math.min(img.width, img.height);
      const sx = (img.width - side) / 2;
      const sy = (img.height - side) / 2;
      ctx.drawImage(img, sx, sy, side, side, 0, 0, 240, 240);
      localStorage.setItem(KEYS.avatar, c.toDataURL("image/jpeg", 0.85));
      applyAvatars();
      renderFeed();
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
  e.target.value = "";
});

function openModal(id) {
  document.getElementById(id).classList.add("open");
}

function closeModal(id) {
  document.getElementById(id).classList.remove("open");
}

/* + Button -> Upload Options Modal */
function openUploadSheet() {
  if (isUploading) return;
  openModal("uploadSheetModal");
}

function triggerFileInput(inputId) {
  closeModal("uploadSheetModal");
  document.getElementById(inputId).click();
}

function formatSize(files) {
  const bytes = files.reduce((a, b) => a + (b.size || 0), 0);
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function estimateSec(files) {
  const bytes = files.reduce((a, b) => a + (b.size || 0), 0);
  return Math.max(2, files.length + Math.ceil(bytes / (300 * 1024)));
}

function resetSheetLabels() {
  ["pickPhotoBtn", "pickVideoBtn", "pickAudioBtn"].forEach((id) => {
    document.getElementById(id).classList.remove("picked");
  });
  document.getElementById("pickPhotoSub").textContent = "Multiple";
  document.getElementById("pickVideoSub").textContent = "Multiple";
  document.getElementById("pickAudioSub").textContent = "Multiple";
}

function onFilesSelected(fileList, type) {
  const arr = Array.from(fileList || []);
  if (!arr.length) return;
  selectedFiles = arr;
  resetSheetLabels();

  const label = `${arr.length} • ${formatSize(arr)}`;
  if (type === "photo") {
    document.getElementById("pickPhotoBtn").classList.add("picked");
    document.getElementById("pickPhotoSub").textContent = label;
  } else if (type === "video") {
    document.getElementById("pickVideoBtn").classList.add("picked");
    document.getElementById("pickVideoSub").textContent = label;
  } else {
    document.getElementById("pickAudioBtn").classList.add("picked");
    document.getElementById("pickAudioSub").textContent = label;
  }

  document.getElementById("statusBox").classList.remove("uploading");
  document.getElementById("timerLine").style.display = "none";
  document.getElementById("progressTrack").style.display = "none";
  document.getElementById("progressFill").style.width = "0%";
  document.getElementById("statusText").textContent = `${arr.length} ${type}(s) ready • ~${estimateSec(arr)}s`;

  const inp = document.getElementById("uploadPassInput");
  inp.value = "";
  openModal("uploadPassModal");
  setTimeout(() => inp.focus(), 80);
}

document.getElementById("photoInput").addEventListener("change", (e) => {
  onFilesSelected(e.target.files, "photo");
  e.target.value = "";
});

document.getElementById("videoInput").addEventListener("change", (e) => {
  onFilesSelected(e.target.files, "video");
  e.target.value = "";
});

document.getElementById("audioInput").addEventListener("change", (e) => {
  onFilesSelected(e.target.files, "audio");
  e.target.value = "";
});

function verifyUploadPass() {
  const val = document.getElementById("uploadPassInput").value.trim().toLowerCase();
  if (val !== APP_CONFIG.uploadPass.toLowerCase()) {
    closeModal("uploadPassModal");
    document.getElementById("statusText").textContent = "Galat upload password!";
    return;
  }
  closeModal("uploadPassModal");
  startUpload();
}

function toBase64(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || "").split(",")[1] || "");
    r.onerror = reject;
    r.readAsDataURL(file);
  });
}

async function startUpload() {
  if (!selectedFiles.length || isUploading) return;
  isUploading = true;

  const statusBox = document.getElementById("statusBox");
  const statusText = document.getElementById("statusText");
  const timerLine = document.getElementById("timerLine");
  const progressTrack = document.getElementById("progressTrack");
  const progressFill = document.getElementById("progressFill");

  statusBox.classList.add("uploading");
  timerLine.style.display = "block";
  progressTrack.style.display = "block";
  progressFill.style.width = "8%";

  const est = estimateSec(selectedFiles);
  let sec = 0;
  timerLine.textContent = `0s / ~${est}s`;

  clearInterval(elapsedTimer);
  elapsedTimer = setInterval(() => {
    sec++;
    timerLine.textContent = `${sec}s / ~${Math.max(est, sec + 1)}s`;
  }, 1000);

  let done = 0;
  for (let i = 0; i < selectedFiles.length; i++) {
    const f = selectedFiles[i];
    statusText.textContent = `Uploading ${i + 1}/${selectedFiles.length}...`;
    progressFill.style.width = `${Math.max(10, Math.round((i / selectedFiles.length) * 100))}%`;

    try {
      const b64 = await toBase64(f);
      await fetch(APP_CONFIG.driveWebAppUrl, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: f.name,
          mimeType: f.type || "application/octet-stream",
          base64: b64
        })
      });
      done++;
      progressFill.style.width = `${Math.round(((i + 1) / selectedFiles.length) * 100)}%`;
    } catch (err) {
      statusText.textContent = `Error on ${i + 1}/${selectedFiles.length}`;
    }
  }

  clearInterval(elapsedTimer);
  isUploading = false;
  progressFill.style.width = "100%";
  timerLine.textContent = `Done in ${sec}s`;
  statusText.textContent = `${done}/${selectedFiles.length} uploaded to Drive`;
  selectedFiles = [];
  resetSheetLabels();
}

/* Lock Button -> Unlock Photos/Feed/Profile with 'gulafsana' */
function openUnlockModal(targetTab = "feed") {
  window.__pendingUnlockTab = targetTab;
  const inp = document.getElementById("unlockPassInput");
  const err = document.getElementById("unlockPassError");
  inp.value = "";
  err.style.display = "none";
  openModal("unlockPassModal");
  setTimeout(() => inp.focus(), 80);
}

function verifyUnlockPass() {
  const val = document.getElementById("unlockPassInput").value.trim().toLowerCase();
  const err = document.getElementById("unlockPassError");
  if (val !== APP_CONFIG.unlockPass.toLowerCase()) {
    err.style.display = "block";
    return;
  }
  closeModal("unlockPassModal");
  document.getElementById("appShell").classList.add("open");
  switchTab(window.__pendingUnlockTab || "feed");
  loadData();
}

function lockAndCloseApp() {
  stopGame();
  document.getElementById("appShell").classList.remove("open");
}

function switchTab(tab) {
  ["feed", "profile", "messages", "game"].forEach((t) => {
    document.getElementById(`sec_${t}`).style.display = t === tab ? "block" : "none";
    document.getElementById(`nav_${t}`).classList.toggle("active", t === tab);
  });
  if (tab === "profile") renderProfileGrid();
  if (tab === "messages") renderMessages();
  if (tab !== "game") stopGame();
}

function setFilter(type, el) {
  activeFilter = type;
  document.querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
  if (el) el.classList.add("active");
  renderFeed();
}

function getLikedSet() {
  try {
    return new Set(JSON.parse(localStorage.getItem(KEYS.liked) || "[]"));
  } catch (e) {
    return new Set();
  }
}

function saveLikedSet(setObj) {
  localStorage.setItem(KEYS.liked, JSON.stringify(Array.from(setObj)));
}

function toggleLike(id) {
  const s = getLikedSet();
  if (s.has(id)) s.delete(id);
  else s.add(id);
  saveLikedSet(s);
  renderFeed();
  renderProfileGrid();
}

function doubleTapLike(id, burst) {
  const s = getLikedSet();
  if (!s.has(id)) {
    s.add(id);
    saveLikedSet(s);
    renderFeed();
    renderProfileGrid();
  }
  if (burst) {
    burst.classList.add("show");
    setTimeout(() => burst.classList.remove("show"), 650);
  }
}

function detectType(raw) {
  if (raw.type === "image" || raw.type === "video" || raw.type === "audio") return raw.type;
  const mime = (raw.mime || "").toLowerCase();
  const name = (raw.name || "").toLowerCase();
  if (mime.startsWith("video/") || /\.(mp4|mov|mkv|webm|avi|3gp)$/.test(name)) return "video";
  if (mime.startsWith("audio/") || /\.(mp3|wav|m4a|aac|ogg|opus)$/.test(name)) return "audio";
  return "image";
}

function sweetCaptionFor(id, index) {
  let hash = index;
  for (let i = 0; i < String(id).length; i++) hash += String(id).charCodeAt(i);
  return SWEET_CAPTIONS[hash % SWEET_CAPTIONS.length];
}

function normalizeItems(rawList) {
  return rawList.map((raw, idx) => {
    const id = raw.id;
    return {
      id,
      type: detectType(raw),
      date: raw.date || Date.now(),
      caption: sweetCaptionFor(id, idx),
      thumbUrl: raw.thumbUrl || `https://drive.google.com/thumbnail?id=${id}&sz=w1000`,
      previewUrl: raw.previewUrl || `https://drive.google.com/file/d/${id}/preview`,
      viewUrl: raw.viewUrl || `https://drive.google.com/file/d/${id}/view`
    };
  });
}

function getStoredMessages() {
  try {
    return JSON.parse(localStorage.getItem(KEYS.messages) || "[]");
  } catch (e) {
    return [];
  }
}

function setStoredMessages(arr) {
  localStorage.setItem(KEYS.messages, JSON.stringify(arr));
}

async function loadData() {
  const listEl = document.getElementById("feedList");
  try {
    const res = await fetch(APP_CONFIG.driveWebAppUrl);
    const data = await res.json();
    if (data.status === "ok") {
      const raw = Array.isArray(data.items) && data.items.length
        ? data.items
        : (Array.isArray(data.photos) ? data.photos : []);
      feedItems = normalizeItems(raw);
      localStorage.setItem(KEYS.feedCache, JSON.stringify(feedItems));

      const remoteMsgs = Array.isArray(data.messages) ? data.messages : [];
      const localMsgs = getStoredMessages();
      const merged = new Map();
      [...localMsgs, ...remoteMsgs].forEach((m) => {
        if (m && m.text) merged.set(m.id || `${m.time}_${m.text}`, m);
      });
      messagesList = Array.from(merged.values()).sort((a, b) => (b.time || 0) - (a.time || 0));
      setStoredMessages(messagesList);
    }
  } catch (err) {
    try {
      const cached = JSON.parse(localStorage.getItem(KEYS.feedCache) || "[]");
      if (cached.length) feedItems = cached;
    } catch (e) {}
    messagesList = getStoredMessages();
  }

  document.getElementById("postsCount").textContent = feedItems.length;
  renderFeed();
  renderProfileGrid();
  renderMessages();
}

function renderFeed() {
  const listEl = document.getElementById("feedList");
  const likedSet = getLikedSet();
  const avatar = getAvatarSrc();
  const filtered = feedItems.filter((it) => activeFilter === "all" || it.type === activeFilter);

  listEl.innerHTML = "";
  if (!filtered.length) {
    listEl.innerHTML = `<div style="text-align:center; color:var(--text-secondary); padding:30px 16px; font-size:13px;">Yahan abhi koi post nahi hai.</div>`;
    return;
  }

  filtered.forEach((item) => {
    const isLiked = likedSet.has(item.id);
    const card = document.createElement("article");
    card.className = "post-card";

    let media = "";
    if (item.type === "image") {
      media = `
        <div class="post-media" ondblclick="doubleTapLike('${item.id}', this.querySelector('.heart-burst'))">
          <img src="${item.thumbUrl}" alt="">
          <svg class="heart-burst" viewBox="0 0 24 24"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
        </div>`;
    } else if (item.type === "video") {
      media = `<div class="post-media"><iframe class="post-video" src="${item.previewUrl}" allow="autoplay"></iframe></div>`;
    } else {
      media = `<div class="post-audio"><div style="font-size:13px; font-weight:700;">Special Audio Note 🎵</div><iframe src="${item.previewUrl}"></iframe></div>`;
    }

    card.innerHTML = `
      <div class="post-head">
        <div class="post-user">
          <img class="mini-avatar" src="${avatar}" alt="">
          <span class="special-name special-name-sm">${APP_CONFIG.defaultName}</span>
        </div>
        <a href="${item.viewUrl}" target="_blank" style="font-size:11.5px; color:var(--accent); text-decoration:none; font-weight:600;">Full</a>
      </div>
      ${media}
      <div class="post-actions">
        <button type="button" class="like-btn ${isLiked ? "liked" : ""}" onclick="toggleLike('${item.id}')">
          <svg viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
          <span>${isLiked ? "Liked" : "Like"}</span>
        </button>
      </div>
      <div class="post-caption">${item.caption}</div>
    `;
    listEl.appendChild(card);
  });
}

/* 3 Photos Per Row in Profile */
function renderProfileGrid() {
  const likedSet = getLikedSet();
  const likedItems = feedItems.filter((it) => likedSet.has(it.id));
  document.getElementById("likedCount").textContent = likedItems.length;

  const grid = document.getElementById("profileGrid3");
  grid.innerHTML = "";

  if (!likedItems.length) {
    grid.innerHTML = `<div style="grid-column:1/-1; text-align:center; color:var(--text-secondary); padding:24px 12px; font-size:12.5px;">Feed mein Like dabane par photos yahan 3-3 karke dikhengi.</div>`;
    return;
  }

  likedItems.forEach((item) => {
    const cell = document.createElement("div");
    cell.className = "grid-cell";
    cell.onclick = () => window.open(item.viewUrl, "_blank");
    const imgSrc = item.type === "image" ? item.thumbUrl : SAFE_AVATAR;
    cell.innerHTML = `<img src="${imgSrc}" alt="">`;
    grid.appendChild(cell);
  });
}

/* Messages */
async function submitMessage() {
  const input = document.getElementById("msgInput");
  const note = document.getElementById("msgStatus");
  const text = (input.value || "").trim();
  if (!text) {
    note.textContent = "Pehle kuch likhein.";
    return;
  }

  const msg = {
    id: "msg_" + Date.now(),
    text,
    time: Date.now()
  };

  messagesList.unshift(msg);
  setStoredMessages(messagesList);
  input.value = "";
  renderMessages();
  note.textContent = "Message sent!";

  try {
    await fetch(APP_CONFIG.driveWebAppUrl, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "message",
        sender: APP_CONFIG.defaultName,
        text
      })
    });
  } catch (e) {}
}

function renderMessages() {
  const box = document.getElementById("messagesList");
  box.innerHTML = "";
  if (!messagesList.length) {
    box.innerHTML = `<div style="text-align:center; color:var(--text-secondary); padding:20px 14px; font-size:12.5px;">Abhi koi message nahi hai.</div>`;
    return;
  }

  messagesList.forEach((m) => {
    const el = document.createElement("div");
    el.className = "msg-item";
    const timeStr = new Date(m.time || Date.now()).toLocaleString("en-IN", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit"
    });
    const safeText = String(m.text).replace(/</g, "&lt;").replace(/>/g, "&gt;");
    el.innerHTML = `<div class="msg-body">${safeText}</div><div class="msg-meta">${timeStr}</div>`;
    box.appendChild(el);
  });
}

/* Crazy Heart Catch Mini Game */
function moveTargetRandomly() {
  const arena = document.getElementById("gameArena");
  const target = document.getElementById("gameTarget");
  const maxX = Math.max(10, arena.clientWidth - 56);
  const maxY = Math.max(10, arena.clientHeight - 56);
  target.style.left = `${Math.floor(Math.random() * maxX)}px`;
  target.style.top = `${Math.floor(Math.random() * maxY)}px`;
}

function startGame() {
  stopGame();
  gameScore = 0;
  gameLeft = 20;
  gameRunning = true;
  document.getElementById("gameScore").textContent = "Score: 0";
  document.getElementById("gameTime").textContent = "Time: 20s";
  const target = document.getElementById("gameTarget");
  target.style.display = "flex";
  moveTargetRandomly();

  gameLoopTimer = setInterval(() => {
    gameLeft--;
    document.getElementById("gameTime").textContent = `Time: ${gameLeft}s`;
    moveTargetRandomly();
    if (gameLeft <= 0) {
      stopGame();
      document.getElementById("gameTime").textContent = `Game Over! Final Score: ${gameScore}`;
    }
  }, 900);
}

function stopGame() {
  gameRunning = false;
  clearInterval(gameLoopTimer);
}

function hitGameTarget() {
  if (!gameRunning) return;
  gameScore++;
  document.getElementById("gameScore").textContent = `Score: ${gameScore}`;
  moveTargetRandomly();
}

applyAvatars();
