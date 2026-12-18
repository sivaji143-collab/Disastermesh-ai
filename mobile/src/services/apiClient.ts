export async function syncQueuedSosBatch(baseUrl: string, items: unknown[]) {
  const response = await fetch(`${baseUrl}/api/sos/sync`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }),
  });
  if (!response.ok) {
    throw new Error(`Sync failed with HTTP ${response.status}`);
  }
  return response.json();
}
