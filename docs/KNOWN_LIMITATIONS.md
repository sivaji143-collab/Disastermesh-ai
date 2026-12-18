# DisasterMesh AI — Known Limitations & Safety Boundaries

1. **Physical Android Hardware Verification Pending (`BLOCKED`):** Days 5 and 6 require 2 and 3 physical Android devices respectively to validate real Bluetooth/Wi-Fi Direct Nearby Connections discovery, payload transfer, and A→B→C relay over physical radios.
2. **No Guaranteed Delivery:** Peer-to-peer wireless range, battery depletion, interference, and physical distance mean SOS delivery and rescue arrival can never be guaranteed. DisasterMesh AI complements `112` and official emergency responders.
3. **AI Triage Is Advisory Only:** AI-extracted urgency scores and categories may misclassify ambiguous text and never replace human coordinator judgement.
4. **Web Browser Nearby Limitation:** Web browsers cannot access native Android Google Nearby Connections APIs directly; browser offline mode uses persistent local queues and simulated relay visualization, while native P2P lives in `mobile/android/.../NearbyMeshModule.kt`.
