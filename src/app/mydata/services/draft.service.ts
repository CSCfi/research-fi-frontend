//  This file is part of the research.fi API service
//
//  Copyright 2019 Ministry of Education and Culture, Finland
//
//  :author: CSC - IT Center for Science Ltd., Espoo Finland servicedesk@csc.fi
//  :license: MIT

import { Injectable } from '@angular/core';
import { AppSettingsService } from '@shared/services/app-settings.service';
import { Constants } from '@mydata/constants';
import { getName } from '@mydata/utils';
import { ProfileService } from '@mydata/services/profile.service';
import { MatDialog } from '@angular/material/dialog';
import { PatchService } from '@mydata/services/patch.service';
import { CollaborationsService } from '@mydata/services/collaborations.service';
import { PublicationsService } from '@mydata/services/publications.service';
import { DatasetsService } from '@mydata/services/datasets.service';
import { FundingsService } from '@mydata/services/fundings.service';
import { UtilityService } from '@shared/services/utility.service';
import { SingleItemService } from '@portal/services/single-item.service';
import { map, take, takeUntil } from 'rxjs/operators';
import { BehaviorSubject, combineLatest, firstValueFrom, lastValueFrom, Observable, Subject, Subscription, timer } from 'rxjs';
import { Person } from '@portal/models/person/person.model';
import { SnackbarService } from '@mydata/services/snackbar.service';
import { cloneDeep } from 'lodash-es';

@Injectable({
  providedIn: 'root'
})
export class DraftService {
  orcidData: any;
  orcid: string;

  person$ = new BehaviorSubject<Person>(null);
  // True after the profile has been published in this session. The public profile is not found from the portal
  // right after the first publishing, because the portal data updates with a delay, so person$ is still empty then
  publishedInSession$ = new BehaviorSubject<boolean>(false);
  private pollingPerson = false;
  public dataHasBeenReset = new BehaviorSubject<boolean>(false);
  publishingInProgress$ = new BehaviorSubject<boolean>(false);

  public showLogoutConfirmModal = new BehaviorSubject<boolean>(false);

  // These will be compoined
  private profileHiddenPayloadSub = new BehaviorSubject<any>([]);
  profileHiddenPayloadSubObs =  this.profileHiddenPayloadSub.asObservable();
  private highlightOpennessPayloadSub = new BehaviorSubject<any>([]);
  highlightOpennessPayloadSubObs =  this.highlightOpennessPayloadSub.asObservable();
  private automaticPublishingPayloadSub = new BehaviorSubject<any>([]);
  automaticPublishingPayloadSubObs =  this.automaticPublishingPayloadSub.asObservable();

  private settingsPayloadSub= new BehaviorSubject<any>([]);
  settingsPayloadSubObs= this.automaticPublishingPayloadSub.asObservable();

  // Wait until all the payloads are empty (
  edited$ = combineLatest([
    this.publicationsService.currentPublicationPayload,
    this.datasetsService.currentDatasetPayload,
    this.fundingsService.currentFundingPayload,
    this.patchService.currentPatchItems,
    this.collaborationsService.currentCollaborationsPayload,
    this.highlightOpennessPayloadSubObs,
    this.automaticPublishingPayloadSubObs
  ]).pipe(
    map(([pubs, datasets, fundings, patches, collabs, highlightOpenness, automaticPublishing]) => !!(pubs.length || datasets.length || fundings.length || patches.length || collabs.length || highlightOpenness.length || automaticPublishing.length))
  );

  constructor(private appSettingsService: AppSettingsService,
              public profileService: ProfileService,
              public dialog: MatDialog,
              public patchService: PatchService,
              public collaborationsService: CollaborationsService,
              public publicationsService: PublicationsService,
              public datasetsService: DatasetsService,
              public fundingsService: FundingsService,
              private utilityService: UtilityService,
              private snackbarService: SnackbarService,
              private singleItemService: SingleItemService) {
    this.init();
  }

  private unsubscribe = new Subject();

  init() {  /*
     * Draft data is stored in session storage.
     * Set draft data to profile view if draft available.
     * Drafts are deleted with reset and publish methods
     */
    if (this.appSettingsService.isBrowser) {
      const draftPatchPayload = JSON.parse(
        sessionStorage.getItem(Constants.draftPatchPayload)
      );
      const draftPublicationPatchPayload = JSON.parse(
        sessionStorage.getItem(Constants.draftPublicationPatchPayload)
      );
      const draftDatasetPatchPayload = JSON.parse(
        sessionStorage.getItem(Constants.draftDatasetPatchPayload)
      );
      const draftCollaborationPatchPayload = JSON.parse(
        sessionStorage.getItem(Constants.draftCollaborationPatchPayload)
      );
      const draftFundingPatchPayload = JSON.parse(
        sessionStorage.getItem(Constants.draftFundingPatchPayload)
      );
      const draftHighlightOpennessPayload = JSON.parse(
        sessionStorage.getItem(Constants.draftHighlightOpenness)
      );
      const draftAutomaticPublishingPayload = JSON.parse(
        sessionStorage.getItem(Constants.draftAutomaticPublishing)
      );
      const draftProfileHidden = JSON.parse(
        sessionStorage.getItem(Constants.draftProfileHidden)
      );

      // Profile, publications, datasets, collaborations and fundings have separate draft data
      const draftItems = [
        { payload: draftPatchPayload,
          service: this.patchService },
        {
          payload: draftPublicationPatchPayload,
          service: this.publicationsService
        },
        {
          payload: draftDatasetPatchPayload,
          service: this.datasetsService
        },
        {
          payload: draftFundingPatchPayload,
          service: this.fundingsService
        },
        {
          payload: draftCollaborationPatchPayload,
          service: this.collaborationsService
        }
      ];

      // Set draft item into view if draft available in storage
      draftItems.forEach((item) => {
        if (item.payload && !this.profileService.profileInitialized) {
          item.service.addToPayload(item.payload);
          item.service.confirmPayload();
        }
      });

      // Openness highlight and automatic publishing states don't have a service for simplicity
      if (draftHighlightOpennessPayload) {
        this.highlightOpennessPayloadSub.next(draftHighlightOpennessPayload);
      }
      if (draftAutomaticPublishingPayload) {
        this.automaticPublishingPayloadSub.next(draftAutomaticPublishingPayload);
      }
      if (draftProfileHidden) {
        this.profileHiddenPayloadSub.next(draftProfileHidden);
      }


      //TODO: check if initial values are changed
    }

    this.profileService.profileInitialized = true;

    this.updatePerson();

    //this.fetchCollaborationChoices();
  }

  clearDraftAndLogout(){
    this.clearDraftData();
    this.profileService.logoutFromTool();
  }

  // Main method for getting draft data
  getDraftProfile() {
    let profileData = undefined;
    if (this.appSettingsService.isBrowser) {
      const draft = sessionStorage.getItem(Constants.draftProfile);

      // Display either draft profile from storage or profile from database
      if (draft) {
        profileData = JSON.parse(draft);
        this.profileService.setEditorProfileName(getName(profileData));
      }
    }
    return profileData;
  }

  getDraftHighlightOpennessState() {
    let draftHighlightOpenness = undefined;
    if (this.appSettingsService.isBrowser) {
      const draft = sessionStorage.getItem(Constants.draftHighlightOpenness);
      if (draft) {
        draftHighlightOpenness = JSON.parse(draft);
      }
    }
    return draftHighlightOpenness;
  }

  public getPublishingInProgressObservable() {
    return this.publishingInProgress$.asObservable();
  }

  updateFieldInDraft(fieldId: string, data: any) {
    if (fieldId && data) {
      sessionStorage.setItem(fieldId, JSON.stringify(data));
    }
  }

  clearDraftPayloadData() {
    const itemServices = [
      this.patchService,
      this.collaborationsService,
      this.publicationsService,
      this.datasetsService,
      this.fundingsService,
    ];

    itemServices.forEach((service) => {
      service.clearPayload();
      service.cancelConfirmedPayload();
    });
    //this.clearSessionStorageData();
    this.highlightOpennessPayloadSub.next([]);
    this.automaticPublishingPayloadSub.next([]);
  }

  clearSessionStorageData() {
    if (this.appSettingsService.isBrowser) {
      sessionStorage.removeItem(Constants.draftProfile);
      sessionStorage.removeItem(Constants.draftPatchPayload);
      sessionStorage.removeItem(Constants.draftPublicationPatchPayload);
      sessionStorage.removeItem(Constants.draftDatasetPatchPayload);
      sessionStorage.removeItem(Constants.draftFundingPatchPayload);
      sessionStorage.removeItem(Constants.draftCollaborationPatchPayload);
      sessionStorage.removeItem(Constants.draftHighlightOpenness);
      sessionStorage.removeItem(Constants.draftAutomaticPublishing);
    }
  }

  public setOrcidData(orcidProfile: any){
    this.orcidData = orcidProfile;
    this.orcid = orcidProfile.orcid;
    this.init();
  }

  /*
   * Add selected publications to profile
   */
  private handlePublicationsPromise() {
    return new Promise((resolve, reject) => {
      this.publicationsService
        .addPublications()
        .pipe(takeUntil(this.unsubscribe))
        .subscribe({
          next: (result) => {
            resolve(true);
          },
          error: (error) => {
            reject(error);
          },
        });
    });
  }

  /*
 * Patch items to backend
 */
  private patchItemsPromise() {
    const patchItems = this.patchService.confirmedPayLoad;
    return this.profileService.patchObjects(patchItems);
  }

  /*
   * Patch datasets to backend
   */
  private handleDatasetsPromise() {
    // return this.datasetsService.addDatasets();
    return lastValueFrom(this.datasetsService.addDatasets());
  }

  /*
   * Patch fundings to backend
   */
  private handleFundingsPromise() {
    return new Promise((resolve, reject) => {
      this.fundingsService
        .addFundings()
        .pipe(takeUntil(this.unsubscribe))
        .subscribe({
          next: (result) => {
            resolve(true);
          },
          error: (error) => {
            reject(error);
          },
        });
    });
  }

  /*
   * Patch cooperation choices to backend
   */
  private patchCooperationChoicesPromise() {
    return new Promise((resolve, reject) => {
      this.collaborationsService
        .patchCooperationChoices()
        .pipe(takeUntil(this.unsubscribe))
        .subscribe({
          next: (result) => {
            resolve(true);
          },
          error: (error) => {
            reject(error);
          },
        });
    });
  }

  /*
* Patch settings api states to backend
*/
  private patchSettingsApiPromise() {
    return new Promise((resolve, reject) => {
      this.profileService
        .patchSettingsDataStates([this.profileHiddenPayloadSub.getValue()[0],this.automaticPublishingPayloadSub.getValue()[0],this.highlightOpennessPayloadSub.getValue()[0]])
        .pipe(takeUntil(this.unsubscribe))
        .subscribe({
          next: (result) => {
            resolve(true);
            sessionStorage.removeItem(Constants.draftProfileHidden);
            sessionStorage.removeItem(Constants.draftAutomaticPublishing);
            sessionStorage.removeItem(Constants.draftHighlightOpenness);
            this.profileService.highlightOpennessInitialState$.next(this.highlightOpennessPayloadSub.getValue()[0]);
          },
          error: (error) => {
            reject(error);
          },
        });
    });
  }

  /*
* Patch settings api states to backend
*/
  patchAutomaticPublishingPromise(state: boolean) {
    return new Promise((resolve, reject) => {
      this.profileService
        .patchAutomaticPublishingState(state)
        .pipe(takeUntil(this.unsubscribe))
        .subscribe({
          next: (result) => {
            resolve(true);
            sessionStorage.removeItem(Constants.draftAutomaticPublishing);
          },
          error: (error) => {
            reject(error);
          },
        });
    });
  }

  updatePerson() {
    const id = this.orcid;
    if (this.orcid) {
      const source = this.singleItemService.getSinglePerson(id);

      source.subscribe({
          next: (search) => {
            const person = search.persons[0] as Person;

            if (person != null) {
              this.person$.next(person);
            }
          },
          error: (error) => {
            console.error("Error in updating person", error);
          }
        }
      );

      return source;
    }
  }

  /*
   * The public profile can't be found from the portal right after the first publishing, because the portal data
   * updates with a delay of a few minutes. Poll until it is found, so that the link to it can be activated.
   * Nothing is polled when the person is already known, e.g. when the profile has been published before.
   */
  private async pollPersonIsAvailable() {
    if (this.person$.value || this.pollingPerson || !this.orcid) {
      return;
    }
    this.pollingPerson = true;
    const delays = [1000, 3000, 5000, 8000, 13000, 21000];
    try {
      for (const delay of delays) {
        await lastValueFrom(timer(delay));
        try {
          const search = await firstValueFrom(this.singleItemService.getSinglePerson(this.orcid));
          const person = search?.persons?.[0] as Person;
          if (person != null) {
            this.person$.next(person);
            return;
          }
        } catch (error) {
          // Failed request is not final, try again on the next round
          console.error('Error polling person', error);
        }
      }
    } finally {
      this.pollingPerson = false;
    }
  }

  private async setProfileVisible() {
    await this.profileService.showProfile();
  }

  async republish() {
    try {
      await this.setProfileVisible();
      await this.pollProfileExists();
      this.snackbarService.showPatchMessage('success');
    } catch (error) {
      console.error(`Error in data patching`, error);
    }
  }

  private async pollProfileExists() {
    let response;
    const delays = [2000, 2000, 2000, 2000, 2000, 2000, 5000, 20000];

    for (const delay of delays) {
      await lastValueFrom(timer(delay));

      response = await lastValueFrom(this.updatePerson());

      if (response != null && response?.persons?.length > 0) {
        this.publishingInProgress$.next(false);
        return; }
    }
  }

  /*
   * Back end save has some delay. Poll profile data until its 'updated' timestamp differs from the
   * one before publishing, then set it as the current data and refresh the view.
   */
  private async pollProfileDataIsUpdated() {
    const lastUpdated = this.profileService.latestDataTimestamp;
    const delays = [100, 500, 1000, 1500, 2000, 3000, 5000, 5000, 8000, 10000];
    let latestValue;

    for (const delay of delays) {
      await lastValueFrom(timer(delay));

      try {
        const value = await this.profileService.fetchProfileDataFromBackend();
        if (value) {
          latestValue = value;
          if (this.isTimestampNewer(this.profileService.latestDataTimestamp, lastUpdated)) {
            break;
          }
        }
      } catch (error) {
        // Failed request is not final, try again on the next round
        console.error('Error polling profile data', error);
      }
    }

    // Use the latest data even if the timestamp didn't change, so the view isn't left with stale or empty data
    if (latestValue) {
      this.profileService.setCurrentProfileData(cloneDeep(latestValue.profileData));
      // Notify profile component to show the updated data
      this.dataHasBeenReset.next(true);
    } else {
      // Nothing was received, force the next view load to fetch data from back end
      this.profileService.clearCurrentProfileData();
    }
    this.publishingInProgress$.next(false);
    this.snackbarService.showPatchMessage('success');
  }

  private isTimestampNewer(current: string, previous: string): boolean {
    if (!previous) {
      return !!current;
    }
    const currentTime = Date.parse(current);
    const previousTime = Date.parse(previous);
    if (isNaN(currentTime) || isNaN(previousTime)) {
      return current !== previous;
    }
    return currentTime > previousTime;
  }

  public addToHighlightOpennessPayload(value: boolean){
    sessionStorage.setItem(Constants.draftHighlightOpenness, JSON.stringify([value]));
    if (value !== this.profileService.getHighlightOpennessInitialStateValue()) {
      this.highlightOpennessPayloadSub.next([value]);
    } else {
      this.highlightOpennessPayloadSub.next([]);
    }
  }

  public addToAutomaticPublishingPayload(value: boolean){
    sessionStorage.setItem(Constants.draftAutomaticPublishing, JSON.stringify([value]));
    if (value !== this.profileService.getAutomaticPublishingInitialStateValue()) {
      this.automaticPublishingPayloadSub.next([value]);
    } else {
      this.automaticPublishingPayloadSub.next([]);
    }
  }

  async publish() {
    this.publishingInProgress$.next(true);
    const promises = [];

    // Use of handler property as function prevents handler method firing when iterating
    const promiseHandlers: {handler: () => Promise<any>, payload: any}[] = [
      {
        handler: () => this.handlePublicationsPromise(),
        payload: this.publicationsService.confirmedPayload,
      },
      {
        handler: () => this.handleDatasetsPromise(),
        payload: this.datasetsService.confirmedPayload,
      },
      {
        handler: () => this.handleFundingsPromise(),
        payload: this.fundingsService.confirmedPayload,
      },
      {
        handler: () => this.patchItemsPromise(),
        payload: this.patchService.confirmedPayLoad,
      },
      {
        handler: () => this.patchCooperationChoicesPromise(),
        payload: this.collaborationsService.confirmedPayload,
      },
      {
        handler: () => this.patchSettingsApiPromise(),
        payload:[1],
      },
    ];

    // Prevent empty payload API requests
    for (const item of promiseHandlers) {
      if (item.payload.length > 0) {
        promises.push(item.handler());
      }
    }

    // Enable hide profile button in account settings section, if it has been disabled
    sessionStorage.removeItem('profileHidden');

    try {
      const response = await Promise.all(promises);
      if (response.includes(false)) {
        this.snackbarService.showPatchMessage('error');
      } else {
        // Keep showing the published draft until the updated data has arrived from back end.
        const publishedDraft = this.getDraftProfile();
        if (publishedDraft) {
          this.profileService.setCurrentProfileData(cloneDeep(publishedDraft));
        }
        this.clearDraftData();
        this.updatePerson();
        await this.setProfileVisible();
        this.publishedInSession$.next(true);
        // Not awaited, the publishing doesn't wait for the portal
        void this.pollPersonIsAvailable();
        this.publishingInProgress$.next(false);
        // Show success snackbar and update profile data, when data has been updated in back end
        await this.pollProfileDataIsUpdated();
      }
    } catch (error) {
      this.snackbarService.showPatchMessage('error');
      console.error(`Error in data patching`, error);
    }
    //console.log('set draft profile data as current', this.draftProfileData);
    //this.profileService.setCurrentProfileData(this.getDraftProfile());
  }

  /*
 * Clear draft data from storage and service.
 */
  clearDraftData() {
    this.clearDraftPayloadData();
    this.clearSessionStorageData();
    this.profileService.fetchProfileVisibilityAndSettings();

    // Notify profile component to refresh view
    this.dataHasBeenReset.next(true);
    //TODO: this.collaborationComponentRef?.resetInitialValue();
    //TODO: Call refresh in profile?
  }

}
