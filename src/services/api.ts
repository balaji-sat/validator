import type {
  AppSettings,
  BulkValidationResponse,
  DashboardStatsResponse,
  EmailValidationResult,
  HistoryRecord,
  PaginatedHistoryResponse,
  ProviderDomainRecord,
  RegisteredUsernameRecord,
  ReservedUsernameRecord,
  StorageInfoResponse,
  UsernameValidationResult,
  ValidationType,
} from '../types/api.ts';

function resolveApiBase(): string {
  const raw = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim();
  if (!raw) {
    return '/api/v1';
  }

  const trimmed = raw.replace(/\/+$/, '');

  // Support relative base paths (e.g. "/api/v1")
  if (trimmed.startsWith('/')) {
    return trimmed.endsWith('/api/v1') ? trimmed : `${trimmed}/api/v1`;
  }

  // Validate absolute URL scheme
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error(
      'Invalid VITE_API_BASE_URL configuration. Expected a relative path or an http(s) URL.'
    );
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('VITE_API_BASE_URL must use http:// or https://.');
  }

  const cleanPath = parsed.pathname.replace(/\/+$/, '');
  const finalPath = cleanPath.endsWith('/api/v1')
    ? cleanPath
    : cleanPath === '/api'
      ? `${cleanPath}/v1`
      : `${cleanPath}/api/v1`;

  return `${parsed.origin}${finalPath}`;
}

export const API_BASE = resolveApiBase();

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function readErrorBody(response: Response): Promise<string> {
  const contentType = response.headers.get('content-type') ?? '';
  const fallback =
    response.status === 404
      ? `API endpoint not found (404) at ${response.url || API_BASE}. Verify the backend Web Service is running and VITE_API_BASE_URL points to it.`
      : `Request failed (${response.status}).`;

  try {
    if (contentType.includes('application/json')) {
      const body = (await response.json()) as { error?: unknown; message?: unknown };
      if (body && typeof body.error === 'string' && body.error.trim().length > 0) {
        return body.error;
      }
      if (body && typeof body.message === 'string' && body.message.trim().length > 0) {
        return body.message;
      }
    } else {
      const text = (await response.text()).trim();
      if (text && !text.startsWith('<') && text.length <= 240) {
        return text;
      }
    }
  } catch {
    // Return explicit fallback message without crashing JSON parsing
  }

  return fallback;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const url = `${API_BASE}${path}`;
  let response: Response;

  try {
    response = await fetch(url, {
      ...init,
      headers: {
        Accept: 'application/json',
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
    });
  } catch {
    throw new ApiError(
      'Unable to reach the VALIDIFY API server. Check that the backend service is running and CORS is configured for this origin.',
      0
    );
  }

  if (!response.ok) {
    const errorMessage = await readErrorBody(response);
    throw new ApiError(errorMessage, response.status);
  }

  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.includes('application/json')) {
    throw new ApiError(
      'The server returned an unexpected non-JSON response. Verify VITE_API_BASE_URL points to the VALIDIFY backend service.',
      response.status
    );
  }

  try {
    return (await response.json()) as T;
  } catch {
    throw new ApiError('The server returned malformed JSON data.', response.status);
  }
}

export const api = {
  getHealth(): Promise<{ status: string; service: string; timestamp: string }> {
    return requestJson('/health');
  },

  validateEmail(email: string, saveToHistory = true): Promise<EmailValidationResult> {
    return requestJson<EmailValidationResult>('/validate/email', {
      method: 'POST',
      body: JSON.stringify({ email, saveToHistory }),
    });
  },

  validateEmailBulk(entries: string[]): Promise<BulkValidationResponse> {
    return requestJson<BulkValidationResponse>('/validate/email/bulk', {
      method: 'POST',
      body: JSON.stringify({ entries }),
    });
  },

  validateUsername(username: string, saveToHistory = true): Promise<UsernameValidationResult> {
    return requestJson<UsernameValidationResult>('/validate/username', {
      method: 'POST',
      body: JSON.stringify({ username, saveToHistory }),
    });
  },

  validateUsernameBulk(entries: string[]): Promise<BulkValidationResponse> {
    return requestJson<BulkValidationResponse>('/validate/username/bulk', {
      method: 'POST',
      body: JSON.stringify({ entries }),
    });
  },

  previewCsvUpload(payload: {
    fileName: string;
    contentBase64: string;
    validationType: ValidationType;
  }): Promise<{
    fileName: string;
    sizeBytes: number;
    maxSizeBytes: number;
    maxRows: number;
    hasHeader: boolean;
    headers: string[];
    detectedColumnIndex: number;
    totalRows: number;
    sampleRows: string[][];
  }> {
    return requestJson('/bulk/preview', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  uploadCsvBulk(payload: {
    fileName: string;
    contentBase64: string;
    validationType: ValidationType;
    columnIndex?: number;
  }): Promise<BulkValidationResponse> {
    return requestJson<BulkValidationResponse>('/bulk/upload', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getBulkJobs(): Promise<
    Array<{
      jobId: string;
      validationType: ValidationType;
      source: 'paste' | 'csv';
      fileName: string | null;
      totalEntries: number;
      validEntries: number;
      invalidEntries: number;
      duplicateEntries: number;
      emptyRowsSkipped: number;
      createdAt: string;
    }>
  > {
    return requestJson('/bulk/jobs');
  },

  getBulkExportUrl(jobId: string): string {
    return `${API_BASE}/bulk/export/${encodeURIComponent(jobId)}`;
  },

  getDashboardStats(): Promise<DashboardStatsResponse> {
    return requestJson<DashboardStatsResponse>('/dashboard/stats');
  },

  getDashboardActivity(): Promise<HistoryRecord[]> {
    return requestJson<HistoryRecord[]>('/dashboard/activity');
  },

  getHistory(params: {
    search?: string;
    type?: string;
    status?: string;
    from?: string;
    to?: string;
    sortBy?: string;
    sortDir?: 'asc' | 'desc';
    page?: number;
    pageSize?: number;
  }): Promise<PaginatedHistoryResponse> {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.type && params.type !== 'all') qs.set('type', params.type);
    if (params.status && params.status !== 'all') qs.set('status', params.status);
    if (params.from) qs.set('from', params.from);
    if (params.to) qs.set('to', params.to);
    if (params.sortBy) qs.set('sortBy', params.sortBy);
    if (params.sortDir) qs.set('sortDir', params.sortDir);
    if (params.page) qs.set('page', String(params.page));
    if (params.pageSize) qs.set('pageSize', String(params.pageSize));
    const query = qs.toString();
    return requestJson<PaginatedHistoryResponse>(`/history${query ? `?${query}` : ''}`);
  },

  getHistoryExportUrl(type = 'all'): string {
    return `${API_BASE}/history/export${type !== 'all' ? `?type=${encodeURIComponent(type)}` : ''}`;
  },

  getHistoryItem(id: number): Promise<HistoryRecord> {
    return requestJson<HistoryRecord>(`/history/${id}`);
  },

  deleteHistoryItem(id: number): Promise<{ deleted: boolean; id: number }> {
    return requestJson(`/history/${id}`, { method: 'DELETE' });
  },

  clearHistory(): Promise<{ cleared: boolean; deletedCount: number }> {
    return requestJson('/history', { method: 'DELETE' });
  },

  applyRetentionPolicy(): Promise<{ removedCount: number; retentionDays: number }> {
    return requestJson('/history/apply-retention', { method: 'POST' });
  },

  getSettings(): Promise<AppSettings> {
    return requestJson<AppSettings>('/settings');
  },

  updateSettings(settings: AppSettings): Promise<AppSettings> {
    return requestJson<AppSettings>('/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    });
  },

  resetSettings(): Promise<AppSettings> {
    return requestJson<AppSettings>('/settings/reset', { method: 'POST' });
  },

  getProviders(): Promise<ProviderDomainRecord[]> {
    return requestJson<ProviderDomainRecord[]>('/providers');
  },

  addProvider(payload: {
    domain: string;
    category: string;
    providerName: string;
  }): Promise<ProviderDomainRecord> {
    return requestJson<ProviderDomainRecord>('/providers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteProvider(id: number): Promise<{ deleted: boolean; id: number }> {
    return requestJson(`/providers/${id}`, { method: 'DELETE' });
  },

  getReservedUsernames(): Promise<ReservedUsernameRecord[]> {
    return requestJson<ReservedUsernameRecord[]>('/usernames/reserved');
  },

  addReservedUsername(payload: {
    username: string;
    reason?: string;
  }): Promise<ReservedUsernameRecord> {
    return requestJson<ReservedUsernameRecord>('/usernames/reserved', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteReservedUsername(id: number): Promise<{ deleted: boolean; id: number }> {
    return requestJson(`/usernames/reserved/${id}`, { method: 'DELETE' });
  },

  getRegisteredUsernames(): Promise<RegisteredUsernameRecord[]> {
    return requestJson<RegisteredUsernameRecord[]>('/usernames/registered');
  },

  registerUsername(payload: {
    username: string;
    note?: string;
  }): Promise<RegisteredUsernameRecord> {
    return requestJson<RegisteredUsernameRecord>('/usernames/registered', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteRegisteredUsername(id: number): Promise<{ deleted: boolean; id: number }> {
    return requestJson(`/usernames/registered/${id}`, { method: 'DELETE' });
  },

  getStorageInfo(): Promise<StorageInfoResponse> {
    return requestJson<StorageInfoResponse>('/storage/info');
  },
};
