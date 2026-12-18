# DisasterMesh AI — System Architecture

## 1. Layers & Data Flow
1. **Citizen & Volunteer Edge (`mobile/` & Offline Web Queue)**:
   - Creates UUID-identified SOS reports offline with SHA-256 integrity digests (`payload_sha256`), TTL (`ttl_seconds`), and hop budgets (`max_hops`).
   - Persists locally in SQLite (survives restarts) and queues for synchronization or peer-to-peer relay.
2. **Peer-to-Peer & Multi-Hop Store-and-Forward (`mobile/android/.../NearbyMeshModule.kt` & `nearbyConnections.ts`)**:
   - Uses Google Nearby Connections API (`Strategy.P2P_CLUSTER`) for Bluetooth + Wi-Fi Direct discovery, advertising, and byte-payload transfer.
   - Store-and-forward relay logic (deduplication, hop increment, TTL validation, original sender preservation, ACK tracking) runs independently above the transport layer.
3. **Multilingual AI & Explainable Priority (`server/aiEngine.ts` & `ai-models/`)**:
   - Supports English (`en`), Telugu (`te`), and Hindi (`hi`).
   - Extracts category, people count, injuries, water depth, structural danger, and explicit location mentions without inventing missing fields.
   - Uses rule-based offline NLP fallback by default and optional server-side Gemini Interactions API when online and `GEMINI_API_KEY` is configured.
   - Outputs explainable risk indicators, missing fields, and enforces human coordinator review.
4. **Rescue Command Center (`src/` & `backend/`)**:
   - Leaflet + OpenStreetMap visualization explicitly differentiating `ACTUAL`, `STALE`, `UNAVAILABLE`, and `SIMULATED` markers.
   - Role-based access (`CITIZEN`, `VOLUNTEER`, `RESCUE_COORDINATOR`, `ADMIN`) with `scrypt` password hashing, audit logs, shelter/resource management, and Recharts analytics.
