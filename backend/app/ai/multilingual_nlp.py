import sys
from pathlib import Path

AI_MODELS_ROOT = Path(__file__).resolve().parents[3] / "ai-models"
if str(AI_MODELS_ROOT / "emergency-classifier") not in sys.path:
    sys.path.insert(0, str(AI_MODELS_ROOT / "emergency-classifier"))
if str(AI_MODELS_ROOT / "priority-engine") not in sys.path:
    sys.path.insert(0, str(AI_MODELS_ROOT / "priority-engine"))

from classifier import extract_emergency_fields  # type: ignore
from scorer import score_urgency  # type: ignore


def run_multilingual_triage(message: str, language: str = "en", has_gps: bool = False):
    extracted = extract_emergency_fields(message, language, has_gps)
    priority = score_urgency(extracted)
    return {**extracted, **priority}
