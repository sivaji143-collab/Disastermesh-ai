import sys
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT / "backend"))
sys.path.insert(0, str(ROOT / "ai-models" / "emergency-classifier"))
sys.path.insert(0, str(ROOT / "ai-models" / "priority-engine"))

from classifier import extract_emergency_fields  # type: ignore
from scorer import score_urgency  # type: ignore
from app.networking.relay_validator import compute_sha256, forward_packet, validate_relay_packet  # type: ignore
from app.resources.shelter_service import compute_available_beds, derive_shelter_status  # type: ignore


class DisasterMeshCoreTests(unittest.TestCase):
    def test_english_sos_extraction_no_hallucination(self):
        msg = "Flood water reached first floor, 5 people trapped near Bridge Road"
        res = extract_emergency_fields(msg, "en", has_gps=False)
        self.assertEqual(res["detected_language"], "en")
        self.assertEqual(res["people_affected"], 5)
        self.assertIn(res["category"], ("FLOOD", "TRAPPED"))
        self.assertIsNone(res["injuries_reported"])
        self.assertIn("Medical or injury status", res["missing_fields"])

    def test_telugu_sos_extraction(self):
        msg = "వరద నీరు డాబా పైకి వచ్చింది, 4 మంది చిక్కుకున్నారు, గాయం అయింది"
        res = extract_emergency_fields(msg, "te", has_gps=True)
        self.assertEqual(res["detected_language"], "te")
        self.assertEqual(res["people_affected"], 4)
        self.assertIsNotNone(res["injuries_reported"])

    def test_hindi_sos_extraction(self):
        msg = "बाढ़ का पानी छत तक है, 6 लोग फंसे हैं और 1 घायल है"
        res = extract_emergency_fields(msg, "hi", has_gps=True)
        self.assertEqual(res["detected_language"], "hi")
        self.assertEqual(res["people_affected"], 6)
        self.assertIsNotNone(res["injuries_reported"])

    def test_explainable_priority_scoring(self):
        extracted = extract_emergency_fields(
            "Roof collapsed, 8 people trapped with bleeding injuries, elderly person inside", "en", True
        )
        scored = score_urgency(extracted)
        self.assertEqual(scored["urgency_level"], "CRITICAL")
        self.assertGreaterEqual(scored["urgency_score"], 80)
        self.assertTrue(scored["human_verification_required"])
        self.assertTrue(len(scored["risk_indicators"]) >= 2)

    def test_relay_dedup_hop_limit_and_ttl(self):
        created = datetime.now(timezone.utc).isoformat()
        expires = (datetime.now(timezone.utc) + timedelta(hours=12)).isoformat()
        sos_id = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
        digest = compute_sha256(sos_id, "DEV-A", "Need rescue boat", created)
        packet = {
            "id": sos_id,
            "sender_device_id": "DEV-A",
            "original_message": "Need rescue boat",
            "created_offline_at": created,
            "expires_at": expires,
            "hop_count": 0,
            "max_hops": 3,
            "payload_sha256": digest,
            "relay_trail": ["DEV-A"],
        }
        seen = set()
        ok, reason = validate_relay_packet(packet, seen)
        self.assertTrue(ok)
        self.assertEqual(reason, "ACCEPTED_FOR_FORWARD")

        seen.add(sos_id)
        ok_dup, reason_dup = validate_relay_packet(packet, seen)
        self.assertFalse(ok_dup)
        self.assertEqual(reason_dup, "DUPLICATE_SUPPRESSED")

        forwarded = forward_packet(packet, "DEV-B")
        self.assertEqual(forwarded["hop_count"], 1)
        self.assertEqual(forwarded["relay_trail"], ["DEV-A", "DEV-B"])

        # Max hops reached
        maxed = dict(packet, hop_count=3)
        ok_hop, reason_hop = validate_relay_packet(maxed, set())
        self.assertFalse(ok_hop)
        self.assertEqual(reason_hop, "REJECTED_MAX_HOPS_EXCEEDED")

    def test_shelter_calculations(self):
        self.assertEqual(compute_available_beds(200, 150), 50)
        self.assertEqual(derive_shelter_status(200, 100), "OPEN")
        self.assertEqual(derive_shelter_status(200, 180), "NEAR_CAPACITY")
        self.assertEqual(derive_shelter_status(200, 200), "FULL")


if __name__ == "__main__":
    unittest.main()
