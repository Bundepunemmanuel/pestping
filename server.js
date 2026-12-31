import express from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildSnapshotSummary,
  collectNycInspections,
  fetchRestaurantHistoryByCamis,
} from './scripts/collect.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';
const PUBLIC_DIR = path.join(__dirname, 'public');

let cachedSnapshot = null;
let lastSyncAt = 0;
let indexHtmlTemplate = null;
const restaurantHistoryCache = new Map();

async function getSnapshot(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedSnapshot && now - lastSyncAt < 1000 * 60 * 15) {
    return cachedSnapshot;
  }
  cachedSnapshot = await collectNycInspections(30);
  lastSyncAt = now;
  return cachedSnapshot;
}

async function getFullRestaurantRecord(slugOrCamis) {
  const snapshot = await getSnapshot(false);
  const fromSnap = snapshot.records.find(
    (r) => r.slug === slugOrCamis || r.camis === slugOrCamis
  );

  const camisMatch = fromSnap?.camis || slugOrCamis.match(/(\d{6,10})$/)?.[1];
  if (!camisMatch) return fromSnap || null;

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

  return fromSnap || null;
}

async function getIndexTemplate() {
  if (!indexHtmlTemplate) {
    indexHtmlTemplate = await fs.readFile(path.join(PUBLIC_DIR, 'index.html'), 'utf8');
  }
  return indexHtmlTemplate;
}

function escapeHtmlAttr(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getBaseUrl(req) {
  if (process.env.APP_URL) {
    return process.env.APP_URL.replace(/\/+$/, '');
  }
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
  const host = req.headers['x-forwarded-host'] || req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

async function buildRealDailyArchive(current) {
  const byDate = new Map();

  // 1. Load any real snapshots saved on disk by scripts/collect.js or GitHub Actions
  const archiveDir = path.join(__dirname, 'data', 'inspections');
  try {
    const files = await fs.readdir(archiveDir);
    for (const file of files) {
      if (!file.endsWith('.json')) continue;
      try {
        const raw = await fs.readFile(path.join(archiveDir, file), 'utf8');
        const parsed = JSON.parse(raw);
        if (parsed && parsed.date && Array.isArray(parsed.records)) {
          byDate.set(parsed.date, parsed);
        }
      } catch {
        // Skip malformed file
      }
    }
  } catch {
    // Directory may not exist yet before first collect run
  }

  // 2. Also group the live 30-day dataset by actual DOHMH inspection_date
  const byInspectionDate = new Map();

  for (const rec of current.records) {
    const dateMap = new Map();
    for (const v of rec.violations) {
      if (!dateMap.has(v.inspectionDate)) {
        dateMap.set(v.inspectionDate, []);
      }
      dateMap.get(v.inspectionDate).push(v);
    }

    for (const [inspDate, violations] of dateMap.entries()) {
      if (!byInspectionDate.has(inspDate)) {
        byInspectionDate.set(inspDate, []);
      }
      const criticalCount = violations.filter((v) => v.criticalFlag === 'Critical').length;
      const primary =
        violations.find((v) => v.criticalFlag === 'Critical') || violations[0];
      byInspectionDate.get(inspDate).push({
        ...rec,
        latestInspectionDate: inspDate,
        latestScore: primary?.score ?? rec.latestScore,
        latestGrade: primary?.grade ?? rec.latestGrade,
        primaryCategory: primary?.category ?? rec.primaryCategory,
        violationCount: violations.length,
        criticalCount,
        violations,
      });
    }
  }

  for (const [inspDate, recs] of byInspectionDate.entries()) {
    if (!byDate.has(inspDate)) {
      byDate.set(
        inspDate,
        buildSnapshotSummary(recs, inspDate, current.source, inspDate, current.recordDate)
      );
    }
  }

  return Array.from(byDate.values())
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 20);
}

const app = express();
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'pestping', stack: 'html-js' });
});

app.get('/api/inspections', async (req, res) => {
  const forceRefresh = req.query.refresh === '1';
  const snapshot = await getSnapshot(forceRefresh);
  res.json(snapshot);
});

app.get('/api/archive', async (_req, res) => {
  const current = await getSnapshot(false);
  res.json({ snapshots: await buildRealDailyArchive(current) });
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
  res.type('text/plain').send(`User-agent: *\nAllow: /\nSitemap: ${baseUrl}/sitemap.xml\n`);
});

app.get('/sitemap.xml', async (req, res) => {
  const baseUrl = getBaseUrl(req);
  const snapshot = await getSnapshot(false);

  const staticUrls = [
    { loc: `${baseUrl}/`, lastmod: snapshot.latestInspectionDate || snapshot.date, priority: '1.0' },
    { loc: `${baseUrl}/boroughs`, lastmod: snapshot.latestInspectionDate || snapshot.date, priority: '0.8' },
    { loc: `${baseUrl}/archive`, lastmod: snapshot.latestInspectionDate || snapshot.date, priority: '0.6' },
  ];

  const restaurantUrls = snapshot.records.map((r) => ({
    loc: `${baseUrl}/restaurant/${encodeURIComponent(r.slug)}`,
    lastmod: r.latestInspectionDate || snapshot.date,
    priority: '0.9',
  }));

  const xmlEntries = [...staticUrls, ...restaurantUrls]
    .map(
      (entry) =>
        `  <url>\n    <loc>${escapeHtmlAttr(entry.loc)}</loc>\n    <lastmod>${escapeHtmlAttr(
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

app.use(express.static(PUBLIC_DIR, { index: false }));

app.get('/restaurant/:slug', async (req, res) => {
  const template = await getIndexTemplate();
  const record = await getFullRestaurantRecord(req.params.slug);
  const baseUrl = getBaseUrl(req);

  if (!record) {
    return res.status(404).type('html').send(template);
  }

  const pageTitle = `${record.dba} (${record.boro}) Pest Inspection Record — PestPing`;
  const pageDesc = `${record.dba} at ${record.building} ${record.street}, ${record.boro} NY ${record.zipcode} was cited on ${record.latestInspectionDate} for ${record.primaryCategory.toLowerCase()} violations. View official NYC DOHMH inspection details.`;
  const canonicalUrl = `${baseUrl}/restaurant/${encodeURIComponent(record.slug)}`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Restaurant',
    name: record.dba,
    servesCuisine: record.cuisineDescription,
    telephone: record.phone,
    url: canonicalUrl,
    address: {
      '@type': 'PostalAddress',
      streetAddress: `${record.building} ${record.street}`.trim(),
      addressLocality: record.boro,
      addressRegion: 'NY',
      postalCode: record.zipcode,
      addressCountry: 'US',
    },
    identifier: `NYC-DOHMH-${record.camis}`,
  };

  const noscriptSummary = `<noscript><section style="max-width:760px;margin:24px auto;padding:24px;font-family:sans-serif;"><h1>${escapeHtmlAttr(
    record.dba
  )}</h1><p>${escapeHtmlAttr(pageDesc)}</p><ul>${record.violations
    .map(
      (v) =>
        `<li><strong>Code ${escapeHtmlAttr(v.code)} (${escapeHtmlAttr(
          v.category
        )})</strong> — ${escapeHtmlAttr(v.inspectionDate)}: ${escapeHtmlAttr(
          v.description
        )}</li>`
    )
    .join('')}</ul></section></noscript>`;

  const html = template
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${escapeHtmlAttr(pageTitle)}</title>`)
    .replace(
      /<meta\s+name="description"\s+content="[\s\S]*?"\s*\/>/i,
      `<meta name="description" content="${escapeHtmlAttr(pageDesc)}" />`
    )
    .replace(
      /<meta\s+property="og:title"\s+content="[\s\S]*?"\s*\/>/i,
      `<meta property="og:title" content="${escapeHtmlAttr(pageTitle)}" />`
    )
    .replace(
      /<meta\s+property="og:description"\s+content="[\s\S]*?"\s*\/>/i,
      `<meta property="og:description" content="${escapeHtmlAttr(pageDesc)}" />`
    )
    .replace(
      /<meta\s+name="twitter:title"\s+content="[\s\S]*?"\s*\/>/i,
      `<meta name="twitter:title" content="${escapeHtmlAttr(pageTitle)}" />`
    )
    .replace(
      /<meta\s+name="twitter:description"\s+content="[\s\S]*?"\s*\/>/i,
      `<meta name="twitter:description" content="${escapeHtmlAttr(pageDesc)}" />`
    )
    .replace(
      /<link\s+rel="canonical"\s+href="[\s\S]*?"\s*\/>/i,
      `<link rel="canonical" href="${escapeHtmlAttr(canonicalUrl)}" />`
    )
    .replace(
      /<meta\s+property="og:url"\s+content="[\s\S]*?"\s*\/>/i,
      `<meta property="og:url" content="${escapeHtmlAttr(canonicalUrl)}" />`
    )
    .replace(
      /<script id="structured-data" type="application\/ld\+json">[\s\S]*?<\/script>/i,
      `<script id="structured-data" type="application/ld+json">${JSON.stringify(
        jsonLd
      )}</script>`
    )
    .replace('</body>', `${noscriptSummary}</body>`);

  return res.type('html').send(html);
});

app.get('/{*splat}', async (req, res) => {
  const template = await getIndexTemplate();
  const baseUrl = getBaseUrl(req);
  const canonicalUrl = `${baseUrl}${req.path === '/' ? '/' : req.path}`;
  const html = template
    .replace(
      /<link\s+rel="canonical"\s+href="[\s\S]*?"\s*\/>/i,
      `<link rel="canonical" href="${escapeHtmlAttr(canonicalUrl)}" />`
    )
    .replace(
      /<meta\s+property="og:url"\s+content="[\s\S]*?"\s*\/>/i,
      `<meta property="og:url" content="${escapeHtmlAttr(canonicalUrl)}" />`
    );
  res.type('html').send(html);
});

app.listen(PORT, HOST, () => {
  console.log(`PestPing HTML/JS server listening on http://${HOST}:${PORT}`);
});
