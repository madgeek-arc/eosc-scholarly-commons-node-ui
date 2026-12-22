import {ChangeDetectionStrategy, Component} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {HttpErrorResponse, provideHttpClient} from '@angular/common/http';
import {provideRouter, Router, RouterOutlet} from '@angular/router';
import {of, Subject, throwError} from 'rxjs';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {Field, Model, Section} from '../../../catalogue-ui/domain/dynamic-form-model';
import {FormControlService} from '../../../catalogue-ui/services/form-control.service';
import {ResourceService} from '../../services/resource.service';
import {ProviderService} from '../../services/provider.service';
import {Vocabulary} from '../../entities/eic-model';
import {FormsComponent} from './forms.component';

// OnPush like AppComponent, so a check refreshes the page only when it read a changed signal or marked itself for check.
@Component({
  imports: [RouterOutlet],
  template: '<router-outlet />',
  changeDetection: ChangeDetectionStrategy.OnPush
})
class AppHostComponent {}

const field = (id: string, name: string, type: string, subFields: Field[] | null = null, multiplicity = false, mandatory = false): Field => {
  const result = new Field();
  Object.assign(result, {id, name, accessPath: name, subFields});
  result.label.text = name;
  result.typeInfo.type = type;
  result.typeInfo.multiplicity = multiplicity;
  result.form.mandatory = mandatory;
  return result;
};

// The service form model, cut down to a name and the two lists the page tidies before saving.
const model = (): Model => Object.assign({} as Model, {
  name: 'Service form', resourceType: 'service',
  sections: [Object.assign(new Section(), {
    id: 'service', name: 'service', order: 1, fields: null, subSections: [
      Object.assign(new Section(), {id: 'basics', name: 'Basics', order: 1, subSections: null, fields: [
        field('1', 'name', 'string'),
        field('2', 'multimedia', 'composite', [field('3', 'multimediaURL', 'string')], true),
        field('4', 'useCases', 'composite', [field('5', 'useCaseURL', 'string')], true),
        field('6', 'extras', 'composite', [field('7', 'useCasesExtras', 'composite', [field('8', 'useCaseTitle', 'string')], true)])
      ]})
    ]
  })]
});

// The provider form model, cut down to a name and two optional lists whose rows have a required field.
const providerModel = (): Model => Object.assign({} as Model, {
  name: 'OpenAIRE provider', resourceType: 'provider',
  sections: [Object.assign(new Section(), {
    id: 'provider', name: 'provider', order: 0, fields: null, subSections: [
      Object.assign(new Section(), {id: 'basic', name: 'Basic', order: 0, subSections: null, fields: [
        field('1', 'name', 'string', null, false, true),
        field('2', 'multimedia', 'composite', [field('3', 'multimediaURL', 'url', null, false, true)], true),
        field('4', 'alternativeIdentifiers', 'composite', [field('5', 'type', 'string'), field('6', 'value', 'string')], true)
      ]})
    ]
  })]
});

// The datasource form model, cut down to two lists and a list of rows holding a list.
const datasourceModel = (): Model => Object.assign({} as Model, {
  name: 'Datasource form', resourceType: 'datasource',
  sections: [Object.assign(new Section(), {
    id: 'datasource', name: 'datasource', order: 0, fields: null, subSections: [
      Object.assign(new Section(), {id: 'basic', name: 'Basic', order: 0, subSections: null, fields: [
        field('1', 'jurisdiction', 'string'),
        field('2', 'researchProductAccessPolicies', 'string', null, true),
        field('3', 'researchProductLicensings', 'composite', [field('4', 'researchProductLicenseName', 'string')], true),
        field('5', 'persistentIdentitySystems', 'composite', [
          field('6', 'persistentIdentityEntityType', 'string'), field('7', 'persistentIdentityEntityTypeSchemes', 'string', null, true)
        ], true)
      ]})
    ]
  })]
});

describe('FormsComponent', () => {
  let services: Subject<unknown>;
  let resources: Record<string, ReturnType<typeof vi.fn>>;
  let providers: Record<string, ReturnType<typeof vi.fn>>;

  beforeEach(() => {
    services = new Subject();
    resources = {
      getService: vi.fn(() => services),
      // Every vocabulary type the page sorts, empty.
      getUiVocabularies: vi.fn(() => of(new Proxy({}, {get: () => []}))),
      editService: vi.fn(() => throwError(() => ({error: {message: 'Name taken', transactionId: 't1'}}))),
      getDatasource: vi.fn(() => of({
        id: 'zenodo', jurisdiction: 'Global', researchProductLicensings: [{researchProductLicenseName: null}, {researchProductLicenseName: 'CC0'}]
      })),
      editDatasource: vi.fn(() => new Subject()),
      postDatasource: vi.fn(() => new Subject())
    };
    providers = {
      getProviderById: vi.fn(() => of({id: 'openaire', name: 'OpenAIRE', alternativeIdentifiers: [{type: 'PID', value: '21.T15999/oa'}]})),
      updateServiceProvider: vi.fn(() => of({id: 'openaire'})),
      createNewServiceProvider: vi.fn(() => of({id: 'new-provider'})),
      createNewServiceProviderWithToken: vi.fn(() => of({id: 'invited-provider'}))
    };
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideRouter([
          {path: 'service/edit/:resourceId', component: FormsComponent},
          {path: ':resourceType/subprofile/edit/:datasourceId', component: FormsComponent},
          {path: ':resourceType/subprofile/add/:resourceId', component: FormsComponent},
          {path: 'provider/add', component: FormsComponent},
          {path: 'provider/:providerId/update', component: FormsComponent},
          {path: 'provider/:providerId/service/add', component: FormsComponent},
          {path: 'provider/:providerId/dashboard/home', children: []},
          {path: 'service-dashboard/:providerId/:resourceId', children: []},
          {path: 'discover/service/:id', children: []}
        ]),
        {provide: ResourceService, useValue: resources},
        {provide: ProviderService, useValue: providers}
      ]
    });
    const models: Record<string, () => Model> = {service: model, provider: providerModel, datasource: datasourceModel};
    TestBed.overrideComponent(FormsComponent, {
      set: {providers: [{provide: FormControlService, useValue: {getFormModelByResourceType: (type: string) => of({results: [models[type]()]})}}]}
    });
  });

  afterEach(() => {
    window.history.replaceState(null, '', '/');
    sessionStorage.clear();
  });

  const open = async (url: string) => {
    window.history.replaceState(null, '', url);
    const fixture = TestBed.createComponent(AppHostComponent);
    await TestBed.inject(Router).navigateByUrl(url);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const settle = async () => {
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };
    const name = () => root.querySelector<HTMLInputElement>('input[id="1"]');
    const loader = () => root.querySelector('.whiteFilm .loader');
    return {fixture, root, settle, name, loader};
  };

  it('loads the service and its form, then shows the form filled in', async () => {
    const {settle, name, loader} = await open('/service/edit/argos');
    expect(resources['getService']).toHaveBeenCalledWith('argos');
    expect(loader()).not.toBeNull();
    expect(name()).toBeNull();

    services.next({id: 'argos', name: 'Argos'});
    services.complete();
    await settle();

    expect(loader()).toBeNull();
    expect(name()!.value).toBe('Argos');
  });

  it('opens an empty form for a new service', async () => {
    const {settle, name, loader} = await open('/provider/openaire/service/add');
    await settle();

    expect(resources['getService']).not.toHaveBeenCalled();
    expect(loader()).toBeNull();
    expect(name()!.value).toBe('');
  });

  it('shows what the server said and hides the loader when saving fails', async () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    const {root, settle, loader} = await open('/service/edit/argos');
    services.next({id: 'argos', name: 'Argos'});
    services.complete();
    await settle();

    [...root.querySelectorAll('button')].find(button => button.textContent!.trim() === 'Submit')!.click();
    await settle();

    const sent = resources['editService'].mock.calls[0][0];
    expect(sent.name).toBe('Argos');
    // The form's empty rows are not sent: the stored service had none.
    expect(sent).not.toHaveProperty('multimedia');
    expect(sent).not.toHaveProperty('useCases');
    expect(root.textContent).toContain('Name taken');
    expect(root.textContent).toContain('Error Code: t1');
    expect(loader()).toBeNull();
    quiet.mockRestore();
  });

  it('sends the filled rows of a service list when its first row is empty', async () => {
    resources['editService'].mockReturnValueOnce(new Subject());
    const {root, settle} = await open('/service/edit/argos');
    services.next({id: 'argos', name: 'Argos', multimedia: [{multimediaURL: null}, {multimediaURL: 'https://example.org/video'}]});
    services.complete();
    await settle();

    [...root.querySelectorAll('button')].find(button => button.textContent!.trim() === 'Submit')!.click();
    await settle();

    const sent = resources['editService'].mock.calls[0][0];
    expect(sent.multimedia).toEqual([{multimediaURL: 'https://example.org/video'}]);
    expect(sent).not.toHaveProperty('useCases');
  });

  // The service pages read the first row of these lists without checking that there is one.
  it('keeps the empty rows of the service extras', async () => {
    resources['editService'].mockReturnValueOnce(new Subject());
    const {root, settle} = await open('/service/edit/argos');
    services.next({id: 'argos', name: 'Argos', extras: {useCasesExtras: [{useCaseTitle: ''}]}});
    services.complete();
    await settle();

    [...root.querySelectorAll('button')].find(button => button.textContent!.trim() === 'Submit')!.click();
    await settle();

    expect(resources['editService'].mock.calls[0][0].extras).toEqual({useCasesExtras: [{useCaseTitle: ''}]});
  });

  it('sends a datasource without its empty rows and lists, whether edited or new', async () => {
    const submit = async (url: string) => {
      const {fixture, root, settle} = await open(url);
      await settle();
      [...root.querySelectorAll('button')].find(button => button.textContent!.trim() === 'Submit')!.click();
      await settle();
      fixture.destroy();
    };

    await submit('/datasource/subprofile/edit/zenodo');
    expect(resources['editDatasource']).toHaveBeenCalledWith({
      id: 'zenodo', serviceId: 'zenodo', catalogueId: 'openaire', jurisdiction: 'Global',
      researchProductLicensings: [{researchProductLicenseName: 'CC0'}]
    });

    await submit('/datasource/subprofile/add/argos');
    const added = resources['postDatasource'].mock.calls[0][0];
    expect(added).toMatchObject({id: 'argos', serviceId: 'argos', catalogueId: 'openaire'});
    for (const list of ['researchProductAccessPolicies', 'researchProductLicensings', 'persistentIdentitySystems']) {
      expect(added).not.toHaveProperty(list);
    }
  });

  // The service pages of resource-catalogue-ui-openaire (/service/:id/overview) do not exist in this app.
  describe('after a save', () => {
    const save = async (url: string) => {
      const page = await open(url);
      services.next({id: 'argos', name: 'Argos', resourceOrganisation: 'openaire'});
      services.complete();
      await page.settle();
      [...page.root.querySelectorAll('button')].find(button => button.textContent!.trim() === 'Submit')!.click();
      await page.settle();
    };

    it('opens the dashboard of the service', async () => {
      resources['editService'].mockReturnValueOnce(of({id: 'argos', resourceOrganisation: 'openaire'}));
      await save('/service/edit/argos');
      expect(TestBed.inject(Router).url).toBe('/service-dashboard/openaire/argos');
    });

    it.each([['add', 'postDatasource'], ['edit', 'editDatasource']])('opens the public page of the service after a datasource %s', async (action, method) => {
      resources[method].mockReturnValueOnce(of({id: 'zenodo'}));
      await save(`/datasource/subprofile/${action}/zenodo`);
      expect(TestBed.inject(Router).url).toBe('/discover/service/zenodo');
    });
  });

  describe('when loading fails', () => {
    // A 404 or 403 never gets here: the interceptor opens the Not Found or Forbidden page.
    const alert = (root: HTMLElement) => root.querySelector('#formErrorAlert')?.textContent;

    it('says why the provider could not be loaded, instead of loading forever', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      providers['getProviderById'].mockReturnValueOnce(throwError(() => new HttpErrorResponse({status: 500, error: {detail: 'The search index is unavailable'}})));
      const {root, settle, name, loader} = await open('/provider/missing/update');
      await settle();

      expect(loader()).toBeNull();
      expect(alert(root)).toContain('The search index is unavailable');
      expect(name()).toBeNull();
    });

    it('says what failed when the server gives no reason', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      const {root, settle, name, loader} = await open('/service/edit/argos');
      services.error(new HttpErrorResponse({status: 500}));
      await settle();

      expect(loader()).toBeNull();
      expect(alert(root)).toContain('Loading the form failed: the server answered with error 500.');
      expect(name()).toBeNull();
    });
  });

  describe('for a provider', () => {
    const submit = async (page: Awaited<ReturnType<typeof open>>) => {
      [...page.root.querySelectorAll('button')].find(button => button.textContent!.trim() === 'Submit')!.click();
      await page.settle();
    };
    const typeName = (page: Awaited<ReturnType<typeof open>>, value: string) => {
      page.name()!.value = value;
      page.name()!.dispatchEvent(new Event('input'));
    };

    it('titles the page by what it does to a provider', async () => {
      const title = (page: Awaited<ReturnType<typeof open>>) => page.root.querySelector('.pageTitle')!.textContent!.trim();
      const edit = await open('/provider/openaire/update');
      await edit.settle();
      expect(title(edit)).toBe('Update Provider');
      edit.fixture.destroy();

      const add = await open('/provider/add');
      await add.settle();
      expect(title(add)).toBe('Add New Provider');
    });

    it('edits the provider of the route, sending it back whole but without the rows left empty, then opens its dashboard', async () => {
      const page = await open('/provider/openaire/update');
      await page.settle();
      expect(providers['getProviderById']).toHaveBeenCalledWith('openaire');
      expect(page.name()!.value).toBe('OpenAIRE');

      await submit(page);

      // The form's empty Multimedia row is not sent: the stored provider had none.
      expect(providers['updateServiceProvider']).toHaveBeenCalledWith(
        {name: 'OpenAIRE', alternativeIdentifiers: [{type: 'PID', value: '21.T15999/oa'}]}, 'openaire');
      expect(TestBed.inject(Router).url).toBe('/provider/openaire/dashboard/home');
    });

    it('registers a new provider and opens the dashboard of the id the server gave it', async () => {
      const page = await open('/provider/add');
      await page.settle();
      expect(providers['getProviderById']).not.toHaveBeenCalled();
      typeName(page, 'Argos Lab');

      await submit(page);

      expect(providers['createNewServiceProvider']).toHaveBeenCalledWith({name: 'Argos Lab'});
      expect(TestBed.inject(Router).url).toBe('/provider/new-provider/dashboard/home');
    });

    it('registers it with the invitation the join page kept, once', async () => {
      sessionStorage.setItem('token', 'invitation-1');
      const page = await open('/provider/add');
      await page.settle();
      typeName(page, 'Argos Lab');

      await submit(page);

      expect(providers['createNewServiceProviderWithToken']).toHaveBeenCalledWith({name: 'Argos Lab'}, 'invitation-1');
      expect(providers['createNewServiceProvider']).not.toHaveBeenCalled();
      expect(sessionStorage.getItem('token')).toBeNull();
      expect(TestBed.inject(Router).url).toBe('/provider/invited-provider/dashboard/home');
    });

    it('keeps the invitation when the registration fails, for the next try', async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      providers['createNewServiceProviderWithToken'].mockReturnValueOnce(throwError(() => new HttpErrorResponse({status: 403, error: {message: 'Invitation expired'}})));
      sessionStorage.setItem('token', 'invitation-1');
      const page = await open('/provider/add');
      await page.settle();
      typeName(page, 'Argos Lab');

      await submit(page);

      expect(page.root.textContent).toContain('Invitation expired');
      expect(sessionStorage.getItem('token')).toBe('invitation-1');
      vi.restoreAllMocks();
    });

    it('lists the MERIL subdomains by their domain, like the scientific ones', async () => {
      const page = await open('/provider/add');
      await page.settle();
      const component = page.fixture.debugElement.query(debug => debug.componentInstance instanceof FormsComponent).componentInstance as FormsComponent;
      const vocabulary = (id: string, parentId: string) => ({id, name: id, parentId}) as Vocabulary;
      const all = new Proxy({
        'Scientific subdomain': [vocabulary('sd-1', 'd-1')],
        'Provider meril scientific subdomain': [vocabulary('meril-1-b', 'meril-1'), vocabulary('meril-1-a', 'meril-1'), vocabulary('meril-2-a', 'meril-2')]
      } as Record<string, Vocabulary[]>, {get: (target, type: string) => target[type] ?? []});

      const subVocabularies = component.prepareVocabularies(all) as Record<string, Vocabulary[]>;

      expect(subVocabularies['meril-1'].map(v => v.id)).toEqual(['meril-1-a', 'meril-1-b']);
      expect(subVocabularies['meril-2'].map(v => v.id)).toEqual(['meril-2-a']);
      expect(subVocabularies['d-1'].map(v => v.id)).toEqual(['sd-1']);
    });
  });

  describe('when saving fails', () => {
    const failedSave = async () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined);
      vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
      const page = await open('/service/edit/argos');
      services.next({id: 'argos', name: 'Argos'});
      services.complete();
      await page.settle();
      const submit = async () => {
        [...page.root.querySelectorAll('button')].find(button => button.textContent!.trim() === 'Submit')!.click();
        await page.settle();
      };
      const error = () => page.root.querySelector<HTMLElement>('#formErrorAlert');
      return {...page, submit, error};
    };

    afterEach(() => vi.restoreAllMocks());

    it('moves the focus to the error, and shows the next error once the user closed this one', async () => {
      const {settle, submit, error} = await failedSave();

      await submit();
      expect(document.activeElement).toBe(error());
      expect(error()!.querySelector('button.uk-alert-close')!.getAttribute('aria-label')).toBe('Close');

      // UIkit fades the alert out from its close button, then fires hidden.
      error()!.dispatchEvent(new CustomEvent('hidden'));
      await settle();
      expect(error()).toBeNull();

      resources['editService'].mockReturnValueOnce(throwError(() => new HttpErrorResponse({status: 0, statusText: 'Unknown Error'})));
      await submit();
      expect(error()!.textContent).toContain('The server could not be reached.');
      expect(document.activeElement).toBe(error());
    });

    it('says what failed when the server sends no message', async () => {
      const {submit, error} = await failedSave();
      resources['editService'].mockReturnValueOnce(throwError(() => new HttpErrorResponse({status: 502, statusText: 'Bad Gateway', error: null})));

      await submit();

      expect(error()!.textContent!.trim()).toBe('Saving failed: the server answered with error 502.');
    });
  });
});
