import SQLite from 'react-native-sqlite-storage';

SQLite.enablePromise(true);

let dbInstance: SQLite.SQLiteDatabase | null = null;

export async function getMobileDb(): Promise<SQLite.SQLiteDatabase> {
  if (dbInstance) return dbInstance;
  dbInstance = await SQLite.openDatabase({ name: 'disastermesh_mobile.db', location: 'default' });
  await dbInstance.executeSql(`
    CREATE TABLE IF NOT EXISTS local_sos_reports (
      id TEXT PRIMARY KEY,
      sender_device_id TEXT NOT NULL,
      original_language TEXT NOT NULL,
      original_message TEXT NOT NULL,
      category TEXT NOT NULL,
      latitude REAL,
      longitude REAL,
      manual_location TEXT,
      location_quality TEXT NOT NULL,
      local_status TEXT NOT NULL,
      hop_count INTEGER NOT NULL DEFAULT 0,
      max_hops INTEGER NOT NULL DEFAULT 6,
      ttl_seconds INTEGER NOT NULL DEFAULT 86400,
      expires_at TEXT NOT NULL,
      payload_sha256 TEXT NOT NULL,
      retry_count INTEGER NOT NULL DEFAULT 0,
      created_offline_at TEXT NOT NULL
    );
  `);
  await dbInstance.executeSql(`
    CREATE TABLE IF NOT EXISTS relay_logs (
      id TEXT PRIMARY KEY,
      sos_id TEXT NOT NULL,
      from_device_id TEXT NOT NULL,
      to_device_id TEXT NOT NULL,
      hop_number INTEGER NOT NULL,
      ack_received INTEGER NOT NULL DEFAULT 0,
      relayed_at TEXT NOT NULL
    );
  `);
  await dbInstance.executeSql(`
    CREATE TABLE IF NOT EXISTS local_tasks (
      id TEXT PRIMARY KEY,
      sos_id TEXT NOT NULL,
      status TEXT NOT NULL,
      progress_notes TEXT,
      updated_at TEXT NOT NULL,
      synced INTEGER NOT NULL DEFAULT 0
    );
  `);
  return dbInstance;
}

export async function saveLocalSosRecord(record: {
  id: string;
  senderDeviceId: string;
  originalLanguage: string;
  originalMessage: string;
  category: string;
  latitude: number | null;
  longitude: number | null;
  manualLocation: string | null;
  locationQuality: string;
  localStatus: string;
  hopCount: number;
  maxHops: number;
  ttlSeconds: number;
  expiresAt: string;
  payloadSha256: string;
  createdOfflineAt: string;
}): Promise<void> {
  const db = await getMobileDb();
  await db.executeSql(
    `INSERT OR IGNORE INTO local_sos_reports (
      id, sender_device_id, original_language, original_message, category,
      latitude, longitude, manual_location, location_quality, local_status,
      hop_count, max_hops, ttl_seconds, expires_at, payload_sha256, retry_count, created_offline_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`,
    [
      record.id,
      record.senderDeviceId,
      record.originalLanguage,
      record.originalMessage,
      record.category,
      record.latitude,
      record.longitude,
      record.manualLocation,
      record.locationQuality,
      record.localStatus,
      record.hopCount,
      record.maxHops,
      record.ttlSeconds,
      record.expiresAt,
      record.payloadSha256,
      record.createdOfflineAt,
    ]
  );
}
