import React, { useEffect, useState } from 'react';
import { AlertCircle, Play, Radio, Trash2, WifiOff } from 'lucide-react';

interface RelayRecord {
  id: string;
  sos_id: string;
  from_device_id: string;
  to_device_id: string;
  hop_number: number;
  ack_received: boolean;
  transport_type: string;
  is_simulated: boolean;
  relayed_at: string;
}

interface MeshSimulatorViewProps {
  isOffline: boolean;
  onToggleOffline: () => void;
  onRefresh: () => void;
}

export const MeshSimulatorView: React.FC<MeshSimulatorViewProps> = ({
  isOffline,
  onToggleOffline,
  onRefresh,
}) => {
  const [relays, setRelays] = useState<RelayRecord[]>([]);
  const [simStep, setSimStep] = useState<number>(0);
  const [statusMsg, setStatusMsg] = useState('');
  const [running, setRunning] = useState(false);

  async function fetchRelays() {
    try {
      const res = await fetch('/api/relay-history');
      if (res.ok) {
        const d = (await res.json()) as { relays: RelayRecord[] };
        setRelays(d.relays);
      }
    } catch {
      // Ignore while offline
    }
  }

  useEffect(() => {
    void fetchRelays();
  }, []);

  async function handleRunFloodScenario() {
    setRunning(true);
    setSimStep(1);
    setStatusMsg('SIMULATED: Citizen Device A created offline SOS during cellular blackout...');
    setTimeout(() => {
      setSimStep(2);
      setStatusMsg('SIMULATED: Relay Volunteer Device B stored SOS (Hop 1/6) after A disconnected...');
    }, 600);
    setTimeout(async () => {
      setSimStep(3);
      try {
        const res = await fetch('/api/simulation/flood-scenario', { method: 'POST' });
        if (res.ok) {
          const data = (await res.json()) as { created_count: number };
          setStatusMsg(
            `SIMULATED: Gateway Device C received forwarded SOS (Hop 2/6) and synchronized ${data.created_count} clearly labeled SIMULATED scenario report(s).`
          );
          await fetchRelays();
          onRefresh();
        }
      } finally {
        setRunning(false);
      }
    }, 1200);
  }

  async function handleClearSimulation() {
    await fetch('/api/simulation/clear', { method: 'DELETE' });
    setSimStep(0);
    setStatusMsg('Cleared all simulated scenario reports and simulated relay traces.');
    await fetchRelays();
    onRefresh();
  }

  return (
    <div className="space-y-6">
      {/* Honest Disclosure Banner */}
      <div className="rounded-xl border border-indigo-200 bg-indigo-50 p-4 text-xs text-indigo-950">
        <div className="flex items-start gap-2.5">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-indigo-700" />
          <div>
            <div className="font-semibold">Simulated Network & Physical Android Verification Disclosure</div>
            <p className="mt-1">
              This interactive panel visualizes <strong>SIMULATED</strong> store-and-forward scenarios for demonstration and automated testing.
              Simulated networking is never presented as real device-to-device Nearby Connections evidence. Real physical Android hardware tests
              (Day 5 two-device transfer & Day 6 three-device A-to-B-to-C relay) are stored in{' '}
              <span className="font-mono">docs/day-5-physical-device-test-report.md</span> and{' '}
              <span className="font-mono">docs/day-6-physical-device-test-report.md</span> and marked <strong>BLOCKED</strong> until physical Android phones are connected.
            </p>
          </div>
        </div>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Disaster & Store-and-Forward Relay Simulator</h2>
          <p className="mt-1 text-sm text-slate-600">
            Test multilingual flood scenarios, offline outage queuing, and A → B → C multi-hop store-and-forward behavior.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onToggleOffline}
            className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-medium ${
              isOffline
                ? 'border-amber-300 bg-amber-50 text-amber-900'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <WifiOff className="h-3.5 w-3.5" />
            <span>{isOffline ? 'Restore Connectivity' : 'Simulate Network Outage'}</span>
          </button>

          <button
            type="button"
            disabled={running || isOffline}
            onClick={handleRunFloodScenario}
            className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            <span>{running ? 'Running Simulation...' : 'Launch Simulated Flood Scenario'}</span>
          </button>

          <button
            type="button"
            onClick={handleClearSimulation}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear Simulated Data</span>
          </button>
        </div>
      </div>

      {/* Interactive A -> B -> C Store-and-Forward SVG Visualizer */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <Radio className="h-4 w-4 text-slate-700" />
            <h3 className="text-base font-semibold text-slate-900">
              Multi-Hop Store-and-Forward Topology (SIMULATED VISUALIZATION)
            </h3>
          </div>
          <span className="font-mono text-xs text-slate-500">Max Hops: 6 · TTL: 24h · SHA-256 Verified</span>
        </div>

        <div className="mt-6 grid grid-cols-1 items-center gap-4 md:grid-cols-5">
          <div
            className={`rounded-xl border p-4 text-center ${
              simStep >= 1 ? 'border-red-400 bg-red-50' : 'border-slate-200 bg-slate-50'
            }`}
          >
            <div className="text-xs font-semibold text-slate-900">Device A · Citizen (SIMULATED)</div>
            <div className="mt-1 text-xs text-slate-600">Creates offline SOS in SQLite</div>
            <div className="mt-2 font-mono text-[11px] text-slate-500">Hop 0 · No direct link to C</div>
          </div>

          <div className="text-center text-xs font-medium text-slate-500">
            {simStep >= 1 ? '— Hop 1 + ACK →' : '· · ·'}
          </div>

          <div
            className={`rounded-xl border p-4 text-center ${
              simStep >= 2 ? 'border-amber-400 bg-amber-50' : 'border-slate-200 bg-slate-50'
            }`}
          >
            <div className="text-xs font-semibold text-slate-900">Device B · Relay Volunteer (SIMULATED)</div>
            <div className="mt-1 text-xs text-slate-600">Stores payload, drops A, carries forward</div>
            <div className="mt-2 font-mono text-[11px] text-slate-500">Hop 1 · Dedup + TTL check</div>
          </div>

          <div className="text-center text-xs font-medium text-slate-500">
            {simStep >= 3 ? '— Hop 2 + ACK →' : '· · ·'}
          </div>

          <div
            className={`rounded-xl border p-4 text-center ${
              simStep >= 3 ? 'border-emerald-400 bg-emerald-50' : 'border-slate-200 bg-slate-50'
            }`}
          >
            <div className="text-xs font-semibold text-slate-900">Device C · Gateway / Command (SIMULATED)</div>
            <div className="mt-1 text-xs text-slate-600">Verifies original sender & syncs</div>
            <div className="mt-2 font-mono text-[11px] text-slate-500">Hop 2 · Synced to Backend</div>
          </div>
        </div>

        {statusMsg && (
          <div className="mt-4 rounded-lg bg-slate-100 px-4 py-2.5 text-xs font-medium text-slate-800">{statusMsg}</div>
        )}
      </section>

      {/* Relay History Table */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h3 className="border-b border-slate-100 pb-3 text-base font-semibold text-slate-900">Relay Hop Audit Trail</h3>
        {relays.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">
            No relay hop records yet. Launch a simulated flood scenario above to inspect multi-hop store-and-forward logs.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-4 font-medium">SOS ID</th>
                  <th className="py-2 pr-4 font-medium">From Device</th>
                  <th className="py-2 pr-4 font-medium">To Device</th>
                  <th className="py-2 pr-4 font-medium">Hop</th>
                  <th className="py-2 pr-4 font-medium">Transport</th>
                  <th className="py-2 font-medium">Source</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 tabular-nums">
                {relays.slice(0, 15).map((r) => (
                  <tr key={r.id}>
                    <td className="py-2.5 pr-4 font-mono text-slate-800">{r.sos_id.slice(0, 8)}</td>
                    <td className="py-2.5 pr-4 font-mono text-slate-700">{r.from_device_id}</td>
                    <td className="py-2.5 pr-4 font-mono text-slate-700">{r.to_device_id}</td>
                    <td className="py-2.5 pr-4">{r.hop_number}</td>
                    <td className="py-2.5 pr-4">{r.transport_type}</td>
                    <td className="py-2.5 font-medium text-indigo-700">
                      {r.is_simulated ? 'SIMULATED' : 'FIELD'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
