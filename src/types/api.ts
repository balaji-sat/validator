export type ValidationType = 'email' | 'username';

export type EmailFormatStatus =
  | 'Valid Format'
  | 'Invalid Format'
  | 'Unsupported Format';

export type EmailClassificationStatus =
  | 'Classified'
  | 'Unable to Classify';

export type UsernameFormatStatus = 'Valid' | 'Invalid';

export type UsernameAvailabilityStatus =
  | 'Available'
  | 'Already Taken'
  | 'Reserved'
  | 'Not Checked';

export interface EmailCategoryDetail {
  id: string;
  label: string;
  reason: string;
}

export interface EmailValidationResult {
  id?: number;
  originalValue: string;
  normalizedValue: string;
  localPart: string | null;
  domain: string | null;
  asciiDomain: string | null;
  tld: string | null;
  isIdn: boolean;
  hasSubaddressAlias: boolean;
  formatStatus: EmailFormatStatus;
  classificationStatus: EmailClassificationStatus;
  categories: string[];
  categoryDetails: EmailCategoryDetail[];
  providerName: string | null;
  message: string;
  errors: string[];
  warnings: string[];
  createdAt: string;
}

export interface UsernameRuleCheck {
  id: string;
  label: string;
  description: string;
  passed: boolean;
}

export interface UsernameValidationResult {
  id?: number;
  originalValue: string;
  normalizedValue: string;
  formatStatus: UsernameFormatStatus;
  availabilityStatus: UsernameAvailabilityStatus;
  message: string;
  errors: string[];
  rulesPassed: UsernameRuleCheck[];
  rulesFailed: UsernameRuleCheck[];
  suggestions: string[];
  createdAt: string;
}

export interface BulkValidationItem {
  id?: number;
  rowIndex: number;
  originalValue: string;
  normalizedValue: string;
  validationType: ValidationType;
  status: string;
  classificationStatus?: string;
  categories: string[];
  providerName: string | null;
  availabilityStatus?: string | null;
  isDuplicate: boolean;
  duplicateOfRow?: number | null;
  errors: string[];
  createdAt: string;
}

export interface BulkValidationResponse {
  jobId: string;
  validationType: ValidationType;
  source: 'paste' | 'csv';
  fileName?: string | null;
  totalEntries: number;
  validEntries: number;
  invalidEntries: number;
  duplicateEntries: number;
  emptyRowsSkipped: number;
  processingStatus: 'Completed';
  createdAt: string;
  items: BulkValidationItem[];
}

export interface HistoryRecord {
  id: number;
  validationType: ValidationType;
  originalValue: string;
  normalizedValue: string;
  status: string;
  category: string;
  provider: string | null;
  availability: string | null;
  errorDetails: string | null;
  createdAt: string;
}

export interface PaginatedHistoryResponse {
  items: HistoryRecord[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface DashboardTrendPoint {
  date: string;
  label: string;
  valid: number;
  invalid: number;
  total: number;
}

export interface CategoryDistributionPoint {
  category: string;
  count: number;
}

export interface DashboardStatsResponse {
  totals: {
    totalValidations: number;
    validEmails: number;
    invalidEmails: number;
    unsupportedEmails: number;
    validUsernames: number;
    invalidUsernames: number;
    registeredUsernames: number;
    bulkJobs: number;
  };
  emailTrends: DashboardTrendPoint[];
  usernameTrends: DashboardTrendPoint[];
  categoryDistribution: CategoryDistributionPoint[];
  validVsInvalid: Array<{
    name: string;
    value: number;
    color: string;
  }>;
  recentActivity: HistoryRecord[];
}

export interface AppSettings {
  general: {
    theme: 'light' | 'dark' | 'system';
    compactTables: boolean;
    dateFormat: 'relative' | 'iso' | 'local';
  };
  email: {
    enableDisposableDetection: boolean;
    enableOrgClassification: boolean;
    enableCustomDomainClassification: boolean;
    enableSubaddressAliasDetection: boolean;
    enableIdnNormalization: boolean;
  };
  username: {
    minLength: number;
    maxLength: number;
    allowLetters: boolean;
    allowNumbers: boolean;
    allowUnderscore: boolean;
    allowPeriod: boolean;
    allowHyphen: boolean;
    allowWhitespace: boolean;
    disallowLeadingTrailingPeriods: boolean;
    disallowLeadingTrailingSpecial: boolean;
    disallowConsecutivePeriods: boolean;
    disallowConsecutiveSpecial: boolean;
    caseSensitiveUniqueness: boolean;
  };
  history: {
    saveHistory: boolean;
    retentionDays: number;
  };
}

export interface ProviderDomainRecord {
  id: number;
  domain: string;
  category: string;
  providerName: string;
  isBuiltin: boolean;
  updatedAt: string;
}

export interface ReservedUsernameRecord {
  id: number;
  username: string;
  reason: string;
  createdAt: string;
}

export interface RegisteredUsernameRecord {
  id: number;
  username: string;
  normalizedUsername: string;
  note: string;
  createdAt: string;
}

export interface StorageInfoResponse {
  historyCount: number;
  providerDomainsCount: number;
  reservedUsernamesCount: number;
  registeredUsernamesCount: number;
  bulkJobsCount: number;
  databaseSizeBytes: number;
}
