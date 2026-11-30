import {ChangeDetectionStrategy, Component, inject, OnInit} from '@angular/core';
import {toSignal} from '@angular/core/rxjs-interop';
import {NavigationEnd, Router, RouterOutlet} from '@angular/router';
import {filter, map} from 'rxjs';
import {ScTopMenuComponent} from './shared/scholarly-commons/top-menu/top-menu.component';
import {ScFooterComponent} from './shared/scholarly-commons/footer/footer.component';
import {ScConsentBannerComponent} from './shared/scholarly-commons/consent/consent-banner.component';

@Component({
  selector: 'app-root',
  templateUrl: './app.component.html',
  styleUrl: './app.component.less',
  imports: [RouterOutlet, ScTopMenuComponent, ScFooterComponent, ScConsentBannerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class AppComponent implements OnInit {

  private readonly router = inject(Router);

  /** The provider and service dashboards have a 320px sidebar, so the footer moves right, as in resource-catalogue-ui-openaire. */
  readonly dashboardView = toSignal(this.router.events.pipe(
    filter((event): event is NavigationEnd => event instanceof NavigationEnd),
    map(event => event.urlAfterRedirects.includes('/dashboard'))
  ), {initialValue: false});

  ngOnInit() {
    this.router.events.subscribe((evt) => {
      if (!(evt instanceof NavigationEnd)) {
        return;
      }
      window.scrollTo(0, 0);
    });
  }

}
