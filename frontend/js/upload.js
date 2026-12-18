const videoInput = document.getElementById("videoInput");
const fileNameEl = document.getElementById("fileName");
const uploadBtn = document.getElementById("uploadBtn");
const progressContainer = document.getElementById("progressContainer");
const progressFill = document.getElementById("progressFill");
const statusText = document.getElementById("statusText");

const { API_BASE_URL } = window.ANDAAZ_CONFIG;

videoInput.addEventListener("change", () => {
  const file = videoInput.files?.[0];
  fileNameEl.textContent = file ? file.name : "Choose a short cooking video (.mp4, .mov, .webm)";
});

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
