import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import type {
  AppSettings,
  DashboardStatsResponse,
  DashboardTrendPoint,
  HistoryRecord,
} from '../../src/types/api.ts';
import {
  db,
  getAllProviderDomains,
  getAllRegisteredUsernames,
  getAllReservedUsernames,
  getDatabaseFileSizeBytes,
  getSettings,
  recordHistory,
  saveSettings,
} from '../db.ts';
import { DEFAULT_SETTINGS } from '../seedData.ts';
import { processBulkEntries } from '../services/bulkService.ts';
import {
  buildSafeCsv,
  MAX_BULK_ROWS,
  MAX_CSV_BYTES,
  parseCsvText,
  validateCsvContentSafety,
} from '../utils/csv.ts';
import { createRateLimiter } from '../utils/rateLimit.ts';
import { validateEmailAddress } from '../validators/emailValidator.ts';
import { validateUsername } from '../validators/usernameValidator.ts';

export const apiRouter = Router();

// Moderate rate limiting across API routes (180 requests / minute per IP)
apiRouter.use(createRateLimiter({ windowMs: 60_000, max: 180 }));

apiRouter.get('/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    service: 'validify-api',
    timestamp: new Date().toISOString(),
  });
});

const emailValidateSchema = z.object({
  email: z.string().max(400),
  saveToHistory: z.boolean().optional(),
});

const usernameValidateSchema = z.object({
  username: z.string().max(200),
  saveToHistory: z.boolean().optional(),
});

const bulkPasteSchema = z.object({
  entries: z.array(z.string().max(400)).min(1).max(MAX_BULK_ROWS),
});

const csvPreviewSchema = z.object({
  fileName: z.string().min(1).max(255),
  contentBase64: z.string().min(1).max(4_000_000),
  validationType: z.enum(['email', 'username']),
});

const csvUploadSchema = z.object({
  fileName: z.string().min(1).max(255),
  contentBase64: z.string().min(1).max(4_000_000),
  validationType: z.enum(['email', 'username']),
  columnIndex: z.number().int().min(0).max(50).optional(),
});

const settingsSchema = z.object({
  general: z.object({
    theme: z.enum(['light', 'dark', 'system']),
    compactTables: z.boolean(),
    dateFormat: z.enum(['relative', 'iso', 'local']),
  }),
  email: z.object({
    enableDisposableDetection: z.boolean(),
    enableOrgClassification: z.boolean(),
    enableCustomDomainClassification: z.boolean(),
    enableSubaddressAliasDetection: z.boolean(),
    enableIdnNormalization: z.boolean(),
  }),
  username: z
    .object({
      minLength: z.number().int().min(1).max(64),
      maxLength: z.number().int().min(2).max(128),
      allowLetters: z.boolean(),
      allowNumbers: z.boolean(),
      allowUnderscore: z.boolean(),
      allowPeriod: z.boolean(),
      allowHyphen: z.boolean(),
      allowWhitespace: z.boolean(),
      disallowLeadingTrailingPeriods: z.boolean(),
      disallowLeadingTrailingSpecial: z.boolean(),
      disallowConsecutivePeriods: z.boolean(),
      disallowConsecutiveSpecial: z.boolean(),
      caseSensitiveUniqueness: z.boolean(),
    })
    .refine((u) => u.maxLength >= u.minLength, {
      message: 'Maximum length must be greater than or equal to minimum length.',
    })
    .refine(
      (u) =>
        u.allowLetters || u.allowNumbers || u.allowUnderscore || u.allowPeriod || u.allowHyphen,
      {
        message: 'At least one character type must be allowed for usernames.',
      }
    ),
  history: z.object({
    saveHistory: z.boolean(),
    retentionDays: z.number().int().min(1).max(3650),
  }),
});

const ALLOWED_PROVIDER_CATEGORIES = [
  'Personal Email',
  'Educational Email',
  'Business / Corporate Email',
  'Government Email',
  'Organization / Non-profit Email',
  'Temporary / Disposable Email',
  'Privacy-focused Email',
  'ISP Email',
  'Custom Domain Email',
  'Email Forwarding / Alias',
] as const;

const providerCreateSchema = z.object({
  domain: z
    .string()
    .trim()
    .min(3)
    .max(253)
    .regex(/^[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/, 'Enter a valid domain name (e.g. example.com).'),
  category: z.enum(ALLOWED_PROVIDER_CATEGORIES),
  providerName: z.string().trim().min(1).max(120),
});

const reservedCreateSchema = z.object({
  username: z
    .string()
    .trim()
    .min(1)
    .max(64)
    .regex(/^[a-zA-Z0-9._-]+$/, 'Reserved username may only contain letters, numbers, ., _, or -.'),
  reason: z.string().trim().max(160).optional().default('Custom reserved word'),
});

const registeredCreateSchema = z.object({
  username: z.string().trim().min(1).max(64),
  note: z.string().trim().max(160).optional().default(''),
});

function mapHistoryRow(row: Record<string, unknown>): HistoryRecord {
  return {
    id: Number(row.id),
    validationType: row.validation_type === 'username' ? 'username' : 'email',
    originalValue: String(row.original_value),
    normalizedValue: String(row.normalized_value),
    status: String(row.status),
    category: String(row.category ?? ''),
    provider: row.provider ? String(row.provider) : null,
    availability: row.availability ? String(row.availability) : null,
    errorDetails: row.error_details ? String(row.error_details) : null,
    createdAt: String(row.created_at),
  };
}

function getTakenUsernameSet(caseSensitive: boolean): Set<string> {
  const registered = getAllRegisteredUsernames();
  return new Set(
    registered.map((r) => (caseSensitive ? r.username : r.username.toLowerCase()))
  );
}

function buildLast14DaysBuckets(): Array<{ date: string; label: string }> {
  const result: Array<{ date: string; label: string }> = [];
  const today = new Date();
  today.setUTCHours(0, 0, 0, 0);
  for (let i = 13; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 86_400_000);
    const iso = d.toISOString().slice(0, 10);
    const label = d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
    result.push({ date: iso, label });
  }
  return result;
}

// ---------------------------------------------------------------------------
// Email Validation
// ---------------------------------------------------------------------------
apiRouter.post('/validate/email', (req: Request, res: Response) => {
  const parsed = emailValidateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please submit a valid email string (max 400 characters).' });
    return;
  }

  const settings = getSettings();
  const providers = getAllProviderDomains();
  const result = validateEmailAddress(parsed.data.email, providers, settings.email);

  if (parsed.data.saveToHistory !== false) {
    const id = recordHistory({
      validationType: 'email',
      originalValue: result.originalValue,
      normalizedValue: result.normalizedValue,
      status: result.formatStatus,
      category:
        result.categories.length > 0
          ? result.categories.join(', ')
          : result.classificationStatus,
      provider: result.providerName,
      errorDetails: result.errors.length > 0 ? result.errors.join(' | ') : null,
      createdAt: result.createdAt,
    });
    if (id !== undefined) result.id = id;
  }

  res.json(result);
});

apiRouter.post('/validate/email/bulk', (req: Request, res: Response) => {
  const parsed = bulkPasteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: `Provide between 1 and ${MAX_BULK_ROWS} email entries to validate.`,
    });
    return;
  }

  try {
    const result = processBulkEntries({
      entries: parsed.data.entries,
      validationType: 'email',
      source: 'paste',
    });
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to process bulk email batch.';
    res.status(400).json({ error: message });
  }
});

// ---------------------------------------------------------------------------
// Username Validation
// ---------------------------------------------------------------------------
apiRouter.post('/validate/username', (req: Request, res: Response) => {
  const parsed = usernameValidateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please submit a valid username string (max 200 characters).' });
    return;
  }

  const settings = getSettings();
  const reserved = getAllReservedUsernames();
  const takenSet = getTakenUsernameSet(settings.username.caseSensitiveUniqueness);
  const result = validateUsername(parsed.data.username, settings.username, reserved, takenSet);

  if (parsed.data.saveToHistory !== false) {
    const id = recordHistory({
      validationType: 'username',
      originalValue: result.originalValue,
      normalizedValue: result.normalizedValue,
      status: result.formatStatus,
      category: 'Username Check',
      provider: null,
      availability: result.availabilityStatus,
      errorDetails: result.errors.length > 0 ? result.errors.join(' | ') : null,
      createdAt: result.createdAt,
    });
    if (id !== undefined) result.id = id;
  }

  res.json(result);
});

apiRouter.post('/validate/username/bulk', (req: Request, res: Response) => {
  const parsed = bulkPasteSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: `Provide between 1 and ${MAX_BULK_ROWS} username entries to validate.`,
    });
    return;
  }

  try {
    const result = processBulkEntries({
      entries: parsed.data.entries,
      validationType: 'username',
      source: 'paste',
    });
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to process bulk username batch.';
    res.status(400).json({ error: message });
  }
});

// ---------------------------------------------------------------------------
// Bulk CSV Preview, Upload, Jobs, and Export
// ---------------------------------------------------------------------------
apiRouter.post('/bulk/preview', (req: Request, res: Response) => {
  const parsed = csvPreviewSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid CSV preview request.' });
    return;
  }

  const safeName = parsed.data.fileName.trim();
  if (!safeName.toLowerCase().endsWith('.csv')) {
    res.status(400).json({ error: 'Only .csv files are supported for upload.' });
    return;
  }

  const buffer = Buffer.from(parsed.data.contentBase64, 'base64');
  const safety = validateCsvContentSafety(buffer);
  if (!safety.ok || safety.text === undefined) {
    res.status(400).json({ error: safety.error || 'Invalid CSV content.' });
    return;
  }

  try {
    const parsedCsv = parseCsvText(safety.text, parsed.data.validationType);
    if (parsedCsv.rows.length === 0) {
      res.status(400).json({ error: 'The CSV file does not contain any data rows.' });
      return;
    }
    if (parsedCsv.rows.length > MAX_BULK_ROWS) {
      res.status(400).json({
        error: `This CSV has ${parsedCsv.rows.length} rows, exceeding the limit of ${MAX_BULK_ROWS} rows per upload.`,
      });
      return;
    }

    res.json({
      fileName: safeName,
      sizeBytes: buffer.length,
      maxSizeBytes: MAX_CSV_BYTES,
      maxRows: MAX_BULK_ROWS,
      hasHeader: parsedCsv.hasHeader,
      headers: parsedCsv.headers,
      detectedColumnIndex: parsedCsv.detectedColumnIndex,
      totalRows: parsedCsv.rows.length,
      sampleRows: parsedCsv.rows.slice(0, 5),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to parse CSV file.';
    res.status(400).json({ error: message });
  }
});

apiRouter.post('/bulk/upload', (req: Request, res: Response) => {
  const parsed = csvUploadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid CSV upload payload.' });
    return;
  }

  const safeName = parsed.data.fileName.replace(/[/\\]/g, '').trim();
  if (!safeName.toLowerCase().endsWith('.csv')) {
    res.status(400).json({ error: 'Only .csv files are accepted.' });
    return;
  }

  const buffer = Buffer.from(parsed.data.contentBase64, 'base64');
  const safety = validateCsvContentSafety(buffer);
  if (!safety.ok || safety.text === undefined) {
    res.status(400).json({ error: safety.error || 'CSV content failed safety checks.' });
    return;
  }

  try {
    const parsedCsv = parseCsvText(
      safety.text,
      parsed.data.validationType,
      parsed.data.columnIndex
    );

    if (parsedCsv.rows.length === 0) {
      res.status(400).json({ error: 'No data rows were found in the uploaded CSV.' });
      return;
    }

    const colIdx = parsed.data.columnIndex ?? parsedCsv.detectedColumnIndex;
    const rawEntries = parsedCsv.rows.map((row) => row[colIdx] ?? '');
    const result = processBulkEntries({
      entries: rawEntries,
      validationType: parsed.data.validationType,
      source: 'csv',
      fileName: safeName,
    });
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to process uploaded CSV.';
    res.status(400).json({ error: message });
  }
});

apiRouter.get('/bulk/jobs', (_req: Request, res: Response) => {
  const rows = db
    .prepare(
      `SELECT id, validation_type, source, file_name, total_entries, valid_entries, invalid_entries, duplicate_entries, empty_rows_skipped, created_at
       FROM bulk_jobs
       ORDER BY created_at DESC
       LIMIT 20`
    )
    .all();

  res.json(
    rows.map((r) => ({
      jobId: String(r.id),
      validationType: String(r.validation_type),
      source: String(r.source),
      fileName: r.file_name ? String(r.file_name) : null,
      totalEntries: Number(r.total_entries),
      validEntries: Number(r.valid_entries),
      invalidEntries: Number(r.invalid_entries),
      duplicateEntries: Number(r.duplicate_entries),
      emptyRowsSkipped: Number(r.empty_rows_skipped),
      createdAt: String(r.created_at),
    }))
  );
});

apiRouter.get('/bulk/export/:jobId', (req: Request, res: Response) => {
  const jobId = String(req.params.jobId || '').trim();
  if (!/^job_[a-f0-9]{16}$/.test(jobId)) {
    res.status(400).json({ error: 'Invalid bulk job identifier.' });
    return;
  }

  const job = db
    .prepare('SELECT id, validation_type FROM bulk_jobs WHERE id = ?')
    .get(jobId) as { id?: string; validation_type?: string } | undefined;

  if (!job) {
    res.status(404).json({ error: 'Bulk validation job not found.' });
    return;
  }

  const items = db
    .prepare(
      `SELECT row_index, original_value, normalized_value, validation_type, status, classification_status, categories_json, provider_name, availability_status, is_duplicate, errors_json, created_at
       FROM bulk_job_items
       WHERE job_id = ?
       ORDER BY row_index ASC`
    )
    .all(jobId);

  const headers = [
    'Row',
    'Original Entry',
    'Normalized Entry',
    'Validation Type',
    'Validation Status',
    'Category',
    'Provider',
    'Availability',
    'Duplicate',
    'Error Details',
    'Validation Timestamp',
  ];

  const rows = items.map((item) => {
    let categories: string[] = [];
    let errors: string[] = [];
    try {
      categories = JSON.parse(String(item.categories_json || '[]')) as string[];
    } catch {
      categories = [];
    }
    try {
      errors = JSON.parse(String(item.errors_json || '[]')) as string[];
    } catch {
      errors = [];
    }

    const categoryStr =
      item.validation_type === 'email'
        ? categories.length > 0
          ? categories.join('; ')
          : String(item.classification_status || 'Unable to Classify')
        : 'Username Check';

    return [
      Number(item.row_index),
      String(item.original_value),
      String(item.normalized_value),
      String(item.validation_type),
      String(item.status),
      categoryStr,
      item.provider_name ? String(item.provider_name) : '',
      item.availability_status ? String(item.availability_status) : 'N/A',
      Number(item.is_duplicate) === 1 ? 'Yes' : 'No',
      errors.join(' | '),
      String(item.created_at),
    ];
  });

  const csv = buildSafeCsv(headers, rows);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="validify-${job.validation_type}-${jobId}.csv"`
  );
  res.send(csv);
});

// ---------------------------------------------------------------------------
// Dashboard Analytics (strictly derived from real database rows)
// ---------------------------------------------------------------------------
apiRouter.get('/dashboard/stats', (_req: Request, res: Response) => {
  const totalRow = db
    .prepare('SELECT COUNT(*) as count FROM validation_history')
    .get() as { count: number };
  const validEmailsRow = db
    .prepare(
      "SELECT COUNT(*) as count FROM validation_history WHERE validation_type = 'email' AND status = 'Valid Format'"
    )
    .get() as { count: number };
  const invalidEmailsRow = db
    .prepare(
      "SELECT COUNT(*) as count FROM validation_history WHERE validation_type = 'email' AND status = 'Invalid Format'"
    )
    .get() as { count: number };
  const unsupportedEmailsRow = db
    .prepare(
      "SELECT COUNT(*) as count FROM validation_history WHERE validation_type = 'email' AND status = 'Unsupported Format'"
    )
    .get() as { count: number };
  const validUsernamesRow = db
    .prepare(
      "SELECT COUNT(*) as count FROM validation_history WHERE validation_type = 'username' AND status = 'Valid'"
    )
    .get() as { count: number };
  const invalidUsernamesRow = db
    .prepare(
      "SELECT COUNT(*) as count FROM validation_history WHERE validation_type = 'username' AND status = 'Invalid'"
    )
    .get() as { count: number };
  const registeredRow = db
    .prepare('SELECT COUNT(*) as count FROM registered_usernames')
    .get() as { count: number };
  const bulkJobsRow = db
    .prepare('SELECT COUNT(*) as count FROM bulk_jobs')
    .get() as { count: number };

  const days = buildLast14DaysBuckets();
  const cutoffIso = `${days[0].date}T00:00:00.000Z`;

  const trendRows = db
    .prepare(
      `SELECT substr(created_at, 1, 10) as day, validation_type, status, COUNT(*) as count
       FROM validation_history
       WHERE created_at >= ?
       GROUP BY day, validation_type, status`
    )
    .all(cutoffIso);

  const emailTrendMap = new Map<string, DashboardTrendPoint>();
  const usernameTrendMap = new Map<string, DashboardTrendPoint>();
  for (const d of days) {
    emailTrendMap.set(d.date, { date: d.date, label: d.label, valid: 0, invalid: 0, total: 0 });
    usernameTrendMap.set(d.date, { date: d.date, label: d.label, valid: 0, invalid: 0, total: 0 });
  }

  for (const row of trendRows) {
    const day = String(row.day);
    const type = String(row.validation_type);
    const status = String(row.status);
    const count = Number(row.count);

    if (type === 'email') {
      const bucket = emailTrendMap.get(day);
      if (bucket) {
        if (status === 'Valid Format') bucket.valid += count;
        else bucket.invalid += count;
        bucket.total += count;
      }
    } else if (type === 'username') {
      const bucket = usernameTrendMap.get(day);
      if (bucket) {
        if (status === 'Valid') bucket.valid += count;
        else bucket.invalid += count;
        bucket.total += count;
      }
    }
  }

  // Category distribution for valid emails (handles multi-label comma-separated categories)
  const categoryRows = db
    .prepare(
      "SELECT category FROM validation_history WHERE validation_type = 'email' AND status = 'Valid Format'"
    )
    .all();

  const categoryCounts = new Map<string, number>();
  for (const row of categoryRows) {
    const raw = String(row.category || '').trim();
    if (!raw) continue;
    const parts = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    for (const part of parts) {
      categoryCounts.set(part, (categoryCounts.get(part) ?? 0) + 1);
    }
  }

  const categoryDistribution = Array.from(categoryCounts.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  const validTotal = Number(validEmailsRow.count) + Number(validUsernamesRow.count);
  const invalidTotal =
    Number(invalidEmailsRow.count) +
    Number(unsupportedEmailsRow.count) +
    Number(invalidUsernamesRow.count);

  const recentRows = db
    .prepare(
      `SELECT id, validation_type, original_value, normalized_value, status, category, provider, availability, error_details, created_at
       FROM validation_history
       ORDER BY created_at DESC
       LIMIT 8`
    )
    .all();

  const payload: DashboardStatsResponse = {
    totals: {
      totalValidations: Number(totalRow.count),
      validEmails: Number(validEmailsRow.count),
      invalidEmails: Number(invalidEmailsRow.count),
      unsupportedEmails: Number(unsupportedEmailsRow.count),
      validUsernames: Number(validUsernamesRow.count),
      invalidUsernames: Number(invalidUsernamesRow.count),
      registeredUsernames: Number(registeredRow.count),
      bulkJobs: Number(bulkJobsRow.count),
    },
    emailTrends: Array.from(emailTrendMap.values()),
    usernameTrends: Array.from(usernameTrendMap.values()),
    categoryDistribution,
    validVsInvalid: [
      { name: 'Valid', value: validTotal, color: '#16A34A' },
      { name: 'Invalid / Unsupported', value: invalidTotal, color: '#DC2626' },
    ],
    recentActivity: recentRows.map(mapHistoryRow),
  };

  res.json(payload);
});

apiRouter.get('/dashboard/activity', (_req: Request, res: Response) => {
  const rows = db
    .prepare(
      `SELECT id, validation_type, original_value, normalized_value, status, category, provider, availability, error_details, created_at
       FROM validation_history
       ORDER BY created_at DESC
       LIMIT 20`
    )
    .all();

  res.json(rows.map(mapHistoryRow));
});

// ---------------------------------------------------------------------------
// Validation History
// ---------------------------------------------------------------------------
apiRouter.get('/history', (req: Request, res: Response) => {
  const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
  const type = typeof req.query.type === 'string' ? req.query.type.trim() : 'all';
  const status = typeof req.query.status === 'string' ? req.query.status.trim() : 'all';
  const fromDate = typeof req.query.from === 'string' ? req.query.from.trim() : '';
  const toDate = typeof req.query.to === 'string' ? req.query.to.trim() : '';
  const sortByRaw = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'created_at';
  const sortDirRaw = typeof req.query.sortDir === 'string' ? req.query.sortDir : 'desc';
  const page = Math.max(1, Number.parseInt(String(req.query.page ?? '1'), 10) || 1);
  const pageSize = Math.min(
    100,
    Math.max(5, Number.parseInt(String(req.query.pageSize ?? '15'), 10) || 15)
  );

  // Strict allowlist for dynamic ORDER BY column
  const sortColumnMap: Record<string, string> = {
    created_at: 'created_at',
    original_value: 'original_value',
    status: 'status',
    validation_type: 'validation_type',
  };
  const sortColumn = sortColumnMap[sortByRaw] ?? 'created_at';
  const sortDir = sortDirRaw === 'asc' ? 'ASC' : 'DESC';

  const whereClauses: string[] = [];
  const params: string[] = [];

  if (search) {
    whereClauses.push(
      '(original_value LIKE ? OR normalized_value LIKE ? OR category LIKE ? OR COALESCE(provider, \'\') LIKE ?)'
    );
    const like = `%${search}%`;
    params.push(like, like, like, like);
  }

  if (type === 'email' || type === 'username') {
    whereClauses.push('validation_type = ?');
    params.push(type);
  }

  if (status && status !== 'all') {
    whereClauses.push('status = ?');
    params.push(status);
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(fromDate)) {
    whereClauses.push('created_at >= ?');
    params.push(`${fromDate}T00:00:00.000Z`);
  }

  if (/^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
    whereClauses.push('created_at <= ?');
    params.push(`${toDate}T23:59:59.999Z`);
  }

  const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
  const totalRow = db
    .prepare(`SELECT COUNT(*) as count FROM validation_history ${whereSql}`)
    .get(...params) as { count: number };

  const total = Number(totalRow.count);
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(page, totalPages);
  const offset = (safePage - 1) * pageSize;

  const rows = db
    .prepare(
      `SELECT id, validation_type, original_value, normalized_value, status, category, provider, availability, error_details, created_at
       FROM validation_history
       ${whereSql}
       ORDER BY ${sortColumn} ${sortDir}, id DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, pageSize, offset);

  res.json({
    items: rows.map(mapHistoryRow),
    total,
    page: safePage,
    pageSize,
    totalPages,
  });
});

apiRouter.get('/history/export', (req: Request, res: Response) => {
  const type = typeof req.query.type === 'string' ? req.query.type.trim() : 'all';
  const whereSql =
    type === 'email' || type === 'username' ? 'WHERE validation_type = ?' : '';
  const params = type === 'email' || type === 'username' ? [type] : [];

  const rows = db
    .prepare(
      `SELECT original_value, normalized_value, validation_type, status, category, provider, availability, error_details, created_at
       FROM validation_history
       ${whereSql}
       ORDER BY created_at DESC
       LIMIT 5000`
    )
    .all(...params);

  const headers = [
    'Original Entry',
    'Normalized Entry',
    'Validation Type',
    'Status',
    'Category',
    'Provider',
    'Availability',
    'Error Details',
    'Validation Timestamp',
  ];

  const dataRows = rows.map((r) => [
    String(r.original_value),
    String(r.normalized_value),
    String(r.validation_type),
    String(r.status),
    String(r.category ?? ''),
    r.provider ? String(r.provider) : '',
    r.availability ? String(r.availability) : '',
    r.error_details ? String(r.error_details) : '',
    String(r.created_at),
  ]);

  const csv = buildSafeCsv(headers, dataRows);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="validify-history.csv"');
  res.send(csv);
});

apiRouter.get('/history/:id', (req: Request, res: Response) => {
  const id = Number.parseInt(String(req.params.id), 10);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid history record ID.' });
    return;
  }

  const row = db
    .prepare(
      `SELECT id, validation_type, original_value, normalized_value, status, category, provider, availability, error_details, created_at
       FROM validation_history
       WHERE id = ?`
    )
    .get(id);

  if (!row) {
    res.status(404).json({ error: 'History record not found.' });
    return;
  }

  res.json(mapHistoryRow(row));
});

apiRouter.delete('/history/:id', (req: Request, res: Response) => {
  const id = Number.parseInt(String(req.params.id), 10);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid history record ID.' });
    return;
  }

  const result = db.prepare('DELETE FROM validation_history WHERE id = ?').run(id);
  if (Number(result.changes) === 0) {
    res.status(404).json({ error: 'History record not found.' });
    return;
  }

  res.json({ deleted: true, id });
});

apiRouter.delete('/history', (_req: Request, res: Response) => {
  const result = db.prepare('DELETE FROM validation_history').run();
  res.json({ cleared: true, deletedCount: Number(result.changes) });
});

apiRouter.post('/history/apply-retention', (_req: Request, res: Response) => {
  const settings = getSettings();
  const cutoff = new Date(
    Date.now() - settings.history.retentionDays * 86_400_000
  ).toISOString();
  const result = db
    .prepare('DELETE FROM validation_history WHERE created_at < ?')
    .run(cutoff);
  res.json({
    removedCount: Number(result.changes),
    retentionDays: settings.history.retentionDays,
  });
});

// ---------------------------------------------------------------------------
// Application Settings
// ---------------------------------------------------------------------------
apiRouter.get('/settings', (_req: Request, res: Response) => {
  res.json(getSettings());
});

apiRouter.put('/settings', (req: Request, res: Response) => {
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0]?.message || 'Invalid settings payload.';
    res.status(400).json({ error: firstIssue });
    return;
  }

  const saved = saveSettings(parsed.data as AppSettings);
  res.json(saved);
});

apiRouter.post('/settings/reset', (_req: Request, res: Response) => {
  const saved = saveSettings(structuredClone(DEFAULT_SETTINGS));
  res.json(saved);
});

// ---------------------------------------------------------------------------
// Provider Classification Domains
// ---------------------------------------------------------------------------
apiRouter.get('/providers', (_req: Request, res: Response) => {
  res.json(getAllProviderDomains());
});

apiRouter.post('/providers', (req: Request, res: Response) => {
  const parsed = providerCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid provider domain details.',
    });
    return;
  }

  const domain = parsed.data.domain.toLowerCase();
  const now = new Date().toISOString();
  try {
    const result = db
      .prepare(
        'INSERT INTO provider_domains (domain, category, provider_name, is_builtin, updated_at) VALUES (?, ?, ?, 0, ?)'
      )
      .run(domain, parsed.data.category, parsed.data.providerName, now);

    res.status(201).json({
      id: Number(result.lastInsertRowid),
      domain,
      category: parsed.data.category,
      providerName: parsed.data.providerName,
      isBuiltin: false,
      updatedAt: now,
    });
  } catch {
    res.status(409).json({
      error: `"${domain}" is already registered under "${parsed.data.category}".`,
    });
  }
});

apiRouter.delete('/providers/:id', (req: Request, res: Response) => {
  const id = Number.parseInt(String(req.params.id), 10);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid provider domain ID.' });
    return;
  }
  const result = db.prepare('DELETE FROM provider_domains WHERE id = ?').run(id);
  if (Number(result.changes) === 0) {
    res.status(404).json({ error: 'Provider domain entry not found.' });
    return;
  }
  res.json({ deleted: true, id });
});

// ---------------------------------------------------------------------------
// Reserved Usernames
// ---------------------------------------------------------------------------
apiRouter.get('/usernames/reserved', (_req: Request, res: Response) => {
  res.json(getAllReservedUsernames());
});

apiRouter.post('/usernames/reserved', (req: Request, res: Response) => {
  const parsed = reservedCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid reserved username.',
    });
    return;
  }

  const username = parsed.data.username.toLowerCase();
  const now = new Date().toISOString();
  try {
    const result = db
      .prepare('INSERT INTO reserved_usernames (username, reason, created_at) VALUES (?, ?, ?)')
      .run(username, parsed.data.reason, now);

    res.status(201).json({
      id: Number(result.lastInsertRowid),
      username,
      reason: parsed.data.reason,
      createdAt: now,
    });
  } catch {
    res.status(409).json({ error: `"${username}" is already in the reserved list.` });
  }
});

apiRouter.delete('/usernames/reserved/:id', (req: Request, res: Response) => {
  const id = Number.parseInt(String(req.params.id), 10);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid reserved username ID.' });
    return;
  }
  const result = db.prepare('DELETE FROM reserved_usernames WHERE id = ?').run(id);
  if (Number(result.changes) === 0) {
    res.status(404).json({ error: 'Reserved username not found.' });
    return;
  }
  res.json({ deleted: true, id });
});

// ---------------------------------------------------------------------------
// Local Username Directory (Available vs Already Taken)
// ---------------------------------------------------------------------------
apiRouter.get('/usernames/registered', (_req: Request, res: Response) => {
  res.json(getAllRegisteredUsernames());
});

apiRouter.post('/usernames/registered', (req: Request, res: Response) => {
  const parsed = registeredCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: parsed.error.issues[0]?.message || 'Invalid username.',
    });
    return;
  }

  const settings = getSettings();
  const reserved = getAllReservedUsernames();
  const takenSet = getTakenUsernameSet(settings.username.caseSensitiveUniqueness);
  const check = validateUsername(parsed.data.username, settings.username, reserved, takenSet);

  if (check.formatStatus !== 'Valid') {
    res.status(400).json({ error: check.errors[0] || 'Username does not meet validation rules.' });
    return;
  }
  if (check.availabilityStatus === 'Already Taken') {
    res.status(409).json({ error: `"${parsed.data.username}" is already registered in the local directory.` });
    return;
  }

  const normalized = settings.username.caseSensitiveUniqueness
    ? parsed.data.username
    : parsed.data.username.toLowerCase();
  const now = new Date().toISOString();

  try {
    const result = db
      .prepare(
        'INSERT INTO registered_usernames (username, normalized_username, note, created_at) VALUES (?, ?, ?, ?)'
      )
      .run(parsed.data.username, normalized, parsed.data.note, now);

    res.status(201).json({
      id: Number(result.lastInsertRowid),
      username: parsed.data.username,
      normalizedUsername: normalized,
      note: parsed.data.note,
      createdAt: now,
    });
  } catch {
    res.status(409).json({ error: 'This username is already registered.' });
  }
});

apiRouter.delete('/usernames/registered/:id', (req: Request, res: Response) => {
  const id = Number.parseInt(String(req.params.id), 10);
  if (!Number.isInteger(id) || id <= 0) {
    res.status(400).json({ error: 'Invalid registered username ID.' });
    return;
  }
  const result = db.prepare('DELETE FROM registered_usernames WHERE id = ?').run(id);
  if (Number(result.changes) === 0) {
    res.status(404).json({ error: 'Registered username not found.' });
    return;
  }
  res.json({ deleted: true, id });
});

// ---------------------------------------------------------------------------
// Storage Information
// ---------------------------------------------------------------------------
apiRouter.get('/storage/info', (_req: Request, res: Response) => {
  const historyCount = Number(
    (db.prepare('SELECT COUNT(*) as count FROM validation_history').get() as { count: number })
      .count
  );
  const providerDomainsCount = Number(
    (db.prepare('SELECT COUNT(*) as count FROM provider_domains').get() as { count: number }).count
  );
  const reservedUsernamesCount = Number(
    (db.prepare('SELECT COUNT(*) as count FROM reserved_usernames').get() as { count: number })
      .count
  );
  const registeredUsernamesCount = Number(
    (db.prepare('SELECT COUNT(*) as count FROM registered_usernames').get() as { count: number })
      .count
  );
  const bulkJobsCount = Number(
    (db.prepare('SELECT COUNT(*) as count FROM bulk_jobs').get() as { count: number }).count
  );

  res.json({
    historyCount,
    providerDomainsCount,
    reservedUsernamesCount,
    registeredUsernamesCount,
    bulkJobsCount,
    databaseSizeBytes: getDatabaseFileSizeBytes(),
  });
});

// Catch unknown /api/v1 routes cleanly
apiRouter.use((_req: Request, res: Response) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});
