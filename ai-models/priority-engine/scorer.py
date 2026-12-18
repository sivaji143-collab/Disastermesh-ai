"""DisasterMesh AI — Explainable Priority Scoring Engine
Outputs transparent risk indicators and enforces human verification notice.
"""

import re
from typing import Dict, List


def score_urgency(extracted: Dict[str, object]) -> Dict[str, object]:
    score = 35
    indicators: List[str] = []
    category = str(extracted.get("category", "OTHER"))
    message = str(extracted.get("original_message", ""))
    injuries = extracted.get("injuries_reported")
    structural = bool(extracted.get("structural_danger", False))
    water_level = extracted.get("water_level_indicator")
    people = extracted.get("people_affected")

    if category in ("TRAPPED", "FIRE"):
        score += 35
        indicators.append(f"High-hazard category: {category}")
    elif category in ("MEDICAL", "FLOOD", "LANDSLIDE"):
        score += 25
        indicators.append(f"Active hazard category: {category}")
    elif category in ("SHELTER_NEED", "FOOD_WATER"):
        score += 12
        indicators.append(f"Sustainment need: {category}")

    if injuries:
        score += 20
        indicators.append(f"Medical/injury terms detected: {injuries}")

    if structural:
        score += 15
        indicators.append("Structural collapse, entrapment, or fire/gas risk mentioned")

    if isinstance(water_level, str) and re.search(r"(neck|roof|terrace|chest|second floor|డాబా|छत)", water_level, re.I | re.U):
        score += 15
        indicators.append(f"Severe water level indicator: {water_level}")

    if isinstance(people, int) and people >= 5:
        score += 10
        indicators.append(f"Multiple people affected ({people})")
    elif isinstance(people, int) and people >= 1:
        score += 5
        indicators.append(f"People count stated ({people})")

    if re.search(r"(elderly|child|baby|infant|pregnant|disabled|వృద్ధులు|పిల్లలు|గర్భిణి|बच्चे|बुजुर्ग|गर्भवती)", message, re.I | re.U):
        score += 12
        indicators.append("Vulnerable individuals mentioned")

    score = max(10, min(100, score))
    level = "CRITICAL" if score >= 80 else "HIGH" if score >= 60 else "MEDIUM" if score >= 40 else "LOW"

    explanation = (
        f"Explainable rule-based triage scored {score}/100 ({level}) from: {'; '.join(indicators)}."
        if indicators
        else f"Baseline triage scored {score}/100 ({level}); minimal specific hazard keywords detected."
    )

    return {
        "urgency_score": score,
        "urgency_level": level,
        "risk_indicators": indicators,
        "missing_fields": extracted.get("missing_fields", []),
        "explanation": explanation,
        "human_verification_required": True,
        "human_review_notice": (
            "AI-assisted urgency suggestion only. Human coordinator review is mandatory before rescue dispatch."
        ),
    }
