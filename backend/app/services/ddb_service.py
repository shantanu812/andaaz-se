"""Amazon DynamoDB persistence layer for AndaazRecipes."""

from decimal import Decimal
import json
import boto3

from app.config import settings
from app.schemas import RecipeCard, RecipeStatus

_dynamodb = boto3.resource("dynamodb", region_name=settings.aws_region)
_table = _dynamodb.Table(settings.ddb_table)


def create_recipe(recipe_id: str, raw_s3_key: str, created_at: str) -> None:
    """Insert an initial UPLOADING recipe item."""
    _table.put_item(
        Item={
            "recipe_id": recipe_id,
            "status": "UPLOADING",
            "title": "",
            "raw_s3_key": raw_s3_key,
            "ingredients": [],
            "steps": [],
            "created_at": created_at,
        }
    )


def update_status(
    recipe_id: str,
    status: RecipeStatus,
    error_message: str | None = None,
) -> None:
    """Update the processing status (and optional error message) for a recipe."""
    expr = "SET #s = :status"
    names = {"#s": "status"}
    values: dict[str, object] = {":status": status}
    if error_message is not None:
        expr += ", error_message = :err"
        values[":err"] = error_message

    _table.update_item(
        Key={"recipe_id": recipe_id},
        UpdateExpression=expr,
        ExpressionAttributeNames=names,
        ExpressionAttributeValues=values,
    )


def save_recipe_card(recipe: RecipeCard) -> None:
    """Persist a completed RecipeCard in DynamoDB with Decimal-safe numbers."""
    item = json.loads(recipe.model_dump_json(exclude_none=True), parse_float=Decimal)
    _table.put_item(Item=item)


def get_recipe(recipe_id: str) -> RecipeCard | None:
    """Retrieve a RecipeCard by ID, or None if missing."""
    response = _table.get_item(Key={"recipe_id": recipe_id})
    item = response.get("Item")
    return RecipeCard(**item) if item else None


def list_recipes(limit: int = 20) -> list[RecipeCard]:
    """Scan recent recipes from DynamoDB."""
    response = _table.scan(Limit=limit)
    items = response.get("Items", [])
    return [RecipeCard(**item) for item in items]
