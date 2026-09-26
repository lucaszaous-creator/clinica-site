import { chromium, firefox, webkit, devices } from 'playwright';
import { isolarAnalytics, TAG_URL } from './analytics-teste.mjs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

// Run against the same Nginx and package used for publication. No site JS required.
const BASE = process.env.BASE ?? 'http://127.0.0.1:8099';
const localTestTLS = process.env.TEST_TLS === '1';
if (localTestTLS && BASE !== 'https://127.0.0.1:8443') throw Error('Certificado de teste permitido somente no proxy loopback do CI');
const routes = [...(await readFile('publico/sitemap.xml', 'utf8')).matchAll(/<loc>(.*?)<\/loc>/g)]
  .map(m => new URL(m[1]).pathname).concat('/404.html');
if (routes.length < 2 || new Set(routes).size !== routes.length) throw Error('Sitemap inválido');
const sizes = [
  [320,568], [360,640], [375,667], [390,844], [412,915], [430,932],
  [543,800], [544,800], [545,800], [600,960], [768,1024], [800,1280], [820,1180], [834,1194],
  [895,600], [896,600], [897,600], [912,1368], [1024,768],
  [1151,800], [1152,800], [1153,800], [1280,800], [1366,768], [1440,900], [1920,1080], [2560,1440],
  [568,320], [667,375], [844,390], [1024,600], [1366,1024],
];
const stressSizes = [[320,900], [768,1024], [1280,800]];
const engines = { webkit, chromium, firefox };
const failures = [], results = [], flows = [], versions = {};
await mkdir('artifacts/responsividade', { recursive: true });

async function prepare(page, route, mode) {
  const trace = (stage) => { if (mode !== 'normal') console.log(JSON.stringify({ stage, mode, route })); };
  trace('navigate');
  const response = await page.goto(BASE + route, { waitUntil: 'load' });
  if (response.status() !== (route === '/404.html' ? 404 : 200)) throw Error(`HTTP ${response.status()}`);
  trace('fonts');
  await page.waitForFunction(() => document.fonts.status === 'loaded', undefined, { timeout: 15000 });
  const styled = await page.evaluate(() => [...document.styleSheets].some(sheet => sheet.href?.includes('/estatico/css/site.css') && sheet.cssRules.length > 0));
  if (!styled) throw Error('Folha de estilos não carregada; verificar transporte/CSP antes de avaliar o layout');
  // Enlarge actual computed text sizes; do not use CSS zoom or deviceScaleFactor,
  // neither of which is a test of text-only enlargement.
  trace('resize');
  if (mode === 'texto-200') await page.evaluate(() => {
    const sizes = [...document.body.querySelectorAll('*'), document.body]
      .map(el => [el, parseFloat(getComputedStyle(el).fontSize)]);
    for (const [el, size] of sizes) el.style.setProperty('font-size', `${size * 2}px`, 'important');
  });
  if (mode === 'raiz-200') await page.evaluate(() => document.documentElement.style.fontSize = '200%');
  if (mode === 'espacamento') await page.evaluate(() => {
    for (const el of document.body.querySelectorAll('*')) {
      el.style.setProperty('line-height', '1.5', 'important');
      el.style.setProperty('letter-spacing', '.12em', 'important');
      el.style.setProperty('word-spacing', '.16em', 'important');
      if (el.tagName === 'P') el.style.setProperty('margin-bottom', '2em', 'important');
    }
  });
  trace('images');
  for (const img of await page.locator('img[loading="lazy"]').all()) {
    await img.scrollIntoViewIfNeeded();
    await page.waitForFunction(el => el.complete, await img.elementHandle());
  }
  await page.evaluate(() => scrollTo(0, 0));
  trace('ready');
}

async function inspect(page) {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const issues = [];
    const label = el => `${el.tagName.toLowerCase()}.${el.className || ''} ${(el.textContent || '').trim().slice(0,75)}`;
    if (document.documentElement.scrollWidth > width + 1) issues.push(`documento ${document.documentElement.scrollWidth}px > ${width}px`);
    const viewport = document.querySelector('meta[name="viewport"]')?.content || '';
    if (!/width=device-width/.test(viewport) || /user-scalable\s*=\s*no|maximum-scale\s*=\s*1(?:\D|$)/.test(viewport)) issues.push('viewport impede adaptação/zoom');
    for (const el of document.body.querySelectorAll('*')) {
      if (el.closest('.vga,.pular,svg,script,style')) continue;
      const closed = el.closest('details:not([open])');
      if (closed && el !== closed && !closed.querySelector('summary')?.contains(el)) continue;
      const r = el.getBoundingClientRect(), s = getComputedStyle(el);
      if (!r.width || !r.height || s.visibility === 'hidden' || s.display === 'none') continue;
      if (r.left < -1 || r.right > width + 1) issues.push(`fora da tela: ${label(el)} (${r.left.toFixed(1)}..${r.right.toFixed(1)})`);
      if (el.tagName === 'IMG' && (!el.complete || !el.naturalWidth)) issues.push(`imagem não carregada: ${el.getAttribute('src')}`);
      // Range detects text hidden by an overflow container even if the document
      // itself has no scrollbar. Exclude decorative icons and closed answers.
      for (const node of el.childNodes) {
        if (node.nodeType !== Node.TEXT_NODE || !node.textContent.trim()) continue;
        const range = document.createRange(); range.selectNodeContents(node);
        for (const t of range.getClientRects()) {
          if (!t.width || !t.height) continue;
          if (t.left < -1 || t.right > width + 1) issues.push(`texto fora da tela: ${label(el)}`);
          for (let ancestor = el; ancestor && ancestor !== document.body; ancestor = ancestor.parentElement) {
            const a = ancestor.getBoundingClientRect(), css = getComputedStyle(ancestor);
            if (['hidden','clip','auto','scroll'].includes(css.overflowX) && (t.left < a.left - 2 || t.right > a.right + 2)) issues.push(`texto cortado horizontalmente: ${label(el)}`);
            if (['hidden','clip'].includes(css.overflowY) && (t.top < a.top - 3 || t.bottom > a.bottom + 3)) issues.push(`texto cortado verticalmente: ${label(el)}`);
          }
        }
      }
    }
    return [...new Set(issues)];
  });
}

async function audit(page, engine, mode, width, height, route) {
  const before = failures.length;
  const key = `${engine}/${mode}/${width}x${height}${route}`;
  if (mode !== 'normal') console.log(JSON.stringify({ checking: key }));
  try {
    await prepare(page, route, mode);
    const issues = await inspect(page);
    if (mode !== 'normal') console.log(JSON.stringify({ inspected: key, issues: issues.length }));
    failures.push(...issues.map(issue => ({ key, issue })));
    // Opening every answer must also preserve layout and content.
    if (await page.locator('details').count()) {
      await page.locator('details').evaluateAll(els => els.forEach(el => el.open = true));
      failures.push(...(await inspect(page)).map(issue => ({ key, issue: `FAQ aberta: ${issue}` })));
    }
    if (failures.length > before) await page.screenshot({ path: `artifacts/responsividade/falha-${results.length}.png`, fullPage: true });
    else if (mode === 'normal' && [320,768,1366].includes(width) && ['/','/a-clinica/','/atendimento/'].includes(route)) {
      await page.screenshot({ path: `artifacts/responsividade/${engine}-${width}-${route.replaceAll('/','') || 'inicio'}.png`, fullPage: true });
    }
  } catch (error) { failures.push({ key, issue: error.message }); }
  results.push({ engine, mode, width, height, route, passed: failures.length === before });
}

async function reachable(link) {
  await link.scrollIntoViewIfNeeded();
  const available = await link.evaluate(el => [...el.getClientRects()].some(r => {
    const left = Math.max(0, r.left), right = Math.min(innerWidth, r.right);
    const top = Math.max(0, r.top), bottom = Math.min(innerHeight, r.bottom);
    if (right <= left || bottom <= top) return false;
    const hit = document.elementFromPoint((left + right) / 2, (top + bottom) / 2);
    return hit === el || el.contains(hit);
  }));
  if (!available) throw Error(`Link encoberto ou fora da tela: ${await link.textContent()}`);
}

async function interactions(browser, engine, options, name, mode = 'normal', attempt = 0) {
  const context = await browser.newContext({ reducedMotion: 'reduce', ...options, ignoreHTTPSErrors: localTestTLS });
  await isolarAnalytics(context);
  const page = await context.newPage(); page.setDefaultTimeout(6000); page.setDefaultNavigationTimeout(20000);
  const key = `${engine}/${name}`;
  context.on('request', request => {
    if (new URL(request.url()).origin !== new URL(BASE).origin && request.url() !== TAG_URL) failures.push({ key, issue: `Requisição externa inesperada: ${request.url()}` });
  });
  try {
    await prepare(page, '/', mode);
    await page.keyboard.press('Tab');
    if (!await page.locator('.pular').evaluate(el => el === document.activeElement)) throw Error('Primeiro foco não é Pular para conteúdo');
    await page.keyboard.press('Enter');
    if (!await page.locator('#conteudo').evaluate(el => el === document.activeElement)) throw Error('Pular não transfere o foco');
    const nav = page.getByRole('navigation', { name: 'Principal', exact: true });
    // Hit testing verifies availability without dispatching a click. WebKit's
    // trial-click interception can fail when page JavaScript is disabled.
    for (const link of await nav.getByRole('link').all()) await reachable(link);
    await nav.getByRole('link', { name: 'Contato', exact: true }).click();
    if (!page.url().endsWith('/contato/')) throw Error('Contato não abriu');
    if (mode !== 'normal') await prepare(page, '/contato/', mode);
    const maps = page.getByRole('link', { name: 'Abrir no Google Maps', exact: true });
    if (await maps.getAttribute('href') !== 'https://share.google/917RfsL9sAeewtNC8') throw Error('Mapa incorreto');
    await reachable(maps);
    await prepare(page, '/atendimento/', mode);
    const schedule = page.getByRole('link', { name: 'Agendar pelo WhatsApp', exact: true });
    if (await schedule.getAttribute('href') !== 'https://wa.me/5522999577446') throw Error('WhatsApp incorreto');
    await reachable(schedule);
    for (const detail of await page.locator('details').all()) {
      const summary = detail.locator('summary');
      if (options.hasTouch) await summary.tap(); else await summary.press('Enter');
      if (await detail.getAttribute('open') === null) throw Error('Pergunta não abriu');
      await summary.press('Space');
      if (await detail.getAttribute('open') !== null) throw Error('Pergunta não fechou');
    }
    const index = page.getByRole('navigation', { name: 'Nesta página', exact: true });
    for (const link of await index.getByRole('link').all()) {
      const href = await link.getAttribute('href');
      await link.click();
      const target = page.locator(href);
      const visible = await target.evaluate(el => {
        const r = el.getBoundingClientRect();
        const header = document.querySelector('.topo');
        const h = getComputedStyle(header).position === 'sticky' ? header.getBoundingClientRect().bottom : 0;
        return r.top >= h - 1 && r.top < innerHeight;
      });
      if (!visible) throw Error(`Seção ${href} encoberta após usar índice`);
    }
    flows.push({ key, passed: true });
  } catch (error) {
    // A single WebKit transport failure can abort navigation after thousands of
    // successful checks. Repeat this complete flow in a fresh context once.
    if (engine === 'webkit' && attempt === 0 && /^page\.goto: WebKit encountered an internal error/.test(error.message)) {
      await context.close();
      console.log(JSON.stringify({ key, retry: 'webkit-navigation-internal-error' }));
      return interactions(browser, engine, options, name, mode, 1);
    }
    failures.push({ key, issue: error.message }); flows.push({ key, passed: false });
  }
  await context.close();
}

for (const [engine, launcher] of Object.entries(engines)) {
  if (process.env.ENGINE && process.env.ENGINE !== engine) continue;
  const browser = await launcher.launch();
  versions[engine] = browser.version();
  const context = await browser.newContext({ reducedMotion: 'reduce', ignoreHTTPSErrors: localTestTLS });
  await isolarAnalytics(context);
  const page = await context.newPage(); page.setDefaultTimeout(6000); page.setDefaultNavigationTimeout(20000);
  page.on('pageerror', error => failures.push({ key: `${engine}:${page.url()}`, issue: error.message }));
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    for (const route of routes) await audit(page, engine, 'normal', width, height, route);
    console.log(JSON.stringify({ engine, viewport: `${width}x${height}`, completed: results.length, failures: failures.length }));
  }
  for (const mode of ['texto-200','raiz-200','espacamento']) {
    for (const [width, height] of stressSizes) {
      await page.setViewportSize({ width, height });
      for (const route of routes) await audit(page, engine, mode, width, height, route);
    }
  }
  await context.close();
  for (const [width, height] of [[320,568],[768,1024],[1024,600],[1366,768],[844,390]]) {
    await interactions(browser, engine, { viewport: { width, height } }, `${width}x${height}`);
  }
  await interactions(browser, engine, { viewport: { width: 390, height: 844 }, javaScriptEnabled: false }, 'sem-javascript');
  for (const mode of ['texto-200','raiz-200','espacamento']) {
    for (const [width,height] of stressSizes) {
      await interactions(browser, engine, { viewport: { width,height } }, `${mode}-${width}x${height}`, mode);
    }
  }
  if (engine !== 'firefox') {
    for (const device of ['iPhone 13','iPhone 13 landscape','Pixel 7','iPad (gen 7)','iPad (gen 7) landscape']) {
      const config = devices[device];
      if (!config) throw Error(`Dispositivo desconhecido: ${device}`);
      const mobileContext = await browser.newContext({ ...config, reducedMotion: 'reduce', ignoreHTTPSErrors: localTestTLS });
      await isolarAnalytics(mobileContext);
      const mobilePage = await mobileContext.newPage();
      for (const route of routes) await audit(mobilePage, engine, device, config.viewport.width, config.viewport.height, route);
      await mobileContext.close();
      await interactions(browser, engine, config, device);
    }
  }
  await browser.close();
  console.log(JSON.stringify({ engine, checks: results.filter(r => r.engine === engine).length, failures: failures.length }));
}
const report = { base: BASE, localTestTLS, pages: routes.length, versions, sizes, stressSizes, checks: results.length, flowChecks: flows.length, failures, results, flows };
await writeFile('artifacts/auditoria-responsividade.json', JSON.stringify(report, null, 2));
// Logs survive even when GitHub's optional artifact quota is full.
console.log(JSON.stringify({ pages: routes.length, versions, checks: results.length, flowChecks: flows.length, failures }, null, 2));
// Let stdout drain, including a long failure report, before Node exits.
process.exitCode = failures.length ? 1 : 0;
