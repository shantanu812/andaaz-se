"""Application configuration loaded from environment variables."""

import os
from dataclasses import dataclass
from dotenv import load_dotenv

load_dotenv()


@dataclass(frozen=True)
class Settings:
    """Runtime settings for AWS services and API configuration."""

    aws_region: str = os.getenv("AWS_REGION", "ap-south-1")
    s3_bucket: str = os.getenv("S3_BUCKET", "")
    ddb_table: str = os.getenv("DDB_TABLE", "AndaazRecipes")
    bedrock_model_id: str = os.getenv("BEDROCK_MODEL_ID", "apac.amazon.nova-pro-v1:0")
    cors_origins: tuple[str, ...] = tuple(
        origin.strip()
        for origin in os.getenv(
            "CORS_ORIGINS", "http://localhost:5500,http://127.0.0.1:5500"
        ).split(",")
        if origin.strip()
    )


settings = Settings()
