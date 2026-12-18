import React, { useEffect, useState } from 'react';
import { X, ShieldCheck } from 'lucide-react';
import type { Language, UserProfile } from '../types';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onAuthenticated: (token: string, user: UserProfile) => void;
  language: Language;
}

export const AuthModal: React.FC<AuthModalProps> = ({ open, onClose, onAuthenticated, language }) => {
  const [mode, setMode] = useState<'login' | 'register' | 'bootstrap'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'CITIZEN' | 'VOLUNTEER'>('CITIZEN');
  const [skillsText, setSkillsText] = useState('First Aid, Boat Evacuation');
  const [locationConsent, setLocationConsent] = useState(false);
  const [adminRole, setAdminRole] = useState<'RESCUE_COORDINATOR' | 'ADMIN'>('RESCUE_COORDINATOR');
  const [passcode, setPasscode] = useState('');
  const [adminClaimed, setAdminClaimed] = useState(true);
  const [envPasscodeConfigured, setEnvPasscodeConfigured] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    fetch('/api/auth/bootstrap-status')
      .then((r) => r.json())
      .then((data: { admin_claimed: boolean; env_passcode_configured: boolean }) => {
        setAdminClaimed(data.admin_claimed);
        setEnvPasscodeConfigured(data.env_passcode_configured);
      })
      .catch(() => {});
  }, [open]);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      let endpoint = '/api/auth/login';
      let body: Record<string, unknown> = { email, password };

      if (mode === 'register') {
        endpoint = '/api/auth/register';
        body = {
          full_name: fullName,
          email,
          phone,
          password,
          role,
          preferred_language: language,
          location_consent: locationConsent,
          skills: skillsText.split(',').map((s) => s.trim()).filter(Boolean),
        };
      } else if (mode === 'bootstrap') {
        endpoint = '/api/auth/bootstrap-admin';
        body = {
          full_name: fullName,
          email,
          password,
          role: adminRole,
          passcode: passcode || undefined,
        };
      }

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Authentication failed.');
        return;
      }
      onAuthenticated(data.token, data.user);
      onClose();
    } catch {
      setError('Network error while connecting to authentication service.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h2 className="text-lg font-semibold text-slate-900">DisasterMesh Account Access</h2>
            <p className="mt-1 text-xs text-slate-500">
              Role-verified access for Citizens, Volunteers, and Rescue Coordinators.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            aria-label="Close authentication modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => { setMode('login'); setError(''); }}
            className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              mode === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => { setMode('register'); setError(''); }}
            className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              mode === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Register
          </button>
          {(!adminClaimed || envPasscodeConfigured) && (
            <button
              type="button"
              onClick={() => { setMode('bootstrap'); setError(''); }}
              className={`flex-1 rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                mode === 'bootstrap' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Claim Coordinator
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          {mode !== 'login' && (
            <div>
              <label className="block text-xs font-medium text-slate-700">Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Aarav Sharma"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700">Email Address</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="responder@example.org"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          {mode === 'register' && (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700">Role</label>
                  <select
                    value={role}
                    onChange={(e) => setRole(e.target.value as 'CITIZEN' | 'VOLUNTEER')}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  >
                    <option value="CITIZEN">Citizen</option>
                    <option value="VOLUNTEER">Volunteer</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700">Phone (Optional)</label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 00000"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
              </div>

              {role === 'VOLUNTEER' && (
                <div>
                  <label className="block text-xs font-medium text-slate-700">Skills (comma separated)</label>
                  <input
                    type="text"
                    value={skillsText}
                    onChange={(e) => setSkillsText(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
              )}

              <label className="flex items-start gap-2 pt-1 text-xs text-slate-600">
                <input
                  type="checkbox"
                  checked={locationConsent}
                  onChange={(e) => setLocationConsent(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300"
                />
                <span>Consent to share live GPS coordinates with verified rescue coordinators when available.</span>
              </label>
            </>
          )}

          {mode === 'bootstrap' && (
            <div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
              <div className="flex items-center gap-2 text-xs font-medium text-amber-900">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>First-Run Coordinator / Admin Setup</span>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700">Authority Role</label>
                <select
                  value={adminRole}
                  onChange={(e) => setAdminRole(e.target.value as 'RESCUE_COORDINATOR' | 'ADMIN')}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="RESCUE_COORDINATOR">Rescue Coordinator</option>
                  <option value="ADMIN">System Admin</option>
                </select>
              </div>
              {envPasscodeConfigured && (
                <div>
                  <label className="block text-xs font-medium text-slate-700">Server Admin Passcode</label>
                  <input
                    type="password"
                    required
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  />
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700">Password (min 8 characters)</label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-50"
          >
            {loading
              ? 'Processing...'
              : mode === 'login'
              ? 'Sign In'
              : mode === 'register'
              ? 'Create Account'
              : 'Claim Coordinator Account'}
          </button>
        </form>
      </div>
    </div>
  );
};
