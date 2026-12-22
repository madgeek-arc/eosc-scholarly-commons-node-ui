import { Component, OnInit, ChangeDetectionStrategy, DestroyRef, ElementRef, afterRenderEffect, inject, signal, viewChild } from '@angular/core';
import {HttpErrorResponse} from '@angular/common/http';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {UntypedFormGroup} from '@angular/forms';
import {ActivatedRoute, Router} from '@angular/router';
import {Model, SurveyPayload, VocabularyLookup} from '../../../catalogue-ui/domain/dynamic-form-model';
import {FormControlService} from '../../../catalogue-ui/services/form-control.service';
import {SurveyComponent} from '../../../catalogue-ui/pages/dynamic-form/survey.component';
import {ResourceService} from '../../services/resource.service';
import {ProviderService} from '../../services/provider.service';
import {Observable, zip} from 'rxjs';
import {Datasource, Provider, Service, Vocabulary} from '../../entities/eic-model';
import {withoutEmptyRows} from './without-empty-rows';
import {PremiumSortPipe} from '../../shared/pipes/premium-sort.pipe';
import {apiErrorMessage, saveErrorMessage} from '../../shared/api-error-message';


@Component({
    selector: 'app-form',
    templateUrl: 'forms.component.html',
    styleUrl: './forms.component.less',
    providers: [FormControlService],
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [SurveyComponent]
})

export class FormsComponent implements OnInit{
  private formService = inject(FormControlService);
  private resourceService = inject(ResourceService);
  private providerService = inject(ProviderService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);

  tabsHeader: string | null = null;
  /** The form model, the resource being edited and the vocabularies, set together once they have all loaded. */
  readonly model = signal<Model | null>(null);
  readonly vocabulariesMap = signal<VocabularyLookup>({});
  readonly subVocabulariesMap = signal<VocabularyLookup | null>(null);
  premiumSort = new PremiumSortPipe();
  providerId: string | null = null;
  resourceId: string | null = null;
  datasourceId: string | null = null;
  resourceType: string | null = null;
  readonly payloadAnswer = signal<SurveyPayload | null>(null);
  readonly ready = signal(false);
  readonly errorMessage = signal<string | null>(null);
  private readonly errorAlert = viewChild<ElementRef<HTMLElement>>('errorAlert');
  editMode = false;

  constructor() {
    // A failed save takes the focus to its error, which also scrolls it into view: the Submit button can be far below.
    afterRenderEffect(() => {
      if (this.errorMessage()) {
        this.errorAlert()?.nativeElement.focus();
      }
    });
  }

  ngOnInit() {
    this.ready.set(false);
    this.route.params.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(
      params => {
        this.providerId = params['providerId'];
        this.resourceId = params['resourceId'];
        this.datasourceId = params['datasourceId'];
        // The router has the new URL by the time the route's params arrive.
        const url = this.router.url;
        if (url.includes('service/add') || url.includes('service/edit')) this.resourceType = 'service';
        if (url.includes('subprofile/add') || url.includes('subprofile/edit')) this.resourceType = 'datasource';
        if (/^\/provider\/(add|[^/]+\/update)(\?|$)/.test(url)) this.resourceType = 'provider';
        if (url.includes('service/edit') || url.includes('subprofile/edit') || /^\/provider\/[^/]+\/update/.test(url)) this.editMode = true;
        if (this.editMode) { // edit
          // The edit routes are service/edit/:resourceId, :resourceType/subprofile/edit/:datasourceId and
          // provider/:providerId/update.
          zip(
            this.storedResource(),
            this.formService.getFormModelByResourceType(this.resourceType),
            this.resourceService.getUiVocabularies()).subscribe(
            next => {
              const model = next[1].results[0];
              const vocabularies = next[2];
              const subVocabularies = this.prepareVocabularies(vocabularies);
              this.vocabulariesMap.set(vocabularies);
              this.subVocabulariesMap.set(subVocabularies);
              this.model.set(model);
              this.payloadAnswer.set({answer: {[this.sectionName]: next[0]}});
            },
            (error: HttpErrorResponse) => this.showLoadError(error),
            () => this.ready.set(true)
          );
        } else { // add new
          // console.log('add new');
          zip(
            this.formService.getFormModelByResourceType(this.resourceType),
            this.resourceService.getUiVocabularies()).subscribe(
            next => {
              const vocabularies = next[1];
              const subVocabularies = this.prepareVocabularies(vocabularies);
              this.vocabulariesMap.set(vocabularies);
              this.subVocabulariesMap.set(subVocabularies);
              this.model.set(next[0].results[0]);
            },
            (error: HttpErrorResponse) => this.showLoadError(error),
            () => this.ready.set(true)
          );
        }

      },
      error => {console.error(error);}
    );
  }

  /** The resource being edited, by the id in the route. */
  private storedResource(): Observable<Service | Datasource | Provider> {
    if (this.resourceType === 'provider') {
      return this.providerService.getProviderById(this.providerId!);
    }
    return this.resourceType === 'service' ? this.resourceService.getService(this.resourceId!) : this.resourceService.getDatasource(this.datasourceId!);
  }

  /**
   * The form group holding the resource is named after the model's section: 'service' or 'datasource' in the
   * current form models ('Service' in older ones).
   */
  get sectionName(): string {
    return this.model()?.sections?.[0]?.name || 'Service';
  }

  /** The survey emits its form and whether it was editing. */
  submitForm(value: [UntypedFormGroup, boolean]) {
    this.ready.set(false);
    // console.log(value[0].get('Service').value);
    // The survey's form has a group named after the model's section (see sectionName).
    // for (const element in value[0].get('Service').controls) {
    //   console.log(element+' is '+ value[0].get('Service').get(element).valid);
    //   console.log(value[0].get('Service').get(element).value);
    // }
    if (this.resourceType === 'service') {
      // An update replaces the stored service, so a list left out here is cleared.
      // The extras go as they are: the service pages count on their lists having a first row, even an empty one.
      const {extras, ...fields} = value[0].get(this.sectionName)!.value;
      const service = {...withoutEmptyRows(fields), ...(extras && {extras})} as Service;
      if (value[1]) {
        this.resourceService.editService(service).subscribe(
          next => {
            this.showServiceDashboard(next);
          },
          (error: HttpErrorResponse) => this.showSaveError(error)
        );
      } else {
        this.resourceService.postService(service).subscribe(
          next => {
            this.showServiceDashboard(next);
          },
          (error: HttpErrorResponse) => this.showSaveError(error)
        );
      }
    }
    if (this.resourceType === 'provider') {
      this.saveProvider(value[0], value[1]);
    }
    if (this.resourceType === 'datasource') {
      const datasource = withoutEmptyRows(value[0].get(this.sectionName)!.value) as Datasource;
      // Subprofile routes have a resourceId (add) or a datasourceId (edit).
      const id = (this.resourceId || this.datasourceId)!;
      datasource.id = id;
      datasource.serviceId = id;
      datasource.catalogueId = 'openaire';
      if (value[1]) {
        this.resourceService.editDatasource(datasource).subscribe(
          next => {
            this.showInCatalogue(next);
          },
          (error: HttpErrorResponse) => this.showSaveError(error)
        );
      } else {
        this.resourceService.postDatasource(datasource).subscribe(
          next => {
            this.showInCatalogue(next);
          },
          (error: HttpErrorResponse) => this.showSaveError(error)
        );
      }
    }
  }

  /**
   * Saves the provider, then opens its dashboard. An update replaces the stored provider, so the whole form is sent,
   * disabled fields included, without the rows left empty. A new provider is registered with the invitation that
   * /join/:token kept, if there is one: other users need one.
   */
  private saveProvider(form: UntypedFormGroup, edit: boolean) {
    const provider = withoutEmptyRows(form.get(this.sectionName)!.getRawValue()) as Provider;
    const token = sessionStorage.getItem('token');
    const save = edit ? this.providerService.updateServiceProvider(provider, this.providerId)
      : token ? this.providerService.createNewServiceProviderWithToken(provider, token)
      : this.providerService.createNewServiceProvider(provider);
    save.subscribe(
      saved => {
        if (!edit && token) {
          sessionStorage.removeItem('token');
        }
        this.router.navigate([`/provider/${saved.id}/dashboard/home`]);
      },
      (error: HttpErrorResponse) => this.showSaveError(error)
    );
  }

  /** A saved service opens its dashboard: a new one has no public page until it is approved. */
  private showServiceDashboard(service: Service) {
    this.router.navigate(['/service-dashboard', service.resourceOrganisation, service.id]);
  }

  /** A saved datasource subprofile opens its service's public page: it has the service's id, and the service is approved. */
  private showInCatalogue(datasource: Datasource) {
    this.router.navigate(['/discover/service', datasource.id]);
  }

  private showSaveError(error: HttpErrorResponse) {
    console.error(error);
    this.errorMessage.set(saveErrorMessage(error));
    this.ready.set(true);
  }

  /** A failed load leaves no form to show: the page says why instead of loading forever. */
  private showLoadError(error: HttpErrorResponse) {
    console.error(error);
    this.errorMessage.set(apiErrorMessage(error, 'Loading the form failed'));
    this.ready.set(true);
  }

  /** Sorts the vocabularies in place, adds RegionOrCountry, and returns the sub-vocabularies grouped by parent. */
  prepareVocabularies(vocabulariesMap: Record<string, Vocabulary[]>): VocabularyLookup {
    this.sortVocabulariesByName(vocabulariesMap['Scientific domain']);
    this.sortVocabulariesByName(vocabulariesMap['Scientific subdomain']);
    this.sortVocabulariesByName(vocabulariesMap['Category']);
    this.sortVocabulariesByName(vocabulariesMap['Subcategory']);
    // The provider form's MERIL domains, whose subdomains are listed by their parent like the others.
    this.sortVocabulariesByName(vocabulariesMap['Provider meril scientific domain'] ?? []);
    this.sortVocabulariesByName(vocabulariesMap['Provider meril scientific subdomain'] ?? []);
    const voc: Vocabulary[] = vocabulariesMap['Subcategory'].concat(vocabulariesMap['Scientific subdomain'],
      vocabulariesMap['Provider meril scientific subdomain'] ?? []);
    const subVocabularies = this.groupByKey(voc, 'parentId');
    this.sortVocabulariesByName(vocabulariesMap['Access type']);
    this.sortVocabulariesByName(vocabulariesMap['Access mode']);
    this.sortVocabulariesByName(vocabulariesMap['Target user']);
    this.sortVocabulariesByName(vocabulariesMap['Language']);
    this.sortVocabulariesByName(vocabulariesMap['Country']);
    this.sortVocabulariesByName(vocabulariesMap['Technology readiness level']);
    this.sortVocabulariesByName(vocabulariesMap['Life cycle status']);
    this.sortVocabulariesByName(vocabulariesMap['Funding body']);
    this.sortVocabulariesByName(vocabulariesMap['Funding program']);
    vocabulariesMap['RegionOrCountry'] = vocabulariesMap['Country'].concat(vocabulariesMap['Region']);
    this.premiumSort.transform(vocabulariesMap['RegionOrCountry'], ['Europe', 'Worldwide']);
    return subVocabularies;
  }

  groupByKey(array: Vocabulary[], key: keyof Vocabulary): Record<string, Vocabulary[]> {
    return array.reduce<Record<string, Vocabulary[]>>((hash, obj) => {
      if (obj[key] === undefined) {
        return hash;
      }
      // Object keys are strings, so the value is the key as it was before.
      const group = String(obj[key]);
      return Object.assign(hash, {[group]: (hash[group] || []).concat(obj)});
    }, {});
  }

  sortVocabulariesByName(vocabularies: Vocabulary[]): Vocabulary[] {
    return vocabularies.sort((vocabulary1, vocabulary2) => {
      if (vocabulary1.name > vocabulary2.name) {
        return 1;
      }
      if (vocabulary1.name < vocabulary2.name) {
        return -1;
      }
      return 0;
    });
  }

}
