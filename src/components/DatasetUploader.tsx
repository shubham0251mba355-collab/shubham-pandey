import { useRef, useState } from 'react';
import { AlertCircle, FileSpreadsheet, Upload, X } from 'lucide-react';

interface DatasetUploaderProps {
  onFileSelected: (file: File) => void;
  fileName: string | null;
  fileSizeBytes: number | null;
  sheetNames: string[];
  activeSheet?: string;
  onSelectSheet: (sheetName: string) => void;
  onClearDataset: () => void;
  error: string | null;
  parsing: boolean;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function DatasetUploader({
  onFileSelected,
  fileName,
  fileSizeBytes,
  sheetNames,
  activeSheet,
  onSelectSheet,
  onClearDataset,
  error,
  parsing,
}: DatasetUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    onFileSelected(files[0]);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    handleFiles(e.dataTransfer.files);
  };

  return (
    <section id="upload" className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100 text-balance">
            Dataset Upload & Automated Profiling
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Drop any CSV, TSV, or Excel workbook. Schema inference, statistics, and diagnostics run
            locally in your browser.
          </p>
        </div>

        {fileName && (
          <button
            type="button"
            onClick={onClearDataset}
            className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
            <span>Clear dataset</span>
          </button>
        )}
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setIsDragging(false);
        }}
        onDrop={handleDrop}
        className={`rounded-xl border-2 border-dashed transition-colors p-6 sm:p-8 ${
          isDragging
            ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/30'
            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".csv,.tsv,.xlsx,.xls"
          className="sr-only"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
        />

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 border border-indigo-100 dark:border-indigo-900/60">
              {fileName ? <FileSpreadsheet className="h-5 w-5" /> : <Upload className="h-5 w-5" />}
            </div>
            <div className="space-y-1">
              {fileName ? (
                <>
                  <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    {fileName}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    {fileSizeBytes !== null ? formatBytes(fileSizeBytes) : ''}
                    {activeSheet ? ` · Sheet: ${activeSheet}` : ''}
                    {' · Drag a new file here or browse to replace'}
                  </p>
                </>
              ) : (
                <>
                  <p className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                    Drag and drop your dataset here
                  </p>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    Supports <span className="font-mono text-xs">.csv</span>,{' '}
                    <span className="font-mono text-xs">.tsv</span>,{' '}
                    <span className="font-mono text-xs">.xlsx</span>, and{' '}
                    <span className="font-mono text-xs">.xls</span> files.
                  </p>
                </>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            {sheetNames.length > 1 && (
              <div className="flex items-center gap-2">
                <label
                  htmlFor="excel-sheet-select"
                  className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap"
                >
                  Worksheet
                </label>
                <select
                  id="excel-sheet-select"
                  value={activeSheet ?? sheetNames[0]}
                  onChange={(e) => onSelectSheet(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                >
                  {sheetNames.map((sheet) => (
                    <option key={sheet} value={sheet}>
                      {sheet}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="button"
              disabled={parsing}
              onClick={() => inputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="h-4 w-4" />
              <span>{parsing ? 'Parsing...' : fileName ? 'Replace file' : 'Browse file'}</span>
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-4 py-3.5 text-sm text-red-700 dark:text-red-300"
        >
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </section>
  );
}
