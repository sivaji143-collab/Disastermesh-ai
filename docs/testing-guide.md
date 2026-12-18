# DisasterMesh AI — Testing Guide

## Automated Verification
Run the full automated suite:
```bash
python3 scripts/testing/run_all_tests.py
```
This runs:
1. Repository structure & `.env.example` checks.
2. Python `unittest` suite (`backend/tests/test_core_engines.py`) testing English/Telugu/Hindi extraction, no-hallucination guarantees, explainable priority scoring, relay deduplication/TTL/hop limits, and shelter math.
3. Node integration suite (`scripts/testing/api_integration.test.ts`) testing Express routes, SQLite persistence, SHA-256 checks, duplicate suppression, auth, and simulation endpoints.
4. TypeScript static check (`npm run lint`) and production build (`npm run build`).
5. ADB hardware detection for physical Android testing (`BLOCKED` when <2/3 physical phones are attached).

Results are written to `verification-results.json`.
