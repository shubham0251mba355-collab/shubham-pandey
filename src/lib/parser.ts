import Papa from 'papaparse';
import * as XLSX from 'xlsx';

export interface ParsedTabularData {
  fileName: string;
  fileType: 'csv' | 'tsv' | 'excel';
  sheetNames: string[];
  activeSheet?: string;
  headers: string[];
  rows: Record<string, string>[];
  workbook?: XLSX.WorkBook;
}

function formatCellValue(val: unknown): string {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) {
    if (Number.isNaN(val.getTime())) return '';
    const hasTime =
      val.getUTCHours() !== 0 ||
      val.getUTCMinutes() !== 0 ||
      val.getUTCSeconds() !== 0;
    return hasTime ? val.toISOString() : val.toISOString().slice(0, 10);
  }
  if (typeof val === 'number') {
    return Number.isFinite(val) ? String(val) : '';
  }
  if (typeof val === 'boolean') {
    return val ? 'true' : 'false';
  }
  return String(val);
}

function deduplicateHeaders(rawHeaders: string[]): string[] {
  const seen = new Map<string, number>();
  return rawHeaders.map((raw, idx) => {
    const base = raw.trim() || `Column_${idx + 1}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}_${count + 1}`;
  });
}

function normalizeRecords(
  rawRows: Record<string, unknown>[],
  rawFields?: string[],
): { headers: string[]; rows: Record<string, string>[] } {
  const sourceKeys =
    rawFields && rawFields.length > 0
      ? rawFields
      : rawRows.length > 0
        ? Object.keys(rawRows[0])
        : [];

  const headers = deduplicateHeaders(sourceKeys);
  const rows: Record<string, string>[] = [];

  for (const row of rawRows) {
    const record: Record<string, string> = {};
    let hasAnyValue = false;
    sourceKeys.forEach((origKey, i) => {
      const cleanKey = headers[i];
      const formatted = formatCellValue(row[origKey]);
      if (formatted.trim() !== '') {
        hasAnyValue = true;
      }
      record[cleanKey] = formatted;
    });
    if (hasAnyValue) {
      rows.push(record);
    }
  }

  return { headers, rows };
}

export function extractExcelSheet(
  workbook: XLSX.WorkBook,
  sheetName: string,
  fileName: string,
): ParsedTabularData {
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) {
    throw new Error(`Sheet "${sheetName}" could not be found in this workbook.`);
  }

  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  if (matrix.length === 0) {
    throw new Error(`Sheet "${sheetName}" is empty.`);
  }

  const rawHeaderRow = (matrix[0] || []).map((cell) => formatCellValue(cell));
  const dataRowsMatrix = matrix.slice(1);

  if (rawHeaderRow.length === 0 || rawHeaderRow.every((h) => h === '')) {
    throw new Error(`Sheet "${sheetName}" does not contain valid column headers in the first row.`);
  }

  const headers = deduplicateHeaders(rawHeaderRow);
  const rows: Record<string, string>[] = [];

  for (const rawRow of dataRowsMatrix) {
    if (!Array.isArray(rawRow)) continue;
    const record: Record<string, string> = {};
    let hasValue = false;
    headers.forEach((header, idx) => {
      const val = formatCellValue(rawRow[idx]);
      if (val.trim() !== '') hasValue = true;
      record[header] = val;
    });
    if (hasValue) {
      rows.push(record);
    }
  }

  if (rows.length === 0) {
    throw new Error(`Sheet "${sheetName}" contains headers but no data rows.`);
  }

  return {
    fileName,
    fileType: 'excel',
    sheetNames: workbook.SheetNames,
    activeSheet: sheetName,
    headers,
    rows,
    workbook,
  };
}

export async function parseDatasetFile(file: File): Promise<ParsedTabularData> {
  const fileName = file.name;
  const lowerName = fileName.toLowerCase();

  if (file.size === 0) {
    throw new Error('The uploaded file is empty (0 bytes).');
  }

  if (lowerName.endsWith('.csv') || lowerName.endsWith('.tsv')) {
    const text = await file.text();
    if (!text.trim()) {
      throw new Error('The uploaded file contains no readable data.');
    }

    const isTsv = lowerName.endsWith('.tsv');
    const result = Papa.parse<Record<string, unknown>>(text, {
      header: true,
      skipEmptyLines: 'greedy',
      delimiter: isTsv ? '\t' : '',
    });

    if (result.errors && result.errors.length > 0 && result.data.length === 0) {
      throw new Error(
        `Could not parse ${isTsv ? 'TSV' : 'CSV'} file: ${result.errors[0].message}`,
      );
    }

    const fields = result.meta.fields ?? [];
    const { headers, rows } = normalizeRecords(result.data, fields);

    if (headers.length === 0 || rows.length === 0) {
      throw new Error('No data rows or columns were found in the uploaded file.');
    }

    return {
      fileName,
      fileType: isTsv ? 'tsv' : 'csv',
      sheetNames: [],
      headers,
      rows,
    };
  }

  if (lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls')) {
    const buffer = await file.arrayBuffer();
    let workbook: XLSX.WorkBook;
    try {
      workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
    } catch {
      throw new Error('The Excel file appears corrupted or cannot be read.');
    }

    if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
      throw new Error('The Excel workbook contains no sheets.');
    }

    // Try the first sheet, or fall back to the first non-empty sheet if sheet 1 is blank
    let lastError: Error | null = null;
    for (const candidateSheet of workbook.SheetNames) {
      try {
        return extractExcelSheet(workbook, candidateSheet, fileName);
      } catch (err) {
        lastError = err instanceof Error ? err : new Error('Failed to read sheet.');
      }
    }

    throw lastError ?? new Error('All sheets in this Excel workbook appear empty.');
  }

  throw new Error(
    'Unsupported file format. Please upload a .csv, .tsv, .xlsx, or .xls file.',
  );
}
