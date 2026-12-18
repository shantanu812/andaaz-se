"""Recipe retrieval and Kitchen Q&A endpoints."""

from fastapi import APIRouter, HTTPException

from app.agents.qa_agent import answer_kitchen_question
from app.schemas import AskRequest, AskResponse, RecipeCard
from app.services import ddb_service, s3_service

router = APIRouter()


@router.get("/recipes", response_model=list[RecipeCard])
def list_recipes() -> list[RecipeCard]:
    """List saved recipes from DynamoDB."""
    return ddb_service.list_recipes()


@router.get("/recipes/{recipe_id}", response_model=RecipeCard)
def get_recipe(recipe_id: str) -> RecipeCard:
    """Fetch a single recipe card and attach short-lived presigned frame URLs."""
    recipe = ddb_service.get_recipe(recipe_id)
    if not recipe:
        raise HTTPException(status_code=404, detail="Recipe not found")

    for step in recipe.steps:
        if step.frame_s3_key:
            step.frame_url = s3_service.create_presigned_get_url(step.frame_s3_key)
    return recipe


@router.post("/recipes/{recipe_id}/ask", response_model=AskResponse)
def ask_recipe_question(recipe_id: str, payload: AskRequest) -> AskResponse:
    """Answer a beginner follow-up question grounded in the recipe card."""
    recipe = ddb_service.get_recipe(recipe_id)
    if not recipe:
        raise HTTPException(status_code=404, detail="Recipe not found")
    answer = answer_kitchen_question(recipe=recipe, question=payload.question)
    return AskResponse(recipe_id=recipe_id, answer=answer)
