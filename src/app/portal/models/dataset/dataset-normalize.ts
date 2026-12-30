//  This file is part of the research.fi API service
//
//  Copyright 2019 Ministry of Education and Culture, Finland
//
//  :author: CSC - IT Center for Science Ltd., Espoo Finland servicedesk@csc.fi
//  :license: MIT

import { DatasetRelations } from '@portal/constants/dataset-constants';

/*
 * Converts a document of the dataset index to the structure that DatasetAdapter reads.
 * The datasets embedded in person documents and profiles still have that structure, so they are returned as they are.
 */
export function normalizeDataset(item: any): any {
  if (!item?.datasetKeyIdentifier) {
    return item;
  }

  return {
    ...item,
    identifier: item.datasetKeyIdentifier,
    ...byLanguage('name', item.datasetTitle),
    ...byLanguage('description', item.datasetDescription),
    keywords: item.keywords?.map((x) => ({ keyword: x.keywordContent })),
    subjectHeading: item.themes?.map((x) => ({ keyword: x.keywordContent, language: x.keywordLanguage?.toUpperCase() })),
    fieldsOfScience: item.fieldOfScience?.map((x) => ({ fieldIdScience: x.codeValue, ...labels('name', x.codeLabel, 'Science') })),
    languages: item.datasetLanguage?.map((x) => ({ languageCode: x.codeValue, ...labels('languageName', x.codeLabel) })),
    accessType: item.accessType?.codeValue,
    ...licenseNames(item.license),
    dataCatalog: toDataCatalogs(item.dataCatalog),
    preferredIdentifiers: item.datasetIsIdentifiedBy,
    datasetRelation: toRelations(item.datasetRelation),
    datasetVersionSet: toVersions(item),
    // The index no longer has the link. All datasets in it come from Fairdata
    fairdataUrl: `https://etsin.fairdata.fi/dataset/${item.datasetKeyIdentifier}`,
    creatorsText: creatorsText(item.datasetCreator),
    actor: [...(item.datasetCreator ?? []), ...(item.datasetHasParticipant ?? [])].map(toActor),
  };
}

const suffixes = ['Fi', 'En', 'Sv', 'Und'];

// { fi: 'a', en: 'b' } => { nameFi: 'a', nameEn: 'b', ... }
function labels(prefix: string, label: any, postfix = '', empty = ''): Record<string, string> {
  return suffixes.reduce((res, suffix) => ({ ...res, [prefix + suffix + postfix]: label?.[suffix.toLowerCase()]?.trim() || empty }), {});
}

// [{ language: 'fi', descriptiveContent: 'a' }] => { nameFi: 'a', ... }
function byLanguage(prefix: string, contents: any[]): Record<string, string> {
  const label = (contents ?? []).reduce((res, x) => ({ ...res, [x.language?.toLowerCase() || 'und']: x.descriptiveContent }), {});
  const known = suffixes.map((suffix) => suffix.toLowerCase());
  label.und = label.und ?? contents?.find((x) => !known.includes(x.language?.toLowerCase()))?.descriptiveContent;
  return labels(prefix, label);
}

function licenseNames(licenses: any[]): Record<string, string> {
  const join = (language: string) =>
    (licenses ?? []).map((x) => x.codeLabel?.[language] || x.codeLabel?.en || x.codeValue).join(', ');
  return { licenseNameFi: join('fi'), licenseNameEn: join('en'), licenseNameSv: join('sv') };
}

// The catalog has only one title, in one language
function toDataCatalogs(catalog: any): any[] | undefined {
  if (!catalog) {
    return undefined;
  }
  const title = catalog.datacatalogTitle?.descriptiveContent;
  return [{ identifier: catalog.datacatalogPersistentIdentifier?.pidContent, nameFi: title, nameEn: title, nameSv: title }];
}

function toRelations(relations: any[]): any[] | undefined {
  const uriIds = { next: 'hasNextVersion', previous: 'adms#previous' };

  return relations
    ?.filter((relation) => relation.relatedDataset?.datasetKeyIdentifier)
    .map(({ relationType, relatedDataset }) => ({
      relationType: DatasetRelations.find((x) => x.id === (uriIds[relationType?.codeValue] ?? relationType?.codeValue))?.uri,
      ...byLanguage('name', relatedDataset.datasetTitle),
      relationIdentifier: relatedDataset.datasetKeyIdentifier,
      pidContent: relatedDataset.datasetIsIdentifiedBy?.[0]?.pidContent,
      canBeLinked: 1,
    }));
}

// The index lists only the other versions. The number of this version is the one missing from the sequence
function toVersions(item: any): any[] | undefined {
  const others = item.otherVersionOfDataset ?? [];
  if (others.length === 0) {
    return undefined;
  }
  const numbers = others.map((x) => Number(x.versionNumber));
  let ownNumber = 1;
  while (numbers.includes(ownNumber)) {
    ownNumber++;
  }
  return [
    { versionNumber: ownNumber, versionIdentifier: item.datasetKeyIdentifier },
    ...others.map((x) => ({ versionNumber: Number(x.versionNumber), versionIdentifier: x.datasetKeyIdentifier })),
  ];
}

function creatorsText(creators: any[]): string {
  const names = (creators ?? []).map((creator) => {
    const organization = creator.actorIsOrganization?.organizationName;
    return creator.actorIsPerson?.personName
      ?? (organization?.fi || organization?.en || organization?.sv || organization?.und);
  });
  return [...new Set(names.filter((name) => name))].map((name: string) => name.trim()).join(', ');
}

// An actor is a person or an organization. The organization it belongs to is the parent, if it has one
function toActor(actor: any): any {
  const person = actor.actorIsPerson;
  const own = person ? person.actorsOrganization : actor.actorIsOrganization;
  const organization = own?.parentOrganization ?? own;
  const unit = own?.parentOrganization ? own : undefined;

  return {
    ...labels('actorRoleName', actor.actorRole?.codeLabel),
    sector: [{
      organization: [{
        organizationId: organization?.organizationKeyIdentifier ?? ' ',
        ...labels('OrganizationName', organization?.organizationName, '', ' '),
        organizationUnit: [{
          OrgUnitId: unit ? unit.organizationKeyIdentifier ?? '' : '-1',
          ...labels('organizationUnitName', unit?.organizationName, '', ' '),
          person: person ? [{ authorFullName: person.personName, Orcid: person.personORCID }] : undefined,
        }],
      }],
    }],
  };
}
