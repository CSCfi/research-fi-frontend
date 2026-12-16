
import { Component, Inject, Input, DOCUMENT } from '@angular/core';
import { OrcidAccoungLinkingService } from '@mydata/services/orcid-account-linking.service';
import { PrimaryActionButtonComponent } from '../../../../shared/components/buttons/primary-action-button/primary-action-button.component';
import { SvgSpritesComponent } from '@shared/components/svg-sprites/svg-sprites.component';

@Component({
    selector: 'app-orcid-login',
    templateUrl: './orcid-login.component.html',
    styleUrls: ['./orcid-login.component.scss'],
    imports: [PrimaryActionButtonComponent, SvgSpritesComponent]
})
export class OrcidLoginComponent {
  // The terms of use and the privacy policy must be approved before ORCID login
  @Input() disabled = false;

  orcidLink: string;

  create_profile_step2_title = $localize`:@@create_profile_step2_title:Kirjaudu ORCID-palveluun`;
  create_profile_step2_text1 = $localize`:@@create_profile_step2_text1:Profiilityökalun käyttöönotto edellyttää, että ORCID-palveluun tallentamasi julkiset tiedot tallennetaan profiiliin. Voit valita myöhemmin mitkä tiedoista asetat julkisesti näkyville. Kirjautuessasi ORCID-palveluun annat luvan tietojesi siirtämiseen.`;
  create_profile_step2_text2 = $localize`:@@create_profile_step2_text2:Jos sinulla ei ole tunnusta voit luoda sen ORCID-palvelussa:`;
  create_profile_step2_text1_link_text = $localize`:@@create_profile_step2_text1_link_text:Luo ORCID-tunnus`;
  create_profile_step2_button_text = $localize`:@@create_profile_step2_button_text:Kirjaudu ORCID-palveluun`;

  constructor(
    private orcidAccountLinkingService: OrcidAccoungLinkingService,
    @Inject(DOCUMENT) private document: any
  ) {}

  async getOrcidLink() {
    this.orcidLink = await this.orcidAccountLinkingService.getOrcidLink();
  }

  loginOrcid() {
    if (this.disabled) {
      return;
    }
    this.getOrcidLink().then(() => {
      if (this.orcidLink) {
        this.document.location.href = this.orcidLink;
      } else {
        console.error('Unable to get ORCID link');
      }
    });
  }
}
