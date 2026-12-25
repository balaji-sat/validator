export const MAX_CSV_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_BULK_ROWS = 500;

export interface ParsedCsvResult {
  headers: string[];
  rows: string[][];
  detectedColumnIndex: number;
  hasHeader: boolean;
}

const KNOWN_EMAIL_HEADERS = ['email', 'email_address', 'emailaddress', 'mail', 'e-mail', 'entry', 'value', 'address'];
const KNOWN_USERNAME_HEADERS = ['username', 'user_name', 'handle', 'user', 'login', 'entry', 'value', 'name'];

export function sanitizeCsvCell(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  // Protect against spreadsheet formula injection (=, +, -, @, tab, CR)
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

export function buildSafeCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [headers.map(sanitizeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(row.map(sanitizeCsvCell).join(','));
  }
  return `${lines.join('\r\n')}\r\n`;
}

export function validateCsvContentSafety(buffer: Buffer): { ok: boolean; error?: string; text?: string } {
  if (buffer.length === 0) {
    return { ok: false, error: 'The uploaded CSV file is empty.' };
  }
  if (buffer.length > MAX_CSV_BYTES) {
    return { ok: false, error: 'CSV file exceeds the 2 MB upload limit.' };
  }

  // Reject obvious binary files containing null bytes or invalid control clusters
  const sampleLen = Math.min(buffer.length, 4096);
  for (let i = 0; i < sampleLen; i++) {
    if (buffer[i] === 0x00) {
      return {
        ok: false,
        error: 'The uploaded file appears to be binary rather than a valid UTF-8 CSV file.',
      };
    }
  }

  try {
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let text = decoder.decode(buffer);
    // Strip UTF-8 BOM if present
    if (text.charCodeAt(0) === 0xfeff) {
      text = text.slice(1);
    }
    return { ok: true, text };
  } catch {
    return {
      ok: false,
      error: 'File encoding error. Please upload a valid UTF-8 encoded CSV file.',
    };
  }
}

export function parseCsvText(
  text: string,
  validationType: 'email' | 'username',
  requestedColumn?: string | number
): ParsedCsvResult {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"') {
        if (next === '"') {
          currentField += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      if (currentField.length > 0) {
        throw new Error('Malformed CSV: unexpected quote character inside an unquoted field.');
      }
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField);
      currentField = '';
    } else if (ch === '\r') {
      if (next === '\n') i += 1;
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else if (ch === '\n') {
      currentRow.push(currentField);
      rows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (inQuotes) {
    throw new Error('Malformed CSV: unclosed double-quoted field.');
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField);
    rows.push(currentRow);
  }

  // Filter strictly blank trailing rows before inspecting header
  const nonEmptyRows = rows.filter((r) => r.some((cell) => cell.trim().length > 0));
  if (nonEmptyRows.length === 0) {
    return { headers: [], rows: [], detectedColumnIndex: 0, hasHeader: false };
  }

  const firstRow = nonEmptyRows[0].map((c) => c.trim());
  const preferredHeaders =
    validationType === 'email' ? KNOWN_EMAIL_HEADERS : KNOWN_USERNAME_HEADERS;

  const looksLikeHeader = firstRow.some((cell) => {
    const lower = cell.toLowerCase();
    return preferredHeaders.includes(lower) || lower === 'id' || lower === 'name' || lower === 'type';
  });

  // Also treat single cell without "@" as header if validationType is email and second row has "@"
  const emailHeaderHeuristic =
    validationType === 'email' &&
    nonEmptyRows.length > 1 &&
    !firstRow.some((c) => c.includes('@')) &&
    nonEmptyRows[1].some((c) => c.includes('@'));

  const hasHeader = looksLikeHeader || emailHeaderHeuristic;
  const headers = hasHeader
    ? firstRow.map((h, i) => h || `Column ${i + 1}`)
    : firstRow.map((_, i) => `Column ${i + 1}`);
  const dataRows = hasHeader ? nonEmptyRows.slice(1) : nonEmptyRows;

  let detectedColumnIndex = 0;
  if (typeof requestedColumn === 'number' && requestedColumn >= 0 && requestedColumn < headers.length) {
    detectedColumnIndex = requestedColumn;
  } else if (typeof requestedColumn === 'string' && requestedColumn.trim().length > 0) {
    const foundIdx = headers.findIndex(
      (h) => h.toLowerCase() === requestedColumn.trim().toLowerCase()
    );
    if (foundIdx >= 0) {
      detectedColumnIndex = foundIdx;
    }
  } else if (hasHeader) {
    const matchIdx = headers.findIndex((h) => preferredHeaders.includes(h.toLowerCase()));
    if (matchIdx >= 0) detectedColumnIndex = matchIdx;
  } else if (validationType === 'email' && dataRows.length > 0) {
    const emailIdx = dataRows[0].findIndex((c) => c.includes('@'));
    if (emailIdx >= 0) detectedColumnIndex = emailIdx;
  }

  return { headers, rows: dataRows, detectedColumnIndex, hasHeader };
}
