# Andaaz Se (अंदाज़ से) — Voice-to-Recipe Kitchen Agent

> Translating Indian home-cooking intuition (*andaaz*) into beginner-proof, visual-checkpoint recipes powered by **Strands Agents SDK**, **Google Gemini**, **Amazon Transcribe**, **FFmpeg**, **Amazon S3**, **Amazon DynamoDB**, **FastAPI on AWS Lambda**, and **AWS Amplify**.

## Problem Statement

Traditional Indian home cooking relies on intuition (*andaaz*)—phrases like *"thoda sa namak,"* *"jab tak ghee chhod de,"* or *"halka sunehra hone tak"*—rather than exact grams or minutes. Standard recipe apps fail to capture these visual and sensory cues.

**Andaaz Se** takes a short cooking video with natural Hindi, Hinglish, or English commentary, transcribes it with word-level timestamps, extracts pan visual checkpoint frames at key moments, and produces a structured, beginner-proof recipe card with practical measurement ranges, sensory checks, watch-out warnings, and a side-mounted Kitchen Q&A helper.

---

## Architecture Overview

```text
Browser (AWS Amplify — Static HTML / CSS / Vanilla JS)
  ├── PUT video (direct upload) ──────▶ Amazon S3 (raw/, transcripts/, frames/)
  └── REST API (HTTPS) ───────────────▶ FastAPI + Mangum Docker Image on AWS Lambda (ap-south-1)
                                            ├── Async Lambda Invocation (process_recipe)
                                            ├── Amazon Transcribe (hi-IN + en-IN)
                                            ├── FFmpeg 7.1 (agent-driven cue frame extraction)
                                            ├── Strands Agents SDK + Google Gemini (gemini-2.5-flash)
                                            └── Amazon DynamoDB (AndaazRecipes)
```

### End-to-End Flow
1. **Direct Upload**: Frontend requests a presigned S3 `PUT` URL via `POST /api/upload-url` and uploads the video directly to Amazon S3 (`raw/{recipe_id}/source.*`).
2. **Async Job Trigger**: Frontend calls `POST /api/recipes/{recipe_id}/process` (which invokes the Lambda function asynchronously in AWS or runs a FastAPI `BackgroundTasks` job locally) and polls `GET /api/recipes/{recipe_id}` while displaying the `Transcribing → Analyzing → Creating` pipeline.
3. **Multilingual Transcription**: Amazon Transcribe (`IdentifyMultipleLanguages=True` for `hi-IN` and `en-IN`) writes a word-level timestamped transcript to `transcripts/{recipe_id}.json`.
4. **Agentic Frame Extraction & Structuring**: A Strands Agent (`recipe_agent.py`) powered by Google Gemini reads the transcript, calls `extract_cue_frame` (FFmpeg 7.1) and `inspect_frame` at intuition cues, and produces a Pydantic-validated `RecipeCard`.
5. **Serve & Interactive Q&A**: DynamoDB (`AndaazRecipes`) stores the structured card; `GET /api/recipes/{recipe_id}` attaches presigned S3 `GET` URLs for each pan checkpoint photo; `POST /api/recipes/{recipe_id}/ask` runs the grounded `qa_agent.py` Strands Agent.

---

## Tech Stack

| Layer | Technology | Role |
| :--- | :--- | :--- |
| **Frontend** | HTML5, CSS3, Vanilla JS on **AWS Amplify** (`amplify.yml`) | Warm Indian heritage UI, drag-and-drop upload studio, `Transcribing → Analyzing → Creating` loader, swipeable step card deck, ingredient prep checklist, and side Kitchen Q&A panel |
| **Backend API** | Python 3.12, **FastAPI**, **Pydantic v2**, **Uvicorn** | REST API, validation schemas, and local dev server |
| **Serverless Compute** | **AWS Lambda** (Container Image) + **Mangum** | Serves HTTP via Lambda Function URL and runs async background recipe processing |
| **AI Agents & LLM** | **Strands Agents SDK** (`strands-agents`) + **Google Gemini** (`google-genai`, `gemini-2.5-flash`) | Multimodal recipe structuring (`recipe_agent.py`) and recipe-grounded Kitchen Q&A (`qa_agent.py`) |
| **Speech-to-Text** | **Amazon Transcribe** | Multilingual (`hi-IN`, `en-IN`) transcription with word-level timestamps |
| **Media Processing** | **FFmpeg 7.1** (`mwader/static-ffmpeg:7.1`) | Extracts JPEG checkpoint frames at spoken cue timestamps |
| **Storage & Database** | **Amazon S3** & **Amazon DynamoDB** (`AndaazRecipes`) | Media/transcript/frame storage with presigned URLs and recipe state persistence |
| **Testing** | **Pytest** + FastAPI `TestClient` | Automated smoke tests for API routes, DynamoDB serialization, Lambda routing, and agent config |

---

## Repository Structure

```text
Andaaz_Se/
├── amplify.yml                     # AWS Amplify static build spec (appRoot: frontend)
├── README.md
├── backend/
│   ├── Dockerfile                  # Python 3.12 Lambda base + static FFmpeg 7.1
│   ├── requirements.txt            # FastAPI, Mangum, Boto3, Strands Agents, google-genai
│   ├── .env.example                # AWS_REGION, S3_BUCKET, DDB_TABLE, GEMINI_API_KEY, GEMINI_MODEL_ID
│   ├── app/
│   │   ├── main.py                 # FastAPI app, CORS middleware, /health endpoint
│   │   ├── lambda_handler.py       # Mangum HTTP adapter + async process_recipe router
│   │   ├── config.py               # Environment configuration loader
│   │   ├── schemas.py              # Pydantic models (RecipeCard, Step, Ingredient, AskRequest/Response)
│   │   ├── routes/
│   │   │   ├── upload.py           # POST /api/upload-url, POST /api/recipes/{id}/process
│   │   │   └── recipes.py          # GET /api/recipes, GET /api/recipes/{id}, POST /api/recipes/{id}/ask
│   │   ├── services/
│   │   │   ├── s3_service.py       # Presigned PUT/GET URLs and file transfers
│   │   │   ├── ddb_service.py      # DynamoDB CRUD and Decimal serialization
│   │   │   ├── transcribe.py       # Amazon Transcribe job starter & poller
│   │   │   └── media.py            # FFmpeg frame extraction helpers
│   │   └── agents/
│   │       ├── recipe_agent.py     # Strands + Gemini agent for structured RecipeCard generation
│   │       ├── qa_agent.py         # Strands + Gemini agent for grounded Kitchen Q&A
│   │       └── tools.py            # Custom @tool functions (read_transcript, extract_cue_frame, inspect_frame)
│   └── tests/
│       └── test_api_smoke.py       # API, DynamoDB, Lambda handler, and agent smoke tests
├── frontend/
│   ├── index.html                  # Landing page, Kitchen Studio uploader, showcase & saved cards gallery
│   ├── recipe.html                 # Swipeable visual checkpoint deck, ingredients rail & side Q&A panel
│   ├── css/
│   │   └── styles.css              # Warm Indian heritage design system & responsive layouts
│   └── js/
│       ├── config.js               # Switches API_BASE_URL between localhost:8000 and Lambda Function URL
│       ├── upload.js               # Drag-and-drop S3 upload, 3-stage pipeline polling & gallery filtering
│       └── recipe.js               # Pointer/trackpad/keyboard swipe deck, lightbox, prep list & side Q&A
└── infra/
    ├── iam-policy.json             # Least-privilege IAM policy for S3, DynamoDB, Transcribe & Lambda
    ├── s3-cors.json                # S3 CORS policy for direct browser PUT uploads
    └── setup_aws.sh                # AWS CLI script to provision S3 bucket and AndaazRecipes DynamoDB table
```

---

## API Endpoints

| Method | Endpoint | Description |
| :--- | :--- | :--- |
| `GET` | `/health` | Healthcheck returning `{"status": "ok"}` |
| `POST` | `/api/upload-url` | Generates a presigned S3 `PUT` URL and creates an `UPLOADING` record |
| `POST` | `/api/recipes/{recipe_id}/process` | Starts async Transcribe → FFmpeg → Gemini recipe structuring pipeline (`202`) |
| `GET` | `/api/recipes` | Lists saved recipe cards from DynamoDB |
| `GET` | `/api/recipes/{recipe_id}` | Fetches a recipe card and attaches presigned S3 `GET` frame URLs |
| `POST` | `/api/recipes/{recipe_id}/ask` | Answers follow-up cooking questions grounded in the recipe card |

---

## Local Development & Testing

### 1. Backend (FastAPI)
```bash
cd backend
python -m venv .venv
# Windows PowerShell: .\.venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env   # Fill in AWS_REGION, S3_BUCKET, DDB_TABLE, GEMINI_API_KEY
uvicorn app.main:app --reload --port 8000
```

### 2. Frontend (Static Server)
```bash
cd frontend
python -m http.server 5500
```
Open `http://localhost:5500/index.html` (`frontend/js/config.js` automatically targets `http://localhost:8000` on `localhost`/`127.0.0.1`).

### 3. Run Smoke Tests
```bash
cd backend
pytest tests/test_api_smoke.py
```

---

## Infrastructure & Deployment

- **AWS Provisioning**: Run `infra/setup_aws.sh` to create the private S3 bucket (with `infra/s3-cors.json`) and `AndaazRecipes` DynamoDB table in `ap-south-1`.
- **Backend**: Build and push `backend/Dockerfile` to Amazon ECR and deploy as a container-based AWS Lambda function with a Lambda Function URL (`infra/iam-policy.json`).
- **Frontend**: Connected to AWS Amplify using `amplify.yml` (`appRoot: frontend`, zero-build static artifact deployment).
