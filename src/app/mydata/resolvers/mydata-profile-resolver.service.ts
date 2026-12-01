//  This file is part of the research.fi API service
//
//  Copyright 2019 Ministry of Education and Culture, Finland
//
//  :author: CSC - IT Center for Science Ltd., Espoo Finland servicedesk@csc.fi
//  :license: MIT

import { Inject, Injectable, isDevMode, OnDestroy, PLATFORM_ID } from '@angular/core';
import { isPlatformServer } from '@angular/common';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot } from '@angular/router';
import { ProfileService } from '@mydata/services/profile.service';
import { Subject, takeUntil } from 'rxjs';
import { getName } from '@mydata/utils';
import { cloneDeep } from 'lodash-es';

@Injectable({
  providedIn: 'root'
})
export class MyDataProfileResolverService implements OnDestroy {
  unsubscribeOnDestroy = new Subject();

  constructor(
    private profileService: ProfileService,
    private router: Router,
    @Inject(PLATFORM_ID) private platformId: object
  ) {
  }

  async resolve(route: ActivatedRouteSnapshot, state: RouterStateSnapshot) {
    // Development only: there is no session on the dev server, see AuthGuard
    if (isDevMode() && isPlatformServer(this.platformId)) {
      return { name: '', profileData: [] };
    }


    // await this.profileService.getProfileData().then((value) => {});

    /*
     * Get MyData profile data before rendering route.
     * Data is stored in profile service.
     */
    const storedProfileData = this.profileService.currentProfileData;

    if (!storedProfileData) {
      return new Promise((resolve) => {
        this.profileService
          .fetchProfileDataFromBackend()
          .then(
            (value) => {
              if (value) {
                this.profileService.setCurrentProfileData(
                  cloneDeep(value.profileData)
                );
                resolve({
                  name: getName(value.profileData),
                  profileData: value.profileData
                });
                this.profileService.setEditorProfileName(getName(value.profileData));
              }
            },
            (err) => {
              console.error('error in fetching profile data', err);
              if (err?.error?.reason === 'profile not found') {
                this.router.navigate(['/mydata/service-deployment'], {
                  queryParams: { step: 4 }
                });
              }
            });
      });
    } else {
      return {
        name: getName(storedProfileData),
        profileData: cloneDeep(storedProfileData)
      };
    }
  }

  ngOnDestroy(): void {
    this.unsubscribeOnDestroy.next(null);
    this.unsubscribeOnDestroy.complete();
  }
}
