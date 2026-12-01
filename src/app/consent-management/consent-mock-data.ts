import { ConsentPurpose, ConsentTarget, isConsentActive } from '@mydata/models/consent.model';

// Demo data for consent target listing, follows the model in consent-api-frontend-guide.md.
// Localized texts can omit languages that have no value, so some of the demo texts do.

const organizations = [
  { fi: 'Esimerkkiyliopisto', sv: 'Exempeluniversitet', en: 'Example University' },
  { fi: 'Pohjoinen ammattikorkeakoulu', en: 'Northern University of Applied Sciences' },
  { fi: 'Suomen rahoitusorganisaatio', sv: 'Finlands finansieringsorganisation', en: 'Finnish Funding Organisation' },
  { fi: 'Tutkimuslaitos Demo', sv: 'Forskningsinstitutet Demo' },
  { fi: 'Kansallinen tutkimusinfrastruktuuri', sv: 'Nationell forskningsinfrastruktur', en: 'National Research Infrastructure' },
  { fi: 'Säätiö Testi', en: 'Test Foundation' },
];

const purposes: ConsentPurpose[] = [
  { codeValue: 'application-preparation', codeLabel: { fi: 'Rahoitushakemusten valmistelu ja esitäyttö', sv: 'Beredning och förifyllning av finansieringsansökningar', en: 'Preparation and pre-filling of funding applications' } },
  { codeValue: 'funding-reporting', codeLabel: { fi: 'Myönnetyn rahoituksen raportointi ja seuranta', sv: 'Rapportering och uppföljning av beviljad finansiering', en: 'Reporting and monitoring of awarded funding' } },
  { codeValue: 'funding-analysis', codeLabel: { fi: 'Haetun ja myönnetyn rahoituksen analyysi', en: 'Analysis of applied and awarded funding' } },
  { codeValue: 'research-evaluation', codeLabel: { fi: 'Tutkimuksen arviointi', en: 'Research evaluation' } },
  { codeValue: 'researcher-directory', codeLabel: { fi: 'Tutkijahakemisto', sv: 'Forskarkatalog' } },
];

const randomInt = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;

const randomSubset = <T>(items: T[], count: number): T[] =>
  [...items].sort(() => Math.random() - 0.5).slice(0, count);

// Bare ROR identifier, e.g. 029pk6x14
const randomRor = () => {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  return '0' + Array.from({ length: 6 }, () => chars[randomInt(0, chars.length - 1)]).join('') + randomInt(10, 99);
};

// Test organization with a fixed ROR identifier, for trying the rorid url parameter, e.g. ?rorid=03vxy9y38.
// Always included and always without a consent, so it can be preselected in the autocomplete.
export const mockTestOrganizationRor = '03vxy9y38';

const mockTestOrganization: ConsentTarget = {
  orgNodeId: 999,
  consentController: {
    organizationName: { fi: 'Testiorganisaatio', sv: 'Testorganisation', en: 'Test Organization' },
    ROR: mockTestOrganizationRor,
  },
  consentPurpose: [purposes[0], purposes[2]],
  consent: {},
};

export function generateMockConsentTargets(): ConsentTarget[] {
  return [{ ...mockTestOrganization, consent: {} }, ...generateRandomTargets()];
}

// The backend gives the history dates in UTC without a timezone suffix
const withoutTimezone = (date: Date) => date.toISOString().slice(0, 19);

const addDays = (date: Date, days: number) => {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
};

// Consent history like on the consents endpoint: the active consents of the targets, and some ended consents
// (withdrawn and expired) of the organizations. An organization can have several records.
export function generateMockConsentHistory(targets: ConsentTarget[]): ConsentTarget[] {
  const now = new Date();
  const records: ConsentTarget[] = [];

  targets.forEach((target) => {
    // The test organization always has a withdrawn consent, so the cancelled state can be tried
    const hasWithdrawn = target.orgNodeId === mockTestOrganization.orgNodeId || Math.random() < 0.4;
    const hasExpired = Math.random() < 0.25;

    if (hasWithdrawn) {
      const granted = addDays(now, -randomInt(400, 700));
      records.push({
        ...target,
        consent: {
          consentGrantedDate: withoutTimezone(granted),
          consentWithdrawnDate: withoutTimezone(addDays(granted, randomInt(30, 300))),
          consentExpireDate: withoutTimezone(addDays(granted, 3 * 365)),
          consentActive: false,
        },
      });
    }
    if (hasExpired) {
      // Expiry deactivation doesn't add a withdrawn date
      const granted = addDays(now, -randomInt(1200, 1500));
      records.push({
        ...target,
        consent: {
          consentGrantedDate: withoutTimezone(granted),
          consentExpireDate: withoutTimezone(addDays(granted, 3 * 365)),
          consentActive: false,
        },
      });
    }
    // The active consent of the target
    if (Object.keys(target.consent ?? {}).length > 0) {
      records.push({ ...target, consent: { ...target.consent, consentActive: true } });
    }
  });
  return records;
}

// Granting and withdrawing for the demo data. They change the targets and the history in memory.
export function grantMockConsent(orgNodeId: number, targets: ConsentTarget[], history: ConsentTarget[]) {
  const target = targets.find((item) => item.orgNodeId === orgNodeId);
  if (!target) {
    return;
  }
  const granted = new Date();
  const expires = new Date(granted);
  expires.setUTCFullYear(expires.getUTCFullYear() + 3);
  target.consent = { consentGrantedDate: granted.toISOString(), consentExpireDate: expires.toISOString() };
  history.push({ ...target, consent: { ...target.consent, consentActive: true } });
}

export function withdrawMockConsent(orgNodeId: number, targets: ConsentTarget[], history: ConsentTarget[]) {
  const target = targets.find((item) => item.orgNodeId === orgNodeId);
  if (target) {
    target.consent = {};
  }
  const index = history.findIndex((item) => item.orgNodeId === orgNodeId && isConsentActive(item.consent));
  if (index >= 0) {
    history[index] = {
      ...history[index],
      consent: { ...history[index].consent, consentWithdrawnDate: new Date().toISOString(), consentActive: false },
    };
  }
}

function generateRandomTargets(): ConsentTarget[] {
  return randomSubset(organizations, randomInt(3, organizations.length)).map((organizationName, index) => {
    const hasConsent = Math.random() < 0.5;
    const granted = new Date();
    granted.setUTCDate(granted.getUTCDate() - randomInt(1, 365));
    // A grant has a fixed expiry date
    const expires = new Date(granted);
    expires.setUTCFullYear(expires.getUTCFullYear() + 3);

    return {
      orgNodeId: 1000 + index,
      consentController: { organizationName, ROR: randomRor() },
      consentPurpose: randomSubset(purposes, randomInt(1, 3)),
      // Empty object, if the caller has no active consent for the target
      consent: hasConsent
        ? { consentGrantedDate: granted.toISOString(), consentExpireDate: expires.toISOString() }
        : {},
    };
  });
}
