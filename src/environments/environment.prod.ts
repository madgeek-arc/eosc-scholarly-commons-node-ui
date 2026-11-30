export const environment = {
  production: true,
  beta: false,
  MATOMO_URL: 'https://analytics.openaire.eu/',
  MATOMO_SITE: 147,
  FAQ_ENDPOINT: '/faq/api',
  API_ENDPOINT: '/api',
  // Read by the provider form, ported from resource-catalogue-ui-openaire, with the values it has there.
  hasUserConsent: false,
  privacyPolicyURL: '',
  // Public address of the Joomla site behind the iframe pages (no trailing slash). Keep in line with PROXY_PAGES_ENDPOINT.
  JOOMLA_SITE_ORIGIN: 'https://innovation.openaire.eu',
  STATS_ENDPOINT: 'https://providers.eosc-portal.eu/stats-api/',
  API_TOKEN_ENDPOINT: '',
  AAI_LOGIN: '/oauth2/authorization/openaire',
  AAI_LOGOUT: '/logout',
  projectName: 'OpenAIRE Catalogue',
  projectMail: 'example@oac.eu',
  serviceORresource: 'Resource',
  marketplaceBaseURL: '',
  showHelpContent: false,
  sentry: {
    dsn: 'https://c14ac91c2adaafb644a200288035d5d2@sentry.vereniki.athenarc.gr/6',
    environment: 'production',
    tracesSampleRate: 0.05,
    replaysSessionSampleRate: 0.0,
    replaysOnErrorSampleRate: 1.0
  },
  disableSentry: false
};
