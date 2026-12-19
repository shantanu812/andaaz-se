"""Custom @tool functions for reading transcripts and agent-driven frame extraction."""

import json
from pathlib import Path
from strands import tool

from app.services import media


def _group_transcript_segments(items: list[dict]) -> list[dict]:
    """Group Transcribe word items into compact timestamped phrase segments."""
    segments: list[dict] = []
    current_words: list[str] = []
    seg_start: float | None = None
    seg_end: float | None = None

    for item in items:
        alts = item.get("alternatives") or []
        if not alts:
            continue
        word = alts[0].get("content", "")
        item_type = item.get("type", "")

        if item_type == "punctuation":
            if current_words:
                current_words[-1] = f"{current_words[-1]}{word}"
            if word in {".", "?", "!"} and current_words:
                segments.append(
                    {
                        "start_sec": seg_start or 0.0,
                        "end_sec": seg_end or 0.0,
                        "text": " ".join(current_words),
                    }
                )
                current_words = []
                seg_start = None
                seg_end = None
            continue

        start_t = float(item["start_time"]) if "start_time" in item else seg_end or 0.0
        end_t = float(item["end_time"]) if "end_time" in item else start_t
        if seg_start is None:
            seg_start = start_t
        seg_end = end_t
        current_words.append(word)

        if len(current_words) >= 14 or (seg_end - seg_start) >= 6.0:
            segments.append(
                {
                    "start_sec": round(seg_start, 2),
                    "end_sec": round(seg_end, 2),
                    "text": " ".join(current_words),
                }
            )
            current_words = []
            seg_start = None
            seg_end = None

    if current_words:
        segments.append(
            {
                "start_sec": round(seg_start or 0.0, 2),
                "end_sec": round(seg_end or 0.0, 2),
                "text": " ".join(current_words),
            }
        )
    return segments


@tool
def read_transcript(transcript_path: str) -> str:
    """Read an Amazon Transcribe JSON file and return timestamped transcript segments.

    Args:
        transcript_path: Local filesystem path to the downloaded Transcribe JSON.
    """
    path = Path(transcript_path)
    if not path.exists():
        return f"Transcript file not found at {transcript_path}"

    data = json.loads(path.read_text(encoding="utf-8"))
    results = data.get("results", {})
    transcripts = results.get("transcripts", [])
    full_text = transcripts[0].get("transcript", "") if transcripts else ""
    segments = _group_transcript_segments(results.get("items", []))
    return json.dumps({"transcript": full_text, "segments": segments}, ensure_ascii=False)


@tool
def extract_cue_frame(
    recipe_id: str,
    video_path: str,
    timestamp_sec: float,
) -> dict:
    """Extract a JPEG frame from the cooking video at timestamp_sec and inspect it.

    Args:
        recipe_id: Unique recipe identifier used for S3 frame key naming.
        video_path: Local filesystem path to the downloaded cooking video.
        timestamp_sec: Target timestamp in seconds matching a spoken cooking cue.
    """
    src = Path(video_path)
    if not src.exists():
        return {"status": "error", "content": [{"text": f"Video not found at {video_path}"}]}

    duration = media.get_video_duration(src)
    safe_ts = max(0.0, timestamp_sec)
    if duration > 0.2:
        safe_ts = min(safe_ts, duration - 0.1)

    timestamp_ms = int(round(safe_ts * 1000))
    filename = f"cue_{timestamp_ms}.jpg"
    out_path = src.parent / "frames" / filename
    media.extract_frame_at_timestamp(src, safe_ts, out_path)

    frame_s3_key = f"frames/{recipe_id}/{filename}"
    image_bytes = out_path.read_bytes()
    return {
        "status": "success",
        "content": [
            {
                "text": (
                    f"Extracted frame at {safe_ts:.2f}s. "
                    f"Use frame_s3_key='{frame_s3_key}' and timestamp_sec={safe_ts:.2f} for this step."
                )
            },
            {
                "image": {
                    "format": "jpeg",
                    "source": {"bytes": image_bytes},
                }
            },
        ],
    }


@tool
def inspect_frame(frame_path: str) -> dict:
    """Inspect an already-extracted cooking checkpoint JPEG frame.

    Args:
        frame_path: Local filesystem path to the extracted JPEG checkpoint image.
    """
    path = Path(frame_path)
    if not path.exists():
        return {"status": "error", "content": [{"text": f"Frame missing at {frame_path}"}]}
    return {
        "status": "success",
        "content": [
            {"text": f"Inspecting frame {path.name} ({path.stat().st_size} bytes)"},
            {"image": {"format": "jpeg", "source": {"bytes": path.read_bytes()}}},
        ],
    }
