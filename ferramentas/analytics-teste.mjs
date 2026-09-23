// Os testes não enviam visitas fictícias à propriedade de produção.
export const TAG_URL = 'https://www.googletagmanager.com/gtag/js?id=G-J1MTJLNVRS';
export async function isolarAnalytics(context) {
  await context.route(TAG_URL, route => route.fulfill({
    contentType: 'application/javascript', body: 'window.__tagAnalyticsCarregada = true;',
  }));
  await context.route(/^https:\/\/([a-z0-9-]+\.)*(google-analytics\.com|analytics\.google\.com)\//,
    route => route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } }));
  await context.route(/^https:\/\/([a-z0-9-]+\.)*(googleadservices\.com|doubleclick\.net|googlesyndication\.com)\//,
    route => route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*' } }));
}
