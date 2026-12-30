//  This file is part of the research.fi API service
//
//  Copyright 2019 Ministry of Education and Culture, Finland
//
//  :author: CSC - IT Center for Science Ltd., Espoo Finland servicedesk@csc.fi
//  :license: MIT

// Most text fields of the dataset index are nested, so each nested path needs a query of its own

const actorPaths = ['datasetCreator', 'datasetHasParticipant'];

const personFields = (path: string) => [`${path}.actorIsPerson.personName`];

const organizationFields = (path: string) =>
  ['actorIsOrganization', 'actorIsPerson.actorsOrganization']
    .flatMap((actor) => [`${path}.${actor}`, `${path}.${actor}.parentOrganization`])
    .flatMap((organization) => ['fi', 'en', 'sv'].map((language) => `${organization}.organizationName.${language}`));

const title = { path: 'datasetTitle', fields: ['datasetTitle.descriptiveContent^2'] };
const description = { path: 'datasetDescription', fields: ['datasetDescription.descriptiveContent'] };
const fieldOfScience = { path: 'fieldOfScience', fields: ['fi', 'en', 'sv'].map((x) => `fieldOfScience.codeLabel.${x}`) };
const keywords = { path: 'keywords', fields: ['keywords.keywordContent'] };
const actors = actorPaths.map((path) => ({ path, fields: [...organizationFields(path), ...personFields(path)] }));

function groups(target: string) {
  switch (target) {
    case 'title':
      return [title];
    case 'keywords':
      return [keywords];
    case 'name':
      return [{ path: 'datasetCreator', fields: [...personFields('datasetCreator'), ...organizationFields('datasetCreator')] }];
    case 'organization':
      return actorPaths.map((path) => ({ path, fields: organizationFields(path) }));
    default:
      // No target, or a target that datasets don't have
      return target ? [] : [title, description, fieldOfScience, keywords, ...actors];
  }
}

export function datasetNestedQueries(term: string, target?: string) {
  return groups(target).flatMap(({ path, fields }) =>
    // phrase_prefix matches a partly typed word, cross_fields matches words from several fields
    ['phrase_prefix', 'cross_fields'].map((type) => ({
      nested: {
        path,
        query: { multi_match: { query: term, type, fields, operator: 'AND', lenient: 'true' } },
      },
    }))
  );
}

// Sorts by the title in the given language. Datasets without one are sorted last, by their other titles
export function datasetTitleSort(order: string, language: string) {
  const titleSort = (filter?: object) => ({
    'datasetTitle.descriptiveContent.keyword': {
      order,
      mode: 'min',
      nested: { path: 'datasetTitle', ...(filter ? { filter } : {}) },
    },
  });
  return [titleSort({ term: { 'datasetTitle.language': language.toLowerCase() } }), titleSort()];
}
