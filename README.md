# Andaaz Se (Voice-to-Recipe Kitchen Agent)

> Translating Indian kitchen intuition (*andaaz*) into beginner-proof, visual-checkpoint recipes powered by **Strands Agents SDK**, **Amazon Bedrock**, **Amazon Transcribe**, **Amazon S3**, **Amazon DynamoDB**, **AWS App Runner**, and **AWS Amplify**.

## Problem Statement
Traditional Indian home cooking relies on intuition (*andaaz*)—phrases like *"thoda sa namak,"* *"jab tak ghee chhod de,"* or *"halka sunehra hone tak"*—rather than exact grams or minutes. Standard recipe apps fail to capture these visual and sensory cues.

**Andaaz Se** takes a short cooking video with natural Hindi/Hinglish/English commentary, extracts timestamped visual checkpoints from the pan, and produces a structured recipe card with practical measurement ranges, sensory cues, common pitfalls, and an interactive Kitchen Q&A helper.

## Architecture Overview

```text
Browser (AWS Amplify)
  ├── PUT video ──────────────────────▶ Amazon S3 (raw/, transcripts/, frames/)
  └── REST API ───────────────────────▶ FastAPI Docker Image on AWS Lambda (ap-south-1)
                                            ├── Amazon Transcribe (hi-IN + en-IN)
                                            ├── FFmpeg (agent-driven cue frame extraction)
                                            ├── Strands Agents + Amazon Bedrock
                                            └── Amazon DynamoDB (AndaazRecipes)
```

## Repository Structure
- `backend/` — FastAPI service, Transcribe/S3/DynamoDB/FFmpeg services, Strands Agents
- `frontend/` — Mobile-first HTML/CSS/JS UI for upload, recipe cards, and Kitchen Q&A
- `infra/` — S3 CORS config, least-privilege IAM policy, and AWS CLI bootstrap script

## Live Demo
- **App URL:** *(TBD after Amplify + App Runner deployment)*
- **Demo Video:** *(TBD)*
