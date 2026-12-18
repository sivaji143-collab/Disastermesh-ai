import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { createApp } from '../../server.ts';
import { computePayloadSha256 } from '../../server/db.ts';

let baseUrl = '';
let server: ReturnType<ReturnType<typeof createApp>['listen']>;

test.before(async () => {
  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as AddressInfo;
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

test('GET /api/health returns ok and sqlite status', async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.status, 'ok');
  assert.equal(data.database, 'sqlite_connected');
});

test('Multilingual AI analysis extracts facts without fabricating missing fields', async () => {
  const res = await fetch(`${baseUrl}/api/ai/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: 'వరద నీరు మొదటి అంతస్తుకు చేరింది, 5 మంది చిక్కుకున్నారు.',
      language: 'te',
      has_gps: false,
      prefer_offline: true,
    }),
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.detected_language, 'te');
  assert.equal(data.people_affected, 5);
  assert.equal(data.injuries_reported, null);
  assert.equal(data.ai_engine_mode, 'RULE_BASED_OFFLINE');
  assert.ok(Array.isArray(data.missing_fields) && data.missing_fields.length >= 1);
});

test('SOS creation, duplicate suppression, hop limit, and integrity verification', async () => {
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const deviceId = 'TEST_DEVICE_ALPHA';
  const msg = 'Test offline flood SOS near canal bridge, 3 people stranded';
  const sha = computePayloadSha256({
    id,
    sender_device_id: deviceId,
    original_message: msg,
    created_offline_at: createdAt,
  });

  // 1. Valid creation
  const res1 = await fetch(`${baseUrl}/api/sos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id,
      sender_device_id: deviceId,
      original_language: 'en',
      original_message: msg,
      created_offline_at: createdAt,
      payload_sha256: sha,
      hop_count: 1,
      max_hops: 6,
      prefer_offline_ai: true,
    }),
  });
  assert.equal(res1.status, 201);
  const body1 = await res1.json();
  assert.equal(body1.status, 'CREATED');

  // 2. Duplicate suppression
  const resDup = await fetch(`${baseUrl}/api/sos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id,
      sender_device_id: deviceId,
      original_language: 'en',
      original_message: msg,
      created_offline_at: createdAt,
      payload_sha256: sha,
      prefer_offline_ai: true,
    }),
  });
  assert.equal(resDup.status, 200);
  const bodyDup = await resDup.json();
  assert.equal(bodyDup.status, 'DUPLICATE_IGNORED');

  // 3. Hop limit enforcement
  const badHopRes = await fetch(`${baseUrl}/api/sos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: crypto.randomUUID(),
      sender_device_id: deviceId,
      original_language: 'en',
      original_message: 'Exceeded hop test',
      hop_count: 7,
      max_hops: 6,
      prefer_offline_ai: true,
    }),
  });
  assert.equal(badHopRes.status, 400);
  const badHop = await badHopRes.json();
  assert.equal(badHop.status, 'REJECTED_HOP_LIMIT');

  // 4. Integrity check failure
  const badShaRes = await fetch(`${baseUrl}/api/sos`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id: crypto.randomUUID(),
      sender_device_id: deviceId,
      original_language: 'en',
      original_message: 'Tampered payload',
      created_offline_at: createdAt,
      payload_sha256: 'f'.repeat(64),
      prefer_offline_ai: true,
    }),
  });
  assert.equal(badShaRes.status, 400);
  const badSha = await badShaRes.json();
  assert.equal(badSha.status, 'REJECTED_INTEGRITY');
});

test('Volunteer registration, simulation toggle, and analytics endpoints work', async () => {
  const email = `vol_${Date.now()}@example.org`;
  const regRes = await fetch(`${baseUrl}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      full_name: 'Kiran Volunteer',
      email,
      password: 'Password123!',
      role: 'VOLUNTEER',
      skills: ['Boat Rescue', 'First Aid'],
      location_consent: false,
    }),
  });
  assert.equal(regRes.status, 201);
  const regBody = await regRes.json();
  assert.ok(regBody.token);
  assert.equal(regBody.user.role, 'VOLUNTEER');

  const simRes = await fetch(`${baseUrl}/api/simulation/flood-scenario`, { method: 'POST' });
  assert.equal(simRes.status, 201);
  const simBody = await simRes.json();
  assert.equal(simBody.created_count, 3);

  const analyticsRes = await fetch(`${baseUrl}/api/analytics`);
  assert.equal(analyticsRes.status, 200);
  const analytics = await analyticsRes.json();
  assert.ok(Array.isArray(analytics.byCategory));

  // Clean up simulated records after test
  const clearRes = await fetch(`${baseUrl}/api/simulation/clear`, { method: 'DELETE' });
  assert.equal(clearRes.status, 200);
});
