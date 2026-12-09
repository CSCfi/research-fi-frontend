import { Component, Input, OnDestroy, OnInit } from '@angular/core';
import { MatDialog } from '@angular/material/dialog';
import { Router } from '@angular/router';
import { ProfileService } from '@mydata/services/profile.service';
import { Subscription, take } from 'rxjs';
import { DialogComponent } from '../../../../shared/components/dialog/dialog.component';

import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { PrimaryActionButtonComponent } from '../../../../shared/components/buttons/primary-action-button/primary-action-button.component';

@Component({
    selector: 'app-orcid-data-fetch',
    templateUrl: './orcid-data-fetch.component.html',
    styleUrls: ['./orcid-data-fetch.component.scss'],
    imports: [
    PrimaryActionButtonComponent,
    MatProgressSpinner,
    DialogComponent
]
})
export class OrcidDataFetchComponent implements OnInit, OnDestroy {
  @Input() userData: any;
  @Input() orcid: string;
  // The terms of use and the privacy policy must be approved before the profile is created
  @Input() disabled = false;

  configLoading = true;
  loading = false;

  createProfileSub: Subscription;
  accountLinkSub: Subscription;

  constructor(
    private profileService: ProfileService,
    private router: Router,
    public dialog: MatDialog
  ) {}

  ngOnInit(): void {}

  orcidDataFetchWaitingText = $localize`:@@orcidDataFetchWaitingText:Tietoja tuodaan, odota hetki...`;
  create_profile_step3_title = $localize`:@@create_profile_step3_title:Tuo tiedot ORCID-palvelusta ja luo profiili`;
  create_profile_step3_text1 = $localize`:@@create_profile_step3_text1:ORCID kirjautuminen onnistui.`;
  create_profile_step3_text2 = $localize`:@@create_profile_step3_text2:Seuraavassa näkymässä voit valita tiedot, jotka haluat osaksi profiiliasi. Voit esikatsella tietoja ennen julkaisua.`;
  create_profile_step3_button_text = $localize`:@@create_profile_step3_button_text:Tuo tiedot ja luo profiili`;


  // Create profile when proceeding from step 4. Get ORCID data after profile creation
  async createProfile() {
    this.profileService
      .createProfile().then(
      (value) => {
        this.loading = true;
        this.getOrcidData();
      },
      (reason) => {
        console.error(reason);
      },);
  }

  async fetchOrcidData() {
    if (this.disabled) {
      return;
    }
    if (!this.orcid) {
      this.profileService.handleOrcidNotLinked();
    } else {
      this.profileService
        .accountlink().then(
        (value) => {
          this.loading = true;
          this.createProfile();
        },
        (reason) => {
          console.error(reason);
          console.error('Unable to link ORCID');
        },);
    }
  }

  async getOrcidData() {
    const response: any = await this.profileService.getOrcidData();
    if (response.success) {
      this.dialog.closeAll();
      this.loading = false;
      this.router.navigate(['/mydata/profile']);
    }
  }

  ngOnDestroy(): void {
    this.createProfileSub?.unsubscribe();
    this.accountLinkSub?.unsubscribe();
  }
}
