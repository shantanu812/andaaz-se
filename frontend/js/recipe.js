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

function renderRecipe(recipe) {
  titleEl.textContent = recipe.title || "Untitled Recipe";
  statusEl.textContent = recipe.status;

  ingredientsEl.innerHTML = "";
  (recipe.ingredients || []).forEach((ing) => {
    const li = document.createElement("li");
    li.innerHTML = `<strong>${ing.item}</strong>: ${ing.practical_range} <em>("${ing.spoken_phrase}")</em>${ing.notes ? ` — ${ing.notes}` : ""}`;
    ingredientsEl.appendChild(li);
  });

  stepsEl.innerHTML = "";
  (recipe.steps || []).forEach((step) => {
    const card = document.createElement("article");
    card.className = "card step-card";
    card.innerHTML = `
      <h3>Step ${step.step_number}</h3>
      <p>${step.instruction}</p>
      <p><strong>Andaaz Cue:</strong> ${step.andaaz_cue}</p>
      <p><strong>Sensory Check:</strong> ${step.sensory_check}</p>
      ${step.warning ? `<div class="warning-box"><strong>Watch out:</strong> ${step.warning}</div>` : ""}
      ${step.frame_url ? `<img src="${step.frame_url}" alt="Step ${step.step_number} visual checkpoint" />` : ""}
    `;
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

  const userMsg = document.createElement("div");
  userMsg.className = "qa-message";
  userMsg.innerHTML = `<strong>You:</strong> ${question}`;
  qaHistoryEl.appendChild(userMsg);
  qaInput.value = "";

  const res = await fetch(`${API_BASE_URL}/api/recipes/${encodeURIComponent(recipeId)}/ask`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question }),
  });
  const data = await res.json();

  const botMsg = document.createElement("div");
  botMsg.className = "qa-message";
  botMsg.innerHTML = `<strong>Andaaz Se:</strong> ${data.answer || "Could not get a response."}`;
  qaHistoryEl.appendChild(botMsg);
});

loadRecipe();
