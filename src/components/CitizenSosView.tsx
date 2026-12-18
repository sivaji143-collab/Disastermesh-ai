import React, { useEffect, useState } from 'react';
import { AlertTriangle, MapPin, Mic, RefreshCw, Send, ShieldAlert } from 'lucide-react';
import { TRANSLATIONS } from '../i18n/translations';
import {
  enqueueOfflineSos,
  getOrCreateDeviceId,
  loadOfflineSosQueue,
  saveOfflineSosQueue,
  sha256Canonical,
} from '../offline/sosQueue';
import type { EmergencyCategory, Language, OfflineQueueItem, ShelterItem } from '../types';

interface CitizenSosViewProps {
  language: Language;
  isOffline: boolean;
  authToken: string | null;
  shelters: ShelterItem[];
  onSynced: () => void;
}

interface AiPreview {
  category: EmergencyCategory;
  urgency_level: string;
  urgency_score: number;
  explanation: string;
  missing_fields: string[];
  ai_engine_mode: string;
}

export const CitizenSosView: React.FC<CitizenSosViewProps> = ({
  language,
  isOffline,
  authToken,
  shelters,
  onSynced,
}) => {
  const t = TRANSLATIONS[language];
  const [deviceId] = useState(() => getOrCreateDeviceId());
  const [category, setCategory] = useState<EmergencyCategory>('FLOOD');
  const [message, setMessage] = useState('');
  const [peopleAffected, setPeopleAffected] = useState('');
  const [manualLocation, setManualLocation] = useState('');
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string>('');
  const [listening, setListening] = useState(false);
  const [queue, setQueue] = useState<OfflineQueueItem[]>(() => loadOfflineSosQueue());
  const [aiPreview, setAiPreview] = useState<AiPreview | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'warn' | 'err'; text: string } | null>(null);

  useEffect(() => {
    setQueue(loadOfflineSosQueue());
  }, []);

  // Auto-sync pending queue when returning online
  useEffect(() => {
    if (!isOffline) {
      const pending = loadOfflineSosQueue().filter(
        (item) => item.local_status === 'PENDING' || item.local_status === 'RETRYING'
      );
      if (pending.length > 0) {
        void syncPendingQueue();
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOffline]);

  function handleCaptureGps() {
    if (!navigator.geolocation) {
      setGpsStatus('Geolocation is not supported in this browser. Enter location manually.');
      return;
    }
    setGpsStatus('Requesting device GPS...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setGpsStatus(`GPS captured (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`);
      },
      (err) => {
        setGpsStatus(`GPS unavailable (${err.message}). Please type a manual landmark.`);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  }

  function handleVoiceInput() {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onerror: () => void;
        onend: () => void;
        start: () => void;
      };
    };
    const Rec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Rec) {
      setFeedback({ type: 'warn', text: 'Browser speech recognition is unavailable here. Please type your message.' });
      return;
    }
    const recognition = new Rec();
    recognition.lang = language === 'te' ? 'te-IN' : language === 'hi' ? 'hi-IN' : 'en-IN';
    recognition.interimResults = false;
    setListening(true);
    recognition.onresult = (event) => {
      const spoken = event.results[0]?.[0]?.transcript || '';
      setMessage((prev) => (prev ? `${prev} ${spoken}` : spoken));
    };
    recognition.onerror = () => {
      setListening(false);
    };
    recognition.onend = () => {
      setListening(false);
    };
    recognition.start();
  }

  async function handlePreviewAi() {
    if (!message.trim()) return;
    if (isOffline) {
      setFeedback({
        type: 'warn',
        text: 'Offline mode active: SOS will use local rule-based classification upon sync or on-device mobile NLP.',
      });
      return;
    }
    try {
      const res = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message, language, has_gps: Boolean(coords) }),
      });
      if (res.ok) {
        const data = (await res.json()) as AiPreview;
        setAiPreview(data);
        setCategory(data.category);
      }
    } catch {
      setFeedback({ type: 'warn', text: 'Could not reach AI preview endpoint; SOS can still be saved offline.' });
    }
  }

  async function handleSubmitSos(e: React.FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (!message.trim()) {
      setFeedback({ type: 'err', text: 'Please enter a short description of the emergency.' });
      return;
    }

    setSubmitting(true);
    try {
      const id = crypto.randomUUID();
      const createdOfflineAt = new Date().toISOString();
      const ttlSeconds = 86400;
      const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString();
      const digest = await sha256Canonical({
        id,
        sender_device_id: deviceId,
        original_message: message.trim(),
        created_offline_at: createdOfflineAt,
      });

      const queueItem: OfflineQueueItem = {
        id,
        sender_device_id: deviceId,
        original_language: language,
        original_message: message.trim(),
        category,
        people_affected: peopleAffected ? Math.max(1, parseInt(peopleAffected, 10) || 1) : null,
        latitude: coords?.lat ?? null,
        longitude: coords?.lng ?? null,
        manual_location: manualLocation.trim(),
        location_quality: coords ? 'ACTUAL' : 'UNAVAILABLE',
        local_status: 'PENDING',
        retry_count: 0,
        hop_count: 0,
        max_hops: 6,
        ttl_seconds: ttlSeconds,
        expires_at: expiresAt,
        payload_sha256: digest,
        created_offline_at: createdOfflineAt,
      };

      const { added, items } = enqueueOfflineSos(queueItem);
      if (!added) {
        setFeedback({ type: 'warn', text: 'Duplicate SOS suppressed: an identical report was created within the last minute.' });
        return;
      }
      setQueue(items);

      if (!isOffline) {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (authToken) headers.Authorization = `Bearer ${authToken}`;
        const res = await fetch('/api/sos', {
          method: 'POST',
          headers,
          body: JSON.stringify(queueItem),
        });
        if (res.ok) {
          const updated = items.map((x) => (x.id === id ? { ...x, local_status: 'SYNCHRONIZED' as const } : x));
          saveOfflineSosQueue(updated);
          setQueue(updated);
          onSynced();
          setFeedback({ type: 'ok', text: `SOS ${id.slice(0, 8)} saved locally and synchronized with the rescue command server.` });
        } else {
          setFeedback({ type: 'warn', text: `SOS ${id.slice(0, 8)} saved locally in offline queue. Server sync will retry.` });
        }
      } else {
        setFeedback({
          type: 'ok',
          text: `Offline SOS ${id.slice(0, 8)} saved locally on this device. It will persist across restarts and sync when online.`,
        });
      }

      setMessage('');
      setPeopleAffected('');
      setAiPreview(null);
    } finally {
      setSubmitting(false);
    }
  }

  async function syncPendingQueue() {
    if (isOffline) {
      setFeedback({ type: 'warn', text: 'Device is currently in Offline Mode. Restore connection to synchronize.' });
      return;
    }
    const current = loadOfflineSosQueue();
    const pending = current.filter((x) => x.local_status === 'PENDING' || x.local_status === 'RETRYING');
    if (pending.length === 0) {
      setFeedback({ type: 'ok', text: 'All local SOS reports are already synchronized.' });
      return;
    }
    setSyncing(true);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/sos/sync', {
        method: 'POST',
        headers,
        body: JSON.stringify({ items: pending }),
      });
      if (!res.ok) throw new Error('Sync failed');
      const data = (await res.json()) as { results: Array<{ id: string; status: string }> };
      const statusMap = new Map(data.results.map((r) => [r.id, r.status]));
      const next = current.map((item) => {
        const resultStatus = statusMap.get(item.id);
        if (!resultStatus) return item;
        if (resultStatus === 'CREATED') return { ...item, local_status: 'SYNCHRONIZED' as const };
        if (resultStatus === 'DUPLICATE_IGNORED') return { ...item, local_status: 'DUPLICATE_IGNORED' as const };
        return { ...item, local_status: 'RETRYING' as const, retry_count: item.retry_count + 1 };
      });
      saveOfflineSosQueue(next);
      setQueue(next);
      onSynced();
      setFeedback({ type: 'ok', text: `Synchronized ${data.results.filter((r) => r.status === 'CREATED').length} queued SOS report(s).` });
    } catch {
      const next = current.map((item) =>
        item.local_status === 'PENDING' || item.local_status === 'RETRYING'
          ? { ...item, local_status: 'RETRYING' as const, retry_count: item.retry_count + 1 }
          : item
      );
      saveOfflineSosQueue(next);
      setQueue(next);
      setFeedback({ type: 'err', text: 'Sync attempt failed; pending SOS reports remain safely queued.' });
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-950 flex items-center gap-2.5">
        <ShieldAlert className="h-4 w-4 shrink-0 text-amber-700" />
        <span>{t.disclaimer112}</span>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left: SOS Creation Form */}
        <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-7">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-xl font-semibold text-slate-900">{t.sosTitle}</h2>
              <p className="mt-1 text-sm text-slate-600">{t.sosSubtitle}</p>
            </div>
            <span className="font-mono text-xs text-slate-500 tabular-nums">Device: {deviceId}</span>
          </div>

          <form onSubmit={handleSubmitSos} className="mt-5 space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700">{t.sosCategoryLabel}</label>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {Object.entries(t.categories).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCategory(key as EmergencyCategory)}
                    className={`rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${
                      category === key
                        ? 'border-red-600 bg-red-50 text-red-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-medium text-slate-700">{t.sosMessageLabel}</label>
                <button
                  type="button"
                  onClick={handleVoiceInput}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    listening ? 'bg-red-100 text-red-800' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <Mic className="h-3.5 w-3.5" />
                  <span>{listening ? 'Listening...' : t.voiceInputBtn}</span>
                </button>
              </div>
              <textarea
                rows={3}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={t.sosMessagePlaceholder}
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-700">{t.sosLocationLabel}</label>
                <input
                  type="text"
                  value={manualLocation}
                  onChange={(e) => setManualLocation(e.target.value)}
                  placeholder={t.sosLocationPlaceholder}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">People Affected (Optional)</label>
                <input
                  type="number"
                  min={1}
                  max={5000}
                  value={peopleAffected}
                  onChange={(e) => setPeopleAffected(e.target.value)}
                  placeholder="e.g. 4"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-slate-900 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleCaptureGps}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <MapPin className="h-3.5 w-3.5" />
                <span>{t.useGpsBtn}</span>
              </button>
              <button
                type="button"
                onClick={handlePreviewAi}
                disabled={!message.trim()}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <span>{t.analyzeAiBtn}</span>
              </button>
              {gpsStatus && <span className="text-xs text-slate-600 tabular-nums">{gpsStatus}</span>}
            </div>

            {aiPreview && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 font-medium text-slate-900">
                  <span>
                    AI Triage Suggestion: {aiPreview.urgency_level} ({aiPreview.urgency_score}/100)
                  </span>
                  <span className="font-mono text-slate-500">{aiPreview.ai_engine_mode}</span>
                </div>
                <p className="mt-1.5 text-slate-700">{aiPreview.explanation}</p>
                {aiPreview.missing_fields.length > 0 && (
                  <p className="mt-1 text-slate-500">Missing info (not fabricated): {aiPreview.missing_fields.join(', ')}</p>
                )}
                <p className="mt-1.5 font-medium text-amber-800">{t.aiHumanNotice}</p>
              </div>
            )}

            {feedback && (
              <div
                className={`rounded-lg px-3.5 py-2.5 text-xs font-medium ${
                  feedback.type === 'ok'
                    ? 'bg-emerald-50 text-emerald-800'
                    : feedback.type === 'warn'
                    ? 'bg-amber-50 text-amber-800'
                    : 'bg-red-50 text-red-800'
                }`}
              >
                {feedback.text}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-red-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              <span>{submitting ? 'Saving...' : t.submitSosBtn}</span>
            </button>
          </form>
        </section>

        {/* Right: Offline Queue + Nearby Shelters */}
        <div className="space-y-6 lg:col-span-5">
          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <h3 className="text-base font-semibold text-slate-900">{t.mySosTitle}</h3>
              <button
                type="button"
                onClick={syncPendingQueue}
                disabled={syncing || isOffline}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                <span>{t.syncNowBtn}</span>
              </button>
            </div>

            {queue.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">{t.emptyQueue}</p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100">
                {queue.slice(0, 6).map((item) => (
                  <li key={item.id} className="py-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-medium text-slate-900 tabular-nums">
                        {item.id.slice(0, 8)} · {item.category}
                      </span>
                      <span
                        className={`font-medium ${
                          item.local_status === 'SYNCHRONIZED'
                            ? 'text-emerald-700'
                            : item.local_status === 'EXPIRED'
                            ? 'text-red-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {item.local_status}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-slate-700">{item.original_message}</p>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-slate-500 tabular-nums">
                      <span>{new Date(item.created_offline_at).toLocaleTimeString()}</span>
                      <span>·</span>
                      <span>Retries: {item.retry_count}</span>
                      <span>·</span>
                      <span>GPS: {item.location_quality}</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-5">
            <h3 className="border-b border-slate-100 pb-3 text-base font-semibold text-slate-900">
              {t.nearbySheltersTitle}
            </h3>
            <ul className="mt-3 divide-y divide-slate-100">
              {shelters.slice(0, 4).map((s) => (
                <li key={s.id} className="py-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-medium text-slate-900">{s.name}</div>
                      <div className="text-xs text-slate-500">
                        {s.district} · {s.address}
                      </div>
                    </div>
                    <div className="text-right text-xs tabular-nums">
                      <div className="font-semibold text-slate-900">{s.available_beds} beds</div>
                      <div className={s.status === 'OPEN' ? 'text-emerald-700' : 'text-amber-700'}>{s.status}</div>
                    </div>
                  </div>
                </li>
              ))}
              {shelters.length === 0 && (
                <li className="py-6 text-center text-xs text-slate-500">
                  <AlertTriangle className="mx-auto mb-1 h-4 w-4 text-slate-400" />
                  No shelter records loaded.
                </li>
              )}
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
};
