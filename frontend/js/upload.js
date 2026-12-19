const videoInput = document.getElementById("videoInput");
const fileNameEl = document.getElementById("fileName");
const uploadBtn = document.getElementById("uploadBtn");
const progressContainer = document.getElementById("progressContainer");
const progressFill = document.getElementById("progressFill");
const statusText = document.getElementById("statusText");
const recentRecipesList = document.getElementById("recentRecipesList");

const { API_BASE_URL } = window.ANDAAZ_CONFIG;

videoInput.addEventListener("change", () => {
  const file = videoInput.files?.[0];
  fileNameEl.textContent = file ? file.name : "Choose a short cooking video (.mp4, .mov, .webm)";
});

async function loadRecentRecipes() {
  if (!recentRecipesList) return;
  try {
    const res = await fetch(`${API_BASE_URL}/api/recipes`);
    if (!res.ok) throw new Error("Failed to load recipes");
    const recipes = await res.json();
    recentRecipesList.innerHTML = "";

    const readyRecipes = recipes.filter((r) => r.status === "READY");
    if (readyRecipes.length === 0) {
      const li = document.createElement("li");
      li.textContent = "No completed recipes yet. Upload a cooking clip above!";
      recentRecipesList.appendChild(li);
      return;
    }

    readyRecipes.forEach((recipe) => {
      const li = document.createElement("li");
      const link = document.createElement("a");
      link.href = `recipe.html?id=${encodeURIComponent(recipe.recipe_id)}`;
      link.className = "back-link";
      link.textContent = recipe.title || `Recipe ${recipe.recipe_id.slice(0, 8)}`;
      li.appendChild(link);
      recentRecipesList.appendChild(li);
    });
  } catch {
    recentRecipesList.innerHTML = "<li>Connect backend to view saved recipes.</li>";
  }
}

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
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`S3 upload failed: ${xhr.status}`)));
    xhr.onerror = () => reject(new Error("Network error uploading to S3"));
    xhr.send(file);
  });
}

async function pollRecipeStatus(recipeId) {
  const interval = setInterval(async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/api/recipes/${recipeId}`);
      if (!res.ok) return;
      const data = await res.json();
      statusText.textContent = `Status: ${data.status}...`;

      if (data.status === "READY") {
        clearInterval(interval);
        window.location.href = `recipe.html?id=${encodeURIComponent(recipeId)}`;
      } else if (data.status === "FAILED") {
        clearInterval(interval);
        statusText.textContent = `Processing failed: ${data.error_message || "Unknown error"}`;
        uploadBtn.disabled = false;
      }
    } catch (err) {
      statusText.textContent = `Polling error: ${err.message}`;
    }
  }, 3000);
}

uploadBtn.addEventListener("click", async () => {
  const file = videoInput.files?.[0];
  if (!file) {
    alert("Please select a cooking video first.");
    return;
  }

  progressContainer.classList.remove("hidden");
  uploadBtn.disabled = true;

  try {
    statusText.textContent = "Requesting upload URL...";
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

    statusText.textContent = "Uploading video to Amazon S3...";
    await uploadToS3(upload_url, file, (pct) => {
      progressFill.style.width = `${pct}%`;
    });

    statusText.textContent = "Starting transcription & Andaaz analysis...";
    const procRes = await fetch(`${API_BASE_URL}/api/recipes/${recipe_id}/process`, {
      method: "POST",
    });
    if (!procRes.ok) throw new Error("Failed to trigger processing job");

    pollRecipeStatus(recipe_id);
  } catch (err) {
    statusText.textContent = err.message;
    uploadBtn.disabled = false;
  }
});

loadRecentRecipes();
