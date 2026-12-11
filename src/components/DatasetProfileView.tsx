import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Info, Search } from 'lucide-react';
import type {
  ColumnProfile,
  DatasetProfile,
  InferredColumnType,
  IssueSeverity,
} from '../types/analytics';

interface DatasetProfileViewProps {
  profile: DatasetProfile;
}

const TYPE_LABELS: Record<InferredColumnType, string> = {
  numeric: 'Numeric',
  categorical: 'Categorical',
  boolean: 'Boolean',
  datetime: 'Datetime',
  identifier: 'Identifier',
  free_text: 'Free text',
};

function formatNum(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (Math.abs(value) >= 10000 || (Math.abs(value) > 0 && Math.abs(value) < 0.01)) {
    return value.toLocaleString(undefined, { maximumFractionDigits: 3 });
  }
  return value.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function severityMeta(severity: IssueSeverity): { label: string; textClass: string } {
  switch (severity) {
    case 'high':
      return {
        label: 'High priority',
        textClass: 'text-red-600 dark:text-red-400',
      };
    case 'medium':
      return {
        label: 'Moderate',
        textClass: 'text-amber-600 dark:text-amber-400',
      };
    default:
      return {
        label: 'Notice',
        textClass: 'text-slate-600 dark:text-slate-400',
      };
  }
}

function renderColumnSummary(col: ColumnProfile) {
  if (col.inferredType === 'numeric' && col.numericSummary) {
    const s = col.numericSummary;
    return (
      <div className="space-y-1 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
        <div className="flex flex-wrap gap-x-3 gap-y-0.5">
          <span>min {formatNum(s.min)}</span>
          <span>med {formatNum(s.median)}</span>
          <span>mean {formatNum(s.mean)}</span>
          <span>max {formatNum(s.max)}</span>
        </div>
        <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-slate-500 dark:text-slate-400">
          <span>std {formatNum(s.std)}</span>
          <span>skew {s.skew.toFixed(2)}</span>
          <span>
            IQR outliers {s.iqrOutliers} ({s.iqrOutliersPct.toFixed(1)}%)
          </span>
        </div>
      </div>
    );
  }

  const cat = col.categoricalSummary;
  if (!cat || cat.topValues.length === 0) {
    return <span className="text-xs text-slate-400 dark:text-slate-500">No non-null values</span>;
  }

  return (
    <div className="space-y-1 text-xs text-slate-700 dark:text-slate-300">
      {cat.minDate && cat.maxDate && (
        <div className="font-mono text-slate-500 dark:text-slate-400">
          Range: {cat.minDate} to {cat.maxDate}
        </div>
      )}
      <div className="flex flex-wrap gap-x-3 gap-y-0.5">
        {cat.topValues.slice(0, 3).map((item) => (
          <span key={item.value} className="truncate max-w-[200px]" title={item.value}>
            <span className="font-medium text-slate-900 dark:text-slate-100">{item.value}</span>{' '}
            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
              ({item.count}, {item.pct.toFixed(0)}%)
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

export function DatasetProfileView({ profile }: DatasetProfileViewProps) {
  const [columnSearch, setColumnSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | InferredColumnType>('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | IssueSeverity>('all');

  const availableTypes = useMemo(() => {
    const present = new Set(profile.columns.map((c) => c.inferredType));
    return Array.from(present);
  }, [profile.columns]);

  const filteredColumns = useMemo(() => {
    const q = columnSearch.trim().toLowerCase();
    return profile.columns.filter((col) => {
      if (typeFilter !== 'all' && col.inferredType !== typeFilter) return false;
      if (q && !col.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [profile.columns, columnSearch, typeFilter]);

  const filteredIssues = useMemo(() => {
    if (severityFilter === 'all') return profile.issues;
    return profile.issues.filter((i) => i.severity === severityFilter);
  }, [profile.issues, severityFilter]);

  return (
    <div className="space-y-10">
      {/* 4-column KPI summary strip */}
      <section id="profile" aria-label="Dataset summary metrics" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total rows</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {profile.rowCount.toLocaleString()}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Columns</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {profile.columnCount.toLocaleString()}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Missing cells</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {profile.totalMissingCells.toLocaleString()}
            <span className="ml-2 text-sm font-normal text-slate-500 dark:text-slate-400">
              ({profile.totalMissingPct.toFixed(1)}%)
            </span>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Duplicate rows</p>
          <p className="mt-2 font-mono text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-100">
            {profile.duplicateRowCount.toLocaleString()}
          </p>
        </div>
      </section>

      {/* Column Profiles Table */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Column Profiles & Statistical Summary
            </h2>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
              Inferred schema, completeness, cardinality, and distribution metrics for every
              column.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={columnSearch}
                onChange={(e) => setColumnSearch(e.target.value)}
                placeholder="Filter columns..."
                aria-label="Filter columns by name"
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-9 pr-3 py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500 w-48"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              <button
                type="button"
                onClick={() => setTypeFilter('all')}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  typeFilter === 'all'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                All ({profile.columns.length})
              </button>
              {availableTypes.map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setTypeFilter(type)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    typeFilter === type
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                  }`}
                >
                  {TYPE_LABELS[type]}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-3 px-4 sm:px-6 whitespace-nowrap">Column</th>
                <th className="py-3 px-4 whitespace-nowrap">Type</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Missing</th>
                <th className="py-3 px-4 text-right whitespace-nowrap">Unique</th>
                <th className="py-3 px-4 sm:pr-6 whitespace-nowrap">Distribution & Summary</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
              {filteredColumns.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-8 px-6 text-center text-sm text-slate-500 dark:text-slate-400"
                  >
                    No columns match the current filter.
                  </td>
                </tr>
              ) : (
                filteredColumns.map((col) => (
                  <tr
                    key={col.name}
                    className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-3 px-4 sm:px-6 font-mono text-xs sm:text-sm font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      {col.name}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {TYPE_LABELS[col.inferredType]}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {col.missingCount.toLocaleString()}{' '}
                      <span className="text-slate-500 dark:text-slate-400">
                        ({col.missingPct.toFixed(1)}%)
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-xs tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                      {col.uniqueCount.toLocaleString()}
                    </td>
                    <td className="py-3 px-4 sm:pr-6 min-w-[260px]">
                      {renderColumnSummary(col)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Data-Quality Issues & Strong Correlations */}
      <section id="issues" className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Data-Quality Issues & Preprocessing Needs
              </h2>
              <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
                {profile.issues.length === 0
                  ? 'No structural data-quality anomalies detected.'
                  : `${profile.issues.length} diagnostic finding${profile.issues.length === 1 ? '' : 's'} detected locally.`}
              </p>
            </div>

            {profile.issues.length > 0 && (
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 self-start">
                {(['all', 'high', 'medium', 'low'] as const).map((sev) => (
                  <button
                    key={sev}
                    type="button"
                    onClick={() => setSeverityFilter(sev)}
                    className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors capitalize whitespace-nowrap shrink-0 cursor-pointer ${
                      severityFilter === sev
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {sev}
                  </button>
                ))}
              </div>
            )}
          </div>

          {filteredIssues.length === 0 ? (
            <div className="p-8 text-center">
              <CheckCircle2 className="h-6 w-6 text-emerald-600 dark:text-emerald-400 mx-auto mb-2" />
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {profile.issues.length === 0
                  ? 'Dataset passed all automated quality checks'
                  : 'No issues match the selected severity level'}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {filteredIssues.map((issue) => {
                const meta = severityMeta(issue.severity);
                return (
                  <li key={issue.id} className="p-5 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className={`inline-flex items-center gap-1 font-medium ${meta.textClass}`}>
                        {issue.severity === 'low' ? (
                          <Info className="h-3.5 w-3.5" />
                        ) : (
                          <AlertTriangle className="h-3.5 w-3.5" />
                        )}
                        {meta.label}
                      </span>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                        ·
                      </span>
                      <span className="text-slate-500 dark:text-slate-400 capitalize">
                        {issue.category.replace(/_/g, ' ')}
                      </span>
                      {issue.column && (
                        <>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">
                            ·
                          </span>
                          <span className="font-mono text-slate-700 dark:text-slate-300">
                            {issue.column}
                          </span>
                        </>
                      )}
                    </div>
                    <p className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {issue.title}
                    </p>
                    <p className="text-sm text-slate-600 dark:text-slate-400">{issue.detail}</p>
                    <p className="text-sm text-slate-800 dark:text-slate-200 pt-0.5">
                      <span className="font-medium text-indigo-600 dark:text-indigo-400">
                        Suggested action:{' '}
                      </span>
                      {issue.recommendation}
                    </p>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Strong Correlations panel */}
        <div className="lg:col-span-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              Strong Correlations
            </h2>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
              Numeric column pairs with Pearson |r| &ge; 0.70.
            </p>
          </div>

          {profile.strongCorrelations.length === 0 ? (
            <div className="p-6 text-sm text-slate-500 dark:text-slate-400">
              No numeric feature pairs exceeded |r| &ge; 0.70.
            </div>
          ) : (
            <ul className="divide-y divide-slate-200 dark:divide-slate-800">
              {profile.strongCorrelations.map((pair) => (
                <li
                  key={`${pair.colA}-${pair.colB}`}
                  className="px-5 py-3.5 flex items-center justify-between gap-4 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-mono text-xs text-slate-900 dark:text-slate-100 truncate">
                      {pair.colA}
                    </p>
                    <p className="font-mono text-xs text-slate-500 dark:text-slate-400 truncate">
                      vs {pair.colB}
                    </p>
                  </div>
                  <span className="font-mono text-sm font-semibold tabular-nums text-indigo-600 dark:text-indigo-400 shrink-0">
                    r = {pair.r.toFixed(3)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      {/* 5-Row Preview Table */}
      <section
        id="preview"
        className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
      >
        <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800">
          <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
            5-Row Data Preview
          </h2>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
            First {profile.previewRows.length} rows parsed from {profile.fileName}.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-xs font-mono text-slate-500 dark:text-slate-400">
                <th className="py-2.5 px-4 whitespace-nowrap">#</th>
                {profile.columns.map((col) => (
                  <th key={col.name} className="py-2.5 px-4 whitespace-nowrap">
                    {col.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-xs font-mono tabular-nums">
              {profile.previewRows.map((row, rowIdx) => (
                <tr
                  key={rowIdx}
                  className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-2.5 px-4 text-slate-400 dark:text-slate-500 whitespace-nowrap">
                    {rowIdx + 1}
                  </td>
                  {profile.columns.map((col) => {
                    const cell = row[col.name] ?? '';
                    const empty = cell.trim() === '';
                    return (
                      <td
                        key={col.name}
                        className="py-2.5 px-4 max-w-[240px] truncate text-slate-700 dark:text-slate-300"
                        title={cell}
                      >
                        {empty ? (
                          <span className="text-slate-400 dark:text-slate-600 italic">empty</span>
                        ) : (
                          cell
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
