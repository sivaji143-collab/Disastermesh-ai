from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import declarative_base

Base = declarative_base()


class UserModel(Base):
    __tablename__ = "users"
    id = Column(String(36), primary_key=True)
    full_name = Column(String(120), nullable=False)
    email = Column(String(180), unique=True, nullable=False)
    password_hash = Column(Text, nullable=False)
    role = Column(String(32), nullable=False, default="CITIZEN")
    preferred_language = Column(String(8), nullable=False, default="en")
    location_consent = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime, nullable=False)


class EmergencyReportModel(Base):
    __tablename__ = "emergency_reports"
    id = Column(String(36), primary_key=True)
    sender_user_id = Column(String(36), ForeignKey("users.id"), nullable=True)
    sender_device_id = Column(String(120), nullable=False)
    original_language = Column(String(8), nullable=False, default="en")
    original_message = Column(Text, nullable=False)
    category = Column(String(32), nullable=False, default="OTHER")
    people_affected = Column(Integer, nullable=True)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    manual_location = Column(Text, nullable=True)
    location_quality = Column(String(24), nullable=False, default="UNAVAILABLE")
    status = Column(String(24), nullable=False, default="SYNCHRONIZED")
    ai_urgency_level = Column(String(16), nullable=False, default="MEDIUM")
    ai_urgency_score = Column(Integer, nullable=False, default=50)
    ai_explanation = Column(Text, nullable=False, default="")
    hop_count = Column(Integer, nullable=False, default=0)
    max_hops = Column(Integer, nullable=False, default=6)
    payload_sha256 = Column(String(64), nullable=False)
    is_simulated = Column(Boolean, nullable=False, default=False)
    created_offline_at = Column(DateTime, nullable=False)
