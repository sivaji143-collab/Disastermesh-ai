import type { OfflineQueueItem } from '../types';

const QUEUE_KEY = 'disastermesh_offline_sos_queue_v1';
const SHELTER_PATCH_KEY = 'disastermesh_offline_shelter_patches_v1';
const DEVICE_ID_KEY = 'disastermesh_device_id_v1';

export function getOrCreateDeviceId(): string {
  const existing = localStorage.getItem(DEVICE_ID_KEY);
  if (existing) return existing;
  const generated = `WEB-${crypto.randomUUID().slice(0, 8).toUpperCase()}`;
  localStorage.setItem(DEVICE_ID_KEY, generated);
  return generated;
}

export async function sha256Canonical(payload: {
  id: string;
  sender_device_id: string;
  original_message: string;
  created_offline_at: string;
}): Promise<string> {
  const text = `${payload.id}|${payload.sender_device_id}|${payload.original_message}|${payload.created_offline_at}`;
  const data = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function loadOfflineSosQueue(): OfflineQueueItem[] {
  try {
    const raw = localStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const items = JSON.parse(raw) as OfflineQueueItem[];
    const now = Date.now();
    return items.map((item) => {
      if (item.local_status !== 'SYNCHRONIZED' && new Date(item.expires_at).getTime() < now) {
        return { ...item, local_status: 'EXPIRED' as const };
      }
      return item;
    });
  } catch {
    return [];
  }
}

export function saveOfflineSosQueue(items: OfflineQueueItem[]): void {
  localStorage.setItem(QUEUE_KEY, JSON.stringify(items));
}

export function enqueueOfflineSos(item: OfflineQueueItem): { added: boolean; items: OfflineQueueItem[] } {
  const current = loadOfflineSosQueue();
  const duplicate = current.some(
    (x) =>
      x.id === item.id ||
      (x.original_message.trim().toLowerCase() === item.original_message.trim().toLowerCase() &&
        Math.abs(new Date(x.created_offline_at).getTime() - new Date(item.created_offline_at).getTime()) < 60000)
  );
  if (duplicate) {
    return { added: false, items: current };
  }
  const updated = [item, ...current];
  saveOfflineSosQueue(updated);
  return { added: true, items: updated };
}

export interface OfflineShelterPatch {
  shelter_id: string;
  occupancy: number;
  updated_at: string;
}

export function loadOfflineShelterPatches(): OfflineShelterPatch[] {
  try {
    const raw = localStorage.getItem(SHELTER_PATCH_KEY);
    return raw ? (JSON.parse(raw) as OfflineShelterPatch[]) : [];
  } catch {
    return [];
  }
}

export function saveOfflineShelterPatch(patch: OfflineShelterPatch): OfflineShelterPatch[] {
  const current = loadOfflineShelterPatches().filter((p) => p.shelter_id !== patch.shelter_id);
  const next = [patch, ...current];
  localStorage.setItem(SHELTER_PATCH_KEY, JSON.stringify(next));
  return next;
}

export function clearSyncedShelterPatches(): void {
  localStorage.removeItem(SHELTER_PATCH_KEY);
}
