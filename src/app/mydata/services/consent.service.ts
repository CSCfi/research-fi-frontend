//  This file is part of the research.fi API service
//
//  Copyright 2019 Ministry of Education and Culture, Finland
//
//  :author: CSC - IT Center for Science Ltd., Espoo Finland servicedesk@csc.fi
//  :license: MIT

import { HttpClient, HttpErrorResponse, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AppConfigService } from '@shared/services/app-config-service.service';
import { ProfileService } from '@mydata/services/profile.service';
import { ConsentFailureReason, ConsentResponse, ConsentTarget } from '@mydata/models/consent.model';

/*
 * ConsentService implements the consent management endpoints of the profile API.
 * Endpoints are described in src/app/consent-management/consent-api-frontend-guide.md
 *
 * Application-level failures are returned from the API with HTTP 200 and the result in success and reason.
 * In these cases the returned promise is rejected with an HttpErrorResponse that has the reason in
 * error.reason (see ConsentFailureReason), so the calling component can decide how to handle each case.
 * Authentication and framework-level failures reject with the original HttpErrorResponse.
 */
@Injectable({
  providedIn: 'root',
})
export class ConsentService {
  constructor(
    private http: HttpClient,
    private appConfigService: AppConfigService,
    private profileService: ProfileService
  ) {}

  private get apiUrl(): string {
    // Read when needed, because the url comes from the server transfer state
    return this.appConfigService.profileApiUrl + '/consent';
  }

  /*
   * Same authentication scheme as other profile editor endpoints. ProfileService sets the bearer token
   * into its http options.
   */
  private async getHttpOptions(): Promise<{ headers: HttpHeaders }> {
    await this.profileService.updateToken();
    return this.profileService.httpOptions;
  }

  // Resolve with the response, if the operation succeeded. Otherwise reject with the reason of the failure
  private handleResponse<T>(response: ConsentResponse<T>): ConsentResponse<T> {
    if (response?.success === true) {
      return response;
    }
    throw new HttpErrorResponse({
      error: {
        reason: (response?.reason || 'unknown') as ConsentFailureReason | 'unknown',
      },
    });
  }

  private rejectInvalidRequest(): Promise<never> {
    return Promise.reject(
      new HttpErrorResponse({
        error: { reason: 'invalid request data' satisfies ConsentFailureReason },
      })
    );
  }

  /*
   * List consent targets (controller organizations with a ROR identifier). The catalogue is returned also
   * when the caller doesn't have a profile yet, in that case no consent is associated with the targets.
   * Optional rorId is the bare ROR identifier, not a ROR url. Matching ignores surrounding whitespace and
   * letter case.
   */
  async getTargets(rorId?: string): Promise<ConsentTarget[]> {
    const httpOptions = await this.getHttpOptions();
    let params = new HttpParams();
    // Query parameter should be the identifier itself, so a possible url prefix is removed
    const ror = rorId?.trim().replace(/^https?:\/\/ror\.org\//i, '');
    if (ror) {
      params = params.set('rorId', ror);
    }
    const response = await firstValueFrom(
      this.http.get<ConsentResponse<ConsentTarget[]>>(this.apiUrl + '/targets', { headers: httpOptions.headers, params })
    );
    return this.handleResponse(response).data ?? [];
  }

  /*
   * List the consent history of the caller: active and inactive (withdrawn and expired) consent records.
   * One item is one consent record, not one organization. An organization can appear several times and a
   * record has no id of its own. consent.consentActive is the stored status and consent.consentWithdrawnDate
   * is set for withdrawn records, see isConsentActive in consent.model.ts. An empty list means that the
   * caller has a profile but no consents. A caller without a profile is rejected with the reason
   * 'profile not found', which must not be handled as an empty list.
   */
  async getConsents(): Promise<ConsentTarget[]> {
    const httpOptions = await this.getHttpOptions();
    const response = await firstValueFrom(
      this.http.get<ConsentResponse<ConsentTarget[]>>(this.apiUrl, httpOptions)
    );
    return this.handleResponse(response).data ?? [];
  }

  /*
   * Grant consent for the controller organization of a target. Possible failure reasons are
   * 'profile not found', 'invalid request data', 'consent target not found' and 'consent already exists'.
   * Refresh the target or consent list after success to get the granted and expiry dates.
   */
  async grantConsent(orgNodeId: number): Promise<ConsentResponse> {
    if (!Number.isInteger(orgNodeId) || orgNodeId <= 0) {
      return this.rejectInvalidRequest();
    }
    const httpOptions = await this.getHttpOptions();
    const response = await firstValueFrom(
      this.http.post<ConsentResponse>(this.apiUrl, { orgNodeId }, httpOptions)
    );
    return this.handleResponse(response);
  }

  /*
   * Withdraw the caller's active consent for a controller organization. Possible failure reasons are
   * 'profile not found', 'invalid request data' and 'consent not found'. The consent history is kept.
   */
  async withdrawConsent(orgNodeId: number): Promise<ConsentResponse> {
    if (!Number.isInteger(orgNodeId) || orgNodeId <= 0) {
      return this.rejectInvalidRequest();
    }
    const httpOptions = await this.getHttpOptions();
    const response = await firstValueFrom(
      this.http.delete<ConsentResponse>(`${this.apiUrl}/${orgNodeId}`, httpOptions)
    );
    return this.handleResponse(response);
  }
}
