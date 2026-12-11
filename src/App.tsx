import { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { LogIn, LogOut } from 'lucide-react';
import { DatasetProfileView } from './components/DatasetProfileView';
import { DatasetUploader } from './components/DatasetUploader';
import { RecommendationsView } from './components/RecommendationsView';
import { SavedAnalysesPanel } from './components/SavedAnalysesPanel';
import {
  createSavedAnalysis,
  deleteSavedAnalysis,
  listUserAnalyses,
  renameSavedAnalysis,
  updateSavedAnalysisRecommendations,
  upsertUserProfile,
  type SavedAnalysis,
} from './lib/analyses';
import { auth, googleProvider } from './lib/firebase';
import {
  extractExcelSheet,
  parseDatasetFile,
  type ParsedTabularData,
} from './lib/parser';
import { profileDataset } from './lib/profiler';
import type { DatasetProfile, GeminiRecommendations } from './types/analytics';

function extractFriendlyFirebaseError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(raw) as { error?: string };
    if (parsed.error) return parsed.error;
  } catch {
    // Plain error string
  }
  return raw;
}

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [parsedData, setParsedData] = useState<ParsedTabularData | null>(null);
  const [fileSizeBytes, setFileSizeBytes] = useState<number | null>(null);
  const [profile, setProfile] = useState<DatasetProfile | null>(null);
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  const [businessContext, setBusinessContext] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [recommendations, setRecommendations] = useState<GeminiRecommendations | null>(null);

  const [savedAnalyses, setSavedAnalyses] = useState<SavedAnalysis[]>([]);
  const [savedLoading, setSavedLoading] = useState(false);
  const [savedError, setSavedError] = useState<string | null>(null);
  const [activeAnalysisId, setActiveAnalysisId] = useState<string | null>(null);
  const [savingCloud, setSavingCloud] = useState(false);

  // Automatic dark mode synced to OS/browser preference
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = (isDark: boolean) => {
      document.documentElement.classList.toggle('dark', isDark);
    };
    applyTheme(media.matches);
    const handler = (event: MediaQueryListEvent) => applyTheme(event.matches);
    media.addEventListener('change', handler);
    return () => media.removeEventListener('change', handler);
  }, []);

  // Auth listener (non-blocking: guest upload works without login)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);

      if (!firebaseUser) {
        setSavedAnalyses([]);
        setActiveAnalysisId(null);
        setSavedError(null);
        return;
      }

      setAuthError(null);
      setSavedLoading(true);
      setSavedError(null);

      void (async () => {
        try {
          await upsertUserProfile(firebaseUser);
          const list = await listUserAnalyses(firebaseUser.uid);
          setSavedAnalyses(list);
        } catch (err) {
          setSavedError(extractFriendlyFirebaseError(err));
        } finally {
          setSavedLoading(false);
        }
      })();
    });

    return unsubscribe;
  }, []);

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: unknown) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code)
          : '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError('Sign-in was cancelled. You can continue using the app or try again.');
      } else if (code === 'auth/popup-blocked') {
        setAuthError(
          'Sign-in popup was blocked by your browser. Please allow popups for this site and try again.',
        );
      } else {
        setAuthError(
          err instanceof Error ? err.message : 'Unable to sign in with Google right now.',
        );
      }
    } finally {
      setSigningIn(false);
    }
  };

  const handleLogout = async () => {
    await signOut(auth);
    setActiveAnalysisId(null);
    setSavedAnalyses([]);
    setSavedError(null);
  };

  const handleFileSelected = async (file: File) => {
    setParsing(true);
    setParseError(null);
    setAiError(null);
    setRecommendations(null);
    setActiveAnalysisId(null);

    try {
      const parsed = await parseDatasetFile(file);
      const nextProfile = profileDataset({
        fileName: parsed.fileName,
        sheetName: parsed.activeSheet,
        headers: parsed.headers,
        rows: parsed.rows,
      });
      setParsedData(parsed);
      setFileSizeBytes(file.size);
      setProfile(nextProfile);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Unable to parse the selected file.';
      setParseError(message);
    } finally {
      setParsing(false);
    }
  };

  const handleSelectSheet = (sheetName: string) => {
    if (!parsedData?.workbook) return;
    setParseError(null);
    setAiError(null);
    setRecommendations(null);
    setActiveAnalysisId(null);

    try {
      const extracted = extractExcelSheet(
        parsedData.workbook,
        sheetName,
        parsedData.fileName,
      );
      const nextProfile = profileDataset({
        fileName: extracted.fileName,
        sheetName: extracted.activeSheet,
        headers: extracted.headers,
        rows: extracted.rows,
      });
      setParsedData(extracted);
      setProfile(nextProfile);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : `Could not read sheet "${sheetName}".`;
      setParseError(message);
    }
  };

  const handleClearDataset = () => {
    setParsedData(null);
    setFileSizeBytes(null);
    setProfile(null);
    setParseError(null);
    setRecommendations(null);
    setAiError(null);
    setActiveAnalysisId(null);
  };

  const handleSaveCurrentAnalysis = async () => {
    if (!user || !profile) return;
    setSavingCloud(true);
    setSavedError(null);

    try {
      if (activeAnalysisId) {
        if (recommendations) {
          await updateSavedAnalysisRecommendations({
            analysisId: activeAnalysisId,
            businessContext,
            recommendations,
          });
          setSavedAnalyses((prev) =>
            prev.map((item) =>
              item.id === activeAnalysisId
                ? {
                    ...item,
                    businessContext,
                    hasRecommendations: true,
                    recommendations,
                    updatedAtMs: Date.now(),
                  }
                : item,
            ),
          );
        }
        return;
      }

      const created = await createSavedAnalysis({
        uid: user.uid,
        profile,
        businessContext,
        recommendations,
      });
      setSavedAnalyses((prev) => [created, ...prev]);
      setActiveAnalysisId(created.id);
    } catch (err) {
      setSavedError(extractFriendlyFirebaseError(err));
    } finally {
      setSavingCloud(false);
    }
  };

  const handleSelectSavedAnalysis = (item: SavedAnalysis) => {
    setParseError(null);
    setAiError(null);
    setParsedData(null);
    setFileSizeBytes(null);
    setProfile(item.profile);
    setBusinessContext(item.businessContext);
    setRecommendations(item.recommendations);
    setActiveAnalysisId(item.id);
  };

  const handleRenameSavedAnalysis = async (id: string, title: string) => {
    setSavedError(null);
    try {
      const cleanTitle = await renameSavedAnalysis(id, title);
      setSavedAnalyses((prev) =>
        prev.map((item) =>
          item.id === id ? { ...item, title: cleanTitle, updatedAtMs: Date.now() } : item,
        ),
      );
    } catch (err) {
      setSavedError(extractFriendlyFirebaseError(err));
    }
  };

  const handleDeleteSavedAnalysis = async (id: string) => {
    setSavedError(null);
    try {
      await deleteSavedAnalysis(id);
      setSavedAnalyses((prev) => prev.filter((item) => item.id !== id));
      if (activeAnalysisId === id) {
        setActiveAnalysisId(null);
      }
    } catch (err) {
      setSavedError(extractFriendlyFirebaseError(err));
    }
  };

  const handleGenerateRecommendations = async () => {
    if (!profile) return;
    setAiLoading(true);
    setAiError(null);

    try {
      const res = await fetch('/api/recommendations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profile,
          businessContext,
        }),
      });

      const payload = (await res.json()) as GeminiRecommendations & { error?: string };
      if (!res.ok) {
        throw new Error(payload.error || `Server error (${res.status})`);
      }

      setRecommendations(payload);

      if (user && activeAnalysisId) {
        try {
          await updateSavedAnalysisRecommendations({
            analysisId: activeAnalysisId,
            businessContext,
            recommendations: payload,
          });
          setSavedAnalyses((prev) =>
            prev.map((item) =>
              item.id === activeAnalysisId
                ? {
                    ...item,
                    businessContext,
                    hasRecommendations: true,
                    recommendations: payload,
                    updatedAtMs: Date.now(),
                  }
                : item,
            ),
          );
        } catch (saveErr) {
          setSavedError(extractFriendlyFirebaseError(saveErr));
        }
      }
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Failed to communicate with the recommendation service.';
      setAiError(message);
    } finally {
      setAiLoading(false);
    }
  };

  const displayName = user ? user.displayName || user.email || 'Analyst' : null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 flex flex-col">
      <header className="sticky top-0 z-20 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-sm">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 py-3.5 flex items-center justify-between gap-8">
          <a
            href="#upload"
            className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            AI-Powered Data Analytics Advisor
          </a>

          <nav
            aria-label="Workspace sections"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-400"
          >
            <a
              href="#upload"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Upload
            </a>
            {profile && (
              <>
                <a
                  href="#profile"
                  className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
                >
                  Profile
                </a>
                <a
                  href="#issues"
                  className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
                >
                  Issues
                </a>
                <a
                  href="#preview"
                  className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
                >
                  Preview
                </a>
                <a
                  href="#recommendations"
                  className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
                >
                  Advisor
                </a>
              </>
            )}
            <a
              href="#saved"
              className="hover:text-slate-900 dark:hover:text-slate-100 transition-colors whitespace-nowrap shrink-0"
            >
              Saved
            </a>
          </nav>

          <div className="flex items-center gap-4 shrink-0">
            {!authReady ? (
              <span className="text-xs text-slate-400 dark:text-slate-500 whitespace-nowrap">
                Checking session...
              </span>
            ) : user ? (
              <>
                <span className="hidden sm:inline text-sm text-slate-600 dark:text-slate-300 truncate max-w-[200px]">
                  Signed in as{' '}
                  <span className="font-medium text-slate-900 dark:text-slate-100">
                    {displayName}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Log out</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={signingIn}
                onClick={() => void handleGoogleSignIn()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>{signingIn ? 'Signing in...' : 'Sign in'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 py-8 sm:py-10 space-y-10">
        <DatasetUploader
          onFileSelected={handleFileSelected}
          fileName={profile?.fileName ?? null}
          fileSizeBytes={fileSizeBytes}
          sheetNames={parsedData?.sheetNames ?? []}
          activeSheet={profile?.sheetName ?? parsedData?.activeSheet}
          onSelectSheet={handleSelectSheet}
          onClearDataset={handleClearDataset}
          error={parseError}
          parsing={parsing}
        />

        {profile ? (
          <>
            <DatasetProfileView profile={profile} />
            <RecommendationsView
              businessContext={businessContext}
              onBusinessContextChange={setBusinessContext}
              onGenerate={handleGenerateRecommendations}
              loading={aiLoading}
              error={aiError}
              recommendations={recommendations}
            />
          </>
        ) : (
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-8 sm:p-10">
            <div className="max-w-2xl space-y-3">
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Ready for any tabular dataset
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                Upload a spreadsheet above without needing an account to inspect column
                distributions, detect missingness, class imbalance, label inconsistencies, skewness,
                outliers, and generate ranked algorithm recommendations. Sign in anytime to save
                analyses to your cloud history.
              </p>
            </div>
          </section>
        )}

        <SavedAnalysesPanel
          isAuthenticated={Boolean(user)}
          signingIn={signingIn}
          authError={authError}
          onSignIn={() => void handleGoogleSignIn()}
          analyses={savedAnalyses}
          loading={savedLoading}
          error={savedError}
          activeAnalysisId={activeAnalysisId}
          hasActiveProfile={Boolean(profile)}
          saving={savingCloud}
          onSaveCurrent={() => void handleSaveCurrentAnalysis()}
          onSelectAnalysis={handleSelectSavedAnalysis}
          onRenameAnalysis={handleRenameSavedAnalysis}
          onDeleteAnalysis={handleDeleteSavedAnalysis}
        />
      </main>
    </div>
  );
}
