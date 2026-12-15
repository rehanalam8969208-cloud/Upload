const STORAGE_KEYS = {
  likedIds: "gf_liked_ids_v1",
  profileName: "gf_profile_name_v1",
  profileBio: "gf_profile_bio_v1",
  profileAvatar: "gf_profile_avatar_v1",
  accentColor: "gf_accent_color_v1",
  glassBlur: "gf_glass_blur_v1"
};

const DEFAULT_AVATAR_SVG =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
      <rect width="120" height="120" fill="#18181b"/>
      <circle cx="60" cy="44" r="22" fill="#f43f5e"/>
      <path d="M22 108c6-22 22-32 38-32s32 10 38 32" fill="#f43f5e"/>
    </svg>`
  );

let selectedFiles = [];
let isUploading = false;
let elapsedTimer = null;
let allFeedItems = [];
let currentFilter = "all";
let currentTab = "feed";

function getLikedSet() {
  try {
    return new Set(JSON.parse(localStorage.getItem(STORAGE_KEYS.likedIds) || "[]"));
  } catch (e) {
    return new Set();
  }
}

function saveLikedSet(setObj) {
  localStorage.setItem(STORAGE_KEYS.likedIds, JSON.stringify(Array.from(setObj)));
}

function toggleLike(itemId) {
  const liked = getLikedSet();
  if (liked.has(itemId)) {
    liked.delete(itemId);
  } else {
    liked.add(itemId);
  }
  saveLikedSet(liked);
  renderFeed();
  renderLikedInProfile();
}

function handleDoubleTapLike(itemId, burstEl) {
  const liked = getLikedSet();
  if (!liked.has(itemId)) {
    liked.add(itemId);
    saveLikedSet(liked);
    renderFeed();
    renderLikedInProfile();
  }
  if (burstEl) {
    burstEl.classList.add("show");
    setTimeout(() => burstEl.classList.remove("show"), 650);
  }
}

function applySavedCustomization() {
  const savedAccent = localStorage.getItem(STORAGE_KEYS.accentColor) || "#f43f5e";
  const savedBlur = localStorage.getItem(STORAGE_KEYS.glassBlur) || "24";
  const savedName = localStorage.getItem(STORAGE_KEYS.profileName) || APP_CONFIG.defaultProfileName;
  const savedBio = localStorage.getItem(STORAGE_KEYS.profileBio) || APP_CONFIG.defaultProfileBio;
  const savedAvatar = localStorage.getItem(STORAGE_KEYS.profileAvatar) || DEFAULT_AVATAR_SVG;

  document.documentElement.style.setProperty("--accent", savedAccent);
  document.documentElement.style.setProperty("--accent-soft", hexToRgba(savedAccent, 0.16));
  document.documentElement.style.setProperty("--glass-blur", `${savedBlur}px`);

  const nameDisplay = document.getElementById("profileNameDisplay");
  const bioDisplay = document.getElementById("profileBioDisplay");
  const avatarImg = document.getElementById("profileAvatarImg");
  const topAvatar = document.getElementById("topbarAvatarImg");

  if (nameDisplay) nameDisplay.textContent = savedName;
  if (bioDisplay) bioDisplay.textContent = savedBio;
  if (avatarImg) avatarImg.src = savedAvatar;
  if (topAvatar) topAvatar.src = savedAvatar;

  const nameInput = document.getElementById("customNameInput");
  const bioInput = document.getElementById("customBioInput");
  const blurSlider = document.getElementById("customBlurSlider");
  if (nameInput) nameInput.value = savedName;
  if (bioInput) bioInput.value = savedBio;
  if (blurSlider) blurSlider.value = savedBlur;

  document.querySelectorAll(".swatch").forEach((sw) => {
    sw.classList.toggle("active", sw.dataset.color === savedAccent);
  });
}

function hexToRgba(hex, alpha) {
  const clean = hex.replace("#", "");
  const num = parseInt(clean, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function setAccentColor(colorHex) {
  localStorage.setItem(STORAGE_KEYS.accentColor, colorHex);
  applySavedCustomization();
  renderFeed();
}

function saveProfileCustomization() {
  const newName = (document.getElementById("customNameInput").value || "").trim() || APP_CONFIG.defaultProfileName;
  const newBio = (document.getElementById("customBioInput").value || "").trim() || APP_CONFIG.defaultProfileBio;
  const newBlur = document.getElementById("customBlurSlider").value || "24";

  localStorage.setItem(STORAGE_KEYS.profileName, newName);
  localStorage.setItem(STORAGE_KEYS.profileBio, newBio);
  localStorage.setItem(STORAGE_KEYS.glassBlur, newBlur);
  applySavedCustomization();
  renderFeed();
  alert("Profile & Theme saved!");
}

document.getElementById("avatarFileInput").addEventListener("change", (e) => {
  const file = e.target.files && e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      const size = 240;
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext("2d");
      const minSide = Math.min(img.width, img.height);
      const sx = (img.width - minSide) / 2;
      const sy = (img.height - minSide) / 2;
      ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
      const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
      localStorage.setItem(STORAGE_KEYS.profileAvatar, dataUrl);
      applySavedCustomization();
      renderFeed();
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
  e.target.value = "";
});

function closeModal(id) {
  document.getElementById(id).classList.remove("open");
}

function openInstaShell() {
  document.getElementById("instaShell").classList.add("open");
  switchInstaTab("feed");
  loadFeedItems();
}

function closeInstaShell() {
  document.getElementById("instaShell").classList.remove("open");
}

function switchInstaTab(tabName) {
  currentTab = tabName;
  document.getElementById("feedSection").style.display = tabName === "feed" ? "block" : "none";
  document.getElementById("profileSection").style.display = tabName === "profile" ? "block" : "none";
  document.getElementById("navFeedBtn").classList.toggle("active", tabName === "feed");
  document.getElementById("navProfileBtn").classList.toggle("active", tabName === "profile");

  if (tabName === "profile") {
    renderLikedInProfile();
  }
}

function setFeedFilter(type, btnEl) {
  currentFilter = type;
  document.querySelectorAll(".chip").forEach((c) => c.classList.remove("active"));
  if (btnEl) btnEl.classList.add("active");
  renderFeed();
}

function formatTotalSize(files) {
  const totalBytes = files.reduce((sum, f) => sum + (f.size || 0), 0);
  if (totalBytes >= 1024 * 1024) {
    return `${(totalBytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(totalBytes / 1024))} KB`;
}

function estimateSeconds(files) {
  const totalBytes = files.reduce((sum, f) => sum + (f.size || 0), 0);
  const sizeBasedSec = Math.ceil(totalBytes / (300 * 1024));
  return Math.max(2, files.length + sizeBasedSec);
}

function resetPickerLabels() {
  document.getElementById("photoLabelText").textContent = "Photos Upload";
  document.getElementById("videoLabelText").textContent = "Videos Upload";
  document.getElementById("audioLabelText").textContent = "Audios Upload";
}

function handleMediaPicked(fileList, category) {
  if (isUploading) return;
  const arr = Array.from(fileList || []);
  if (!arr.length) return;
  selectedFiles = arr;

  resetPickerLabels();
  const labelText = `${arr.length} ${category}(s) • ${formatTotalSize(arr)}`;
  if (category === "photo") document.getElementById("photoLabelText").textContent = labelText;
  if (category === "video") document.getElementById("videoLabelText").textContent = labelText;
  if (category === "audio") document.getElementById("audioLabelText").textContent = labelText;

  const statusBox = document.getElementById("statusBox");
  statusBox.classList.remove("uploading");
  document.getElementById("timerLine").style.display = "none";
  document.getElementById("progressTrack").style.display = "none";
  document.getElementById("progressFill").style.width = "0%";
  document.getElementById("statusText").textContent = `${labelText} selected • Est. ~${estimateSeconds(arr)}s`;
}

document.getElementById("photoInput").addEventListener("change", (e) => {
  handleMediaPicked(e.target.files, "photo");
  e.target.value = "";
});

document.getElementById("videoInput").addEventListener("change", (e) => {
  handleMediaPicked(e.target.files, "video");
  e.target.value = "";
});

document.getElementById("audioInput").addEventListener("change", (e) => {
  handleMediaPicked(e.target.files, "audio");
  e.target.value = "";
});

function openUploadPasswordModal() {
  if (isUploading) return;
  if (!selectedFiles.length) {
    document.getElementById("statusText").textContent = "Pehle Photos, Videos ya Audios mein se kuch chunein.";
    return;
  }
  const inp = document.getElementById("uploadPassInput");
  inp.value = "";
  document.getElementById("uploadPassModal").classList.add("open");
  setTimeout(() => inp.focus(), 80);
}

function confirmUploadWithPassword() {
  const entered = document.getElementById("uploadPassInput").value.trim().toLowerCase();
  if (entered !== APP_CONFIG.uploadPass.toLowerCase()) {
    document.getElementById("statusBox").classList.remove("uploading");
    document.getElementById("statusText").textContent = "Galat password! Upload rok diya gaya.";
    closeModal("uploadPassModal");
    return;
  }
  closeModal("uploadPassModal");
  uploadSelectedFiles();
}

function openGalleryPasswordModal() {
  const inp = document.getElementById("galleryPassInput");
  const err = document.getElementById("galleryPassError");
  inp.value = "";
  err.style.display = "none";
  document.getElementById("galleryPassModal").classList.add("open");
  setTimeout(() => inp.focus(), 80);
}

function confirmGalleryPassword() {
  const entered = document.getElementById("galleryPassInput").value.trim().toLowerCase();
  const err = document.getElementById("galleryPassError");
  if (entered !== APP_CONFIG.galleryPass.toLowerCase()) {
    err.style.display = "block";
    return;
  }
  closeModal("galleryPassModal");
  openInstaShell();
}

function detectMediaType(raw) {
  if (raw.type === "image" || raw.type === "video" || raw.type === "audio") return raw.type;
  const mime = (raw.mime || "").toLowerCase();
  const name = (raw.name || "").toLowerCase();
  if (mime.startsWith("video/") || /\.(mp4|mov|mkv|webm|avi|3gp)$/.test(name)) return "video";
  if (mime.startsWith("audio/") || /\.(mp3|wav|m4a|aac|ogg|opus)$/.test(name)) return "audio";
  return "image";
}

function normalizeDriveItem(raw) {
  const type = detectMediaType(raw);
  const id = raw.id;
  return {
    id: id,
    type: type,
    name: raw.name || "Untitled",
    date: raw.date || Date.now(),
    thumbUrl: raw.thumbUrl || `https://drive.google.com/thumbnail?id=${id}&sz=w1000`,
    previewUrl: raw.previewUrl || `https://drive.google.com/file/d/${id}/preview`,
    viewUrl: raw.viewUrl || `https://drive.google.com/file/d/${id}/view`
  };
}

async function loadFeedItems() {
  const listEl = document.getElementById("instaFeedList");
  listEl.innerHTML = `<div style="text-align:center; color:var(--text-secondary); padding:32px 16px; font-size:13px;">Loading feed from Drive...</div>`;

  try {
    const cacheBustUrl = `${APP_CONFIG.driveWebAppUrl}?t=${Date.now()}`;
    const res = await fetch(cacheBustUrl);
    const data = await res.json();

    if (data.status !== "ok") {
      listEl.innerHTML = `<div style="text-align:center; color:#f87171; padding:32px 16px; font-size:13px;">Error: ${data.message || "Feed load nahi ho payi."}</div>`;
      return;
    }

    // Purana 'data.photos' aur naya 'data.items' dono support karega
    const rawList = Array.isArray(data.items) && data.items.length
      ? data.items
      : (Array.isArray(data.photos) ? data.photos : []);

    allFeedItems = rawList.map(normalizeDriveItem);
    document.getElementById("totalPostsStat").textContent = allFeedItems.length;
    renderFeed();
    renderLikedInProfile();
  } catch (err) {
    listEl.innerHTML = `<div style="text-align:center; color:#f87171; padding:32px 16px; font-size:13px;">Network ya Script deployment error.</div>`;
  }
}

function buildPostCard(item) {
  const likedSet = getLikedSet();
  const isLiked = likedSet.has(item.id);
  const profileName = localStorage.getItem(STORAGE_KEYS.profileName) || APP_CONFIG.defaultProfileName;
  const profileAvatar = localStorage.getItem(STORAGE_KEYS.profileAvatar) || DEFAULT_AVATAR_SVG;
  const dateStr = new Date(item.date).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

  const card = document.createElement("article");
  card.className = "insta-post";

  let mediaHtml = "";
  if (item.type === "image") {
    mediaHtml = `
      <div class="post-media-wrap" ondblclick="handleDoubleTapLike('${item.id}', this.querySelector('.heart-burst'))">
        <img src="${item.thumbUrl}" alt="${item.name}">
        <svg class="heart-burst" viewBox="0 0 24 24"><path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/></svg>
      </div>`;
  } else if (item.type === "video") {
    mediaHtml = `
      <div class="post-media-wrap">
        <iframe class="post-video-frame" src="${item.previewUrl}" allow="autoplay"></iframe>
      </div>`;
  } else {
    mediaHtml = `
      <div class="post-audio-box">
        <div style="font-size:13px; font-weight:700; color:#fff;">Audio Track • ${item.name}</div>
        <iframe class="post-audio-frame" src="${item.previewUrl}"></iframe>
      </div>`;
  }

  card.innerHTML = `
    <div class="post-header">
      <div class="post-user">
        <img class="mini-avatar" src="${profileAvatar}" alt="">
        <div>
          <div style="font-size:13px; font-weight:700;">${profileName}</div>
          <div style="font-size:11px; color:var(--text-secondary);">${dateStr} • ${item.type.toUpperCase()}</div>
        </div>
      </div>
      <a href="${item.viewUrl}" target="_blank" style="font-size:11.5px; color:var(--accent); text-decoration:none; font-weight:600;">Open</a>
    </div>
    ${mediaHtml}
    <div class="post-actions">
      <div class="action-left">
        <button type="button" class="icon-action ${isLiked ? "liked" : ""}" onclick="toggleLike('${item.id}')">
          <svg viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
          <span>${isLiked ? "Liked" : "Like"}</span>
        </button>
      </div>
    </div>
    <div class="post-meta">
      <div class="post-title">${item.name}</div>
      <div>${isLiked ? "Saved in your Profile Likes" : "Double-tap photo or tap heart to save in Profile"}</div>
    </div>
  `;

  return card;
}

function renderFeed() {
  const listEl = document.getElementById("instaFeedList");
  const filtered = allFeedItems.filter((item) => currentFilter === "all" || item.type === currentFilter);

  listEl.innerHTML = "";
  if (!filtered.length) {
    listEl.innerHTML = `<div style="text-align:center; color:var(--text-secondary); padding:32px 16px; font-size:13px;">Is category mein abhi kuch upload nahi hua hai.</div>`;
    return;
  }

  filtered.forEach((item) => {
    listEl.appendChild(buildPostCard(item));
  });
}

function renderLikedInProfile() {
  const likedSet = getLikedSet();
  const likedItems = allFeedItems.filter((item) => likedSet.has(item.id));
  document.getElementById("totalLikedStat").textContent = likedItems.length;

  const container = document.getElementById("profileLikedList");
  container.innerHTML = "";

  if (!likedItems.length) {
    container.innerHTML = `<div style="text-align:center; color:var(--text-secondary); padding:26px 14px; font-size:13px;">Abhi tak koi post like nahi ki hai. Feed mein Heart dabayein!</div>`;
    return;
  }

  likedItems.forEach((item) => {
    container.appendChild(buildPostCard(item));
  });
}

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || "").split(",")[1] || "");
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function uploadSelectedFiles() {
  if (!selectedFiles.length || isUploading) return;

  isUploading = true;
  const triggerBtn = document.getElementById("uploadTriggerBtn");
  const statusBox = document.getElementById("statusBox");
  const statusText = document.getElementById("statusText");
  const timerLine = document.getElementById("timerLine");
  const progressTrack = document.getElementById("progressTrack");
  const progressFill = document.getElementById("progressFill");

  triggerBtn.disabled = true;
  statusBox.classList.add("uploading");
  timerLine.style.display = "block";
  progressTrack.style.display = "block";
  progressFill.style.width = "8%";

  const estSec = estimateSeconds(selectedFiles);
  let secPassed = 0;
  timerLine.textContent = `0s / ~${estSec}s`;

  clearInterval(elapsedTimer);
  elapsedTimer = setInterval(() => {
    secPassed++;
    const displayEst = Math.max(estSec, secPassed + 1);
    timerLine.textContent = `${secPassed}s / ~${displayEst}s`;
  }, 1000);

  let uploadedCount = 0;
  for (let i = 0; i < selectedFiles.length; i++) {
    const f = selectedFiles[i];
    statusText.textContent = `Uploading ${i + 1} of ${selectedFiles.length}: ${f.name}`;
    progressFill.style.width = `${Math.max(10, Math.round((i / selectedFiles.length) * 100))}%`;

    try {
      const base64Data = await fileToBase64(f);
      await fetch(APP_CONFIG.driveWebAppUrl, {
        method: "POST",
        mode: "no-cors",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: f.name,
          mimeType: f.type || "application/octet-stream",
          base64: base64Data
        })
      });
      uploadedCount++;
      progressFill.style.width = `${Math.round(((i + 1) / selectedFiles.length) * 100)}%`;
    } catch (err) {
      statusText.textContent = `Error on ${f.name} (${i + 1}/${selectedFiles.length})`;
    }
  }

  clearInterval(elapsedTimer);
  isUploading = false;
  triggerBtn.disabled = false;
  progressFill.style.width = "100%";
  timerLine.textContent = `Completed in ${secPassed}s`;
  statusText.textContent = `${uploadedCount}/${selectedFiles.length} file(s) sent to Google Drive.`;
  selectedFiles = [];
  resetPickerLabels();
}

applySavedCustomization();
