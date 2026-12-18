import hashlib
from datetime import datetime, timezone
from typing import Dict, List, Set, Tuple


def compute_sha256(sos_id: str, sender_device_id: str, original_message: str, created_offline_at: str) -> str:
    canonical = f"{sos_id}|{sender_device_id}|{original_message}|{created_offline_at}"
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


def validate_relay_packet(packet: Dict[str, object], seen_ids: Set[str]) -> Tuple[bool, str]:
    sos_id = str(packet.get("id", ""))
    if not sos_id:
        return False, "REJECTED_MISSING_ID"
    if sos_id in seen_ids:
        return False, "DUPLICATE_SUPPRESSED"

    hop_count = int(packet.get("hop_count", 0))
    max_hops = int(packet.get("max_hops", 6))
    if hop_count >= max_hops:
        return False, "REJECTED_MAX_HOPS_EXCEEDED"

    expires_raw = str(packet.get("expires_at", ""))
    if expires_raw:
        expires_dt = datetime.fromisoformat(expires_raw.replace("Z", "+00:00"))
        if datetime.now(timezone.utc) > expires_dt:
            return False, "REJECTED_TTL_EXPIRED"

    expected_sha = compute_sha256(
        sos_id,
        str(packet.get("sender_device_id", "")),
        str(packet.get("original_message", "")),
        str(packet.get("created_offline_at", "")),
    )
    if packet.get("payload_sha256") != expected_sha:
        return False, "REJECTED_INTEGRITY_MISMATCH"

    return True, "ACCEPTED_FOR_FORWARD"


def forward_packet(packet: Dict[str, object], relay_device_id: str) -> Dict[str, object]:
    updated = dict(packet)
    updated["hop_count"] = int(packet.get("hop_count", 0)) + 1
    trail: List[str] = list(packet.get("relay_trail", []))
    trail.append(relay_device_id)
    updated["relay_trail"] = trail
    return updated
