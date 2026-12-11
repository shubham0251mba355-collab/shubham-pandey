export type InferredColumnType =
  | 'numeric'
  | 'categorical'
  | 'boolean'
  | 'datetime'
  | 'identifier'
  | 'free_text';

export interface NumericSummary {
  min: number;
  q1: number;
  median: number;
  mean: number;
  q3: number;
  max: number;
  std: number;
  skew: number;
  iqrOutliers: number;
  iqrOutliersPct: number;
}

export interface ValueCount {
  value: string;
  count: number;
  pct: number;
}

export interface CategoricalSummary {
  topValues: ValueCount[];
  minDate?: string;
  maxDate?: string;
}

export interface ColumnProfile {
  name: string;
  inferredType: InferredColumnType;
  nonNullCount: number;
  missingCount: number;
  missingPct: number;
  uniqueCount: number;
  numericSummary?: NumericSummary;
  categoricalSummary?: CategoricalSummary;
}

export type IssueSeverity = 'high' | 'medium' | 'low';

export type IssueCategory =
  | 'missing_values'
  | 'duplicates'
  | 'outliers'
  | 'skewness'
  | 'constant_column'
  | 'identifier_column'
  | 'class_imbalance'
  | 'high_cardinality'
  | 'inconsistent_labels'
  | 'strong_correlation'
  | 'small_sample_size';

export interface DataQualityIssue {
  id: string;
  category: IssueCategory;
  severity: IssueSeverity;
  column?: string;
  title: string;
  detail: string;
  recommendation: string;
}

export interface CorrelationPair {
  colA: string;
  colB: string;
  r: number;
}

export interface DatasetProfile {
  fileName: string;
  sheetName?: string;
  rowCount: number;
  columnCount: number;
  totalCells: number;
  totalMissingCells: number;
  totalMissingPct: number;
  duplicateRowCount: number;
  columns: ColumnProfile[];
  issues: DataQualityIssue[];
  strongCorrelations: CorrelationPair[];
  previewRows: Record<string, string>[];
  sampleRowsForAi: Record<string, string>[];
}

export interface RankedAlgorithm {
  rank: number;
  algorithm: string;
  why_suitable: string;
  key_considerations: string;
}

export interface AnalyticalObjective {
  objective: string;
  problem_type: string;
  target_variable: string;
  input_variables: string[];
  ranked_algorithms: RankedAlgorithm[];
  best_algorithm: string;
  best_algorithm_justification: string;
  evaluation_metrics: string[];
}

export interface StatisticalTechnique {
  technique: string;
  purpose: string;
  applies_to: string;
}

export interface GeminiRecommendations {
  dataset_summary: string;
  preprocessing_steps: string[];
  analytical_objectives: AnalyticalObjective[];
  statistical_techniques: StatisticalTechnique[];
  business_applications: string[];
  expected_outcomes: string[];
  limitations: string[];
}
