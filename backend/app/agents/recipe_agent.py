"""Strands Agent that converts Hinglish transcript + frames into a RecipeCard."""

from strands import Agent
from strands.models import BedrockModel

from app.agents.tools import inspect_frame, read_transcript
from app.config import settings
from app.schemas import RecipeCard

SYSTEM_PROMPT = """You are Andaaz Se, an expert Indian home-cooking translator.
Given a Hindi/Hinglish/English cooking transcript with word timestamps and extracted pan frames:
1. Translate vague intuition phrases ("thoda sa", "ek mutthi", "chutki bhar") into practical measurement ranges.
2. Pair each cooking step with its closest visual checkpoint frame and sensory cues (color, aroma, sizzle, ghee separation).
3. Add beginner warnings where heat control or timing mistakes commonly happen.
Return structured JSON matching the RecipeCard schema."""


def build_recipe_agent() -> Agent:
    """Create the Strands recipe structuring agent backed by Amazon Bedrock."""
    model = BedrockModel(
        model_id=settings.bedrock_model_id,
        region_name=settings.aws_region,
    )
    return Agent(
        model=model,
        system_prompt=SYSTEM_PROMPT,
        tools=[read_transcript, inspect_frame],
    )


def generate_recipe_card(
    recipe_id: str,
    transcript_path: str,
    frame_paths: list[str],
) -> RecipeCard:
    """Invoke the recipe agent to produce a structured RecipeCard."""
    agent = build_recipe_agent()
    prompt = (
        f"Build a RecipeCard for recipe_id={recipe_id}. "
        f"Transcript path: {transcript_path}. "
        f"Available frames: {frame_paths}."
    )
    return agent.structured_output(RecipeCard, prompt)
