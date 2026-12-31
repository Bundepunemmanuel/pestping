import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildSnapshotSummary,
  fetchRestaurantHistoryByCamis,
  mergeRestaurantRecords,
} from './scripts/collect.js';
import {
  BOROUGH_SLUGS,
  FIVE_BOROUGHS,
  REGIONS,
  boroughToSlug,
  buildDirectorySeo,
  buildRestaurantSeo,
  buildStaticPageSeo,
  escapeHtml,
  renderBoroughsHtml,
  renderDetailHtml,
  renderDirectoryHtml,
  renderGuideHtml,
  renderNotFoundHtml,
} from './shared/views.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const PUBLIC_DIR = path.join(__dirname, 'public');
const SHARED_DIR = path.join(__dirname, 'shared');
const DATA_DIR = path.join(__dirname, 'data');

let cachedLatestSnapshot = null;
let cachedMasterSnapshot = null;
let lastSyncAt = 0;
let indexHtmlTemplate = null;
const restaurantHistoryCache = new Map();

async function readJsonSafe(filePath) {
  try {
    const raw = await fs.readFile(filePath, 'utf8');
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

async function getSnapshots() {
  const now = Date.now();
  if (cachedLatestSnapshot && now - lastSyncAt < 1000 * 60 * 5) {
    return {
      latest: cachedLatestSnapshot,
      master: cachedMasterSnapshot || cachedLatestSnapshot,
    };
  }

  const diskLatest = await readJsonSafe(path.join(DATA_DIR, 'latest.json'));
  const diskMaster = await readJsonSafe(path.join(DATA_DIR, 'restaurants.json'));
  const latestRecords = Array.isArray(diskLatest?.records) ? diskLatest.records : [];
  const existingMasterRecords = Array.isArray(diskMaster?.records)
    ? diskMaster.records
    : [];

  const today = new Date().toISOString().slice(0, 10);
  const latest =
    diskLatest && Array.isArray(diskLatest.records)
      ? diskLatest
      : buildSnapshotSummary(
          latestRecords,
          today,
          'NYC DOHMH · NY State DOH · Chicago CDPH · King County PH',
          null,
          today,
          'data/latest.json'
        );

  const mergedRecords = mergeRestaurantRecords(existingMasterRecords, latest.records);
  const master = buildSnapshotSummary(
    mergedRecords,
    latest.date || today,
    latest.source || 'NYC DOHMH · NY State DOH · Chicago CDPH · King County PH',
    null,
    latest.recordDate || latest.date || today,
    'data/restaurants.json'
  );

  cachedLatestSnapshot = latest;
  cachedMasterSnapshot = master;
  lastSyncAt = now;

  return { latest, master };
}

async function getFullRestaurantRecord(slugOrCamis) {
  const { latest, master } = await getSnapshots(false);
  const fromLocal =
    master.records.find((r) => r.slug === slugOrCamis || r.camis === slugOrCamis) ||
    latest.records.find((r) => r.slug === slugOrCamis || r.camis === slugOrCamis);

  const camisMatch = fromLocal?.camis || slugOrCamis.match(/(\d{6,10})$/)?.[1];
  if (!camisMatch) return fromLocal || null;

  const cached = restaurantHistoryCache.get(camisMatch);
  if (cached && Date.now() - cached.ts < 1000 * 60 * 30) {
    return cached.record;
  }

  try {
    const fullRecord = await fetchRestaurantHistoryByCamis(camisMatch);
    if (fullRecord) {
      restaurantHistoryCache.set(camisMatch, {
        ts: Date.now(),
        record: fullRecord,
      });
      return fullRecord;
    }
  } catch (err) {
    console.warn(
      `[PestPing] Could not fetch full history for CAMIS ${camisMatch}:`,
      err instanceof Error ? err.message : String(err)
    );
  }

  return fromLocal || null;
}

async function getIndexTemplate() {
  if (!indexHtmlTemplate) {
    indexHtmlTemplate = await fs.readFile(path.join(PUBLIC_DIR, 'index.html'), 'utf8');
  }
  return indexHtmlTemplate;
}

function getBaseUrl(req) {
  if (process.env.APP_URL) {
    return process.env.APP_URL.replace(/\/+$/, '');
  }
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
  const host = req.headers['x-forwarded-host'] || req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

async function renderPageShell({
  title,
  description,
  canonicalUrl,
  robots = 'index, follow',
  jsonLd,
  ssrHtml,
}) {
  const template = await getIndexTemplate();
  let ogImageUrl = '/og-image.jpg';
  try {
    ogImageUrl = `${new URL(canonicalUrl).origin}/og-image.jpg`;
  } catch {
    ogImageUrl = '/og-image.jpg';
  }

  return template
    .replace(
      /<meta\s+name="robots"\s+content="[\s\S]*?"\s*\/>/i,
      `<meta name="robots" content="${escapeHtml(robots)}" />`
    )
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtml(title)}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[\s\S]*?"\s*\/>/i,
      `<meta name="description" content="${escapeHtml(description)}" />`
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[\s\S]*?"\s*\/>/i,
      `<meta property="og:title" content="${escapeHtml(title)}" />`
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[\s\S]*?"\s*\/>/i,
      `<meta property="og:description" content="${escapeHtml(description)}" />`
    )
    .replace(
      /<meta\s+property="og:image"\s+content="[\s\S]*?"\s*\/>/i,
      `<meta property="og:image" content="${escapeHtml(ogImageUrl)}" />`
    )
    .replace(
      /<meta\s+name="twitter:image"\s+content="[\s\S]*?"\s*\/>/i,
      `<meta name="twitter:image" content="${escapeHtml(ogImageUrl)}" />`
    )
    .replace(
      /<meta\s+name="twitter:title"\s+content="[\s\S]*?"\s*\/>/i,
      `<meta name="twitter:title" content="${escapeHtml(title)}" />`
    )
    .replace(
      /<meta\s+name="twitter:description"\s+content="[\s\S]*?"\s*\/>/i,
      `<meta name="twitter:description" content="${escapeHtml(description)}" />`
    )
    .replace(
      /<link\s+rel="canonical"\s+href="[\s\S]*?"\s*\/>/i,
      `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`
    )
    .replace(
      /<meta\s+property="og:url"\s+content="[\s\S]*?"\s*\/>/i,
      `<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`
    )
    .replace(
      /<script id="structured-data" type="application\/ld\+json">[\s\S]*?<\/script>/i,
      `<script id="structured-data" type="application/ld+json">${JSON.stringify(
        jsonLd
      )}</script>`
    )
    .replace('<!--SSR_CONTENT-->', ssrHtml);
}

const app = express();
app.use(express.json());

// Canonical trailing-slash normalization (prevents duplicate URLs)
app.use((req, res, next) => {
  if (req.method === 'GET' && req.path.length > 1 && req.path.endsWith('/')) {
    const cleanPath = req.path.replace(/\/+$/, '');
    const qs = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
    return res.redirect(301, `${cleanPath}${qs}`);
  }
  return next();
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'pestping', stack: 'html-js' });
});

app.get('/api/inspections', async (req, res) => {
  if (req.query.refresh !== undefined) {
    return res.status(403).json({ error: 'Public data sync is disabled.' });
  }
  const { latest, master } = await getSnapshots();
  return res.json({ latest, totalIndexed: master.totalRestaurants });
});

app.all(['/api/sync', '/api/refresh', '/api/collect'], (_req, res) => {
  res.status(403).json({ error: 'Public data sync is disabled.' });
});

app.get('/api/restaurants/:slug', async (req, res) => {
  const record = await getFullRestaurantRecord(req.params.slug);
  if (!record) {
    return res.status(404).json({ error: 'Restaurant citation record not found' });
  }
  return res.json({ record });
});

app.get('/robots.txt', (req, res) => {
  const baseUrl = getBaseUrl(req);
  res
    .type('text/plain')
    .send(`User-agent: *\nAllow: /\nDisallow: /api/\nSitemap: ${baseUrl}/sitemap.xml\n`);
});

app.get('/sitemap.xml', async (req, res) => {
  const baseUrl = getBaseUrl(req);
  const { master } = await getSnapshots(false);

  const staticUrls = [
    {
      loc: `${baseUrl}/`,
      lastmod: master.latestInspectionDate || master.date,
      priority: '1.0',
    },
    {
      loc: `${baseUrl}/boroughs`,
      lastmod: master.latestInspectionDate || master.date,
      priority: '0.8',
    },
    {
      loc: `${baseUrl}/nyc-grading-guide`,
      lastmod: master.latestInspectionDate || master.date,
      priority: '0.8',
    },
    ...REGIONS.filter((r) => r.id !== 'All').map((reg) => ({
      loc: `${baseUrl}${reg.path}`,
      lastmod: master.latestInspectionDate || master.date,
      priority: '0.9',
    })),
    ...FIVE_BOROUGHS.map((boro) => ({
      loc: `${baseUrl}/borough/${boroughToSlug(boro)}`,
      lastmod: master.latestInspectionDate || master.date,
      priority: '0.85',
    })),
  ];

  const restaurantUrls = master.records.map((r) => ({
    loc: `${baseUrl}/restaurant/${encodeURIComponent(r.slug)}`,
    lastmod: r.latestInspectionDate || master.date,
    priority: '0.9',
  }));

  const xmlEntries = [...staticUrls, ...restaurantUrls]
    .map(
      (entry) =>
        `  <url>\n    <loc>${escapeHtml(entry.loc)}</loc>\n    <lastmod>${escapeHtml(
          entry.lastmod
        )}</lastmod>\n    <priority>${entry.priority}</priority>\n  </url>`
    )
    .join('\n');

  res
    .type('application/xml')
    .send(
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${xmlEntries}\n</urlset>\n`
    );
});

app.use('/shared', express.static(SHARED_DIR));
app.use(express.static(PUBLIC_DIR, { index: false }));

app.get('/', async (req, res) => {
  const { latest } = await getSnapshots(false);
  const baseUrl = getBaseUrl(req);
  const seo = buildDirectorySeo({ snapshot: latest });

  const html = await renderPageShell({
    title: seo.title,
    description: seo.description,
    canonicalUrl: `${baseUrl}/`,
    robots: 'index, follow',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: 'PestPing',
      applicationCategory: 'ReferenceApplication',
      operatingSystem: 'All',
      description: seo.description,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    },
    ssrHtml: renderDirectoryHtml(latest),
  });
  res.type('html').send(html);
});

app.get(['/nyc', '/ny-state', '/chicago', '/seattle'], async (req, res) => {
  const regionId = req.path.replace(/^\//, '');
  const { latest } = await getSnapshots(false);
  const baseUrl = getBaseUrl(req);
  const seo = buildDirectorySeo({ selectedRegion: regionId, snapshot: latest });

  const html = await renderPageShell({
    title: seo.title,
    description: seo.description,
    canonicalUrl: `${baseUrl}/${regionId}`,
    robots: 'index, follow',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: seo.title,
      description: seo.description,
      url: `${baseUrl}/${regionId}`,
    },
    ssrHtml: renderDirectoryHtml(latest, {
      selectedRegion: regionId,
    }),
  });
  res.type('html').send(html);
});

app.get('/boroughs', async (req, res) => {
  const { latest } = await getSnapshots(false);
  const baseUrl = getBaseUrl(req);
  const seo = buildStaticPageSeo('boroughs');

  const html = await renderPageShell({
    title: seo.title,
    description: seo.description,
    canonicalUrl: `${baseUrl}/boroughs`,
    robots: 'index, follow',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: seo.title,
      description: seo.description,
      url: `${baseUrl}/boroughs`,
    },
    ssrHtml: renderBoroughsHtml(latest),
  });
  res.type('html').send(html);
});

app.get('/nyc-grading-guide', async (req, res) => {
  const baseUrl = getBaseUrl(req);
  const seo = buildStaticPageSeo('guide');

  const html = await renderPageShell({
    title: seo.title,
    description: seo.description,
    canonicalUrl: `${baseUrl}/nyc-grading-guide`,
    robots: 'index, follow',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: seo.title,
      description: seo.description,
      url: `${baseUrl}/nyc-grading-guide`,
    },
    ssrHtml: renderGuideHtml(),
  });
  res.type('html').send(html);
});

app.get('/borough/:slug', async (req, res) => {
  const boro = BOROUGH_SLUGS[req.params.slug.toLowerCase()];
  const baseUrl = getBaseUrl(req);

  if (!boro) {
    const html = await renderPageShell({
      title: 'Borough Not Found — PestPing',
      description: 'Requested NYC borough page was not found.',
      canonicalUrl: `${baseUrl}${req.path}`,
      robots: 'noindex, nofollow',
      jsonLd: {},
      ssrHtml: renderNotFoundHtml(req.path),
    });
    return res.status(404).type('html').send(html);
  }

  if (req.params.slug !== boroughToSlug(boro)) {
    return res.redirect(301, `/borough/${boroughToSlug(boro)}`);
  }

  const { latest } = await getSnapshots(false);
  const seo = buildDirectorySeo({
    selectedRegion: 'nyc',
    selectedBorough: boro,
    snapshot: latest,
  });

  const html = await renderPageShell({
    title: seo.title,
    description: seo.description,
    canonicalUrl: `${baseUrl}/borough/${boroughToSlug(boro)}`,
    robots: 'index, follow',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'CollectionPage',
      name: seo.title,
      description: seo.description,
      url: `${baseUrl}/borough/${boroughToSlug(boro)}`,
    },
    ssrHtml: renderDirectoryHtml(latest, {
      selectedRegion: 'nyc',
      selectedBorough: boro,
      headingOverride: `${boro} Food Establishment Pest Citations`,
      subtitleOverride: `Public NYC DOHMH inspection records for ${boro} food establishments cited in the last 30 days for pest or vermin violations.`,
    }),
  });
  return res.type('html').send(html);
});

app.get('/restaurant/:slug', async (req, res) => {
  const record = await getFullRestaurantRecord(req.params.slug);
  const baseUrl = getBaseUrl(req);

  if (!record) {
    const html = await renderPageShell({
      title: 'Restaurant Record Not Found — PestPing',
      description: 'Requested NYC restaurant inspection record was not found.',
      canonicalUrl: `${baseUrl}${req.path}`,
      robots: 'noindex, nofollow',
      jsonLd: {},
      ssrHtml: renderNotFoundHtml(req.path),
    });
    return res.status(404).type('html').send(html);
  }

  // Enforce a single canonical URL per restaurant (prevents duplicate /restaurant/<camis> pages)
  if (req.params.slug !== record.slug) {
    return res.redirect(301, `/restaurant/${encodeURIComponent(record.slug)}`);
  }

  const { master } = await getSnapshots(false);
  const seo = buildRestaurantSeo(record, baseUrl);
  const html = await renderPageShell({
    title: seo.title,
    description: seo.desc,
    canonicalUrl: seo.canonicalUrl,
    robots: 'index, follow',
    jsonLd: seo.jsonLd,
    ssrHtml: renderDetailHtml(record, master.records, false),
  });
  return res.type('html').send(html);
});

app.use(async (req, res) => {
  const baseUrl = getBaseUrl(req);
  const html = await renderPageShell({
    title: 'Page Not Found — PestPing',
    description: 'The requested page does not exist on PestPing.',
    canonicalUrl: `${baseUrl}${req.path}`,
    robots: 'noindex, nofollow',
    jsonLd: {},
    ssrHtml: renderNotFoundHtml(req.path),
  });
  res.status(404).type('html').send(html);
});

app.listen(PORT, HOST, () => {
  console.log(`PestPing HTML/JS server listening on http://${HOST}:${PORT}`);
});
