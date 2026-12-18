"""Pydantic schemas for Andaaz Se API requests and recipe data."""

from typing import Literal
from pydantic import BaseModel, Field

RecipeStatus = Literal["UPLOADING", "TRANSCRIBING", "ANALYZING", "READY", "FAILED"]


class UploadUrlRequest(BaseModel):
    """Request payload for generating a presigned S3 upload URL."""

    filename: str = Field(default="source.mp4")
    content_type: str = Field(default="video/mp4")


class UploadResponse(BaseModel):
    """Response containing the created recipe ID and presigned PUT URL."""

    recipe_id: str
    upload_url: str
    raw_s3_key: str


class Ingredient(BaseModel):
    """Structured ingredient with spoken andaaz phrase and practical range."""

    item: str
    spoken_phrase: str
    practical_range: str
    notes: str = ""


class Step(BaseModel):
    """Single cooking step paired with visual checkpoint metadata."""

    step_number: int
    instruction: str
    andaaz_cue: str
    sensory_check: str
    timestamp_sec: float
    frame_s3_key: str | None = None
    frame_url: str | None = None
    warning: str = ""


class RecipeCard(BaseModel):
    """Full structured recipe card persisted in DynamoDB and served by the API."""

    recipe_id: str
    status: RecipeStatus
    title: str = ""
    raw_s3_key: str = ""
    ingredients: list[Ingredient] = Field(default_factory=list)
    steps: list[Step] = Field(default_factory=list)
    created_at: str = ""
    error_message: str | None = None


class AskRequest(BaseModel):
    """Kitchen Q&A follow-up question from the user."""

    question: str = Field(..., min_length=1, max_length=1000)


class AskResponse(BaseModel):
    """Grounded answer returned by the Kitchen Q&A agent."""

    recipe_id: str
    answer: str
