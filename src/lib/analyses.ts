import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import type {
  ColumnProfile,
  DatasetProfile,
  GeminiRecommendations,
} from '../types/analytics';
import { db, handleFirestoreError, OperationType } from './firebase';

export interface SavedAnalysis {
  id: string;
  ownerId: string;
  title: string;
  fileName: string;
  sheetName: string;
  businessContext: string;
  rowCount: number;
  columnCount: number;
  totalMissingCells: number;
  totalMissingPct: number;
  duplicateRowCount: number;
  profile: DatasetProfile;
  hasRecommendations: boolean;
  recommendations: GeminiRecommendations | null;
  createdAtMs: number;
  updatedAtMs: number;
}

function clampStr(value: string | undefined | null, maxLen: number, fallback = ''): string {
  const s = (value ?? fallback).toString();
  return s.length > maxLen ? s.slice(0, maxLen) : s;
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

function sanitizeColumnProfile(col: ColumnProfile): ColumnProfile {
  return stripUndefined({
    name: clampStr(col.name, 120, 'column'),
    inferredType: col.inferredType,
    nonNullCount: Math.max(0, Math.round(col.nonNullCount)),
    missingCount: Math.max(0, Math.round(col.missingCount)),
    missingPct: Number(Math.max(0, Math.min(100, col.missingPct)).toFixed(2)),
    uniqueCount: Math.max(0, Math.round(col.uniqueCount)),
    numericSummary: col.numericSummary
      ? {
          min: col.numericSummary.min,
          q1: col.numericSummary.q1,
          median: col.numericSummary.median,
          mean: col.numericSummary.mean,
          q3: col.numericSummary.q3,
          max: col.numericSummary.max,
          std: col.numericSummary.std,
          skew: col.numericSummary.skew,
          iqrOutliers: Math.max(0, Math.round(col.numericSummary.iqrOutliers)),
          iqrOutliersPct: Number(
            Math.max(0, Math.min(100, col.numericSummary.iqrOutliersPct)).toFixed(2),
          ),
        }
      : undefined,
    categoricalSummary: col.categoricalSummary
      ? {
          topValues: col.categoricalSummary.topValues.slice(0, 5).map((tv) => ({
            value: clampStr(tv.value, 160),
            count: Math.max(0, Math.round(tv.count)),
            pct: Number(Math.max(0, Math.min(100, tv.pct)).toFixed(2)),
          })),
          minDate: col.categoricalSummary.minDate
            ? clampStr(col.categoricalSummary.minDate, 64)
            : undefined,
          maxDate: col.categoricalSummary.maxDate
            ? clampStr(col.categoricalSummary.maxDate, 64)
            : undefined,
        }
      : undefined,
  });
}

function sanitizeRowList(rows: Record<string, string>[], maxRows: number): Record<string, string>[] {
  return rows.slice(0, maxRows).map((row) => {
    const clean: Record<string, string> = {};
    const entries = Object.entries(row).slice(0, 80);
    for (const [k, v] of entries) {
      clean[clampStr(k, 120, 'col')] = clampStr(v, 300);
    }
    return clean;
  });
}

function sanitizeProfileMap(profile: DatasetProfile) {
  return {
    columns: profile.columns.slice(0, 80).map(sanitizeColumnProfile),
    issues: profile.issues.slice(0, 60).map((issue) =>
      stripUndefined({
        id: clampStr(issue.id, 128, 'issue'),
        category: issue.category,
        severity: issue.severity,
        column: issue.column ? clampStr(issue.column, 120) : undefined,
        title: clampStr(issue.title, 200),
        detail: clampStr(issue.detail, 500),
        recommendation: clampStr(issue.recommendation, 500),
      }),
    ),
    strongCorrelations: profile.strongCorrelations.slice(0, 40).map((pair) => ({
      colA: clampStr(pair.colA, 120),
      colB: clampStr(pair.colB, 120),
      r: Number(pair.r.toFixed(4)),
    })),
    previewRows: sanitizeRowList(profile.previewRows, 5),
    sampleRowsForAi: sanitizeRowList(profile.sampleRowsForAi, 8),
  };
}

export function sanitizeRecommendationsMap(rec: GeminiRecommendations | null) {
  if (!rec) return {};
  return {
    dataset_summary: clampStr(rec.dataset_summary, 8000, 'Summary unavailable.'),
    preprocessing_steps: (rec.preprocessing_steps || [])
      .slice(0, 30)
      .map((s) => clampStr(s, 1000)),
    analytical_objectives: (rec.analytical_objectives || []).slice(0, 20).map((obj) => ({
      objective: clampStr(obj.objective, 500),
      problem_type: clampStr(obj.problem_type, 120),
      target_variable: clampStr(obj.target_variable, 160),
      input_variables: (obj.input_variables || []).slice(0, 80).map((v) => clampStr(v, 120)),
      ranked_algorithms: (obj.ranked_algorithms || []).slice(0, 10).map((alg) => ({
        rank: Math.max(1, Math.round(alg.rank)),
        algorithm: clampStr(alg.algorithm, 160),
        why_suitable: clampStr(alg.why_suitable, 1000),
        key_considerations: clampStr(alg.key_considerations, 1000),
      })),
      best_algorithm: clampStr(obj.best_algorithm, 160),
      best_algorithm_justification: clampStr(obj.best_algorithm_justification, 2000),
      evaluation_metrics: (obj.evaluation_metrics || [])
        .slice(0, 15)
        .map((m) => clampStr(m, 120)),
    })),
    statistical_techniques: (rec.statistical_techniques || []).slice(0, 25).map((t) => ({
      technique: clampStr(t.technique, 160),
      purpose: clampStr(t.purpose, 800),
      applies_to: clampStr(t.applies_to, 400),
    })),
    business_applications: (rec.business_applications || [])
      .slice(0, 20)
      .map((s) => clampStr(s, 800)),
    expected_outcomes: (rec.expected_outcomes || [])
      .slice(0, 20)
      .map((s) => clampStr(s, 800)),
    limitations: (rec.limitations || []).slice(0, 20).map((s) => clampStr(s, 800)),
  };
}

export async function upsertUserProfile(user: User): Promise<void> {
  const path = `users/${user.uid}`;
  const ref = doc(db, 'users', user.uid);
  const displayName = clampStr(user.displayName || user.email?.split('@')[0], 120, 'Analyst');
  const email = clampStr(user.email, 254, 'unknown@example.com');

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName,
        email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const existing = snap.data();
      if (existing.displayName !== displayName || existing.email !== email) {
        await updateDoc(ref, {
          displayName,
          email,
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

function timestampToMs(ts: unknown): number {
  if (ts instanceof Timestamp) return ts.toMillis();
  return Date.now();
}

export async function listUserAnalyses(uid: string): Promise<SavedAnalysis[]> {
  const path = 'analyses';
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      limit(30),
    );
    const snapshot = await getDocs(q);
    const items: SavedAnalysis[] = snapshot.docs.map((docSnap) => {
      const d = docSnap.data();
      const profileMap = (d.profile ?? {}) as Partial<DatasetProfile>;
      const sheetName = typeof d.sheetName === 'string' && d.sheetName ? d.sheetName : undefined;
      const fullProfile: DatasetProfile = {
        fileName: String(d.fileName ?? 'dataset'),
        sheetName,
        rowCount: Number(d.rowCount ?? 0),
        columnCount: Number(d.columnCount ?? 0),
        totalCells: Number(d.rowCount ?? 0) * Number(d.columnCount ?? 0),
        totalMissingCells: Number(d.totalMissingCells ?? 0),
        totalMissingPct: Number(d.totalMissingPct ?? 0),
        duplicateRowCount: Number(d.duplicateRowCount ?? 0),
        columns: Array.isArray(profileMap.columns) ? profileMap.columns : [],
        issues: Array.isArray(profileMap.issues) ? profileMap.issues : [],
        strongCorrelations: Array.isArray(profileMap.strongCorrelations)
          ? profileMap.strongCorrelations
          : [],
        previewRows: Array.isArray(profileMap.previewRows) ? profileMap.previewRows : [],
        sampleRowsForAi: Array.isArray(profileMap.sampleRowsForAi)
          ? profileMap.sampleRowsForAi
          : [],
      };

      const hasRecommendations = Boolean(d.hasRecommendations);
      const recs = hasRecommendations ? (d.recommendations as GeminiRecommendations) : null;

      return {
        id: docSnap.id,
        ownerId: String(d.ownerId ?? uid),
        title: String(d.title ?? d.fileName ?? 'Untitled analysis'),
        fileName: String(d.fileName ?? 'dataset'),
        sheetName: String(d.sheetName ?? ''),
        businessContext: String(d.businessContext ?? ''),
        rowCount: Number(d.rowCount ?? 0),
        columnCount: Number(d.columnCount ?? 0),
        totalMissingCells: Number(d.totalMissingCells ?? 0),
        totalMissingPct: Number(d.totalMissingPct ?? 0),
        duplicateRowCount: Number(d.duplicateRowCount ?? 0),
        profile: fullProfile,
        hasRecommendations,
        recommendations: recs,
        createdAtMs: timestampToMs(d.createdAt),
        updatedAtMs: timestampToMs(d.updatedAt),
      };
    });

    items.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createSavedAnalysis(params: {
  uid: string;
  title?: string;
  profile: DatasetProfile;
  businessContext: string;
  recommendations: GeminiRecommendations | null;
}): Promise<SavedAnalysis> {
  const docRef = doc(collection(db, 'analyses'));
  const path = `analyses/${docRef.id}`;

  const titleDefault = params.profile.sheetName
    ? `${params.profile.fileName} (${params.profile.sheetName})`
    : params.profile.fileName;

  const title = clampStr(params.title || titleDefault, 160, 'Dataset Analysis');
  const fileName = clampStr(params.profile.fileName, 200, 'dataset.csv');
  const sheetName = clampStr(params.profile.sheetName ?? '', 120, '');
  const businessContext = clampStr(params.businessContext, 1000, '');
  const hasRecommendations = Boolean(params.recommendations);
  const sanitizedProfile = sanitizeProfileMap(params.profile);
  const sanitizedRecs = sanitizeRecommendationsMap(params.recommendations);
  const totalMissingPct = Number(
    Math.max(0, Math.min(100, params.profile.totalMissingPct)).toFixed(2),
  );

  const payload = {
    ownerId: params.uid,
    title,
    fileName,
    sheetName,
    businessContext,
    rowCount: Math.max(0, Math.round(params.profile.rowCount)),
    columnCount: Math.max(1, Math.round(params.profile.columnCount)),
    totalMissingCells: Math.max(0, Math.round(params.profile.totalMissingCells)),
    totalMissingPct,
    duplicateRowCount: Math.max(0, Math.round(params.profile.duplicateRowCount)),
    profile: sanitizedProfile,
    hasRecommendations,
    recommendations: sanitizedRecs,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(docRef, payload);
    const now = Date.now();
    return {
      id: docRef.id,
      ownerId: params.uid,
      title,
      fileName,
      sheetName,
      businessContext,
      rowCount: payload.rowCount,
      columnCount: payload.columnCount,
      totalMissingCells: payload.totalMissingCells,
      totalMissingPct: payload.totalMissingPct,
      duplicateRowCount: payload.duplicateRowCount,
      profile: {
        ...params.profile,
        columns: sanitizedProfile.columns,
        issues: sanitizedProfile.issues,
        strongCorrelations: sanitizedProfile.strongCorrelations,
        previewRows: sanitizedProfile.previewRows,
        sampleRowsForAi: sanitizedProfile.sampleRowsForAi,
      },
      hasRecommendations,
      recommendations: hasRecommendations ? (sanitizedRecs as GeminiRecommendations) : null,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateSavedAnalysisRecommendations(params: {
  analysisId: string;
  businessContext: string;
  recommendations: GeminiRecommendations;
}): Promise<void> {
  const path = `analyses/${params.analysisId}`;
  try {
    await updateDoc(doc(db, 'analyses', params.analysisId), {
      businessContext: clampStr(params.businessContext, 1000, ''),
      hasRecommendations: true,
      recommendations: sanitizeRecommendationsMap(params.recommendations),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function renameSavedAnalysis(analysisId: string, newTitle: string): Promise<string> {
  const cleanTitle = clampStr(newTitle.trim(), 160, 'Untitled analysis');
  const path = `analyses/${analysisId}`;
  try {
    await updateDoc(doc(db, 'analyses', analysisId), {
      title: cleanTitle,
      updatedAt: serverTimestamp(),
    });
    return cleanTitle;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSavedAnalysis(analysisId: string): Promise<void> {
  const path = `analyses/${analysisId}`;
  try {
    await deleteDoc(doc(db, 'analyses', analysisId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
