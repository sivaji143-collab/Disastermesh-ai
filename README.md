# DisasterMesh AI — Offline Emergency Intelligence & Rescue Coordination Network

**“When Networks Fail, Humanity Connects.”**

DisasterMesh AI is an offline-first emergency communication, store-and-forward relay, multilingual AI triage, and rescue coordination platform built for floods, cyclones, landslides, and cellular blackouts.

> **Important Disclaimer:** DisasterMesh AI complements official emergency services (such as `112`). It does **not** replace emergency numbers and **never guarantees** message delivery or rescue.

## Key Modules
- **Web Rescue Command Center & Citizen/Volunteer App (`/src`, `/server.ts`, `/dashboard`)**: React + TypeScript + Tailwind CSS + Leaflet (OpenStreetMap) + Recharts + SQLite (`node:sqlite`) + Express.
- **Mobile Application (`/mobile`)**: React Native + TypeScript + SQLite offline storage + Android Kotlin `NearbyMeshModule` (`Strategy.P2P_CLUSTER`).
- **Python Backend & AI Engines (`/backend`, `/ai-models`)**: FastAPI + Pydantic + SQLAlchemy + PostGIS schema + Multilingual NLP (`en`, `te`, `hi`) + Explainable Priority Engine.
- **Database & Simulation (`/database`, `/simulation`)**: PostgreSQL + PostGIS migrations, clearly labeled `SIMULATED` demo seeds, flood & multi-hop outage scenarios.
- **Automated Verification (`/scripts/testing`)**: `verify_project.py`, `run_all_tests.py`, `api_integration.test.ts`, and `verification-results.json`.

## Quick Start
1. Install Node dependencies: `npm install`
2. Configure environment variables from `.env.example`
3. Start development server on port 3000: `npm run dev`
4. Run full verification suite: `python3 scripts/testing/run_all_tests.py`
