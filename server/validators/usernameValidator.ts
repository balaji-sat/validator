import type {
  AppSettings,
  ReservedUsernameRecord,
  UsernameAvailabilityStatus,
  UsernameRuleCheck,
  UsernameValidationResult,
} from '../../src/types/api.ts';

function buildAllowedCharClass(rules: AppSettings['username']): { regex: RegExp; description: string } {
  const parts: string[] = [];
  const labels: string[] = [];

  if (rules.allowLetters) {
    parts.push('A-Za-z');
    labels.push('letters');
  }
  if (rules.allowNumbers) {
    parts.push('0-9');
    labels.push('numbers');
  }
  if (rules.allowUnderscore) {
    parts.push('_');
    labels.push('underscore (_)');
  }
  if (rules.allowPeriod) {
    parts.push('\\.');
    labels.push('period (.)');
  }
  if (rules.allowHyphen) {
    parts.push('-');
    labels.push('hyphen (-)');
  }
  if (rules.allowWhitespace) {
    parts.push(' ');
    labels.push('spaces');
  }

  const classStr = parts.length > 0 ? `[${parts.join('')}]` : '[^\\s\\S]';
  return {
    regex: new RegExp(`^${classStr}*$`),
    description: labels.length > 0 ? labels.join(', ') : 'none configured',
  };
}

function getEnabledSpecialChars(rules: AppSettings['username']): string[] {
  const specials: string[] = [];
  if (rules.allowUnderscore) specials.push('_');
  if (rules.allowPeriod) specials.push('.');
  if (rules.allowHyphen) specials.push('-');
  return specials;
}

function escapeRegExp(ch: string): string {
  return ch.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function generateSuggestions(
  rawUsername: string,
  rules: AppSettings['username'],
  reservedSet: Set<string>,
  takenSet: Set<string>
): string[] {
  const candidates = new Set<string>();
  const key = (val: string) => (rules.caseSensitiveUniqueness ? val : val.toLowerCase());
  const isFree = (val: string) =>
    val.length >= rules.minLength &&
    val.length <= rules.maxLength &&
    !reservedSet.has(val.toLowerCase()) &&
    !takenSet.has(key(val));

  // Build base sanitized candidate
  let sanitized = rawUsername.trim();
  if (!rules.allowWhitespace) {
    sanitized = sanitized.replace(/\s+/g, rules.allowUnderscore ? '_' : rules.allowPeriod ? '.' : '');
  }

  let allowedChars = '';
  if (rules.allowLetters) allowedChars += 'A-Za-z';
  if (rules.allowNumbers) allowedChars += '0-9';
  if (rules.allowUnderscore) allowedChars += '_';
  if (rules.allowPeriod) allowedChars += '\\.';
  if (rules.allowHyphen) allowedChars += '-';
  if (rules.allowWhitespace) allowedChars += ' ';

  if (allowedChars.length > 0) {
    sanitized = sanitized.replace(new RegExp(`[^${allowedChars}]`, 'g'), '');
  }

  if (rules.disallowConsecutivePeriods) {
    sanitized = sanitized.replace(/\.{2,}/g, '.');
  }

  if (rules.disallowConsecutiveSpecial) {
    const specials = getEnabledSpecialChars(rules).map(escapeRegExp).join('');
    if (specials) {
      sanitized = sanitized.replace(new RegExp(`[${specials}]{2,}`, 'g'), (m) => m[0]);
    }
  }

  if (rules.disallowLeadingTrailingPeriods) {
    sanitized = sanitized.replace(/^\.+|\.+$/g, '');
  }

  if (rules.disallowLeadingTrailingSpecial) {
    const specials = getEnabledSpecialChars(rules).map(escapeRegExp).join('');
    if (specials) {
      sanitized = sanitized.replace(new RegExp(`^[${specials}]+|[${specials}]+$`, 'g'), '');
    }
  }

  // Fallback seed if sanitized became empty
  if (sanitized.length === 0) {
    sanitized = rules.allowLetters ? 'user' : rules.allowNumbers ? '100' : '';
  }

  // Truncate to max length if needed
  if (sanitized.length > rules.maxLength) {
    sanitized = sanitized.slice(0, rules.maxLength);
    if (rules.disallowLeadingTrailingPeriods) {
      sanitized = sanitized.replace(/\.+$/g, '');
    }
    if (rules.disallowLeadingTrailingSpecial) {
      const specials = getEnabledSpecialChars(rules).map(escapeRegExp).join('');
      if (specials) {
        sanitized = sanitized.replace(new RegExp(`[${specials}]+$`, 'g'), '');
      }
    }
  }

  // Pad if shorter than minLength
  if (sanitized.length < rules.minLength && rules.allowNumbers) {
    let padded = sanitized;
    let n = 1;
    while (padded.length < rules.minLength && padded.length < rules.maxLength) {
      padded += String(n % 10);
      n += 1;
    }
    if (isFree(padded)) candidates.add(padded);
  }

  if (isFree(sanitized)) {
    candidates.add(sanitized);
  }

  const suffixes = rules.allowNumbers
    ? [
        rules.allowUnderscore ? '_01' : '01',
        rules.allowUnderscore ? '_hq' : '24',
        rules.allowPeriod ? '.app' : '99',
        '2026',
        '77',
      ]
    : rules.allowLetters
      ? [
          rules.allowUnderscore ? '_dev' : 'hq',
          rules.allowPeriod ? '.user' : 'app',
          'one',
        ]
      : [];

  for (const suffix of suffixes) {
    const trimmedBase = sanitized.slice(0, Math.max(0, rules.maxLength - suffix.length));
    let proposal = `${trimmedBase}${suffix}`;
    if (rules.disallowConsecutivePeriods) {
      proposal = proposal.replace(/\.{2,}/g, '.');
    }
    if (rules.disallowLeadingTrailingPeriods) {
      proposal = proposal.replace(/^\.+|\.+$/g, '');
    }
    if (rules.disallowLeadingTrailingSpecial) {
      const specials = getEnabledSpecialChars(rules).map(escapeRegExp).join('');
      if (specials) {
        proposal = proposal.replace(new RegExp(`^[${specials}]+|[${specials}]+$`, 'g'), '');
      }
    }
    if (proposal && isFree(proposal) && proposal !== rawUsername) {
      candidates.add(proposal);
    }
    if (candidates.size >= 4) break;
  }

  return Array.from(candidates).slice(0, 4);
}

export function validateUsername(
  rawInput: string,
  rules: AppSettings['username'],
  reservedList: ReservedUsernameRecord[],
  takenNormalizedSet: Set<string>
): UsernameValidationResult {
  const createdAt = new Date().toISOString();
  const originalValue = typeof rawInput === 'string' ? rawInput : '';
  const candidate = originalValue;
  const normalizedValue = rules.caseSensitiveUniqueness
    ? candidate.trim()
    : candidate.trim().toLowerCase();

  const reservedSet = new Set(reservedList.map((r) => r.username.toLowerCase()));
  const ruleChecks: UsernameRuleCheck[] = [];
  const errors: string[] = [];

  if (candidate.trim().length === 0) {
    return {
      originalValue,
      normalizedValue: '',
      formatStatus: 'Invalid',
      availabilityStatus: 'Not Checked',
      message: 'Please enter a username to validate.',
      errors: ['Username cannot be empty.'],
      rulesPassed: [],
      rulesFailed: [
        {
          id: 'non-empty',
          label: 'Non-empty value',
          description: 'Username must contain at least one character.',
          passed: false,
        },
      ],
      suggestions: [],
      createdAt,
    };
  }

  // 1. Whitespace check
  if (!rules.allowWhitespace) {
    const passed = !/\s/.test(candidate);
    ruleChecks.push({
      id: 'whitespace',
      label: 'No whitespace',
      description: 'Spaces, tabs, and line breaks are not allowed.',
      passed,
    });
    if (!passed) errors.push('Username cannot contain spaces or whitespace.');
  }

  // 2. Min length
  const minPassed = candidate.length >= rules.minLength;
  ruleChecks.push({
    id: 'min-length',
    label: `Minimum ${rules.minLength} characters`,
    description: `Current length is ${candidate.length} character${candidate.length === 1 ? '' : 's'}.`,
    passed: minPassed,
  });
  if (!minPassed) {
    errors.push(`Username must be at least ${rules.minLength} characters long.`);
  }

  // 3. Max length
  const maxPassed = candidate.length <= rules.maxLength;
  ruleChecks.push({
    id: 'max-length',
    label: `Maximum ${rules.maxLength} characters`,
    description: `Current length is ${candidate.length} character${candidate.length === 1 ? '' : 's'}.`,
    passed: maxPassed,
  });
  if (!maxPassed) {
    errors.push(`Username must not exceed ${rules.maxLength} characters.`);
  }

  // 4. Allowed characters
  const allowed = buildAllowedCharClass(rules);
  const charsPassed = allowed.regex.test(candidate);
  ruleChecks.push({
    id: 'allowed-chars',
    label: 'Allowed characters only',
    description: `Permitted: ${allowed.description}.`,
    passed: charsPassed,
  });
  if (!charsPassed) {
    const invalidChars = Array.from(
      new Set(
        Array.from(candidate).filter((ch) => !allowed.regex.test(ch) && !/\s/.test(ch))
      )
    );
    if (invalidChars.length > 0) {
      errors.push(`Contains disallowed character(s): ${invalidChars.join(' ')}`);
    } else if (!rules.allowWhitespace && /\s/.test(candidate)) {
      // Already reported above
    } else {
      errors.push(`Username can only contain: ${allowed.description}.`);
    }
  }

  // 5. Leading/trailing periods
  if (rules.disallowLeadingTrailingPeriods) {
    const passed = !candidate.startsWith('.') && !candidate.endsWith('.');
    ruleChecks.push({
      id: 'boundary-periods',
      label: 'No leading or trailing periods',
      description: 'Cannot start or end with a period (".").',
      passed,
    });
    if (!passed) errors.push('Username cannot start or end with a period (".").');
  }

  // 6. Leading/trailing special characters
  if (rules.disallowLeadingTrailingSpecial) {
    const specials = getEnabledSpecialChars(rules);
    const hasBoundarySpecial =
      specials.length > 0 &&
      (specials.includes(candidate[0]) || specials.includes(candidate[candidate.length - 1]));
    const passed = !hasBoundarySpecial;
    ruleChecks.push({
      id: 'boundary-special',
      label: 'No leading or trailing special characters',
      description: `Cannot start or end with ${specials.join(', ') || 'special characters'}.`,
      passed,
    });
    if (!passed) {
      errors.push('Username cannot start or end with a special character.');
    }
  }

  // 7. Consecutive periods
  if (rules.disallowConsecutivePeriods) {
    const passed = !candidate.includes('..');
    ruleChecks.push({
      id: 'consecutive-periods',
      label: 'No consecutive periods',
      description: 'Cannot contain ".." in sequence.',
      passed,
    });
    if (!passed) errors.push('Username cannot contain consecutive periods ("..").');
  }

  // 8. Consecutive special characters
  if (rules.disallowConsecutiveSpecial) {
    const specials = getEnabledSpecialChars(rules).map(escapeRegExp).join('');
    const passed = specials.length === 0 || !new RegExp(`[${specials}]{2,}`).test(candidate);
    ruleChecks.push({
      id: 'consecutive-special',
      label: 'No consecutive special characters',
      description: 'Special characters cannot appear back-to-back.',
      passed,
    });
    if (!passed) errors.push('Username cannot contain consecutive special characters.');
  }

  // 9. Reserved username check (always case-insensitive)
  const isReserved = reservedSet.has(candidate.trim().toLowerCase());
  ruleChecks.push({
    id: 'not-reserved',
    label: 'Not a reserved username',
    description: 'Cannot match protected system or route names.',
    passed: !isReserved,
  });
  if (isReserved) {
    errors.push(`"${candidate.trim()}" is a reserved username and cannot be used.`);
  }

  const rulesPassed = ruleChecks.filter((r) => r.passed);
  const rulesFailed = ruleChecks.filter((r) => !r.passed);
  const isValid = rulesFailed.length === 0;

  let availabilityStatus: UsernameAvailabilityStatus = 'Not Checked';
  if (isReserved) {
    availabilityStatus = 'Reserved';
  } else if (isValid) {
    const lookupKey = rules.caseSensitiveUniqueness ? candidate : candidate.toLowerCase();
    availabilityStatus = takenNormalizedSet.has(lookupKey) ? 'Already Taken' : 'Available';
  }

  const suggestions =
    !isValid || availabilityStatus === 'Already Taken' || availabilityStatus === 'Reserved'
      ? generateSuggestions(candidate, rules, reservedSet, takenNormalizedSet)
      : [];

  let message = '';
  if (isValid && availabilityStatus === 'Available') {
    message = 'Valid format and available in the local VALIDIFY directory.';
  } else if (isValid && availabilityStatus === 'Already Taken') {
    message = 'Valid format, but this username is already registered in the local VALIDIFY directory.';
  } else if (isReserved) {
    message = 'This username is reserved and cannot be used.';
  } else {
    message = 'Username does not meet the configured validation rules.';
  }

  return {
    originalValue,
    normalizedValue,
    formatStatus: isValid ? 'Valid' : 'Invalid',
    availabilityStatus,
    message,
    errors,
    rulesPassed,
    rulesFailed,
    suggestions,
    createdAt,
  };
}
