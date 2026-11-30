import { HttpContext, HttpContextToken, HttpErrorResponse, HttpEvent, HttpHandler, HttpInterceptor, HttpRequest } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { EMPTY, Observable, throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { environment } from '../../environments/environment';

/**
 * Set on a request whose 404 the caller handles itself, as in resource-catalogue-ui-openaire, whose services this app
 * shares. This interceptor never redirects on a 404, so here it only keeps those services' calls the same.
 */
export const SKIP_NOT_FOUND_REDIRECT = new HttpContextToken<boolean>(() => false);
export const skipNotFoundRedirect = () => new HttpContext().set(SKIP_NOT_FOUND_REDIRECT, true);

/**
 * Handles failed API calls in one place. Every error reaches the caller as the original HttpErrorResponse, so each
 * page decides what to show (the search and service pages render their own error states). The interceptor only does
 * what is the same everywhere:
 *  - 403: show the forbidden page, except for the user-info call. That call is how the header finds out whether
 *    anyone is signed in, so an error there only means "signed out" and must never move the visitor to another page.
 *    (A 401 there is not handled either: it happens on every page load of an anonymous visitor, and the old
 *    `sessionStorage.clear()` would have wiped the compare list each time.)
 * Network failures (status 0) of the FAQ service, which is known to be unreliable, end quietly instead of erroring.
 *
 * It is a class registered under HTTP_INTERCEPTORS, not a functional interceptor: catalogue-ui provides its own
 * HttpClient with `withInterceptorsFromDi()`, and only DI-registered interceptors reach the requests it makes.
 */
@Injectable()
export class AuthenticationInterceptor implements HttpInterceptor {
  private readonly router = inject(Router);

  intercept(request: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    return next.handle(request).pipe(
      catchError((error: unknown) => {
        if (!(error instanceof HttpErrorResponse)) {
          return throwError(error);
        }
        if (error.status === 0 && request.url.startsWith(environment.FAQ_ENDPOINT)) {
          return EMPTY;
        }
        if (error.status === 403 && !request.url.includes('user/info')) {
          void this.router.navigate(['/forbidden']);
        }
        return throwError(error);
      }),
    );
  }
}
