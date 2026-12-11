import type {
  ColumnProfile,
  CorrelationPair,
  DataQualityIssue,
  DatasetProfile,
  InferredColumnType,
  NumericSummary,
  ValueCount,
} from '../types/analytics';

const MISSING_TOKENS = new Set(['', 'null', 'nan', 'n/a', 'na', '#n/a', '#na', 'undefined']);
const BOOLEAN_TOKENS = new Set([
  'true',
  'false',
  'yes',
  'no',
  'y',
  'n',
  't',
  'f',
  '0',
  '1',
]);

const ID_COLUMN_NAME_REGEX =
  /^(id|.*_id|.*id|uuid|guid|row_?id|record_?id|user_?id|customer_?id|client_?id|order_?id|transaction_?id|tx_?id|account_?id|product_?id|sku|index)$/i;

function isMissingValue(raw: string | undefined): boolean {
  if (raw === undefined || raw === null) return true;
  return MISSING_TOKENS.has(raw.trim().toLowerCase());
}

function parseCleanNumber(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Reject strings with leading zeros like "00123" (likely zip codes or IDs)
  if (/^0\d+$/.test(trimmed)) return null;

  // Remove optional thousands commas on standard numeric strings
  const normalized = trimmed.replace(/,/g, '');
  if (!/^[+-]?(\d+(\.\d+)?|\.\d+)([eE][+-]?\d+)?$/.test(normalized)) {
    return null;
  }

  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

function looksLikeDate(raw: string): boolean {
  const trimmed = raw.trim();
  if (trimmed.length < 6 || trimmed.length > 40) return false;
  if (/^[+-]?\d+(\.\d+)?$/.test(trimmed)) return false;

  const datePattern =
    /^(\d{4}[-/]\d{1,2}[-/]\d{1,2}([T\s]\d{1,2}:\d{2}(:\d{2})?(\.\d+)?(Z|[+-]\d{2}:?\d{2})?)?|\d{1,2}[-/]\d{1,2}[-/]\d{2,4}(\s+\d{1,2}:\d{2}(:\d{2})?)?|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{2,4}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{2,4})$/;

  if (!datePattern.test(trimmed)) return false;
  return !Number.isNaN(Date.parse(trimmed));
}

function quantile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  if (sorted.length === 1) return sorted[0];
  const index = (sorted.length - 1) * p;
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  if (lower === upper) return sorted[lower];
  const weight = index - lower;
  return sorted[lower] * (1 - weight) + sorted[upper] * weight;
}

function computeNumericSummary(values: number[]): NumericSummary {
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  const min = sorted[0];
  const max = sorted[n - 1];
  const q1 = quantile(sorted, 0.25);
  const median = quantile(sorted, 0.5);
  const q3 = quantile(sorted, 0.75);
  const mean = sorted.reduce((acc, v) => acc + v, 0) / n;

  const variance =
    n > 1 ? sorted.reduce((acc, v) => acc + (v - mean) ** 2, 0) / (n - 1) : 0;
  const std = Math.sqrt(variance);

  let skew = 0;
  if (std > 0 && n >= 3) {
    const m3 = sorted.reduce((acc, v) => acc + ((v - mean) / std) ** 3, 0) / n;
    skew = m3;
  }

  const iqr = q3 - q1;
  const lowerFence = q1 - 1.5 * iqr;
  const upperFence = q3 + 1.5 * iqr;
  const iqrOutliers = sorted.filter((v) => v < lowerFence || v > upperFence).length;
  const iqrOutliersPct = n > 0 ? (iqrOutliers / n) * 100 : 0;

  return {
    min,
    q1,
    median,
    mean,
    q3,
    max,
    std,
    skew,
    iqrOutliers,
    iqrOutliersPct,
  };
}

function computeTopValues(nonNullValues: string[], limit = 5): ValueCount[] {
  const counts = new Map<string, number>();
  for (const val of nonNullValues) {
    counts.set(val, (counts.get(val) ?? 0) + 1);
  }
  const total = nonNullValues.length || 1;
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([value, count]) => ({
      value,
      count,
      pct: (count / total) * 100,
    }));
}

function isSequentialIntegers(nums: number[]): boolean {
  if (nums.length < 5) return false;
  for (let i = 0; i < nums.length; i++) {
    if (!Number.isInteger(nums[i])) return false;
    if (i > 0 && nums[i] !== nums[i - 1] + 1) return false;
  }
  return true;
}

function inferColumnType(
  name: string,
  nonNullValues: string[],
  uniqueCount: number,
): { inferredType: InferredColumnType; parsedNumbers: (number | null)[] } {
  const n = nonNullValues.length;
  const parsedNumbers = nonNullValues.map(parseCleanNumber);

  if (n === 0) {
    return { inferredType: 'categorical', parsedNumbers };
  }

  // 1. Boolean check (e.g. true/false, yes/no, 0/1)
  const allBoolean = nonNullValues.every((v) => BOOLEAN_TOKENS.has(v.trim().toLowerCase()));
  if (allBoolean && uniqueCount <= 2) {
    return { inferredType: 'boolean', parsedNumbers };
  }

  // Numeric ratio
  const validNumbers: number[] = [];
  for (const num of parsedNumbers) {
    if (num !== null) validNumbers.push(num);
  }
  const numericRatio = validNumbers.length / n;

  // 2. Identifier check
  const uniquenessRatio = uniqueCount / n;
  const nameLooksLikeId = ID_COLUMN_NAME_REGEX.test(name.trim());
  const allSequential =
    numericRatio === 1 && uniqueCount === n && isSequentialIntegers(validNumbers);

  if (
    (n >= 5 && nameLooksLikeId && uniquenessRatio >= 0.95) ||
    allSequential ||
    (n >= 15 &&
      numericRatio < 0.5 &&
      uniquenessRatio >= 0.98 &&
      nonNullValues.every((v) => !/\s/.test(v.trim()) && v.trim().length <= 48))
  ) {
    return { inferredType: 'identifier', parsedNumbers };
  }

  // 3. Datetime check
  const dateMatches = nonNullValues.filter(looksLikeDate).length;
  if (dateMatches / n >= 0.85) {
    return { inferredType: 'datetime', parsedNumbers };
  }

  // 4. Numeric check
  if (numericRatio >= 0.85 && validNumbers.length > 0) {
    return { inferredType: 'numeric', parsedNumbers };
  }

  // 5. Free text check
  const avgLength =
    nonNullValues.reduce((acc, v) => acc + v.trim().length, 0) / n;
  const avgWords =
    nonNullValues.reduce((acc, v) => acc + v.trim().split(/\s+/).length, 0) / n;
  if (
    (n >= 10 && uniquenessRatio >= 0.5 && (avgLength >= 35 || avgWords >= 4.5)) ||
    avgLength >= 65
  ) {
    return { inferredType: 'free_text', parsedNumbers };
  }

  // 6. Default: Categorical
  return { inferredType: 'categorical', parsedNumbers };
}

function pearsonCorrelation(xs: number[], ys: number[]): number | null {
  const n = xs.length;
  if (n < 5) return null;

  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i++) {
    sumX += xs[i];
    sumY += ys[i];
  }
  const meanX = sumX / n;
  const meanY = sumY / n;

  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < n; i++) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }

  const denom = Math.sqrt(denX * denY);
  if (denom === 0) return null;
  const r = num / denom;
  return Math.max(-1, Math.min(1, r));
}

function pickSampleRows(rows: Record<string, string>[], maxSamples = 8): Record<string, string>[] {
  if (rows.length <= maxSamples) return rows;
  const sampled: Record<string, string>[] = [];
  const step = (rows.length - 1) / (maxSamples - 1);
  for (let i = 0; i < maxSamples; i++) {
    sampled.push(rows[Math.round(i * step)]);
  }
  return sampled;
}

export function profileDataset(params: {
  fileName: string;
  sheetName?: string;
  headers: string[];
  rows: Record<string, string>[];
}): DatasetProfile {
  const { fileName, sheetName, headers, rows } = params;
  const rowCount = rows.length;
  const columnCount = headers.length;
  const totalCells = rowCount * columnCount;

  // Duplicate row detection
  const seenRows = new Set<string>();
  let duplicateRowCount = 0;
  for (const row of rows) {
    const signature = JSON.stringify(headers.map((h) => (row[h] ?? '').trim()));
    if (seenRows.has(signature)) {
      duplicateRowCount += 1;
    } else {
      seenRows.add(signature);
    }
  }

  let totalMissingCells = 0;
  const columns: ColumnProfile[] = [];
  const numericVectors = new Map<string, (number | null)[]>();
  const rawNonNullByCol = new Map<string, string[]>();

  for (const colName of headers) {
    let missingCount = 0;
    const nonNullValues: string[] = [];

    for (const row of rows) {
      const val = row[colName] ?? '';
      if (isMissingValue(val)) {
        missingCount += 1;
      } else {
        nonNullValues.push(val);
      }
    }

    totalMissingCells += missingCount;
    const nonNullCount = nonNullValues.length;
    const missingPct = rowCount > 0 ? (missingCount / rowCount) * 100 : 0;
    const uniqueSet = new Set(nonNullValues.map((v) => v.trim()));
    const uniqueCount = uniqueSet.size;

    const { inferredType } = inferColumnType(colName, nonNullValues, uniqueCount);
    rawNonNullByCol.set(colName, nonNullValues);

    let numericSummary: NumericSummary | undefined;
    let categoricalSummary: ColumnProfile['categoricalSummary'];

    if (inferredType === 'numeric') {
      const colVector: (number | null)[] = rows.map((row) => {
        const raw = row[colName] ?? '';
        if (isMissingValue(raw)) return null;
        return parseCleanNumber(raw);
      });
      numericVectors.set(colName, colVector);

      const validNums = colVector.filter((v): v is number => v !== null);
      if (validNums.length > 0) {
        numericSummary = computeNumericSummary(validNums);
      }
    } else {
      const topValues = computeTopValues(
        nonNullValues.map((v) => v.trim()),
        5,
      );
      let minDate: string | undefined;
      let maxDate: string | undefined;
      if (inferredType === 'datetime') {
        const timestamps = nonNullValues
          .map((v) => ({ raw: v.trim(), ts: Date.parse(v.trim()) }))
          .filter((item) => !Number.isNaN(item.ts))
          .sort((a, b) => a.ts - b.ts);
        if (timestamps.length > 0) {
          minDate = timestamps[0].raw;
          maxDate = timestamps[timestamps.length - 1].raw;
        }
      }
      categoricalSummary = { topValues, minDate, maxDate };
    }

    columns.push({
      name: colName,
      inferredType,
      nonNullCount,
      missingCount,
      missingPct,
      uniqueCount,
      numericSummary,
      categoricalSummary,
    });
  }

  // Pairwise Pearson correlations for numeric columns
  const strongCorrelations: CorrelationPair[] = [];
  const numericCols = columns.filter(
    (c) => c.inferredType === 'numeric' && c.uniqueCount > 1,
  );

  for (let i = 0; i < numericCols.length; i++) {
    for (let j = i + 1; j < numericCols.length; j++) {
      const colA = numericCols[i].name;
      const colB = numericCols[j].name;
      const vecA = numericVectors.get(colA);
      const vecB = numericVectors.get(colB);
      if (!vecA || !vecB) continue;

      const xs: number[] = [];
      const ys: number[] = [];
      for (let k = 0; k < rowCount; k++) {
        const a = vecA[k];
        const b = vecB[k];
        if (a !== null && b !== null) {
          xs.push(a);
          ys.push(b);
        }
      }

      const r = pearsonCorrelation(xs, ys);
      if (r !== null && Math.abs(r) >= 0.7) {
        strongCorrelations.push({ colA, colB, r });
      }
    }
  }
  strongCorrelations.sort((a, b) => Math.abs(b.r) - Math.abs(a.r));

  // Detect data-quality issues
  const issues: DataQualityIssue[] = [];

  // 1. Small sample size
  if (rowCount < 50) {
    issues.push({
      id: 'small-sample-critical',
      category: 'small_sample_size',
      severity: 'high',
      title: `Small sample size (${rowCount} rows)`,
      detail: `Only ${rowCount} rows are available across ${columnCount} columns, which limits statistical power and increases overfitting risk.`,
      recommendation:
        'Prefer regularized linear/statistical models, k-fold or leave-one-out cross-validation, and avoid high-capacity deep models.',
    });
  } else if (rowCount < 200) {
    issues.push({
      id: 'small-sample-moderate',
      category: 'small_sample_size',
      severity: 'medium',
      title: `Modest sample size (${rowCount} rows)`,
      detail: `${rowCount} rows may restrict complex multi-parameter models or deep interaction discovery.`,
      recommendation:
        'Use cross-validation, keep feature sets parsimonious, and favor algorithms with strong regularization or inductive bias.',
    });
  }

  // 2. Duplicate rows
  if (duplicateRowCount > 0) {
    const dupPct = rowCount > 0 ? ((duplicateRowCount / rowCount) * 100).toFixed(1) : '0.0';
    issues.push({
      id: 'duplicate-rows',
      category: 'duplicates',
      severity: duplicateRowCount / Math.max(1, rowCount) > 0.05 ? 'high' : 'medium',
      title: `${duplicateRowCount} duplicate row${duplicateRowCount === 1 ? '' : 's'} (${dupPct}%)`,
      detail: `Exact duplicate records inflate model confidence and leak information across train/validation splits.`,
      recommendation:
        'Verify whether duplicates represent genuine repeated events or ingestion errors, and deduplicate before splitting.',
    });
  }

  // Column-level issues
  for (const col of columns) {
    // 3. Constant / empty columns
    if (col.uniqueCount <= 1) {
      issues.push({
        id: `constant-${col.name}`,
        category: 'constant_column',
        severity: 'medium',
        column: col.name,
        title: `Constant or empty column: ${col.name}`,
        detail:
          col.nonNullCount === 0
            ? `Column "${col.name}" has 100% missing values.`
            : `Column "${col.name}" contains only 1 unique value across ${col.nonNullCount} non-null rows.`,
        recommendation: `Drop "${col.name}" prior to modeling since zero-variance features carry no predictive signal.`,
      });
    }

    // 4. Missing values
    if (col.missingCount > 0 && col.nonNullCount > 0) {
      const severity = col.missingPct >= 30 ? 'high' : col.missingPct >= 5 ? 'medium' : 'low';
      let recommendation = '';
      if (col.missingPct >= 60) {
        recommendation = `Consider dropping "${col.name}" (${col.missingPct.toFixed(1)}% missing) unless missingness itself is domain-informative (add a missingness indicator flag if retained).`;
      } else if (col.inferredType === 'numeric') {
        const skewed = col.numericSummary && Math.abs(col.numericSummary.skew) >= 0.7;
        recommendation = skewed
          ? `Impute "${col.name}" with median (skew = ${col.numericSummary?.skew.toFixed(2)}) or iterative/KNN imputation, plus a binary missingness indicator.`
          : `Impute "${col.name}" with mean or median (or model-based imputation) inside the training CV fold.`;
      } else if (col.inferredType === 'categorical' || col.inferredType === 'boolean') {
        recommendation = `Impute "${col.name}" using mode or assign an explicit "Missing" category so unknown patterns remain separable.`;
      } else if (col.inferredType === 'datetime') {
        recommendation = `Inspect gaps in "${col.name}"; apply forward-fill or time interpolation if sequential, otherwise drop incomplete timestamps.`;
      } else {
        recommendation = `Fill missing entries in "${col.name}" with empty strings or drop rows if "${col.name}" is mandatory.`;
      }

      issues.push({
        id: `missing-${col.name}`,
        category: 'missing_values',
        severity,
        column: col.name,
        title: `Missing values in ${col.name} (${col.missingCount} / ${col.missingPct.toFixed(1)}%)`,
        detail: `${col.missingCount} of ${rowCount} rows are missing in "${col.name}".`,
        recommendation,
      });
    }

    // 5. Identifier columns
    if (col.inferredType === 'identifier') {
      issues.push({
        id: `id-${col.name}`,
        category: 'identifier_column',
        severity: 'low',
        column: col.name,
        title: `Identifier column detected: ${col.name}`,
        detail: `"${col.name}" has ${col.uniqueCount} unique values across ${col.nonNullCount} non-null rows and behaves as a record identifier.`,
        recommendation: `Exclude "${col.name}" from predictive inputs to prevent memorization and target leakage.`,
      });
    }

    // 6. Outliers & 7. Skewness (numeric)
    if (col.inferredType === 'numeric' && col.numericSummary && col.uniqueCount > 2) {
      if (col.numericSummary.iqrOutliers > 0) {
        issues.push({
          id: `outliers-${col.name}`,
          category: 'outliers',
          severity: col.numericSummary.iqrOutliersPct >= 5 ? 'medium' : 'low',
          column: col.name,
          title: `IQR outliers in ${col.name} (${col.numericSummary.iqrOutliers} rows, ${col.numericSummary.iqrOutliersPct.toFixed(1)}%)`,
          detail: `${col.numericSummary.iqrOutliers} values fall outside [Q1 - 1.5*IQR, Q3 + 1.5*IQR].`,
          recommendation: `Validate extreme values in "${col.name}"; apply RobustScaler, winsorization/clipping, or tree-based models resilient to extreme values.`,
        });
      }

      if (Math.abs(col.numericSummary.skew) >= 1.0) {
        issues.push({
          id: `skew-${col.name}`,
          category: 'skewness',
          severity: Math.abs(col.numericSummary.skew) >= 2.0 ? 'medium' : 'low',
          column: col.name,
          title: `High skewness in ${col.name} (skew = ${col.numericSummary.skew.toFixed(2)})`,
          detail: `"${col.name}" exhibits ${col.numericSummary.skew > 0 ? 'positive (right)' : 'negative (left)'} skew.`,
          recommendation:
            col.numericSummary.min >= 0
              ? `Apply log1p or Yeo-Johnson transformation to "${col.name}" before fitting linear, distance-based, or neural models.`
              : `Apply Yeo-Johnson power transform or quantile transformation to "${col.name}" for parametric models.`,
        });
      }
    }

    // 8. Class imbalance (categorical or boolean)
    if (
      (col.inferredType === 'categorical' || col.inferredType === 'boolean') &&
      col.uniqueCount >= 2 &&
      col.uniqueCount <= 10 &&
      col.nonNullCount >= 10 &&
      col.categoricalSummary
    ) {
      const vals = rawNonNullByCol.get(col.name) ?? [];
      const counts = new Map<string, number>();
      for (const v of vals) {
        const key = v.trim();
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
      const sortedCounts = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
      if (sortedCounts.length >= 2) {
        const majority = sortedCounts[0];
        const minority = sortedCounts[sortedCounts.length - 1];
        const minorityPct = (minority[1] / col.nonNullCount) * 100;
        const ratio = majority[1] / Math.max(1, minority[1]);
        if (minorityPct < 20 || ratio >= 4) {
          issues.push({
            id: `imbalance-${col.name}`,
            category: 'class_imbalance',
            severity: minorityPct < 10 ? 'high' : 'medium',
            column: col.name,
            title: `Class imbalance in ${col.name} (minority "${minority[0]}" is ${minorityPct.toFixed(1)}%)`,
            detail: `Majority class "${majority[0]}" (${majority[1]}) outnumbers minority class "${minority[0]}" (${minority[1]}) by ${ratio.toFixed(1)}:1.`,
            recommendation: `If "${col.name}" is used as a target, apply stratified sampling, class weights, or SMOTE, and evaluate with PR-AUC / F1 rather than accuracy alone.`,
          });
        }
      }
    }

    // 9. High-cardinality categories
    if (
      col.inferredType === 'categorical' &&
      (col.uniqueCount > 25 ||
        (col.nonNullCount >= 20 && col.uniqueCount > 10 && col.uniqueCount / col.nonNullCount > 0.5))
    ) {
      issues.push({
        id: `cardinality-${col.name}`,
        category: 'high_cardinality',
        severity: col.uniqueCount > 50 ? 'medium' : 'low',
        column: col.name,
        title: `High cardinality in ${col.name} (${col.uniqueCount} unique categories)`,
        detail: `One-hot encoding "${col.name}" would create ${col.uniqueCount} sparse dimensions.`,
        recommendation: `Group infrequent levels into "Other", or use frequency encoding, out-of-fold target encoding, or native categorical splits (CatBoost/LightGBM).`,
      });
    }

    // 10. Inconsistent category labels (case / whitespace variants)
    if (col.inferredType === 'categorical') {
      const vals = rawNonNullByCol.get(col.name) ?? [];
      const exactSet = new Set(vals);
      const canonicalMap = new Map<string, Set<string>>();
      for (const v of vals) {
        const canon = v.trim().toLowerCase().replace(/\s+/g, ' ');
        if (!canonicalMap.has(canon)) canonicalMap.set(canon, new Set());
        canonicalMap.get(canon)!.add(v);
      }
      const collisions = Array.from(canonicalMap.values()).filter((s) => s.size > 1);
      if (collisions.length > 0 && exactSet.size > canonicalMap.size) {
        const exampleVariants = Array.from(collisions[0]).slice(0, 3).map((v) => `"${v}"`).join(', ');
        issues.push({
          id: `inconsistent-${col.name}`,
          category: 'inconsistent_labels',
          severity: 'medium',
          column: col.name,
          title: `Inconsistent category labels in ${col.name}`,
          detail: `Case or whitespace variations collapse ${exactSet.size} raw labels into ${canonicalMap.size} canonical values (e.g., ${exampleVariants}).`,
          recommendation: `Trim whitespace and normalize letter casing in "${col.name}" before encoding.`,
        });
      }
    }
  }

  // 11. Strong correlations
  for (const pair of strongCorrelations) {
    issues.push({
      id: `corr-${pair.colA}-${pair.colB}`,
      category: 'strong_correlation',
      severity: Math.abs(pair.r) >= 0.9 ? 'high' : 'medium',
      title: `Strong correlation between ${pair.colA} and ${pair.colB} (r = ${pair.r.toFixed(2)})`,
      detail: `Linear correlation |r| >= 0.7 indicates substantial shared variance / potential multicollinearity.`,
      recommendation: `Evaluate Variance Inflation Factor (VIF); consider dropping one feature, combining them, or applying L2 regularization / PCA for linear models.`,
    });
  }

  const totalMissingPct = totalCells > 0 ? (totalMissingCells / totalCells) * 100 : 0;

  return {
    fileName,
    sheetName,
    rowCount,
    columnCount,
    totalCells,
    totalMissingCells,
    totalMissingPct,
    duplicateRowCount,
    columns,
    issues,
    strongCorrelations,
    previewRows: rows.slice(0, 5),
    sampleRowsForAi: pickSampleRows(rows, 8),
  };
}
