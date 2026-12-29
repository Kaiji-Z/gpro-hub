import { getValidAccessToken } from '../auth/oauth.js';
import type {
  CreateSpreadsheetInput,
  CreateSpreadsheetResult,
  SheetValuesResult,
  SheetWriteInput,
  SheetWriteResult,
} from '../types.js';
import { googleJsonFetch } from './http.js';

export const SHEETS_API = 'https://sheets.googleapis.com/v4/spreadsheets';
export const SHEETS_SCOPES = ['https://www.googleapis.com/auth/spreadsheets'];

/**
 * Parse a JSON 2D array or RFC-4180 CSV string into string[][] rows.
 */
export function parseTabularValues(raw: string): string[][] {
  const trimmed = raw.trim();
  if (!trimmed) {
    throw new Error('Values input is empty.');
  }

  if (trimmed.startsWith('[')) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new Error('Invalid JSON in values input. Provide a 2D array or CSV.');
    }
    if (!Array.isArray(parsed) || !parsed.every((row) => Array.isArray(row))) {
      throw new Error('JSON values input must be a 2D array (e.g. [["Name","Value"],["A","1"]]).');
    }
    return parsed.map((row) => row.map((cell) => (cell === null || cell === undefined ? '' : String(cell))));
  }

  // RFC-4180 CSV parser
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (inQuotes) {
      if (ch === '"') {
        if (trimmed[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r') {
      if (trimmed[i + 1] === '\n') i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field);
  rows.push(row);
  return rows;
}

export async function readSheet(
  vaultDir: string,
  options: { spreadsheetId: string; range: string }
): Promise<SheetValuesResult> {
  const { accessToken } = await getValidAccessToken(vaultDir);
  const url = `${SHEETS_API}/${encodeURIComponent(options.spreadsheetId)}/values/${encodeURIComponent(options.range)}`;
  const raw = await googleJsonFetch<{
    range?: string;
    majorDimension?: string;
    values?: unknown[][];
  }>(url, {
    service: 'sheets',
    vaultDir,
    requiredScopes: SHEETS_SCOPES,
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  return {
    spreadsheetId: options.spreadsheetId,
    range: raw.range ?? options.range,
    majorDimension: raw.majorDimension ?? 'ROWS',
    values: (raw.values ?? []).map((r) => r.map((c) => (c === null || c === undefined ? '' : String(c)))),
  };
}

export async function writeSheet(
  vaultDir: string,
  input: SheetWriteInput
): Promise<SheetWriteResult> {
  const rowCount = input.values.length;
  const colCount = input.values.reduce((max, row) => Math.max(max, row.length), 0);
  const cellCount = input.values.reduce((sum, row) => sum + row.length, 0);

  if (input.dryRun) {
    return {
      spreadsheetId: input.spreadsheetId,
      updatedRange: input.range,
      updatedRows: rowCount,
      updatedColumns: colCount,
      updatedCells: cellCount,
      dryRun: true,
    };
  }

  const { accessToken } = await getValidAccessToken(vaultDir);
  const url = new URL(
    `${SHEETS_API}/${encodeURIComponent(input.spreadsheetId)}/values/${encodeURIComponent(input.range)}`
  );
  url.searchParams.set('valueInputOption', input.valueInputOption ?? 'USER_ENTERED');

  const raw = await googleJsonFetch<{
    spreadsheetId?: string;
    updatedRange?: string;
    updatedRows?: number;
    updatedColumns?: number;
    updatedCells?: number;
  }>(url.toString(), {
    service: 'sheets',
    method: 'PUT',
    vaultDir,
    requiredScopes: SHEETS_SCOPES,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      range: input.range,
      majorDimension: 'ROWS',
      values: input.values,
    }),
  });

  return {
    spreadsheetId: raw.spreadsheetId ?? input.spreadsheetId,
    updatedRange: raw.updatedRange ?? input.range,
    updatedRows: raw.updatedRows ?? rowCount,
    updatedColumns: raw.updatedColumns ?? colCount,
    updatedCells: raw.updatedCells ?? cellCount,
  };
}

export async function createSpreadsheet(
  vaultDir: string,
  input: CreateSpreadsheetInput
): Promise<CreateSpreadsheetResult> {
  const sheetTitles =
    input.sheetTitles && input.sheetTitles.length > 0 ? input.sheetTitles : ['Sheet1'];

  if (input.dryRun) {
    const id = `dryrun-sheet-${Date.now()}`;
    return {
      spreadsheetId: id,
      title: input.title,
      spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${id}/edit`,
      sheetTitles,
      dryRun: true,
    };
  }

  const { accessToken } = await getValidAccessToken(vaultDir);
  const raw = await googleJsonFetch<{
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: Array<{ properties?: { title?: string } }>;
  }>(SHEETS_API, {
    service: 'sheets',
    method: 'POST',
    vaultDir,
    requiredScopes: SHEETS_SCOPES,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: { title: input.title },
      sheets: sheetTitles.map((title) => ({ properties: { title } })),
    }),
  });

  return {
    spreadsheetId: raw.spreadsheetId,
    title: raw.properties?.title ?? input.title,
    spreadsheetUrl:
      raw.spreadsheetUrl ?? `https://docs.google.com/spreadsheets/d/${raw.spreadsheetId}/edit`,
    sheetTitles:
      raw.sheets?.map((s) => s.properties?.title).filter((t): t is string => Boolean(t)) ??
      sheetTitles,
  };
}
