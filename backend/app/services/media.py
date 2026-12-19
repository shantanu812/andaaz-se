"""FFmpeg helpers for duration probing, audio stripping, and cue-timestamp frame extraction."""

from pathlib import Path
import subprocess


def get_video_duration(video_path: Path) -> float:
    """Return video duration in seconds using ffprobe, or 0.0 if unavailable."""
    cmd = [
        "ffprobe",
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "default=noprint_wrappers=1:nokey=1",
        str(video_path),
    ]
    result = subprocess.run(cmd, check=True, capture_output=True, text=True)
    try:
        return max(0.0, float(result.stdout.strip()))
    except ValueError:
        return 0.0


def extract_frame_at_timestamp(
    video_path: Path,
    timestamp_sec: float,
    output_path: Path,
) -> Path:
    """Extract a single JPEG frame from a video at the specified timestamp."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        "ffmpeg",
        "-y",
        "-ss",
        f"{max(0.0, timestamp_sec):.3f}",
        "-i",
        str(video_path),
        "-frames:v",
        "1",
        "-q:v",
        "2",
        str(output_path),
    ]
    subprocess.run(cmd, check=True, capture_output=True)
    return output_path


def extract_audio_wav(video_path: Path, output_path: Path) -> Path:
    """Strip mono 16kHz WAV audio from a cooking video clip."""
    output_path.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        "ffmpeg",
        "-y",
        "-i",
        str(video_path),
        "-vn",
        "-ac",
        "1",
        "-ar",
        "16000",
        str(output_path),
    ]
    subprocess.run(cmd, check=True, capture_output=True)
    return output_path
