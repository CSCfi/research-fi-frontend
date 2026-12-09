//  This file is part of the research.fi API service
//
//  Copyright 2019 Ministry of Education and Culture, Finland
//
//  :author: CSC - IT Center for Science Ltd., Espoo Finland servicedesk@csc.fi
//  :license: MIT

import { Component, OnInit } from '@angular/core';
import { AppSettingsService } from '@shared/services/app-settings.service';
import { UtilityService } from '@shared/services/utility.service';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import { Router } from '@angular/router';
import { NotificationService } from '@shared/services/notification.service';
import { DialogEventsService } from '@shared/services/dialog-events.service';
import { PrimaryActionButtonComponent } from '../../../shared/components/buttons/primary-action-button/primary-action-button.component';
import { BannerDividerComponent } from '@shared/components/banner-divider/banner-divider.component';
import { map, take } from 'rxjs/operators';
import { SvgSpritesComponent } from '@shared/components/svg-sprites/svg-sprites.component';
import { BannerContent, GeneralInfoBannerComponent } from '@shared/components/general-info-banner/general-info-banner.component';


@Component({
    selector: 'app-home',
    templateUrl: './home.component.html',
    styleUrls: ['./home.component.scss'],
    imports: [
        PrimaryActionButtonComponent,
        BannerDividerComponent,
      SvgSpritesComponent,
      GeneralInfoBannerComponent
    ]
})
export class HomeComponent implements OnInit {
  title = $localize`:@@home:Etusivu`;
  homeWelcomeCaption = $localize`:@@homeWelcomeCaption:Kokoa tiedoistasi julkinen profiili Tiedejatutkimus.fi-palveluun`;
  homeWelcomeText = $localize`:@@homeWelcomeText:Tutkijan tiedot -työkalun avulla yhdistelet julkisen profiilin Tiedejatutkimus.fi -palveluun ORCID-palvelun sisältämistä sekä kotiorganisaatiostasi peräisin olevista tiedoistasi. Työkalussa voit esikatsella tietoja ennen niiden julkaisua ja valita profiiliisi vain ne tiedot, jotka haluat osaksi profiiliasi.`;
  alreadyCreatedProfile = $localize`:@@alreadyCreatedProfile:Oletko jo luonut profiilin tähän palveluun?`;
  additionalInfoText = $localize`:@@additionalInfo:Lisätietoa` + ':';


  create_profile_of_your_information_heading = $localize`:@@create_profile_of_your_information_heading:Kokoa tiedoistasi asiantuntijaprofiili`;
  create_profile_of_your_information_text = $localize`:@@create_profile_of_your_information_text:Profiilityökalulla rakennat selkeän ja päivittyvän kokonaiskuvan tutkimusurastasi. Työkalulla kokoat saavutuksesi kotiorganisaatiostasi ja ORCID-palvelusta yhteen julkiseen profiiliin.`;
  profile_tool_properties = $localize`:@@profile_tool_properties:Profiilityökalun ominaisuuksia:`;
  create_profile_bullet1 = $localize`:@@create_profile_bullet1:Oman datan hallinta: Voit valita tiedot, jotka haluat osaksi profiiliasi ja esikatsella niitä ennen julkaisua.`;
  create_profile_bullet2 = $localize`:@@create_profile_bullet2:Yhteentoimivuus: Vähennät päällekkäistä raportointia ja helpotat tutkimuksesi uudelleenkäyttöä.`;
  create_profile_bullet3 = $localize`:@@create_profile_bullet3:Löydettävyys: Teet itsesi ja oman osaamisesi löydettäväksi yhteistyömahdollisuuksille ja medialle.`;
  create_profile_bullet4 = $localize`:@@create_profile_bullet4:Hyödynnettävyys: Voit ladata Tutkimuseettisen neuvottelukunnan (TENK) mallin mukaisen CV:n ja julkaisuluettelon.`;
  create_profile_login_info = $localize`:@@create_profile_login_info:Profiilityökalun käyttöönotto edellyttää Suomi.fi-tunnistautumista ja kirjautumista ORCID-tunnuksillasi.`;
  continueWithSuomiFiLogin = $localize`:@@continueWithSuomiFiLogin:Jatka tunnistautumalla (Suomi.fi)`;

  suomiFiAutheticationProblemSnackbarText = $localize`:@@suomiFiAutheticationProblemSnackbarText:Osalla käyttäjistä on ilmennyt virhetilanne Suomi.fi-tunnistautumisen jälkeen, joka estää pääsyn profiilin luontiin. Mikäli virhetilanne ilmenee, kirjautumista pääsee jatkamaan klikkaamalla "Kirjaudu sisään" -painiketta sivun ylälaidassa.`;

  locale: string;

  serviceBreakBannerContent: BannerContent = {
    bannerId: 'service_break_banner',
    bannerType: 'portal-banner-no-link',
    iconType: 'info',
    bannerTheme: 'yellow',
    heading: $localize`:@@notice:Huomio`,
    textContent: $localize`:@@service_break_banner_text_23_9_06:Tiedejatutkimus.fi-palvelussa suoritetaan päivitystöitä tiistaina 23.9. klo 8 alkaen. Tänä aikana profiilityökalu ei ole käytettävissä ja portaalin tiedot eivät päivity. Arvioitu valmistumisaika on klo 16 mennessä. Pahoittelemme katkosta aiheutuvaa haittaa.`,
    link1Target: 'internal',
    link1Text: '',
    link1Url: '',
    rememberDismissed: false
  }

  constructor(
    public oidcSecurityService: OidcSecurityService,
    private utilityService: UtilityService,
    private appSettingsService: AppSettingsService,
    private router: Router,
    private notificationService: NotificationService,
    private dialogEventsService: DialogEventsService
  ) {}

  ngOnInit() {
    this.utilityService.setMyDataTitle(this.title);
    this.locale = this.appSettingsService.currentLocale;


      this.oidcSecurityService.isAuthenticated$.pipe(
        take(1),
        map(({ isAuthenticated }) => {
          // allow navigation if authenticated
          if (isAuthenticated) {
          }
        })
      );



    // BANNER THAT WAS USED TO INFORM USERS REGARDING THE PROBLEM WITH SUOMI.FI AUTHENTICATION
    /*this.notificationService.notify({
      notificationText: this.suomiFiAutheticationProblemSnackbarText,
      buttons: [
        {
          label: $localize`:@@close:Sulje`,
          action: () => this.notificationService.clearNotification(),
        },
      ],
    });*/

  }

  login() {
    this.oidcSecurityService.authorize();
  }

  showWelcomeModal() {
    this.dialogEventsService.setQuickstartState(true);
  }
}
