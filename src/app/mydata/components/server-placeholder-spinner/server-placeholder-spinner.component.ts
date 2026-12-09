//  This file is part of the research.fi API service
//
//  Copyright 2026 Ministry of Education and Culture, Finland
//
//  :author: CSC - IT Center for Science Ltd., Espoo Finland servicedesk@csc.fi
//  :license: MIT

import { Component } from '@angular/core';
import { MatProgressSpinner } from '@angular/material/progress-spinner';
import { BannerDividerComponent } from '@shared/components/banner-divider/banner-divider.component';

/*
 * Rendered on the server instead of the pages that need the user to be logged in. The authentication exists only
 * in the browser, so the server can't render those pages. A redirect to the start page would show it for a moment
 * when the page is reloaded, and in some setups it would send the reload to the start page for good.
 * The browser runs the real route, and its guard, when the page has loaded.
 */
@Component({
  selector: 'app-server-placeholder-spinner',
  imports: [MatProgressSpinner, BannerDividerComponent],
  template: `
    <app-banner-divider></app-banner-divider>
    <main id="main-content" class="py-5">
      <mat-spinner class="mx-auto" [diameter]="80" i18n-aria-label="@@loading" aria-label="Ladataan"></mat-spinner>
    </main>
  `,
})
export class ServerPlaceholderSpinnerComponent {}
