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

const API_BASE = '/api/v1';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  if (!response.ok) {
    let errorMessage = `Request failed (${response.status}).`;
    try {
      const body = (await response.json()) as { error?: string };
      if (body && typeof body.error === 'string') {
        errorMessage = body.error;
      }
    } catch {
      // Keep fallback message
    }
    throw new ApiError(errorMessage, response.status);
  }

  return (await response.json()) as T;
}

export const api = {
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
