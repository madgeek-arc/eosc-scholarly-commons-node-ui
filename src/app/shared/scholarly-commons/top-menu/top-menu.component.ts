import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, viewChild } from '@angular/core';
import { NgOptimizedImage, ViewportScroller } from '@angular/common';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { catchError, filter, map, of, startWith, switchMap } from 'rxjs';
import { Provider } from '../../../entities/eic-model';
import { isBehindLogin } from '../../../services/auth.guard';
import { UserSessionService } from '../../../services/user-session.service';
import { UserService } from '../../../services/user.service';

// UIkit is loaded as a global script (see "scripts" in angular.json).
declare const UIkit: { offcanvas(selector: string): { hide(): void } };

@Component({
  selector: 'app-sc-top-menu',
  standalone: true,
  imports: [NgOptimizedImage, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './top-menu.component.html',
  styleUrl: './top-menu.component.less',
})
export class ScTopMenuComponent {
  protected readonly session = inject(UserSessionService);
  private readonly router = inject(Router);
  private readonly userService = inject(UserService);
  private readonly header = viewChild.required<ElementRef<HTMLElement>>('header');

  constructor() {
    // The header is sticky, so an in-page jump (ViewportScroller.scrollToAnchor, such as the search page's scroll to
    // its results) has to stop below it rather than at the top of the window, where the header would cover it.
    // Read at each jump, since the header's height changes with the window.
    inject(ViewportScroller).setOffset(() => [0, this.header().nativeElement.getBoundingClientRect().height]);
  }

  /** The roles that may open the administration pages, as in resource-catalogue-ui-openaire's menu. */
  protected readonly isAdmin = computed(() =>
    !!this.session.user()?.roles?.some((role) => role === 'ADMIN' || role === 'ONBOARDING_TEAM'));

  /** The providers the signed-in user manages; switchMap drops an answer that belongs to a previous user. */
  protected readonly myProviders = toSignal(
    toObservable(this.session.user).pipe(
      switchMap((user) => user === null ? of([] as Provider[]) : this.userService.getMyProviders().pipe(
        catchError(() => of([] as Provider[])),
      )),
    ),
    {initialValue: [] as Provider[]},
  );

  /** Logout brings the user back to the page they are on, or to home when that page needs a login. */
  protected readonly logoutUrl = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      startWith(null),
      map(() => this.session.logoutUrl(isBehindLogin(this.router.routerState.snapshot.root) ? '/home' : this.router.url)),
    ),
    {requireSync: true},
  );

  // Paths of the iframe pages live in pages/scholarly-commons/iframe-page/iframe-pages.routes.ts
  protected readonly links = [
    {label: 'About', path: '/about'},
    {label: 'Services', path: '/discover'},
    {label: 'How to start', path: '/how-to-start'},
    {label: 'Use Cases', path: '/use-cases'},
    {label: 'News', path: '/news'},
    {label: 'Training', path: '/training'},
    {label: 'Terms & Policies', path: '/terms-and-policies'},
    {label: 'Join', path: '/join'},
  ] as const;

  // The router swaps the page without a reload, so the drawer has to be closed by hand once a link is chosen.
  protected closeMenu(): void {
    UIkit.offcanvas('#sc-menu-offcanvas').hide();
  }
}
