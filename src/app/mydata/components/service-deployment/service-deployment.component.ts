import { Component, effect, Inject, OnDestroy, OnInit, PLATFORM_ID, ViewChild } from '@angular/core';
import { isPlatformBrowser, NgTemplateOutlet } from '@angular/common';
import { FormControl, Validators } from '@angular/forms';
import { MatStep, MatStepContent, MatStepLabel, MatStepper, MatStepperIcon } from '@angular/material/stepper';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ProfileService } from '@mydata/services/profile.service';
import { UtilityService } from '@shared/services/utility.service';
import { Subscription, firstValueFrom } from 'rxjs';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import { OrcidComponent } from '../../../shared/components/orcid/orcid.component';
import { SecondaryButtonComponent } from '../../../shared/components/buttons/secondary-button/secondary-button.component';
import { OrcidDataFetchComponent } from './orcid-data-fetch/orcid-data-fetch.component';
import { OrcidLoginComponent } from './orcid-login/orcid-login.component';
import { ServiceTermsComponent } from './service-terms/service-terms.component';
import { TermsApprovalService } from '@mydata/services/terms-approval.service';
import { MatProgressSpinner } from '@angular/material/progress-spinner';

import { BannerDividerComponent } from '@shared/components/banner-divider/banner-divider.component';
import { SvgSpritesComponent } from '@shared/components/svg-sprites/svg-sprites.component';

/*
 * Registration of a new user. The user has already authenticated with Suomi.fi, otherwise the route
 * is not reachable. The steps are 1: terms, 2: ORCID login and 3: importing the ORCID data and creating the profile.
 * The current step is in the route query parameter 'step'. ORCID login returns to step 3.
 */
@Component({
    selector: 'app-service-deployment',
    templateUrl: './service-deployment.component.html',
    styleUrls: ['./service-deployment.component.scss'],
    imports: [
    MatProgressSpinner,
    MatStepper,
    MatStep,
    MatStepLabel,
    MatStepContent,
    MatStepperIcon,
    NgTemplateOutlet,
    ServiceTermsComponent,
    OrcidLoginComponent,
    OrcidDataFetchComponent,
    SecondaryButtonComponent,
    RouterLink,
    OrcidComponent,
    BannerDividerComponent,
    SvgSpritesComponent
]
})
export class ServiceDeploymentComponent implements OnInit, OnDestroy {
  @ViewChild(MatStepper) stepper: MatStepper;

  title = $localize`:@@serviceDeployment:Profiilityökalun käyttöönotto - Tutkijan tiedot`;
  stepTitles = [
    $localize`:@@registration_stepper_step1_title:Käyttöehdot`,
    $localize`:@@registration_stepper_step2_title:ORCID`,
    $localize`:@@registration_stepper_step3_title:Luo profiili`,
  ];

  // The stepper is linear. Terms are approved in step 1 and step 2 is completed by returning from ORCID login to step 3
  termsControl = new FormControl(false, Validators.requiredTrue);
  orcidControl = new FormControl(false, Validators.requiredTrue);

  step = 1;
  loading = true;
  userData: any;
  orcid: string;

  queryParamsSub: Subscription;
  userDataSub: Subscription;

  private profileChecked = false;

  constructor(
    private utilityService: UtilityService,
    private route: ActivatedRoute,
    private router: Router,
    private profileService: ProfileService,
    private oidcSecurityService: OidcSecurityService,
    private termsApprovalService: TermsApprovalService,
    @Inject(PLATFORM_ID) private platformId: object
  ) {
    // The terms are approved or the approval is removed in the first step. The next steps follow it
    effect(() => this.termsControl.setValue(this.termsApprovalService.approved()));
  }

  ngOnInit(): void {
    // The server renders only the loading indicator. The user's authentication and profile are known in the browser
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    this.userDataSub = this.profileService.userData.subscribe((userData) => {
      this.userData = userData;
    });

    this.queryParamsSub = this.route.queryParams.subscribe((params) => {
      this.showStep(Number(params.step) || 1);
    });
  }

  private async showStep(requestedStep: number) {
    // The approval of the terms survives the ORCID login, which leaves the page
    this.termsControl.setValue(this.termsApprovalService.approved());

    if (!this.profileChecked) {
      this.profileChecked = true;
      if (await this.redirectIfProfileExists()) {
        return;
      }
    }

    if (requestedStep >= 3) {
      // Step 3 needs the ORCID in the token. Without it the user starts from the beginning.
      // Step 4 is where the identity provider returns after ORCID login, and only that step links the account
      await this.initOrcid(requestedStep >= 4);
      if (this.orcid && this.termsControl.valid) {
        this.orcidControl.setValue(true);
      } else {
        requestedStep = 1;
      }
    } else if (requestedStep === 2 && !this.termsControl.valid) {
      requestedStep = 1;
    }

    this.step = Math.min(requestedStep, 3);
    this.loading = false;
    this.setTitle();
  }

  // Users who already have a profile have nothing to do here
  private async redirectIfProfileExists(): Promise<boolean> {
    try {
      // Without ORCID there can't be a profile, and the profile request would show an ORCID error
      if (!(await this.profileService.hasOrcid())) {
        return false;
      }
      const value = await this.profileService.fetchProfileDataFromBackend();
      if (value) {
        this.router.navigate(['/mydata/profile']);
        return true;
      }
    } catch (error) {
      if (error?.error?.reason !== 'profile not found') {
        console.error(error);
      }
    }
    return false;
  }

  /*
   * There is a short lag in ORCID - OIDC communication when coming back from ORCID login.
   * When coming back, link the account and refresh the session to get the ORCID into the token before ORCID data
   * can be fetched. Otherwise use the ORCID that the token already has.
   */
  private async initOrcid(link: boolean) {
    if (this.orcid) {
      return;
    }
    try {
      if (link) {
        await this.profileService.accountlink();
        await firstValueFrom(this.oidcSecurityService.forceRefreshSession());
      }
      const data = await firstValueFrom(this.oidcSecurityService.getPayloadFromIdToken());
      this.orcid = data?.orcid;
      if (this.orcid) {
        this.profileService.setUserData(data);
      }
    } catch (reason) {
      console.error(reason);
    }
  }

  onTermsAccepted() {
    this.termsControl.setValue(true);
    this.stepper.next();
  }

  onStepChange(index: number) {
    this.step = index + 1;
    this.setTitle();
    this.router.navigate([], { queryParams: { step: this.step }, replaceUrl: true });
  }

  private setTitle() {
    this.utilityService.setMyDataTitle(`${this.stepTitles[this.step - 1]} | ${this.title}`);
  }

  ngOnDestroy(): void {
    this.queryParamsSub?.unsubscribe();
    this.userDataSub?.unsubscribe();
  }
}
