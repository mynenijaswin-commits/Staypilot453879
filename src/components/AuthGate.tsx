import { useState } from 'react';
import { Building2, ShieldCheck, QrCode, LineChart, AlertCircle } from 'lucide-react';
import { signInWithGoogle } from '../firebase';

export function AuthGate() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSignIn() {
    setError('');
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in was cancelled or blocked.';
      setError(msg.replace(/^Firebase:\s*/i, ''));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 grid lg:grid-cols-2">
      <div className="hidden lg:flex flex-col justify-between bg-[#0b192c] text-white p-12 border-r border-slate-800">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-teal-600 flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5 text-white" />
          </div>
          <span className="text-lg font-bold tracking-tight whitespace-nowrap">StayPilot</span>
        </div>

        <div className="max-w-lg">
          <h1 className="text-4xl font-bold tracking-tight leading-tight text-balance">
            One platform. Any property. Anywhere.
          </h1>
          <p className="mt-4 text-slate-300 text-base leading-relaxed">
            Run hotels, hostels, rooms, beds, reservations, guests, staff, and finances from a single isolated workspace backed by your own Firebase database.
          </p>

          <div className="mt-10 grid gap-5 border-t border-white/10 pt-8">
            <div className="flex items-start gap-3">
              <ShieldCheck className="w-5 h-5 text-teal-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold">Private workspace isolation</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Every property, guest record, and booking is secured by strict per-account Firestore rules.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <QrCode className="w-5 h-5 text-teal-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold">Signed QR check-in passes</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Issue HMAC-signed guest passes and check arrivals in seconds using your webcam or code lookup.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <LineChart className="w-5 h-5 text-teal-400 shrink-0 mt-0.5" />
              <div>
                <p className="text-sm font-semibold">Real-time financials & AI Copilot</p>
                <p className="text-xs text-slate-400 mt-0.5">
                  Track ADR, RevPAR, channel mix, net margin, and draft guest messages or pricing plans on demand.
                </p>
              </div>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-400">StayPilot Hospitality OS</p>
      </div>

      <div className="flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-8">
          <div className="flex items-center gap-2.5 lg:hidden mb-6">
            <div className="w-8 h-8 rounded-lg bg-[#0b192c] dark:bg-teal-600 flex items-center justify-center">
              <Building2 className="w-4 h-4 text-white" />
            </div>
            <span className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">StayPilot</span>
          </div>

          <h2 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Sign in to your workspace
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-2 leading-relaxed">
            Continue with Google to open your private StayPilot database. No external Supabase credentials required.
          </p>

          {error && (
            <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-2.5 text-xs text-red-700 dark:text-red-300">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <button
            type="button"
            onClick={handleSignIn}
            disabled={loading}
            className="mt-6 w-full flex items-center justify-center gap-3 px-4 py-3 rounded-lg bg-[#0b192c] dark:bg-teal-600 text-white text-sm font-semibold hover:opacity-95 disabled:opacity-60 transition-opacity cursor-pointer whitespace-nowrap"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
              <path fill="#fff" d="M21.35 11.1H12v2.9h5.35c-.25 1.5-1.7 4.4-5.35 4.4-3.2 0-5.85-2.65-5.85-5.9S8.8 6.6 12 6.6c1.85 0 3.05.8 3.75 1.45l2.55-2.45C16.65 4.05 14.55 3.1 12 3.1 7.05 3.1 3 7.15 3 12.1s4.05 9 9 9c5.2 0 8.65-3.65 8.65-8.8 0-.6-.05-1.05-.15-1.2z" />
            </svg>
            {loading ? 'Signing in…' : 'Continue with Google'}
          </button>

          <p className="mt-6 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            Your workspace data is stored directly inside your provisioned Firebase Firestore project under your signed-in Google account.
          </p>
        </div>
      </div>
    </div>
  );
}
