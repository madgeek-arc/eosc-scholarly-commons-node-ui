import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { CommonModule } from '@angular/common';
import { ForbiddenPageComponent } from './shared/forbidden-page/forbidden-page.component';
import { NotFoundPageComponent } from './shared/not-found-page/not-found-page.component';
import { IFRAME_PAGE_ROUTES } from './pages/scholarly-commons/iframe-page/iframe-pages.routes';
import { authGuard } from './services/auth.guard';

// The dynamic form pulls in catalogue-ui, the rich text editor and the date picker: keep them out of the main bundle.
const loadFormsComponent = () => import('./pages/forms/forms.component').then(m => m.FormsComponent);

const appRoutes: Routes = [
  {
    path: '',
    redirectTo: '/home',
    pathMatch: 'full'
  },
  // home, about, how-to-start, use-cases, news, training, terms-and-policies, join, contact, cookie-policy:
  // Joomla pages in an iframe
  ...IFRAME_PAGE_ROUTES,
  // The service and datasource forms (the provider form is in provider.routes.ts), as in resource-catalogue-ui-openaire.
  {
    path: 'provider/:providerId/service/add',
    title: 'Add service',
    loadComponent: loadFormsComponent,
    canActivate: [authGuard],
    data: {
      breadcrumb: 'add service',
      noindex: true
    }
  },
  {
    path: 'service/edit/:resourceId',
    title: 'Edit service',
    loadComponent: loadFormsComponent,
    canActivate: [authGuard],
    data: {
      breadcrumb: 'edit service',
      noindex: true
    }
  },
  {
    path: ':resourceType/subprofile/add/:resourceId',
    title: 'Add datasource',
    loadComponent: loadFormsComponent,
    canActivate: [authGuard],
    data: {
      breadcrumb: 'add datasource',
      noindex: true
    }
  },
  {
    path: ':resourceType/subprofile/edit/:datasourceId',
    title: 'Edit datasource',
    loadComponent: loadFormsComponent,
    canActivate: [authGuard],
    data: {
      breadcrumb: 'edit datasource',
      noindex: true
    }
  },
  // {
  //   path: 'form',
  //   loadComponent: loadFormsComponent,
  //   // canActivate: [authGuard],
  //   data: {
  //     breadcrumb: 'forms'
  //   }
  // },

  {
    path: 'admin',
    title: 'Administration',
    loadChildren: () => import('./pages/admin-dashboard/admin.routes').then(m => m.ADMIN_ROUTES),
    canActivate: [authGuard],
    data: {
      noindex: true
    }
  },

  // The provider and service dashboards, the provider form and the invitation link, as in resource-catalogue-ui-openaire.
  {
    path: 'provider',
    title: 'Provider',
    loadChildren: () => import('./pages/provider/provider.routes').then(m => m.PROVIDER_ROUTES),
    canActivate: [authGuard],
    data: {
      noindex: true
    }
  },
  {
    path: 'service-dashboard',
    title: 'Service dashboard',
    loadChildren: () => import('./pages/service-dashboard/service-dashboard.routes').then(m => m.SERVICE_DASHBOARD_ROUTES),
    canActivate: [authGuard],
    data: {
      noindex: true
    }
  },
  {
    path: 'join/:token',
    title: 'Join',
    loadComponent: () => import('./pages/provider/join/provider-join.component').then(m => m.ProviderJoinComponent),
    canActivate: [authGuard],
    data: {
      noindex: true
    }
  },
  {
    path: 'discover',
    title: 'Discover services',
    loadComponent: () => import('./pages/scholarly-commons/search/search.component').then(m => m.ScSearchComponent),
    data: {
      breadcrumb: 'Discover'
    }
  },
  {
    path: 'discover/service/:id',
    // Replaced by the service name once it has loaded (see ScServiceDetailComponent).
    title: 'Service',
    loadComponent: () => import('./pages/scholarly-commons/service-detail/service-detail.component').then(m => m.ScServiceDetailComponent),
    data: {
      breadcrumb: 'Service'
    }
  },
  {
    path: 'forbidden',
    title: 'Forbidden',
    component: ForbiddenPageComponent,
    data: {
      breadcrumb: 'Forbidden',
      noindex: true
    }
  },
  {
    path: 'notFound',
    title: 'Page not found',
    component: NotFoundPageComponent,
    data: {
      breadcrumb: 'Not Found',
      noindex: true
    }
  },
  {
    path: '**',
    redirectTo: 'notFound',
    pathMatch: 'full',
    data: {
      breadcrumb: 'Not Found'
    }
  }
];

@NgModule({
  imports: [
    CommonModule,
    RouterModule.forRoot(appRoutes,
      {
    // scrollPositionRestoration: 'enabled',
    scrollPositionRestoration: 'disabled',
    onSameUrlNavigation: 'reload'
})
  ],
  declarations: [],
  exports: [RouterModule]
})

export class AppRoutingModule {
}
