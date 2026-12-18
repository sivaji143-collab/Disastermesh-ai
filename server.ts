import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { createServer as createViteServer } from 'vite';
import { db, initDatabase, computePayloadSha256, logAudit } from './server/db.ts';
import {
  attachOptionalUser,
  hasClaimedAdmin,
  hashPassword,
  requireAuth,
  signSessionToken,
  verifyPassword,
  type AuthenticatedRequest,
  type UserRole,
} from './server/auth.ts';
import { analyzeEmergencyMessage, analyzeRuleBasedOffline, type SupportedLanguage } from './server/aiEngine.ts';

dotenv.config();
initDatabase();

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const VALID_CATEGORIES = new Set([
  'FLOOD',
  'MEDICAL',
  'TRAPPED',
  'FIRE',
  'LANDSLIDE',
  'SHELTER_NEED',
  'FOOD_WATER',
  'OTHER',
]);
const VALID_URGENCIES = new Set(['CRITICAL', 'HIGH', 'MEDIUM', 'LOW']);
const VALID_REPORT_STATUSES = new Set([
  'PENDING',
  'SENT',
  'RECEIVED',
  'SYNCHRONIZED',
  'ASSIGNED',
  'IN_PROGRESS',
  'RESOLVED',
  'EXPIRED',
]);

export function createApp() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '1mb' }));
  app.use(attachOptionalUser);

  // Health Check (Day 1)
  app.get('/api/health', (_req, res) => {
    const counts = {
      reports: (db.prepare('SELECT COUNT(*) as c FROM emergency_reports').get() as { c: number }).c,
      shelters: (db.prepare('SELECT COUNT(*) as c FROM shelters').get() as { c: number }).c,
      volunteers: (db.prepare('SELECT COUNT(*) as c FROM volunteers').get() as { c: number }).c,
      tasks: (db.prepare('SELECT COUNT(*) as c FROM rescue_tasks').get() as { c: number }).c,
    };
    res.json({
      status: 'ok',
      service: 'DisasterMesh AI API',
      database: 'sqlite_connected',
      ai_cloud_configured: Boolean(process.env.GEMINI_API_KEY),
      ai_offline_fallback: 'ready',
      counts,
      timestamp: new Date().toISOString(),
    });
  });

  // Auth & First-Run Admin Bootstrap
  app.get('/api/auth/bootstrap-status', (_req, res) => {
    res.json({
      admin_claimed: hasClaimedAdmin(),
      env_passcode_configured: Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0),
    });
  });

  app.post('/api/auth/bootstrap-admin', (req, res) => {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    const { full_name, email, password, role, passcode } = req.body as {
      full_name?: string;
      email?: string;
      password?: string;
      role?: UserRole;
      passcode?: string;
    };

    if (!full_name || !email || !password || password.length < 8) {
      res.status(400).json({ error: 'Full name, email, and a password of at least 8 characters are required.' });
      return;
    }

    const requestedRole: UserRole = role === 'ADMIN' ? 'ADMIN' : 'RESCUE_COORDINATOR';

    if (envPasscode) {
      if (!passcode) {
        res.status(403).json({ error: 'Admin passcode is required.' });
        return;
      }
      const a = Buffer.from(passcode);
      const b = Buffer.from(envPasscode);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(403).json({ error: 'Invalid admin passcode.' });
        return;
      }
    } else if (hasClaimedAdmin()) {
      res.status(409).json({ error: 'Coordinator/Admin account has already been claimed. Sign in instead.' });
      return;
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(email.trim().toLowerCase());
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO users (id, full_name, email, password_hash, role, preferred_language, location_consent, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'en', 0, 1, ?, ?)`
    ).run(id, full_name.trim(), email.trim().toLowerCase(), hashPassword(password), requestedRole, now, now);

    logAudit({
      actorUserId: id,
      actorRole: requestedRole,
      action: 'BOOTSTRAP_ADMIN_CREATED',
      entityType: 'users',
      entityId: id,
    });

    const token = signSessionToken({ id, role: requestedRole, email: email.trim().toLowerCase() });
    res.status(201).json({
      token,
      user: {
        id,
        full_name: full_name.trim(),
        email: email.trim().toLowerCase(),
        role: requestedRole,
        preferred_language: 'en',
        location_consent: false,
      },
    });
  });

  app.post('/api/auth/register', (req, res) => {
    const { full_name, email, phone, password, role, preferred_language, skills, location_consent } = req.body as {
      full_name?: string;
      email?: string;
      phone?: string;
      password?: string;
      role?: UserRole;
      preferred_language?: string;
      skills?: string[];
      location_consent?: boolean;
    };

    if (!full_name || !email || !password || password.length < 8) {
      res.status(400).json({ error: 'Full name, email, and password (min 8 chars) are required.' });
      return;
    }

    // Only CITIZEN or VOLUNTEER can self-register openly
    const allowedRole: UserRole = role === 'VOLUNTEER' ? 'VOLUNTEER' : 'CITIZEN';
    const normalizedEmail = email.trim().toLowerCase();
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
    if (existing) {
      res.status(409).json({ error: 'Email is already registered.' });
      return;
    }

    const userId = crypto.randomUUID();
    const now = new Date().toISOString();
    const lang = preferred_language === 'te' || preferred_language === 'hi' ? preferred_language : 'en';

    db.prepare(
      `INSERT INTO users (id, full_name, email, phone, password_hash, role, preferred_language, location_consent, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`
    ).run(
      userId,
      full_name.trim(),
      normalizedEmail,
      phone?.trim() || null,
      hashPassword(password),
      allowedRole,
      lang,
      location_consent ? 1 : 0,
      now,
      now
    );

    if (allowedRole === 'VOLUNTEER') {
      const volunteerId = crypto.randomUUID();
      const safeSkills = Array.isArray(skills) ? skills.slice(0, 12).map((s) => String(s).trim()).filter(Boolean) : ['First Aid'];
      db.prepare(
        `INSERT INTO volunteers (id, user_id, skills_json, availability_status, location_quality, is_simulated, created_at)
         VALUES (?, ?, ?, 'AVAILABLE', 'UNAVAILABLE', 0, ?)`
      ).run(volunteerId, userId, JSON.stringify(safeSkills), now);
    }

    logAudit({
      actorUserId: userId,
      actorRole: allowedRole,
      action: 'USER_REGISTERED',
      entityType: 'users',
      entityId: userId,
    });

    const token = signSessionToken({ id: userId, role: allowedRole, email: normalizedEmail });
    res.status(201).json({
      token,
      user: {
        id: userId,
        full_name: full_name.trim(),
        email: normalizedEmail,
        role: allowedRole,
        preferred_language: lang,
        location_consent: Boolean(location_consent),
      },
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body as { email?: string; password?: string };
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const row = db
      .prepare('SELECT id, full_name, email, password_hash, role, preferred_language, location_consent, is_active FROM users WHERE email = ?')
      .get(email.trim().toLowerCase()) as
      | {
          id: string;
          full_name: string;
          email: string;
          password_hash: string;
          role: UserRole;
          preferred_language: string;
          location_consent: number;
          is_active: number;
        }
      | undefined;

    if (!row || !row.is_active || !verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: 'Invalid credentials.' });
      return;
    }

    const token = signSessionToken({ id: row.id, role: row.role, email: row.email });
    logAudit({
      actorUserId: row.id,
      actorRole: row.role,
      action: 'USER_LOGIN',
      entityType: 'users',
      entityId: row.id,
    });

    res.json({
      token,
      user: {
        id: row.id,
        full_name: row.full_name,
        email: row.email,
        role: row.role,
        preferred_language: row.preferred_language,
        location_consent: Boolean(row.location_consent),
      },
    });
  });

  app.get('/api/auth/me', requireAuth(), (req: AuthenticatedRequest, res) => {
    res.json({ user: req.user });
  });

  // Multilingual AI Analysis (Day 7 & 8)
  app.post('/api/ai/analyze', async (req, res) => {
    const { message, language, has_gps, prefer_offline } = req.body as {
      message?: string;
      language?: SupportedLanguage;
      has_gps?: boolean;
      prefer_offline?: boolean;
    };
    if (!message || !message.trim()) {
      res.status(400).json({ error: 'Emergency message text is required for analysis.' });
      return;
    }
    const result = await analyzeEmergencyMessage({
      message: message.trim(),
      languageHint: language,
      hasGpsCoordinates: Boolean(has_gps),
      preferOffline: Boolean(prefer_offline),
    });
    res.json(result);
  });

  // SOS Reports (Days 2, 4, 7, 8, 9)
  app.get('/api/sos', (req: AuthenticatedRequest, res) => {
    const { category, urgency, status, simulated, search, page = '1', limit = '50' } = req.query as Record<string, string>;

    const conditions: string[] = [];
    const params: (string | number)[] = [];

    if (category && VALID_CATEGORIES.has(category)) {
      conditions.push('category = ?');
      params.push(category);
    }
    if (urgency && VALID_URGENCIES.has(urgency)) {
      conditions.push('COALESCE(coordinator_urgency_override, ai_urgency_level) = ?');
      params.push(urgency);
    }
    if (status && VALID_REPORT_STATUSES.has(status)) {
      conditions.push('status = ?');
      params.push(status);
    }
    if (simulated === 'true') {
      conditions.push('is_simulated = 1');
    } else if (simulated === 'false') {
      conditions.push('is_simulated = 0');
    }
    if (search && search.trim()) {
      conditions.push('(original_message LIKE ? OR manual_location LIKE ? OR id LIKE ?)');
      const term = `%${search.trim()}%`;
      params.push(term, term, term);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));
    const offset = (pageNum - 1) * limitNum;

    const totalRow = db
      .prepare(`SELECT COUNT(*) as total FROM emergency_reports ${whereClause}`)
      .get(...params) as { total: number };

    const rows = db
      .prepare(
        `SELECT * FROM emergency_reports ${whereClause}
         ORDER BY
           CASE COALESCE(coordinator_urgency_override, ai_urgency_level)
             WHEN 'CRITICAL' THEN 1
             WHEN 'HIGH' THEN 2
             WHEN 'MEDIUM' THEN 3
             ELSE 4
           END,
           created_offline_at DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, limitNum, offset) as Record<string, unknown>[];

    const isPrivileged = req.user && ['VOLUNTEER', 'RESCUE_COORDINATOR', 'ADMIN'].includes(req.user.role);

    const formatted = rows.map((r) => ({
      ...r,
      sender_device_id: isPrivileged || req.user?.id === r.sender_user_id ? r.sender_device_id : 'REDACTED_PUBLIC',
      structural_danger: Boolean(r.structural_danger),
      is_simulated: Boolean(r.is_simulated),
      ai_missing_fields: JSON.parse(String(r.ai_missing_fields_json || '[]')),
      ai_risk_indicators: JSON.parse(String(r.ai_risk_indicators_json || '[]')),
      effective_urgency: r.coordinator_urgency_override || r.ai_urgency_level,
    }));

    res.json({
      reports: formatted,
      total: totalRow.total,
      page: pageNum,
      limit: limitNum,
    });
  });

  async function ingestSingleSos(raw: Record<string, unknown>, actorUser?: AuthenticatedRequest['user']) {
    const id = typeof raw.id === 'string' && UUID_REGEX.test(raw.id) ? raw.id : crypto.randomUUID();
    const senderDeviceId = typeof raw.sender_device_id === 'string' && raw.sender_device_id.trim()
      ? raw.sender_device_id.trim()
      : 'WEB_BROWSER_DEVICE';
    const originalMessage = typeof raw.original_message === 'string' ? raw.original_message.trim() : '';

    if (!originalMessage) {
      return { status: 'ERROR', id, reason: 'Original message is required.' };
    }

    // Check duplicate SOS ID
    const existing = db.prepare('SELECT id, synced_at FROM emergency_reports WHERE id = ?').get(id) as
      | { id: string; synced_at: string }
      | undefined;
    if (existing) {
      return { status: 'DUPLICATE_IGNORED', id, existing_synced_at: existing.synced_at };
    }

    const createdOfflineAt = typeof raw.created_offline_at === 'string' ? raw.created_offline_at : new Date().toISOString();
    const ttlSeconds = Math.max(60, Math.min(604800, Number(raw.ttl_seconds) || 86400));
    const expiresAt = new Date(new Date(createdOfflineAt).getTime() + ttlSeconds * 1000).toISOString();
    const hopCount = Math.max(0, Number(raw.hop_count) || 0);
    const maxHops = Math.max(1, Math.min(12, Number(raw.max_hops) || 6));

    if (hopCount > maxHops) {
      return { status: 'REJECTED_HOP_LIMIT', id, reason: `Hop count (${hopCount}) exceeds max hops (${maxHops}).` };
    }

    const isExpired = Date.now() > new Date(expiresAt).getTime();
    const expectedSha = computePayloadSha256({
      id,
      sender_device_id: senderDeviceId,
      original_message: originalMessage,
      created_offline_at: createdOfflineAt,
    });
    if (typeof raw.payload_sha256 === 'string' && raw.payload_sha256 !== expectedSha) {
      return { status: 'REJECTED_INTEGRITY', id, reason: 'Payload SHA-256 verification failed.' };
    }

    const lat = typeof raw.latitude === 'number' ? raw.latitude : null;
    const lng = typeof raw.longitude === 'number' ? raw.longitude : null;
    const hasCoords = lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng);
    const lang: SupportedLanguage =
      raw.original_language === 'te' || raw.original_language === 'hi' ? raw.original_language : 'en';

    const ai = raw.prefer_offline_ai
      ? analyzeRuleBasedOffline(originalMessage, lang, hasCoords)
      : await analyzeEmergencyMessage({ message: originalMessage, languageHint: lang, hasGpsCoordinates: hasCoords });

    const requestedCategory = typeof raw.category === 'string' && VALID_CATEGORIES.has(raw.category)
      ? raw.category
      : ai.category;

    const isSimulated = Boolean(raw.is_simulated);
    const locQuality = isSimulated
      ? 'SIMULATED'
      : hasCoords
      ? raw.location_quality === 'STALE'
        ? 'STALE'
        : 'ACTUAL'
      : 'UNAVAILABLE';

    const now = new Date().toISOString();
    const status = isExpired ? 'EXPIRED' : 'SYNCHRONIZED';

    db.prepare(
      `INSERT INTO emergency_reports (
        id, sender_user_id, sender_device_id, original_language, original_message, category,
        people_affected, injuries_reported, water_level_indicator, structural_danger,
        latitude, longitude, manual_location, location_quality, status,
        ai_urgency_level, ai_urgency_score, ai_explanation, ai_missing_fields_json, ai_risk_indicators_json, ai_engine_mode,
        hop_count, max_hops, ttl_seconds, expires_at, payload_sha256, is_simulated, created_offline_at, synced_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      actorUser?.id ?? null,
      senderDeviceId,
      lang,
      originalMessage,
      requestedCategory,
      typeof raw.people_affected === 'number' ? raw.people_affected : ai.people_affected,
      typeof raw.injuries_reported === 'string' ? raw.injuries_reported : ai.injuries_reported,
      typeof raw.water_level_indicator === 'string' ? raw.water_level_indicator : ai.water_level_indicator,
      ai.structural_danger ? 1 : 0,
      hasCoords ? lat : null,
      hasCoords ? lng : null,
      typeof raw.manual_location === 'string' ? raw.manual_location.trim() : ai.extracted_location_text,
      locQuality,
      status,
      ai.urgency_level,
      ai.urgency_score,
      ai.explanation,
      JSON.stringify(ai.missing_fields),
      JSON.stringify(ai.risk_indicators),
      ai.ai_engine_mode,
      hopCount,
      maxHops,
      ttlSeconds,
      expiresAt,
      expectedSha,
      isSimulated ? 1 : 0,
      createdOfflineAt,
      now
    );

    logAudit({
      actorUserId: actorUser?.id ?? null,
      actorRole: actorUser?.role ?? 'CITIZEN',
      action: isSimulated ? 'SIMULATED_SOS_INGESTED' : 'SOS_SYNCHRONIZED',
      entityType: 'emergency_reports',
      entityId: id,
      details: { hop_count: hopCount, ai_urgency_level: ai.urgency_level, ai_engine_mode: ai.ai_engine_mode },
    });

    return { status: 'CREATED', id, ai_urgency_level: ai.urgency_level, ai_urgency_score: ai.urgency_score };
  }

  app.post('/api/sos', async (req: AuthenticatedRequest, res) => {
    const result = await ingestSingleSos(req.body as Record<string, unknown>, req.user);
    if (result.status === 'ERROR' || result.status === 'REJECTED_HOP_LIMIT' || result.status === 'REJECTED_INTEGRITY') {
      res.status(400).json(result);
      return;
    }
    if (result.status === 'DUPLICATE_IGNORED') {
      res.status(200).json(result);
      return;
    }
    const created = db.prepare('SELECT * FROM emergency_reports WHERE id = ?').get(result.id);
    res.status(201).json({ ...result, report: created });
  });

  app.post('/api/sos/sync', async (req: AuthenticatedRequest, res) => {
    const { items } = req.body as { items?: Record<string, unknown>[] };
    if (!Array.isArray(items)) {
      res.status(400).json({ error: 'items array is required.' });
      return;
    }
    const results = [];
    for (const item of items.slice(0, 50)) {
      results.push(await ingestSingleSos(item, req.user));
    }
    res.json({ synced_count: results.filter((r) => r.status === 'CREATED').length, results });
  });

  // Coordinator Priority Override & Status Updates (Days 8 & 9)
  app.patch('/api/sos/:id/priority-override', requireAuth(['RESCUE_COORDINATOR', 'ADMIN']), (req: AuthenticatedRequest, res) => {
    const { id } = req.params;
    const { urgency_level, reason } = req.body as { urgency_level?: string; reason?: string };
    if (!urgency_level || !VALID_URGENCIES.has(urgency_level) || !reason || !reason.trim()) {
      res.status(400).json({ error: 'Valid urgency_level and human override reason are required.' });
      return;
    }
    const existing = db.prepare('SELECT id, ai_urgency_level FROM emergency_reports WHERE id = ?').get(id) as
      | { id: string; ai_urgency_level: string }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Emergency report not found.' });
      return;
    }
    db.prepare('UPDATE emergency_reports SET coordinator_urgency_override = ?, coordinator_override_reason = ? WHERE id = ?').run(
      urgency_level,
      reason.trim(),
      id
    );
    logAudit({
      actorUserId: req.user?.id,
      actorRole: req.user?.role,
      action: 'PRIORITY_OVERRIDE',
      entityType: 'emergency_reports',
      entityId: id,
      details: { previous_ai: existing.ai_urgency_level, override_to: urgency_level, reason: reason.trim() },
    });
    res.json({ ok: true, id, coordinator_urgency_override: urgency_level });
  });

  app.patch('/api/sos/:id/status', requireAuth(['VOLUNTEER', 'RESCUE_COORDINATOR', 'ADMIN']), (req: AuthenticatedRequest, res) => {
    const { id } = req.params;
    const { status } = req.body as { status?: string };
    if (!status || !VALID_REPORT_STATUSES.has(status)) {
      res.status(400).json({ error: 'Invalid report status.' });
      return;
    }
    const existing = db.prepare('SELECT id FROM emergency_reports WHERE id = ?').get(id);
    if (!existing) {
      res.status(404).json({ error: 'Emergency report not found.' });
      return;
    }
    db.prepare('UPDATE emergency_reports SET status = ? WHERE id = ?').run(status, id);
    logAudit({
      actorUserId: req.user?.id,
      actorRole: req.user?.role,
      action: 'REPORT_STATUS_UPDATED',
      entityType: 'emergency_reports',
      entityId: id,
      details: { status },
    });
    res.json({ ok: true, id, status });
  });

  // Volunteers & Consent-Aware Locations (Days 3 & 9)
  app.get('/api/volunteers', (req: AuthenticatedRequest, res) => {
    const isPrivileged = req.user && ['VOLUNTEER', 'RESCUE_COORDINATOR', 'ADMIN'].includes(req.user.role);
    const rows = db
      .prepare(
        `SELECT v.*, u.full_name, u.location_consent, u.preferred_language
         FROM volunteers v
         JOIN users u ON u.id = v.user_id
         ORDER BY v.created_at DESC`
      )
      .all() as Record<string, unknown>[];

    const formatted = rows.map((v) => {
      const consented = Boolean(v.location_consent);
      return {
        id: v.id,
        user_id: v.user_id,
        full_name: isPrivileged ? v.full_name : 'Verified Responder',
        skills: JSON.parse(String(v.skills_json || '[]')),
        availability_status: v.availability_status,
        current_lat: consented && isPrivileged ? v.current_lat : null,
        current_lng: consented && isPrivileged ? v.current_lng : null,
        location_quality: consented ? v.location_quality : 'UNAVAILABLE',
        location_updated_at: consented ? v.location_updated_at : null,
        location_consent: consented,
        completed_tasks_count: v.completed_tasks_count,
        is_simulated: Boolean(v.is_simulated),
      };
    });

    res.json({ volunteers: formatted });
  });

  app.patch('/api/volunteers/availability', requireAuth(['VOLUNTEER', 'RESCUE_COORDINATOR', 'ADMIN']), (req: AuthenticatedRequest, res) => {
    const { availability_status, skills, location_consent, latitude, longitude } = req.body as {
      availability_status?: string;
      skills?: string[];
      location_consent?: boolean;
      latitude?: number | null;
      longitude?: number | null;
    };

    const volunteer = db.prepare('SELECT id FROM volunteers WHERE user_id = ?').get(req.user!.id) as { id: string } | undefined;
    if (!volunteer) {
      res.status(404).json({ error: 'Volunteer profile not found for this user.' });
      return;
    }

    const now = new Date().toISOString();
    if (typeof location_consent === 'boolean') {
      db.prepare('UPDATE users SET location_consent = ?, updated_at = ? WHERE id = ?').run(location_consent ? 1 : 0, now, req.user!.id);
    }

    const hasCoords = typeof latitude === 'number' && typeof longitude === 'number' && location_consent !== false;
    db.prepare(
      `UPDATE volunteers
       SET availability_status = COALESCE(?, availability_status),
           skills_json = COALESCE(?, skills_json),
           current_lat = CASE WHEN ? = 1 THEN ? ELSE current_lat END,
           current_lng = CASE WHEN ? = 1 THEN ? ELSE current_lng END,
           location_quality = CASE WHEN ? = 1 THEN 'ACTUAL' ELSE location_quality END,
           location_updated_at = CASE WHEN ? = 1 THEN ? ELSE location_updated_at END
       WHERE id = ?`
    ).run(
      availability_status || null,
      Array.isArray(skills) ? JSON.stringify(skills) : null,
      hasCoords ? 1 : 0,
      hasCoords ? latitude : null,
      hasCoords ? 1 : 0,
      hasCoords ? longitude : null,
      hasCoords ? 1 : 0,
      hasCoords ? 1 : 0,
      now,
      volunteer.id
    );

    res.json({ ok: true });
  });

  // Rescue Tasks (Days 3 & 9)
  app.get('/api/tasks', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT t.*, r.category, r.original_message, r.manual_location, r.ai_urgency_level, r.coordinator_urgency_override,
                u.full_name as volunteer_name
         FROM rescue_tasks t
         JOIN emergency_reports r ON r.id = t.sos_id
         LEFT JOIN volunteers v ON v.id = t.volunteer_id
         LEFT JOIN users u ON u.id = v.user_id
         ORDER BY t.created_at DESC`
      )
      .all() as Record<string, unknown>[];

    res.json({
      tasks: rows.map((t) => ({
        ...t,
        is_simulated: Boolean(t.is_simulated),
        effective_urgency: t.coordinator_urgency_override || t.ai_urgency_level,
      })),
    });
  });

  app.post('/api/tasks/assign', requireAuth(['RESCUE_COORDINATOR', 'ADMIN']), (req: AuthenticatedRequest, res) => {
    const { sos_id, volunteer_id, notes } = req.body as { sos_id?: string; volunteer_id?: string; notes?: string };
    if (!sos_id) {
      res.status(400).json({ error: 'sos_id is required.' });
      return;
    }
    const report = db.prepare('SELECT id, is_simulated FROM emergency_reports WHERE id = ?').get(sos_id) as
      | { id: string; is_simulated: number }
      | undefined;
    if (!report) {
      res.status(404).json({ error: 'SOS report not found.' });
      return;
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO rescue_tasks (id, sos_id, volunteer_id, assigned_by, status, progress_notes, is_simulated, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'ASSIGNED', ?, ?, ?, ?)`
    ).run(id, sos_id, volunteer_id || null, req.user!.id, notes?.trim() || 'Assigned by Rescue Coordinator', report.is_simulated, now, now);

    db.prepare("UPDATE emergency_reports SET status = 'ASSIGNED' WHERE id = ?").run(sos_id);

    logAudit({
      actorUserId: req.user!.id,
      actorRole: req.user!.role,
      action: 'RESCUE_TASK_ASSIGNED',
      entityType: 'rescue_tasks',
      entityId: id,
      details: { sos_id, volunteer_id: volunteer_id || 'UNASSIGNED_POOL' },
    });

    res.status(201).json({ id, status: 'ASSIGNED' });
  });

  app.patch('/api/tasks/:id', requireAuth(['VOLUNTEER', 'RESCUE_COORDINATOR', 'ADMIN']), (req: AuthenticatedRequest, res) => {
    const { id } = req.params;
    const { status, progress_notes } = req.body as { status?: string; progress_notes?: string };
    const allowed = new Set(['ASSIGNED', 'ACCEPTED', 'REJECTED', 'IN_PROGRESS', 'COMPLETED']);
    if (!status || !allowed.has(status)) {
      res.status(400).json({ error: 'Invalid task status.' });
      return;
    }

    const task = db.prepare('SELECT * FROM rescue_tasks WHERE id = ?').get(id) as
      | { id: string; sos_id: string; volunteer_id: string | null }
      | undefined;
    if (!task) {
      res.status(404).json({ error: 'Task not found.' });
      return;
    }

    const now = new Date().toISOString();
    let volunteerId = task.volunteer_id;
    if (!volunteerId && req.user?.role === 'VOLUNTEER') {
      const vRow = db.prepare('SELECT id FROM volunteers WHERE user_id = ?').get(req.user.id) as { id: string } | undefined;
      volunteerId = vRow?.id || null;
    }

    db.prepare(
      `UPDATE rescue_tasks
       SET status = ?,
           volunteer_id = COALESCE(?, volunteer_id),
           progress_notes = COALESCE(?, progress_notes),
           accepted_at = CASE WHEN ? = 'ACCEPTED' THEN ? ELSE accepted_at END,
           completed_at = CASE WHEN ? = 'COMPLETED' THEN ? ELSE completed_at END,
           updated_at = ?
       WHERE id = ?`
    ).run(status, volunteerId, progress_notes?.trim() || null, status, now, status, now, now, id);

    if (status === 'IN_PROGRESS' || status === 'ACCEPTED') {
      db.prepare("UPDATE emergency_reports SET status = 'IN_PROGRESS' WHERE id = ?").run(task.sos_id);
    } else if (status === 'COMPLETED') {
      db.prepare("UPDATE emergency_reports SET status = 'RESOLVED' WHERE id = ?").run(task.sos_id);
      if (volunteerId) {
        db.prepare('UPDATE volunteers SET completed_tasks_count = completed_tasks_count + 1 WHERE id = ?').run(volunteerId);
      }
    }

    logAudit({
      actorUserId: req.user?.id,
      actorRole: req.user?.role,
      action: `TASK_${status}`,
      entityType: 'rescue_tasks',
      entityId: id,
      details: { progress_notes },
    });

    res.json({ ok: true, id, status });
  });

  // Shelters & Resources (Day 10)
  app.get('/api/shelters', (req, res) => {
    const search = String(req.query.search || '').trim();
    const rows = search
      ? (db
          .prepare('SELECT * FROM shelters WHERE name LIKE ? OR district LIKE ? OR address LIKE ? ORDER BY updated_at DESC')
          .all(`%${search}%`, `%${search}%`, `%${search}%`) as Record<string, unknown>[])
      : (db.prepare('SELECT * FROM shelters ORDER BY updated_at DESC').all() as Record<string, unknown>[]);

    res.json({
      shelters: rows.map((s) => ({
        ...s,
        available_beds: Math.max(0, Number(s.capacity) - Number(s.occupancy)),
        is_simulated: Boolean(s.is_simulated),
      })),
    });
  });

  app.post('/api/shelters', requireAuth(['VOLUNTEER', 'RESCUE_COORDINATOR', 'ADMIN']), (req: AuthenticatedRequest, res) => {
    const { name, district, address, latitude, longitude, capacity, occupancy, contact_phone } = req.body as {
      name?: string;
      district?: string;
      address?: string;
      latitude?: number;
      longitude?: number;
      capacity?: number;
      occupancy?: number;
      contact_phone?: string;
    };
    if (!name || !district || !address || typeof latitude !== 'number' || typeof longitude !== 'number' || typeof capacity !== 'number') {
      res.status(400).json({ error: 'Name, district, address, coordinates, and capacity are required.' });
      return;
    }
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    const occ = Math.max(0, Math.min(capacity, occupancy || 0));
    const status = occ >= capacity ? 'FULL' : occ >= capacity * 0.85 ? 'NEAR_CAPACITY' : 'OPEN';

    db.prepare(
      `INSERT INTO shelters (id, name, district, address, latitude, longitude, capacity, occupancy, contact_phone, status, is_simulated, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
    ).run(id, name.trim(), district.trim(), address.trim(), latitude, longitude, capacity, occ, contact_phone?.trim() || null, status, now);

    logAudit({
      actorUserId: req.user?.id,
      actorRole: req.user?.role,
      action: 'SHELTER_REGISTERED',
      entityType: 'shelters',
      entityId: id,
    });

    res.status(201).json({ id, status });
  });

  app.patch('/api/shelters/:id', requireAuth(['VOLUNTEER', 'RESCUE_COORDINATOR', 'ADMIN']), (req: AuthenticatedRequest, res) => {
    const { id } = req.params;
    const { occupancy, capacity } = req.body as { occupancy?: number; capacity?: number };
    const existing = db.prepare('SELECT capacity, occupancy FROM shelters WHERE id = ?').get(id) as
      | { capacity: number; occupancy: number }
      | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Shelter not found.' });
      return;
    }
    const newCap = typeof capacity === 'number' ? Math.max(1, capacity) : existing.capacity;
    const newOcc = typeof occupancy === 'number' ? Math.max(0, Math.min(newCap, occupancy)) : existing.occupancy;
    const status = newOcc >= newCap ? 'FULL' : newOcc >= newCap * 0.85 ? 'NEAR_CAPACITY' : 'OPEN';
    const now = new Date().toISOString();

    db.prepare('UPDATE shelters SET capacity = ?, occupancy = ?, status = ?, updated_at = ? WHERE id = ?').run(
      newCap,
      newOcc,
      status,
      now,
      id
    );

    logAudit({
      actorUserId: req.user?.id,
      actorRole: req.user?.role,
      action: 'SHELTER_UPDATED',
      entityType: 'shelters',
      entityId: id,
      details: { capacity: newCap, occupancy: newOcc, status },
    });

    res.json({ ok: true, id, capacity: newCap, occupancy: newOcc, available_beds: newCap - newOcc, status });
  });

  app.get('/api/resources', (_req, res) => {
    const rows = db
      .prepare(
        `SELECT r.*, s.name as shelter_name
         FROM resources r
         LEFT JOIN shelters s ON s.id = r.shelter_id
         ORDER BY r.updated_at DESC`
      )
      .all() as Record<string, unknown>[];
    res.json({
      resources: rows.map((r) => ({ ...r, is_simulated: Boolean(r.is_simulated) })),
    });
  });

  app.post('/api/resources', requireAuth(['VOLUNTEER', 'RESCUE_COORDINATOR', 'ADMIN']), (req: AuthenticatedRequest, res) => {
    const { shelter_id, resource_type, item_name, quantity, unit, request_status } = req.body as {
      shelter_id?: string;
      resource_type?: string;
      item_name?: string;
      quantity?: number;
      unit?: string;
      request_status?: string;
    };
    if (!resource_type || !item_name || typeof quantity !== 'number' || !unit) {
      res.status(400).json({ error: 'resource_type, item_name, quantity, and unit are required.' });
      return;
    }
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO resources (id, shelter_id, resource_type, item_name, quantity, unit, request_status, is_simulated, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`
    ).run(id, shelter_id || null, resource_type.trim(), item_name.trim(), Math.max(0, quantity), unit.trim(), request_status || 'STOCKED', now);
    res.status(201).json({ id });
  });

  app.patch('/api/resources/:id', requireAuth(['VOLUNTEER', 'RESCUE_COORDINATOR', 'ADMIN']), (req: AuthenticatedRequest, res) => {
    const { id } = req.params;
    const { quantity, request_status } = req.body as { quantity?: number; request_status?: string };
    const existing = db.prepare('SELECT id FROM resources WHERE id = ?').get(id);
    if (!existing) {
      res.status(404).json({ error: 'Resource not found.' });
      return;
    }
    const now = new Date().toISOString();
    db.prepare(
      `UPDATE resources
       SET quantity = COALESCE(?, quantity),
           request_status = COALESCE(?, request_status),
           updated_at = ?
       WHERE id = ?`
    ).run(typeof quantity === 'number' ? Math.max(0, quantity) : null, request_status || null, now, id);
    res.json({ ok: true, id });
  });

  // Multi-Hop Relay History & Simulation (Days 6 & 11)
  app.get('/api/relay-history', (req, res) => {
    const sosId = req.query.sos_id as string | undefined;
    const rows = sosId
      ? db.prepare('SELECT * FROM relay_history WHERE sos_id = ? ORDER BY hop_number ASC').all(sosId)
      : db.prepare('SELECT * FROM relay_history ORDER BY relayed_at DESC LIMIT 100').all();
    res.json({
      relays: (rows as Record<string, unknown>[]).map((r) => ({
        ...r,
        ack_received: Boolean(r.ack_received),
        is_simulated: Boolean(r.is_simulated),
      })),
    });
  });

  app.post('/api/simulation/flood-scenario', async (req: AuthenticatedRequest, res) => {
    const now = new Date();
    const scenarios = [
      {
        id: crypto.randomUUID(),
        sender_device_id: 'SIM_DEVICE_A_CITIZEN_01',
        original_language: 'te',
        original_message: 'భారీ వరద నీరు మొదటి అంతస్తుకు చేరింది, డాబా పై 6 మంది చిక్కుకున్నారు. కృష్ణ లంక దగ్గర తక్షణ సహాయం కావాలి.',
        latitude: 16.5015,
        longitude: 80.6312,
        manual_location: 'SIMULATED: Krishna Lanka Bund Rd, Vijayawada',
        hop_count: 2,
        max_hops: 6,
        is_simulated: true,
        prefer_offline_ai: true,
        created_offline_at: new Date(now.getTime() - 18 * 60000).toISOString(),
      },
      {
        id: crypto.randomUUID(),
        sender_device_id: 'SIM_DEVICE_D_CITIZEN_02',
        original_language: 'hi',
        original_message: 'बाढ़ का पानी बढ़ रहा है, 4 लोग और 1 घायल बुजुर्ग गांधी नगर के पास फंसे हैं, दवा और नाव की मदद चाहिए।',
        latitude: 16.5190,
        longitude: 80.6540,
        manual_location: 'SIMULATED: Gandhi Nagar Low-Lying Sector',
        hop_count: 3,
        max_hops: 6,
        is_simulated: true,
        prefer_offline_ai: true,
        created_offline_at: new Date(now.getTime() - 9 * 60000).toISOString(),
      },
      {
        id: crypto.randomUUID(),
        sender_device_id: 'SIM_DEVICE_G_CITIZEN_03',
        original_language: 'en',
        original_message: 'Simulated landslide blocked bridge near Undavalli hill road, 3 people need shelter and drinking water.',
        latitude: 16.4944,
        longitude: 80.5844,
        manual_location: 'SIMULATED: Undavalli Hill Road',
        hop_count: 1,
        max_hops: 6,
        is_simulated: true,
        prefer_offline_ai: true,
        created_offline_at: new Date(now.getTime() - 4 * 60000).toISOString(),
      },
    ];

    const createdIds: string[] = [];
    for (const s of scenarios) {
      const result = await ingestSingleSos(s, req.user);
      if (result.status === 'CREATED') {
        createdIds.push(result.id);
        // Record simulated multi-hop relay trace A -> B -> C
        const hops = [
          [s.sender_device_id, 'SIM_RELAY_VOLUNTEER_B', 1],
          ['SIM_RELAY_VOLUNTEER_B', 'SIM_GATEWAY_NODE_C', 2],
        ];
        for (const [fromDev, toDev, hopNum] of hops.slice(0, s.hop_count)) {
          db.prepare(
            `INSERT INTO relay_history (id, sos_id, from_device_id, to_device_id, hop_number, ack_received, transport_type, is_simulated, relayed_at)
             VALUES (?, ?, ?, ?, ?, 1, 'SIMULATED_RELAY_DEMO', 1, ?)`
          ).run(crypto.randomUUID(), result.id, fromDev, toDev, hopNum, now.toISOString());
        }
      }
    }

    res.status(201).json({
      ok: true,
      label: 'SIMULATED FLOOD SCENARIO',
      created_count: createdIds.length,
      created_ids: createdIds,
    });
  });

  app.delete('/api/simulation/clear', (_req, res) => {
    db.prepare('DELETE FROM relay_history WHERE is_simulated = 1').run();
    db.prepare('DELETE FROM rescue_tasks WHERE is_simulated = 1').run();
    db.prepare('DELETE FROM emergency_reports WHERE is_simulated = 1').run();
    res.json({ ok: true, cleared: true });
  });

  app.get('/api/audit-logs', requireAuth(['RESCUE_COORDINATOR', 'ADMIN']), (_req, res) => {
    const rows = db.prepare('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100').all() as Record<string, unknown>[];
    res.json({
      logs: rows.map((l) => ({
        ...l,
        details: JSON.parse(String(l.details_json || '{}')),
      })),
    });
  });

  app.get('/api/analytics', (_req, res) => {
    const byCategory = db
      .prepare('SELECT category, COUNT(*) as count FROM emergency_reports GROUP BY category')
      .all() as { category: string; count: number }[];
    const byUrgency = db
      .prepare('SELECT COALESCE(coordinator_urgency_override, ai_urgency_level) as urgency, COUNT(*) as count FROM emergency_reports GROUP BY urgency')
      .all() as { urgency: string; count: number }[];
    const byStatus = db
      .prepare('SELECT status, COUNT(*) as count FROM emergency_reports GROUP BY status')
      .all() as { status: string; count: number }[];
    const splitRealSim = db
      .prepare('SELECT is_simulated, COUNT(*) as count FROM emergency_reports GROUP BY is_simulated')
      .all() as { is_simulated: number; count: number }[];

    res.json({ byCategory, byUrgency, byStatus, splitRealSim });
  });

  return app;
}

async function startServer() {
  const app = createApp();
  const port = 3000;

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`DisasterMesh AI listening on http://0.0.0.0:${port}`);
  });
}

// Start server only when executed directly (not when imported by unit tests)
if (process.argv[1] && (process.argv[1].endsWith('server.ts') || process.argv[1].endsWith('server.js'))) {
  startServer();
}
