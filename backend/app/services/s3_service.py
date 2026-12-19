"""Amazon S3 helper functions for presigned URLs and object transfers."""

from pathlib import Path
import boto3
from botocore.config import Config

from app.config import settings

_s3_client = boto3.client(
    "s3",
    region_name=settings.aws_region,
    endpoint_url=f"https://s3.{settings.aws_region}.amazonaws.com",
    config=Config(signature_version="s3v4"),
)


def create_presigned_put_url(
    key: str,
    content_type: str = "video/mp4",
    expires_in: int = 900,
) -> str:
    """Generate a presigned S3 PUT URL for direct browser uploads."""
    return _s3_client.generate_presigned_url(
        "put_object",
        Params={
            "Bucket": settings.s3_bucket,
            "Key": key,
            "ContentType": content_type,
        },
        ExpiresIn=expires_in,
    )


def create_presigned_get_url(key: str, expires_in: int = 3600) -> str:
    """Generate a short-lived presigned S3 GET URL for checkpoint images."""
    return _s3_client.generate_presigned_url(
        "get_object",
        Params={"Bucket": settings.s3_bucket, "Key": key},
        ExpiresIn=expires_in,
    )


def download_file(key: str, destination: Path) -> Path:
    """Download an object from S3 to a local path."""
    destination.parent.mkdir(parents=True, exist_ok=True)
    _s3_client.download_file(settings.s3_bucket, key, str(destination))
    return destination


def upload_file(source: Path, key: str, content_type: str | None = None) -> str:
    """Upload a local file to S3 and return its key."""
    kwargs = {"ExtraArgs": {"ContentType": content_type}} if content_type else {}
    _s3_client.upload_file(str(source), settings.s3_bucket, key, **kwargs)
    return key
