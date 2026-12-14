import { afterNextRender, Component, computed, DOCUMENT, ElementRef, inject, Injector, OnDestroy, OnInit, PLATFORM_ID, signal, TemplateRef, viewChild } from '@angular/core';
import { DatePipe, isPlatformBrowser } from '@angular/common';
import { Combobox, ComboboxInput, ComboboxPopupContainer } from '@angular/aria/combobox';
import { MatDialog } from '@angular/material/dialog';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import { filter, take } from 'rxjs/operators';
import { Listbox, Option } from '@angular/aria/listbox';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { OverlayModule } from '@angular/cdk/overlay';
import { SecondaryButtonComponent } from '@shared/components/buttons/secondary-button/secondary-button.component';
import { SvgSpritesComponent } from '@shared/components/svg-sprites/svg-sprites.component';
import { ConsentService } from '@mydata/services/consent.service';
import { ConsentLocalizedText, ConsentTarget, isConsentActive, parseConsentDate } from '@mydata/models/consent.model';
import { ModelUtilsService } from '@shared/services/model-util.service';
import { ErrorHandlerService } from '@shared/services/error-handler.service';
import {
  generateMockConsentHistory,
  generateMockConsentTargets,
  grantMockConsent,
  withdrawMockConsent,
} from './consent-mock-data';
import { ConsentAccordionComponent } from './consent-accordion/consent-accordion.component';
import { DialogComponent } from '@shared/components/dialog/dialog.component';
import { AppSettingsService } from '@shared/services/app-settings.service';
import { SnackbarService } from '@mydata/services/snackbar.service';
import { ConsentDetailsComponent } from './consent-details/consent-details.component';

// Result of granting or withdrawing: success, the state had already changed (the lists are only refreshed), an error
// (shown to the user) or another action that is still running
type ActionResult = 'success' | 'stale' | 'error' | 'busy';

@Component({
  selector: 'app-consent-management',
  imports: [
    SecondaryButtonComponent,
    SvgSpritesComponent,
    MatProgressSpinner,
    DatePipe,
    ConsentAccordionComponent,
    Combobox,
    ComboboxInput,
    ComboboxPopupContainer,
    Listbox,
    Option,
    OverlayModule,
    DialogComponent,
    ConsentDetailsComponent
  ],
  templateUrl: './consent-management.component.html',
  styleUrl: './consent-management.component.scss',
})
export class ConsentManagementComponent implements OnInit, OnDestroy {
  private document = inject(DOCUMENT);
  private platformId = inject(PLATFORM_ID);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private injector = inject(Injector);
  private router = inject(Router);

  // Consent history of the user, active and inactive records. One organization can have several records.
  consentRecords = signal<ConsentTarget[]>([]);
  activeConsentRecords = computed(() => this.consentRecords().filter((record) => isConsentActive(record.consent)));

  // The records are sorted by granted date, newest first.
  inactiveConsentRecords = computed(() => {
    const seen = new Set<number>(this.activeConsentRecords().map((record) => record.orgNodeId));
    return this.consentRecords().filter((record) => {
      if (isConsentActive(record.consent) || seen.has(record.orgNodeId)) {
        return false;
      }
      seen.add(record.orgNodeId);
      return true;
    });
  });
  availableTargets = signal<ConsentTarget[]>([]);
  loading = true;

  // Set while granting or withdrawing, so that only one action runs at a time
  processingOrgNodeId = signal<number | undefined>(undefined);

  // ROR identifier from the url. The organization is preselected in the autocomplete, when the first load is ready
  private preselectRorId: string | undefined;
  private openedFromLink = false;

  // Where the user is sent back after giving a consent. Only a safe url is kept, see parseReturnUrl
  returnUrl: string | undefined;

  // Success modal after giving a consent. The user is redirected to returnUrl when the counter reaches zero.
  readonly redirectDelaySeconds = 10;
  redirectSecondsLeft = signal(this.redirectDelaySeconds);
  successTarget: ConsentTarget | undefined;
  private redirectTimer: ReturnType<typeof setInterval> | undefined;
  successModalTemplate = viewChild<TemplateRef<any>>('successModalTemplate');
  grantTemplate = viewChild<TemplateRef<any>>('grantConsentTemplate');

  // The consent that is waiting for the confirmation of withdrawal
  pendingWithdrawTarget: ConsentTarget | undefined;

  // The organization that is waiting for the confirmation of granting a consent
  pendingGrantTarget: ConsentTarget | undefined;

  // The name of the user comes from the profile resolver of the page, like the name in the heading of the page
  get userName(): string {
    return this.route.snapshot.data['myDataProfile']?.name ?? '';
  }

  get userOrcid(): string {
    return this.appSettingsService.userOrcid;
  }

  // Autocomplete for choosing the organization to give a consent to. Filtering is done here (filterMode manual)
  searchText = signal('');
  selectedOrgNodeIds = signal<number[]>([]);

  // The selection is valid only as long as the input holds the name of the selected organization
  selectedTarget = computed(() => {
    const orgNodeId = this.selectedOrgNodeIds()[0];
    const target = this.availableTargets().find((item) => item.orgNodeId === orgNodeId);
    return target && this.localize(target.consentController?.organizationName) === this.searchText() ? target : undefined;
  });

  filteredTargets = computed(() => {
    const search = this.searchText().trim().toLowerCase();
    // Show everything, when the input is empty or holds the name of the selected organization
    if (!search || this.selectedTarget()) {
      return this.availableTargets();
    }
    return this.availableTargets().filter((target) =>
      this.localize(target.consentController?.organizationName).toLowerCase().includes(search)
    );
  });

  constructor(
    private consentService: ConsentService,
    private modelUtils: ModelUtilsService,
    private errorHandlerService: ErrorHandlerService,
    private dialog: MatDialog,
    private route: ActivatedRoute,
    private appSettingsService: AppSettingsService,
    private snackbarService: SnackbarService
  ) {
    // ScrollingService scrolls the page to the top after every navigation, which would override a scroll done
    // before that. So the scroll is done after the navigation has ended, and after the scroll to the top.
    // It is not waited for the data: when the link has an organization, a dialog opens after the data has loaded,
    // and the dialog blocks scrolling of the page
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        take(1),
        takeUntilDestroyed()
      )
      .subscribe(() =>
        // The timeout is queued after the one of the scroll to the top, so it runs after it
        afterNextRender(() => setTimeout(() => this.scrollIntoViewOnce()), { injector: this.injector })
      );
  }

  ngOnInit(): void {
    // Link parameters from a partner service, e.g. ?login=1&rorid=03vxy9y38&returnurl=<url encoded url>
    // login is handled by the AuthGuard. Angular decodes the values of the query parameters.
    const params = this.route.snapshot.queryParamMap;
    this.preselectRorId = this.normalizeRor(params.get('rorid'));
    this.returnUrl = this.parseReturnUrl(params.get('returnurl'));
    // The page was opened with a link of a partner service
    this.openedFromLink = !!(this.preselectRorId || this.returnUrl);
    // The list is loaded only in the browser. The server has no session of the user, and with the demo data the
    // server and the browser would generate different lists, which breaks the hydration of the page after a reload.
    if (isPlatformBrowser(this.platformId)) {
      this.loadConsentData();
    }
  }

  // Accepts only https urls (and http for localhost in development), so e.g. javascript: urls are not followed
  private parseReturnUrl(value: string | null): string | undefined {
    if (!value) {
      return undefined;
    }
    try {
      const url = new URL(value);
      const isLocalhost = url.hostname === 'localhost' || url.hostname === '127.0.0.1';
      if (url.protocol === 'https:' || (isLocalhost && url.protocol === 'http:')) {
        return url.href;
      }
    } catch {
      // Not a valid url
    }
    return undefined;
  }

  // Matching ignores surrounding whitespace and letter case. The bare identifier is used, not a ROR url.
  private normalizeRor(ror: string | null | undefined): string | undefined {
    return ror?.trim().replace(/^https?:\/\/ror\.org\//i, '').toLowerCase() || undefined;
  }

  // Picks the text in the current ui locale, falls back to other languages
  localize(text: ConsentLocalizedText): string {
    return this.modelUtils.filterTranslationFromElement(text);
  }

  private useMockData = false;
  // Generated once, so the demo data stays the same when the lists are refreshed
  private mockTargets: ConsentTarget[];
  private mockHistory: ConsentTarget[];

  // The combobox returns the focus to the input after a selection. Without this the list would open again right away
  private selecting = false;

  // Runs after the confirmation dialog has been closed because the request succeeded
  private afterConfirmDialogClosed: (() => void) | undefined;

  // Opens the list when the input gets the focus, also with keyboard. Opening is done after the combobox has handled
  // the focus itself (it creates the popup then), like in the case of a click.
  openOnFocus(combobox: Combobox<any>) {
    // Checked also here, because the flag has to be read when the focus event happens
    if (this.selecting) {
      return;
    }
    setTimeout(() => {
      if (!this.selecting) {
        combobox.open();
      }
    });
  }

  // Empties the text and the selection, and shows all the organizations again
  clearSearch(combobox: Combobox<any>, input: HTMLInputElement) {
    this.searchText.set('');
    this.selectedOrgNodeIds.set([]);
    // The focus handler doesn't open the list, if the input already has the focus
    input.focus();
    combobox.open();
  }

  onTargetSelected(orgNodeIds: number[]) {
    this.selecting = true;
    // Kept long enough to cover the deferred opening in openOnFocus
    setTimeout(() => (this.selecting = false), 150);
    this.selectedOrgNodeIds.set(orgNodeIds);
    const target = this.availableTargets().find((item) => item.orgNodeId === orgNodeIds[0]);
    if (target) {
      this.searchText.set(this.localize(target.consentController?.organizationName));
    }
    // The combobox closes the list and writes the selected name to the input by itself. Closing it here would
    // clear the selection, because the input doesn't have the name yet.
  }

  // Selects the organization given in the url and opens the confirmation of granting a consent for it. Done only once,
  // after the first load, so the data of the organization is there. Nothing is opened, if the organization is not
  // found among the organizations that the user can give a consent to, e.g. when the consent is already active.
  private preselectFromUrl() {
    const rorId = this.preselectRorId;
    this.preselectRorId = undefined;
    if (!rorId) {
      return;
    }
    const target = this.availableTargets().find((item) => this.normalizeRor(item.consentController?.ROR) === rorId);
    if (target) {
      this.selectedOrgNodeIds.set([target.orgNodeId]);
      this.searchText.set(this.localize(target.consentController?.organizationName));
      const template = this.grantTemplate();
      if (template) {
        this.confirmGrant(target, template);
      }
    }
  }

  // Active records first, then the ended ones, the latest first. The records don't have an id of their own.
  private sortRecords(records: ConsentTarget[]): ConsentTarget[] {
    const granted = (record: ConsentTarget) => parseConsentDate(record.consent?.consentGrantedDate)?.getTime() ?? 0;
    return [...records].sort((a, b) => {
      const activeDifference = Number(isConsentActive(b.consent)) - Number(isConsentActive(a.consent));
      return activeDifference || granted(b) - granted(a);
    });
  }

  async loadConsentData() {
    try {
      let targets: ConsentTarget[];
      let records: ConsentTarget[];
      if (this.useMockData) {
        targets = this.mockTargets ??= generateMockConsentTargets();
        records = this.mockHistory ??= generateMockConsentHistory(targets);
      } else {
        [targets, records] = await Promise.all([this.consentService.getTargets(), this.consentService.getConsents()]);
      }
      this.consentRecords.set(this.sortRecords(records));
      // All targets from the back end are listed, also those the user has already given a consent to
      this.availableTargets.set(targets);
      // The selected organization is not available anymore, e.g. after granting the consent
      if (!this.availableTargets().some((target) => target.orgNodeId === this.selectedOrgNodeIds()[0])) {
        this.selectedOrgNodeIds.set([]);
        this.searchText.set('');
      }
      this.preselectFromUrl();
    } catch (error) {
      this.consentRecords.set([]);
      this.availableTargets.set([]);
      this.showError(error);
    } finally {
      this.loading = false;
    }
  }

  // The consent management is far down in the account settings. When the page is opened with a link of a partner
  // service, the section is scrolled to the center of the screen. The scrolling is immediate, so that it is done
  // before a dialog that blocks scrolling can open
  private scrollIntoViewOnce() {
    if (!this.openedFromLink || !isPlatformBrowser(this.platformId)) {
      return;
    }
    this.openedFromLink = false;
    this.host.nativeElement.scrollIntoView({ behavior: 'auto', block: 'center' });
  }

  // Withdrawing is confirmed in a dialog first
  confirmWithdraw(target: ConsentTarget, template: TemplateRef<any>) {
    this.pendingWithdrawTarget = target;
    this.openDialog({
      title: this.concent_management_cancel_concent,
      template,
      actions: [
        { label: this.cancel_text, primary: false, method: 'close' },
        // The method 'add' runs the action without closing the dialog. The dialog is closed, when the request is done.
        {
          label: this.concent_management_cancel_concent,
          primary: true,
          method: 'add',
          action: () => this.submitWithdraw(target),
        },
      ],
      disableDialogClose: false,
    });
  }

  // Granting is confirmed in a dialog first
  confirmGrant(target: ConsentTarget, template: TemplateRef<any>) {
    this.pendingGrantTarget = target;
    this.openDialog({
      title: this.concent_management_give_concent_button,
      template,
      actions: [
        { label: this.cancel_text, primary: false, method: 'close' },
        {
          label: this.concent_management_give_concent,
          primary: true,
          method: 'add',
          action: () => this.submitGrant(target),
        },
      ],
      disableDialogClose: false,
    });
  }

  doDialogAction(action: string) {
    this.dialog.closeAll();
    this.dialogTitle = '';
    this.showDialog = false;
    this.dialogTemplate = null;

    // The dialog was closed some way other than with the redirect button, so the redirection is cancelled
    this.stopRedirectCountdown();
    this.successTarget = undefined;

    this.pendingWithdrawTarget = undefined;
    this.pendingGrantTarget = undefined;
    if (action === 'redirectNow') {
      this.redirectToReturnUrl();
    }

    // E.g. the success modal after a confirmed grant. Delayed, so the closed dialog is removed from the page first.
    const afterClosed = this.afterConfirmDialogClosed;
    this.afterConfirmDialogClosed = undefined;
    if (afterClosed) {
      setTimeout(afterClosed);
    }
  }

  // The confirmation dialogs stay open while the request is running
  private async submitGrant(target: ConsentTarget) {
    this.setDialogActionsDisabled(true);
    const result = await this.grantConsent(target);
    this.closeConfirmDialog(result, result === 'success' ? () => this.showSuccessModal(target) : undefined);
  }

  private async submitWithdraw(target: ConsentTarget) {
    this.setDialogActionsDisabled(true);
    const result = await this.withdrawConsent(target);
    if (result === 'success') {
      this.snackbarService.show(this.concent_management_cancelled_succesfully, 'success');
    }
    this.closeConfirmDialog(result);
  }

  // The buttons of the dialog are disabled while the request is running, and the confirm button (the one that runs
  // the request) has a spinner. A new array makes the dialog update the buttons.
  private setDialogActionsDisabled(disabled: boolean) {
    this.currentDialogActions = this.currentDialogActions?.map((action) => ({
      ...action,
      disabled,
      loading: disabled && action.method === 'add',
    }));
  }

  // Closes the confirmation dialog when the request is done. After an error the dialog stays open, so the user can
  // try again, and the error is shown in a snackbar.
  private closeConfirmDialog(result: ActionResult, afterClosed?: () => void) {
    if (result === 'error' || result === 'busy') {
      // The dialog stays open, so the buttons are enabled again
      this.setDialogActionsDisabled(false);
      return;
    }
    if (!this.showDialog) {
      // The user closed the dialog while the request was running
      afterClosed?.();
      return;
    }
    this.afterConfirmDialogClosed = afterClosed;
    this.dialog.closeAll();
  }

  private showSuccessModal(target: ConsentTarget) {
    const template = this.successModalTemplate();
    if (!template) {
      return;
    }
    this.successTarget = target;
    this.openDialog({
      title: this.concent_management_success_modal_heading,
      template,
      actions: this.returnUrl
        ? [{ label: this.concent_management_redirect_now, primary: true, method: 'redirectNow' }]
        : [{ label: $localize`:@@close:Sulje`, primary: true, method: 'close' }],
      disableDialogClose: false,
    });
    if (this.returnUrl) {
      this.startRedirectCountdown();
    }
  }

  private startRedirectCountdown() {
    this.stopRedirectCountdown();
    this.redirectSecondsLeft.set(this.redirectDelaySeconds);
    this.redirectTimer = setInterval(() => {
      const secondsLeft = this.redirectSecondsLeft() - 1;
      this.redirectSecondsLeft.set(secondsLeft);
      if (secondsLeft <= 0) {
        this.redirectToReturnUrl();
      }
    }, 1000);
  }

  private stopRedirectCountdown() {
    clearInterval(this.redirectTimer);
    this.redirectTimer = undefined;
  }

  private redirectToReturnUrl() {
    this.stopRedirectCountdown();
    if (this.returnUrl) {
      this.document.location.href = this.returnUrl;
    }
  }

  ngOnDestroy(): void {
    this.stopRedirectCountdown();
  }

  async grantConsent(target: ConsentTarget): Promise<ActionResult> {
    return this.runAction(target, async () => {
      if (this.useMockData) {
        grantMockConsent(target.orgNodeId, this.mockTargets, this.mockHistory);
        return;
      }
      await this.consentService.grantConsent(target.orgNodeId);
    });
  }

  async withdrawConsent(target: ConsentTarget): Promise<ActionResult> {
    return this.runAction(target, async () => {
      if (this.useMockData) {
        withdrawMockConsent(target.orgNodeId, this.mockTargets, this.mockHistory);
        return;
      }
      await this.consentService.withdrawConsent(target.orgNodeId);
    });
  }

  private async runAction(target: ConsentTarget, action: () => Promise<unknown>): Promise<ActionResult> {
    if (this.processingOrgNodeId() !== undefined) {
      return 'busy';
    }
    this.processingOrgNodeId.set(target.orgNodeId);
    let result: ActionResult = 'error';
    try {
      await action();
      result = 'success';
    } catch (error) {
      console.error('consent management error', error);
      // In these cases the state has changed elsewhere, so refreshing the lists is enough
      const refreshOnlyReasons = ['consent already exists', 'consent not found', 'consent target not found'];
      if (refreshOnlyReasons.includes(error?.error?.reason)) {
        result = 'stale';
        if (error.error.reason === 'consent already exists') {
          this.snackbarService.show(this.concent_management_concent_already_exists, 'error');
        }
      } else {
        this.snackbarService.show(this.concent_management_error_text_save, 'error');
      }
    } finally {
      this.processingOrgNodeId.set(undefined);
      // Refresh to get the current state, e.g. the granted and expiry dates after granting
      await this.loadConsentData();
    }
    return result;
  }

  private showError(error: unknown, message: string = this.concent_management_error_text_fetch) {
    console.error('consent management error', error);
    this.errorHandlerService.updateError({ message });
  }

  concent_management_caption = $localize`:@@concent_management_caption:Suostumusten hallinta`;
  concent_management_search_placeholder = $localize`:@@concent_management_search_placeholder:Hae organisaatiota`;
  concent_management_no_search_results = $localize`:@@concent_management_no_search_results:Ei hakutuloksia`;
  concent_management_cancelled_succesfully = $localize`:@@concent_management_cancelled_succesfully:Suostumus on peruutettu onnistuneesti`;
  concent_management_error_text_fetch = $localize`:@@concent_management_error_text_fetch:Virhe suostumustietojen hakemisessa.`;
  concent_management_intro1_p1 = $localize`:@@concent_management_intro1_p1:Suostumuksellasi`;
  research_fi = $localize`:@@footer.title.portal:Tiedejatutkimus.fi`;

  concent_management_intro1_p2 = $localize`:@@concent_management_intro1_p2:-palvelun ulkopuoliset tahot voivat hakea profiiliisi tallennettuja ja julkaistuja tietoja omiin palveluihinsa. Voit peruuttaa suostumuksesi milloin tahansa. Peruuttaminen estää uusien tietojen luovuttamisen tämän suostumuksen perusteella, mutta ei vaikuta tietoihin, jotka on jo aiemmin siirretty toisen organisaation järjestelmiin.`;
  concent_management_give_concent_button = $localize`:@@concent_management_give_concent_button:Salli julkaisemiesi tietojesi luovuttaminen`;
  concent_management_signed_in_as_user = $localize`:@@concent_management_signed_in_as_user:Olet kirjautunut käyttäjänä`;
  concent_management_signed_in_as_user_p1 = $localize`:@@concent_management_signed_in_as_user_p1:Voit antaa suostumuksen siihen, että profiiliisi tallennettuja ja julkaistuja tietoja luovutetaan`;
  concent_management_signed_in_as_user_p2 = $localize`:@@concent_management_signed_in_as_user_p2:-palvelusta edelleen.`;
  concent_management_cancel_info_text = $localize`:@@concent_management_cancel_info_text:Voit peruuttaa suostumuksesi milloin tahansa. Peruuttaminen estää uusien tietojen luovuttamisen tämän suostumuksen perusteella, mutta ei vaikuta tietoihin, jotka on jo aiemmin siirretty organisaation järjestelmiin.`;
  concent_management_success_modal_text1 = $localize`:@@concent_management_concent_given_p1:Suostumus on annettu onnistuneesti ja`;
  concent_management_success_modal_text2 = $localize`:@@concent_management_concent_given_p2:voi nyt hakea tietojasi.`;
  concent_management_success_modal_text3 = $localize`:@@concent_management_redirect_text_p1:Sinut ohjataan takaisin tietoja hyödyntävään palveluun`;
  concent_management_success_modal_text4 = $localize`:@@concent_management_redirect_text_p2:sekunnin kuluttua`;
  concent_management_give_concent = $localize`:@@concent_management_give_concent:Anna suostumus`;
  concent_management_cancel_concent = $localize`:@@concent_management_cancel_concent:Peruuta suostumus`;
  concent_management_redirect_now = $localize`:@@concent_management_redirect_now:Siirry heti`;
  concent_management_code1 = $localize`:@@concent_management_code1:Rahoitushakemusten valmistelu ja esitäyttö`;
  concent_management_code2 = $localize`:@@concent_management_code2:Myönnetyn rahoituksen raportointi ja seuranta`;
  concent_management_code3 = $localize`:@@concent_management_code3:Haetun ja myönnetyn rahoituksen analyysi`;
  concent_management_active_concents = $localize`:@@concent_management_active_concents:Voimassaolevat suostumukset`;
  concent_management_new_concent = $localize`:@@concent_management_new_concent:Uusi suostumus`;
  concent_management_select_funder_name = $localize`:@@concent_management_select_funder_name:Valitse rahoittajan nimi`;
  concent_management_type_to_show_suggestions = $localize`:@@concent_management_type_to_show_suggestions:Kirjoita nähdäksesi ehdotuksia`;
  concent_management_no_active_concents = $localize`:@@concent_management_no_active_concents:Ei voimassaolevia suostumuksia`;
  concent_management_inactive_concents = $localize`:@@concent_management_inactive_concents:Päättyneet suostumukset`;
  concent_management_concent_already_exists = $localize`:@@concent_management_concent_already_exists:Sinulla on jo voimassaoleva suostumus valitun organisaation kanssa.`;
  concent_management_error_text_save = $localize`:@@concent_management_error_text_save:Virhe suostumustietojen tallentamisessa`;
  concent_management_cancel_confirm1 = $localize`:@@concent_management_cancel_confirm1:Suostumuksen peruuttaminen poistaa organisaatiolle`;
  concent_management_cancel_confirm2 = $localize`:@@concent_management_cancel_confirm2:annetun suostumuksen nähdä profiiliisi tallennetut tiedot.`;
  concent_management_cancel_confirm3 = $localize`:@@concent_management_cancel_confirm3:Suostumuksen peruuttamisen jälkeen`;
  concent_management_cancel_confirm4 = $localize`:@@concent_management_cancel_confirm4:ei enää pääse:`;
  concent_management_cancel_confirm_bullet1 = $localize`:@@concent_management_cancel_confirm_bullet1:lataamaan tietoja julkaisuistasi`;
  concent_management_cancel_confirm_bullet2 = $localize`:@@concent_management_cancel_confirm_bullet2:näkemään yhteystietojasi`;
  concent_management_cancel_confirm_bullet3 = $localize`:@@concent_management_cancel_confirm_bullet3:näkemään tietoja affilioitumisestasi`;
  concent_management_cancel_confirm_info_box1 = $localize`:@@concent_management_cancel_confirm_info_box1:Suostumuksen peruuttaminen ei vaikuta`;
  concent_management_cancel_confirm_info_box2 = $localize`:@@concent_management_cancel_confirm_info_box2:-palveluun jo tallennettuihin tietoihin`;
  concent_management_success_modal_heading = $localize`:@@concent_management_success_modal_heading:Suostumus annettu`;
  clear_search_text = $localize`:@@resetSearchTooltip:Tyhjennä haku`;
  select_text = $localize`:@@select:Valitse`;
  cancel_text = $localize`:@@cancel:Peruuta`;


  // Dialog variables
  showDialog: boolean;
  dialogTitle: any;
  dialogTemplate: any;
  dialogExtraContentTemplate: any;
  currentDialogActions: any[];
  disableDialogClose: boolean;
  showDataToPublish = $localize`:@@showDataToPublish:Näytä julkaistavat tiedot`;
  basicDialogActions = [
    { label: $localize`:@@close:Sulje`, primary: true, method: 'close' },
  ];

  openDialog(props: { template: TemplateRef<any>; disableDialogClose: boolean; title: string; actions: { method: string; label: string; primary: boolean; action?: () => void }[] }){
    this.dialogTitle = props.title;
    this.showDialog = true;
    this.dialogTemplate = props.template;
    //this.dialogExtraContentTemplate = props.extraContentTemplate;
    this.currentDialogActions = props.actions;
    this.disableDialogClose = props.disableDialogClose;
  }
}
