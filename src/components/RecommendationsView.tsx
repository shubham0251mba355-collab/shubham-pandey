import { AlertCircle, Award, RefreshCw } from 'lucide-react';
import type { GeminiRecommendations } from '../types/analytics';

interface RecommendationsViewProps {
  businessContext: string;
  onBusinessContextChange: (val: string) => void;
  onGenerate: () => void;
  loading: boolean;
  error: string | null;
  recommendations: GeminiRecommendations | null;
}

function SkeletonResults() {
  return (
    <div className="space-y-6 animate-pulse" aria-busy="true" aria-label="Generating recommendations">
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
        <div className="h-5 w-48 rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-4 w-full rounded bg-slate-100 dark:bg-slate-800/70" />
        <div className="h-4 w-5/6 rounded bg-slate-100 dark:bg-slate-800/70" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {[0, 1].map((idx) => (
          <div
            key={idx}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4"
          >
            <div className="h-5 w-2/3 rounded bg-slate-200 dark:bg-slate-800" />
            <div className="h-24 w-full rounded-lg bg-indigo-50/60 dark:bg-indigo-950/30" />
            <div className="space-y-2">
              <div className="h-4 w-full rounded bg-slate-100 dark:bg-slate-800/70" />
              <div className="h-4 w-4/5 rounded bg-slate-100 dark:bg-slate-800/70" />
              <div className="h-4 w-5/6 rounded bg-slate-100 dark:bg-slate-800/70" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function RecommendationsView({
  businessContext,
  onBusinessContextChange,
  onGenerate,
  loading,
  error,
  recommendations,
}: RecommendationsViewProps) {
  return (
    <section id="recommendations" className="space-y-8">
      {/* Control card for Gemini prompt context & trigger */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
              AI-Powered Analytics Strategy
            </h2>
            <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
              Sends only your column profile, diagnostics, correlations, and 8 sample rows — never
              the full dataset.
            </p>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={onGenerate}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-slate-900 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {loading ? 'Analyzing dataset profile...' : recommendations ? 'Regenerate AI recommendations' : 'Generate AI recommendations'}
          </button>
        </div>

        <div>
          <label
            htmlFor="business-context"
            className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
          >
            Business context (optional)
          </label>
          <textarea
            id="business-context"
            rows={2}
            value={businessContext}
            onChange={(e) => onBusinessContextChange(e.target.value)}
            placeholder="e.g., Predict 90-day customer churn to prioritize retention outreach, or identify high-risk billing anomalies for finance audit..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
          />
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="flex items-start gap-3 text-sm text-red-700 dark:text-red-300">
            <AlertCircle className="h-5 w-5 mt-0.5 shrink-0" />
            <div>
              <p className="font-semibold text-red-800 dark:text-red-200">
                Could not generate recommendations
              </p>
              <p className="mt-0.5">{error}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onGenerate}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-red-300 dark:border-red-800 bg-white dark:bg-slate-900 px-4 py-2 text-sm font-medium text-red-700 dark:text-red-300 hover:bg-red-100/60 dark:hover:bg-red-950 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw className="h-4 w-4" />
            <span>Retry</span>
          </button>
        </div>
      )}

      {loading && <SkeletonResults />}

      {!loading && recommendations && (
        <div className="space-y-8">
          {/* 1. Summary & 2. Preprocessing Steps */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Dataset Summary
              </h3>
              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                {recommendations.dataset_summary}
              </p>
            </div>

            <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Recommended Preprocessing Pipeline
              </h3>
              <ol className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                {recommendations.preprocessing_steps.map((step, idx) => (
                  <li key={idx} className="flex items-start gap-3">
                    <span className="font-mono text-xs font-semibold tabular-nums text-indigo-600 dark:text-indigo-400 mt-0.5 shrink-0">
                      {String(idx + 1).padStart(2, '0')}.
                    </span>
                    <span className="leading-relaxed">{step}</span>
                  </li>
                ))}
              </ol>
            </div>
          </div>

          {/* 3. Analytical Objectives (one card per objective) */}
          <div className="space-y-5">
            <div>
              <h3 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
                Analytical Objectives & Ranked Algorithms
              </h3>
              <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
                {recommendations.analytical_objectives.length} modeling objective
                {recommendations.analytical_objectives.length === 1 ? '' : 's'} tailored to your
                schema, excluding identifiers and target leakage.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-6">
              {recommendations.analytical_objectives.map((obj, idx) => (
                <article
                  key={idx}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6"
                >
                  {/* Header & unboxed metadata */}
                  <div className="space-y-2 border-b border-slate-200 dark:border-slate-800 pb-5">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-medium text-indigo-600 dark:text-indigo-400">
                        {obj.problem_type}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        Target:{' '}
                        <span className="font-mono text-slate-800 dark:text-slate-200">
                          {obj.target_variable}
                        </span>
                      </span>
                    </div>
                    <h4 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                      {obj.objective}
                    </h4>
                    <div className="pt-1 text-xs text-slate-600 dark:text-slate-400">
                      <span className="font-medium text-slate-700 dark:text-slate-300">
                        Input features ({obj.input_variables.length}):{' '}
                      </span>
                      <span className="font-mono text-slate-700 dark:text-slate-300">
                        {obj.input_variables.join(', ')}
                      </span>
                    </div>
                  </div>

                  {/* Highlighted Best Algorithm Box */}
                  <div className="rounded-lg border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50/70 dark:bg-indigo-950/35 p-4 sm:p-5 space-y-2">
                    <div className="flex items-center gap-2 text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                      <Award className="h-4 w-4 shrink-0" />
                      <span>Best Algorithm</span>
                    </div>
                    <p className="font-display text-base font-bold text-slate-900 dark:text-slate-100">
                      {obj.best_algorithm}
                    </p>
                    <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                      {obj.best_algorithm_justification}
                    </p>
                  </div>

                  {/* Numbered Ranked Algorithms List */}
                  <div className="space-y-3">
                    <h5 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Ranked Candidate Algorithms
                    </h5>
                    <ol className="divide-y divide-slate-200 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg">
                      {obj.ranked_algorithms
                        .slice()
                        .sort((a, b) => a.rank - b.rank)
                        .map((alg) => (
                          <li key={alg.rank} className="p-4 flex items-start gap-4">
                            <span className="font-mono text-sm font-semibold tabular-nums text-indigo-600 dark:text-indigo-400 shrink-0 pt-0.5">
                              #{alg.rank}
                            </span>
                            <div className="space-y-1 min-w-0">
                              <p className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                                {alg.algorithm}
                              </p>
                              <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                                {alg.why_suitable}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                                <span className="font-medium text-slate-700 dark:text-slate-300">
                                  Considerations:{' '}
                                </span>
                                {alg.key_considerations}
                              </p>
                            </div>
                          </li>
                        ))}
                    </ol>
                  </div>

                  {/* Evaluation Metric Chips */}
                  <div className="space-y-2">
                    <h5 className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Evaluation Metrics
                    </h5>
                    <div className="flex flex-wrap gap-2">
                      {obj.evaluation_metrics.map((metric) => (
                        <span
                          key={metric}
                          className="rounded-md border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 px-2.5 py-1 font-mono text-xs font-medium text-slate-800 dark:text-slate-200"
                        >
                          {metric}
                        </span>
                      ))}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>

          {/* 4. Statistical Techniques Table */}
          <div
            id="techniques"
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
          >
            <div className="p-5 sm:p-6 border-b border-slate-200 dark:border-slate-800">
              <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Recommended Statistical Techniques
              </h3>
              <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
                Hypothesis tests, diagnostic checks, and inferential methods matched to your columns.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 text-xs font-medium text-slate-500 dark:text-slate-400">
                    <th className="py-3 px-4 sm:px-6 whitespace-nowrap">Technique</th>
                    <th className="py-3 px-4">Purpose</th>
                    <th className="py-3 px-4 sm:pr-6">Applies To</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 text-sm">
                  {recommendations.statistical_techniques.map((tech, idx) => (
                    <tr
                      key={idx}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-3.5 px-4 sm:px-6 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap align-top">
                        {tech.technique}
                      </td>
                      <td className="py-3.5 px-4 text-slate-700 dark:text-slate-300 align-top">
                        {tech.purpose}
                      </td>
                      <td className="py-3.5 px-4 sm:pr-6 font-mono text-xs text-slate-600 dark:text-slate-400 align-top">
                        {tech.applies_to}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 5. Business Applications, Expected Outcomes, Limitations */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Business Applications
              </h3>
              <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                {recommendations.business_applications.map((item, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Expected Outcomes
              </h3>
              <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                {recommendations.expected_outcomes.map((item, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
                Limitations & Caveats
              </h3>
              <ul className="space-y-2.5 text-sm text-slate-700 dark:text-slate-300">
                {recommendations.limitations.map((item, idx) => (
                  <li key={idx} className="leading-relaxed">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
