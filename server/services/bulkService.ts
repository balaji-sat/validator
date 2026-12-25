import crypto from 'node:crypto';
import type {
  BulkValidationItem,
  BulkValidationResponse,
  ValidationType,
} from '../../src/types/api.ts';
import {
  db,
  getAllProviderDomains,
  getAllRegisteredUsernames,
  getAllReservedUsernames,
  getSettings,
  recordHistory,
} from '../db.ts';
import { MAX_BULK_ROWS } from '../utils/csv.ts';
import { validateEmailAddress } from '../validators/emailValidator.ts';
import { validateUsername } from '../validators/usernameValidator.ts';

export function processBulkEntries(options: {
  entries: string[];
  validationType: ValidationType;
  source: 'paste' | 'csv';
  fileName?: string | null;
  emptyRowsSkipped?: number;
}): BulkValidationResponse {
  const { entries, validationType, source, fileName = null } = options;
  let emptyRowsSkipped = options.emptyRowsSkipped ?? 0;

  const cleanedEntries: string[] = [];
  for (const raw of entries) {
    const val = typeof raw === 'string' ? raw : String(raw ?? '');
    if (val.trim().length === 0) {
      emptyRowsSkipped += 1;
      continue;
    }
    cleanedEntries.push(val);
  }

  if (cleanedEntries.length === 0) {
    throw new Error('No non-empty entries were found to validate.');
  }

  if (cleanedEntries.length > MAX_BULK_ROWS) {
    throw new Error(
      `Batch contains ${cleanedEntries.length} entries, exceeding the maximum limit of ${MAX_BULK_ROWS} entries per batch.`
    );
  }

  const settings = getSettings();
  const providers = validationType === 'email' ? getAllProviderDomains() : [];
  const reserved = validationType === 'username' ? getAllReservedUsernames() : [];
  const registered = validationType === 'username' ? getAllRegisteredUsernames() : [];
  const takenSet = new Set(
    registered.map((r) =>
      settings.username.caseSensitiveUniqueness ? r.username : r.username.toLowerCase()
    )
  );

  const seenMap = new Map<string, number>();
  const items: BulkValidationItem[] = [];
  let validEntries = 0;
  let invalidEntries = 0;
  let duplicateEntries = 0;
  const createdAt = new Date().toISOString();
  const jobId = `job_${crypto.randomBytes(8).toString('hex')}`;

  for (let i = 0; i < cleanedEntries.length; i++) {
    const rawValue = cleanedEntries[i];
    const rowIndex = i + 1;

    if (validationType === 'email') {
      const result = validateEmailAddress(rawValue, providers, settings.email);
      const dedupeKey = (result.normalizedValue || rawValue.trim()).toLowerCase();
      const firstRow = seenMap.get(dedupeKey);
      const isDuplicate = firstRow !== undefined;
      if (isDuplicate) {
        duplicateEntries += 1;
      } else {
        seenMap.set(dedupeKey, rowIndex);
      }

      if (result.formatStatus === 'Valid Format') {
        validEntries += 1;
      } else {
        invalidEntries += 1;
      }

      items.push({
        rowIndex,
        originalValue: result.originalValue,
        normalizedValue: result.normalizedValue,
        validationType: 'email',
        status: result.formatStatus,
        classificationStatus: result.classificationStatus,
        categories: result.categories,
        providerName: result.providerName,
        availabilityStatus: null,
        isDuplicate,
        duplicateOfRow: firstRow ?? null,
        errors: result.errors,
        createdAt: result.createdAt,
      });
    } else {
      const result = validateUsername(rawValue, settings.username, reserved, takenSet);
      const dedupeKey = settings.username.caseSensitiveUniqueness
        ? rawValue.trim()
        : rawValue.trim().toLowerCase();
      const firstRow = seenMap.get(dedupeKey);
      const isDuplicate = firstRow !== undefined;
      if (isDuplicate) {
        duplicateEntries += 1;
      } else {
        seenMap.set(dedupeKey, rowIndex);
      }

      if (result.formatStatus === 'Valid') {
        validEntries += 1;
      } else {
        invalidEntries += 1;
      }

      items.push({
        rowIndex,
        originalValue: result.originalValue,
        normalizedValue: result.normalizedValue,
        validationType: 'username',
        status: result.formatStatus,
        categories: [],
        providerName: null,
        availabilityStatus: result.availabilityStatus,
        isDuplicate,
        duplicateOfRow: firstRow ?? null,
        errors: result.errors,
        createdAt: result.createdAt,
      });
    }
  }

  // Persist job and items atomically in SQLite
  db.exec('BEGIN');
  try {
    db.prepare(
      `INSERT INTO bulk_jobs
        (id, validation_type, source, file_name, total_entries, valid_entries, invalid_entries, duplicate_entries, empty_rows_skipped, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      jobId,
      validationType,
      source,
      fileName,
      cleanedEntries.length,
      validEntries,
      invalidEntries,
      duplicateEntries,
      emptyRowsSkipped,
      createdAt
    );

    const insertItem = db.prepare(
      `INSERT INTO bulk_job_items
        (job_id, row_index, original_value, normalized_value, validation_type, status, classification_status, categories_json, provider_name, availability_status, is_duplicate, duplicate_of_row, errors_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    for (const item of items) {
      insertItem.run(
        jobId,
        item.rowIndex,
        item.originalValue,
        item.normalizedValue,
        item.validationType,
        item.status,
        item.classificationStatus ?? null,
        JSON.stringify(item.categories),
        item.providerName,
        item.availabilityStatus ?? null,
        item.isDuplicate ? 1 : 0,
        item.duplicateOfRow ?? null,
        JSON.stringify(item.errors),
        item.createdAt
      );
    }

    // Record non-duplicate entries in validation history if saving history is enabled
    if (settings.history.saveHistory) {
      for (const item of items) {
        if (!item.isDuplicate) {
          recordHistory({
            validationType: item.validationType,
            originalValue: item.originalValue,
            normalizedValue: item.normalizedValue,
            status: item.status,
            category:
              item.validationType === 'email'
                ? item.categories.length > 0
                  ? item.categories.join(', ')
                  : item.classificationStatus || 'Unable to Classify'
                : 'Username Check',
            provider: item.providerName,
            availability: item.availabilityStatus ?? null,
            errorDetails: item.errors.length > 0 ? item.errors.join(' | ') : null,
            createdAt: item.createdAt,
          });
        }
      }
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }

  return {
    jobId,
    validationType,
    source,
    fileName,
    totalEntries: cleanedEntries.length,
    validEntries,
    invalidEntries,
    duplicateEntries,
    emptyRowsSkipped,
    processingStatus: 'Completed',
    createdAt,
    items,
  };
}
