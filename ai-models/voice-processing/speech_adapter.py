"""Voice processing adapter interface for optional speech-to-text transcription.
Preserves original spoken transcript and gracefully reports unavailable engine offline.
"""

from typing import Dict, Optional


def normalize_voice_transcript(transcript: Optional[str], language: str = "en") -> Dict[str, object]:
    cleaned = (transcript or "").strip()
    return {
        "supported_languages": ["en", "te", "hi"],
        "language": language if language in ("en", "te", "hi") else "en",
        "transcript": cleaned,
        "has_transcript": len(cleaned) > 0,
        "mode": "CLIENT_SPEECH_OR_OPTIONAL_STT",
    }
