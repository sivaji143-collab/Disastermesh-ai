// server.ts
import express from "express";
import crypto3 from "node:crypto";
import path2 from "node:path";
import dotenv from "dotenv";
import { createServer as createViteServer } from "vite";

// server/db.ts
import { DatabaseSync } from "node:sqlite";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
var dataDir = path.resolve(process.cwd(), ".data");
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}
var dbPath = path.join(dataDir, "disastermesh.sqlite");
var db = new DatabaseSync(dbPath);
db.exec("PRAGMA journal_mode = WAL;");
db.exec("PRAGMA foreign_keys = ON;");
function initDatabase() {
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
function computePayloadSha256(payload) {
  const canonical = `${payload.id}|${payload.sender_device_id}|${payload.original_message}|${payload.created_offline_at}`;
  return crypto.createHash("sha256").update(canonical).digest("hex");
}
function logAudit(params) {
  const stmt = db.prepare(`
    INSERT INTO audit_logs (id, actor_user_id, actor_role, action, entity_type, entity_id, details_json, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  stmt.run(
    crypto.randomUUID(),
    params.actorUserId ?? null,
    params.actorRole ?? "SYSTEM",
    params.action,
    params.entityType,
    params.entityId,
    JSON.stringify(params.details ?? {}),
    (/* @__PURE__ */ new Date()).toISOString()
  );
}
function seedDemoRecordsIfEmpty() {
  const shelterCountRow = db.prepare("SELECT COUNT(*) as cnt FROM shelters").get();
  if (shelterCountRow.cnt > 0) return;
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const insertShelter = db.prepare(`
    INSERT INTO shelters (id, name, district, address, latitude, longitude, capacity, occupancy, contact_phone, status, is_simulated, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);
  const shelters = [
    ["11111111-1111-4111-8111-111111111001", "Govt High School Relief Camp (DEMO)", "NTR District", "MG Road, Vijayawada", 16.5062, 80.648, 350, 210, "+91-866-000-0101", "OPEN"],
    ["11111111-1111-4111-8111-111111111002", "Guntur Polytechnic Shelter Hub (DEMO)", "Guntur", "Ring Road, Guntur", 16.3067, 80.4365, 240, 185, "+91-863-000-0102", "OPEN"],
    ["11111111-1111-4111-8111-111111111003", "Mangalagiri Community Hall (DEMO)", "Guntur", "NH-16 Service Rd, Mangalagiri", 16.4307, 80.568, 180, 174, "+91-864-000-0103", "NEAR_CAPACITY"]
  ];
  for (const s of shelters) {
    insertShelter.run(s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7], s[8], s[9], now);
  }
  const insertResource = db.prepare(`
    INSERT INTO resources (id, shelter_id, resource_type, item_name, quantity, unit, request_status, is_simulated, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);
  const resources = [
    ["22222222-2222-4222-8222-222222222001", "11111111-1111-4111-8111-111111111001", "WATER", "Potable Water Cans (20L)", 140, "cans", "STOCKED"],
    ["22222222-2222-4222-8222-222222222002", "11111111-1111-4111-8111-111111111001", "MEDICAL", "First Aid & ORS Trauma Kits", 38, "kits", "LOW_STOCK"],
    ["22222222-2222-4222-8222-222222222003", "11111111-1111-4111-8111-111111111002", "FOOD", "Ready-to-Eat Dry Ration Packs", 420, "packs", "STOCKED"],
    ["22222222-2222-4222-8222-222222222004", "11111111-1111-4111-8111-111111111003", "POWER", "Solar Lantern & Battery Banks", 15, "units", "REQUESTED"]
  ];
  for (const r of resources) {
    insertResource.run(r[0], r[1], r[2], r[3], r[4], r[5], r[6], now);
  }
}

// server/auth.ts
import crypto2 from "node:crypto";
var SESSION_SECRET = process.env.SESSION_SECRET || crypto2.randomBytes(32).toString("hex");
function hashPassword(password) {
  const salt = crypto2.randomBytes(16).toString("hex");
  const derived = crypto2.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}
function verifyPassword(password, storedHash) {
  const parts = storedHash.split(":");
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, "hex");
  const derivedBuf = crypto2.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto2.timingSafeEqual(keyBuf, derivedBuf);
}
function signSessionToken(user) {
  const payload = {
    sub: user.id,
    role: user.role,
    email: user.email,
    exp: Date.now() + 1e3 * 60 * 60 * 12
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto2.createHmac("sha256", SESSION_SECRET).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}
function verifySessionToken(token) {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto2.createHmac("sha256", SESSION_SECRET).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto2.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }
  try {
    const payload = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
    if (!payload.sub || !payload.exp || Date.now() > payload.exp) {
      return null;
    }
    return { sub: payload.sub, role: payload.role, email: payload.email };
  } catch {
    return null;
  }
}
function attachOptionalUser(req, _res, next) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    const claims = verifySessionToken(token);
    if (claims) {
      const row = db.prepare("SELECT id, full_name, email, role, preferred_language, location_consent FROM users WHERE id = ? AND is_active = 1").get(claims.sub);
      if (row) {
        req.user = {
          id: row.id,
          full_name: row.full_name,
          email: row.email,
          role: row.role,
          preferred_language: row.preferred_language,
          location_consent: Boolean(row.location_consent)
        };
      }
    }
  }
  next();
}
function requireAuth(roles) {
  return (req, res, next) => {
    if (!req.user) {
      res.status(401).json({ error: "Authentication required" });
      return;
    }
    if (roles && !roles.includes(req.user.role)) {
      res.status(403).json({ error: `Role ${req.user.role} is not authorized for this action` });
      return;
    }
    next();
  };
}
function hasClaimedAdmin() {
  const row = db.prepare("SELECT COUNT(*) as cnt FROM users WHERE role IN ('ADMIN', 'RESCUE_COORDINATOR') AND is_active = 1").get();
  return row.cnt > 0;
}

// server/aiEngine.ts
import { GoogleGenAI } from "@google/genai";
var HUMAN_NOTICE = "AI-assisted priority suggestion only. Human coordinator verification is required before dispatching rescue teams. Never replaces emergency services (112).";
var CATEGORY_KEYWORDS = {
  FLOOD: [
    "flood",
    "water",
    "rising",
    "submerged",
    "river",
    "dam",
    "rain",
    "drowning",
    "roof",
    "\u0C35\u0C30\u0C26",
    "\u0C28\u0C40\u0C30\u0C41",
    "\u0C28\u0C40\u0C33\u0C4D\u0C33\u0C41",
    "\u0C2E\u0C41\u0C28\u0C3F\u0C17\u0C3F",
    "\u0C35\u0C30\u0C4D\u0C37\u0C02",
    "\u0C21\u0C3E\u0C2C\u0C3E",
    "\u092C\u093E\u0922\u093C",
    "\u092A\u093E\u0928\u0940",
    "\u0921\u0942\u092C",
    "\u092C\u093E\u0930\u093F\u0936",
    "\u091B\u0924",
    "\u0928\u0926\u0940"
  ],
  MEDICAL: [
    "injured",
    "bleeding",
    "heart",
    "pregnant",
    "medicine",
    "insulin",
    "oxygen",
    "unconscious",
    "hospital",
    "doctor",
    "ambulance",
    "sick",
    "fever",
    "\u0C17\u0C3E\u0C2F\u0C02",
    "\u0C30\u0C15\u0C4D\u0C24\u0C02",
    "\u0C2E\u0C02\u0C26\u0C41\u0C32\u0C41",
    "\u0C06\u0C38\u0C41\u0C2A\u0C24\u0C4D\u0C30\u0C3F",
    "\u0C35\u0C48\u0C26\u0C4D\u0C2F",
    "\u0C05\u0C2A\u0C38\u0C4D\u0C2E\u0C3E\u0C30\u0C15",
    "\u0C17\u0C30\u0C4D\u0C2D\u0C3F\u0C23\u0C3F",
    "\u0C36\u0C4D\u0C35\u0C3E\u0C38",
    "\u0918\u093E\u092F\u0932",
    "\u0916\u0942\u0928",
    "\u0926\u0935\u093E",
    "\u0905\u0938\u094D\u092A\u0924\u093E\u0932",
    "\u092C\u0947\u0939\u094B\u0936",
    "\u0938\u093E\u0902\u0938",
    "\u0917\u0930\u094D\u092D\u0935\u0924\u0940",
    "\u092C\u0940\u092E\u093E\u0930"
  ],
  TRAPPED: [
    "trapped",
    "stuck",
    "collapsed",
    "debris",
    "under",
    "cannot get out",
    "stranded",
    "locked",
    "\u0C1A\u0C3F\u0C15\u0C4D\u0C15\u0C41\u0C15\u0C41\u0C28\u0C4D\u0C28\u0C3E\u0C30\u0C41",
    "\u0C1A\u0C3F\u0C15\u0C4D\u0C15\u0C41\u0C15\u0C41\u0C28\u0C4D\u0C28\u0C3E\u0C2E\u0C41",
    "\u0C15\u0C42\u0C32\u0C3F\u0C2A\u0C4B\u0C2F\u0C3F\u0C02\u0C26\u0C3F",
    "\u0C07\u0C30\u0C41\u0C15\u0C4D\u0C15\u0C41\u0C28\u0C4D\u0C28\u0C3E\u0C2E\u0C41",
    "\u0C2C\u0C2F\u0C1F\u0C15\u0C41",
    "\u092B\u0902\u0938",
    "\u092B\u0902\u0938\u0947",
    "\u092E\u0932\u092C\u0947",
    "\u0926\u092C\u0947",
    "\u0928\u093F\u0915\u0932 \u0928\u0939\u0940\u0902",
    "\u0905\u091F\u0915\u0947"
  ],
  FIRE: [
    "fire",
    "smoke",
    "burning",
    "gas leak",
    "explosion",
    "flame",
    "\u0C2E\u0C02\u0C1F\u0C32\u0C41",
    "\u0C05\u0C17\u0C4D\u0C28\u0C3F",
    "\u0C2A\u0C4A\u0C17",
    "\u0C17\u0C4D\u0C2F\u0C3E\u0C38\u0C4D",
    "\u0C15\u0C3E\u0C32\u0C3F\u0C2A\u0C4B\u0C24\u0C4B\u0C02\u0C26\u0C3F",
    "\u0906\u0917",
    "\u0927\u0941\u0906\u0902",
    "\u091C\u0932 \u0930\u0939\u093E",
    "\u0917\u0948\u0938",
    "\u0935\u093F\u0938\u094D\u092B\u094B\u091F"
  ],
  LANDSLIDE: [
    "landslide",
    "mudslide",
    "hill",
    "rockfall",
    "boulder",
    "mud",
    "\u0C15\u0C4A\u0C02\u0C21\u0C1A\u0C30\u0C3F\u0C2F\u0C32\u0C41",
    "\u0C2E\u0C1F\u0C4D\u0C1F\u0C3F",
    "\u0C15\u0C4A\u0C02\u0C21",
    "\u092D\u0942\u0938\u094D\u0916\u0932\u0928",
    "\u092E\u093F\u091F\u094D\u091F\u0940",
    "\u092A\u0939\u093E\u0921\u093C",
    "\u091A\u091F\u094D\u091F\u093E\u0928"
  ],
  SHELTER_NEED: [
    "shelter",
    "evacuate",
    "homeless",
    "camp",
    "tent",
    "safe place",
    "\u0C06\u0C36\u0C4D\u0C30\u0C2F\u0C02",
    "\u0C36\u0C3F\u0C2C\u0C3F\u0C30\u0C02",
    "\u0C38\u0C41\u0C30\u0C15\u0C4D\u0C37\u0C3F\u0C24",
    "\u0C07\u0C32\u0C4D\u0C32\u0C41 \u0C32\u0C47\u0C26\u0C41",
    "\u0906\u0936\u094D\u0930\u092F",
    "\u0936\u093F\u0935\u093F\u0930",
    "\u0936\u0930\u0923",
    "\u0938\u0941\u0930\u0915\u094D\u0937\u093F\u0924 \u091C\u0917\u0939"
  ],
  FOOD_WATER: [
    "food",
    "hungry",
    "drinking water",
    "thirst",
    "baby milk",
    "ration",
    "starving",
    "\u0C06\u0C39\u0C3E\u0C30\u0C02",
    "\u0C24\u0C3E\u0C17\u0C41\u0C28\u0C40\u0C30\u0C41",
    "\u0C06\u0C15\u0C32\u0C3F",
    "\u0C2A\u0C3E\u0C32\u0C41",
    "\u0C24\u0C3F\u0C02\u0C21\u0C3F",
    "\u0916\u093E\u0928\u093E",
    "\u092A\u0940\u0928\u0947 \u0915\u093E \u092A\u093E\u0928\u0940",
    "\u092D\u0942\u0916",
    "\u0926\u0942\u0927",
    "\u0930\u093E\u0936\u0928"
  ],
  OTHER: []
};
function detectLanguage(text, hint) {
  if (/[\u0C00-\u0C7F]/.test(text)) return "te";
  if (/[\u0900-\u097F]/.test(text)) return "hi";
  return hint || "en";
}
function extractPeopleCount(text) {
  const patterns = [
    /(\d+)\s*(?:people|persons|members|family|children|kids|adults|elderly|patients|men|women|victims)/i,
    /(\d+)\s*(?:మంది|వ్యక్తులు|కుటుంబం|పిల్లలు)/u,
    /(\d+)\s*(?:लोग|व्यक्ति|परिवार|बच्चे|मरीज)/u
  ];
  for (const re of patterns) {
    const match = text.match(re);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n > 0 && n <= 1e4) return n;
    }
  }
  return null;
}
function extractLocationMention(text) {
  const enMatch = text.match(/(?:near|at|in|sector|ward|village|colony|bridge|road|nagar)\s+([A-Za-z0-9\s\-]{3,40})/i);
  if (enMatch) return enMatch[0].trim();
  const teMatch = text.match(/([^\s,]+)\s*(?:దగ్గర|వద్ద|గ్రామం|కాలనీ|రోడ్డు)/u);
  if (teMatch) return teMatch[0].trim();
  const hiMatch = text.match(/([^\s,]+)\s*(?:के पास|गांव|कॉलोनी|मोहल्ला|रोड)/u);
  if (hiMatch) return hiMatch[0].trim();
  return null;
}
function analyzeRuleBasedOffline(message, languageHint = "en", hasGpsCoordinates = false) {
  const normalized = message.toLowerCase();
  const detectedLang = detectLanguage(message, languageHint);
  let category = "OTHER";
  let bestMatches = 0;
  for (const [cat, terms] of Object.entries(CATEGORY_KEYWORDS)) {
    if (cat === "OTHER") continue;
    let count = 0;
    for (const term of terms) {
      if (normalized.includes(term.toLowerCase())) count++;
    }
    if (count > bestMatches) {
      bestMatches = count;
      category = cat;
    }
  }
  const peopleAffected = extractPeopleCount(message);
  const extractedLocation = extractLocationMention(message);
  const medicalTerms = CATEGORY_KEYWORDS.MEDICAL.filter((t) => normalized.includes(t.toLowerCase()));
  const injuriesReported = medicalTerms.length > 0 ? medicalTerms.slice(0, 3).join(", ") : null;
  let waterLevel = null;
  if (/(waist|chest|neck|roof|terrace|2nd floor|second floor|first floor|5 feet|6 feet|deep|మొదటి అంతస్తు|డాబా|కమర్|ఛాతీ|छत|गले|कमर|सीने)/iu.test(message)) {
    const m = message.match(/(waist|chest|neck|roof|terrace|2nd floor|second floor|first floor|\d+\s*feet|డాబా|అంతస్తు|छत|गले|कमर|सीने)/iu);
    waterLevel = m ? m[0] : "Elevated water reported";
  } else if (category === "FLOOD") {
    waterLevel = "Flooding mentioned (exact depth not stated)";
  }
  const structuralDanger = /(collapse|collapsed|crack|falling|trapped|fire|gas|కూలి|మంట|मलबे|गिर|आग)/iu.test(message);
  let score = 35;
  const riskIndicators = [];
  if (category === "TRAPPED" || category === "FIRE") {
    score += 35;
    riskIndicators.push(`High-hazard category: ${category}`);
  } else if (category === "MEDICAL" || category === "FLOOD" || category === "LANDSLIDE") {
    score += 25;
    riskIndicators.push(`Active hazard category: ${category}`);
  } else if (category === "SHELTER_NEED" || category === "FOOD_WATER") {
    score += 12;
    riskIndicators.push(`Sustainment need: ${category}`);
  }
  if (injuriesReported) {
    score += 20;
    riskIndicators.push(`Medical/injury terms detected: ${injuriesReported}`);
  }
  if (structuralDanger) {
    score += 15;
    riskIndicators.push("Structural collapse, entrapment, or fire/gas risk mentioned");
  }
  if (waterLevel && /(neck|roof|terrace|chest|second floor|డాబా|छत)/iu.test(waterLevel)) {
    score += 15;
    riskIndicators.push(`Severe water level indicator: ${waterLevel}`);
  }
  if (peopleAffected && peopleAffected >= 5) {
    score += 10;
    riskIndicators.push(`Multiple people affected (${peopleAffected})`);
  } else if (peopleAffected && peopleAffected >= 1) {
    score += 5;
    riskIndicators.push(`People affected count stated (${peopleAffected})`);
  }
  if (/(elderly|child|baby|infant|pregnant|disabled|వృద్ధులు|పిల్లలు|గర్భిణి|बच्चे|बुजुर्ग|गर्भवती)/iu.test(message)) {
    score += 12;
    riskIndicators.push("Vulnerable individuals mentioned (children/elderly/pregnant)");
  }
  score = Math.min(100, Math.max(10, score));
  const urgencyLevel = score >= 80 ? "CRITICAL" : score >= 60 ? "HIGH" : score >= 40 ? "MEDIUM" : "LOW";
  const missingFields = [];
  if (!hasGpsCoordinates && !extractedLocation) missingFields.push("Precise location / landmark");
  if (peopleAffected === null) missingFields.push("Number of people affected");
  if (!injuriesReported) missingFields.push("Medical or injury status");
  const explanation = riskIndicators.length > 0 ? `Rule-based offline triage scored ${score}/100 (${urgencyLevel}) based on: ${riskIndicators.join("; ")}.` : `Baseline triage scored ${score}/100 (${urgencyLevel}); limited specific hazard keywords detected in original message.`;
  return {
    original_message: message,
    detected_language: detectedLang,
    category,
    people_affected: peopleAffected,
    injuries_reported: injuriesReported,
    water_level_indicator: waterLevel,
    structural_danger: structuralDanger,
    extracted_location_text: extractedLocation,
    urgency_score: score,
    urgency_level: urgencyLevel,
    risk_indicators: riskIndicators,
    missing_fields: missingFields,
    explanation,
    ai_engine_mode: "RULE_BASED_OFFLINE",
    human_review_notice: HUMAN_NOTICE
  };
}
async function analyzeEmergencyMessage(params) {
  const baseline = analyzeRuleBasedOffline(
    params.message,
    params.languageHint ?? "en",
    Boolean(params.hasGpsCoordinates)
  );
  if (params.preferOffline || !process.env.GEMINI_API_KEY) {
    return baseline;
  }
  try {
    const ai = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { "User-Agent": "aistudio-build" } }
    });
    const interactionPromise = ai.interactions.create({
      model: "gemini-4-hydrogen",
      store: false,
      system_instruction: "You are an emergency triage extraction engine for English, Telugu, and Hindi SOS messages. Extract ONLY facts explicitly stated in the user message. NEVER invent or guess missing people counts, injuries, or GPS coordinates. If a field is not explicitly mentioned, return null for it and list it in missing_fields. Provide a transparent, explainable urgency score (0-100) and concise risk_indicators.",
      input: `Language hint: ${params.languageHint ?? "en"}. Has GPS coordinates: ${Boolean(params.hasGpsCoordinates)}. Message: """${params.message}"""`,
      response_format: {
        type: "text",
        mime_type: "application/json",
        schema: {
          type: "object",
          properties: {
            detected_language: { type: "string", enum: ["en", "te", "hi"] },
            category: {
              type: "string",
              enum: ["FLOOD", "MEDICAL", "TRAPPED", "FIRE", "LANDSLIDE", "SHELTER_NEED", "FOOD_WATER", "OTHER"]
            },
            people_affected: { type: ["integer", "null"] },
            injuries_reported: { type: ["string", "null"] },
            water_level_indicator: { type: ["string", "null"] },
            structural_danger: { type: "boolean" },
            extracted_location_text: { type: ["string", "null"] },
            urgency_score: { type: "integer" },
            urgency_level: { type: "string", enum: ["CRITICAL", "HIGH", "MEDIUM", "LOW"] },
            risk_indicators: { type: "array", items: { type: "string" } },
            missing_fields: { type: "array", items: { type: "string" } },
            explanation: { type: "string" }
          },
          required: [
            "detected_language",
            "category",
            "structural_danger",
            "urgency_score",
            "urgency_level",
            "risk_indicators",
            "missing_fields",
            "explanation"
          ]
        }
      }
    });
    const timeoutPromise = new Promise(
      (_, reject) => setTimeout(() => reject(new Error("Gemini cloud AI timeout")), 5e3)
    );
    const interaction = await Promise.race([interactionPromise, timeoutPromise]);
    const parsed = JSON.parse(interaction.output_text || "{}");
    const score = Math.min(100, Math.max(10, Number(parsed.urgency_score ?? baseline.urgency_score)));
    return {
      original_message: params.message,
      detected_language: parsed.detected_language || baseline.detected_language,
      category: parsed.category || baseline.category,
      people_affected: parsed.people_affected ?? baseline.people_affected,
      injuries_reported: parsed.injuries_reported ?? null,
      water_level_indicator: parsed.water_level_indicator ?? null,
      structural_danger: Boolean(parsed.structural_danger ?? baseline.structural_danger),
      extracted_location_text: parsed.extracted_location_text ?? baseline.extracted_location_text,
      urgency_score: score,
      urgency_level: parsed.urgency_level || baseline.urgency_level,
      risk_indicators: Array.isArray(parsed.risk_indicators) ? parsed.risk_indicators : baseline.risk_indicators,
      missing_fields: Array.isArray(parsed.missing_fields) ? parsed.missing_fields : baseline.missing_fields,
      explanation: parsed.explanation || baseline.explanation,
      ai_engine_mode: "GEMINI_CLOUD_ASSISTED",
      human_review_notice: HUMAN_NOTICE
    };
  } catch {
    return baseline;
  }
}

// server.ts
dotenv.config();
initDatabase();
var UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
var VALID_CATEGORIES = /* @__PURE__ */ new Set([
  "FLOOD",
  "MEDICAL",
  "TRAPPED",
  "FIRE",
  "LANDSLIDE",
  "SHELTER_NEED",
  "FOOD_WATER",
  "OTHER"
]);
var VALID_URGENCIES = /* @__PURE__ */ new Set(["CRITICAL", "HIGH", "MEDIUM", "LOW"]);
var VALID_REPORT_STATUSES = /* @__PURE__ */ new Set([
  "PENDING",
  "SENT",
  "RECEIVED",
  "SYNCHRONIZED",
  "ASSIGNED",
  "IN_PROGRESS",
  "RESOLVED",
  "EXPIRED"
]);
function createApp() {
  const app = express();
  app.set("trust proxy", true);
  app.use(express.json({ limit: "1mb" }));
  app.use(attachOptionalUser);
  app.get("/api/health", (_req, res) => {
    const counts = {
      reports: db.prepare("SELECT COUNT(*) as c FROM emergency_reports").get().c,
      shelters: db.prepare("SELECT COUNT(*) as c FROM shelters").get().c,
      volunteers: db.prepare("SELECT COUNT(*) as c FROM volunteers").get().c,
      tasks: db.prepare("SELECT COUNT(*) as c FROM rescue_tasks").get().c
    };
    res.json({
      status: "ok",
      service: "DisasterMesh AI API",
      database: "sqlite_connected",
      ai_cloud_configured: Boolean(process.env.GEMINI_API_KEY),
      ai_offline_fallback: "ready",
      counts,
      timestamp: (/* @__PURE__ */ new Date()).toISOString()
    });
  });
  app.get("/api/auth/bootstrap-status", (_req, res) => {
    res.json({
      admin_claimed: hasClaimedAdmin(),
      env_passcode_configured: Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0)
    });
  });
  app.post("/api/auth/bootstrap-admin", (req, res) => {
    const envPasscode = process.env.ADMIN_PASSCODE?.trim();
    const { full_name, email, password, role, passcode } = req.body;
    if (!full_name || !email || !password || password.length < 8) {
      res.status(400).json({ error: "Full name, email, and a password of at least 8 characters are required." });
      return;
    }
    const requestedRole = role === "ADMIN" ? "ADMIN" : "RESCUE_COORDINATOR";
    if (envPasscode) {
      if (!passcode) {
        res.status(403).json({ error: "Admin passcode is required." });
        return;
      }
      const a = Buffer.from(passcode);
      const b = Buffer.from(envPasscode);
      if (a.length !== b.length || !crypto3.timingSafeEqual(a, b)) {
        res.status(403).json({ error: "Invalid admin passcode." });
        return;
      }
    } else if (hasClaimedAdmin()) {
      res.status(409).json({ error: "Coordinator/Admin account has already been claimed. Sign in instead." });
      return;
    }
    const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email.trim().toLowerCase());
    if (existing) {
      res.status(409).json({ error: "An account with this email already exists." });
      return;
    }
    const id = crypto3.randomUUID();
    const now = (/* @__PURE__ */ new Date()).toISOString();
    db.prepare(
      `INSERT INTO users (id, full_name, email, password_hash, role, preferred_language, location_consent, is_active, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'en', 0, 1, ?, ?)`
    ).run(id, full_name.trim(), email.trim().toLowerCase(), hashPassword(password), requestedRole, now, now);
    logAudit({
      actorUserId: id,
      actorRole: requestedRole,
      action: "BOOTSTRAP_ADMIN_CREATED",
      entityType: "users",
      entityId: id
    });
    const token = signSessionToken({ id, role: requestedRole, email: email.trim().toLowerCase() });
    res.status(201).json({
      token,
      user: {
        id,
        full_name: full_name.trim(),
        email: email.trim().toLowerCase(),
        role: requestedRole,
        preferred_language: "en",
        location_consent: false
      }
    });
  });
  app.post("/api/auth/register", (req, res) => {
    const { full_name, email, phone, password, role, preferred_language, skills, location_consent } = req.body;
    if (!full_name || !email || !password || password.length < 8) {
      res.status(400).json({ error: "Full name, email, and password (min 8 chars) are required." });
      return;
    }
    const allowedRole = role === "VOLUNTEER" ? "VOLUNTEER" : "CITIZEN";
    const normalizedEmail = email.trim().toLowerCase();
    const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(normalizedEmail);
    if (existing) {
      res.status(409).json({ error: "Email is already registered." });
      return;
    }
    const userId = crypto3.randomUUID();
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const lang = preferred_language === "te" || preferred_language === "hi" ? preferred_language : "en";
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
    if (allowedRole === "VOLUNTEER") {
      const volunteerId = crypto3.randomUUID();
      const safeSkills = Array.isArray(skills) ? skills.slice(0, 12).map((s) => String(s).trim()).filter(Boolean) : ["First Aid"];
      db.prepare(
        `INSERT INTO volunteers (id, user_id, skills_json, availability_status, location_quality, is_simulated, created_at)
         VALUES (?, ?, ?, 'AVAILABLE', 'UNAVAILABLE', 0, ?)`
      ).run(volunteerId, userId, JSON.stringify(safeSkills), now);
    }
    logAudit({
      actorUserId: userId,
      actorRole: allowedRole,
      action: "USER_REGISTERED",
      entityType: "users",
      entityId: userId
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
        location_consent: Boolean(location_consent)
      }
    });
  });
  app.post("/api/auth/login", (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) {
      res.status(400).json({ error: "Email and password are required." });
      return;
    }
    const row = db.prepare("SELECT id, full_name, email, password_hash, role, preferred_language, location_consent, is_active FROM users WHERE email = ?").get(email.trim().toLowerCase());
    if (!row || !row.is_active || !verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: "Invalid credentials." });
      return;
    }
    const token = signSessionToken({ id: row.id, role: row.role, email: row.email });
    logAudit({
      actorUserId: row.id,
      actorRole: row.role,
      action: "USER_LOGIN",
      entityType: "users",
      entityId: row.id
    });
    res.json({
      token,
      user: {
        id: row.id,
        full_name: row.full_name,
        email: row.email,
        role: row.role,
        preferred_language: row.preferred_language,
        location_consent: Boolean(row.location_consent)
      }
    });
  });
  app.get("/api/auth/me", requireAuth(), (req, res) => {
    res.json({ user: req.user });
  });
  app.post("/api/ai/analyze", async (req, res) => {
    const { message, language, has_gps, prefer_offline } = req.body;
    if (!message || !message.trim()) {
      res.status(400).json({ error: "Emergency message text is required for analysis." });
      return;
    }
    const result = await analyzeEmergencyMessage({
      message: message.trim(),
      languageHint: language,
      hasGpsCoordinates: Boolean(has_gps),
      preferOffline: Boolean(prefer_offline)
    });
    res.json(result);
  });
  app.get("/api/sos", (req, res) => {
    const { category, urgency, status, simulated, search, page = "1", limit = "50" } = req.query;
    const conditions = [];
    const params = [];
    if (category && VALID_CATEGORIES.has(category)) {
      conditions.push("category = ?");
      params.push(category);
    }
    if (urgency && VALID_URGENCIES.has(urgency)) {
      conditions.push("COALESCE(coordinator_urgency_override, ai_urgency_level) = ?");
      params.push(urgency);
    }
    if (status && VALID_REPORT_STATUSES.has(status)) {
      conditions.push("status = ?");
      params.push(status);
    }
    if (simulated === "true") {
      conditions.push("is_simulated = 1");
    } else if (simulated === "false") {
      conditions.push("is_simulated = 0");
    }
    if (search && search.trim()) {
      conditions.push("(original_message LIKE ? OR manual_location LIKE ? OR id LIKE ?)");
      const term = `%${search.trim()}%`;
      params.push(term, term, term);
    }
    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));
    const offset = (pageNum - 1) * limitNum;
    const totalRow = db.prepare(`SELECT COUNT(*) as total FROM emergency_reports ${whereClause}`).get(...params);
    const rows = db.prepare(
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
    ).all(...params, limitNum, offset);
    const isPrivileged = req.user && ["VOLUNTEER", "RESCUE_COORDINATOR", "ADMIN"].includes(req.user.role);
    const formatted = rows.map((r) => ({
      ...r,
      sender_device_id: isPrivileged || req.user?.id === r.sender_user_id ? r.sender_device_id : "REDACTED_PUBLIC",
      structural_danger: Boolean(r.structural_danger),
      is_simulated: Boolean(r.is_simulated),
      ai_missing_fields: JSON.parse(String(r.ai_missing_fields_json || "[]")),
      ai_risk_indicators: JSON.parse(String(r.ai_risk_indicators_json || "[]")),
      effective_urgency: r.coordinator_urgency_override || r.ai_urgency_level
    }));
    res.json({
      reports: formatted,
      total: totalRow.total,
      page: pageNum,
      limit: limitNum
    });
  });
  async function ingestSingleSos(raw, actorUser) {
    const id = typeof raw.id === "string" && UUID_REGEX.test(raw.id) ? raw.id : crypto3.randomUUID();
    const senderDeviceId = typeof raw.sender_device_id === "string" && raw.sender_device_id.trim() ? raw.sender_device_id.trim() : "WEB_BROWSER_DEVICE";
    const originalMessage = typeof raw.original_message === "string" ? raw.original_message.trim() : "";
    if (!originalMessage) {
      return { status: "ERROR", id, reason: "Original message is required." };
    }
    const existing = db.prepare("SELECT id, synced_at FROM emergency_reports WHERE id = ?").get(id);
    if (existing) {
      return { status: "DUPLICATE_IGNORED", id, existing_synced_at: existing.synced_at };
    }
    const createdOfflineAt = typeof raw.created_offline_at === "string" ? raw.created_offline_at : (/* @__PURE__ */ new Date()).toISOString();
    const ttlSeconds = Math.max(60, Math.min(604800, Number(raw.ttl_seconds) || 86400));
    const expiresAt = new Date(new Date(createdOfflineAt).getTime() + ttlSeconds * 1e3).toISOString();
    const hopCount = Math.max(0, Number(raw.hop_count) || 0);
    const maxHops = Math.max(1, Math.min(12, Number(raw.max_hops) || 6));
    if (hopCount > maxHops) {
      return { status: "REJECTED_HOP_LIMIT", id, reason: `Hop count (${hopCount}) exceeds max hops (${maxHops}).` };
    }
    const isExpired = Date.now() > new Date(expiresAt).getTime();
    const expectedSha = computePayloadSha256({
      id,
      sender_device_id: senderDeviceId,
      original_message: originalMessage,
      created_offline_at: createdOfflineAt
    });
    if (typeof raw.payload_sha256 === "string" && raw.payload_sha256 !== expectedSha) {
      return { status: "REJECTED_INTEGRITY", id, reason: "Payload SHA-256 verification failed." };
    }
    const lat = typeof raw.latitude === "number" ? raw.latitude : null;
    const lng = typeof raw.longitude === "number" ? raw.longitude : null;
    const hasCoords = lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng);
    const lang = raw.original_language === "te" || raw.original_language === "hi" ? raw.original_language : "en";
    const ai = raw.prefer_offline_ai ? analyzeRuleBasedOffline(originalMessage, lang, hasCoords) : await analyzeEmergencyMessage({ message: originalMessage, languageHint: lang, hasGpsCoordinates: hasCoords });
    const requestedCategory = typeof raw.category === "string" && VALID_CATEGORIES.has(raw.category) ? raw.category : ai.category;
    const isSimulated = Boolean(raw.is_simulated);
    const locQuality = isSimulated ? "SIMULATED" : hasCoords ? raw.location_quality === "STALE" ? "STALE" : "ACTUAL" : "UNAVAILABLE";
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const status = isExpired ? "EXPIRED" : "SYNCHRONIZED";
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
      typeof raw.people_affected === "number" ? raw.people_affected : ai.people_affected,
      typeof raw.injuries_reported === "string" ? raw.injuries_reported : ai.injuries_reported,
      typeof raw.water_level_indicator === "string" ? raw.water_level_indicator : ai.water_level_indicator,
      ai.structural_danger ? 1 : 0,
      hasCoords ? lat : null,
      hasCoords ? lng : null,
      typeof raw.manual_location === "string" ? raw.manual_location.trim() : ai.extracted_location_text,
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
      actorRole: actorUser?.role ?? "CITIZEN",
      action: isSimulated ? "SIMULATED_SOS_INGESTED" : "SOS_SYNCHRONIZED",
      entityType: "emergency_reports",
      entityId: id,
      details: { hop_count: hopCount, ai_urgency_level: ai.urgency_level, ai_engine_mode: ai.ai_engine_mode }
    });
    return { status: "CREATED", id, ai_urgency_level: ai.urgency_level, ai_urgency_score: ai.urgency_score };
  }
  app.post("/api/sos", async (req, res) => {
    const result = await ingestSingleSos(req.body, req.user);
    if (result.status === "ERROR" || result.status === "REJECTED_HOP_LIMIT" || result.status === "REJECTED_INTEGRITY") {
      res.status(400).json(result);
      return;
    }
    if (result.status === "DUPLICATE_IGNORED") {
      res.status(200).json(result);
      return;
    }
    const created = db.prepare("SELECT * FROM emergency_reports WHERE id = ?").get(result.id);
    res.status(201).json({ ...result, report: created });
  });
  app.post("/api/sos/sync", async (req, res) => {
    const { items } = req.body;
    if (!Array.isArray(items)) {
      res.status(400).json({ error: "items array is required." });
      return;
    }
    const results = [];
    for (const item of items.slice(0, 50)) {
      results.push(await ingestSingleSos(item, req.user));
    }
    res.json({ synced_count: results.filter((r) => r.status === "CREATED").length, results });
  });
  app.patch("/api/sos/:id/priority-override", requireAuth(["RESCUE_COORDINATOR", "ADMIN"]), (req, res) => {
    const { id } = req.params;
    const { urgency_level, reason } = req.body;
    if (!urgency_level || !VALID_URGENCIES.has(urgency_level) || !reason || !reason.trim()) {
      res.status(400).json({ error: "Valid urgency_level and human override reason are required." });
      return;
    }
    const existing = db.prepare("SELECT id, ai_urgency_level FROM emergency_reports WHERE id = ?").get(id);
    if (!existing) {
      res.status(404).json({ error: "Emergency report not found." });
      return;
    }
    db.prepare("UPDATE emergency_reports SET coordinator_urgency_override = ?, coordinator_override_reason = ? WHERE id = ?").run(
      urgency_level,
      reason.trim(),
      id
    );
    logAudit({
      actorUserId: req.user?.id,
      actorRole: req.user?.role,
      action: "PRIORITY_OVERRIDE",
      entityType: "emergency_reports",
      entityId: id,
      details: { previous_ai: existing.ai_urgency_level, override_to: urgency_level, reason: reason.trim() }
    });
    res.json({ ok: true, id, coordinator_urgency_override: urgency_level });
  });
  app.patch("/api/sos/:id/status", requireAuth(["VOLUNTEER", "RESCUE_COORDINATOR", "ADMIN"]), (req, res) => {
    const { id } = req.params;
    const { status } = req.body;
    if (!status || !VALID_REPORT_STATUSES.has(status)) {
      res.status(400).json({ error: "Invalid report status." });
      return;
    }
    const existing = db.prepare("SELECT id FROM emergency_reports WHERE id = ?").get(id);
    if (!existing) {
      res.status(404).json({ error: "Emergency report not found." });
      return;
    }
    db.prepare("UPDATE emergency_reports SET status = ? WHERE id = ?").run(status, id);
    logAudit({
      actorUserId: req.user?.id,
      actorRole: req.user?.role,
      action: "REPORT_STATUS_UPDATED",
      entityType: "emergency_reports",
      entityId: id,
      details: { status }
    });
    res.json({ ok: true, id, status });
  });
  app.get("/api/volunteers", (req, res) => {
    const isPrivileged = req.user && ["VOLUNTEER", "RESCUE_COORDINATOR", "ADMIN"].includes(req.user.role);
    const rows = db.prepare(
      `SELECT v.*, u.full_name, u.location_consent, u.preferred_language
         FROM volunteers v
         JOIN users u ON u.id = v.user_id
         ORDER BY v.created_at DESC`
    ).all();
    const formatted = rows.map((v) => {
      const consented = Boolean(v.location_consent);
      return {
        id: v.id,
        user_id: v.user_id,
        full_name: isPrivileged ? v.full_name : "Verified Responder",
        skills: JSON.parse(String(v.skills_json || "[]")),
        availability_status: v.availability_status,
        current_lat: consented && isPrivileged ? v.current_lat : null,
        current_lng: consented && isPrivileged ? v.current_lng : null,
        location_quality: consented ? v.location_quality : "UNAVAILABLE",
        location_updated_at: consented ? v.location_updated_at : null,
        location_consent: consented,
        completed_tasks_count: v.completed_tasks_count,
        is_simulated: Boolean(v.is_simulated)
      };
    });
    res.json({ volunteers: formatted });
  });
  app.patch("/api/volunteers/availability", requireAuth(["VOLUNTEER", "RESCUE_COORDINATOR", "ADMIN"]), (req, res) => {
    const { availability_status, skills, location_consent, latitude, longitude } = req.body;
    const volunteer = db.prepare("SELECT id FROM volunteers WHERE user_id = ?").get(req.user.id);
    if (!volunteer) {
      res.status(404).json({ error: "Volunteer profile not found for this user." });
      return;
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    if (typeof location_consent === "boolean") {
      db.prepare("UPDATE users SET location_consent = ?, updated_at = ? WHERE id = ?").run(location_consent ? 1 : 0, now, req.user.id);
    }
    const hasCoords = typeof latitude === "number" && typeof longitude === "number" && location_consent !== false;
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
  app.get("/api/tasks", (_req, res) => {
    const rows = db.prepare(
      `SELECT t.*, r.category, r.original_message, r.manual_location, r.ai_urgency_level, r.coordinator_urgency_override,
                u.full_name as volunteer_name
         FROM rescue_tasks t
         JOIN emergency_reports r ON r.id = t.sos_id
         LEFT JOIN volunteers v ON v.id = t.volunteer_id
         LEFT JOIN users u ON u.id = v.user_id
         ORDER BY t.created_at DESC`
    ).all();
    res.json({
      tasks: rows.map((t) => ({
        ...t,
        is_simulated: Boolean(t.is_simulated),
        effective_urgency: t.coordinator_urgency_override || t.ai_urgency_level
      }))
    });
  });
  app.post("/api/tasks/assign", requireAuth(["RESCUE_COORDINATOR", "ADMIN"]), (req, res) => {
    const { sos_id, volunteer_id, notes } = req.body;
    if (!sos_id) {
      res.status(400).json({ error: "sos_id is required." });
      return;
    }
    const report = db.prepare("SELECT id, is_simulated FROM emergency_reports WHERE id = ?").get(sos_id);
    if (!report) {
      res.status(404).json({ error: "SOS report not found." });
      return;
    }
    const id = crypto3.randomUUID();
    const now = (/* @__PURE__ */ new Date()).toISOString();
    db.prepare(
      `INSERT INTO rescue_tasks (id, sos_id, volunteer_id, assigned_by, status, progress_notes, is_simulated, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'ASSIGNED', ?, ?, ?, ?)`
    ).run(id, sos_id, volunteer_id || null, req.user.id, notes?.trim() || "Assigned by Rescue Coordinator", report.is_simulated, now, now);
    db.prepare("UPDATE emergency_reports SET status = 'ASSIGNED' WHERE id = ?").run(sos_id);
    logAudit({
      actorUserId: req.user.id,
      actorRole: req.user.role,
      action: "RESCUE_TASK_ASSIGNED",
      entityType: "rescue_tasks",
      entityId: id,
      details: { sos_id, volunteer_id: volunteer_id || "UNASSIGNED_POOL" }
    });
    res.status(201).json({ id, status: "ASSIGNED" });
  });
  app.patch("/api/tasks/:id", requireAuth(["VOLUNTEER", "RESCUE_COORDINATOR", "ADMIN"]), (req, res) => {
    const { id } = req.params;
    const { status, progress_notes } = req.body;
    const allowed = /* @__PURE__ */ new Set(["ASSIGNED", "ACCEPTED", "REJECTED", "IN_PROGRESS", "COMPLETED"]);
    if (!status || !allowed.has(status)) {
      res.status(400).json({ error: "Invalid task status." });
      return;
    }
    const task = db.prepare("SELECT * FROM rescue_tasks WHERE id = ?").get(id);
    if (!task) {
      res.status(404).json({ error: "Task not found." });
      return;
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    let volunteerId = task.volunteer_id;
    if (!volunteerId && req.user?.role === "VOLUNTEER") {
      const vRow = db.prepare("SELECT id FROM volunteers WHERE user_id = ?").get(req.user.id);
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
    if (status === "IN_PROGRESS" || status === "ACCEPTED") {
      db.prepare("UPDATE emergency_reports SET status = 'IN_PROGRESS' WHERE id = ?").run(task.sos_id);
    } else if (status === "COMPLETED") {
      db.prepare("UPDATE emergency_reports SET status = 'RESOLVED' WHERE id = ?").run(task.sos_id);
      if (volunteerId) {
        db.prepare("UPDATE volunteers SET completed_tasks_count = completed_tasks_count + 1 WHERE id = ?").run(volunteerId);
      }
    }
    logAudit({
      actorUserId: req.user?.id,
      actorRole: req.user?.role,
      action: `TASK_${status}`,
      entityType: "rescue_tasks",
      entityId: id,
      details: { progress_notes }
    });
    res.json({ ok: true, id, status });
  });
  app.get("/api/shelters", (req, res) => {
    const search = String(req.query.search || "").trim();
    const rows = search ? db.prepare("SELECT * FROM shelters WHERE name LIKE ? OR district LIKE ? OR address LIKE ? ORDER BY updated_at DESC").all(`%${search}%`, `%${search}%`, `%${search}%`) : db.prepare("SELECT * FROM shelters ORDER BY updated_at DESC").all();
    res.json({
      shelters: rows.map((s) => ({
        ...s,
        available_beds: Math.max(0, Number(s.capacity) - Number(s.occupancy)),
        is_simulated: Boolean(s.is_simulated)
      }))
    });
  });
  app.post("/api/shelters", requireAuth(["VOLUNTEER", "RESCUE_COORDINATOR", "ADMIN"]), (req, res) => {
    const { name, district, address, latitude, longitude, capacity, occupancy, contact_phone } = req.body;
    if (!name || !district || !address || typeof latitude !== "number" || typeof longitude !== "number" || typeof capacity !== "number") {
      res.status(400).json({ error: "Name, district, address, coordinates, and capacity are required." });
      return;
    }
    const id = crypto3.randomUUID();
    const now = (/* @__PURE__ */ new Date()).toISOString();
    const occ = Math.max(0, Math.min(capacity, occupancy || 0));
    const status = occ >= capacity ? "FULL" : occ >= capacity * 0.85 ? "NEAR_CAPACITY" : "OPEN";
    db.prepare(
      `INSERT INTO shelters (id, name, district, address, latitude, longitude, capacity, occupancy, contact_phone, status, is_simulated, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)`
    ).run(id, name.trim(), district.trim(), address.trim(), latitude, longitude, capacity, occ, contact_phone?.trim() || null, status, now);
    logAudit({
      actorUserId: req.user?.id,
      actorRole: req.user?.role,
      action: "SHELTER_REGISTERED",
      entityType: "shelters",
      entityId: id
    });
    res.status(201).json({ id, status });
  });
  app.patch("/api/shelters/:id", requireAuth(["VOLUNTEER", "RESCUE_COORDINATOR", "ADMIN"]), (req, res) => {
    const { id } = req.params;
    const { occupancy, capacity } = req.body;
    const existing = db.prepare("SELECT capacity, occupancy FROM shelters WHERE id = ?").get(id);
    if (!existing) {
      res.status(404).json({ error: "Shelter not found." });
      return;
    }
    const newCap = typeof capacity === "number" ? Math.max(1, capacity) : existing.capacity;
    const newOcc = typeof occupancy === "number" ? Math.max(0, Math.min(newCap, occupancy)) : existing.occupancy;
    const status = newOcc >= newCap ? "FULL" : newOcc >= newCap * 0.85 ? "NEAR_CAPACITY" : "OPEN";
    const now = (/* @__PURE__ */ new Date()).toISOString();
    db.prepare("UPDATE shelters SET capacity = ?, occupancy = ?, status = ?, updated_at = ? WHERE id = ?").run(
      newCap,
      newOcc,
      status,
      now,
      id
    );
    logAudit({
      actorUserId: req.user?.id,
      actorRole: req.user?.role,
      action: "SHELTER_UPDATED",
      entityType: "shelters",
      entityId: id,
      details: { capacity: newCap, occupancy: newOcc, status }
    });
    res.json({ ok: true, id, capacity: newCap, occupancy: newOcc, available_beds: newCap - newOcc, status });
  });
  app.get("/api/resources", (_req, res) => {
    const rows = db.prepare(
      `SELECT r.*, s.name as shelter_name
         FROM resources r
         LEFT JOIN shelters s ON s.id = r.shelter_id
         ORDER BY r.updated_at DESC`
    ).all();
    res.json({
      resources: rows.map((r) => ({ ...r, is_simulated: Boolean(r.is_simulated) }))
    });
  });
  app.post("/api/resources", requireAuth(["VOLUNTEER", "RESCUE_COORDINATOR", "ADMIN"]), (req, res) => {
    const { shelter_id, resource_type, item_name, quantity, unit, request_status } = req.body;
    if (!resource_type || !item_name || typeof quantity !== "number" || !unit) {
      res.status(400).json({ error: "resource_type, item_name, quantity, and unit are required." });
      return;
    }
    const id = crypto3.randomUUID();
    const now = (/* @__PURE__ */ new Date()).toISOString();
    db.prepare(
      `INSERT INTO resources (id, shelter_id, resource_type, item_name, quantity, unit, request_status, is_simulated, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`
    ).run(id, shelter_id || null, resource_type.trim(), item_name.trim(), Math.max(0, quantity), unit.trim(), request_status || "STOCKED", now);
    res.status(201).json({ id });
  });
  app.patch("/api/resources/:id", requireAuth(["VOLUNTEER", "RESCUE_COORDINATOR", "ADMIN"]), (req, res) => {
    const { id } = req.params;
    const { quantity, request_status } = req.body;
    const existing = db.prepare("SELECT id FROM resources WHERE id = ?").get(id);
    if (!existing) {
      res.status(404).json({ error: "Resource not found." });
      return;
    }
    const now = (/* @__PURE__ */ new Date()).toISOString();
    db.prepare(
      `UPDATE resources
       SET quantity = COALESCE(?, quantity),
           request_status = COALESCE(?, request_status),
           updated_at = ?
       WHERE id = ?`
    ).run(typeof quantity === "number" ? Math.max(0, quantity) : null, request_status || null, now, id);
    res.json({ ok: true, id });
  });
  app.get("/api/relay-history", (req, res) => {
    const sosId = req.query.sos_id;
    const rows = sosId ? db.prepare("SELECT * FROM relay_history WHERE sos_id = ? ORDER BY hop_number ASC").all(sosId) : db.prepare("SELECT * FROM relay_history ORDER BY relayed_at DESC LIMIT 100").all();
    res.json({
      relays: rows.map((r) => ({
        ...r,
        ack_received: Boolean(r.ack_received),
        is_simulated: Boolean(r.is_simulated)
      }))
    });
  });
  app.post("/api/simulation/flood-scenario", async (req, res) => {
    const now = /* @__PURE__ */ new Date();
    const scenarios = [
      {
        id: crypto3.randomUUID(),
        sender_device_id: "SIM_DEVICE_A_CITIZEN_01",
        original_language: "te",
        original_message: "\u0C2D\u0C3E\u0C30\u0C40 \u0C35\u0C30\u0C26 \u0C28\u0C40\u0C30\u0C41 \u0C2E\u0C4A\u0C26\u0C1F\u0C3F \u0C05\u0C02\u0C24\u0C38\u0C4D\u0C24\u0C41\u0C15\u0C41 \u0C1A\u0C47\u0C30\u0C3F\u0C02\u0C26\u0C3F, \u0C21\u0C3E\u0C2C\u0C3E \u0C2A\u0C48 6 \u0C2E\u0C02\u0C26\u0C3F \u0C1A\u0C3F\u0C15\u0C4D\u0C15\u0C41\u0C15\u0C41\u0C28\u0C4D\u0C28\u0C3E\u0C30\u0C41. \u0C15\u0C43\u0C37\u0C4D\u0C23 \u0C32\u0C02\u0C15 \u0C26\u0C17\u0C4D\u0C17\u0C30 \u0C24\u0C15\u0C4D\u0C37\u0C23 \u0C38\u0C39\u0C3E\u0C2F\u0C02 \u0C15\u0C3E\u0C35\u0C3E\u0C32\u0C3F.",
        latitude: 16.5015,
        longitude: 80.6312,
        manual_location: "SIMULATED: Krishna Lanka Bund Rd, Vijayawada",
        hop_count: 2,
        max_hops: 6,
        is_simulated: true,
        prefer_offline_ai: true,
        created_offline_at: new Date(now.getTime() - 18 * 6e4).toISOString()
      },
      {
        id: crypto3.randomUUID(),
        sender_device_id: "SIM_DEVICE_D_CITIZEN_02",
        original_language: "hi",
        original_message: "\u092C\u093E\u0922\u093C \u0915\u093E \u092A\u093E\u0928\u0940 \u092C\u0922\u093C \u0930\u0939\u093E \u0939\u0948, 4 \u0932\u094B\u0917 \u0914\u0930 1 \u0918\u093E\u092F\u0932 \u092C\u0941\u091C\u0941\u0930\u094D\u0917 \u0917\u093E\u0902\u0927\u0940 \u0928\u0917\u0930 \u0915\u0947 \u092A\u093E\u0938 \u092B\u0902\u0938\u0947 \u0939\u0948\u0902, \u0926\u0935\u093E \u0914\u0930 \u0928\u093E\u0935 \u0915\u0940 \u092E\u0926\u0926 \u091A\u093E\u0939\u093F\u090F\u0964",
        latitude: 16.519,
        longitude: 80.654,
        manual_location: "SIMULATED: Gandhi Nagar Low-Lying Sector",
        hop_count: 3,
        max_hops: 6,
        is_simulated: true,
        prefer_offline_ai: true,
        created_offline_at: new Date(now.getTime() - 9 * 6e4).toISOString()
      },
      {
        id: crypto3.randomUUID(),
        sender_device_id: "SIM_DEVICE_G_CITIZEN_03",
        original_language: "en",
        original_message: "Simulated landslide blocked bridge near Undavalli hill road, 3 people need shelter and drinking water.",
        latitude: 16.4944,
        longitude: 80.5844,
        manual_location: "SIMULATED: Undavalli Hill Road",
        hop_count: 1,
        max_hops: 6,
        is_simulated: true,
        prefer_offline_ai: true,
        created_offline_at: new Date(now.getTime() - 4 * 6e4).toISOString()
      }
    ];
    const createdIds = [];
    for (const s of scenarios) {
      const result = await ingestSingleSos(s, req.user);
      if (result.status === "CREATED") {
        createdIds.push(result.id);
        const hops = [
          [s.sender_device_id, "SIM_RELAY_VOLUNTEER_B", 1],
          ["SIM_RELAY_VOLUNTEER_B", "SIM_GATEWAY_NODE_C", 2]
        ];
        for (const [fromDev, toDev, hopNum] of hops.slice(0, s.hop_count)) {
          db.prepare(
            `INSERT INTO relay_history (id, sos_id, from_device_id, to_device_id, hop_number, ack_received, transport_type, is_simulated, relayed_at)
             VALUES (?, ?, ?, ?, ?, 1, 'SIMULATED_RELAY_DEMO', 1, ?)`
          ).run(crypto3.randomUUID(), result.id, fromDev, toDev, hopNum, now.toISOString());
        }
      }
    }
    res.status(201).json({
      ok: true,
      label: "SIMULATED FLOOD SCENARIO",
      created_count: createdIds.length,
      created_ids: createdIds
    });
  });
  app.delete("/api/simulation/clear", (_req, res) => {
    db.prepare("DELETE FROM relay_history WHERE is_simulated = 1").run();
    db.prepare("DELETE FROM rescue_tasks WHERE is_simulated = 1").run();
    db.prepare("DELETE FROM emergency_reports WHERE is_simulated = 1").run();
    res.json({ ok: true, cleared: true });
  });
  app.get("/api/audit-logs", requireAuth(["RESCUE_COORDINATOR", "ADMIN"]), (_req, res) => {
    const rows = db.prepare("SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 100").all();
    res.json({
      logs: rows.map((l) => ({
        ...l,
        details: JSON.parse(String(l.details_json || "{}"))
      }))
    });
  });
  app.get("/api/analytics", (_req, res) => {
    const byCategory = db.prepare("SELECT category, COUNT(*) as count FROM emergency_reports GROUP BY category").all();
    const byUrgency = db.prepare("SELECT COALESCE(coordinator_urgency_override, ai_urgency_level) as urgency, COUNT(*) as count FROM emergency_reports GROUP BY urgency").all();
    const byStatus = db.prepare("SELECT status, COUNT(*) as count FROM emergency_reports GROUP BY status").all();
    const splitRealSim = db.prepare("SELECT is_simulated, COUNT(*) as count FROM emergency_reports GROUP BY is_simulated").all();
    res.json({ byCategory, byUrgency, byStatus, splitRealSim });
  });
  return app;
}
async function startServer() {
  const app = createApp();
  const port = 3e3;
  if (process.env.NODE_ENV === "production") {
    const distDir = path2.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path2.join(distDir, "index.html"));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  }
  app.listen(port, "0.0.0.0", () => {
    console.log(`DisasterMesh AI listening on http://0.0.0.0:${port}`);
  });
}
if (process.argv[1] && (process.argv[1].endsWith("server.ts") || process.argv[1].endsWith("server.js"))) {
  startServer();
}
export {
  createApp
};
