//  This file is part of the research.fi API service
//
//  Copyright 2019 Ministry of Education and Culture, Finland
//
//  :author: CSC - IT Center for Science Ltd., Espoo Finland servicedesk@csc.fi
//  :license: MIT

import { Inject, Injectable, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Observable } from 'rxjs';
import { map, shareReplay } from 'rxjs/operators';
import { OidcSecurityService } from 'angular-auth-oidc-client';

/*
  Runs checkAuth() only once and shares the result. checkAuth() restores the session from storage,
  so anything that reads the authentication state (e.g. AuthGuard) has to wait for it after a page load.
  Calling checkAuth() several times could process the login callback more than once.
*/
@Injectable({
  providedIn: 'root'
})
export class AuthReadyService {
  private checkAuth$: Observable<{ isAuthenticated: boolean }>;

  constructor(
    private readonly oidcSecurityService: OidcSecurityService,
    @Inject(PLATFORM_ID) private platformId: object
  ) {}

  checkAuth(): Observable<{ isAuthenticated: boolean }> {
    if (!this.checkAuth$) {
      // checkAuth() relies on browser storage, so on the server use the plain state
      this.checkAuth$ = isPlatformBrowser(this.platformId)
        ? this.oidcSecurityService.checkAuth().pipe(shareReplay(1))
        : this.oidcSecurityService.isAuthenticated().pipe(
          map((isAuthenticated) => ({ isAuthenticated })),
          shareReplay(1)
        );
    }
    return this.checkAuth$;
  }
}
