import { useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { AlertCircle, ArrowRight } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';

export function AuthScreen() {
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleGoogleSignIn = async () => {
    setError(null);
    setSubmitting(true);

    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setError('Sign-in was cancelled. Click the button below whenever you are ready.');
      } else if (code === 'auth/popup-blocked') {
        setError('Sign-in popup was blocked by your browser. Please allow popups for this site and try again.');
      } else {
        const message =
          err instanceof Error ? err.message : 'Unable to sign in with Google right now.';
        setError(message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 flex flex-col">
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm">
        <div className="mx-auto max-w-6xl px-6 py-4 flex items-center justify-between gap-8">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
            AI-Powered Data Analytics Advisor
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap shrink-0">
            Browser Profiling · Cloud History
          </span>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-6xl px-6 py-12 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        <section className="lg:col-span-7 space-y-8">
          <div className="space-y-4">
            <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-[1.15] text-balance">
              Turn raw spreadsheets into a rigorous modeling strategy.
            </h1>
            <p className="text-base text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl">
              Upload any CSV, TSV, or Excel workbook. Your dataset is profiled locally in your
              browser for missingness, skewness, outliers, and correlations, then saved securely to
              your workspace alongside tailored AI algorithm rankings.
            </p>
          </div>

          <div className="border-t border-slate-200 dark:border-slate-800 pt-8 grid grid-cols-1 sm:grid-cols-3 gap-6">
            <div className="space-y-1.5">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                01. Local Profiling
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Column types, summary statistics, IQR outliers, and Pearson correlations computed
                in-browser.
              </p>
            </div>
            <div className="space-y-1.5">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                02. Tailored Rankings
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Structured objectives, ranked algorithms, statistical tests, and concrete business
                applications.
              </p>
            </div>
            <div className="space-y-1.5">
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                03. Cloud Persistence
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Save dataset profiles and AI recommendations to your private account across
                sessions.
              </p>
            </div>
          </div>
        </section>

        <section className="lg:col-span-5">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-sm space-y-6">
            <div>
              <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
                Sign in to your workspace
              </h2>
              <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                Continue with your Google account to profile datasets and access your saved
                analyses.
              </p>
            </div>

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-3 text-sm text-red-700 dark:text-red-300"
              >
                <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleGoogleSignIn()}
              className="w-full inline-flex items-center justify-center gap-3 rounded-lg bg-indigo-600 px-4 py-3 text-sm font-medium text-white hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 disabled:opacity-60 transition-colors cursor-pointer"
            >
              <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="currentColor"
                  d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27 3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10 5.35 0 9.25-3.67 9.25-9.09 0-1.15-.15-1.81-.15-1.81Z"
                />
              </svg>
              <span>{submitting ? 'Signing in...' : 'Continue with Google'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}
