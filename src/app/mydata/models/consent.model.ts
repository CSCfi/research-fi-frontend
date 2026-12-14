// This file is part of the research.fi API service
//
// Copyright 2026 Ministry of Education and Culture, Finland
//
// :author: CSC - IT Center for Science Ltd., Espoo Finland servicedesk@csc.fi
// :license: MIT

// Described in src/app/consent-management/consent-api-frontend-guide.md

// Localized texts can omit languages that have no value
export interface ConsentLocalizedText {
  fi?: string;
  sv?: string;
  en?: string;
}

export interface ConsentController {
  organizationName: ConsentLocalizedText;
  // Intentionally uppercase in the JSON response
  ROR: string;
}

export interface ConsentPurpose {
  codeLabel: ConsentLocalizedText;
  codeValue: string;
}

// On the targets endpoint this is an empty object when the caller has no active consent for the target. On the
// consents endpoint (consent history) there are active and inactive records. Dates are UTC timestamps in ISO 8601
// format, null dates are omitted and the timezone suffix can be missing.
export interface ConsentInfo {
  consentGrantedDate?: string;
  // Only withdrawn consents have this. Expiry deactivation doesn't add one
  consentWithdrawnDate?: string;
  consentExpireDate?: string;
  // The stored active flag of the consents endpoint, not calculated from the dates. Not in the targets endpoint
  consentActive?: boolean;
}

// One item represents a controller organization with all purposes associated with it
export interface ConsentTarget {
  // Organization node id. This is not the ROR identifier
  orgNodeId: number;
  consentController: ConsentController;
  consentPurpose: ConsentPurpose[];
  consent: ConsentInfo;
}

export interface ConsentResponse<T = undefined> {
  success: boolean;
  reason: string;
  fromCache: boolean;
  data?: T;
}

// Application-level failures are returned with HTTP 200 and the result in success and reason
export type ConsentFailureReason =
  | 'profile not found'
  | 'invalid request data'
  | 'consent target not found'
  | 'consent already exists'
  | 'consent not found';

// The backend dates are in UTC, but the timezone suffix can be missing, so it is added when needed
export function parseConsentDate(value?: string): Date | undefined {
  if (!value) {
    return undefined;
  }
  const hasTimezone = /(Z|[+-]\d{2}:?\d{2})$/i.test(value);
  const date = new Date(hasTimezone ? value : value + 'Z');
  return isNaN(date.getTime()) ? undefined : date;
}

export function isConsentWithdrawn(consent?: ConsentInfo): boolean {
  return !!consent?.consentWithdrawnDate;
}

// Same as the previous list of only active consents: the stored flag is active, the consent is not withdrawn and it
// has not expired. The flag alone is not enough, because the expiry job runs only nightly.
// The targets endpoint has no consentActive, there a consent with a granted date is an active one.
export function isConsentActive(consent?: ConsentInfo, now: Date = new Date()): boolean {
  if (!consent?.consentGrantedDate || consent.consentActive === false || isConsentWithdrawn(consent)) {
    return false;
  }
  const expires = parseConsentDate(consent.consentExpireDate);
  return !expires || expires.getTime() >= now.getTime();
}
