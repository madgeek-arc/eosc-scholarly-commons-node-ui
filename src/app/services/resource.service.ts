import { Injectable, inject } from '@angular/core';
import {HttpClient, HttpParams} from '@angular/common/http';
import {skipNotFoundRedirect} from './authentication-interceptor';
import {environment} from '../../environments/environment';
import {Provider, Service, ServiceHistory, Vocabulary, Datasource, Bundle} from '../entities/eic-model';
import {BundleStatus} from '../entities/bundle-status';
import {Paging,} from '../entities/paging';
import {URLParameter} from '../entities/url-parameter';
import {forkJoin, Observable, of} from 'rxjs';
import {catchError, map} from 'rxjs/operators';


@Injectable({providedIn: 'root'})
export class ResourceService {
  http = inject(HttpClient);


  base = environment.API_ENDPOINT;
  /** The node API, with the same paths as resource-catalogue-ui-openaire's /oa ones. */
  private node = this.base + '/node';
  private options = {withCredentials: true};


  getServiceOrDatasource(resourceId: string): Observable<Service | Datasource> { //todo: get rid of this
    return this.http.get<Service>(this.node + `/services/${resourceId}`, {...this.options, context: skipNotFoundRedirect()}).pipe(
      catchError(() => this.http.get<Datasource>(this.node + `/datasources/${resourceId}`, this.options))
    );
  }

  /** Reads one published Service by its id (GET /node/services/{id}, for example openaire.graph). */
  getServiceById(id: string) {
    return this.http.get<Service>(`${this.base}/node/services/${encodeURIComponent(id)}`, this.options);
  }

  /**
   * Searches the published Services (GET /node/services). The backend treats every parameter it does not know as a
   * filter, so only its own names may be sent: `keyword` for the text, `from` and `quantity` for the page, and the
   * facet fields (`portfolios`, `trl`, `orderType`, ...) for filters.
   */
  searchServices(urlParameters: URLParameter[]) {
    let searchQuery = new HttpParams();
    for (const urlParameter of urlParameters) {
      for (const value of urlParameter.values) {
        searchQuery = searchQuery.append(urlParameter.key, value);
      }
    }
    return this.http.get<Paging<Service>>(this.base + '/node/services', {params: searchQuery});
  }

  search(urlParameters: URLParameter[]) {
    let searchQuery = new HttpParams();
    for (const urlParameter of urlParameters) {
      for (const value of urlParameter.values) {
        searchQuery = searchQuery.append(urlParameter.key, value);
      }
    }
    return this.http.get<Paging<Service>>(this.node + `/services?${searchQuery.toString()}`, this.options);
  }

  getBundleOfServices(urlParameters: URLParameter[] = []) {
    let searchQuery = new HttpParams();
    for (const urlParameter of urlParameters) {
      for (const value of urlParameter.values) {
        searchQuery = searchQuery.append(urlParameter.key, value);
      }
    }
    return this.http.get<Paging<Bundle<Service>>>(this.node + '/services/bundles', {params: searchQuery, withCredentials: true});
  }

  getBundleOfDatasources(urlParameters: URLParameter[] = []) {
    let searchQuery = new HttpParams();
    for (const urlParameter of urlParameters) {
      for (const value of urlParameter.values) {
        searchQuery = searchQuery.append(urlParameter.key, value);
      }
    }
    return this.http.get<Paging<Bundle<Datasource>>>(this.node + '/datasources/bundles', {params: searchQuery, withCredentials: true});
  }

  // TODO: no catalogue-resources endpoint in new API
  getResourceTypeById(id: string) {
    return this.http.get(this.base + `/catalogue-resources/${id}/resourceType`);
  }

  searchWithDatasource(urlParameters: URLParameter[]) {
    let searchQuery = new HttpParams();
    for (const urlParameter of urlParameters) {
      for (const value of urlParameter.values) {
        searchQuery = searchQuery.append(urlParameter.key, value);
      }
    }
    return this.http.get<Paging<Service | Datasource>>(this.node + `/services`, {params: searchQuery}); // TODO: new API has no combined services+datasources search
  }

  getServicesSnippetByUserContentAndPortfolioType(userType: string, portfolioType?: string) {
    const url = (portfolioType ? `/services?quantity=100&users=${userType}&portfolios=${portfolioType}` : `/services?quantity=100&users=${userType}`);
    return this.http.get<Paging<Service>>(this.node + url, this.options); // TODO: users/portfolios filters may be unsupported
  }

  getVocabularyById(id: string) {
    return this.http.get<Vocabulary>(this.base + `/vocabularies/${id}`);
  }

  /** Vocabularies by type: a JSON object, not a Map. */
  getAllVocabulariesByType() {
    return this.http.get<Record<string, Vocabulary[]>>(this.base + `/vocabularies/byType`);
  }

  getNewVocabulariesByType(type: string) {
    return this.http.get<Vocabulary[]>(this.base + `/vocabularies/byType/${type}`);
  }

  /** Vocabularies by type: a JSON object, not a Map. */
  getUiVocabularies() {
    return this.http.get<Record<string, Vocabulary[]>>(this.base + `/vocabularies/mappings`);
  }

  getServicesByVocabularyTypeAndId(type: string, id?: string) {
    if (id) {
      let params = new HttpParams();
      params = params.append(type, id);
      params = params.append('quantity','100');
      return this.http.get<Paging<Service>>(this.node + `/services`, {params}); // TODO: vocabulary filters may be unsupported
    } else {
      return this.http.get<Paging<Service>>(this.node + `/services`);
    }
  }

  getServicesByIdArray(idArray: string[]): Observable<Service[]> {
    if (!idArray || idArray.length === 0) {
      return of([]);
    }
    return forkJoin(idArray.map(id => this.http.get<Service>(this.node + `/services/${id}`, {context: skipNotFoundRedirect()}).pipe(catchError(() => of(null)))))
      .pipe(map(services => services.filter(s => s !== null)));
  }

  /**
   * Active services grouped by the label of a facet value, e.g. 'portfolios' -> {'Assess': [...], ...}.
   * Values with no services are left out; the endpoint only returns active records.
   * A JSON object from each value of the field to its services (datasources are services too), not a Map.
   */
  getResourcesGroupedByField(field: string): Observable<Record<string, Service[]>> {
    return this.http.get<Record<string, Service[]>>(this.node + `/services/by/${field}`);
  }

  getMyServiceProviders() {
    return this.http.get<Provider[]>(this.node + '/providers/my', this.options);
  }

  postService(service: Service) {
    return this.http.post<Service>(this.node + '/services', service, this.options);
  }

  getService(serviceId: string) {
    return this.http.get<Service>(this.node + `/services/${serviceId}`);
  }

  editService(service: Service) {
    return this.http.put<Service>(this.node + `/services/${service.id}`, service, this.options);
  }

  postDatasource(datasource: Datasource) {
    return this.http.post<Datasource>(this.node + '/datasources', datasource, this.options);
  }

  getDatasource(datasourceId: string) {
    return this.http.get<Datasource>(this.node + `/datasources/${datasourceId}`);
  }

  editDatasource(datasource: Datasource) {
    return this.http.put<Datasource>(this.node + `/datasources/${datasource.id}`, datasource, this.options);
  }

  // TODO: no history endpoint in new API
  getServiceHistory(serviceId: string) {
    return this.http.get<Paging<ServiceHistory>>(this.base + `/service/history/${serviceId}`);
  }

  getServiceOrDatasourceBundle(resourceId: string) {
    return this.http.get<Bundle<Service | Datasource>>(this.node + `/services/bundles/${resourceId}`, {...this.options, context: skipNotFoundRedirect()}).pipe(
      catchError(() => this.http.get<Bundle<Service | Datasource>>(this.node + `/datasources/bundles/${resourceId}`, this.options))
    );
  }

  verifyService(id: string, active: boolean, status: BundleStatus, comment?: string) {
    const action = status === 'rejected' ? 'reject' : 'approve';
    return this.http.post(this.node + `/services/bundles/${id}/${action}`, {comment}, this.options);
  }

  publishService(id: string, active: boolean, comment?: string) { // toggles active/inactive
    return this.http.post(this.node + `/services/bundles/${id}/${active ? 'activate' : 'deactivate'}`, {comment}, this.options);
  }

  deleteService(id: string) {
    return this.http.delete(this.node + `/services/${id}`, this.options);
  }

  verifyDatasource(id: string, active: boolean, status: BundleStatus, comment?: string) {
    const action = status === 'rejected' ? 'reject' : 'approve';
    return this.http.post(this.node + `/datasources/bundles/${id}/${action}`, {comment}, this.options);
  }

  publishDatasource(id: string, active: boolean, comment?: string) { // toggles active/inactive
    return this.http.post(this.node + `/datasources/bundles/${id}/${active ? 'activate' : 'deactivate'}`, {comment}, this.options);
  }

  deleteDatasource(id: string) {
    return this.http.delete(this.node + `/datasources/${id}`, this.options);
  }

  /** The datasource subprofile of a service, or null when it has none. */
  getDatasourceByServiceId(serviceId: string): Observable<Datasource | null> {
    const params = new HttpParams().set('serviceId', serviceId).set('quantity', '1');
    return this.http.get<Paging<Datasource>>(this.node + '/datasources', {params, withCredentials: true}).pipe(
      map(page => page.results?.[0] ?? null)
    );
  }
}
