from datetime import datetime
from enum import Enum
from typing import List, Optional
from uuid import UUID
from pydantic import BaseModel, Field


class UserRole(str, Enum):
    CITIZEN = "CITIZEN"
    VOLUNTEER = "VOLUNTEER"
    RESCUE_COORDINATOR = "RESCUE_COORDINATOR"
    ADMIN = "ADMIN"


class EmergencyCategory(str, Enum):
    FLOOD = "FLOOD"
    MEDICAL = "MEDICAL"
    TRAPPED = "TRAPPED"
    FIRE = "FIRE"
    LANDSLIDE = "LANDSLIDE"
    SHELTER_NEED = "SHELTER_NEED"
    FOOD_WATER = "FOOD_WATER"
    OTHER = "OTHER"


class UrgencyLevel(str, Enum):
    CRITICAL = "CRITICAL"
    HIGH = "HIGH"
    MEDIUM = "MEDIUM"
    LOW = "LOW"


class LocationQuality(str, Enum):
    ACTUAL = "ACTUAL"
    STALE = "STALE"
    UNAVAILABLE = "UNAVAILABLE"
    SIMULATED = "SIMULATED"


class SosCreateSchema(BaseModel):
    id: UUID
    sender_device_id: str = Field(..., min_length=3, max_length=120)
    original_language: str = Field(default="en", pattern="^(en|te|hi)$")
    original_message: str = Field(..., min_length=3, max_length=2000)
    category: EmergencyCategory = EmergencyCategory.OTHER
    people_affected: Optional[int] = Field(default=None, ge=1, le=10000)
    latitude: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    manual_location: Optional[str] = Field(default=None, max_length=300)
    location_quality: LocationQuality = LocationQuality.UNAVAILABLE
    hop_count: int = Field(default=0, ge=0, le=12)
    max_hops: int = Field(default=6, ge=1, le=12)
    ttl_seconds: int = Field(default=86400, ge=60, le=604800)
    payload_sha256: str = Field(..., min_length=64, max_length=64)
    is_simulated: bool = False
    created_offline_at: datetime


class PriorityRecommendationSchema(BaseModel):
    urgency_score: int = Field(..., ge=0, le=100)
    urgency_level: UrgencyLevel
    risk_indicators: List[str]
    missing_fields: List[str]
    explanation: str
    human_verification_required: bool = True
    disclaimer: str = (
        "AI-assisted recommendation only. Coordinator verification required before rescue dispatch."
    )
