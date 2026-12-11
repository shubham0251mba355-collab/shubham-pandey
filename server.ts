import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';
import type { DatasetProfile, GeminiRecommendations } from './src/types/analytics.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

const recommendationsSchema = {
  type: Type.OBJECT,
  properties: {
    dataset_summary: {
      type: Type.STRING,
      description:
        'A concise, quantitative executive summary of this exact dataset based on its row count, column composition, data quality, and analytical potential.',
    },
    preprocessing_steps: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description:
        'Ordered, concrete preprocessing steps referencing exact column names and detected data-quality issues.',
    },
    analytical_objectives: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          objective: {
            type: Type.STRING,
            description: 'Clear, specific analytical or predictive objective grounded in the dataset columns.',
          },
          problem_type: {
            type: Type.STRING,
            description:
              'Analytical paradigm, e.g., Binary Classification, Multi-class Classification, Regression, Clustering, Time-Series Forecasting, Anomaly Detection, Association Rule Mining, or Text Analysis.',
          },
          target_variable: {
            type: Type.STRING,
            description:
              'Exact target column name from the dataset, or "None (Unsupervised)" when no target column applies.',
          },
          input_variables: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description:
              'Exact input column names from the dataset, strictly excluding identifier columns and target-leakage columns.',
          },
          ranked_algorithms: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                rank: { type: Type.INTEGER },
                algorithm: { type: Type.STRING },
                why_suitable: { type: Type.STRING },
                key_considerations: { type: Type.STRING },
              },
              required: ['rank', 'algorithm', 'why_suitable', 'key_considerations'],
            },
            description: '3 to 5 suitable algorithms ranked from 1 (best) to N.',
          },
          best_algorithm: {
            type: Type.STRING,
            description: 'Name of the #1 recommended algorithm.',
          },
          best_algorithm_justification: {
            type: Type.STRING,
            description:
              'Specific justification citing actual sample size, feature types, missingness, class imbalance, skewness, outliers, and correlations in this dataset.',
          },
          evaluation_metrics: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
            description: 'Metrics tailored to the problem type and dataset characteristics (e.g. class imbalance or outliers).',
          },
        },
        required: [
          'objective',
          'problem_type',
          'target_variable',
          'input_variables',
          'ranked_algorithms',
          'best_algorithm',
          'best_algorithm_justification',
          'evaluation_metrics',
        ],
      },
    },
    statistical_techniques: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          technique: { type: Type.STRING },
          purpose: { type: Type.STRING },
          applies_to: { type: Type.STRING },
        },
        required: ['technique', 'purpose', 'applies_to'],
      },
    },
    business_applications: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    expected_outcomes: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    limitations: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: [
    'dataset_summary',
    'preprocessing_steps',
    'analytical_objectives',
    'statistical_techniques',
    'business_applications',
    'expected_outcomes',
    'limitations',
  ],
};

const SYSTEM_INSTRUCTION = `You are a senior principal data scientist advising an analytics team.
Rules you MUST follow strictly:
1. Use ONLY the supplied dataset profile (column statistics, data-quality issues, strong correlations, and up to 8 sample rows). Never invent columns, metrics, or facts not supported by the supplied profile.
2. Identify ALL sensible analytical objectives genuinely supported by the columns and structure (covering applicable paradigms among prediction, classification, regression, clustering, forecasting, anomaly detection, association analysis, and text analysis).
3. Use EXACT column names from the supplied column profile.
4. Strictly EXCLUDE identifier columns (IDs, primary keys, UUIDs) and any potential target-leakage columns from input_variables. Explain exclusions in key_considerations or preprocessing_steps when relevant.
5. Rank 3 to 5 suitable algorithms per objective. Do NOT restrict yourself to a predefined list of algorithms; select from the full breadth of statistical, machine learning, deep learning, time-series, clustering, anomaly detection, NLP, or association algorithms appropriate for the data.
6. Justify best_algorithm using the dataset's actual row count, column count, feature types, missingness percentages, class imbalance ratios, skewness, outliers, and strong correlations.
7. Be deeply specific to this exact dataset — never write generic boilerplate.`;

function sanitizeProfileForPrompt(profile: DatasetProfile) {
  return {
    fileName: profile.fileName,
    sheetName: profile.sheetName ?? null,
    rowCount: profile.rowCount,
    columnCount: profile.columnCount,
    totalMissingCells: profile.totalMissingCells,
    totalMissingPct: Number(profile.totalMissingPct.toFixed(2)),
    duplicateRowCount: profile.duplicateRowCount,
    columns: profile.columns.map((c) => ({
      name: c.name,
      inferredType: c.inferredType,
      nonNullCount: c.nonNullCount,
      missingCount: c.missingCount,
      missingPct: Number(c.missingPct.toFixed(2)),
      uniqueCount: c.uniqueCount,
      numericSummary: c.numericSummary
        ? {
            min: c.numericSummary.min,
            q1: c.numericSummary.q1,
            median: c.numericSummary.median,
            mean: c.numericSummary.mean,
            q3: c.numericSummary.q3,
            max: c.numericSummary.max,
            std: c.numericSummary.std,
            skew: c.numericSummary.skew,
            iqrOutliers: c.numericSummary.iqrOutliers,
            iqrOutliersPct: c.numericSummary.iqrOutliersPct,
          }
        : undefined,
      categoricalSummary: c.categoricalSummary,
    })),
    detectedIssues: profile.issues.map((i) => ({
      category: i.category,
      severity: i.severity,
      column: i.column ?? null,
      title: i.title,
      detail: i.detail,
      recommendation: i.recommendation,
    })),
    strongCorrelations: profile.strongCorrelations,
    sampleRows: (profile.sampleRowsForAi || []).slice(0, 8),
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.post('/api/recommendations', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
      if (!apiKey) {
        res.status(500).json({
          error:
            'Gemini API key is not configured on the server. Set GEMINI_API_KEY in AI Studio Secrets.',
        });
        return;
      }

      const { profile, businessContext } = req.body as {
        profile?: DatasetProfile;
        businessContext?: string;
      };

      if (!profile || !Array.isArray(profile.columns) || profile.columns.length === 0) {
        res.status(400).json({
          error: 'Invalid dataset profile supplied. Please upload and profile a valid dataset first.',
        });
        return;
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const promptPayload = {
        businessContext:
          typeof businessContext === 'string' && businessContext.trim().length > 0
            ? businessContext.trim()
            : 'No additional business context provided; infer realistic domain context strictly from column names and sample values.',
        datasetProfile: sanitizeProfileForPrompt(profile),
      };

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: `Analyze this dataset profile and return structured data analytics and machine learning recommendations in JSON.\n\n${JSON.stringify(promptPayload, null, 2)}`,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          responseMimeType: 'application/json',
          responseSchema: recommendationsSchema,
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({
          error: 'The Gemini model returned an empty response. Please try again.',
        });
        return;
      }

      const parsed = JSON.parse(rawText) as GeminiRecommendations;
      res.json(parsed);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Unexpected error calling Gemini API.';
      console.error('[/api/recommendations] Error:', err);
      const statusMatch = message.match(/\b(400|401|403|404|429|500|502|503)\b/);
      const status = statusMatch ? Number(statusMatch[1]) : 500;
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
