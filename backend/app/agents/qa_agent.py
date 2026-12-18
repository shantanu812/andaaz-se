"""Strands Agent for beginner Kitchen Q&A grounded in a saved RecipeCard."""

from strands import Agent
from strands.models import BedrockModel

from app.config import settings
from app.schemas import RecipeCard

QA_SYSTEM_PROMPT = """You are Andaaz Se's Kitchen Q&A helper.
Answer beginner cooking questions concisely and practically, grounded strictly in the provided recipe card.
Offer realistic ingredient substitutions, heat adjustments, and sensory checks."""


def answer_kitchen_question(recipe: RecipeCard, question: str) -> str:
    """Answer a follow-up question grounded in the provided RecipeCard."""
    model = BedrockModel(
        model_id=settings.bedrock_model_id,
        region_name=settings.aws_region,
    )
    agent = Agent(model=model, system_prompt=QA_SYSTEM_PROMPT)
    prompt = (
        f"Recipe JSON:\n{recipe.model_dump_json(indent=2)}\n\n"
        f"User question: {question}"
    )
    result = agent(prompt)
    return str(result)
