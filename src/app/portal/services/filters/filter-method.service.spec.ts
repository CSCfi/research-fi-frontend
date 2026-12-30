//  This file is part of the research.fi API service
//
//  Copyright 2019 Ministry of Education and Culture, Finland
//
//  :author: CSC - IT Center for Science Ltd., Espoo Finland servicedesk@csc.fi
//  :license: MIT

import { TestBed } from '@angular/core/testing';

import { FilterMethodService } from './filter-method.service';
import AggResponse from '../../../../testdata/aggfundingresponse.json';
import InfraAggResponse from 'src/testdata/agginfrastructureresponse.json';

describe('FilterMethodService', () => {
  let service: FilterMethodService;
  const data = AggResponse.aggregations.field.fields.buckets;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(FilterMethodService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should map minor fields to majors', () => {
    const res = service.separateMinor(data);
    expect(res.length === 7).toBeTruthy();
  });

  it('should map organizations', () => {
    const res = service.mapOrganizations(InfraAggResponse.aggregations.organization);
    expect(res.some((sector: { subData: any[]; }) => sector.subData)).toBeTruthy();
  });
});
