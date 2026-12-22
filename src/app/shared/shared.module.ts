import {NgModule} from '@angular/core';
import {PremiumSortFacetValuesPipe, PremiumSortPipe} from './pipes/premium-sort.pipe';
import { EmailModalComponent } from './email-modal/email-modal.component';

@NgModule({
  imports: [
    PremiumSortPipe,
    PremiumSortFacetValuesPipe,
    EmailModalComponent,
  ],
  exports: [
    PremiumSortPipe,
    PremiumSortFacetValuesPipe,
    EmailModalComponent,
  ]
})
export class SharedModule {
}
