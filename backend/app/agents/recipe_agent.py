"""Strands Agent that converts Hinglish transcript + video frames into a RecipeCard."""

from strands import Agent
from strands.models.gemini import GeminiModel

from app.agents.tools import extract_cue_frame, inspect_frame, read_transcript
from app.config import settings
from app.schemas import RecipeCard

SYSTEM_PROMPT = """You are Andaaz Se, an expert Indian home-cooking translator.
Follow this exact workflow:
1. Call read_transcript to read the Hindi/Hinglish/English transcript and its timestamped segments.
2. Identify key cooking steps and intuition phrases ("thoda sa", "ek mutthi", "chutki bhar", "jab tak ghee chhod de", "halka sunehra hone tak").
3. For each major cooking step/checkpoint, call extract_cue_frame with the recipe_id, video_path, and the timestamp_sec of that cue. Inspect the returned pan image carefully.
4. Return a structured RecipeCard where:
   - Every ingredient with vague intuition has a spoken_phrase and a concrete, beginner-proof practical_range using real kitchen units (e.g., "1/2 - 3/4 tsp", "2 - 3 tbsp finely chopped", "1/4 - 1/3 cup"). NEVER use vague phrases like "as needed", "to taste", "a handful", or "some" in practical_range.
   - Every step includes instruction, andaaz_cue, sensory_check (describing what you see/expect in the pan), timestamp_sec, frame_s3_key (exact key returned by extract_cue_frame), and beginner warning if heat/timing is critical.
   - Set status to "READY"."""


def build_gemini_model() -> GeminiModel:
    """Create a Strands GeminiModel configured from runtime settings."""
    if not settings.gemini_api_key:
        raise RuntimeError("GEMINI_API_KEY is not configured")
    return GeminiModel(
        client_args={"api_key": settings.gemini_api_key},
        model_id=settings.gemini_model_id,
    )


def build_recipe_agent() -> Agent:
    """Create the Strands recipe structuring agent backed by Google Gemini."""
    return Agent(
        model=build_gemini_model(),
        system_prompt=SYSTEM_PROMPT,
        tools=[read_transcript, extract_cue_frame, inspect_frame],
    )


def generate_recipe_card(
    recipe_id: str,
    transcript_path: str,
    video_path: str,
) -> RecipeCard:
    """Invoke the recipe agent to extract cue frames and produce a RecipeCard."""
    agent = build_recipe_agent()
    prompt = (
        f"Create a complete RecipeCard for recipe_id='{recipe_id}'.\n"
        f"Transcript path: {transcript_path}\n"
        f"Video path: {video_path}\n"
        "First read the transcript, then call extract_cue_frame for each visual checkpoint step, "
        "inspect the pan state in the extracted images, and output the RecipeCard."
    )
    result = agent(prompt, structured_output_model=RecipeCard)
    card: RecipeCard = result.structured_output
    card.recipe_id = recipe_id
    card.status = "READY"
    return card
