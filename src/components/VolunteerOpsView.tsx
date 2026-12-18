import React, { useState } from 'react';
import { CheckCircle2, Clock, MapPin, XCircle } from 'lucide-react';
import type { RescueTaskItem, SosReport, UserProfile, VolunteerItem } from '../types';

interface VolunteerOpsViewProps {
  user: UserProfile | null;
  authToken: string | null;
  tasks: RescueTaskItem[];
  reports: SosReport[];
  volunteers: VolunteerItem[];
  onOpenAuth: () => void;
  onRefresh: () => void;
}

export const VolunteerOpsView: React.FC<VolunteerOpsViewProps> = ({
  user,
  authToken,
  tasks,
  reports,
  volunteers,
  onOpenAuth,
  onRefresh,
}) => {
  const [availability, setAvailability] = useState('AVAILABLE');
  const [consent, setConsent] = useState(user?.location_consent ?? false);
  const [progressNote, setProgressNote] = useState('');
  const [feedback, setFeedback] = useState('');

  const myVolunteerProfile = volunteers.find((v) => v.user_id === user?.id);

  async function updateAvailability(shareLocation: boolean) {
    if (!authToken) {
      onOpenAuth();
      return;
    }
    let coords: { lat?: number; lng?: number } = {};
    if (shareLocation && navigator.geolocation) {
      try {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 6000 })
        );
        coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      } catch {
        // Consent saved even if GPS unavailable
      }
    }
    const res = await fetch('/api/volunteers/availability', {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        availability_status: availability,
        location_consent: shareLocation,
        latitude: coords.lat ?? null,
        longitude: coords.lng ?? null,
      }),
    });
    if (res.ok) {
      setFeedback('Volunteer status and location consent updated.');
      onRefresh();
    } else {
      const d = await res.json();
      setFeedback(d.error || 'Could not update volunteer profile.');
    }
  }

  async function handleTaskUpdate(taskId: string, status: string) {
    if (!authToken) {
      onOpenAuth();
      return;
    }
    const res = await fetch(`/api/tasks/${taskId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        status,
        progress_notes: progressNote || `Status updated to ${status}`,
      }),
    });
    if (res.ok) {
      setProgressNote('');
      setFeedback(`Task updated to ${status}.`);
      onRefresh();
    } else {
      const d = await res.json();
      setFeedback(d.error || 'Failed to update task.');
    }
  }

  const activeTasks = tasks.filter((t) => t.status !== 'COMPLETED' && t.status !== 'REJECTED');
  const completedTasks = tasks.filter((t) => t.status === 'COMPLETED');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Volunteer Field Operations</h2>
          <p className="mt-1 text-sm text-slate-600">
            Manage availability, consent-based GPS sharing, rescue task acceptance, and field progress updates.
          </p>
        </div>
        {!user ? (
          <button
            type="button"
            onClick={onOpenAuth}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            Sign In / Register as Volunteer
          </button>
        ) : (
          <div className="text-right text-xs text-slate-600">
            <div className="font-semibold text-slate-900">{user.full_name}</div>
            <div>
              {user.role} · Completed tasks: {myVolunteerProfile?.completed_tasks_count ?? 0}
            </div>
          </div>
        )}
      </div>

      {user?.role === 'VOLUNTEER' && (
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="text-base font-semibold text-slate-900">Availability & Location Consent</h3>
          <div className="mt-4 flex flex-wrap items-center gap-4">
            <select
              value={availability}
              onChange={(e) => setAvailability(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="AVAILABLE">Available for Dispatch</option>
              <option value="ON_MISSION">On Active Mission</option>
              <option value="OFF_DUTY">Off Duty</option>
            </select>

            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Share live GPS location with Rescue Command Center</span>
            </label>

            <button
              type="button"
              onClick={() => updateAvailability(consent)}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              <MapPin className="h-3.5 w-3.5" />
              <span>Save Status</span>
            </button>
          </div>
          {feedback && <p className="mt-3 text-xs font-medium text-emerald-700">{feedback}</p>}
        </section>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Assigned / Active Tasks */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <h3 className="text-base font-semibold text-slate-900">Assigned Rescue Tasks</h3>
            <span className="text-xs text-slate-500 tabular-nums">{activeTasks.length} active</span>
          </div>

          <div className="mt-3">
            <input
              type="text"
              value={progressNote}
              onChange={(e) => setProgressNote(e.target.value)}
              placeholder="Optional field progress note before updating a task..."
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs text-slate-900"
            />
          </div>

          {activeTasks.length === 0 ? (
            <p className="py-10 text-center text-xs text-slate-500">
              No active rescue tasks assigned yet. Coordinators can assign incoming SOS reports from the Command Center.
            </p>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {activeTasks.map((task) => (
                <li key={task.id} className="py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-900">
                      {task.category} · {task.effective_urgency} {task.is_simulated ? '· SIMULATED' : ''}
                    </span>
                    <span className="font-mono text-slate-600">{task.status}</span>
                  </div>
                  <p className="mt-1.5 text-sm text-slate-800">{task.original_message}</p>
                  <div className="mt-1 text-xs text-slate-500">
                    Location: {task.manual_location || 'See SOS coordinates'} · Volunteer: {task.volunteer_name || 'Open Pool'}
                  </div>
                  {task.progress_notes && (
                    <div className="mt-1 text-xs text-slate-600">Notes: {task.progress_notes}</div>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => handleTaskUpdate(task.id, 'ACCEPTED')}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTaskUpdate(task.id, 'IN_PROGRESS')}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Clock className="h-3.5 w-3.5 text-amber-600" />
                      En Route / In Progress
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTaskUpdate(task.id, 'COMPLETED')}
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-800"
                    >
                      Mark Completed
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTaskUpdate(task.id, 'REJECTED')}
                      className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Nearby SOS Requests + Completed History */}
        <div className="space-y-6 lg:col-span-5">
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="border-b border-slate-100 pb-3 text-base font-semibold text-slate-900">
              Recent Synchronized SOS Reports
            </h3>
            <ul className="mt-3 divide-y divide-slate-100">
              {reports.slice(0, 5).map((r) => (
                <li key={r.id} className="py-3 text-xs">
                  <div className="flex items-center justify-between font-medium text-slate-900">
                    <span>
                      {r.category} · {r.effective_urgency}
                    </span>
                    <span className="text-slate-500">{r.is_simulated ? 'SIMULATED' : 'LIVE'}</span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-slate-600">{r.original_message}</p>
                </li>
              ))}
              {reports.length === 0 && (
                <li className="py-6 text-center text-xs text-slate-500">No SOS reports synced yet.</li>
              )}
            </ul>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="border-b border-slate-100 pb-3 text-base font-semibold text-slate-900">
              Completed Task History
            </h3>
            <ul className="mt-3 divide-y divide-slate-100">
              {completedTasks.slice(0, 5).map((t) => (
                <li key={t.id} className="py-2.5 text-xs">
                  <div className="font-medium text-slate-900">
                    {t.category} · {t.volunteer_name || 'Volunteer'}
                  </div>
                  <div className="text-slate-500">{t.progress_notes || 'Completed'}</div>
                </li>
              ))}
              {completedTasks.length === 0 && (
                <li className="py-6 text-center text-xs text-slate-500">No completed tasks recorded yet.</li>
              )}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
};
