import { Injectable } from '@angular/core';
import { cloneDeep } from 'lodash-es';
import { FilterConfigType } from 'src/types';
import { StaticDataService } from '../static-data.service';
import { FilterMethodService } from './filter-method.service';
import { mapOrganizations } from './map-organizations';
import { AppSettingsService } from '@shared/services/app-settings.service';

@Injectable({
  providedIn: 'root',
})
export class DatasetFilterService {
  filterData: FilterConfigType[] = [
    {
      field: 'year',
      label: $localize`:@@yearOfPublication:Julkaisuvuosi`,
      hasSubFields: false,
      open: true,
      limitHeight: true,
      hideSearch: true,
      tooltip: '',
    },
    {
      field: 'organization',
      label: $localize`:@@organization:Organisaatio`,
      hasSubFields: true,
      open: false,
      limitHeight: true,
      hideSearch: false,
      tooltip: $localize`:@@datasetOrgFilterTooltip:Tutkimukseen tai aineiston tekemiseen osallistuneet organisaatiot. Palvelu ei toistaiseksi sisällä tietoja aineistojen ulkomaisista organisaatioista. Organisaatiotietoa ei kaikissa tapauksissa ole yhdistetty aineistoihin. Pyrimme parantamaan linkityksiä aineistojen ja organisaatioiden välillä.`,
    },
    {
      field: 'dataSource',
      label: $localize`:@@datasetSource:Tietolähde`,
      hasSubFields: false,
      open: true,
      limitHeight: true,
      hideSearch: false,
      tooltip: $localize`:@@datasetSourceFilterTooltip:Lähde, josta aineisto on peräisin.`,
    },
    {
      field: 'field',
      label: $localize`:@@fieldOfScience:Tieteenala`,
      hasSubFields: true,
      open: false,
      limitHeight: true,
      hideSearch: false,
      tooltip: $localize`:@@datasetFieldFilterTooltip:Tilastokeskuksen tieteenalaluokitus`,
    },
    {
      field: 'accessType',
      label: $localize`:@@datasetAccess:Saatavuus`,
      hasSubFields: false,
      open: true,
      limitHeight: true,
      hideSearch: false,
      tooltip:
        '<p><strong>' +
        $localize`:@@datasetAccessOpen:Avoin` +
        ': </strong>' +
        $localize`:@@datasetAccessOpenTooltip:Aineisto on avoimesti saatavilla` +
        '</p><p><strong>' +
        $localize`:@@datasetAccessRestricted:Saatavuutta rajoitettu` +
        ': </strong>' +
        $localize`:@@datasetAccessRestrictedTooltip:Aineiston saatavuutta on rajoitettu. Katso rajoituksen tarkemmat tiedot aineiston lähteestä.` +
        '</p><p><strong>' +
        $localize`:@@datasetAccessLogin:Vaatii kirjautumisen` +
        ': </strong>' +
        $localize`:@@datasetAccessLoginTooltip:Pääsy aineistoon vaatii kirjautumisen Fairdata-palvelussa.` +
        '</p><p><strong>' +
        $localize`:@@datasetAccessPermit:Vaatii luvan` +
        ': </strong>' +
        $localize`:@@datasetAccessPermitTooltip:Pääsy aineistoon vaatii luvan hakemista Fairdata-palvelussa.` +
        '</p><p><strong>' +
        $localize`:@@datasetAccessEmbargo:Embargo` +
        ': </strong>' +
        $localize`:@@datasetAccessEmbargoTooltip:Embargo eli julkaisuviive määrittää ajankohdan, jolloin aineisto on saatavilla.` +
        '</p>',
    },
    {
      field: 'lang',
      label: $localize`:@@language:Kieli`,
      hasSubFields: false,
      open: true,
      limitHeight: true,
      hideSearch: false,
      tooltip: $localize`:@@datasetLangFilterTooltip:Aineistossa käytetty kieli.`,
    },
  ];

  singleFilterData = [];

  constructor(
    private filterMethodService: FilterMethodService,
    private staticDataService: StaticDataService,
    private appSettingsService: AppSettingsService
  ) {}

  shapeData(data) {
    const source = data.aggregations;
    source.year.buckets = this.mapYear(source.year.years.buckets);
    source.organization.sector = this.organizationsBySector(source.organization.orgs?.buckets);
    source.organization.buckets = mapOrganizations(source.organization);
    source.dataSource.buckets = this.dataSource(
      source.dataSource.dataSources.buckets
    );
    source.lang.buckets = this.lang(source.lang.langs.buckets);

    source.field.buckets = this.minorField(
      source.field.fields.buckets.filter((item) => item.doc_count > 0)
    );

    source.accessType.buckets = this.accessType(
      source.accessType.accessTypes.buckets
    );
    source.shaped = true;
    return source;
  }

  filterEmptyKeys(arr) {
    return arr.filter((item) => item.key !== ' ');
  }

  mapYear(data) {
    const clone = cloneDeep(data);
    clone.map((item) => {
      item.key = item.key.toString();
    });
    return clone;
  }

  // Groups the organizations by sector, in the same structure as in the infrastructure aggregations
  organizationsBySector(organizations: any[] = []) {
    const locale = this.appSettingsService.currentLocale;
    const localized = (names) => (names?.[locale] || names?.fi || names?.en || names?.sv || names?.und || '').trim();
    const sectors = new Map<string, any>();

    organizations.forEach(({ key, doc_count, sample }) => {
      // The sample document lists all of its organizations, pick the one of this bucket
      const organization = sample.hits.hits[0]?._source.mainOrganizationId.find(
        (x) => x.organizationKeyIdentifier === key
      );
      const name = localized(organization?.organizationName);
      if (!name) {
        return;
      }
      const sectorId = organization.organizationSector?.codeValue;
      if (!sectors.has(sectorId)) {
        sectors.set(sectorId, {
          key: localized(organization.organizationSector?.codeLabel),
          doc_count: 0,
          sectorId: { buckets: [{ key: sectorId }] },
          organizations: { buckets: [] },
        });
      }
      const sector = sectors.get(sectorId);
      sector.doc_count += doc_count;
      sector.organizations.buckets.push({ key: name, organizationId: { buckets: [{ key }] }, doc_count });
    });

    return { buckets: [...sectors.values()] };
  }

  dataSource(data) {
    const removeString = $localize`:@@datasetSourceMetadata:Metatietopalvelu`;
    data.forEach((x) => (x.label = x.key.replace(removeString, '')));
    return this.filterEmptyKeys(data);
  }

  minorField(data) {
    if (data.length) {
      // check if major aggregation is available
      const combinedMajorFields = data.length
        ? this.filterMethodService.separateMinor(data ? data : [])
        : [];

      const result = cloneDeep(this.staticDataService.majorFieldsOfScience);

      for (let i = 0; i < combinedMajorFields.length; i++) {
        if (result[i]) {
          result[i].subData = combinedMajorFields[i];
          // Add doc counts to major fields of science
          result[i].doc_count = result[i].subData
            .map((x) => x.doc_count)
            .reduce((a, b) => a + b, 0);
        }
      }

      return [...result.filter((item) => item.subData.length > 0)];
    }
  }

  accessType(data) {
    data.forEach((type) => {
      switch (type.key) {
        case 'open': {
          type.label = $localize`:@@datasetAccessOpen:Avoin`;
          break;
        }
        case 'permit': {
          type.label = $localize`:@@datasetAccessPermit:Vaatii luvan hakemista Fairdata-palvelussa`;
          break;
        }
        case 'login': {
          type.label = $localize`:@@datasetAccessLogin:Vaatii kirjautumisen Fairdata-palvelussa`;
          break;
        }
        case 'restricted': {
          type.label = $localize`:@@datasetAccessRestricted:Saatavuutta rajoitettu`;
          break;
        }
        case 'embargo': {
          type.label = $localize`:@@datasetAccessEmbargo:Embargo`;
          break;
        }
      }
    });
    return data;
  }

  lang(data) {
    const langs = data.map((lang) => {
      return {
        label:
          lang.language.buckets[0]?.key !== 'undefined'
            ? lang.language.buckets[0]?.key
            : $localize`:@@notKnown:Ei tiedossa`,
        key: lang.key.toLowerCase(),
        doc_count: lang.filtered.filterCount.doc_count,
      };
    });

    return langs
      .filter((lang) => lang.key !== ' ' && lang.doc_count > 0)
      .sort((a, b) => b.doc_count - a.doc_count);
  }
}
