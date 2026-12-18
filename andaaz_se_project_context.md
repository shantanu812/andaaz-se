# Project Context: Andaaz Se (Voice-to-Recipe Kitchen Agent)

## 1. Project Overview & Hackathon Constraints
- **Project Name:** Andaaz Se
- **Core Problem:** Traditional Indian home cooking relies on intuition (*andaaz*)—phrases like *"thoda sa namak,"* *"jab tak ghee chhod de,"* or *"halka sunehra hone tak"*—rather than exact grams or minutes. Standard recipe apps fail to capture these visual and sensory cues.
- **Solution:** A web app and AI agent that takes a short cooking video (or audio + photos) with natural Hindi/Hinglish/English commentary, extracts timestamped visual checkpoints from the pan, and translates vague intuition into a structured, beginner-proof recipe card with an interactive Kitchen Q&A helper.
- **Hackathon Context:** Winter Hacks (AWS-focused). Submissions close **Sunday, Dec 20 at midnight IST**.
- **Deliverable:** A live deployed AWS application and a **3-minute recorded demo video** (no live demo). Priority is **one working end-to-end flow** over half-baked features.

---

## 2. End-to-End User & System Flow
1. **Direct Upload (Client → S3):**
   - Frontend calls `POST /api/upload-url` on the FastAPI backend.
   - Backend generates a presigned S3 `PUT` URL (`raw/{recipe_id}/source.mp4`), creates a `PROCESSING` record in DynamoDB, and returns the URL.
   - Browser uploads the video directly to Amazon S3.
2. **Job Trigger & Polling:**
   - Frontend calls `POST /api/recipes/{recipe_id}/process` and polls `GET /api/recipes/{recipe_id}` every 3 seconds.
3. **Hinglish Transcription (Amazon Transcribe):**
   - Backend starts a batch job via `StartTranscriptionJob` with `IdentifyMultipleLanguages=True` and `LanguageOptions=["hi-IN", "en-IN"]`.
   - Saves word-level timestamped JSON transcript to `transcripts/{recipe_id}.json` in S3.
4. **Visual Cue Alignment (FFmpeg → S3):**
   - Backend downloads video to `/tmp`, identifies intuition cue timestamps from the transcript, extracts JPEG frames using `ffmpeg`, and uploads them to `frames/{recipe_id}/cue_{timestamp_ms}.jpg` in S3.
5. **Agentic "Andaaz Translation" (Strands Agents + Amazon Bedrock):**
   - A Python **Strands Agents SDK** (`strands-agents`) agent invokes **Amazon Bedrock** (Amazon Nova Pro or Claude Sonnet) using custom `@tool` functions to read the transcript and inspect extracted frames.
   - Outputs a strict JSON recipe card containing:
     - **Estimated Measurements:** Translates vague terms (*"ek mutthi"*, *"chutki bhar"*) into practical ranges.
     - **Visual Checkpoints:** Pairs each step with the matched pan photo and sensory cues (color, texture, sound).
     - **Warnings:** Highlights common beginner mistakes.
6. **Persist & Serve (DynamoDB + Presigned GET URLs):**
   - Backend saves the structured recipe JSON and frame S3 keys to DynamoDB (`status: "READY"`).
   - When serving the recipe card, backend generates short-lived presigned S3 `GET` URLs for each checkpoint image.
7. **Kitchen Q&A Mode:**
   - Users can ask follow-up questions on the recipe card (e.g., *"I don't have khoya, what can I substitute?"*) via `POST /api/recipes/{recipe_id}/ask`, handled by a grounded Strands Q&A agent.

---

## 3. Complete AWS Architecture & Tech Stack

| Layer | Technology / AWS Service | Role & Configuration |
| :--- | :--- | :--- |
| **Frontend** | HTML / CSS / JS (or Vite + React) on **AWS Amplify** | Mobile-first upload page, recipe card UI, and Q&A drawer. Static hosting via GitHub auto-deploy. |
| **Backend API** | Python 3.12 (**FastAPI**) on **AWS App Runner** | Containerized (1 vCPU, 2 GB RAM) to bundle `ffmpeg` and run Strands Agents cleanly without Lambda layer limits. |
| **Container Registry** | **Amazon ECR** | Private Docker registry storing the backend image for App Runner. |
| **Storage** | **Amazon S3** | Single private bucket with CORS enabled for `raw/`, `transcripts/`, and `frames/`. |
| **Speech-to-Text** | **Amazon Transcribe** | Batch API (`IdentifyMultipleLanguages=True`, `hi-IN` & `en-IN`) for word-level timestamps. |
| **Media Processing** | **FFmpeg** (`ffmpeg-python` / subprocess) | Strips audio if needed and extracts step checkpoint JPEG frames from video. |
| **AI Agent & LLM** | **Strands Agents SDK** + **Amazon Bedrock** | Multimodal reasoning (`us.amazon.nova-pro-v1:0` or Claude Sonnet) for recipe structuring and Q&A. |
| **Database** | **Amazon DynamoDB** | On-Demand table `AndaazRecipes` storing job status, structured steps, and S3 keys. |
| **Security** | **AWS IAM** | Single App Runner Instance Role with least-privilege access to S3, Transcribe, Bedrock (`InvokeModel`), and DynamoDB. |

---

## 4. Data & Storage Schemas

### Amazon S3 Bucket (`andaaz-se-media-<unique-id>`)
- `raw/{recipe_id}/source.mp4` — Uploaded cooking clip (or `audio.webm` + `photo_{n}.jpg` in fallback mode)
- `transcripts/{recipe_id}.json` — Amazon Transcribe output with word-level timestamps
- `frames/{recipe_id}/cue_{timestamp_ms}.jpg` — Extracted visual checkpoint frames

### Amazon DynamoDB Table (`AndaazRecipes`)
- **Partition Key:** `recipe_id` (`String`, UUID)
- **Attributes:**
  - `status`: `"UPLOADING"` | `"TRANSCRIBING"` | `"ANALYZING"` | `"READY"` | `"FAILED"`
  - `title`: `String` (e.g., `"Winter Gajar Ka Halwa"`)
  - `raw_s3_key`: `String` (`"raw/<id>/source.mp4"`)
  - `ingredients`: `List[{ item, spoken_phrase, practical_range, notes }]`
  - `steps`: `List[{ step_number, instruction, andaaz_cue, sensory_check, timestamp_sec, frame_s3_key, warning }]`
  - `created_at`: `String` (ISO-8601 timestamp)

---

## 5. GitHub Repository Structure (Monorepo)

```text
andaaz-se/
├── README.md                       # Problem statement, architecture diagram, live demo URL
├── .gitignore                      # Python venv, .env, __pycache__, temp media
├── backend/
│   ├── Dockerfile                  # python:3.12-slim + apt-get install ffmpeg
│   ├── requirements.txt            # fastapi, uvicorn, boto3, strands-agents, pydantic
│   ├── .env.example                # AWS_REGION, S3_BUCKET, DDB_TABLE, BEDROCK_MODEL_ID
│   └── app/
│       ├── main.py                 # FastAPI app, CORS setup, healthcheck (/health)
│       ├── config.py               # Environment variable loader
│       ├── schemas.py              # Pydantic models (RecipeCard, Step, UploadResponse, AskRequest)
│       ├── routes/
│       │   ├── upload.py           # POST /api/upload-url, POST /api/recipes/{id}/process
│       │   └── recipes.py          # GET /api/recipes/{id}, GET /api/recipes, POST /api/recipes/{id}/ask
│       ├── services/
│       │   ├── s3_service.py       # Presigned PUT/GET URLs, download/upload helpers
│       │   ├── ddb_service.py      # DynamoDB CRUD and status updates
│       │   ├── transcribe.py       # Amazon Transcribe job starter + poller (hi-IN, en-IN)
│       │   └── media.py            # FFmpeg audio strip + timestamp frame extractor
│       └── agents/
│           ├── recipe_agent.py     # Strands Agent: transcript + frames -> structured RecipeCard
│           ├── qa_agent.py         # Strands Agent: beginner Q&A grounded in RecipeCard
│           └── tools.py            # Custom @tool functions (read_transcript, inspect_frame)
├── frontend/
│   ├── index.html                  # Landing + upload/record flow
│   ├── recipe.html                 # Shareable recipe card + visual checkpoints + Q&A drawer
│   ├── css/
│   │   └── styles.css              # Warm kitchen palette, responsive mobile-first layout
│   └── js/
│       ├── config.js               # API_BASE_URL (switch local vs App Runner URL)
│       ├── upload.js               # Presigned S3 upload + progress bar + status polling
│       └── recipe.js               # Renders steps, checkpoint images, and Q&A chat
└── infra/
    ├── s3-cors.json                # CORS policy allowing browser PUT uploads from Amplify
    ├── iam-policy.json             # Least-privilege IAM policy for App Runner role
    └── setup_aws.sh                # One-shot AWS CLI script to create S3 + DynamoDB table
```

---

## 6. Essential Starter Configurations

### `backend/Dockerfile`
```dockerfile
FROM python:3.12-slim

RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY app/ ./app/
EXPOSE 8000
CMD ["uvicorn", "app.main:app", "--host", "0.0.0.0", "--port", "8000"]
```

### `backend/requirements.txt`
```text
fastapi>=0.115.0
uvicorn[standard]>=0.32.0
boto3>=1.35.0
pydantic>=2.9.0
python-dotenv>=1.0.1
strands-agents>=0.1.0
strands-agents-tools>=0.1.0
```

### `infra/s3-cors.json`
```json
[
  {
    "AllowedHeaders": ["*"],
    "AllowedMethods": ["PUT", "GET", "HEAD"],
    "AllowedOrigins": ["http://localhost:5500", "https://*.amplifyapp.com"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3000
  }
]
```

---

## 7. Build Plan, Timeline (~18–22 Hours) & Safety Net
1. **Phase 1: AWS Setup & Upload Pipeline (3–4 hrs)** — Provision S3 (with CORS), DynamoDB (`AndaazRecipes`), Bedrock model access (`us-east-1` or `us-west-2`), and presigned upload endpoint.
2. **Phase 2: Transcribe + Frame Extraction (4–5 hrs)** — Integrate Amazon Transcribe (`hi-IN`/`en-IN`) and FFmpeg frame extraction at cue timestamps.
3. **Phase 3: Strands Agent & Recipe Structuring (4–5 hrs)** — Build `recipe_agent.py` and `qa_agent.py` using Strands Agents SDK + Bedrock to output strict Pydantic JSON.
4. **Phase 4: Frontend UI & Amplify Deploy (4–5 hrs)** — Build warm-themed upload screen, polling state, shareable recipe card with visual checkpoints, and Q&A drawer. Deploy `/frontend` to Amplify and `/backend` to App Runner.
5. **Phase 5: Testing & 3-Min Demo Video (3 hrs)** — Test with a real 60-second kitchen clip and record the final demo video.

### Scope-Cut Safety Net
If FFmpeg video frame extraction causes delays, pivot the input to **1 voice note + 3–4 snapped kitchen photos**. The Strands agent still maps each photo to the corresponding spoken step, saving 3+ hours of media debugging while preserving the core "visual checkpoint" value proposition.