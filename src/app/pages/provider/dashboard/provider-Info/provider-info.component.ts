import {ChangeDetectionStrategy, Component, computed, inject, Signal} from '@angular/core';
import {toSignal} from '@angular/core/rxjs-interop';
import {ROUTER_OUTLET_DATA} from '@angular/router';
import {EMPTY} from 'rxjs';
import {catchError} from 'rxjs/operators';
import {ProviderBundle} from '../../../../entities/eic-model';
import {ResourceService} from '../../../../services/resource.service';

function withoutBlanks(values: (string | null)[] | null | undefined): string[] {
  return (values ?? []).filter((value): value is string => !!value?.trim());
}

@Component({
  selector: 'app-provider-info',
  templateUrl: 'provider-info.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class ProviderInfoComponent {
  /** ProviderDashboardComponent passes the provider through its router outlet, which it only shows once the provider has loaded. */
  private bundle = inject(ROUTER_OUTLET_DATA) as Signal<ProviderBundle>;
  readonly currentProvider = computed(() => this.bundle().provider);
  /** The lists shown as "-" when they have no values. Some stored providers hold a blank entry instead of an empty list. */
  readonly lists = computed(() => {
    const {certifications, participatingCountries, affiliations, nationalRoadmaps} = this.currentProvider();
    return {
      certifications: withoutBlanks(certifications),
      participatingCountries: withoutBlanks(participatingCountries),
      affiliations: withoutBlanks(affiliations),
      nationalRoadmaps: withoutBlanks(nationalRoadmaps)
    };
  });

  readonly vocabularyMap = toSignal(inject(ResourceService).getUiVocabularies().pipe(
    catchError(() => EMPTY)
  ), {initialValue: null});

  getVocabularyName(vocabularyType: string, id: string): string | undefined {
    return this.vocabularyMap()?.[vocabularyType].find(vocabulary => vocabulary.id === id)?.name;
  }
}
