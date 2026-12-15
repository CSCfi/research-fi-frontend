import { Component, computed, inject, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { AccordionContent, AccordionGroup, AccordionPanel, AccordionTrigger } from '@angular/aria/accordion';
import { SecondaryButtonComponent } from '@shared/components/buttons/secondary-button/secondary-button.component';
import { ModelUtilsService } from '@shared/services/model-util.service';
import { ConsentDetailsComponent } from '../consent-details/consent-details.component';
import {
  ConsentLocalizedText,
  ConsentTarget,
  isConsentActive,
  isConsentWithdrawn,
  parseConsentDate,
} from '@mydata/models/consent.model';

/*
 * Lists consent records (the consent history) as an accordion. The title row shows the organization name, the dates
 * of the consent or the cancellation date of a cancelled consent, and a button for cancelling an active consent.
 * One organization can have several records.
 *
 * Communicates with the parent using signals: the data comes in with signal inputs and the user's actions are
 * sent out with signal outputs. The parent does the actual cancelling.
 */
@Component({
  selector: 'app-consent-accordion',
  imports: [
    AccordionContent,
    AccordionGroup,
    AccordionPanel,
    AccordionTrigger,
    SecondaryButtonComponent,
    ConsentDetailsComponent,
    DatePipe
  ],
  templateUrl: './consent-accordion.component.html',
  styleUrl: './consent-accordion.component.scss',
})
export class ConsentAccordionComponent {
  private modelUtils = inject(ModelUtilsService);

  targets = input<ConsentTarget[]>([]);
  // Org node id of the target that is being cancelled. Buttons are disabled meanwhile
  processingOrgNodeId = input<number | undefined>(undefined);

  withdraw = output<ConsentTarget>();
  // Grants the consent again for the organization of a cancelled consent
  continueConsent = output<ConsentTarget>();

  // Keys of the cancelled records that can be continued: the latest cancelled record of each organization that has
  // no active consent. Older cancelled records and organizations with an active consent can't be continued.
  private continuableKeys = computed(() => {
    const records = this.targets();
    const activeOrgNodeIds = new Set(records.filter((record) => isConsentActive(record.consent)).map((record) => record.orgNodeId));
    const withdrawnTime = (record: ConsentTarget) => parseConsentDate(record.consent?.consentWithdrawnDate)?.getTime() ?? 0;
    const latest = new Map<number, ConsentTarget>();
    records
      .filter((record) => isConsentWithdrawn(record.consent) && !activeOrgNodeIds.has(record.orgNodeId))
      .forEach((record) => {
        const current = latest.get(record.orgNodeId);
        if (!current || withdrawnTime(record) > withdrawnTime(current)) {
          latest.set(record.orgNodeId, record);
        }
      });
    return new Set([...latest.values()].map((record) => this.trackKey(record)));
  });

  concent_management_state_given = $localize`:@@concent_management_state_given:Suostumus annettu`;
  concent_management_state_cancelled = $localize`:@@concent_management_state_cancelled:Suostumus peruttu`;
  concent_management_state_ends_on = $localize`:@@concent_management_state_ends_on:Suostumus päättyy`;
  concent_management_cancel_concent = $localize`:@@concent_management_cancel_concent:Peruuta suostumus`;
  concent_management_continue_concent = $localize`:@@concent_management_continue_concent:Jatka suostumuksen voimassaoloa`;

  isActive(record: ConsentTarget): boolean {
    return isConsentActive(record.consent);
  }

  canContinue(record: ConsentTarget): boolean {
    return this.continuableKeys().has(this.trackKey(record));
  }

  isWithdrawn(record: ConsentTarget): boolean {
    return isConsentWithdrawn(record.consent);
  }

  // The dates are in UTC, but the timezone suffix can be missing, so they are parsed with a helper
  toDate(value?: string): Date | undefined {
    return parseConsentDate(value);
  }

  // The records don't have an id of their own, so the key is made of the organization and the dates
  trackKey(record: ConsentTarget): string {
    const consent = record.consent;
    return [record.orgNodeId, consent?.consentGrantedDate, consent?.consentWithdrawnDate].join('|');
  }

  // Picks the text in the current ui locale, falls back to other languages
  localize(text: ConsentLocalizedText): string {
    return this.modelUtils.filterTranslationFromElement(text);
  }
}
