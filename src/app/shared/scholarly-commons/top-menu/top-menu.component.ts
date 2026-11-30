import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { NgOptimizedImage } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter, map, startWith } from 'rxjs';
import { isBehindLogin } from '../../../services/auth.guard';
import { UserSessionService } from '../../../services/user-session.service';

// UIkit is loaded as a global script (see "scripts" in angular.json).
declare const UIkit: { offcanvas(selector: string): { hide(): void } };

@Component({
  selector: 'app-sc-top-menu',
  standalone: true,
  imports: [NgOptimizedImage, RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <header class="uk-navbar-container sc-top-menu">
      <div class="uk-container uk-container-expand sc-top-menu__bar">
        <a routerLink="/home" class="sc-top-menu__logo-link">
          <img
            ngSrc="assets/images/scholarly-commons-logo.svg"
            alt="EOSC Node Scholarly Commons"
            width="447"
            height="50"
            priority
            class="uk-responsive-width sc-top-menu__logo"
          />
        </a>
        <!-- The eight links and the Login button need about 1330px next to the logo, so the menu becomes a drawer below
             1340px (the switch is in the LESS file: UIkit's @l is 1200px). -->
        <nav class="sc-top-menu__desktop uk-flex uk-flex-middle uk-flex-wrap uk-margin-auto-left sc-top-menu__nav" aria-label="Main">
          @for (link of links; track link.path) {
            <a [routerLink]="link.path" routerLinkActive="sc-top-menu__link--active"
               [routerLinkActiveOptions]="{ exact: false }" class="sc-top-menu__link">
              {{ link.label }}
            </a>
          }
        </nav>
        <!-- While the user-info call is pending neither branch renders, so "Login" does not flash for a signed-in user. -->
        <div class="sc-top-menu__desktop uk-flex-none sc-top-menu__account">
          @if (session.user(); as user) {
            <!-- The button shows only the avatar, so the name is its label and tooltip. -->
            <button type="button" class="uk-button uk-button-text sc-top-menu__account-trigger"
                    [attr.aria-label]="session.displayName()" [attr.title]="session.displayName()">
              @if (session.initials(); as initials) {
                <span class="uk-border-circle uk-text-bold sc-top-menu__avatar" aria-hidden="true">{{ initials }}</span>
              } @else {
                <span uk-icon="icon: user"></span>
              }
            </button>
            <div class="uk-width-medium uk-background-default uk-box-shadow-medium uk-border-rounded"
                 uk-dropdown="mode: click; pos: bottom-right; offset: 8">
              <div class="uk-grid-small uk-flex-middle uk-flex-nowrap" uk-grid>
                <div class="uk-width-auto">
                  @if (session.initials(); as initials) {
                    <span class="uk-border-circle uk-text-bold sc-top-menu__avatar" aria-hidden="true">{{ initials }}</span>
                  } @else {
                    <span uk-icon="icon: user; ratio: 1.5"></span>
                  }
                </div>
                <div class="uk-width-expand">
                  <div class="uk-text-bold uk-text-truncate sc-top-menu__account-name">{{ session.displayName() }}</div>
                  @if (user.email) {
                    <div class="uk-text-meta uk-text-truncate sc-top-menu__account-email" [attr.title]="user.email">{{ user.email }}</div>
                  }
                </div>
              </div>
              <hr class="uk-margin-small">
              <ul class="uk-nav uk-dropdown-nav">
                @if (isAdmin()) {
                  <li>
                    <a routerLink="/admin" class="uk-flex uk-flex-middle">
                      <span uk-icon="icon: cog" class="uk-margin-small-right"></span>Administration
                    </a>
                  </li>
                }
                <li>
                  <a [href]="logoutUrl()" class="uk-flex uk-flex-middle">
                    <span uk-icon="icon: sign-out" class="uk-margin-small-right"></span>Logout
                  </a>
                </li>
              </ul>
            </div>
          } @else if (!session.isLoading()) {
            <button type="button" class="uk-button uk-button-small sc-top-menu__login" (click)="session.login()">Login</button>
          }
        </div>

        <button type="button" class="uk-icon-button sc-top-menu__mobile sc-top-menu__toggle" uk-icon="icon: menu; ratio: 1.2"
                uk-toggle="target: #sc-menu-offcanvas" aria-label="Open menu">
        </button>
      </div>

      <div id="sc-menu-offcanvas" class="sc-top-menu__drawer" uk-offcanvas="overlay: true; flip: true">
        <div class="uk-offcanvas-bar">
          <button type="button" class="uk-offcanvas-close" uk-close aria-label="Close menu"></button>
          <nav aria-label="Main">
            <ul class="uk-nav uk-nav-default">
              @for (link of links; track link.path) {
                <li routerLinkActive="uk-active" [routerLinkActiveOptions]="{ exact: false }">
                  <a [routerLink]="link.path" (click)="closeMenu()">{{ link.label }}</a>
                </li>
              }
            </ul>
          </nav>
          <nav aria-label="Account">
            <ul class="uk-nav uk-nav-default">
              <li class="uk-nav-divider"></li>
              @if (session.user(); as user) {
                <li class="uk-nav-header">{{ session.displayName() }}</li>
                @if (user.email) {
                  <li class="uk-text-meta uk-margin-small-left">{{ user.email }}</li>
                }
                @if (isAdmin()) {
                  <li><a routerLink="/admin" (click)="closeMenu()">Administration</a></li>
                }
                <li><a [href]="logoutUrl()">Logout</a></li>
              } @else if (!session.isLoading()) {
                <li><button type="button" class="uk-button uk-button-small sc-top-menu__login" (click)="session.login()">Login</button></li>
              }
            </ul>
          </nav>
        </div>
      </div>
    </header>
  `,
  styleUrl: './top-menu.component.less',
})
export class ScTopMenuComponent {
  protected readonly session = inject(UserSessionService);
  private readonly router = inject(Router);

  /** The roles that may open the administration pages, as in resource-catalogue-ui-openaire's menu. */
  protected readonly isAdmin = computed(() =>
    !!this.session.user()?.roles?.some((role) => role === 'ADMIN' || role === 'ONBOARDING_TEAM'));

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
