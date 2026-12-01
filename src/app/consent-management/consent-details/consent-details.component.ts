import { Component, inject, input } from '@angular/core';
import { ModelUtilsService } from '@shared/services/model-util.service';
import { ConsentLocalizedText, ConsentTarget } from '@mydata/models/consent.model';

/*
 * Describes what an organization can do with a consent: what data it can fetch and for which purposes it uses the
 * data. Used in the panel of an active consent in the accordion and in the confirmation of granting a consent.
 */
@Component({
  selector: 'app-consent-details',
  templateUrl: './consent-details.component.html',
})
export class ConsentDetailsComponent {
  private modelUtils = inject(ModelUtilsService);

  target = input.required<ConsentTarget>();
  // Shows the name of the organization in bold
  boldName = input(false);

  concent_management_by_your_cocent_text = $localize`:@@concent_management_by_your_cocent_text:Suostumuksellasi`;
  concent_management_can = $localize`:@@concent_management_can:voi`;
  concent_management_accordion_s1_bullet1 = $localize`:@@concent_management_accordion_s1_bullet1:Hakea ORCID-tunnisteesi`;
  concent_management_accordion_s1_bullet2 = $localize`:@@concent_management_accordion_s1_bullet2:Hakea yhteystietosi, affiliaatiosi sekä tiedot koulutuksesta`;
  concent_management_accordion_s1_bullet3 = $localize`:@@concent_management_accordion_s1_bullet3:Hakea tiedot tuotoksistasi (esim. julkaisut), aktiviteeteista sekä rahoituspäätöksistä  `;
  concent_management_accordion_s2_heading = $localize`:@@concent_management_accordion_s2_heading:Organisaatio käyttää tietoja omien tietosuojakäytäntöjensä mukaisesti ja seuraavaan käyttötarkoitukseen `;

  // Picks the text in the current ui locale, falls back to other languages
  localize(text: ConsentLocalizedText): string {
    return this.modelUtils.filterTranslationFromElement(text);
  }
}
