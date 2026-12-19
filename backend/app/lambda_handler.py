"""AWS Lambda entrypoint supporting HTTP API/Function URL (Mangum) and async jobs."""

from typing import Any
from mangum import Mangum

from app.main import app
from app.routes.upload import process_recipe_pipeline

_mangum_handler = Mangum(app, lifespan="off")


def handler(event: dict[str, Any], context: Any) -> Any:
    """Route async background invocations to the pipeline, else serve HTTP via Mangum."""
    if isinstance(event, dict) and event.get("action") == "process_recipe":
        recipe_id = event["recipe_id"]
        process_recipe_pipeline(recipe_id)
        return {"status": "completed", "recipe_id": recipe_id}

    return _mangum_handler(event, context)
