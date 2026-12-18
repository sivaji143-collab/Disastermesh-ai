# Day 6 Physical Device Test Report — Multi-Hop Store-and-Forward Relay

- **Status:** `BLOCKED`
- **Test Date:** 2026-12-18
- **Environment:** Cloud AI Studio build container (no physical Android smartphones available).

## Why This Test Is Blocked
Day 6 requires at least three physical Android phones (Device A: Citizen, Device B: Intermediate Relay Volunteer, Device C: Receiving Volunteer/Gateway) with no direct A-to-C link during relay verification.

## Implemented Store-and-Forward Logic Ready for Device Execution
- `StoreAndForwardRelayEngine` in `mobile/src/networking/nearbyConnections.ts` (deduplication, hop increment, TTL check, max hop enforcement).
- `backend/app/networking/relay_validator.py` (tested via automated unit tests).
- SQLite `local_sos_reports` and `relay_logs` tables in `mobile/src/offline/sqliteStorage.ts`.

## Manual Three-Device Verification Procedure
1. Connect Device A to Device B (verify A and C are out of Bluetooth/Wi-Fi Direct range or disconnected).
2. Create SOS on Device A (`hopCount = 0`), transfer to Device B, then disconnect A from B.
3. Walk/connect Device B to Device C and forward stored SOS (`hopCount = 1`).
4. Verify Device C preserves original sender ID, `sosId`, `payloadSha256`, and relay history.
5. Restart Device B and confirm stored pending/relayed records survive in SQLite.
6. Save screenshots from A, B, and C plus `adb logcat` outputs before marking PASS.
