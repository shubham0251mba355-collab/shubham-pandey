import { useState } from 'react';
import {
  AlertCircle,
  BookmarkCheck,
  Check,
  Edit3,
  FolderOpen,
  LogIn,
  Trash2,
  X,
} from 'lucide-react';
import type { SavedAnalysis } from '../lib/analyses';

interface SavedAnalysesPanelProps {
  isAuthenticated: boolean;
  signingIn: boolean;
  authError: string | null;
  onSignIn: () => void;
  analyses: SavedAnalysis[];
  loading: boolean;
  error: string | null;
  activeAnalysisId: string | null;
  hasActiveProfile: boolean;
  saving: boolean;
  onSaveCurrent: () => void;
  onSelectAnalysis: (analysis: SavedAnalysis) => void;
  onRenameAnalysis: (id: string, title: string) => Promise<void>;
  onDeleteAnalysis: (id: string) => Promise<void>;
}

function formatDate(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function SavedAnalysesPanel({
  isAuthenticated,
  signingIn,
  authError,
  onSignIn,
  analyses,
  loading,
  error,
  activeAnalysisId,
  hasActiveProfile,
  saving,
  onSaveCurrent,
  onSelectAnalysis,
  onRenameAnalysis,
  onDeleteAnalysis,
}: SavedAnalysesPanelProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  const startRename = (item: SavedAnalysis) => {
    setEditingId(item.id);
    setDraftTitle(item.title);
  };

  const commitRename = async (id: string) => {
    const trimmed = draftTitle.trim();
    if (!trimmed) {
      setEditingId(null);
      return;
    }
    setBusyId(id);
    try {
      await onRenameAnalysis(id, trimmed);
      setEditingId(null);
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (id: string) => {
    setBusyId(id);
    try {
      await onDeleteAnalysis(id);
    } finally {
      setBusyId(null);
    }
  };

  if (!isAuthenticated) {
    return (
      <section
        id="saved"
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
              Cloud History (Optional)
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              You can upload, profile, and generate AI recommendations without signing in. Sign in
              with Google anytime to save analyses across sessions.
            </p>
          </div>
          <button
            type="button"
            disabled={signingIn}
            onClick={onSignIn}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-4 py-2 text-sm font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogIn className="h-4 w-4" />
            <span>{signingIn ? 'Signing in...' : 'Sign in with Google'}</span>
          </button>
        </div>

        {authError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3.5 py-3 text-sm text-red-700 dark:text-red-300"
          >
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
            <span>{authError}</span>
          </div>
        )}
      </section>
    );
  }

  return (
    <section
      id="saved"
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
    >
      <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            Saved Analyses
          </h2>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            Persist dataset profiles and Gemini strategy recommendations to your account.
          </p>
        </div>

        {hasActiveProfile && (
          <button
            type="button"
            disabled={saving}
            onClick={onSaveCurrent}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BookmarkCheck className="h-4 w-4" />
            <span>
              {saving
                ? 'Saving...'
                : activeAnalysisId
                  ? 'Saved in cloud'
                  : 'Save analysis'}
            </span>
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="m-5 flex items-start gap-2.5 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3 text-sm text-red-700 dark:text-red-300"
        >
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="p-5 space-y-3 animate-pulse">
          {[0, 1].map((idx) => (
            <div
              key={idx}
              className="h-14 rounded-lg bg-slate-100 dark:bg-slate-800/70"
            />
          ))}
        </div>
      ) : analyses.length === 0 ? (
        <div className="p-8 text-center space-y-1.5">
          <FolderOpen className="h-6 w-6 text-slate-400 dark:text-slate-500 mx-auto" />
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
            No saved analyses yet
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Upload a dataset and click Save analysis to store your profile and AI recommendations.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-200 dark:divide-slate-800">
          {analyses.map((item) => {
            const isActive = item.id === activeAnalysisId;
            const isEditing = editingId === item.id;
            const isBusy = busyId === item.id;

            return (
              <li
                key={item.id}
                className={`px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                  isActive
                    ? 'bg-indigo-50/60 dark:bg-indigo-950/25'
                    : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  {isEditing ? (
                    <div className="flex items-center gap-2 max-w-md">
                      <input
                        type="text"
                        value={draftTitle}
                        onChange={(e) => setDraftTitle(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void commitRename(item.id);
                          if (e.key === 'Escape') setEditingId(null);
                        }}
                        maxLength={160}
                        aria-label="Analysis title"
                        className="flex-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        autoFocus
                      />
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void commitRename(item.id)}
                        aria-label="Confirm rename"
                        className="p-1.5 rounded-md text-emerald-600 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40 cursor-pointer"
                      >
                        <Check className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        aria-label="Cancel rename"
                        className="p-1.5 rounded-md text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSelectAnalysis(item)}
                      className="text-left group cursor-pointer block max-w-full"
                    >
                      <p className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-indigo-600 dark:group-hover:text-indigo-400 truncate">
                        {item.title}
                      </p>
                    </button>
                  )}

                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono tabular-nums">
                      {item.rowCount.toLocaleString()} rows · {item.columnCount} cols
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {item.hasRecommendations ? 'AI recommendations saved' : 'Profile only'}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatDate(item.updatedAtMs)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {!isActive && (
                    <button
                      type="button"
                      onClick={() => onSelectAnalysis(item)}
                      className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Open
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => startRename(item)}
                    aria-label={`Rename ${item.title}`}
                    className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <Edit3 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleDelete(item.id)}
                    aria-label={`Delete ${item.title}`}
                    className="p-2 rounded-lg text-slate-500 hover:text-red-600 hover:bg-red-50 dark:text-slate-400 dark:hover:text-red-400 dark:hover:bg-red-950/40 transition-colors cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
