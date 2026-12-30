//  This file is part of the research.fi API service
//
//  Copyright 2019 Ministry of Education and Culture, Finland
//
//  :author: CSC - IT Center for Science Ltd., Espoo Finland servicedesk@csc.fi
//  :license: MIT

export const DATASET_INDEX = 'dataset2';

// The app uses 'dataset' as its internal key. Use this wherever the key is sent to Elasticsearch as an index name
export function esIndexName(index: string): string {
  return index === 'dataset' ? DATASET_INDEX : index;
}
