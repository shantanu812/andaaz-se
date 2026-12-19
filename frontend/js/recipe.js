const { API_BASE_URL } = window.ANDAAZ_CONFIG;
const params = new URLSearchParams(window.location.search);
const recipeId = params.get("id");

const titleEl = document.getElementById("recipeTitle");
const statusEl = document.getElementById("recipeStatus");
const ingredientsEl = document.getElementById("ingredientsList");
const stepsEl = document.getElementById("stepsContainer");
const qaHistoryEl = document.getElementById("qaHistory");
const qaForm = document.getElementById("qaForm");
const qaInput = document.getElementById("qaInput");

function appendLabeledText(parent, label, value) {
  const p = document.createElement("p");
  const strong = document.createElement("strong");
  strong.textContent = `${label}: `;
  p.appendChild(strong);
  p.appendChild(document.createTextNode(value || ""));
  parent.appendChild(p);
}

function appendQaMessage(sender, text) {
  const msg = document.createElement("div");
  msg.className = "qa-message";
  const strong = document.createElement("strong");
  strong.textContent = `${sender}: `;
  msg.appendChild(strong);
  msg.appendChild(document.createTextNode(text));
  qaHistoryEl.appendChild(msg);
  return msg;
}

function renderRecipe(recipe) {
  titleEl.textContent = recipe.title || "Untitled Recipe";
  statusEl.textContent = recipe.status;

  ingredientsEl.innerHTML = "";
  (recipe.ingredients || []).forEach((ing) => {
    const li = document.createElement("li");
    const strong = document.createElement("strong");
    strong.textContent = ing.item;
    li.appendChild(strong);
    li.appendChild(document.createTextNode(`: ${ing.practical_range} `));

    const em = document.createElement("em");
    em.textContent = `("${ing.spoken_phrase}")`;
    li.appendChild(em);

    if (ing.notes) {
      li.appendChild(document.createTextNode(` — ${ing.notes}`));
    }
    ingredientsEl.appendChild(li);
  });

  stepsEl.innerHTML = "";
  (recipe.steps || []).forEach((step) => {
    const card = document.createElement("article");
    card.className = "card step-card";

    const heading = document.createElement("h3");
    heading.textContent = `Step ${step.step_number} (${Number(step.timestamp_sec || 0).toFixed(1)}s)`;
    card.appendChild(heading);

    const instr = document.createElement("p");
    instr.textContent = step.instruction;
    card.appendChild(instr);

    appendLabeledText(card, "Andaaz Cue", step.andaaz_cue);
    appendLabeledText(card, "Sensory Check", step.sensory_check);

    if (step.warning) {
      const warn = document.createElement("div");
      warn.className = "warning-box";
      const warnLabel = document.createElement("strong");
      warnLabel.textContent = "Watch out: ";
      warn.appendChild(warnLabel);
      warn.appendChild(document.createTextNode(step.warning));
      card.appendChild(warn);
    }

    if (step.frame_url) {
      const img = document.createElement("img");
      img.src = step.frame_url;
      img.alt = `Step ${step.step_number} visual checkpoint`;
      card.appendChild(img);
    }

    stepsEl.appendChild(card);
  });
}

async function loadRecipe() {
  if (!recipeId) {
    titleEl.textContent = "Missing recipe ID";
    return;
  }
  const res = await fetch(`${API_BASE_URL}/api/recipes/${encodeURIComponent(recipeId)}`);
  if (!res.ok) {
    titleEl.textContent = "Recipe not found";
    return;
  }
  const recipe = await res.json();
  renderRecipe(recipe);
}

qaForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const question = qaInput.value.trim();
  if (!question || !recipeId) return;

  appendQaMessage("You", question);
  qaInput.value = "";
  const pendingMsg = appendQaMessage("Andaaz Se", "Thinking...");

  try {
    const res = await fetch(`${API_BASE_URL}/api/recipes/${encodeURIComponent(recipeId)}/ask`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
    });
    const data = await res.json();
    pendingMsg.lastChild.textContent = data.answer || "Could not get a response.";
  } catch (err) {
    pendingMsg.lastChild.textContent = `Error: ${err.message}`;
  }
});

loadRecipe();
