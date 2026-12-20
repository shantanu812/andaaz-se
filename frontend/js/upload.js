const videoInput = document.getElementById("videoInput");
const fileDropZone = document.getElementById("fileDropZone");
const fileNameEl = document.getElementById("fileName");
const selectedFileBar = document.getElementById("selectedFileBar");
const selectedFileTitle = document.getElementById("selectedFileTitle");
const selectedFileDetails = document.getElementById("selectedFileDetails");
const clearFileBtn = document.getElementById("clearFileBtn");
const uploadComposer = document.getElementById("uploadComposer");
const uploadBtn = document.getElementById("uploadBtn");

const progressContainer = document.getElementById("progressContainer");
const uploadMeter = document.getElementById("uploadMeter");
const uploadMeterLabel = document.getElementById("uploadMeterLabel");
const uploadPercentText = document.getElementById("uploadPercentText");
const progressFill = document.getElementById("progressFill");
const pipelineStatusBadge = document.getElementById("pipelineStatusBadge");
const pipelineHeadline = document.getElementById("pipelineHeadline");
const statusText = document.getElementById("statusText");
const elapsedTimerEl = document.getElementById("elapsedTimer");
const stageRailFill = document.getElementById("stageRailFill");
const stageTranscribing = document.getElementById("stageTranscribing");
const stageAnalyzing = document.getElementById("stageAnalyzing");
const stageCreating = document.getElementById("stageCreating");
const pipelineTipText = document.getElementById("pipelineTipText");
const pipelineErrorActions = document.getElementById("pipelineErrorActions");
const retryUploadBtn = document.getElementById("retryUploadBtn");

const recentRecipesList = document.getElementById("recentRecipesList");
const recipeSearchInput = document.getElementById("recipeSearchInput");
const savedCountBadge = document.getElementById("savedCountBadge");

const showcaseTabs = document.querySelectorAll(".showcase-tab");
const showcaseQuote = document.getElementById("showcaseQuote");
const showcaseLangTag = document.getElementById("showcaseLangTag");
const showcaseMeasure = document.getElementById("showcaseMeasure");
const showcaseSensory = document.getElementById("showcaseSensory");
const showcaseWarning = document.getElementById("showcaseWarning");

const { API_BASE_URL } = window.ANDAAZ_CONFIG;

const SHOWCASE_SAMPLES = {
  halwa: {
    quote:
      "“Ab isme do bade chammach ghee daalo, aur jab tak gajar ghee na chhod de tab tak madhyam aanch par bhuno.”",
    langTag: "Hinglish Audio • Captured @ 0:14",
    measure: "2 – 3 tbsp Desi Ghee",
    sensory: "Ghee glistens along kadhai edges; sweet toasted aroma",
    warning:
      "Watch out: Keep flame medium-low so grated carrots caramelize without scorching at the base.",
  },
  tadka: {
    quote:
      "“Chutki bhar hing aur ek chammach jeera daal ke halka sunehra hone tak chatakne do.”",
    langTag: "Hindi + Hinglish • Captured @ 0:08",
    measure: "1/8 tsp Hing + 1 – 1.25 tsp Cumin",
    sensory: "Cumin seeds crackle briskly and turn toasted amber",
    warning:
      "Watch out: Lower heat before adding Kashmiri chilli powder so the tadka turns vibrant red, not bitter.",
  },
  chai: {
    quote:
      "“Ek inch adrak koot ke daalo aur achha ubaal aane ke baad dheemi aanch pe do minute pakao.”",
    langTag: "Hinglish Audio • Captured @ 0:26",
    measure: "1 inch Crushed Ginger (~1.5 tbsp)",
    sensory: "Deep copper-caramel froth rises twice cleanly",
    warning:
      "Watch out: Simmer ginger in water before adding milk to prevent curdling when fresh.",
  },
};

const CHEF_TIPS = [
  "Listening for spoken intuition cues like “chutki bhar”, “thoda sa”, and “halka sunehra”.",
  "Identifying exact video timestamps when oil, ghee, or masala color shifts in the pan.",
  "Translating spoken Hinglish quantities into beginner-proof teaspoon, tablespoon, and cup ranges.",
  "Pairing each step with sensory checks (sound, gloss, aroma) and beginner watch-outs.",
];

let selectedFile = null;
let allReadyRecipes = [];
let pollIntervalId = null;
let timerIntervalId = null;
let tipIntervalId = null;
let pipelineStartMs = 0;
let analyzingStartMs = null;

/* ==========================================================================
   Interactive Showcase Tabs
   ========================================================================== */

showcaseTabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    const key = tab.dataset.sample;
    const sample = SHOWCASE_SAMPLES[key];
    if (!sample) return;

    showcaseTabs.forEach((btn) => {
      const active = btn === tab;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });

    if (showcaseQuote) showcaseQuote.textContent = sample.quote;
    if (showcaseLangTag) showcaseLangTag.textContent = sample.langTag;
    if (showcaseMeasure) showcaseMeasure.textContent = sample.measure;
    if (showcaseSensory) showcaseSensory.textContent = sample.sensory;
    if (showcaseWarning) showcaseWarning.textContent = sample.warning;
  });
});

/* ==========================================================================
   File Selection & Drag-and-Drop
   ========================================================================== */

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return "";
  const mins = Math.floor(seconds / 60);
  const secs = Math.round(seconds % 60);
  return `${mins}:${String(secs).padStart(2, "0")}`;
}

function probeVideoDuration(file) {
  return new Promise((resolve) => {
    const probe = document.createElement("video");
    const objectUrl = URL.createObjectURL(file);
    probe.preload = "metadata";
    probe.onloadedmetadata = () => {
      const duration = probe.duration;
      URL.revokeObjectURL(objectUrl);
      resolve(duration);
    };
    probe.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(NaN);
    };
    probe.src = objectUrl;
  });
}

async function applySelectedFile(file) {
  selectedFile = file || null;
  if (!selectedFile) {
    fileDropZone.classList.remove("has-file");
    selectedFileBar.classList.add("hidden");
    fileNameEl.textContent = "Drop your cooking video here or click to browse";
    return;
  }

  fileDropZone.classList.add("has-file");
  selectedFileBar.classList.remove("hidden");
  fileNameEl.textContent = "Video selected — ready to translate";
  selectedFileTitle.textContent = selectedFile.name;
  selectedFileDetails.textContent = `${formatBytes(selectedFile.size)} • Inspecting clip...`;

  const duration = await probeVideoDuration(selectedFile);
  if (selectedFile === file) {
    const durationStr = formatDuration(duration);
    selectedFileDetails.textContent = durationStr
      ? `${formatBytes(file.size)} • ${durationStr} clip`
      : `${formatBytes(file.size)} • Ready to upload`;
  }
}

videoInput.addEventListener("change", () => {
  applySelectedFile(videoInput.files?.[0] || null);
});

clearFileBtn?.addEventListener("click", () => {
  videoInput.value = "";
  applySelectedFile(null);
});

["dragenter", "dragover"].forEach((evt) => {
  fileDropZone.addEventListener(evt, (e) => {
    e.preventDefault();
    e.stopPropagation();
    fileDropZone.classList.add("is-dragover");
  });
});

["dragleave", "drop"].forEach((evt) => {
  fileDropZone.addEventListener(evt, (e) => {
    e.preventDefault();
    e.stopPropagation();
    fileDropZone.classList.remove("is-dragover");
  });
});

fileDropZone.addEventListener("drop", (e) => {
  const file = e.dataTransfer?.files?.[0];
  if (!file) return;
  try {
    const dt = new DataTransfer();
    dt.items.add(file);
    videoInput.files = dt.files;
  } catch {
    // Fallback if DataTransfer assignment is restricted; selectedFile handles upload directly
  }
  applySelectedFile(file);
});

/* ==========================================================================
   Enhanced Pipeline Stepper & Timers
   ========================================================================== */

function setStageState(node, state, num) {
  node.classList.remove("is-active", "is-done", "is-failed");
  const circle = node.querySelector(".stage-circle");
  if (!circle) return;

  if (state === "done") {
    node.classList.add("is-done");
    circle.textContent = "✓";
  } else if (state === "active") {
    node.classList.add("is-active");
    circle.textContent = String(num);
  } else if (state === "failed") {
    node.classList.add("is-failed");
    circle.textContent = "!";
  } else {
    circle.textContent = String(num);
  }
}

function updatePipelineVisual(stage, backendStatus, headline, subtext) {
  progressContainer.classList.remove("is-ready", "is-failed");
  pipelineStatusBadge.classList.remove("status-ready", "status-failed");
  pipelineStatusBadge.textContent = backendStatus;
  pipelineHeadline.textContent = headline;
  statusText.textContent = subtext;

  if (stage === "uploading") {
    setStageState(stageTranscribing, "pending", 1);
    setStageState(stageAnalyzing, "pending", 2);
    setStageState(stageCreating, "pending", 3);
    stageRailFill.style.width = "0%";
  } else if (stage === "transcribing") {
    setStageState(stageTranscribing, "active", 1);
    setStageState(stageAnalyzing, "pending", 2);
    setStageState(stageCreating, "pending", 3);
    stageRailFill.style.width = "16%";
  } else if (stage === "analyzing") {
    setStageState(stageTranscribing, "done", 1);
    setStageState(stageAnalyzing, "active", 2);
    setStageState(stageCreating, "pending", 3);
    stageRailFill.style.width = "54%";
  } else if (stage === "creating") {
    setStageState(stageTranscribing, "done", 1);
    setStageState(stageAnalyzing, "done", 2);
    setStageState(stageCreating, "active", 3);
    stageRailFill.style.width = "88%";
  } else if (stage === "ready") {
    progressContainer.classList.add("is-ready");
    pipelineStatusBadge.classList.add("status-ready");
    setStageState(stageTranscribing, "done", 1);
    setStageState(stageAnalyzing, "done", 2);
    setStageState(stageCreating, "done", 3);
    stageRailFill.style.width = "100%";
  } else if (stage === "failed") {
    progressContainer.classList.add("is-failed");
    pipelineStatusBadge.classList.add("status-failed");
    stageRailFill.style.width = "0%";
  }
}

function stopPipelineTimers() {
  if (pollIntervalId) {
    clearInterval(pollIntervalId);
    pollIntervalId = null;
  }
  if (timerIntervalId) {
    clearInterval(timerIntervalId);
    timerIntervalId = null;
  }
  if (tipIntervalId) {
    clearInterval(tipIntervalId);
    tipIntervalId = null;
  }
}

function startPipelineTimers() {
  stopPipelineTimers();
  pipelineStartMs = Date.now();
  analyzingStartMs = null;
  elapsedTimerEl.textContent = "00:00";

  timerIntervalId = setInterval(() => {
    const elapsedSec = Math.floor((Date.now() - pipelineStartMs) / 1000);
    const mins = Math.floor(elapsedSec / 60);
    const secs = elapsedSec % 60;
    elapsedTimerEl.textContent = `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }, 1000);

  let tipIdx = 0;
  pipelineTipText.textContent = CHEF_TIPS[0];
  tipIntervalId = setInterval(() => {
    tipIdx = (tipIdx + 1) % CHEF_TIPS.length;
    pipelineTipText.textContent = CHEF_TIPS[tipIdx];
  }, 5500);
}

function resetStudioComposer() {
  stopPipelineTimers();
  progressContainer.classList.add("hidden");
  pipelineErrorActions.classList.add("hidden");
  uploadComposer.classList.remove("hidden");
  uploadBtn.disabled = false;
  progressFill.style.width = "0%";
  uploadPercentText.textContent = "0%";
  uploadMeter.classList.remove("hidden");
}

retryUploadBtn?.addEventListener("click", () => {
  resetStudioComposer();
});

/* ==========================================================================
   Recent Kitchen Cards Gallery
   ========================================================================== */

function formatRecipeDate(isoString) {
  if (!isoString) return "Saved Card";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "Saved Card";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function renderRecipeGallery(recipes, filterText = "") {
  if (!recentRecipesList) return;
  recentRecipesList.innerHTML = "";

  const query = filterText.trim().toLowerCase();
  const filtered = query
    ? recipes.filter((r) => (r.title || "").toLowerCase().includes(query))
    : recipes;

  if (filtered.length === 0) {
    const emptyLi = document.createElement("li");
    emptyLi.className = "gallery-empty-state";
    emptyLi.textContent = query
      ? `No saved kitchen cards matching "${filterText}".`
      : "No completed recipe cards yet. Upload a short cooking clip above to create your first card!";
    recentRecipesList.appendChild(emptyLi);
    return;
  }

  filtered.forEach((recipe) => {
    const li = document.createElement("li");
    li.className = "recipe-gallery-item";

    const card = document.createElement("a");
    card.href = `recipe.html?id=${encodeURIComponent(recipe.recipe_id)}`;
    card.className = "recipe-gallery-card";

    const top = document.createElement("div");
    top.className = "gallery-card-top";

    const statusBadge = document.createElement("span");
    statusBadge.className = "status-pill status-ready";
    statusBadge.textContent = recipe.status || "READY";

    const dateSpan = document.createElement("span");
    dateSpan.className = "gallery-card-date";
    dateSpan.textContent = formatRecipeDate(recipe.created_at);

    top.appendChild(statusBadge);
    top.appendChild(dateSpan);

    const title = document.createElement("h3");
    title.className = "gallery-card-title";
    title.textContent = recipe.title || `Recipe ${recipe.recipe_id.slice(0, 8)}`;

    const firstCue = recipe.steps?.[0]?.andaaz_cue;
    const cue = document.createElement("p");
    cue.className = "gallery-card-cue";
    cue.textContent = firstCue
      ? `“${firstCue}”`
      : "Visual checkpoints, measured ranges & side-panel Kitchen Q&A.";

    const footer = document.createElement("div");
    footer.className = "gallery-card-footer";

    const stats = document.createElement("span");
    const ingCount = Array.isArray(recipe.ingredients) ? recipe.ingredients.length : 0;
    const stepCount = Array.isArray(recipe.steps) ? recipe.steps.length : 0;
    stats.textContent = `${ingCount} ingredients • ${stepCount} steps`;

    const cta = document.createElement("span");
    cta.className = "gallery-card-cta";
    cta.textContent = "Open Card →";

    footer.appendChild(stats);
    footer.appendChild(cta);

    const bodyWrap = document.createElement("div");
    bodyWrap.appendChild(top);
    bodyWrap.appendChild(title);
    bodyWrap.appendChild(cue);

    card.appendChild(bodyWrap);
    card.appendChild(footer);
    li.appendChild(card);
    recentRecipesList.appendChild(li);
  });
}

recipeSearchInput?.addEventListener("input", () => {
  renderRecipeGallery(allReadyRecipes, recipeSearchInput.value);
});

async function loadRecentRecipes() {
  if (!recentRecipesList) return;
  try {
    const res = await fetch(`${API_BASE_URL}/api/recipes`);
    if (!res.ok) throw new Error("Failed to load recipes");
    const recipes = await res.json();

    allReadyRecipes = (Array.isArray(recipes) ? recipes : [])
      .filter((r) => r.status === "READY")
      .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));

    if (savedCountBadge) {
      savedCountBadge.textContent = String(allReadyRecipes.length);
    }
    renderRecipeGallery(allReadyRecipes, recipeSearchInput?.value || "");
  } catch {
    recentRecipesList.innerHTML = "";
    const li = document.createElement("li");
    li.className = "gallery-empty-state";
    li.textContent = "Connect the backend API to browse your saved kitchen cards.";
    recentRecipesList.appendChild(li);
  }
}

/* ==========================================================================
   Direct S3 Upload & Status Polling
   ========================================================================== */

function uploadToS3(uploadUrl, file, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl, true);
    xhr.setRequestHeader("Content-Type", file.type || "video/mp4");
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new Error(`S3 upload failed: ${xhr.status}`));
    xhr.onerror = () => reject(new Error("Network error uploading to S3"));
    xhr.send(file);
  });
}

function handlePipelineStatus(data) {
  const status = data.status || "PROCESSING";

  if (status === "UPLOADING" || status === "TRANSCRIBING") {
    updatePipelineVisual(
      "transcribing",
      status,
      "Transcribing Hindi & Hinglish audio…",
      "Capturing spoken measurements and intuition phrases with timestamps."
    );
    return;
  }

  if (status === "ANALYZING") {
    if (!analyzingStartMs) analyzingStartMs = Date.now();
    const elapsedInAnalyze = Date.now() - analyzingStartMs;

    if (elapsedInAnalyze >= 9000) {
      updatePipelineVisual(
        "creating",
        "ANALYZING",
        "Creating your structured recipe card…",
        "Converting andaaz phrases into practical ranges, sensory checks & warnings."
      );
    } else {
      updatePipelineVisual(
        "analyzing",
        "ANALYZING",
        "Analyzing pan frames & intuition cues…",
        "Extracting visual checkpoints from your cooking clip."
      );
    }
    return;
  }

  if (status === "READY") {
    stopPipelineTimers();
    updatePipelineVisual(
      "ready",
      "READY",
      "Your kitchen card is ready!",
      "Opening your swipeable recipe checkpoints…"
    );
    setTimeout(() => {
      window.location.href = `recipe.html?id=${encodeURIComponent(data.recipe_id)}`;
    }, 750);
    return;
  }

  if (status === "FAILED") {
    stopPipelineTimers();
    updatePipelineVisual(
      "failed",
      "FAILED",
      "Recipe creation could not complete",
      data.error_message || "Unknown processing error"
    );
    pipelineErrorActions.classList.remove("hidden");
  }
}

function pollRecipeStatus(recipeId) {
  pollIntervalId = setInterval(async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/recipes/${encodeURIComponent(recipeId)}`);
      if (!res.ok) return;
      const data = await res.json();
      handlePipelineStatus(data);
    } catch (err) {
      statusText.textContent = `Checking status… (${err.message})`;
    }
  }, 3000);
}

uploadBtn.addEventListener("click", async () => {
  const file = selectedFile || videoInput.files?.[0];
  if (!file) {
    alert("Please select a cooking video first.");
    return;
  }

  uploadBtn.disabled = true;
  uploadComposer.classList.add("hidden");
  progressContainer.classList.remove("hidden");
  pipelineErrorActions.classList.add("hidden");
  uploadMeter.classList.remove("hidden");
  progressFill.style.width = "0%";
  uploadPercentText.textContent = "0%";
  uploadMeterLabel.textContent = "Preparing secure upload";

  startPipelineTimers();
  updatePipelineVisual(
    "uploading",
    "UPLOADING",
    "Preparing your kitchen clip…",
    "Requesting direct upload link…"
  );

  try {
    const urlRes = await fetch(`${API_BASE_URL}/api/upload-url`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename: file.name,
        content_type: file.type || "video/mp4",
      }),
    });
    if (!urlRes.ok) throw new Error("Failed to get presigned upload URL");
    const { recipe_id, upload_url } = await urlRes.json();

    uploadMeterLabel.textContent = "Uploading video to Amazon S3";
    updatePipelineVisual(
      "uploading",
      "UPLOADING",
      "Uploading cooking video…",
      "Streaming clip directly to your cloud kitchen."
    );

    await uploadToS3(upload_url, file, (pct) => {
      progressFill.style.width = `${pct}%`;
      uploadPercentText.textContent = `${pct}%`;
    });

    uploadMeterLabel.textContent = "Video uploaded to cloud kitchen";
    uploadPercentText.textContent = "100%";
    progressFill.style.width = "100%";

    updatePipelineVisual(
      "transcribing",
      "TRANSCRIBING",
      "Transcribing Hindi & Hinglish audio…",
      "Starting multilingual transcription & Andaaz analysis."
    );

    const procRes = await fetch(`${API_BASE_URL}/api/recipes/${encodeURIComponent(recipe_id)}/process`, {
      method: "POST",
    });
    if (!procRes.ok) throw new Error("Failed to trigger processing job");

    pollRecipeStatus(recipe_id);
  } catch (err) {
    stopPipelineTimers();
    updatePipelineVisual("failed", "FAILED", "Upload interrupted", err.message);
    pipelineErrorActions.classList.remove("hidden");
  }
});

loadRecentRecipes();
