-- DisasterMesh AI — Day 1 Initial Database Schema (PostgreSQL + PostGIS)
-- Roles: CITIZEN, VOLUNTEER, RESCUE_COORDINATOR, ADMIN

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "postgis";

CREATE TYPE user_role AS ENUM ('CITIZEN', 'VOLUNTEER', 'RESCUE_COORDINATOR', 'ADMIN');
CREATE TYPE sos_category AS ENUM ('FLOOD', 'MEDICAL', 'TRAPPED', 'FIRE', 'LANDSLIDE', 'SHELTER_NEED', 'FOOD_WATER', 'OTHER');
CREATE TYPE sos_status AS ENUM ('PENDING', 'SENT', 'RECEIVED', 'SYNCHRONIZED', 'ASSIGNED', 'IN_PROGRESS', 'RESOLVED', 'EXPIRED');
CREATE TYPE location_quality AS ENUM ('ACTUAL', 'STALE', 'UNAVAILABLE', 'SIMULATED');
CREATE TYPE urgency_level AS ENUM ('CRITICAL', 'HIGH', 'MEDIUM', 'LOW');

CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    full_name VARCHAR(120) NOT NULL,
    phone_hash VARCHAR(128),
    email VARCHAR(180) UNIQUE,
    password_hash TEXT NOT NULL,
    role user_role NOT NULL DEFAULT 'CITIZEN',
    preferred_language VARCHAR(8) NOT NULL DEFAULT 'en',
    location_consent BOOLEAN NOT NULL DEFAULT FALSE,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS volunteers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    skills TEXT[] NOT NULL DEFAULT '{}',
    availability_status VARCHAR(24) NOT NULL DEFAULT 'AVAILABLE',
    current_lat DOUBLE PRECISION,
    current_lng DOUBLE PRECISION,
    current_geom GEOGRAPHY(POINT, 4326),
    location_quality location_quality NOT NULL DEFAULT 'UNAVAILABLE',
    location_updated_at TIMESTAMPTZ,
    completed_tasks_count INTEGER NOT NULL DEFAULT 0,
    is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS emergency_reports (
    id UUID PRIMARY KEY,
    sender_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    sender_device_id VARCHAR(120) NOT NULL,
    original_language VARCHAR(8) NOT NULL DEFAULT 'en',
    original_message TEXT NOT NULL,
    category sos_category NOT NULL DEFAULT 'OTHER',
    people_affected INTEGER,
    injuries_reported TEXT,
    water_level_indicator VARCHAR(64),
    structural_danger BOOLEAN NOT NULL DEFAULT FALSE,
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    geom GEOGRAPHY(POINT, 4326),
    manual_location TEXT,
    location_quality location_quality NOT NULL DEFAULT 'UNAVAILABLE',
    status sos_status NOT NULL DEFAULT 'SYNCHRONIZED',
    ai_urgency_level urgency_level NOT NULL DEFAULT 'MEDIUM',
    ai_urgency_score INTEGER NOT NULL DEFAULT 50,
    ai_explanation TEXT NOT NULL DEFAULT '',
    ai_missing_fields TEXT[] NOT NULL DEFAULT '{}',
    ai_engine_mode VARCHAR(32) NOT NULL DEFAULT 'RULE_BASED_OFFLINE',
    coordinator_urgency_override urgency_level,
    coordinator_override_reason TEXT,
    hop_count INTEGER NOT NULL DEFAULT 0,
    max_hops INTEGER NOT NULL DEFAULT 6,
    ttl_seconds INTEGER NOT NULL DEFAULT 86400,
    expires_at TIMESTAMPTZ NOT NULL,
    payload_sha256 VARCHAR(64) NOT NULL,
    is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
    created_offline_at TIMESTAMPTZ NOT NULL,
    synced_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS relay_history (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    sos_id UUID NOT NULL REFERENCES emergency_reports(id) ON DELETE CASCADE,
    from_device_id VARCHAR(120) NOT NULL,
    to_device_id VARCHAR(120) NOT NULL,
    hop_number INTEGER NOT NULL,
    ack_received BOOLEAN NOT NULL DEFAULT FALSE,
    transport_type VARCHAR(48) NOT NULL DEFAULT 'NEARBY_CONNECTIONS',
    is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
    relayed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS shelters (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(160) NOT NULL,
    district VARCHAR(120) NOT NULL,
    address TEXT NOT NULL,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    geom GEOGRAPHY(POINT, 4326),
    capacity INTEGER NOT NULL CHECK (capacity >= 0),
    occupancy INTEGER NOT NULL DEFAULT 0 CHECK (occupancy >= 0),
    available_beds INTEGER GENERATED ALWAYS AS (GREATEST(capacity - occupancy, 0)) STORED,
    contact_phone VARCHAR(40),
    status VARCHAR(24) NOT NULL DEFAULT 'OPEN',
    is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS resources (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    shelter_id UUID REFERENCES shelters(id) ON DELETE CASCADE,
    resource_type VARCHAR(48) NOT NULL,
    item_name VARCHAR(120) NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 0,
    unit VARCHAR(32) NOT NULL,
    request_status VARCHAR(32) NOT NULL DEFAULT 'STOCKED',
    is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rescue_tasks (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    sos_id UUID NOT NULL REFERENCES emergency_reports(id) ON DELETE CASCADE,
    volunteer_id UUID REFERENCES volunteers(id) ON DELETE SET NULL,
    assigned_by UUID REFERENCES users(id) ON DELETE SET NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'PENDING_ASSIGNMENT',
    progress_notes TEXT,
    accepted_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    is_simulated BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS device_registry (
    device_id VARCHAR(120) PRIMARY KEY,
    user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    device_model VARCHAR(120),
    os_version VARCHAR(64),
    app_version VARCHAR(32),
    last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    is_simulated BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS audit_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    actor_role user_role,
    action VARCHAR(80) NOT NULL,
    entity_type VARCHAR(64) NOT NULL,
    entity_id VARCHAR(120) NOT NULL,
    details JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reports_status ON emergency_reports(status);
CREATE INDEX IF NOT EXISTS idx_reports_urgency ON emergency_reports(ai_urgency_level);
CREATE INDEX IF NOT EXISTS idx_reports_geom ON emergency_reports USING GIST(geom);
CREATE INDEX IF NOT EXISTS idx_shelters_geom ON shelters USING GIST(geom);
CREATE INDEX IF NOT EXISTS idx_relay_sos_id ON relay_history(sos_id);
CREATE INDEX IF NOT EXISTS idx_audit_entity ON audit_logs(entity_type, entity_id);
