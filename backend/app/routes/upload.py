"""Upload and job processing endpoints."""

from datetime import datetime, timezone
import uuid
from fastapi import APIRouter, BackgroundTasks, HTTPException

from app.schemas import UploadResponse, UploadUrlRequest
from app.services import ddb_service, s3_service

router = APIRouter()


def _process_recipe_pipeline(recipe_id: str) -> None:
    """Background pipeline: Transcribe -> FFmpeg frames -> Strands Recipe Agent -> DynamoDB."""
    # TODO: Implement full processing pipeline calling transcribe, media, and recipe_agent.
    ddb_service.update_status(recipe_id, "TRANSCRIBING")


@router.post("/upload-url", response_model=UploadResponse)
def create_upload_url(payload: UploadUrlRequest) -> UploadResponse:
    """Generate a presigned S3 PUT URL and initialize a recipe record."""
    recipe_id = str(uuid.uuid4())
    raw_s3_key = f"raw/{recipe_id}/source.mp4"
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
    background_tasks.add_task(_process_recipe_pipeline, recipe_id)
    return {"recipe_id": recipe_id, "status": "PROCESSING_STARTED"}
