# Frontend handoff: consent history

This document is for Claude or a frontend developer updating the consent UI.
These changes may not yet be deployed.

## What changed

`GET /api/consent` previously returned only currently active, non-withdrawn,
unexpired consents. It now returns **active and inactive consent records** for
the signed-in user's profile, including withdrawn and expired history.

- Each `data` item represents one consent record, not one unique organization.
  An organization may appear multiple times after consent is withdrawn or
  expires and is granted again. Each item repeats the organization's current
  target and purpose information.
- `consent.consentActive` is a new boolean field on this response. It is the
  stored active flag, not a calculation from the dates.
- Records are ordered by organization ID and then by the internal consent
  record ID, both ascending. The consent record ID is **not exposed** in the
  response; do not assume `orgNodeId` uniquely identifies a history row.
- Only consents with a matching configured target and a non-empty ROR are
  returned. This is not necessarily a complete audit trail of every database
  record.

Example response (illustrative values):

```json
{
  "success": true,
  "reason": "",
  "fromCache": false,
  "data": [
    {
      "orgNodeId": 456,
      "consentController": {
        "organizationName": { "fi": "Esimerkkiorganisaatio", "en": "Example organization" },
        "ROR": "029pk6x14"
      },
      "consentPurpose": [
        {
          "codeLabel": { "fi": "Esimerkkitarkoitus", "en": "Example purpose" },
          "codeValue": "example-purpose"
        }
      ],
      "consent": {
        "consentGrantedDate": "2025-01-01T10:00:00",
        "consentWithdrawnDate": "2025-02-01T10:00:00",
        "consentExpireDate": "2035-01-01T10:00:00",
        "consentActive": false
      }
    },
    {
      "orgNodeId": 456,
      "consentController": {
        "organizationName": { "fi": "Esimerkkiorganisaatio", "en": "Example organization" },
        "ROR": "029pk6x14"
      },
      "consentPurpose": [
        {
          "codeLabel": { "fi": "Esimerkkitarkoitus", "en": "Example purpose" },
          "codeValue": "example-purpose"
        }
      ],
      "consent": {
        "consentGrantedDate": "2025-03-01T10:00:00",
        "consentExpireDate": "2035-03-01T10:00:00",
        "consentActive": true
      }
    }
  ]
}
```

Null date and language fields are omitted, not necessarily returned as `null`.
The backend records grant and withdrawal dates in UTC; do not assume every
serialized date string includes a timezone suffix.

## Frontend migration

1. Update the `GET /api/consent` response type to include
   `consent.consentActive: boolean` and optional date/language fields. The
   property is specifically `consentController.ROR`, with uppercase `ROR`.
2. Do not treat every returned item as a currently active consent. Render or
   filter history explicitly, and do not collapse entries solely by
   `orgNodeId`. There is no exposed consent ID for a stable per-record key.
3. Use `consentActive` as the stored status; do not infer withdrawal solely from
   a missing or past expiry date. Withdrawal has a `consentWithdrawnDate`;
   expiry deactivation does not add one.
4. If recreating the **previous** active-list behavior, check
   `consentActive === true`, absence of `consentWithdrawnDate`, and absence of
   an expiry date or an expiry date at or after the current UTC time. Filtering
   on the flag alone is not exactly equivalent: the nightly expiry job runs at
   midnight Helsinki time, so an expired record can temporarily remain active.
5. Test multiple history entries for one organization, both active and inactive
   records, omitted dates, and an expired record whose stored flag is still
   active.

## Related endpoints: unchanged by this diff

- `GET /api/consent/targets[?rorId=<bare-ROR-id>]` still lists eligible
  organizations and their current active consent dates. It filters out
  withdrawn and expired consents as well as inactive ones. Its `consent` is
  `{}` when there is no matching active consent; it does **not** include
  `consentActive`, even when consent exists. An empty `rorId` filter returns
  no targets.
- `POST /api/consent` takes `{ "orgNodeId": 456 }`. It creates a new active
  consent; an existing active record blocks a duplicate grant, including
  after expiry until the expiry job deactivates it. A later grant after
  deactivation creates a new record without overwriting history.
- `DELETE /api/consent/456` withdraws the signed-in user's active consent for
  the organization, recording the withdrawal date and retaining the record.
  It does not delete a particular history row.

All endpoints require the existing `RequireScopeApi1AndClaimOrcid`
authorization policy. Application-level failures are generally returned with
HTTP 200 and `success: false`; inspect `reason`, not just the HTTP status.
Relevant reason strings include `profile not found`, `invalid request data`,
`consent target not found`, `consent already exists`, and `consent not found`.
Authentication, authorization, and framework validation can also produce
non-200 responses.
