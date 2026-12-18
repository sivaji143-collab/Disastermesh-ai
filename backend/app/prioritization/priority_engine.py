import sys
from pathlib import Path
from typing import Dict

AI_MODELS_ROOT = Path(__file__).resolve().parents[3] / "ai-models"
if str(AI_MODELS_ROOT / "priority-engine") not in sys.path:
    sys.path.insert(0, str(AI_MODELS_ROOT / "priority-engine"))

from scorer import score_urgency  # type: ignore


def compute_explainable_priority(extracted_fields: Dict[str, object]) -> Dict[str, object]:
    return score_urgency(extracted_fields)
