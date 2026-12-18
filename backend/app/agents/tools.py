"""Custom @tool functions for reading transcripts and inspecting extracted frames."""

import json
from pathlib import Path
from strands import tool


@tool
def read_transcript(transcript_path: str) -> str:
    """Read an Amazon Transcribe JSON file and return timestamped transcript text.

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
    items = [
        {
            "word": item["alternatives"][0]["content"],
            "start_time": item.get("start_time"),
            "end_time": item.get("end_time"),
        }
        for item in results.get("items", [])
        if item.get("alternatives")
    ]
    return json.dumps({"transcript": full_text, "word_timestamps": items[:250]})


@tool
def inspect_frame(frame_path: str) -> dict[str, str]:
    """Return metadata for an extracted cooking checkpoint JPEG frame.

    Args:
        frame_path: Local filesystem path to the extracted JPEG checkpoint image.
    """
    path = Path(frame_path)
    if not path.exists():
        return {"status": "missing", "frame_path": frame_path}
    return {
        "status": "available",
        "frame_path": str(path),
        "size_bytes": str(path.stat().st_size),
    }
