"""Upload and job processing endpoints."""

from datetime import datetime, timezone
import json
import logging
import os
from pathlib import Path
import shutil
import tempfile
import uuid

import boto3
from fastapi import APIRouter, BackgroundTasks, HTTPException

from app.agents.recipe_agent import generate_recipe_card
from app.config import settings
from app.schemas import UploadResponse, UploadUrlRequest
from app.services import ddb_service, s3_service, transcribe

logger = logging.getLogger(__name__)
router = APIRouter()

_ALLOWED_EXTENSIONS = {".mp4", ".mov", ".webm", ".mkv", ".m4v"}


def _safe_video_extension(filename: str) -> str:
    ext = Path(filename).suffix.lower()
    return ext if ext in _ALLOWED_EXTENSIONS else ".mp4"


def process_recipe_pipeline(recipe_id: str) -> None:
    """Run Transcribe -> Agent-driven FFmpeg frame extraction -> S3 -> DynamoDB."""
    recipe = ddb_service.get_recipe(recipe_id)
    if not recipe:
        logger.error("Recipe %s not found during background processing", recipe_id)
        return

    work_dir = Path(tempfile.gettempdir()) / f"andaaz-{recipe_id}"
    try:
        work_dir.mkdir(parents=True, exist_ok=True)
        ddb_service.update_status(recipe_id, "TRANSCRIBING")

        job_name = transcribe.start_hinglish_transcription(recipe_id, recipe.raw_s3_key)
        transcribe.wait_for_transcription(job_name)

        ddb_service.update_status(recipe_id, "ANALYZING")

        transcript_local = work_dir / f"{recipe_id}.json"
        video_ext = _safe_video_extension(recipe.raw_s3_key)
        video_local = work_dir / f"source{video_ext}"

        s3_service.download_file(f"transcripts/{recipe_id}.json", transcript_local)
        s3_service.download_file(recipe.raw_s3_key, video_local)

        card = generate_recipe_card(
            recipe_id=recipe_id,
            transcript_path=str(transcript_local),
            video_path=str(video_local),
        )
        card.raw_s3_key = recipe.raw_s3_key
        card.created_at = recipe.created_at
        card.status = "READY"

        frames_dir = work_dir / "frames"
        if frames_dir.exists():
            for frame_file in frames_dir.glob("*.jpg"):
                s3_key = f"frames/{recipe_id}/{frame_file.name}"
                s3_service.upload_file(frame_file, s3_key, content_type="image/jpeg")

        ddb_service.save_recipe_card(card)
    except Exception as exc:
        logger.exception("Pipeline failed for recipe %s", recipe_id)
        ddb_service.update_status(recipe_id, "FAILED", error_message=str(exc))
    finally:
        shutil.rmtree(work_dir, ignore_errors=True)


@router.post("/upload-url", response_model=UploadResponse)
def create_upload_url(payload: UploadUrlRequest) -> UploadResponse:
    """Generate a presigned S3 PUT URL and initialize a recipe record."""
    recipe_id = str(uuid.uuid4())
    ext = _safe_video_extension(payload.filename)
    raw_s3_key = f"raw/{recipe_id}/source{ext}"
    upload_url = s3_service.create_presigned_put_url(
        key=raw_s3_key,
        content_type=payload.content_type,
    )
    ddb_service.create_recipe(
        recipe_id=recipe_id,
        raw_s3_key=raw_s3_key,
        created_at=datetime.now(timezone.utc).isoformat(),
    )
    return UploadResponse(
        recipe_id=recipe_id,
        upload_url=upload_url,
        raw_s3_key=raw_s3_key,
    )


@router.post("/recipes/{recipe_id}/process", status_code=202)
def start_processing(recipe_id: str, background_tasks: BackgroundTasks) -> dict[str, str]:
    """Trigger asynchronous transcription, frame extraction, and recipe generation."""
    recipe = ddb_service.get_recipe(recipe_id)
    if not recipe:
        raise HTTPException(status_code=404, detail="Recipe not found")

    lambda_fn = os.getenv("AWS_LAMBDA_FUNCTION_NAME")
    if lambda_fn:
        lambda_client = boto3.client("lambda", region_name=settings.aws_region)
        lambda_client.invoke(
            FunctionName=lambda_fn,
            InvocationType="Event",
            Payload=json.dumps({"action": "process_recipe", "recipe_id": recipe_id}),
        )
    else:
        background_tasks.add_task(process_recipe_pipeline, recipe_id)

    return {"recipe_id": recipe_id, "status": "PROCESSING_STARTED"}
