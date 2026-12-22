import {TestBed} from '@angular/core/testing';
import {ActivatedRouteSnapshot, Router, provideRouter} from '@angular/router';
import {beforeEach, describe, expect, it, vi} from 'vitest';
import {signal} from '@angular/core';
import {UserSessionService} from '../../services/user-session.service';
import {FormsComponent} from '../forms/forms.component';
import {PROVIDER_ROUTES} from './provider.routes';

describe('provider routes', () => {
  const login = vi.fn();

  const setUp = (signedIn: boolean) => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{path: 'provider', loadChildren: () => PROVIDER_ROUTES}]),
        {provide: UserSessionService, useValue: {isLoading: signal(false), isSignedIn: signal(signedIn), login}}
      ]
    });
    return TestBed.inject(Router);
  };

  const leaf = (router: Router): ActivatedRouteSnapshot => {
    let route = router.routerState.snapshot.root;
    while (route.firstChild) {
      route = route.firstChild;
    }
    return route;
  };

  const open = async (router: Router, url: string) => {
    const navigation = router.navigateByUrl(url);
    TestBed.tick();
    return navigation;
  };

  beforeEach(() => login.mockReset());

  it.each(['/provider/add', '/provider/p1/update'])('%s opens the dynamic form', async url => {
    const router = setUp(true);

    await open(router, url);

    expect(router.url).toBe(url);
    expect(leaf(router).component).toBe(FormsComponent);
  });

  // FormsComponent reads the provider to edit from its own route, under the componentless :providerId one.
  it('gives the provider edit page the id of the provider', async () => {
    const router = setUp(true);

    await open(router, '/provider/p1/update');

    expect(leaf(router).paramMap.get('providerId')).toBe('p1');
  });

  it.each(['/provider/add', '/provider/p1/update'])('signed out, %s asks the visitor to log in', async url => {
    const router = setUp(false);

    expect(await open(router, url)).toBe(false);
    expect(login).toHaveBeenCalledWith(url);
  });
});
