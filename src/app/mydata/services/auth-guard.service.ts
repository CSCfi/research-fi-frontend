//  This file is part of the research.fi API service
//
//  Copyright 2019 Ministry of Education and Culture, Finland
//
//  :author: CSC - IT Center for Science Ltd., Espoo Finland servicedesk@csc.fi
//  :license: MIT

import { Inject, Injectable, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { ActivatedRouteSnapshot, RouterStateSnapshot, Router } from '@angular/router';
import { of, Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { OidcSecurityService } from 'angular-auth-oidc-client';
import { AuthReadyService } from './auth-ready.service';

// Remove in production
import { AppSettingsService } from '@shared/services/app-settings.service';

// Session storage key for the page the user wanted before being sent to login; read in AppComponent
export const RETURN_URL_KEY = 'mydataReturnUrl';

// https://github.com/damienbod/angular-auth-oidc-client/blob/main/docs/guards.md
@Injectable({
  providedIn: 'root'
})
export class AuthGuard  {
  constructor(
    private readonly oidcSecurityService: OidcSecurityService,
    private authReadyService: AuthReadyService,
    private router: Router,
    private appSettingsService: AppSettingsService,
    @Inject(PLATFORM_ID) private platformId: object
  ) {}

  canActivate(
    route: ActivatedRouteSnapshot,
    state: RouterStateSnapshot
  ): Observable<boolean> {
    // if (this.appSettingsService.myDataSettings.develop) return of(true);
    const handleUnauthorized = () => {
      // The authentication state exists only in the browser, so the server can't tell if the user is logged in.
      // Registration is rendered on the server as it is, the page does nothing there. A page that is left unrendered
      // would not get the server configuration (transfer state), and a redirect here would send every page load,
      // e.g. the return from ORCID, to the start page. The browser runs the guard again when the page has loaded.
      if (!isPlatformBrowser(this.platformId) && route.routeConfig?.path === 'service-deployment') {
        return true;
      }

      // Partner links carry login=1 to skip the start page and go straight to login.
      // Browser only: authorize() and sessionStorage are not available during SSR.
      if (route.queryParams.login === '1' && isPlatformBrowser(this.platformId)) {
        // Strip the flag so it is not kept in the URL after login
        const tree = this.router.parseUrl(state.url);
        delete tree.queryParams.login;
        // authorize() leaves the app, so the target is stored for AppComponent to restore after login
        sessionStorage.setItem(RETURN_URL_KEY, this.router.serializeUrl(tree));
        this.oidcSecurityService.authorize();
        return false;
      }

      // No flag: send the user to the start page that explains the service
      this.router.navigate(['/mydata']);
      return false;
    };

    // Wait for the session to be restored from storage, otherwise a page reload looks like a logged out user.
    // After that the current state is read, so the end of the session is noticed
    return this.authReadyService.isAuthenticated().pipe(
      map((isAuthenticated) => {

        // Authentication is required everywhere in MyData, also in registration. It starts from Suomi.fi login
        if (!isAuthenticated) {
          return handleUnauthorized();
        }

        return true;
      })
    );
  }
}
