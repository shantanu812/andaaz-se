const { API_BASE_URL } = window.ANDAAZ_CONFIG;
const params = new URLSearchParams(window.location.search);
const recipeId = params.get("id");

const recipeStudio = document.getElementById("recipeStudio");
const titleEl = document.getElementById("recipeTitle");
const statusEl = document.getElementById("recipeStatus");
const metaEl = document.getElementById("recipeMeta");

const ingredientsPanel = document.getElementById("ingredientsPanel");
const ingredientsEl = document.getElementById("ingredientsList");
const prepCounterEl = document.getElementById("prepCounter");

const deckStage = document.getElementById("deckStage");
const stepCounterBadge = document.getElementById("stepCounterBadge");
const stepPillsRail = document.getElementById("stepPillsRail");
const swipeViewport = document.getElementById("swipeViewport");
const stepsEl = document.getElementById("stepsContainer");
const deckDotsEl = document.getElementById("deckDots");
const prevStepBtn = document.getElementById("prevStepBtn");
const nextStepBtn = document.getElementById("nextStepBtn");
const edgePrevBtn = document.getElementById("edgePrevBtn");
const edgeNextBtn = document.getElementById("edgeNextBtn");

const viewStepsBtn = document.getElementById("viewStepsBtn");
const viewIngredientsBtn = document.getElementById("viewIngredientsBtn");
const shareRecipeBtn = document.getElementById("shareRecipeBtn");
const toastBanner = document.getElementById("toastBanner");

const qaSidebar = document.getElementById("qaSidebar");
const qaBackdrop = document.getElementById("qaBackdrop");
const qaDrawerOpenBtn = document.getElementById("qaDrawerOpenBtn");
const qaDrawerCloseBtn = document.getElementById("qaDrawerCloseBtn");
const qaHistoryEl = document.getElementById("qaHistory");
const qaForm = document.getElementById("qaForm");
const qaInput = document.getElementById("qaInput");
const qaSubmitBtn = document.getElementById("qaSubmitBtn");
const qaPromptChips = document.querySelectorAll(".qa-prompt-chip");

const recipeStateOverlay = document.getElementById("recipeStateOverlay");
const stateOverlayTitle = document.getElementById("stateOverlayTitle");
const stateOverlayText = document.getElementById("stateOverlayText");
const stateOverlayStepper = document.getElementById("stateOverlayStepper");
const recipeRailFill = document.getElementById("recipeRailFill");
const recipeStageTranscribing = document.getElementById("recipeStageTranscribing");
const recipeStageAnalyzing = document.getElementById("recipeStageAnalyzing");
const recipeStageCreating = document.getElementById("recipeStageCreating");

const lightboxModal = document.getElementById("lightboxModal");
const lightboxImg = document.getElementById("lightboxImg");
const lightboxCaption = document.getElementById("lightboxCaption");
const lightboxCloseBtn = document.getElementById("lightboxCloseBtn");

let activeSteps = [];
let activeStepIndex = 0;
let pollTimerId = null;
let analyzingSinceMs = null;
let toastTimerId = null;
let wheelCooldownUntil = 0;

/* ==========================================================================
   Toast, View Switch & Mobile Side-Drawer Helpers
   ========================================================================== */

function showToast(message) {
  if (!toastBanner) return;
  toastBanner.textContent = message;
  toastBanner.classList.add("is-visible");
  if (toastTimerId) clearTimeout(toastTimerId);
  toastTimerId = setTimeout(() => {
    toastBanner.classList.remove("is-visible");
  }, 2400);
}

function setMobileView(view) {
  const showIngredients = view === "ingredients";
  recipeStudio.classList.toggle("show-ingredients", showIngredients);
  viewStepsBtn?.classList.toggle("is-active", !showIngredients);
  viewIngredientsBtn?.classList.toggle("is-active", showIngredients);
  viewStepsBtn?.setAttribute("aria-selected", showIngredients ? "false" : "true");
  viewIngredientsBtn?.setAttribute("aria-selected", showIngredients ? "true" : "false");
}

viewStepsBtn?.addEventListener("click", () => setMobileView("steps"));
viewIngredientsBtn?.addEventListener("click", () => setMobileView("ingredients"));

function openQaDrawer() {
  qaSidebar.classList.add("is-open");
  qaBackdrop.classList.remove("hidden");
  qaInput?.focus();
}

function closeQaDrawer() {
  qaSidebar.classList.remove("is-open");
  qaBackdrop.classList.add("hidden");
}

qaDrawerOpenBtn?.addEventListener("click", openQaDrawer);
qaDrawerCloseBtn?.addEventListener("click", closeQaDrawer);
qaBackdrop?.addEventListener("click", closeQaDrawer);

shareRecipeBtn?.addEventListener("click", async () => {
  const url = window.location.href;
  try {
    await navigator.clipboard.writeText(url);
    showToast("Recipe card link copied!");
  } catch {
    showToast("Copy the link from your browser address bar.");
  }
});

/* ==========================================================================
   Lightbox Zoom for Pan Visual Checkpoints
   ========================================================================== */

function openLightbox(src, caption) {
  lightboxImg.src = src;
  lightboxCaption.textContent = caption;
  lightboxModal.classList.remove("hidden");
}

function closeLightbox() {
  lightboxModal.classList.add("hidden");
  lightboxImg.src = "";
}

lightboxCloseBtn?.addEventListener("click", closeLightbox);
lightboxModal?.addEventListener("click", (e) => {
  if (e.target === lightboxModal) closeLightbox();
});

/* ==========================================================================
   Safe Formatting Helpers
   ========================================================================== */

function formatTimestamp(seconds) {
  const sec = Number(seconds || 0);
  if (!Number.isFinite(sec) || sec < 0) return "0:00";
  const mins = Math.floor(sec / 60);
  const rem = Math.floor(sec % 60);
  return `${mins}:${String(rem).padStart(2, "0")} (${sec.toFixed(1)}s)`;
}

function appendInlineBoldText(parent, text) {
  const parts = String(text || "").split(/(\*\*[^*]+\*\*)/g);
  parts.forEach((part) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      const strong = document.createElement("strong");
      strong.textContent = part.slice(2, -2);
      parent.appendChild(strong);
    } else if (part) {
      parent.appendChild(document.createTextNode(part));
    }
  });
}

function renderSafeFormattedAnswer(container, rawText) {
  container.innerHTML = "";
  const lines = String(rawText || "").split(/\r?\n/);
  let currentList = null;

  lines.forEach((line) => {
    const trimmed = line.trim();
    if (!trimmed) {
      currentList = null;
      return;
    }

    const bulletMatch = trimmed.match(/^[-*•]\s+(.*)$/);
    if (bulletMatch) {
      if (!currentList) {
        currentList = document.createElement("ul");
        container.appendChild(currentList);
      }
      const li = document.createElement("li");
      appendInlineBoldText(li, bulletMatch[1]);
      currentList.appendChild(li);
      return;
    }

    currentList = null;
    const p = document.createElement("p");
    appendInlineBoldText(p, trimmed);
    container.appendChild(p);
  });

  if (!container.hasChildNodes()) {
    const p = document.createElement("p");
    p.textContent = String(rawText || "");
    container.appendChild(p);
  }
}

/* ==========================================================================
   Ingredients Rendering with Prep Checklist
   ========================================================================== */

function updatePrepCounter(total) {
  if (!prepCounterEl) return;
  const checked = ingredientsEl.querySelectorAll(".ingredient-check:checked").length;
  prepCounterEl.textContent = `${checked} / ${total} prepped`;
}

function renderIngredients(ingredients) {
  ingredientsEl.innerHTML = "";
  const list = Array.isArray(ingredients) ? ingredients : [];

  if (list.length === 0) {
    const li = document.createElement("li");
    li.className = "ingredient-card";
    li.textContent = "No ingredients listed for this recipe.";
    ingredientsEl.appendChild(li);
    updatePrepCounter(0);
    return;
  }

  list.forEach((ing) => {
    const li = document.createElement("li");
    li.className = "ingredient-card";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.className = "ingredient-check";
    checkbox.setAttribute("aria-label", `Mark ${ing.item || "ingredient"} prepped`);

    const body = document.createElement("div");
    body.className = "ingredient-body";

    const top = document.createElement("div");
    top.className = "ingredient-top";

    const name = document.createElement("span");
    name.className = "ingredient-name";
    name.textContent = ing.item || "Ingredient";

    const range = document.createElement("span");
    range.className = "ingredient-range";
    range.textContent = ing.practical_range || "";

    top.appendChild(name);
    top.appendChild(range);
    body.appendChild(top);

    if (ing.spoken_phrase) {
      const spoken = document.createElement("p");
      spoken.className = "ingredient-spoken";
      spoken.textContent = `“${ing.spoken_phrase}”`;
      body.appendChild(spoken);
    }

    if (ing.notes) {
      const notes = document.createElement("p");
      notes.className = "ingredient-notes";
      notes.textContent = ing.notes;
      body.appendChild(notes);
    }

    checkbox.addEventListener("change", () => {
      li.classList.toggle("is-checked", checkbox.checked);
      updatePrepCounter(list.length);
    });

    li.addEventListener("click", (e) => {
      if (e.target !== checkbox) {
        checkbox.checked = !checkbox.checked;
        checkbox.dispatchEvent(new Event("change"));
      }
    });

    li.appendChild(checkbox);
    li.appendChild(body);
    ingredientsEl.appendChild(li);
  });

  updatePrepCounter(list.length);
}

/* ==========================================================================
   Swipeable Step Card Deck
   ========================================================================== */

function goToStep(index) {
  if (activeSteps.length === 0) return;
  const clamped = Math.max(0, Math.min(index, activeSteps.length - 1));
  activeStepIndex = clamped;

  stepsEl.style.transform = `translate3d(-${clamped * 100}%, 0, 0)`;

  if (stepCounterBadge) {
    stepCounterBadge.textContent = `Step ${clamped + 1} of ${activeSteps.length}`;
  }

  const pills = stepPillsRail.querySelectorAll(".step-jump-pill");
  pills.forEach((pill, i) => {
    const isActive = i === clamped;
    pill.classList.toggle("is-active", isActive);
    pill.setAttribute("aria-selected", isActive ? "true" : "false");
    if (isActive) {
      pill.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "center" });
    }
  });

  const dots = deckDotsEl.querySelectorAll(".deck-dot");
  dots.forEach((dot, i) => {
    dot.classList.toggle("is-active", i === clamped);
  });

  const isFirst = clamped === 0;
  const isLast = clamped === activeSteps.length - 1;

  if (prevStepBtn) prevStepBtn.disabled = isFirst;
  if (edgePrevBtn) edgePrevBtn.disabled = isFirst;
  if (edgeNextBtn) edgeNextBtn.disabled = isLast;
  if (nextStepBtn) {
    nextStepBtn.disabled = isLast;
    nextStepBtn.textContent = isLast ? "Final Step ✓" : "Next Step →";
  }
}

function buildCueBox(typeClass, title, devanagariLabel, text) {
  const box = document.createElement("div");
  box.className = `cue-box ${typeClass}`;

  const label = document.createElement("div");
  label.className = "cue-box-label";

  const titleSpan = document.createElement("span");
  titleSpan.textContent = title;

  const hindiSpan = document.createElement("span");
  hindiSpan.className = "devanagari";
  hindiSpan.lang = "hi";
  hindiSpan.textContent = devanagariLabel;

  label.appendChild(titleSpan);
  label.appendChild(hindiSpan);

  const p = document.createElement("p");
  p.className = "cue-box-text";
  p.textContent = text || "Follow pan cues closely.";

  box.appendChild(label);
  box.appendChild(p);
  return box;
}

function renderStepsDeck(steps) {
  activeSteps = Array.isArray(steps) ? steps : [];
  stepsEl.innerHTML = "";
  stepPillsRail.innerHTML = "";
  deckDotsEl.innerHTML = "";

  if (activeSteps.length === 0) {
    if (stepCounterBadge) stepCounterBadge.textContent = "0 steps";
    const slide = document.createElement("div");
    slide.className = "step-slide";
    const emptyCard = document.createElement("article");
    emptyCard.className = "step-card-modern";
    const body = document.createElement("div");
    body.className = "step-card-body";
    body.textContent = "No cooking steps were found for this recipe.";
    emptyCard.appendChild(body);
    slide.appendChild(emptyCard);
    stepsEl.appendChild(slide);
    prevStepBtn.disabled = true;
    nextStepBtn.disabled = true;
    edgePrevBtn.disabled = true;
    edgeNextBtn.disabled = true;
    return;
  }

  activeSteps.forEach((step, idx) => {
    const stepNum = step.step_number || idx + 1;

    // Jump pill
    const pill = document.createElement("button");
    pill.type = "button";
    pill.className = `step-jump-pill${step.warning ? " has-warning" : ""}`;
    pill.setAttribute("role", "tab");
    pill.textContent = `Step ${stepNum}`;
    pill.addEventListener("click", () => goToStep(idx));
    stepPillsRail.appendChild(pill);

    // Dot indicator
    const dot = document.createElement("button");
    dot.type = "button";
    dot.className = "deck-dot";
    dot.setAttribute("aria-label", `Go to step ${stepNum}`);
    dot.addEventListener("click", () => goToStep(idx));
    deckDotsEl.appendChild(dot);

    // Slide & Card
    const slide = document.createElement("div");
    slide.className = "step-slide";

    const card = document.createElement("article");
    card.className = "step-card-modern";

    const media = document.createElement("div");
    media.className = "step-media-frame";

    if (step.frame_url) {
      const img = document.createElement("img");
      img.src = step.frame_url;
      img.alt = `Step ${stepNum} visual checkpoint`;
      img.draggable = false;
      media.appendChild(img);

      const zoomBtn = document.createElement("button");
      zoomBtn.type = "button";
      zoomBtn.className = "step-zoom-btn";
      zoomBtn.textContent = "Zoom Pan Photo";
      zoomBtn.addEventListener("click", () => {
        openLightbox(step.frame_url, `Step ${stepNum} (${formatTimestamp(step.timestamp_sec)}) — ${step.sensory_check || ""}`);
      });
      media.appendChild(zoomBtn);
    } else {
      const placeholder = document.createElement("div");
      placeholder.className = "step-media-placeholder";
      placeholder.textContent = "Audio intuition checkpoint (no pan frame extracted)";
      media.appendChild(placeholder);
    }

    const badges = document.createElement("div");
    badges.className = "step-media-badges";

    const numBadge = document.createElement("span");
    numBadge.className = "step-number-badge";
    numBadge.textContent = `Step ${String(stepNum).padStart(2, "0")}`;

    const timeBadge = document.createElement("span");
    timeBadge.className = "step-time-badge";
    timeBadge.textContent = formatTimestamp(step.timestamp_sec);

    badges.appendChild(numBadge);
    badges.appendChild(timeBadge);
    media.appendChild(badges);

    const body = document.createElement("div");
    body.className = "step-card-body";

    const instr = document.createElement("h3");
    instr.className = "step-instruction";
    instr.textContent = step.instruction || "";
    body.appendChild(instr);

    const cuesGrid = document.createElement("div");
    cuesGrid.className = "step-cues-grid";
    cuesGrid.appendChild(
      buildCueBox("cue-box-andaaz", "Andaaz Cue", "अंदाज़ संकेत", step.andaaz_cue ? `“${step.andaaz_cue}”` : "")
    );
    cuesGrid.appendChild(
      buildCueBox("cue-box-sensory", "Sensory Check", "परख", step.sensory_check)
    );
    body.appendChild(cuesGrid);

    if (step.warning) {
      const warn = document.createElement("div");
      warn.className = "warning-box";
      const strong = document.createElement("strong");
      strong.textContent = "Watch out:";
      const textSpan = document.createElement("span");
      textSpan.textContent = step.warning;
      warn.appendChild(strong);
      warn.appendChild(textSpan);
      body.appendChild(warn);
    }

    card.appendChild(media);
    card.appendChild(body);
    slide.appendChild(card);
    stepsEl.appendChild(slide);
  });

  goToStep(0);
}

/* ==========================================================================
   Pointer Drag, Trackpad Wheel & Keyboard Swiping
   ========================================================================== */

let dragStartX = 0;
let dragStartY = 0;
let dragStartTime = 0;
let isPointerDown = false;
let isHorizontalDrag = false;
let activePointerId = null;
let lastDx = 0;

swipeViewport?.addEventListener("pointerdown", (e) => {
  if (activeSteps.length <= 1) return;
  if (e.pointerType === "mouse" && e.button !== 0) return;
  if (e.target.closest("button, a, input")) return;

  isPointerDown = true;
  isHorizontalDrag = false;
  activePointerId = e.pointerId;
  dragStartX = e.clientX;
  dragStartY = e.clientY;
  dragStartTime = Date.now();
  lastDx = 0;
});

swipeViewport?.addEventListener("pointermove", (e) => {
  if (!isPointerDown || e.pointerId !== activePointerId) return;

  const dx = e.clientX - dragStartX;
  const dy = e.clientY - dragStartY;

  if (!isHorizontalDrag) {
    if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
    if (Math.abs(dy) >= Math.abs(dx)) {
      isPointerDown = false;
      return;
    }
    isHorizontalDrag = true;
    stepsEl.classList.add("is-dragging");
    try {
      swipeViewport.setPointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture is unsupported
    }
  }

  lastDx = dx;
  const atStartEdge = activeStepIndex === 0 && dx > 0;
  const atEndEdge = activeStepIndex === activeSteps.length - 1 && dx < 0;
  const dampedDx = atStartEdge || atEndEdge ? dx * 0.28 : dx;

  stepsEl.style.transform = `translate3d(calc(-${activeStepIndex * 100}% + ${dampedDx}px), 0, 0)`;
});

function finishSwipeDrag(e) {
  if (!isPointerDown || e.pointerId !== activePointerId) return;
  isPointerDown = false;

  if (!isHorizontalDrag) return;
  isHorizontalDrag = false;
  stepsEl.classList.remove("is-dragging");

  try {
    swipeViewport.releasePointerCapture(e.pointerId);
  } catch {
    // Ignore
  }

  const elapsed = Math.max(1, Date.now() - dragStartTime);
  const velocity = lastDx / elapsed;
  const width = swipeViewport.clientWidth || 600;
  const threshold = Math.min(110, width * 0.16);

  if (lastDx < -threshold || velocity < -0.4) {
    goToStep(activeStepIndex + 1);
  } else if (lastDx > threshold || velocity > 0.4) {
    goToStep(activeStepIndex - 1);
  } else {
    goToStep(activeStepIndex);
  }
}

swipeViewport?.addEventListener("pointerup", finishSwipeDrag);
swipeViewport?.addEventListener("pointercancel", finishSwipeDrag);

// Two-finger trackpad horizontal swipe support
swipeViewport?.addEventListener(
  "wheel",
  (e) => {
    if (activeSteps.length <= 1) return;
    if (Math.abs(e.deltaX) > 28 && Math.abs(e.deltaX) > Math.abs(e.deltaY) * 1.4) {
      e.preventDefault();
      const now = Date.now();
      if (now < wheelCooldownUntil) return;
      wheelCooldownUntil = now + 420;
      if (e.deltaX > 0) {
        goToStep(activeStepIndex + 1);
      } else {
        goToStep(activeStepIndex - 1);
      }
    }
  },
  { passive: false }
);

prevStepBtn?.addEventListener("click", () => goToStep(activeStepIndex - 1));
nextStepBtn?.addEventListener("click", () => goToStep(activeStepIndex + 1));
edgePrevBtn?.addEventListener("click", () => goToStep(activeStepIndex - 1));
edgeNextBtn?.addEventListener("click", () => goToStep(activeStepIndex + 1));

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (!lightboxModal.classList.contains("hidden")) closeLightbox();
    if (qaSidebar.classList.contains("is-open")) closeQaDrawer();
    return;
  }

  const tag = document.activeElement?.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA") return;
  if (!lightboxModal.classList.contains("hidden")) return;

  if (e.key === "ArrowLeft") {
    goToStep(activeStepIndex - 1);
  } else if (e.key === "ArrowRight") {
    goToStep(activeStepIndex + 1);
  }
});

/* ==========================================================================
   Recipe Loading & Processing Overlay
   ========================================================================== */

function setOverlayStage(node, state, num) {
  node.classList.remove("is-active", "is-done", "is-failed");
  const circle = node.querySelector(".stage-circle");
  if (!circle) return;
  if (state === "done") {
    node.classList.add("is-done");
    circle.textContent = "✓";
  } else if (state === "active") {
    node.classList.add("is-active");
    circle.textContent = String(num);
  } else {
    circle.textContent = String(num);
  }
}

function showStateOverlay(title, text, showStepper, status) {
  ingredientsPanel.classList.add("hidden");
  deckStage.classList.add("hidden");
  qaSidebar.classList.add("hidden");
  recipeStateOverlay.classList.remove("hidden");

  stateOverlayTitle.textContent = title;
  stateOverlayText.textContent = text;
  stateOverlayStepper.classList.toggle("hidden", !showStepper);

  if (showStepper) {
    if (status === "UPLOADING" || status === "TRANSCRIBING") {
      setOverlayStage(recipeStageTranscribing, "active", 1);
      setOverlayStage(recipeStageAnalyzing, "pending", 2);
      setOverlayStage(recipeStageCreating, "pending", 3);
      recipeRailFill.style.width = "16%";
    } else if (status === "ANALYZING") {
      if (!analyzingSinceMs) analyzingSinceMs = Date.now();
      if (Date.now() - analyzingSinceMs >= 9000) {
        setOverlayStage(recipeStageTranscribing, "done", 1);
        setOverlayStage(recipeStageAnalyzing, "done", 2);
        setOverlayStage(recipeStageCreating, "active", 3);
        recipeRailFill.style.width = "88%";
      } else {
        setOverlayStage(recipeStageTranscribing, "done", 1);
        setOverlayStage(recipeStageAnalyzing, "active", 2);
        setOverlayStage(recipeStageCreating, "pending", 3);
        recipeRailFill.style.width = "54%";
      }
    }
  }
}

function renderRecipe(recipe) {
  recipeStateOverlay.classList.add("hidden");
  ingredientsPanel.classList.remove("hidden");
  deckStage.classList.remove("hidden");
  qaSidebar.classList.remove("hidden");

  titleEl.textContent = recipe.title || "Untitled Recipe";
  document.title = `${recipe.title || "Recipe Card"} — Andaaz Se`;

  statusEl.textContent = recipe.status;
  statusEl.className = "status-pill status-ready";

  const ingCount = Array.isArray(recipe.ingredients) ? recipe.ingredients.length : 0;
  const stepCount = Array.isArray(recipe.steps) ? recipe.steps.length : 0;
  if (metaEl) {
    metaEl.textContent = `${ingCount} ingredients • ${stepCount} checkpoints`;
  }

  renderIngredients(recipe.ingredients);
  renderStepsDeck(recipe.steps);
}

async function fetchAndRenderRecipe() {
  if (!recipeId) {
    titleEl.textContent = "Missing recipe ID";
    statusEl.textContent = "ERROR";
    statusEl.className = "status-pill status-failed";
    showStateOverlay("Missing Recipe ID", "Choose a recipe card from the Kitchen Studio.", false);
    return;
  }

  try {
    const res = await fetch(`${API_BASE_URL}/api/recipes/${encodeURIComponent(recipeId)}`);
    if (!res.ok) {
      titleEl.textContent = "Recipe not found";
      statusEl.textContent = "NOT FOUND";
      statusEl.className = "status-pill status-failed";
      showStateOverlay("Recipe Not Found", "This recipe card could not be found in your archive.", false);
      return;
    }

    const recipe = await res.json();
    statusEl.textContent = recipe.status;

    if (recipe.status === "READY") {
      if (pollTimerId) {
        clearInterval(pollTimerId);
        pollTimerId = null;
      }
      renderRecipe(recipe);
    } else if (recipe.status === "FAILED") {
      if (pollTimerId) {
        clearInterval(pollTimerId);
        pollTimerId = null;
      }
      titleEl.textContent = recipe.title || "Processing Failed";
      statusEl.className = "status-pill status-failed";
      showStateOverlay(
        "Recipe Processing Failed",
        recipe.error_message || "An error occurred while crafting this recipe card.",
        false
      );
    } else {
      titleEl.textContent = recipe.title || "Crafting Your Recipe Card…";
      statusEl.className = "status-pill";
      showStateOverlay(
        "Your Kitchen Card Is Being Crafted",
        `Current stage: ${recipe.status}. This page updates automatically when ready.`,
        true,
        recipe.status
      );
      if (!pollTimerId) {
        pollTimerId = setInterval(fetchAndRenderRecipe, 3000);
      }
    }
  } catch (err) {
    showStateOverlay("Connection Error", `Could not reach backend API: ${err.message}`, false);
  }
}

/* ==========================================================================
   Kitchen Q&A Side Agent
   ========================================================================== */

function appendUserMessage(text) {
  const msg = document.createElement("div");
  msg.className = "qa-message qa-message-user";

  const tag = document.createElement("span");
  tag.className = "qa-sender-tag";
  tag.textContent = "You";

  const body = document.createElement("div");
  body.className = "qa-message-body";
  const p = document.createElement("p");
  p.textContent = text;
  body.appendChild(p);

  msg.appendChild(tag);
  msg.appendChild(body);
  qaHistoryEl.appendChild(msg);
  qaHistoryEl.scrollTop = qaHistoryEl.scrollHeight;
  return msg;
}

function appendAgentPendingMessage() {
  const msg = document.createElement("div");
  msg.className = "qa-message qa-message-agent";

  const tag = document.createElement("span");
  tag.className = "qa-sender-tag";
  tag.textContent = "Andaaz Se Chef";

  const body = document.createElement("div");
  body.className = "qa-message-body";

  const dots = document.createElement("div");
  dots.className = "qa-typing-dots";
  dots.setAttribute("aria-label", "Thinking");
  for (let i = 0; i < 3; i += 1) {
    dots.appendChild(document.createElement("span"));
  }
  body.appendChild(dots);

  msg.appendChild(tag);
  msg.appendChild(body);
  qaHistoryEl.appendChild(msg);
  qaHistoryEl.scrollTop = qaHistoryEl.scrollHeight;
  return body;
}

async function submitQuestion(questionText) {
  const question = questionText.trim();
  if (!question || !recipeId) return;

  appendUserMessage(question);
  qaInput.value = "";
  qaSubmitBtn.disabled = true;

  const pendingBody = appendAgentPendingMessage();

  try {
    const res = await fetch(`${API_BASE_URL}/api/recipes/${encodeURIComponent(recipeId)}/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
    });
    if (!res.ok) throw new Error(`Request failed (${res.status})`);
    const data = await res.json();
    renderSafeFormattedAnswer(pendingBody, data.answer || "Could not get a response.");
  } catch (err) {
    renderSafeFormattedAnswer(pendingBody, `Sorry, I hit an error: ${err.message}`);
  } finally {
    qaSubmitBtn.disabled = false;
    qaHistoryEl.scrollTop = qaHistoryEl.scrollHeight;
    qaInput.focus();
  }
}

qaForm.addEventListener("submit", (e) => {
  e.preventDefault();
  submitQuestion(qaInput.value);
});

qaPromptChips.forEach((chip) => {
  chip.addEventListener("click", () => {
    const q = chip.dataset.question;
    if (q) submitQuestion(q);
  });
});

fetchAndRenderRecipe();
