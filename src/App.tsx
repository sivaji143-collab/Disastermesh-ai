import React, { useCallback, useEffect, useState } from 'react';
import { LogOut, Wifi, WifiOff } from 'lucide-react';
import { TRANSLATIONS } from './i18n/translations';
import { AuthModal } from './components/AuthModal';
import { CommandCenterView } from './components/CommandCenterView';
import { CitizenSosView } from './components/CitizenSosView';
import { VolunteerOpsView } from './components/VolunteerOpsView';
import { SheltersView } from './components/SheltersView';
import { MeshSimulatorView } from './components/MeshSimulatorView';
import type {
  Language,
  RescueTaskItem,
  ResourceItem,
  ShelterItem,
  SosReport,
  UserProfile,
  VolunteerItem,
} from './types';

type ActiveTab = 'command' | 'citizen' | 'volunteer' | 'shelters' | 'simulator';

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('command');
  const [language, setLanguage] = useState<Language>('en');
  const [browserOnline, setBrowserOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [simulatedOutage, setSimulatedOutage] = useState(false);

  // Session token kept strictly in React memory (never localStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const [reports, setReports] = useState<SosReport[]>([]);
  const [shelters, setShelters] = useState<ShelterItem[]>([]);
  const [resources, setResources] = useState<ResourceItem[]>([]);
  const [volunteers, setVolunteers] = useState<VolunteerItem[]>([]);
  const [tasks, setTasks] = useState<RescueTaskItem[]>([]);
  const [loading, setLoading] = useState(true);

  const isOffline = !browserOnline || simulatedOutage;
  const t = TRANSLATIONS[language];

  useEffect(() => {
    const onOnline = () => setBrowserOnline(true);
    const onOffline = () => setBrowserOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const refreshData = useCallback(async () => {
    if (isOffline) {
      setLoading(false);
      return;
    }
    try {
      const headers: Record<string, string> = {};
      if (authToken) headers.Authorization = `Bearer ${authToken}`;

      const [sosRes, shRes, resRes, volRes, taskRes] = await Promise.all([
        fetch('/api/sos?limit=100', { headers }),
        fetch('/api/shelters', { headers }),
        fetch('/api/resources', { headers }),
        fetch('/api/volunteers', { headers }),
        fetch('/api/tasks', { headers }),
      ]);

      if (sosRes.ok) {
        const d = (await sosRes.json()) as { reports: SosReport[] };
        setReports(d.reports);
      }
      if (shRes.ok) {
        const d = (await shRes.json()) as { shelters: ShelterItem[] };
        setShelters(d.shelters);
      }
      if (resRes.ok) {
        const d = (await resRes.json()) as { resources: ResourceItem[] };
        setResources(d.resources);
      }
      if (volRes.ok) {
        const d = (await volRes.json()) as { volunteers: VolunteerItem[] };
        setVolunteers(d.volunteers);
      }
      if (taskRes.ok) {
        const d = (await taskRes.json()) as { tasks: RescueTaskItem[] };
        setTasks(d.tasks);
      }
    } finally {
      setLoading(false);
    }
  }, [authToken, isOffline]);

  useEffect(() => {
    void refreshData();
  }, [refreshData]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar Contract: 3 single-line zones */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
          <a
            href="#top"
            onClick={(e) => { e.preventDefault(); setActiveTab('command'); }}
            className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            {t.appName}
          </a>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            {(
              [
                ['command', t.navCommand],
                ['citizen', t.navCitizen],
                ['volunteer', t.navVolunteer],
                ['shelters', t.navShelters],
                ['simulator', t.navSimulator],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setActiveTab(key)}
                className={`whitespace-nowrap shrink-0 border-b-2 py-1 transition-colors ${
                  activeTab === key
                    ? 'border-slate-900 text-slate-900'
                    : 'border-transparent hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            {user ? (
              <button
                type="button"
                onClick={() => { setAuthToken(null); setUser(null); }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-900 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>{user.full_name} · {t.signOut}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setAuthModalOpen(true)}
                className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
              >
                {t.signIn}
              </button>
            )}
          </div>
        </div>

        {/* Mobile Nav Row */}
        <div className="flex gap-2 overflow-x-auto border-t border-slate-100 px-4 py-2 md:hidden">
          {(
            [
              ['command', t.navCommand],
              ['citizen', t.navCitizen],
              ['volunteer', t.navVolunteer],
              ['shelters', t.navShelters],
              ['simulator', t.navSimulator],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                activeTab === key ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {/* Workspace Toolbar: Tagline, Language Selector, Real/Simulated Network State */}
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-2.5 text-xs sm:px-6">
          <div className="text-slate-600">{t.tagline}</div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
              {(
                [
                  ['en', 'EN'],
                  ['te', 'తెలుగు'],
                  ['hi', 'हिन्दी'],
                ] as const
              ).map(([code, label]) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLanguage(code)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    language === code ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setSimulatedOutage((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                isOffline
                  ? 'border-amber-300 bg-amber-50 text-amber-900'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}
            >
              {isOffline ? <WifiOff className="h-3.5 w-3.5" /> : <Wifi className="h-3.5 w-3.5" />}
              <span>{isOffline ? `${t.offlineLabel} (${t.goOnline})` : `${t.onlineLabel} · ${t.simulateOffline}`}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {loading ? (
          <div className="space-y-4">
            <div className="h-24 animate-pulse rounded-xl bg-slate-200" />
            <div className="h-80 animate-pulse rounded-xl bg-slate-200" />
          </div>
        ) : activeTab === 'command' ? (
          <CommandCenterView
            user={user}
            authToken={authToken}
            reports={reports}
            shelters={shelters}
            volunteers={volunteers}
            onOpenAuth={() => setAuthModalOpen(true)}
            onRefresh={() => void refreshData()}
          />
        ) : activeTab === 'citizen' ? (
          <CitizenSosView
            language={language}
            isOffline={isOffline}
            authToken={authToken}
            shelters={shelters}
            onSynced={() => void refreshData()}
          />
        ) : activeTab === 'volunteer' ? (
          <VolunteerOpsView
            user={user}
            authToken={authToken}
            tasks={tasks}
            reports={reports}
            volunteers={volunteers}
            onOpenAuth={() => setAuthModalOpen(true)}
            onRefresh={() => void refreshData()}
          />
        ) : activeTab === 'shelters' ? (
          <SheltersView
            user={user}
            authToken={authToken}
            isOffline={isOffline}
            shelters={shelters}
            resources={resources}
            onOpenAuth={() => setAuthModalOpen(true)}
            onRefresh={() => void refreshData()}
          />
        ) : (
          <MeshSimulatorView
            isOffline={isOffline}
            onToggleOffline={() => setSimulatedOutage((v) => !v)}
            onRefresh={() => void refreshData()}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-4 text-center text-xs text-slate-500">
        DisasterMesh AI · {t.disclaimer112}
      </footer>

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={(token, loggedInUser) => {
          setAuthToken(token);
          setUser(loggedInUser);
          void refreshData();
        }}
        language={language}
      />
    </div>
  );
}
