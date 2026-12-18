# DisasterMesh AI — API Documentation

- `GET /api/health` — Returns service health, SQLite connection state, AI readiness, and record counts.
- `GET /api/auth/bootstrap-status` — Checks whether initial Coordinator/Admin account has been claimed.
- `POST /api/auth/bootstrap-admin` — Claims the first Coordinator/Admin account (or validates `ADMIN_PASSCODE`).
- `POST /api/auth/register` — Registers a `CITIZEN` or `VOLUNTEER` account with `scrypt` password hashing.
- `POST /api/auth/login` — Authenticates and issues an HMAC-SHA256 Bearer token.
- `GET /api/sos` — Lists synchronized/simulated SOS reports with category, urgency, status, source, search, and pagination filters.
- `POST /api/sos` — Ingests an SOS report after UUID, SHA-256 integrity, hop-limit, TTL, and duplicate checks.
- `POST /api/sos/sync` — Batch synchronizes offline SOS queues.
- `PATCH /api/sos/:id/priority-override` — Coordinator/Admin human priority override (logged to `audit_logs`).
- `PATCH /api/sos/:id/status` — Volunteer/Coordinator report status update.
- `POST /api/ai/analyze` — Runs multilingual (`en`, `te`, `hi`) extraction and explainable urgency scoring.
- `GET /api/volunteers` & `PATCH /api/volunteers/availability` — Consent-aware volunteer status & GPS management.
- `GET /api/tasks`, `POST /api/tasks/assign`, `PATCH /api/tasks/:id` — Rescue task dispatch and progress updates.
- `GET/POST/PATCH /api/shelters` & `/api/resources` — Shelter capacity, occupancy, beds, and supply inventory.
- `POST /api/simulation/flood-scenario` & `DELETE /api/simulation/clear` — Clearly labeled simulated scenario controls.
- `GET /api/analytics` & `GET /api/audit-logs` — Operational analytics and security audit trail.
