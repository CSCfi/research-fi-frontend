//  This file is part of the research.fi API service
//
//  Copyright 2026 Ministry of Education and Culture, Finland
//
//  :author: CSC - IT Center for Science Ltd., Espoo Finland servicedesk@csc.fi
//  :license: MIT

import { Inject, Injectable, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Observable, of } from 'rxjs';
import { catchError, map, shareReplay, switchMap, take } from 'rxjs/operators';
import { OidcSecurityService } from 'angular-auth-oidc-client';

/*
  Runs checkAuth() only once and shares the result. checkAuth() restores the session from storage,
  so anything that reads the authentication state (e.g. AuthGuard) has to wait for it after a page load.
  Calling checkAuth() several times could process the login callback more than once.

  The shared result is the state when the session was restored. Use isAuthenticated() to find out
  the current state, so that the end of the session (e.g. failed token renewal) is noticed.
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

  // Waits until the session has been restored, then reads the current state
  isAuthenticated(): Observable<boolean> {
    return this.checkAuth().pipe(
      switchMap(() => this.oidcSecurityService.isAuthenticated()),
      take(1)
    );
  }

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
    // checkAuth() needs to reach the identity provider. If it fails, the user is treated as not authenticated instead
    // of failing the navigation. The error is handled here, after the shared observable: the shared observable resets
    // after an error, so the next call tries again
    return this.checkAuth$.pipe(
      catchError((error) => {
        console.error('Checking the authentication failed', error);
        return of({ isAuthenticated: false });
      })
    );
  }
}
