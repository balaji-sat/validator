import { domainToASCII } from 'node:url';
import type {
  AppSettings,
  EmailCategoryDetail,
  EmailFormatStatus,
  EmailValidationResult,
  ProviderDomainRecord,
} from '../../src/types/api.ts';

// RFC 5322 dot-atom allowed ASCII characters in local-part
const LOCAL_PART_ATEXT = /^[A-Za-z0-9!#$%&'*+/=?^_`{|}~-]+$/;
// Standard DNS label (LDH rule)
const DOMAIN_LABEL_REGEX = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;
// Control characters check
const CONTROL_CHAR_REGEX = /[\x00-\x1F\x7F]/;

const EDUCATIONAL_TLD_PATTERNS: Array<{ suffix: string; label: string }> = [
  { suffix: '.edu.in', label: 'Indian Educational Institution (.edu.in)' },
  { suffix: '.ac.in', label: 'Indian Academic Institution (.ac.in)' },
  { suffix: '.ernet.in', label: 'India Education & Research Network (.ernet.in)' },
  { suffix: '.res.in', label: 'Indian Research Institute (.res.in)' },
  { suffix: '.edu.uk', label: 'UK Educational Institution (.edu.uk)' },
  { suffix: '.ac.uk', label: 'UK Academic Institution (.ac.uk)' },
  { suffix: '.sch.uk', label: 'UK School Domain (.sch.uk)' },
  { suffix: '.edu.au', label: 'Australian Educational Institution (.edu.au)' },
  { suffix: '.edu.ca', label: 'Canadian Educational Institution (.edu.ca)' },
  { suffix: '.edu.sg', label: 'Singapore Educational Institution (.edu.sg)' },
  { suffix: '.edu.my', label: 'Malaysian Educational Institution (.edu.my)' },
  { suffix: '.edu.pk', label: 'Pakistani Educational Institution (.edu.pk)' },
  { suffix: '.edu.br', label: 'Brazilian Educational Institution (.edu.br)' },
  { suffix: '.edu.cn', label: 'Chinese Educational Institution (.edu.cn)' },
  { suffix: '.edu.ph', label: 'Philippine Educational Institution (.edu.ph)' },
  { suffix: '.ac.jp', label: 'Japanese Academic Institution (.ac.jp)' },
  { suffix: '.ac.kr', label: 'South Korean Academic Institution (.ac.kr)' },
  { suffix: '.ac.za', label: 'South African Academic Institution (.ac.za)' },
  { suffix: '.ac.nz', label: 'New Zealand Academic Institution (.ac.nz)' },
  { suffix: '.edu', label: 'Accredited Educational Domain (.edu)' },
];

const GOVERNMENT_TLD_PATTERNS: Array<{ suffix: string; label: string }> = [
  { suffix: '.gov.in', label: 'Government of India (.gov.in)' },
  { suffix: '.nic.in', label: 'National Informatics Centre, India (.nic.in)' },
  { suffix: '.gov.uk', label: 'UK Government (.gov.uk)' },
  { suffix: '.gov.au', label: 'Australian Government (.gov.au)' },
  { suffix: '.gov.ca', label: 'Canadian Government (.gov.ca)' },
  { suffix: '.gc.ca', label: 'Government of Canada (.gc.ca)' },
  { suffix: '.gov.sg', label: 'Singapore Government (.gov.sg)' },
  { suffix: '.gov.za', label: 'South African Government (.gov.za)' },
  { suffix: '.gov.br', label: 'Brazilian Government (.gov.br)' },
  { suffix: '.gov.nz', label: 'New Zealand Government (.gov.nz)' },
  { suffix: '.gov.my', label: 'Malaysian Government (.gov.my)' },
  { suffix: '.gov.cn', label: 'Chinese Government (.gov.cn)' },
  { suffix: '.gov.ph', label: 'Philippine Government (.gov.ph)' },
  { suffix: '.bund.de', label: 'German Federal Government (.bund.de)' },
  { suffix: '.gouv.fr', label: 'French Government (.gouv.fr)' },
  { suffix: '.gov', label: 'Government Domain (.gov)' },
  { suffix: '.mil', label: 'Military Domain (.mil)' },
];

const ORGANIZATION_TLD_SUFFIXES = ['.org', '.org.uk', '.org.in', '.org.au', '.org.nz', '.ong', '.ngo'];

const ROLE_BASED_LOCAL_PARTS = new Set([
  'admin',
  'contact',
  'support',
  'info',
  'sales',
  'hello',
  'billing',
  'help',
  'office',
  'team',
  'careers',
  'hr',
  'press',
  'media',
  'legal',
  'privacy',
  'security',
  'compliance',
]);

function hasNonAscii(input: string): boolean {
  return /[^\x00-\x7F]/.test(input);
}

function getProviderMatches(
  asciiDomain: string,
  unicodeDomain: string,
  providers: ProviderDomainRecord[]
): ProviderDomainRecord[] {
  const candidates = new Set([asciiDomain.toLowerCase(), unicodeDomain.toLowerCase()]);
  const exact: ProviderDomainRecord[] = [];
  const subdomainMatches: ProviderDomainRecord[] = [];

  for (const record of providers) {
    const target = record.domain.toLowerCase();
    if (candidates.has(target)) {
      exact.push(record);
    } else if (
      asciiDomain.toLowerCase().endsWith(`.${target}`) ||
      unicodeDomain.toLowerCase().endsWith(`.${target}`)
    ) {
      subdomainMatches.push(record);
    }
  }

  return exact.length > 0 ? exact : subdomainMatches;
}

export function validateEmailAddress(
  rawInput: string,
  providers: ProviderDomainRecord[],
  emailSettings: AppSettings['email']
): EmailValidationResult {
  const createdAt = new Date().toISOString();
  const originalValue = typeof rawInput === 'string' ? rawInput : '';
  const trimmed = originalValue.trim();

  const errors: string[] = [];
  const warnings: string[] = [];
  let formatStatus: EmailFormatStatus = 'Valid Format';

  if (trimmed.length === 0) {
    return {
      originalValue,
      normalizedValue: '',
      localPart: null,
      domain: null,
      asciiDomain: null,
      tld: null,
      isIdn: false,
      hasSubaddressAlias: false,
      formatStatus: 'Invalid Format',
      classificationStatus: 'Unable to Classify',
      categories: [],
      categoryDetails: [],
      providerName: null,
      message: 'Please enter an email address to validate.',
      errors: ['Email address cannot be empty.'],
      warnings: [],
      createdAt,
    };
  }

  if (trimmed !== originalValue) {
    warnings.push('Leading or trailing whitespace was trimmed before validation.');
  }

  if (CONTROL_CHAR_REGEX.test(trimmed)) {
    errors.push('Email address contains invalid control characters.');
  }

  if (/\s/.test(trimmed)) {
    errors.push('Email address cannot contain whitespace characters.');
  }

  if (trimmed.length > 320) {
    errors.push('Email address exceeds the maximum allowed length.');
  }

  // Split on @ and ensure exactly one separator
  const atMatches = trimmed.split('@');
  if (atMatches.length === 1) {
    errors.push('Missing "@" separator between local part and domain.');
  } else if (atMatches.length > 2) {
    // Check if it's a quoted local part with @ inside
    if (trimmed.startsWith('"')) {
      formatStatus = 'Unsupported Format';
      errors.push(
        'Quoted local-parts containing multiple "@" characters are not supported by standard application validation.'
      );
    } else {
      errors.push('Email address must contain exactly one "@" separator.');
    }
  }

  if (errors.length > 0 && atMatches.length !== 2) {
    return {
      originalValue,
      normalizedValue: trimmed,
      localPart: null,
      domain: null,
      asciiDomain: null,
      tld: null,
      isIdn: hasNonAscii(trimmed),
      hasSubaddressAlias: false,
      formatStatus: formatStatus === 'Unsupported Format' ? 'Unsupported Format' : 'Invalid Format',
      classificationStatus: 'Unable to Classify',
      categories: [],
      categoryDetails: [],
      providerName: null,
      message:
        formatStatus === 'Unsupported Format'
          ? 'This email uses syntax that is not supported by this validator.'
          : 'The submitted email address does not follow valid email formatting.',
      errors,
      warnings,
      createdAt,
    };
  }

  const localPart = atMatches[0];
  const rawDomain = atMatches[1];

  // Validate local part
  if (localPart.length === 0) {
    errors.push('Local part before "@" cannot be empty.');
  } else {
    if (localPart.length > 64) {
      errors.push('Local part exceeds the RFC 5321 limit of 64 characters.');
    }

    if (localPart.startsWith('"') && localPart.endsWith('"')) {
      formatStatus = 'Unsupported Format';
      errors.push('Quoted local-part syntax is not supported.');
    } else {
      if (localPart.startsWith('.')) {
        errors.push('Local part cannot start with a period (".").');
      }
      if (localPart.endsWith('.')) {
        errors.push('Local part cannot end with a period (".").');
      }
      if (localPart.includes('..')) {
        errors.push('Local part cannot contain consecutive periods ("..").');
      }

      if (hasNonAscii(localPart)) {
        formatStatus = 'Unsupported Format';
        errors.push(
          'Internationalized (non-ASCII) characters in the local part require SMTPUTF8 and are currently unsupported.'
        );
      } else {
        const localLabels = localPart.split('.');
        for (const label of localLabels) {
          if (label.length === 0) continue;
          if (!LOCAL_PART_ATEXT.test(label)) {
            errors.push(
              `Local part contains unsupported or invalid characters in "${label}".`
            );
            break;
          }
        }
      }
    }
  }

  // Validate domain part
  let asciiDomain = rawDomain.toLowerCase();
  const isIdn = hasNonAscii(rawDomain);
  let tld: string | null = null;

  if (rawDomain.length === 0) {
    errors.push('Domain part after "@" cannot be empty.');
  } else if (rawDomain.startsWith('[') && rawDomain.endsWith(']')) {
    formatStatus = 'Unsupported Format';
    errors.push('IP address literal domains (e.g. [127.0.0.1]) are not supported.');
  } else {
    if (rawDomain.startsWith('.')) {
      errors.push('Domain cannot start with a period (".").');
    }
    if (rawDomain.endsWith('.')) {
      errors.push('Domain cannot end with a trailing period (".").');
    }
    if (rawDomain.includes('..')) {
      errors.push('Domain cannot contain consecutive periods ("..").');
    }

    if (isIdn) {
      if (!emailSettings.enableIdnNormalization) {
        formatStatus = 'Unsupported Format';
        errors.push(
          'Internationalized domain names (IDN) are disabled in your Email Settings.'
        );
      } else {
        const converted = domainToASCII(rawDomain.toLowerCase());
        if (!converted) {
          errors.push('Internationalized domain name could not be normalized to valid ASCII (Punycode).');
        } else {
          asciiDomain = converted.toLowerCase();
          warnings.push(`Internationalized domain normalized to ASCII: ${asciiDomain}`);
        }
      }
    }

    if (asciiDomain.length > 253) {
      errors.push('Domain name exceeds the RFC 1035 limit of 253 characters.');
    }

    const totalAsciiLength = localPart.length + 1 + asciiDomain.length;
    if (totalAsciiLength > 254) {
      errors.push('Total email address exceeds the RFC 5321 maximum of 254 characters.');
    }

    if (!asciiDomain.includes('.')) {
      errors.push('Domain must include a valid extension (top-level domain), such as ".com", ".edu.in", or ".org".');
    } else {
      const labels = asciiDomain.split('.');
      for (const label of labels) {
        if (label.length === 0) continue;
        if (label.length > 63) {
          errors.push(`Domain label "${label}" exceeds the 63-character DNS limit.`);
        } else if (label.startsWith('-') || label.endsWith('-')) {
          errors.push(`Domain label "${label}" cannot start or end with a hyphen.`);
        } else if (!DOMAIN_LABEL_REGEX.test(label)) {
          errors.push(`Domain label "${label}" contains invalid characters.`);
        }
      }

      const lastLabel = labels[labels.length - 1];
      if (lastLabel) {
        tld = `.${lastLabel}`;
        if (lastLabel.length < 2) {
          errors.push(`Top-level domain ".${lastLabel}" is too short (must be at least 2 characters).`);
        } else if (/^\d+$/.test(lastLabel)) {
          errors.push(`Top-level domain ".${lastLabel}" cannot be purely numeric.`);
        } else if (!/^[a-z]{2,}$/.test(lastLabel) && !/^xn--[a-z0-9-]+$/.test(lastLabel)) {
          errors.push(`Top-level domain ".${lastLabel}" is malformed.`);
        }
      }
    }
  }

  if (errors.length > 0) {
    const finalStatus: EmailFormatStatus =
      formatStatus === 'Unsupported Format' ? 'Unsupported Format' : 'Invalid Format';
    return {
      originalValue,
      normalizedValue: trimmed,
      localPart: localPart || null,
      domain: rawDomain ? rawDomain.toLowerCase() : null,
      asciiDomain: rawDomain ? asciiDomain : null,
      tld,
      isIdn,
      hasSubaddressAlias: localPart.includes('+'),
      formatStatus: finalStatus,
      classificationStatus: 'Unable to Classify',
      categories: [],
      categoryDetails: [],
      providerName: null,
      message:
        finalStatus === 'Unsupported Format'
          ? 'The email uses syntax that is currently unsupported. Syntax check did not pass.'
          : 'The email address format is invalid. Review the specific errors below.',
      errors,
      warnings,
      createdAt,
    };
  }

  // Syntax is valid — normalize domain to lowercase while preserving local-part case info in originalValue
  const normalizedDomain = asciiDomain.toLowerCase();
  const displayDomain = rawDomain.toLowerCase();
  const normalizedValue = `${localPart}@${normalizedDomain}`;
  const hasSubaddressAlias = localPart.includes('+') && localPart.indexOf('+') > 0 && localPart.indexOf('+') < localPart.length - 1;

  // Separate classification step (never affects syntax validity!)
  const categoryMap = new Map<string, EmailCategoryDetail>();
  let providerName: string | null = null;

  const addCategory = (id: string, label: string, reason: string) => {
    if (!categoryMap.has(label)) {
      categoryMap.set(label, { id, label, reason });
    }
  };

  // 1. Check configurable provider_domains dataset
  const providerMatches = getProviderMatches(normalizedDomain, displayDomain, providers);
  for (const match of providerMatches) {
    if (
      match.category === 'Temporary / Disposable Email' &&
      !emailSettings.enableDisposableDetection
    ) {
      continue;
    }
    if (!providerName && match.providerName) {
      providerName = match.providerName;
    }
    const slug = match.category.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    addCategory(
      slug,
      match.category,
      `Matched "${match.domain}" in provider classification database (${match.providerName}).`
    );
  }

  // 2. Educational TLD patterns
  for (const pattern of EDUCATIONAL_TLD_PATTERNS) {
    if (normalizedDomain.endsWith(pattern.suffix)) {
      addCategory('educational-email', 'Educational Email', `Domain ends with ${pattern.label}.`);
      if (!providerName) {
        providerName = 'Educational Institution';
      }
      break;
    }
  }

  // 3. Government TLD patterns
  for (const pattern of GOVERNMENT_TLD_PATTERNS) {
    if (normalizedDomain.endsWith(pattern.suffix)) {
      addCategory('government-email', 'Government Email', `Domain ends with ${pattern.label}.`);
      if (!providerName) {
        providerName = 'Government Domain';
      }
      break;
    }
  }

  // 4. Organization / Non-profit TLD patterns (honest caveat: registration status is not verified)
  if (emailSettings.enableOrgClassification) {
    const matchedOrgTld = ORGANIZATION_TLD_SUFFIXES.find((suffix) =>
      normalizedDomain.endsWith(suffix)
    );
    if (matchedOrgTld && !categoryMap.has('Organization / Non-profit Email')) {
      const isAlreadyDisposable = categoryMap.has('Temporary / Disposable Email');
      if (!isAlreadyDisposable) {
        addCategory(
          'organization-non-profit-email',
          'Organization / Non-profit Email',
          `Domain uses ${matchedOrgTld}. Non-profit registration status is not independently verified.`
        );
      }
    }
  }

  // 5. Subaddress / alias detection (+ tag)
  if (emailSettings.enableSubaddressAliasDetection && hasSubaddressAlias) {
    addCategory(
      'email-forwarding-alias',
      'Email Forwarding / Alias',
      'Local part uses subaddressing ("+" alias tag), commonly used for filtering or forwarding.'
    );
  }

  // 6. Custom domain fallback — avoid assuming every .com is corporate!
  const hasKnownProviderCategory =
    categoryMap.has('Personal Email') ||
    categoryMap.has('Educational Email') ||
    categoryMap.has('Business / Corporate Email') ||
    categoryMap.has('Government Email') ||
    categoryMap.has('Temporary / Disposable Email') ||
    categoryMap.has('Privacy-focused Email') ||
    categoryMap.has('ISP Email');

  if (!hasKnownProviderCategory && emailSettings.enableCustomDomainClassification) {
    const isRoleAddress = ROLE_BASED_LOCAL_PARTS.has(localPart.toLowerCase().split('+')[0]);
    if (isRoleAddress || categoryMap.size === 0) {
      // Only classify as Custom Domain when clearly custom; note we don't assume .com = corporate
      const reason = isRoleAddress
        ? `Role-based local part ("${localPart.toLowerCase()}") on a non-consumer domain.`
        : 'Domain is not listed as a major personal, ISP, privacy, educational, government, or disposable provider.';
      addCategory('custom-domain-email', 'Custom Domain Email', reason);
    }
  }

  const categoryDetails = Array.from(categoryMap.values());
  const categories = categoryDetails.map((d) => d.label);
  const classificationStatus = categories.length > 0 ? 'Classified' : 'Unable to Classify';

  let message =
    'Valid email syntax. Note: Format validation only checks structure and does not confirm whether the mailbox exists or belongs to a user.';
  if (categoryMap.has('Temporary / Disposable Email')) {
    warnings.push(
      'This domain appears in the disposable/temporary email dataset. Consider whether temporary addresses should be accepted in your workflow.'
    );
  }
  if (classificationStatus === 'Unable to Classify') {
    message =
      'Valid email syntax, though the domain could not be reliably classified with the current provider database.';
  }

  return {
    originalValue,
    normalizedValue,
    localPart,
    domain: displayDomain,
    asciiDomain: normalizedDomain,
    tld,
    isIdn,
    hasSubaddressAlias,
    formatStatus: 'Valid Format',
    classificationStatus,
    categories,
    categoryDetails,
    providerName,
    message,
    errors: [],
    warnings,
    createdAt,
  };
}
