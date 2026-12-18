import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const dataDir = path.resolve(process.cwd(), '.data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'disastermesh.sqlite');
export const db = new DatabaseSync(dbPath);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      phone TEXT,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK (role IN ('CITIZEN', 'VOLUNTEER', 'RESCUE_COORDINATOR', 'ADMIN')),
      preferred_language TEXT NOT NULL DEFAULT 'en',
      location_consent INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS volunteers (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      skills_json TEXT NOT NULL DEFAULT '[]',
      availability_status TEXT NOT NULL DEFAULT 'AVAILABLE',
      current_lat REAL,
      current_lng REAL,
      location_quality TEXT NOT NULL DEFAULT 'UNAVAILABLE',
      location_updated_at TEXT,
      completed_tasks_count INTEGER NOT NULL DEFAULT 0,
      is_simulated INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS emergency_reports (
      id TEXT PRIMARY KEY,
      sender_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      sender_device_id TEXT NOT NULL,
      original_language TEXT NOT NULL DEFAULT 'en',
      original_message TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'OTHER',
      people_affected INTEGER,
      injuries_reported TEXT,
      water_level_indicator TEXT,
      structural_danger INTEGER NOT NULL DEFAULT 0,
      latitude REAL,
      longitude REAL,
      manual_location TEXT,
      location_quality TEXT NOT NULL DEFAULT 'UNAVAILABLE',
      status TEXT NOT NULL DEFAULT 'SYNCHRONIZED',
      ai_urgency_level TEXT NOT NULL DEFAULT 'MEDIUM',
      ai_urgency_score INTEGER NOT NULL DEFAULT 50,
      ai_explanation TEXT NOT NULL DEFAULT '',
      ai_missing_fields_json TEXT NOT NULL DEFAULT '[]',
      ai_risk_indicators_json TEXT NOT NULL DEFAULT '[]',
      ai_engine_mode TEXT NOT NULL DEFAULT 'RULE_BASED_OFFLINE',
      coordinator_urgency_override TEXT,
      coordinator_override_reason TEXT,
      hop_count INTEGER NOT NULL DEFAULT 0,
      max_hops INTEGER NOT NULL DEFAULT 6,
      ttl_seconds INTEGER NOT NULL DEFAULT 86400,
      expires_at TEXT NOT NULL,
      payload_sha256 TEXT NOT NULL,
      is_simulated INTEGER NOT NULL DEFAULT 0,
      created_offline_at TEXT NOT NULL,
      synced_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS relay_history (
      id TEXT PRIMARY KEY,
      sos_id TEXT NOT NULL REFERENCES emergency_reports(id) ON DELETE CASCADE,
      from_device_id TEXT NOT NULL,
      to_device_id TEXT NOT NULL,
      hop_number INTEGER NOT NULL,
      ack_received INTEGER NOT NULL DEFAULT 0,
      transport_type TEXT NOT NULL DEFAULT 'NEARBY_CONNECTIONS',
      is_simulated INTEGER NOT NULL DEFAULT 0,
      relayed_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS shelters (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      district TEXT NOT NULL,
      address TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      capacity INTEGER NOT NULL,
      occupancy INTEGER NOT NULL DEFAULT 0,
      contact_phone TEXT,
      status TEXT NOT NULL DEFAULT 'OPEN',
      is_simulated INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS resources (
      id TEXT PRIMARY KEY,
      shelter_id TEXT REFERENCES shelters(id) ON DELETE CASCADE,
      resource_type TEXT NOT NULL,
      item_name TEXT NOT NULL,
      quantity INTEGER NOT NULL DEFAULT 0,
      unit TEXT NOT NULL,
      request_status TEXT NOT NULL DEFAULT 'STOCKED',
      is_simulated INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS rescue_tasks (
      id TEXT PRIMARY KEY,
      sos_id TEXT NOT NULL REFERENCES emergency_reports(id) ON DELETE CASCADE,
      volunteer_id TEXT REFERENCES volunteers(id) ON DELETE SET NULL,
      assigned_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      status TEXT NOT NULL DEFAULT 'PENDING_ASSIGNMENT',
      progress_notes TEXT,
      accepted_at TEXT,
      completed_at TEXT,
      is_simulated INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS device_registry (
      device_id TEXT PRIMARY KEY,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      device_model TEXT,
      os_version TEXT,
      app_version TEXT,
      last_seen_at TEXT NOT NULL,
      is_simulated INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id TEXT PRIMARY KEY,
      actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      actor_role TEXT,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT NOT NULL,
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL
    );
  `);

  seedDemoRecordsIfEmpty();
}

export function computePayloadSha256(payload: {
  id: string;
  sender_device_id: string;
  original_message: string;
  created_offline_at: string;
}): string {
  const canonical = `${payload.id}|${payload.sender_device_id}|${payload.original_message}|${payload.created_offline_at}`;
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

export function logAudit(params: {
  actorUserId?: string | null;
  actorRole?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  details?: Record<string, unknown>;
}): void {
  const stmt = db.prepare(`
    INSERT INTO audit_logs (id, actor_user_id, actor_role, action, entity_type, entity_id, details_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  stmt.run(
    crypto.randomUUID(),
    params.actorUserId ?? null,
    params.actorRole ?? 'SYSTEM',
    params.action,
    params.entityType,
    params.entityId,
    JSON.stringify(params.details ?? {}),
    new Date().toISOString()
  );
}

function seedDemoRecordsIfEmpty(): void {
  const shelterCountRow = db.prepare('SELECT COUNT(*) as cnt FROM shelters').get() as { cnt: number };
  if (shelterCountRow.cnt > 0) return;

  const now = new Date().toISOString();
  const insertShelter = db.prepare(`
    INSERT INTO shelters (id, name, district, address, latitude, longitude, capacity, occupancy, contact_phone, status, is_simulated, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);

  const shelters = [
    ['11111111-1111-4111-8111-111111111001', 'Govt High School Relief Camp (DEMO)', 'NTR District', 'MG Road, Vijayawada', 16.5062, 80.6480, 350, 210, '+91-866-000-0101', 'OPEN'],
    ['11111111-1111-4111-8111-111111111002', 'Guntur Polytechnic Shelter Hub (DEMO)', 'Guntur', 'Ring Road, Guntur', 16.3067, 80.4365, 240, 185, '+91-863-000-0102', 'OPEN'],
    ['11111111-1111-4111-8111-111111111003', 'Mangalagiri Community Hall (DEMO)', 'Guntur', 'NH-16 Service Rd, Mangalagiri', 16.4307, 80.5680, 180, 174, '+91-864-000-0103', 'NEAR_CAPACITY'],
  ] as const;

  for (const s of shelters) {
    insertShelter.run(s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7], s[8], s[9], now);
  }

  const insertResource = db.prepare(`
    INSERT INTO resources (id, shelter_id, resource_type, item_name, quantity, unit, request_status, is_simulated, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);

  const resources = [
    ['22222222-2222-4222-8222-222222222001', '11111111-1111-4111-8111-111111111001', 'WATER', 'Potable Water Cans (20L)', 140, 'cans', 'STOCKED'],
    ['22222222-2222-4222-8222-222222222002', '11111111-1111-4111-8111-111111111001', 'MEDICAL', 'First Aid & ORS Trauma Kits', 38, 'kits', 'LOW_STOCK'],
    ['22222222-2222-4222-8222-222222222003', '11111111-1111-4111-8111-111111111002', 'FOOD', 'Ready-to-Eat Dry Ration Packs', 420, 'packs', 'STOCKED'],
    ['22222222-2222-4222-8222-222222222004', '11111111-1111-4111-8111-111111111003', 'POWER', 'Solar Lantern & Battery Banks', 15, 'units', 'REQUESTED'],
  ] as const;

  for (const r of resources) {
    insertResource.run(r[0], r[1], r[2], r[3], r[4], r[5], r[6], now);
  }
}
