//  This file is part of the research.fi API service
//
//  Copyright 2019 Ministry of Education and Culture, Finland
//
//  :author: CSC - IT Center for Science Ltd., Espoo Finland servicedesk@csc.fi
//  :license: MIT

import { mapOrganizations } from './map-organizations';
import AggResponse from 'src/testdata/agginfrastructureresponse.json';

describe('mapOrganizations', () => {
  it('should map organizations', () => {
    const res = mapOrganizations(AggResponse.aggregations.organization);
    expect(res.some((sector) => sector.subData)).toBeTruthy();
  });
});
