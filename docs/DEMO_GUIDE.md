# DisasterMesh AI — Demo Guide

1. **Multilingual Citizen Offline SOS (Citizen SOS tab):**
   - Switch language between **EN**, **తెలుగు**, and **हिन्दी**.
   - Click **Simulate Outage** in the toolbar to put the app into Offline Mode.
   - Submit an SOS in Telugu, Hindi, or English. Observe that it saves immediately into the local persistent queue (surviving page reloads).
   - Click **Restore Connection** and observe automatic/manual synchronization with the server.
2. **Multilingual AI & Coordinator Dispatch (Command Center tab):**
   - Inspect any SOS report on the Leaflet OpenStreetMap view and open the **Explainable AI Triage** panel.
   - Note the explicit human-verification disclaimer, missing-information list (never fabricated), and `Coordinator Priority Override` / `Assign Rescue Task` workflows.
3. **Volunteer Operations & Shelters (Volunteer Ops & Shelters & Aid tabs):**
   - Register a Volunteer account, toggle location sharing consent, and accept/update rescue tasks.
   - Update shelter occupancy offline and synchronize queued changes upon reconnection.
4. **Simulated Flood & Multi-Hop Relay Lab (Mesh Simulator tab):**
   - Click **Launch Simulated Flood Scenario** to visualize A → B → C store-and-forward relaying with explicit `SIMULATED` labeling.
