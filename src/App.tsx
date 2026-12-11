import { useEffect, useState } from 'react';
import { LogOut } from 'lucide-react';
import { AuthScreen } from './components/AuthScreen';
import { DatasetProfileView } from './components/DatasetProfileView';
import { DatasetUploader } from './components/DatasetUploader';
import { RecommendationsView } from './components/RecommendationsView';
import { clearSession, getSession, type SessionUser } from './lib/auth';
import {
  extractExcelSheet,
  parseDatasetFile,
  type ParsedTabularData,
} from './lib/parser';
import { profileDataset } from './lib/profiler';
import type { DatasetProfile, GeminiRecommendations } from './types/analytics';

export default function App() {
  const [user, setUser] = useState<SessionUser | null>(() => getSession());
  const [parsedData, setParsedData] = useState<ParsedTabularData | null>(null);
  const [fileSizeBytes, setFileSizeBytes] = useState<number | null>(null);
  const [profile, setProfile] = useState<DatasetProfile | null>(null);
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);

  const [businessContext, setBusinessContext] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [recommendations, setRecommendations] = useState<GeminiRecommendations | null>(null);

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

  const handleLogout = () => {
    clearSession();
    setUser(null);
    setParsedData(null);
    setFileSizeBytes(null);
    setProfile(null);
    setParseError(null);
    setRecommendations(null);
    setAiError(null);
    setBusinessContext('');
  };

  const handleFileSelected = async (file: File) => {
    setParsing(true);
    setParseError(null);
    setAiError(null);
    setRecommendations(null);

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

  if (!user) {
    return <AuthScreen onAuthenticated={setUser} />;
  }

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

          {profile && (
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
            </nav>
          )}

          <div className="flex items-center gap-4 shrink-0">
            <span className="hidden sm:inline text-sm text-slate-600 dark:text-slate-300 truncate max-w-[200px]">
              Signed in as <span className="font-medium text-slate-900 dark:text-slate-100">{user.name}</span>
            </span>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Log out</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-7xl px-4 sm:px-6 py-8 sm:py-10 space-y-10">
        <DatasetUploader
          onFileSelected={handleFileSelected}
          fileName={parsedData?.fileName ?? null}
          fileSizeBytes={fileSizeBytes}
          sheetNames={parsedData?.sheetNames ?? []}
          activeSheet={parsedData?.activeSheet}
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
                Upload a spreadsheet above to inspect column distributions, detect missingness,
                class imbalance, label inconsistencies, skewness, outliers, and strong feature
                correlations. Once profiled, generate tailored analytical objectives and ranked
                algorithm recommendations.
              </p>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
