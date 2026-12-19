"""Amazon Transcribe batch job starter and poller for hi-IN / en-IN speech."""

import time
import boto3

from app.config import settings

_transcribe = boto3.client("transcribe", region_name=settings.aws_region)


def start_hinglish_transcription(recipe_id: str, raw_s3_key: str) -> str:
    """Start an Amazon Transcribe job supporting Hindi and Indian English."""
    job_name = f"andaaz-{recipe_id}-{int(time.time())}"
    media_uri = f"s3://{settings.s3_bucket}/{raw_s3_key}"
    output_key = f"transcripts/{recipe_id}.json"

    _transcribe.start_transcription_job(
        TranscriptionJobName=job_name,
        Media={"MediaFileUri": media_uri},
        IdentifyMultipleLanguages=True,
        LanguageOptions=["hi-IN", "en-IN"],
        OutputBucketName=settings.s3_bucket,
        OutputKey=output_key,
    )
    return job_name


def wait_for_transcription(
    job_name: str,
    poll_interval_sec: int = 5,
    timeout_sec: int = 600,
) -> dict:
    """Poll until the Amazon Transcribe job completes or fails."""
    deadline = time.monotonic() + timeout_sec
    while time.monotonic() < deadline:
        response = _transcribe.get_transcription_job(TranscriptionJobName=job_name)
        job = response["TranscriptionJob"]
        status = job["TranscriptionJobStatus"]
        if status == "COMPLETED":
            return job
        if status == "FAILED":
            reason = job.get("FailureReason", "Unknown transcription error")
            raise RuntimeError(f"Transcription job {job_name} failed: {reason}")
        time.sleep(poll_interval_sec)

    raise TimeoutError(f"Transcription job {job_name} timed out after {timeout_sec}s")
