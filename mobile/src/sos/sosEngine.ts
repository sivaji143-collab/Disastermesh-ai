import uuid from 'react-native-uuid';
import { saveLocalSosRecord } from '../offline/sqliteStorage';

export function generateSosUuid(): string {
  return String(uuid.v4());
}

export async function createOfflineSosReport(input: {
  senderDeviceId: string;
  language: 'en' | 'te' | 'hi';
  message: string;
  category: string;
  latitude: number | null;
  longitude: number | null;
  manualLocation: string | null;
  payloadSha256: string;
}) {
  const id = generateSosUuid();
  const createdOfflineAt = new Date().toISOString();
  const ttlSeconds = 86400;
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString();
  const locationQuality = input.latitude !== null && input.longitude !== null ? 'ACTUAL' : 'UNAVAILABLE';

  const record = {
    id,
    senderDeviceId: input.senderDeviceId,
    originalLanguage: input.language,
    originalMessage: input.message.trim(),
    category: input.category,
    latitude: input.latitude,
    longitude: input.longitude,
    manualLocation: input.manualLocation,
    locationQuality,
    localStatus: 'PENDING',
    hopCount: 0,
    maxHops: 6,
    ttlSeconds,
    expiresAt,
    payloadSha256: input.payloadSha256,
    createdOfflineAt,
  };

  await saveLocalSosRecord(record);
  return record;
}
