"""Automated smoke tests for Andaaz Se API, Lambda routing, and DynamoDB serialization."""

from decimal import Decimal
import json
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

from app.agents.recipe_agent import build_recipe_agent
from app.lambda_handler import handler
from app.main import app
from app.schemas import Ingredient, RecipeCard, Step
from app.services import ddb_service

client = TestClient(app)


def test_healthcheck() -> None:
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_upload_url_preserves_extension() -> None:
    with (
        patch("app.routes.upload.s3_service.create_presigned_put_url", return_value="https://s3.example/put") as mock_put,
        patch("app.routes.upload.ddb_service.create_recipe") as mock_create,
    ):
        response = client.post(
            "/api/upload-url",
            json={"filename": "halwa.webm", "content_type": "video/webm"},
        )

    assert response.status_code == 200
    data = response.json()
    assert data["upload_url"] == "https://s3.example/put"
    assert data["raw_s3_key"].endswith("/source.webm")
    mock_put.assert_called_once()
    mock_create.assert_called_once()


def test_save_recipe_card_converts_floats_to_decimal() -> None:
    card = RecipeCard(
        recipe_id="test-123",
        status="READY",
        title="Test Halwa",
        raw_s3_key="raw/test-123/source.mp4",
        ingredients=[
            Ingredient(
                item="Ghee",
                spoken_phrase="do bade chammach",
                practical_range="2 - 3 tbsp",
            )
        ],
        steps=[
            Step(
                step_number=1,
                instruction="Bhuno until fragrant",
                andaaz_cue="jab tak ghee chhod de",
                sensory_check="Edges bubble with separated ghee",
                timestamp_sec=14.25,
                frame_s3_key="frames/test-123/cue_14250.jpg",
            )
        ],
        created_at="2026-12-19T12:00:00+00:00",
    )

    mock_table = MagicMock()
    with patch.object(ddb_service, "_table", mock_table):
        ddb_service.save_recipe_card(card)

    saved_item = mock_table.put_item.call_args.kwargs["Item"]
    assert isinstance(saved_item["steps"][0]["timestamp_sec"], Decimal)
    assert saved_item["steps"][0]["timestamp_sec"] == Decimal("14.25")


def test_get_recipe_attaches_presigned_frame_url() -> None:
    card = RecipeCard(
        recipe_id="r-1",
        status="READY",
        title="Masala Chai",
        steps=[
            Step(
                step_number=1,
                instruction="Simmer ginger and tea leaves",
                andaaz_cue="achha ubaal aane tak",
                sensory_check="Deep amber boil",
                timestamp_sec=8.5,
                frame_s3_key="frames/r-1/cue_8500.jpg",
            )
        ],
    )
    with (
        patch("app.routes.recipes.ddb_service.get_recipe", return_value=card),
        patch("app.routes.recipes.s3_service.create_presigned_get_url", return_value="https://s3.example/frame.jpg"),
    ):
        response = client.get("/api/recipes/r-1")

    assert response.status_code == 200
    assert response.json()["steps"][0]["frame_url"] == "https://s3.example/frame.jpg"


def test_lambda_handler_routes_async_process_event() -> None:
    with patch("app.lambda_handler.process_recipe_pipeline") as mock_pipeline:
        result = handler({"action": "process_recipe", "recipe_id": "abc-123"}, None)

    mock_pipeline.assert_called_once_with("abc-123")
    assert json.loads(json.dumps(result)) == {"status": "completed", "recipe_id": "abc-123"}


def test_build_recipe_agent_uses_gemini_model() -> None:
    from strands.models.gemini import GeminiModel

    with patch("app.agents.recipe_agent.settings") as mock_settings:
        mock_settings.gemini_api_key = "test-key"
        mock_settings.gemini_model_id = "gemini-2.5-flash"
        agent = build_recipe_agent()

    assert isinstance(agent.model, GeminiModel)
