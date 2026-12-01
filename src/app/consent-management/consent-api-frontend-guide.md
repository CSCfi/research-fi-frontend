# Consent API frontend guide

This guide describes the endpoints implemented by `ConsentController` for consent management
screens.

## Authentication

These endpoints use the same authentication scheme as other profile editor endpoints
(`RequireScopeApi1AndClaimOrcid`).

## Endpoints

| Method and path | Purpose |
| --- | --- |
| `GET /api/consent/targets` | List consent targets with a ROR identifier. |
| `GET /api/consent/targets?rorId={rorId}` | List targets for a bare ROR identifier. Matching ignores surrounding whitespace and letter case. An empty `rorId` returns no targets. |
| `GET /api/consent` | List the caller's **consent history**: active and inactive (withdrawn and expired) consent records for ROR-identified targets. |
| `POST /api/consent` | Grant consent for a target's controller organization. |
| `DELETE /api/consent/{orgNodeId}` | Withdraw the caller's active consent for a controller organization. |

`orgNodeId` is the organization node ID returned as `orgNodeId` in a target item. It is not the
ROR identifier. A ROR query parameter should be the identifier itself, not a ROR URL.

## Target data (`GET /api/consent/targets`)

List endpoints return the common response envelope:

```json
{
  "success": true,
  "reason": "",
  "fromCache": false,
  "data": [
    {
      "orgNodeId": 456,
      "consentController": {
        "organizationName": {
          "fi": "Esimerkkiyliopisto",
          "sv": "Exempeluniversitet",
          "en": "Example University"
        },
        "ROR": "029pk6x14"
      },
      "consentPurpose": [
        {
          "codeLabel": {
            "fi": "Tutkimus",
            "en": "Research"
          },
          "codeValue": "example-purpose"
        }
      ],
      "consent": {
        "consentGrantedDate": "2026-01-15T12:00:00Z",
        "consentExpireDate": "2029-01-15T12:00:00Z"
      }
    }
  ]
}
```

- One target item represents a controller organization. Its `consentPurpose` array contains all
  purposes associated with that organization.
- `consentController.ROR` is intentionally uppercase in the JSON response.
- Localized names and purpose labels can omit languages that have no value. Use the best available
  `fi`, `sv`, or `en` value in the UI rather than assuming all three exist.
- On the targets endpoint, `consent` describes only the caller's **current active** consent. It is
  `{}` when the caller has no active consent for that target: withdrawn, expired and inactive
  consents are filtered out. It never includes `consentActive`, even when a consent exists.
- Null dates are omitted.
- The targets endpoint can still return the target catalogue if the caller does not yet have a
  profile; in that case no consent is associated with the targets.

## Consent history (`GET /api/consent`)

The consents endpoint used to return only active consents. It now returns **active and inactive
consent records** for the signed-in user's profile, including withdrawn and expired history.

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

- Each `data` item is **one consent record, not one unique organization**. An organization appears
  several times when a consent has been withdrawn or has expired and has been granted again. Each
  item repeats the organization's current target and purpose information.
- `consent.consentActive` is a boolean. It is the stored active flag, not a calculation from the
  dates. `consent.consentWithdrawnDate` is set only for withdrawn consents; deactivation by expiry
  does not add one.
- Records are ordered by organization ID and then by the internal consent record ID, both
  ascending. The record ID is **not exposed**, so `orgNodeId` does not identify a history row and
  there is no stable per-record key. Build a key from the organization and the dates.
- Only consents with a matching configured target and a non-empty ROR are returned. This is not
  necessarily a complete audit trail of every database record.
- Null date and language fields are omitted, not necessarily returned as `null`.
- The dates are UTC, but a serialized date string does not always include a timezone suffix
  (`2025-01-01T10:00:00`). Parse such a string as UTC.
- The endpoint returns an empty `data` array when the caller has a profile but no consent records.

### Deciding whether a record is an active consent

Do not treat every returned record as a current consent, and do not infer withdrawal from a
missing or past expiry date. To reproduce the previous list of only active consents, check all of:

- `consentActive === true`,
- no `consentWithdrawnDate`,
- no `consentExpireDate`, or an expiry date at or after the current UTC time.

The flag alone is not exactly equivalent: the nightly expiry job runs at midnight Helsinki time, so
an expired record can temporarily remain active.

## Grant consent

Send the selected target's `orgNodeId`:

```http
POST /api/consent
Content-Type: application/json

{
  "orgNodeId": 456
}
```

A successful grant returns `{ "success": true, "reason": "", "fromCache": false }`. A grant
creates a new active consent record with a fixed expiry date. An existing active record blocks a
duplicate grant, including after its expiry date until the expiry job deactivates it. A later grant
after deactivation creates a new record and does not overwrite history. The UI can refresh the
target or consent list after success to display the granted and expiry dates.

## Withdraw consent

Use the same `orgNodeId` in the path:

```http
DELETE /api/consent/456
```

A successful withdrawal returns the standard success envelope. Withdrawal deactivates the active
consent and records its withdrawal date; the record is kept. It does not delete a particular
history row. A later grant creates a new record.

## Application-level failures

Most controller-level outcomes use HTTP `200` with the result in `success` and `reason`; check
`success` rather than treating every `200` as a completed operation.

| `reason` | Meaning | Frontend handling |
| --- | --- | --- |
| `profile not found` | This researcher does not have a profile. Returned by `GET /api/consent` and write endpoints. | Show the profile-not-found or setup state; do not assume the consent list is empty. |
| `invalid request data` | The submitted organization ID is invalid. | Validate that a positive `orgNodeId` is sent. |
| `consent target not found` | The grant target does not exist. | Refresh targets and let the user select again. |
| `consent already exists` | An active consent already exists for that organization. | Refresh the consent state; treat this as not newly granted. |
| `consent not found` | There is no active consent to withdraw for that organization, or it is not owned by the caller. | Refresh the consent state; do not imply that another user's consent was changed. |

Authentication/authorization failures and framework-level request binding or validation failures
may use non-`200` HTTP status codes. Handle those through the frontend's normal API error path.

## How the frontend uses this

- Types and helpers are in `src/app/mydata/models/consent.model.ts`: `ConsentInfo` has
  `consentWithdrawnDate` and `consentActive`, and `parseConsentDate()`, `isConsentActive()` and
  `isConsentWithdrawn()` implement the rules above.
- `src/app/mydata/services/consent.service.ts` wraps the endpoints. Application-level failures reject
  with an `HttpErrorResponse` whose `error.reason` is the `reason` string.
- The consent management component loads the targets and the consent history together. The
  autocomplete lists targets that have no active consent. The accordion lists the history records:
  active ones with the granted and expiry dates and a cancel button, cancelled ones with the
  cancellation date and a continue button, and expired ones with their dates.
