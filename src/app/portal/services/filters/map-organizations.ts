//  This file is part of the research.fi API service
//
//  Copyright 2019 Ministry of Education and Culture, Finland
//
//  :author: CSC - IT Center for Science Ltd., Espoo Finland servicedesk@csc.fi
//  :license: MIT

// Organizations grouped by sector, used by the infrastructure and dataset filters. Does not change the given data
export function mapOrganizations(data: any): any[] {
  const sectors = (data.sector?.buckets ?? []).map((sector) => {
    // Name variants of the same organization share an id, merge them into one entry
    const organizations = new Map<string, any>();
    sector.organizations.buckets.forEach((bucket) => {
      const key = bucket.organizationId.buckets.at(-1)?.key?.toString();
      const existing = organizations.get(key);
      if (existing) {
        existing.doc_count += bucket.doc_count;
      } else {
        organizations.set(key, { ...bucket, label: bucket.key, key });
      }
    });

    return { ...sector, id: sector.sectorId.buckets[0].key, subData: [...organizations.values()] };
  });

  // Sort by sector id
  return sectors.sort((a, b) => parseInt(a.id, 10) - parseInt(b.id, 10));
}
