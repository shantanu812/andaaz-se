"""Strands Agent for beginner Kitchen Q&A grounded in a saved RecipeCard."""

from strands import Agent

from app.agents.recipe_agent import build_gemini_model
from app.schemas import RecipeCard

QA_SYSTEM_PROMPT = """You are Andaaz Se's Kitchen Q&A helper.
Answer beginner cooking questions concisely and practically, grounded strictly in the provided recipe card.
Offer realistic ingredient substitutions, heat adjustments, and sensory checks."""


def answer_kitchen_question(recipe: RecipeCard, question: str) -> str:
    """Answer a follow-up question grounded in the provided RecipeCard."""
    agent = Agent(model=build_gemini_model(), system_prompt=QA_SYSTEM_PROMPT)
    prompt = (
        f"Recipe JSON:\n{recipe.model_dump_json(indent=2)}\n\n"
        f"User question: {question}"
    )
    result = agent(prompt)
    return str(result)
