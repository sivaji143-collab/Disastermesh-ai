import React, { useState } from 'react';
import { Package, RefreshCw, Search } from 'lucide-react';
import {
  clearSyncedShelterPatches,
  loadOfflineShelterPatches,
  saveOfflineShelterPatch,
} from '../offline/sosQueue';
import type { ResourceItem, ShelterItem, UserProfile } from '../types';

interface SheltersViewProps {
  user: UserProfile | null;
  authToken: string | null;
  isOffline: boolean;
  shelters: ShelterItem[];
  resources: ResourceItem[];
  onOpenAuth: () => void;
  onRefresh: () => void;
}

export const SheltersView: React.FC<SheltersViewProps> = ({
  user,
  authToken,
  isOffline,
  shelters,
  resources,
  onOpenAuth,
  onRefresh,
}) => {
  const [search, setSearch] = useState('');
  const [offlinePatches, setOfflinePatches] = useState(() => loadOfflineShelterPatches());
  const [feedback, setFeedback] = useState('');

  // New shelter registration form
  const [name, setName] = useState('');
  const [district, setDistrict] = useState('');
  const [address, setAddress] = useState('');
  const [capacity, setCapacity] = useState('200');
  const [lat, setLat] = useState('16.512');
  const [lng, setLng] = useState('80.642');

  const canManage = user && ['VOLUNTEER', 'RESCUE_COORDINATOR', 'ADMIN'].includes(user.role);

  const filteredShelters = shelters.filter((s) => {
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return `${s.name} ${s.district} ${s.address}`.toLowerCase().includes(q);
  });

  async function handleOccupancyDelta(shelter: ShelterItem, delta: number) {
    const nextOcc = Math.max(0, Math.min(shelter.capacity, shelter.occupancy + delta));
    if (isOffline || !authToken || !canManage) {
      const patches = saveOfflineShelterPatch({
        shelter_id: shelter.id,
        occupancy: nextOcc,
        updated_at: new Date().toISOString(),
      });
      setOfflinePatches(patches);
      setFeedback(
        isOffline
          ? `Offline shelter occupancy queued locally (${nextOcc}/${shelter.capacity}). Sync when online.`
          : 'Occupancy edit queued locally. Sign in as Volunteer/Coordinator and sync to persist on server.'
      );
      return;
    }

    const res = await fetch(`/api/shelters/${shelter.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({ occupancy: nextOcc }),
    });
    if (res.ok) {
      setFeedback(`Updated ${shelter.name} occupancy to ${nextOcc}/${shelter.capacity}.`);
      onRefresh();
    }
  }

  async function handleSyncPatches() {
    if (isOffline) {
      setFeedback('Restore connectivity before syncing shelter updates.');
      return;
    }
    if (!authToken || !canManage) {
      onOpenAuth();
      return;
    }
    for (const p of offlinePatches) {
      await fetch(`/api/shelters/${p.shelter_id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({ occupancy: p.occupancy }),
      });
    }
    clearSyncedShelterPatches();
    setOfflinePatches([]);
    setFeedback('Offline shelter occupancy updates synchronized.');
    onRefresh();
  }

  async function handleRegisterShelter(e: React.FormEvent) {
    e.preventDefault();
    if (!authToken || !canManage) {
      onOpenAuth();
      return;
    }
    const res = await fetch('/api/shelters', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        name,
        district,
        address,
        latitude: parseFloat(lat),
        longitude: parseFloat(lng),
        capacity: parseInt(capacity, 10) || 100,
        occupancy: 0,
      }),
    });
    if (res.ok) {
      setName('');
      setDistrict('');
      setAddress('');
      setFeedback('New relief shelter registered.');
      onRefresh();
    } else {
      const d = await res.json();
      setFeedback(d.error || 'Could not register shelter.');
    }
  }

  async function handleResourceUpdate(resource: ResourceItem, delta: number, status?: string) {
    if (!authToken || !canManage) {
      onOpenAuth();
      return;
    }
    const res = await fetch(`/api/resources/${resource.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${authToken}`,
      },
      body: JSON.stringify({
        quantity: Math.max(0, resource.quantity + delta),
        request_status: status || resource.request_status,
      }),
    });
    if (res.ok) {
      onRefresh();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Shelter & Relief Resource Management</h2>
          <p className="mt-1 text-sm text-slate-600">
            Track shelter capacity, available beds, food/water/medical supplies, and offline occupancy changes.
          </p>
        </div>

        <div className="flex items-center gap-3">
          {offlinePatches.length > 0 && (
            <button
              type="button"
              onClick={handleSyncPatches}
              className="inline-flex items-center gap-2 rounded-lg bg-amber-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-amber-700"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Sync {offlinePatches.length} Offline Shelter Edit(s)</span>
            </button>
          )}
          <div className="relative">
            <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search shelters..."
              className="rounded-lg border border-slate-300 py-2 pr-3 pl-9 text-xs text-slate-900"
            />
          </div>
        </div>
      </div>

      {feedback && (
        <div className="rounded-lg border border-slate-200 bg-slate-100 px-4 py-2.5 text-xs font-medium text-slate-800">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Shelters Table */}
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
          <h3 className="border-b border-slate-100 pb-3 text-base font-semibold text-slate-900">Relief Shelters</h3>
          <div className="mt-3 divide-y divide-slate-100">
            {filteredShelters.map((s) => {
              const patched = offlinePatches.find((p) => p.shelter_id === s.id);
              const displayOcc = patched ? patched.occupancy : s.occupancy;
              const displayBeds = Math.max(0, s.capacity - displayOcc);
              return (
                <div key={s.id} className="py-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900">{s.name}</div>
                      <div className="text-xs text-slate-500">
                        {s.district} · {s.address} · {s.is_simulated ? 'SIMULATED DEMO' : 'LIVE'}
                      </div>
                    </div>
                    <div className="text-right tabular-nums">
                      <div className="text-sm font-bold text-slate-900">
                        {displayBeds} / {s.capacity} beds free
                      </div>
                      <div className="text-xs text-slate-500">
                        Occupancy: {displayOcc} {patched ? '(Offline queued)' : ''}
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOccupancyDelta({ ...s, occupancy: displayOcc }, 10)}
                      className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      +10 Check-in
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOccupancyDelta({ ...s, occupancy: displayOcc }, -10)}
                      className="rounded-md border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      -10 Check-out
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Right: Resources + Register Shelter */}
        <div className="space-y-6 lg:col-span-5">
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
              <Package className="h-4 w-4 text-slate-700" />
              <h3 className="text-base font-semibold text-slate-900">Supply & Medical Inventory</h3>
            </div>
            <ul className="mt-3 divide-y divide-slate-100">
              {resources.map((r) => (
                <li key={r.id} className="py-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{r.item_name}</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {r.quantity} {r.unit}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-slate-500">
                    <span>
                      {r.resource_type} · {r.shelter_name || 'Central Pool'} · {r.request_status}
                    </span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleResourceUpdate(r, 20, 'STOCKED')}
                        className="rounded border border-slate-300 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                      >
                        +20
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResourceUpdate(r, -10, r.quantity - 10 < 20 ? 'REQUESTED' : r.request_status)}
                        className="rounded border border-slate-300 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                      >
                        -10
                      </button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="border-b border-slate-100 pb-3 text-base font-semibold text-slate-900">
              Register New Relief Shelter
            </h3>
            <form onSubmit={handleRegisterShelter} className="mt-3 space-y-3 text-xs">
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Shelter name"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={district}
                  onChange={(e) => setDistrict(e.target.value)}
                  placeholder="District"
                  className="rounded-lg border border-slate-300 px-3 py-2"
                />
                <input
                  type="number"
                  required
                  min={10}
                  value={capacity}
                  onChange={(e) => setCapacity(e.target.value)}
                  placeholder="Capacity"
                  className="rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
                />
              </div>
              <input
                type="text"
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Address"
                className="w-full rounded-lg border border-slate-300 px-3 py-2"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  required
                  value={lat}
                  onChange={(e) => setLat(e.target.value)}
                  placeholder="Latitude"
                  className="rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
                />
                <input
                  type="text"
                  required
                  value={lng}
                  onChange={(e) => setLng(e.target.value)}
                  placeholder="Longitude"
                  className="rounded-lg border border-slate-300 px-3 py-2 tabular-nums"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-lg bg-slate-900 px-4 py-2 font-medium text-white hover:bg-slate-800"
              >
                Register Shelter
              </button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
};
