import { getValidAccessToken } from '../auth/oauth.js';
import type {
  CreateSpreadsheetInput,
  CreateSpreadsheetResult,
  SheetAppendInput,
  SheetUpsertInput,
  SheetUpsertResult,
  SheetUpsertRow,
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

function colLetter(index: number): string {
  let n = index + 1;
  let out = '';
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

function a1SheetName(sheetTitle: string): string {
  return `'${sheetTitle.replace(/'/g, "''")}'`;
}

export function parseUpsertInput(raw: string): SheetUpsertRow[] {
  const trimmed = raw.trim();
  if (!trimmed) throw new Error('Values input is empty.');
  if (trimmed.startsWith('[')) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      throw new Error('Invalid JSON in values input. Provide a 2D array, an array of objects, or CSV.');
    }
    if (!Array.isArray(parsed) || parsed.length === 0) {
      throw new Error('JSON values input must be a non-empty 2D array or array of objects.');
    }
    if (parsed.every((row) => row !== null && typeof row === 'object' && !Array.isArray(row))) {
      return parsed.map((row) => {
        const out: Record<string, string> = {};
        for (const [k, v] of Object.entries(row as Record<string, unknown>)) {
          out[k] = v === null || v === undefined ? '' : String(v);
        }
        return out;
      });
    }
    return parseTabularValues(trimmed);
  }
  return parseTabularValues(trimmed);
}

export async function appendSheet(
  vaultDir: string,
  input: SheetAppendInput
): Promise<SheetWriteResult> {
  if (!input.range?.trim()) throw new Error('sheets append requires --range <A1>.');
  const rowCount = input.values.length;
  const colCount = input.values.reduce((max, row) => Math.max(max, row.length), 0);
  const cellCount = input.values.reduce((sum, row) => sum + row.length, 0);
  if (rowCount === 0) throw new Error('sheets append requires at least one row of values.');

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
    `${SHEETS_API}/${encodeURIComponent(input.spreadsheetId)}/values/${encodeURIComponent(input.range)}:append`
  );
  url.searchParams.set('valueInputOption', input.valueInputOption ?? 'USER_ENTERED');
  url.searchParams.set('insertDataOption', 'INSERT_ROWS');
  const raw = await googleJsonFetch<{
    spreadsheetId?: string;
    updates?: {
      updatedRange?: string;
      updatedRows?: number;
      updatedColumns?: number;
      updatedCells?: number;
    };
  }>(url.toString(), {
    service: 'sheets',
    method: 'POST',
    vaultDir,
    requiredScopes: SHEETS_SCOPES,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ range: input.range, majorDimension: 'ROWS', values: input.values }),
  });

  const updates = raw.updates ?? {};
  return {
    spreadsheetId: raw.spreadsheetId ?? input.spreadsheetId,
    updatedRange: updates.updatedRange ?? input.range,
    updatedRows: updates.updatedRows ?? rowCount,
    updatedColumns: updates.updatedColumns ?? colCount,
    updatedCells: updates.updatedCells ?? cellCount,
  };
}

export async function upsertSheet(
  vaultDir: string,
  input: SheetUpsertInput
): Promise<SheetUpsertResult> {
  if (!input.key?.trim()) throw new Error('sheets upsert requires --key <column>.');
  if (!input.values || input.values.length === 0) {
    throw new Error('sheets upsert requires at least one row of values.');
  }
  if (input.dryRun) {
    return {
      spreadsheetId: input.spreadsheetId,
      sheetTitle: input.sheet ?? input.range?.split('!')[0] ?? '(first sheet)',
      key: input.key,
      keyColumnIndex: -1,
      updated: 0,
      inserted: input.values.length,
      totalRows: input.values.length,
      note: 'Dry run: row insertion/update counts are estimated; key matching runs on live apply.',
      dryRun: true,
    };
  }

  const { accessToken } = await getValidAccessToken(vaultDir);
  let sheetTitle = input.sheet?.trim();
  if (!sheetTitle && input.range?.includes('!')) sheetTitle = input.range.split('!')[0].replace(/^'|'$/g, '');
  if (!sheetTitle) {
    const meta = await googleJsonFetch<{ sheets?: Array<{ properties?: { title?: string } }> }>(
      `${SHEETS_API}/${encodeURIComponent(input.spreadsheetId)}?fields=sheets.properties.title`,
      {
        service: 'sheets',
        vaultDir,
        requiredScopes: SHEETS_SCOPES,
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    sheetTitle = meta.sheets?.[0]?.properties?.title ?? 'Sheet1';
  }

  const readRange = input.range ?? `${a1SheetName(sheetTitle)}!A:Z`;
  const current = await googleJsonFetch<{ values?: unknown[][] }>(
    `${SHEETS_API}/${encodeURIComponent(input.spreadsheetId)}/values/${encodeURIComponent(readRange)}`,
    {
      service: 'sheets',
      vaultDir,
      requiredScopes: SHEETS_SCOPES,
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  let rows = (current.values ?? []).map((r) => r.map((c) => (c === null || c === undefined ? '' : String(c))));
  const isObjectRow = (row: SheetUpsertRow): row is Record<string, string> => !Array.isArray(row);

  let header = rows[0];
  let needsHeaderInsert = false;
  if (!header || header.every((h) => !h.trim())) {
    if (!input.values.every(isObjectRow)) {
      throw new Error(
        'Target sheet is empty and has no header row; provide rows as JSON objects with column names so a header can be created.'
      );
    }
    const keys: string[] = [];
    for (const row of input.values) {
      if (isObjectRow(row)) {
        for (const k of Object.keys(row)) if (!keys.includes(k)) keys.push(k);
      }
    }
    header = keys;
    rows = [header];
    needsHeaderInsert = true;
  }

  const trimmedKey = input.key.trim();
  let keyColumnIndex = header.findIndex((h) => h.trim() === trimmedKey);
  if (keyColumnIndex === -1 && /^[A-Za-z]+$/.test(trimmedKey)) {
    const letters = trimmedKey.toUpperCase();
    let idx = 0;
    for (const ch of letters) idx = idx * 26 + (ch.charCodeAt(0) - 64);
    idx -= 1;
    if (idx >= 0 && idx < header.length) keyColumnIndex = idx;
  }
  if (keyColumnIndex === -1) {
    throw new Error(
      `Key column "${input.key}" not found in header row: ${header.map((h) => JSON.stringify(h)).join(', ')}. Use a header name or column letter (A, B, ...).`
    );
  }

  const normalized = input.values.map((row, idx) => {
    if (isObjectRow(row)) {
      const unknown = Object.keys(row).filter((k) => !header!.includes(k));
      if (unknown.length > 0) {
        throw new Error(
          `Row #${idx + 1} has unknown column(s) not present in the sheet header: ${unknown.join(', ')}`
        );
      }
      const out = header!.map((h) => row[h] ?? '');
      if (!out[keyColumnIndex].trim()) {
        throw new Error(`Row #${idx + 1} is missing a value for key column "${input.key}".`);
      }
      return out;
    }
    const out = header!.map((_, i) => (row[i] ?? '').toString());
    if (!out[keyColumnIndex].trim()) {
      throw new Error(`Row #${idx + 1} is missing a value for key column "${input.key}".`);
    }
    return out;
  });

  const existingData = rows.slice(1).map((r) => header!.map((_, i) => r[i] ?? ''));
  const updates: Array<{ rowNumber: number; values: string[] }> = [];
  const inserts: string[][] = [];
  for (const out of normalized) {
    const keyVal = out[keyColumnIndex];
    const foundIdx = existingData.findIndex((row) => row[keyColumnIndex] === keyVal);
    if (foundIdx !== -1) {
      updates.push({ rowNumber: foundIdx + 2, values: out });
      existingData[foundIdx] = out;
    } else {
      inserts.push(out);
      existingData.push(out);
    }
  }

  const valueInputOption = input.valueInputOption ?? 'USER_ENTERED';
  const sheetA1 = a1SheetName(sheetTitle);
  if (updates.length > 0) {
    const lastCol = colLetter(Math.max(header.length - 1, 0));
    await googleJsonFetch(
      `${SHEETS_API}/${encodeURIComponent(input.spreadsheetId)}/values:batchUpdate`,
      {
        service: 'sheets',
        method: 'POST',
        vaultDir,
        requiredScopes: SHEETS_SCOPES,
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          valueInputOption,
          data: updates.map((u) => ({
            range: `${sheetA1}!A${u.rowNumber}:${lastCol}${u.rowNumber}`,
            majorDimension: 'ROWS',
            values: [u.values],
          })),
        }),
      }
    );
  }

  const rowsToAppend = needsHeaderInsert ? [header, ...inserts] : inserts;
  if (rowsToAppend.length > 0) {
    const appendUrl = new URL(
      `${SHEETS_API}/${encodeURIComponent(input.spreadsheetId)}/values/${encodeURIComponent(`${a1SheetName(sheetTitle)}!A1`)}:append`
    );
    appendUrl.searchParams.set('valueInputOption', valueInputOption);
    appendUrl.searchParams.set('insertDataOption', 'INSERT_ROWS');
    await googleJsonFetch(appendUrl.toString(), {
      service: 'sheets',
      method: 'POST',
      vaultDir,
      requiredScopes: SHEETS_SCOPES,
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ majorDimension: 'ROWS', values: rowsToAppend }),
    });
  }

  return {
    spreadsheetId: input.spreadsheetId,
    sheetTitle,
    key: input.key,
    keyColumnIndex,
    updated: updates.length,
    inserted: inserts.length,
    totalRows: existingData.length,
  };
}
