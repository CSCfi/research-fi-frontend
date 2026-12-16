//  This file is part of the research.fi API service
//
//  Copyright 2026 Ministry of Education and Culture, Finland
//
//  :author: CSC - IT Center for Science Ltd., Espoo Finland servicedesk@csc.fi
//  :license: MIT

import { Inject, Injectable, PLATFORM_ID, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

const TERMS_APPROVED_KEY = 'mydataTermsApproved';

/*
 * Approval of the terms of use and the privacy policy in the registration. It is kept for the session, because the
 * ORCID login leaves the page before the profile is created. Session storage exists only in the browser.
 */
@Injectable({
  providedIn: 'root',
})
export class TermsApprovalService {
  // True when both the terms of use and the privacy policy are approved
  readonly approved = signal(false);

  constructor(@Inject(PLATFORM_ID) private platformId: object) {
    this.approved.set(this.readStoredApproval());
  }

  setApproved(approved: boolean) {
    this.approved.set(approved);
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }
    try {
      approved ? sessionStorage.setItem(TERMS_APPROVED_KEY, '1') : sessionStorage.removeItem(TERMS_APPROVED_KEY);
    } catch {
      // Storage is blocked, the approval is then valid only until the page is left
    }
  }

  private readStoredApproval(): boolean {
    if (!isPlatformBrowser(this.platformId)) {
      return false;
    }
    try {
      return sessionStorage.getItem(TERMS_APPROVED_KEY) === '1';
    } catch {
      // Storage is blocked
      return false;
    }
  }
}
