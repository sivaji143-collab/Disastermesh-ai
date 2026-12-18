"""DisasterMesh AI — Multilingual Emergency Classifier (English, Telugu, Hindi)
Zero external dependency offline-capable NLP extractor. Never fabricates missing fields.
"""

import re
from typing import Dict, List, Optional, Tuple

CATEGORY_KEYWORDS: Dict[str, List[str]] = {
    "FLOOD": [
        "flood", "water", "rising", "submerged", "river", "dam", "rain", "drowning", "roof",
        "వరద", "నీరు", "నీళ్ళు", "మునిగి", "వర్షం", "డాబా",
        "बाढ़", "पानी", "डूब", "बारिश", "छत", "नदी",
    ],
    "MEDICAL": [
        "injured", "bleeding", "heart", "pregnant", "medicine", "insulin", "oxygen", "unconscious", "hospital",
        "గాయం", "రక్తం", "మందులు", "ఆసుపత్రి", "అపస్మారక", "గర్భిణి",
        "घायल", "खून", "दवा", "अस्पताल", "बेहोश", "गर्भवती",
    ],
    "TRAPPED": [
        "trapped", "stuck", "collapsed", "debris", "stranded",
        "చిక్కుకున్నారు", "చిక్కుకున్నాము", "కూలిపోయింది", "ఇరుక్కున్నాము",
        "फंस", "फंसे", "मलबे", "दबे", "अटके",
    ],
    "FIRE": [
        "fire", "smoke", "burning", "gas leak", "explosion",
        "మంటలు", "అగ్ని", "పొగ", "గ్యాస్",
        "आग", "धुआं", "जल रहा", "गैस",
    ],
    "LANDSLIDE": [
        "landslide", "mudslide", "rockfall", "boulder",
        "కొండచరియలు", "మట్టి",
        "भूस्खलन", "चट्टान",
    ],
    "SHELTER_NEED": [
        "shelter", "evacuate", "homeless", "camp",
        "ఆశ్రయం", "శిబిరం",
        "आश्रय", "शिविर", "शरण",
    ],
    "FOOD_WATER": [
        "food", "hungry", "drinking water", "baby milk", "ration",
        "ఆహారం", "తాగునీరు", "ఆకలి",
        "खाना", "पीने का पानी", "भूख", "राशन",
    ],
}


def detect_language(text: str, hint: str = "en") -> str:
    if re.search(r"[\u0C00-\u0C7F]", text):
        return "te"
    if re.search(r"[\u0900-\u097F]", text):
        return "hi"
    return hint if hint in ("en", "te", "hi") else "en"


def extract_people_count(text: str) -> Optional[int]:
    patterns = [
        r"(\d+)\s*(?:people|persons|members|family|children|kids|adults|elderly|patients)",
        r"(\d+)\s*(?:మంది|వ్యక్తులు|కుటుంబం|పిల్లలు)",
        r"(\d+)\s*(?:लोग|व्यक्ति|परिवार|बच्चे|मरीज)",
    ]
    for pattern in patterns:
        m = re.search(pattern, text, flags=re.IGNORECASE | re.UNICODE)
        if m:
            val = int(m.group(1))
            if 0 < val <= 10000:
                return val
    return None


def extract_location_mention(text: str) -> Optional[str]:
    en_match = re.search(r"(?:near|at|in|sector|ward|village|colony|bridge|road)\s+[A-Za-z0-9\s\-]{3,40}", text, re.I)
    if en_match:
        return en_match.group(0).strip()
    te_match = re.search(r"[^\s,]+\s*(?:దగ్గర|వద్ద|గ్రామం|కాలనీ|రోడ్డు)", text)
    if te_match:
        return te_match.group(0).strip()
    hi_match = re.search(r"[^\s,]+\s*(?:के पास|गांव|कॉलोनी|मोहल्ला|रोड)", text)
    if hi_match:
        return hi_match.group(0).strip()
    return None


def extract_emergency_fields(message: str, language_hint: str = "en", has_gps: bool = False) -> Dict[str, object]:
    normalized = message.lower()
    detected_lang = detect_language(message, language_hint)

    category = "OTHER"
    best_hits = 0
    for cat, words in CATEGORY_KEYWORDS.items():
        hits = sum(1 for w in words if w.lower() in normalized)
        if hits > best_hits:
            best_hits = hits
            category = cat

    people_affected = extract_people_count(message)
    location_text = extract_location_mention(message)
    med_hits = [w for w in CATEGORY_KEYWORDS["MEDICAL"] if w.lower() in normalized]
    injuries = ", ".join(med_hits[:3]) if med_hits else None

    water_match = re.search(
        r"(waist|chest|neck|roof|terrace|second floor|first floor|\d+\s*feet|డాబా|అంతస్తు|छत|गले|कमर|सीने)",
        message,
        flags=re.IGNORECASE | re.UNICODE,
    )
    water_level = water_match.group(0) if water_match else ("Flooding mentioned" if category == "FLOOD" else None)

    structural_danger = bool(
        re.search(r"(collapse|collapsed|crack|trapped|fire|gas|కూలి|మంట|मलबे|गिर|आग)", message, re.I | re.U)
    )

    missing_fields: List[str] = []
    if not has_gps and not location_text:
        missing_fields.append("Precise location / landmark")
    if people_affected is None:
        missing_fields.append("Number of people affected")
    if injuries is None:
        missing_fields.append("Medical or injury status")

    return {
        "original_message": message,
        "detected_language": detected_lang,
        "category": category,
        "people_affected": people_affected,
        "injuries_reported": injuries,
        "water_level_indicator": water_level,
        "structural_danger": structural_danger,
        "extracted_location_text": location_text,
        "missing_fields": missing_fields,
        "engine_mode": "RULE_BASED_OFFLINE",
    }
