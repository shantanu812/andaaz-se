"""FastAPI application entrypoint with CORS and healthcheck."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.routes import recipes, upload

app = FastAPI(
    title="Andaaz Se API",
    description="Voice-to-Recipe Kitchen Agent translating culinary intuition into visual checkpoints.",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_origins),
    allow_origin_regex=r"https://.*\.amplifyapp\.com",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(upload.router, prefix="/api", tags=["upload"])
app.include_router(recipes.router, prefix="/api", tags=["recipes"])


@app.get("/health")
def healthcheck() -> dict[str, str]:
    """Healthcheck endpoint for App Runner."""
    return {"status": "ok"}
