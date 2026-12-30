//  This file is part of the research.fi API service
//
//  Copyright 2019 Ministry of Education and Culture, Finland
//
//  :author: CSC - IT Center for Science Ltd., Espoo Finland servicedesk@csc.fi
//  :license: MIT

import { Injectable } from '@angular/core';
import { StaticDataService } from '../static-data.service';

@Injectable({
  providedIn: 'root',
})
export class FilterMethodService {
  combined: any[];

  constructor(private staticDataService: StaticDataService) {}

  // Map minor fields of science to arrays by major
  separateMinor(source) {
    let mapped: any;
    const subFieldsMerged = [];
    this.combined = [];

    // Merge nested subfields of science
    if (source && source.length > 0) {
      source.forEach(item => {
        item.fieldId.buckets.forEach(fieldId => {
          subFieldsMerged.push({
            key: fieldId?.key.toString() || -1,
            label: item.key,
            // Invalid response if key is 0
            id: fieldId?.key || -1,
            doc_count: fieldId?.key
              // Separate logic for publications and datasets
              ? fieldId?.doc_count
              : -1,
          });
        });
      });
    }
    // Loop through major fields & push all instances as separate arrays
    this.staticDataService.majorFieldsOfScience.forEach((item) => {
        const i = item.id;
        if (subFieldsMerged) {
          this.combined.push(
            subFieldsMerged
              .filter((obj) => {
                return obj.id.toString().charAt(0).includes(String(i))
              })
              .filter((x) => x.doc_count > 0)
          );
        }
      }
    );
    return this.combined;
  }

  // Organizations grouped by sector, used by the infrastructure and dataset filters
  mapOrganizations(data) {
    data.buckets = data.sector ? data.sector.buckets : [];
    data.buckets.forEach((item) => {
      item.id = item.sectorId.buckets[0].key;
      item.subData = item.organizations.buckets;
      item.subData.map((subItem) => {
        subItem.label = subItem.key;
        subItem.key = subItem.organizationId.buckets.pop()?.key?.toString();
        // subItem.doc_count = subItem.filtered.filterCount.doc_count;
      });
      // Name variants of the same organization share an id, merge them into one entry
      const merged = new Map();
      item.subData.forEach((subItem) => {
        const existing = merged.get(subItem.key);
        if (existing) {
          existing.doc_count += subItem.doc_count;
        } else {
          merged.set(subItem.key, subItem);
        }
      });
      item.subData = [...merged.values()];
    });
    // Sort by sector id
    data.buckets.sort((a, b) => parseInt(a.id, 10) - parseInt(b.id, 10));

    return data.buckets;
  }
}
