import React, { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Search, ShieldCheck, UserCheck } from 'lucide-react';
import { CommandMap } from './CommandMap';
import type { ShelterItem, SosReport, UrgencyLevel, UserProfile, VolunteerItem } from '../types';

interface CommandCenterViewProps {
  user: UserProfile | null;
  authToken: string | null;
  reports: SosReport[];
  shelters: ShelterItem[];
  volunteers: VolunteerItem[];
  onOpenAuth: () => void;
  onRefresh: () => void;
}

export const CommandCenterView: React.FC<CommandCenterViewProps> = ({
  user,
  authToken,
  reports,
  shelters,
  volunteers,
  onOpenAuth,
  onRefresh,
}) => {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [urgencyFilter, setUrgencyFilter] = useState('ALL');
  const [sourceFilter, setSourceFilter] = useState<'ALL' | 'LIVE' | 'SIMULATED'>('ALL');
  const [page, setPage] = useState(1);
  const [selectedReport, setSelectedReport] = useState<SosReport | null>(null);
  const [overrideLevel, setOverrideLevel] = useState<UrgencyLevel>('CRITICAL');
  const [overrideReason, setOverrideReason] = useState('');
  const [assignVolunteerId, setAssignVolunteerId] = useState('');
  const [actionMessage, setActionMessage] = useState('');

  const pageSize = 8;
  const isCoordinator = user && (user.role === 'RESCUE_COORDINATOR' || user.role === 'ADMIN');

  const filtered = useMemo(() => {
    return reports.filter((r) => {
      if (categoryFilter !== 'ALL' && r.category !== categoryFilter) return false;
      const effUrgency = r.effective_urgency || r.ai_urgency_level;
      if (urgencyFilter !== 'ALL' && effUrgency !== urgencyFilter) return false;
      if (sourceFilter === 'LIVE' && r.is_simulated) return false;
      if (sourceFilter === 'SIMULATED' && !r.is_simulated) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${r.id} ${r.original_message} ${r.manual_location || ''} ${r.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [reports, categoryFilter, urgencyFilter, sourceFilter, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const paginated = filtered.slice((page - 1) * pageSize, page * pageSize);

  const categoryChartData = useMemo(() => {
    const counts: Record<string, number> = {};
    filtered.forEach((r) => {
      counts[r.category] = (counts[r.category] || 0) + 1;
    });
    return Object.entries(counts).map(([name, count]) => ({ name, count }));
  }, [filtered]);

  const activeReport = selectedReport
    ? reports.find((r) => r.id === selectedReport.id) || selectedReport
    : paginated[0] || null;

  async function handlePriorityOverride(e: React.FormEvent) {
    e.preventDefault();
    if (!activeReport) return;
    if (!authToken || !isCoordinator) {
      onOpenAuth();
      return;
    }
    const res = await fetch(`/api/sos/${activeReport.id}/priority-override`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ urgency_level: overrideLevel, reason: overrideReason }),
    });
    const data = await res.json();
    if (res.ok) {
      setOverrideReason('');
      setActionMessage(`Coordinator override saved: ${overrideLevel}`);
      onRefresh();
    } else {
      setActionMessage(data.error || 'Override failed.');
    }
  }

  async function handleAssignTask() {
    if (!activeReport) return;
    if (!authToken || !isCoordinator) {
      onOpenAuth();
      return;
    }
    const res = await fetch('/api/tasks/assign', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        sos_id: activeReport.id,
        volunteer_id: assignVolunteerId || undefined,
      }),
    });
    const data = await res.json();
    if (res.ok) {
      setActionMessage('Rescue task assigned and logged in audit trail.');
      onRefresh();
    } else {
      setActionMessage(data.error || 'Task assignment failed.');
    }
  }

  async function handleStatusUpdate(status: string) {
    if (!activeReport) return;
    if (!authToken) {
      onOpenAuth();
      return;
    }
    const res = await fetch(`/api/sos/${activeReport.id}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      setActionMessage(`Report status updated to ${status}`);
      onRefresh();
    }
  }

  const liveCount = reports.filter((r) => !r.is_simulated).length;
  const simCount = reports.filter((r) => r.is_simulated).length;
  const criticalCount = reports.filter((r) => (r.effective_urgency || r.ai_urgency_level) === 'CRITICAL').length;
  const freeBeds = shelters.reduce((acc, s) => acc + s.available_beds, 0);

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Total SOS Reports</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">{reports.length}</div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {liveCount} Live · {simCount} Simulated
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Critical Urgency</div>
          <div className="mt-1 text-2xl font-bold text-red-700 tabular-nums">{criticalCount}</div>
          <div className="mt-1 text-xs text-slate-500">Requires human coordinator verification</div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Registered Volunteers</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">{volunteers.length}</div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">
            {volunteers.filter((v) => v.location_consent).length} sharing consented GPS
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-medium text-slate-500">Shelter Beds Available</div>
          <div className="mt-1 text-2xl font-bold text-emerald-700 tabular-nums">{freeBeds}</div>
          <div className="mt-1 text-xs text-slate-500 tabular-nums">Across {shelters.length} shelter(s)</div>
        </div>
      </div>

      {/* Map + Filter Toolbar */}
      <CommandMap
        reports={filtered}
        shelters={shelters}
        volunteers={volunteers}
        selectedReportId={activeReport?.id}
        onSelectReport={(rep) => setSelectedReport(rep)}
      />

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            placeholder="Search SOS messages, locations, or ID..."
            className="w-full rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={categoryFilter}
            onChange={(e) => { setCategoryFilter(e.target.value); setPage(1); }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
          >
            <option value="ALL">All Categories</option>
            <option value="FLOOD">Flood</option>
            <option value="MEDICAL">Medical</option>
            <option value="TRAPPED">Trapped</option>
            <option value="FIRE">Fire</option>
            <option value="LANDSLIDE">Landslide</option>
            <option value="SHELTER_NEED">Shelter Needed</option>
            <option value="FOOD_WATER">Food & Water</option>
          </select>

          <select
            value={urgencyFilter}
            onChange={(e) => { setUrgencyFilter(e.target.value); setPage(1); }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700"
          >
            <option value="ALL">All Urgencies</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
          </select>

          <div className="flex rounded-lg bg-slate-100 p-1">
            {(['ALL', 'LIVE', 'SIMULATED'] as const).map((src) => (
              <button
                key={src}
                type="button"
                onClick={() => { setSourceFilter(src); setPage(1); }}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  sourceFilter === src ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {src}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Grid: SOS Table + Explainable AI Review Drawer */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
            <h3 className="text-base font-semibold text-slate-900">Synchronized SOS Queue</h3>
            <span className="text-xs text-slate-500 tabular-nums">
              {filtered.length} report(s) · Page {page} of {totalPages}
            </span>
          </div>

          {paginated.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              No SOS reports match the selected filters. Submit a Citizen SOS or launch a Simulated Flood Scenario in the Mesh Simulator tab.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {paginated.map((rep) => {
                const eff = rep.effective_urgency || rep.ai_urgency_level;
                const selected = activeReport?.id === rep.id;
                return (
                  <button
                    key={rep.id}
                    type="button"
                    onClick={() => setSelectedReport(rep)}
                    className={`block w-full px-5 py-3.5 text-left transition-colors hover:bg-slate-50 ${
                      selected ? 'bg-slate-50' : ''
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div className="flex items-center gap-2 font-medium">
                        <span
                          className={
                            eff === 'CRITICAL'
                              ? 'text-red-700'
                              : eff === 'HIGH'
                              ? 'text-amber-700'
                              : 'text-slate-700'
                          }
                        >
                          {eff} ({rep.ai_urgency_score}/100)
                        </span>
                        <span className="text-slate-300">·</span>
                        <span className="text-slate-900">{rep.category}</span>
                        <span className="text-slate-300">·</span>
                        <span className={rep.is_simulated ? 'font-semibold text-indigo-700' : 'text-emerald-700'}>
                          {rep.is_simulated ? 'SIMULATED' : 'LIVE'}
                        </span>
                      </div>
                      <span className="font-mono text-slate-500 tabular-nums">
                        {rep.status} · Hops {rep.hop_count}/{rep.max_hops}
                      </span>
                    </div>
                    <p className="mt-1.5 line-clamp-2 text-sm text-slate-800">{rep.original_message}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
                      <span>GPS: {rep.location_quality}</span>
                      <span>·</span>
                      <span>{rep.manual_location || 'No manual landmark'}</span>
                      <span>·</span>
                      <span>Lang: {rep.original_language.toUpperCase()}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 text-xs">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-md border border-slate-300 px-3 py-1.5 font-medium text-slate-700 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-md border border-slate-300 px-3 py-1.5 font-medium text-slate-700 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </section>

        {/* Explainable AI & Human Coordinator Review */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
          <h3 className="border-b border-slate-100 pb-3 text-base font-semibold text-slate-900">
            Explainable AI Triage & Coordinator Dispatch
          </h3>

          {!activeReport ? (
            <p className="py-10 text-center text-xs text-slate-500">Select an SOS report to inspect AI reasoning and dispatch options.</p>
          ) : (
            <div className="mt-4 space-y-4 text-xs">
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-950">
                <div className="flex items-center gap-1.5 font-semibold">
                  <ShieldCheck className="h-4 w-4 text-amber-700" />
                  <span>AI-Assisted Priority — Human Verification Required</span>
                </div>
                <p className="mt-1 text-amber-900">
                  AI never autonomously dispatches rescue units. Review extracted fields and original text before assigning.
                </p>
              </div>

              <div>
                <div className="font-medium text-slate-500">Original Citizen Message ({activeReport.original_language.toUpperCase()})</div>
                <p className="mt-1 rounded-lg bg-slate-50 p-3 text-sm text-slate-900">{activeReport.original_message}</p>
              </div>

              <div className="grid grid-cols-2 gap-3 rounded-lg border border-slate-200 p-3 tabular-nums">
                <div>
                  <span className="text-slate-500">AI Score:</span>{' '}
                  <span className="font-semibold text-slate-900">{activeReport.ai_urgency_score}/100 ({activeReport.ai_urgency_level})</span>
                </div>
                <div>
                  <span className="text-slate-500">Engine:</span>{' '}
                  <span className="font-mono text-slate-800">{activeReport.ai_engine_mode}</span>
                </div>
                <div>
                  <span className="text-slate-500">People Affected:</span>{' '}
                  <span className="font-semibold text-slate-900">{activeReport.people_affected ?? 'Not stated'}</span>
                </div>
                <div>
                  <span className="text-slate-500">Location Quality:</span>{' '}
                  <span className="font-semibold text-slate-900">{activeReport.location_quality}</span>
                </div>
              </div>

              <div>
                <div className="font-medium text-slate-700">Explainable Reasoning</div>
                <p className="mt-1 text-slate-600">{activeReport.ai_explanation}</p>
                {activeReport.ai_risk_indicators.length > 0 && (
                  <ul className="mt-2 list-disc space-y-1 pl-4 text-slate-600">
                    {activeReport.ai_risk_indicators.map((ind, idx) => (
                      <li key={idx}>{ind}</li>
                    ))}
                  </ul>
                )}
              </div>

              {activeReport.ai_missing_fields.length > 0 && (
                <div>
                  <div className="font-medium text-slate-700">Missing Information (Not Fabricated)</div>
                  <p className="mt-1 text-slate-500">{activeReport.ai_missing_fields.join(' · ')}</p>
                </div>
              )}

              {activeReport.coordinator_urgency_override && (
                <div className="rounded-lg bg-slate-100 p-2.5 text-slate-800">
                  Human Override: <strong>{activeReport.coordinator_urgency_override}</strong> — {activeReport.coordinator_override_reason}
                </div>
              )}

              {/* Coordinator Actions */}
              <div className="border-t border-slate-100 pt-4 space-y-3">
                {!isCoordinator ? (
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100"
                  >
                    Sign in as Rescue Coordinator or Admin to Override Priority & Assign Tasks
                  </button>
                ) : (
                  <>
                    <form onSubmit={handlePriorityOverride} className="space-y-2">
                      <div className="font-medium text-slate-800">Coordinator Priority Override</div>
                      <div className="flex gap-2">
                        <select
                          value={overrideLevel}
                          onChange={(e) => setOverrideLevel(e.target.value as UrgencyLevel)}
                          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="CRITICAL">CRITICAL</option>
                          <option value="HIGH">HIGH</option>
                          <option value="MEDIUM">MEDIUM</option>
                          <option value="LOW">LOW</option>
                        </select>
                        <input
                          type="text"
                          required
                          value={overrideReason}
                          onChange={(e) => setOverrideReason(e.target.value)}
                          placeholder="Reason for human override..."
                          className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                        />
                        <button
                          type="submit"
                          className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                        >
                          Apply
                        </button>
                      </div>
                    </form>

                    <div className="space-y-2">
                      <div className="font-medium text-slate-800">Assign Rescue Task</div>
                      <div className="flex gap-2">
                        <select
                          value={assignVolunteerId}
                          onChange={(e) => setAssignVolunteerId(e.target.value)}
                          className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                        >
                          <option value="">Assign to Open Volunteer Pool</option>
                          {volunteers.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.full_name} ({v.availability_status})
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={handleAssignTask}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800"
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          <span>Dispatch</span>
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleStatusUpdate('IN_PROGRESS')}
                        className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Mark In Progress
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStatusUpdate('RESOLVED')}
                        className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        Mark Resolved
                      </button>
                    </div>
                  </>
                )}
                {actionMessage && <p className="text-xs font-medium text-emerald-700">{actionMessage}</p>}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Analytics Chart */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-base font-semibold text-slate-900">Emergency Distribution by Category</h3>
          <span className="text-xs text-slate-500 tabular-nums">Derived from persisted SOS database</span>
        </div>
        <div className="mt-4 h-56 w-full">
          {categoryChartData.length === 0 ? (
            <div className="flex h-full items-center justify-center text-xs text-slate-500">
              No SOS data available for analytics yet.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#475569' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#475569' }} />
                <Tooltip />
                <Bar dataKey="count" fill="#0f172a" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>
    </div>
  );
};
