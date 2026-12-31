const BOROUGHS = ['All', 'Manhattan', 'Brooklyn', 'Queens', 'Bronx', 'Staten Island'];
const FIVE_BOROUGHS = ['Manhattan', 'Brooklyn', 'Queens', 'Bronx', 'Staten Island'];
const CATEGORIES = [
  'Rats',
  'Mice',
  'Roaches',
  'Flies',
  'Live Animals',
  'Vermin Harborage',
  'Pest-Prone Garbage',
  'Improper Pesticides',
];

const DEFAULT_TITLE = 'PestPing — NYC Restaurant Pest Inspection Directory';
const DEFAULT_DESC =
  'Search New York City restaurants recently cited for rats, mice, roaches, flies, or vermin harborage using free daily NYC DOHMH inspection records.';

const state = {
  view: 'directory',
  snapshot: null,
  archiveSnapshots: [],
  selectedArchiveDate: null,
  selectedRestaurant: null,
  detailLoading: false,
  selectedBorough: 'All',
  selectedCategory: 'All',
  searchQuery: '',
  sortBy: 'newest',
  loading: true,
  syncing: false,
  error: null,
};

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 10) {
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  return raw || 'Unavailable';
}

function formatGrade(grade) {
  if (!grade) return 'Ungraded';
  const g = String(grade).trim().toUpperCase();
  if (g === 'Z') return 'Grade Z (Pending)';
  if (g === 'P') return 'Grade P (Pending)';
  if (g === 'N') return 'Not Yet Graded';
  return `Grade ${g}`;
}

function categoryClass(category) {
  if (category === 'Rats' || category === 'Mice' || category === 'Live Animals') {
    return 'cat-critical';
  }
  if (category === 'Roaches' || category === 'Flies') return 'cat-warning';
  return 'cat-default';
}

function updateSeoMetadata({ title, description, path, jsonLd }) {
  document.title = title;

  const setMeta = (selector, attr, value) => {
    const el = document.querySelector(selector);
    if (el) el.setAttribute(attr, value);
  };

  const fullUrl = `${window.location.origin}${path}`;
  setMeta('meta[name="description"]', 'content', description);
  setMeta('meta[property="og:title"]', 'content', title);
  setMeta('meta[property="og:description"]', 'content', description);
  setMeta('meta[property="og:url"]', 'content', fullUrl);
  setMeta('meta[name="twitter:title"]', 'content', title);
  setMeta('meta[name="twitter:description"]', 'content', description);
  setMeta('link[rel="canonical"]', 'href', fullUrl);

  const ldEl = document.getElementById('structured-data');
  if (ldEl && jsonLd) {
    ldEl.textContent = JSON.stringify(jsonLd);
  }
}

function updateNavActive() {
  document.querySelectorAll('[data-nav]').forEach((el) => {
    if (el.classList.contains('brand-btn')) return;
    const target = el.getAttribute('data-nav');
    const isActive =
      target === state.view || (target === 'directory' && state.view === 'detail');
    el.classList.toggle('active', isActive);
  });
}

function getFilteredRecords() {
  const records = state.snapshot?.records || [];
  const q = state.searchQuery.trim().toLowerCase();

  const filtered = records.filter((rec) => {
    if (state.selectedBorough !== 'All' && rec.boro !== state.selectedBorough) {
      return false;
    }
    if (
      state.selectedCategory !== 'All' &&
      !rec.violations.some((v) => v.category === state.selectedCategory)
    ) {
      return false;
    }
    if (!q) return true;
    return (
      rec.dba.toLowerCase().includes(q) ||
      rec.street.toLowerCase().includes(q) ||
      rec.zipcode.toLowerCase().includes(q) ||
      rec.cuisineDescription.toLowerCase().includes(q) ||
      rec.camis.includes(q)
    );
  });

  return filtered.sort((a, b) => {
    if (state.sortBy === 'score') {
      return (b.latestScore ?? -1) - (a.latestScore ?? -1);
    }
    if (state.sortBy === 'citations') {
      return b.violationCount - a.violationCount;
    }
    return b.latestInspectionDate.localeCompare(a.latestInspectionDate);
  });
}

function renderDirectory() {
  updateSeoMetadata({
    title: DEFAULT_TITLE,
    description: DEFAULT_DESC,
    path: '/',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: 'PestPing',
      applicationCategory: 'ReferenceApplication',
      operatingSystem: 'All',
      description: DEFAULT_DESC,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    },
  });

  const snap = state.snapshot;
  const records = snap?.records || [];
  const filtered = getFilteredRecords();

  const criticalCount = records.reduce((sum, r) => sum + (r.criticalCount || 0), 0);
  let topBorough = 'Manhattan';
  if (snap?.boroughCounts) {
    const sorted = Object.entries(snap.boroughCounts).sort((a, b) => b[1] - a[1]);
    topBorough = sorted[0]?.[0] || 'Manhattan';
  }

  const windowText =
    snap?.windowStart && snap?.latestInspectionDate
      ? `${snap.windowStart} to ${snap.latestInspectionDate}`
      : 'Last 30 days';

  return `
    <div class="section-stack">
      <section class="page-header">
        <div class="page-header-copy">
          <p class="kicker">NYC DOHMH Dataset 43nn-pn8j · Inspections ${escapeHtml(
            windowText
          )}</p>
          <h1 class="page-title">Recent New York City Restaurant Pest Citations</h1>
          <p class="page-subtitle">
            Browse NYC restaurants cited in the last 30 days for rats, mice, roaches,
            flies, live animals, vermin harborage, pest-prone garbage, or improper
            pesticide use.
          </p>
        </div>
        <button type="button" id="sync-btn" class="btn-secondary" ${
          state.syncing || state.loading ? 'disabled' : ''
        }>
          ${state.syncing ? 'Syncing NYC Open Data...' : 'Refresh NYC Records'}
        </button>
      </section>

      <section class="kpi-grid" aria-label="Registry summary">
        <div class="card kpi-card">
          <p class="kpi-label">Cited Restaurants (30d)</p>
          <p class="kpi-value mono">${state.loading ? '—' : snap?.totalRestaurants ?? 0}</p>
          <p class="kpi-note">${escapeHtml(windowText)}</p>
        </div>
        <div class="card kpi-card">
          <p class="kpi-label">Critical Pest Citations</p>
          <p class="kpi-value critical mono">${state.loading ? '—' : criticalCount}</p>
          <p class="kpi-note">Out of ${snap?.totalCitations ?? 0} pest citations</p>
        </div>
        <div class="card kpi-card">
          <p class="kpi-label">Highest Volume Borough</p>
          <p class="kpi-value">${state.loading ? '—' : escapeHtml(topBorough)}</p>
          <p class="kpi-note mono">${
            state.loading ? '' : `${snap?.boroughCounts?.[topBorough] ?? 0} establishments (30d)`
          }</p>
        </div>
        <div class="card kpi-card">
          <p class="kpi-label">DOHMH Record Date</p>
          <p class="kpi-value mono">${
            state.loading ? '—' : escapeHtml(snap?.recordDate || snap?.date || '—')
          }</p>
          <p class="kpi-note">${escapeHtml(snap?.source || 'Loading source')}</p>
        </div>
      </section>

      ${
        state.error
          ? `<div class="alert-banner error" role="alert">${escapeHtml(state.error)}</div>`
          : ''
      }

      <section class="toolbar">
        <div class="segmented-bar" role="tablist" aria-label="Filter by borough">
          ${BOROUGHS.map(
            (b) => `
            <button type="button" class="seg-btn ${
              state.selectedBorough === b ? 'active' : ''
            }" data-boro="${escapeHtml(b)}">
              ${b === 'All' ? 'All Boroughs' : escapeHtml(b)}
            </button>
          `
          ).join('')}
        </div>

        <div class="filter-controls">
          <input
            type="search"
            id="search-input"
            class="input"
            placeholder="Search restaurant, street, ZIP..."
            value="${escapeHtml(state.searchQuery)}"
            aria-label="Search restaurants"
          />
          <select id="category-select" class="select" aria-label="Filter by pest category">
            <option value="All" ${
              state.selectedCategory === 'All' ? 'selected' : ''
            }>All Pest & Vermin Codes</option>
            ${CATEGORIES.map(
              (c) => `
              <option value="${escapeHtml(c)}" ${
                state.selectedCategory === c ? 'selected' : ''
              }>${escapeHtml(c)}</option>
            `
            ).join('')}
          </select>
          <select id="sort-select" class="select" aria-label="Sort records">
            <option value="newest" ${
              state.sortBy === 'newest' ? 'selected' : ''
            }>Newest Inspection</option>
            <option value="score" ${
              state.sortBy === 'score' ? 'selected' : ''
            }>Highest Inspection Score</option>
            <option value="citations" ${
              state.sortBy === 'citations' ? 'selected' : ''
            }>Most Pest Citations</option>
          </select>
        </div>
      </section>

      <section class="card">
        ${
          state.loading
            ? `<div class="loading-box">Fetching latest 30 days of NYC DOHMH pest inspection records...</div>`
            : filtered.length === 0
              ? `
                <div class="empty-box">
                  <p><strong>No matching pest citations found</strong></p>
                  <p style="margin: 8px 0 16px;">Try clearing your search or borough filters.</p>
                  <button type="button" id="reset-filters-btn" class="btn-primary">Reset Filters</button>
                </div>
              `
              : `
                <div class="table-wrap">
                  <table class="records-table">
                    <thead>
                      <tr>
                        <th>Restaurant & Location</th>
                        <th>Borough · ZIP</th>
                        <th>Primary Citation</th>
                        <th class="text-right">Total Inspection Score / Grade</th>
                        <th class="text-right">Inspected</th>
                        <th class="text-right">Page</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${filtered
                        .map((rec) => {
                          const firstCode = rec.violations[0]?.code || '';
                          const gradeLabel = rec.latestGrade
                            ? ` · ${formatGrade(rec.latestGrade)}`
                            : '';
                          return `
                            <tr data-slug="${escapeHtml(rec.slug)}">
                              <td>
                                <div class="dba-title">${escapeHtml(rec.dba)}</div>
                                <div class="dba-meta">
                                  ${escapeHtml(rec.building)} ${escapeHtml(rec.street)} ·
                                  ${escapeHtml(rec.cuisineDescription)} ·
                                  ${escapeHtml(formatPhone(rec.phone))}
                                </div>
                              </td>
                              <td>
                                ${escapeHtml(rec.boro)} ·
                                <span class="mono" style="font-size:12px;color:#64748b;">
                                  ${escapeHtml(rec.zipcode || '—')}
                                </span>
                              </td>
                              <td>
                                <span class="${categoryClass(rec.primaryCategory)}">
                                  ${escapeHtml(rec.primaryCategory)}
                                </span>
                                ·
                                <span class="mono" style="font-size:12px;color:#64748b;">
                                  ${escapeHtml(firstCode)}
                                </span>
                                ${
                                  rec.violationCount > 1
                                    ? `<span class="mono" style="font-size:12px;color:#64748b;"> (+${
                                        rec.violationCount - 1
                                      })</span>`
                                    : ''
                                }
                              </td>
                              <td class="text-right mono" style="font-size:13px;">
                                ${
                                  rec.latestScore !== null
                                    ? `${rec.latestScore} pts`
                                    : '—'
                                }${escapeHtml(gradeLabel)}
                              </td>
                              <td class="text-right mono" style="font-size:12px;color:#475569;">
                                ${escapeHtml(rec.latestInspectionDate)}
                              </td>
                              <td class="text-right">
                                <a href="/restaurant/${encodeURIComponent(
                                  rec.slug
                                )}" class="link-btn" data-open-slug="${escapeHtml(
                            rec.slug
                          )}">
                                  View Page →
                                </a>
                              </td>
                            </tr>
                          `;
                        })
                        .join('')}
                    </tbody>
                  </table>
                </div>
              `
        }
      </section>

      <p class="kicker">
        Showing ${filtered.length} of ${records.length} cited NYC restaurants (${escapeHtml(
    windowText
  )}). Scores represent total NYC DOHMH inspection points across all cited
        health violations during that visit; Grade Z / P indicate pending adjudication or
        reopening.
      </p>
    </div>
  `;
}

function renderDetail() {
  const rec = state.selectedRestaurant;
  if (!rec) {
    state.view = 'directory';
    return renderDirectory();
  }

  const pagePath = `/restaurant/${encodeURIComponent(rec.slug)}`;
  const canonicalUrl = `${window.location.origin}${pagePath}`;
  const pageTitle = `${rec.dba} (${rec.boro}) Pest Inspection Record — PestPing`;
  const pageDesc = `${rec.dba} at ${rec.building} ${rec.street}, ${rec.boro} NY ${rec.zipcode} was cited on ${rec.latestInspectionDate} for ${rec.primaryCategory.toLowerCase()} violations. View official NYC DOHMH inspection details.`;

  const schemaJson = {
    '@context': 'https://schema.org',
    '@type': 'Restaurant',
    name: rec.dba,
    servesCuisine: rec.cuisineDescription,
    telephone: rec.phone,
    url: canonicalUrl,
    address: {
      '@type': 'PostalAddress',
      streetAddress: `${rec.building} ${rec.street}`.trim(),
      addressLocality: rec.boro,
      addressRegion: 'NY',
      postalCode: rec.zipcode,
      addressCountry: 'US',
    },
    identifier: `NYC-DOHMH-${rec.camis}`,
  };

  updateSeoMetadata({
    title: pageTitle,
    description: pageDesc,
    path: pagePath,
    jsonLd: schemaJson,
  });

  const totalViolNote = rec.latestInspectionTotalViolations
    ? `Total across ${rec.latestInspectionTotalViolations} DOHMH violations on ${rec.latestInspectionDate}`
    : 'Total DOHMH inspection score (includes non-pest violations)';

  return `
    <div class="section-stack">
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;padding-bottom:16px;border-bottom:1px solid var(--border);">
        <button type="button" id="back-to-list-btn" class="btn-secondary">
          ← Back to All Citations
        </button>
        <button type="button" id="copy-link-btn" class="btn-secondary">
          Copy Page URL
        </button>
      </div>

      <div class="detail-grid">
        <div class="section-stack">
          <div class="card panel-pad">
            <p class="kicker">
              ${escapeHtml(rec.boro)} · ${escapeHtml(rec.cuisineDescription)} · DOHMH ID
              <span class="mono">${escapeHtml(rec.camis)}</span>
            </p>
            <h1 class="page-title" style="margin-top:8px;">${escapeHtml(rec.dba)}</h1>
            <p class="page-subtitle" style="margin-top:10px;">
              ${escapeHtml(rec.building)} ${escapeHtml(rec.street)}, ${escapeHtml(
                rec.boro
              )}, NY ${escapeHtml(rec.zipcode)} ·
              <span class="mono">${escapeHtml(formatPhone(rec.phone))}</span>
            </p>

            <div class="stats-3 divider-top">
              <div>
                <p class="kpi-label">Latest Pest Inspection</p>
                <p class="mono" style="margin-top:4px;font-weight:600;">
                  ${escapeHtml(rec.latestInspectionDate)}
                </p>
              </div>
              <div>
                <p class="kpi-label">Total Inspection Score / Grade</p>
                <p class="mono" style="margin-top:4px;font-weight:600;">
                  ${
                    rec.latestScore !== null ? `${rec.latestScore} pts` : 'Pending'
                  } · ${escapeHtml(formatGrade(rec.latestGrade))}
                </p>
                <p class="kicker" style="margin-top:2px;">${escapeHtml(totalViolNote)}</p>
              </div>
              <div>
                <p class="kpi-label">Pest Citations on Record</p>
                <p class="mono" style="margin-top:4px;font-weight:600;color:var(--critical);">
                  ${rec.violationCount} (${rec.criticalCount} critical)
                </p>
              </div>
            </div>
          </div>

          <div class="card">
            <div style="padding:14px 24px;border-bottom:1px solid var(--border);background:var(--bg);display:flex;justify-content:space-between;align-items:center;font-weight:600;font-size:14px;">
              <span>Recorded Pest &amp; Vermin Violations</span>
              ${
                state.detailLoading
                  ? `<span class="kicker" style="font-weight:400;">Loading full DOHMH history...</span>`
                  : `<span class="kicker mono" style="font-weight:400;">${rec.violations.length} total entries</span>`
              }
            </div>
            <div>
              ${rec.violations
                .map(
                  (v) => `
                <article class="violation-item">
                  <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:8px;">
                    <div style="font-size:14px;">
                      <span class="mono" style="font-weight:600;">Code ${escapeHtml(
                        v.code
                      )}</span> ·
                      <span class="${
                        v.criticalFlag === 'Critical' ? 'cat-critical' : 'cat-warning'
                      }">
                        ${escapeHtml(v.category)} (${escapeHtml(v.criticalFlag)})
                      </span>
                    </div>
                    <span class="mono" style="font-size:12px;color:var(--text-muted);">
                      ${escapeHtml(v.inspectionDate)}
                    </span>
                  </div>
                  <p style="font-size:14px;line-height:1.6;color:var(--text-secondary);">
                    ${escapeHtml(v.description)}
                  </p>
                  <p style="font-size:12px;color:var(--text-muted);margin-top:8px;">
                    ${escapeHtml(v.inspectionType)} · ${escapeHtml(v.action)}${
                      v.score !== null ? ` · Inspection score: ${v.score}` : ''
                    }
                  </p>
                </article>
              `
                )
                .join('')}
            </div>
          </div>
        </div>

        <aside class="section-stack">
          <div class="card panel-pad">
            <h2 style="font-size:15px;font-weight:600;">Google Search Snippet Preview</h2>
            <p class="kicker" style="margin-top:6px;line-height:1.5;">
              Indexed URL and snippet generated for search engines.
            </p>
            <div style="margin-top:14px;">
              <p class="mono" style="font-size:11px;color:var(--text-muted);word-break:break-all;">
                ${escapeHtml(canonicalUrl)}
              </p>
              <p style="font-size:15px;font-weight:600;color:var(--accent);margin-top:4px;">
                ${escapeHtml(pageTitle)}
              </p>
              <p style="font-size:12px;color:var(--text-secondary);line-height:1.5;margin-top:4px;">
                ${escapeHtml(pageDesc)}
              </p>
            </div>
          </div>

          <div class="card panel-pad">
            <h2 style="font-size:15px;font-weight:600;margin-bottom:10px;">
              Structured Schema.org Data
            </h2>
            <pre class="code-block">${escapeHtml(JSON.stringify(schemaJson, null, 2))}</pre>
          </div>
        </aside>
      </div>
    </div>
  `;
}

function renderBoroughs() {
  updateSeoMetadata({
    title: 'NYC Pest Citations by Borough — PestPing',
    description:
      'Compare NYC restaurant pest citations across Manhattan, Brooklyn, Queens, Bronx, and Staten Island from the last 30 days of public DOHMH inspection records.',
    path: '/boroughs',
  });

  const snap = state.snapshot;
  const records = snap?.records || [];
  const windowText =
    snap?.windowStart && snap?.latestInspectionDate
      ? `${snap.windowStart} to ${snap.latestInspectionDate}`
      : 'Last 30 days';

  const stats = FIVE_BOROUGHS.map((boro) => {
    const boroRecords = records.filter((r) => r.boro === boro);
    const counts = {};
    for (const c of CATEGORIES) counts[c] = 0;

    let critical = 0;
    for (const r of boroRecords) {
      critical += r.criticalCount || 0;
      for (const v of r.violations) {
        counts[v.category] = (counts[v.category] || 0) + 1;
      }
    }
    return { boro, total: boroRecords.length, critical, counts };
  });

  const maxTotal = Math.max(1, ...stats.map((s) => s.total));

  return `
    <div class="section-stack">
      <section class="page-header">
        <div class="page-header-copy">
          <p class="kicker">Five-Borough Breakdown · Inspections ${escapeHtml(windowText)}</p>
          <h1 class="page-title">Pest Citations by NYC Borough (Last 30 Days)</h1>
          <p class="page-subtitle">
            Compare cited restaurants and violation counts across all five New York
            City boroughs for the current 30-day DOHMH inspection window.
          </p>
        </div>
      </section>

      <section class="card">
        ${stats
          .map((s) => {
            const pct = Math.round((s.total / maxTotal) * 100);
            return `
              <div class="borough-row">
                <div style="flex:1;min-width:260px;">
                  <div style="display:flex;justify-content:space-between;align-items:baseline;gap:12px;">
                    <h2 style="font-size:18px;font-weight:600;">${escapeHtml(s.boro)}</h2>
                    <span class="mono" style="font-size:13px;color:var(--text-secondary);">
                      ${s.total} restaurants · ${s.critical} critical citations
                    </span>
                  </div>
                  <div class="bar-track">
                    <div class="bar-fill" style="width:${pct}%"></div>
                  </div>
                  <div style="display:flex;flex-wrap:wrap;gap:12px;font-size:12px;color:var(--text-secondary);" class="mono">
                    ${CATEGORIES.map(
                      (c) => `<span>${escapeHtml(c)}: ${s.counts[c]}</span>`
                    ).join('')}
                  </div>
                </div>
                <button type="button" class="btn-secondary" data-filter-boro="${escapeHtml(
                  s.boro
                )}">
                  Filter ${escapeHtml(s.boro)} →
                </button>
              </div>
            `;
          })
          .join('')}
      </section>
    </div>
  `;
}

function renderArchive() {
  updateSeoMetadata({
    title: 'Daily NYC Inspection Archive — PestPing',
    description:
      'Browse and download daily JSON inspection snapshots grouped by actual NYC DOHMH inspection date.',
    path: '/archive',
  });

  const list = state.archiveSnapshots;
  const selected =
    list.find((s) => s.date === state.selectedArchiveDate) || list[0] || null;

  return `
    <div class="section-stack">
      <section class="page-header">
        <div class="page-header-copy">
          <p class="kicker">Grouped by Actual DOHMH Inspection Date · Real JSON Exports</p>
          <h1 class="page-title">Daily Inspection Archive</h1>
          <p class="page-subtitle">
            Each daily file below contains the exact restaurants inspected and cited for
            pest violations on that real NYC DOHMH inspection date.
          </p>
        </div>
        <button type="button" id="refresh-archive-btn" class="btn-secondary">
          Refresh Archive
        </button>
      </section>

      <div class="split-grid">
        <div class="card">
          <div style="padding:12px 18px;border-bottom:1px solid var(--border);background:var(--bg);font-size:12px;font-weight:600;color:var(--text-secondary);">
            Real Inspection Date Snapshots
          </div>
          ${
            list.length === 0
              ? `<div class="loading-box">Loading daily inspection dates...</div>`
              : list
                  .map(
                    (s) => `
                  <button type="button" class="archive-item ${
                    selected?.date === s.date ? 'active' : ''
                  }" data-archive-date="${escapeHtml(s.date)}">
                    <div class="mono" style="font-size:13px;font-weight:600;color:var(--text);">
                      ${escapeHtml(s.filename)}
                    </div>
                    <div style="font-size:12px;color:var(--text-muted);margin-top:4px;">
                      ${s.totalRestaurants} restaurants · ${s.totalCitations} citations ·
                      ${escapeHtml(s.source)}
                    </div>
                  </button>
                `
                  )
                  .join('')
          }
        </div>

        <div class="card">
          ${
            selected
              ? `
                <div style="padding:14px 20px;border-bottom:1px solid var(--border);background:var(--bg);display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;">
                  <div>
                    <div class="mono" style="font-size:13px;font-weight:600;">${escapeHtml(
                      selected.filename
                    )}</div>
                    <div style="font-size:12px;color:var(--text-muted);margin-top:2px;">
                      ${selected.totalRestaurants} establishments · ${
                        selected.totalCitations
                      } violations on ${escapeHtml(selected.date)}
                    </div>
                  </div>
                  <div style="display:flex;gap:8px;">
                    <button type="button" id="open-archive-btn" class="btn-secondary">
                      Open in Directory
                    </button>
                    <button type="button" id="download-archive-btn" class="btn-primary">
                      Download JSON
                    </button>
                  </div>
                </div>
                <div style="padding:18px;">
                  <pre class="code-block">${escapeHtml(
                    JSON.stringify(
                      {
                        inspectionDate: selected.date,
                        dohmhRecordDate: selected.recordDate,
                        source: selected.source,
                        totalRestaurants: selected.totalRestaurants,
                        totalCitations: selected.totalCitations,
                        boroughCounts: selected.boroughCounts,
                        categoryCounts: selected.categoryCounts,
                        sampleRecords: selected.records.slice(0, 3),
                      },
                      null,
                      2
                    )
                  )}</pre>
                </div>
              `
              : `<div class="empty-box">Select a snapshot file to inspect its JSON records.</div>`
          }
        </div>
      </div>
    </div>
  `;
}

function attachViewHandlers() {
  if (state.view === 'directory') {
    document.getElementById('sync-btn')?.addEventListener('click', () => {
      fetchSnapshot(true);
    });
    document.querySelectorAll('[data-boro]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedBorough = btn.getAttribute('data-boro') || 'All';
        render();
      });
    });
    document.getElementById('search-input')?.addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      render();
      const input = document.getElementById('search-input');
      if (input) {
        input.focus();
        input.setSelectionRange(input.value.length, input.value.length);
      }
    });
    document.getElementById('category-select')?.addEventListener('change', (e) => {
      state.selectedCategory = e.target.value;
      render();
    });
    document.getElementById('sort-select')?.addEventListener('change', (e) => {
      state.sortBy = e.target.value;
      render();
    });
    document.getElementById('reset-filters-btn')?.addEventListener('click', () => {
      state.searchQuery = '';
      state.selectedBorough = 'All';
      state.selectedCategory = 'All';
      render();
    });
    document.querySelectorAll('tr[data-slug]').forEach((row) => {
      row.addEventListener('click', (e) => {
        e.preventDefault();
        openRestaurant(row.getAttribute('data-slug'));
      });
    });
  } else if (state.view === 'detail') {
    document.getElementById('back-to-list-btn')?.addEventListener('click', () => {
      navigate('directory');
    });
    document.getElementById('copy-link-btn')?.addEventListener('click', async (e) => {
      try {
        await navigator.clipboard.writeText(window.location.href);
        e.target.textContent = 'URL Copied';
      } catch {
        e.target.textContent = 'Copy Failed';
      }
    });
  } else if (state.view === 'boroughs') {
    document.querySelectorAll('[data-filter-boro]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedBorough = btn.getAttribute('data-filter-boro') || 'All';
        navigate('directory');
      });
    });
  } else if (state.view === 'archive') {
    document.getElementById('refresh-archive-btn')?.addEventListener('click', () => {
      fetchArchive();
    });
    document.querySelectorAll('[data-archive-date]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedArchiveDate = btn.getAttribute('data-archive-date');
        render();
      });
    });
    document.getElementById('open-archive-btn')?.addEventListener('click', () => {
      const sel =
        state.archiveSnapshots.find((s) => s.date === state.selectedArchiveDate) ||
        state.archiveSnapshots[0];
      if (sel) {
        state.snapshot = sel;
        navigate('directory');
      }
    });
    document.getElementById('download-archive-btn')?.addEventListener('click', () => {
      const sel =
        state.archiveSnapshots.find((s) => s.date === state.selectedArchiveDate) ||
        state.archiveSnapshots[0];
      if (!sel) return;
      const blob = new Blob([JSON.stringify(sel, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `pestping-${sel.date}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    });
  }
}

function render() {
  updateNavActive();
  const main = document.getElementById('app-main');
  if (!main) return;

  if (state.view === 'detail') {
    main.innerHTML = renderDetail();
  } else if (state.view === 'boroughs') {
    main.innerHTML = renderBoroughs();
  } else if (state.view === 'archive') {
    main.innerHTML = renderArchive();
  } else {
    main.innerHTML = renderDirectory();
  }

  attachViewHandlers();
}

async function loadFullRestaurantHistory(slug) {
  state.detailLoading = true;
  render();
  try {
    const res = await fetch(`/api/restaurants/${encodeURIComponent(slug)}`);
    if (res.ok) {
      const data = await res.json();
      if (data.record && state.view === 'detail') {
        state.selectedRestaurant = data.record;
      }
    }
  } catch {
    // Keep snapshot record if full-history request fails
  } finally {
    state.detailLoading = false;
    if (state.view === 'detail') {
      render();
    }
  }
}

function syncRouteFromLocation() {
  const pathname = window.location.pathname;
  if (pathname.startsWith('/restaurant/')) {
    const slug = decodeURIComponent(pathname.replace(/^\/restaurant\//, ''));
    const match = (state.snapshot?.records || []).find(
      (r) => r.slug === slug || r.camis === slug
    );
    if (match) {
      state.selectedRestaurant = match;
      state.view = 'detail';
      loadFullRestaurantHistory(slug);
      return;
    }
  } else if (pathname === '/boroughs') {
    state.selectedRestaurant = null;
    state.view = 'boroughs';
    return;
  } else if (pathname === '/archive') {
    state.selectedRestaurant = null;
    state.view = 'archive';
    if (state.archiveSnapshots.length === 0) fetchArchive();
    return;
  }
  state.selectedRestaurant = null;
  state.view = 'directory';
}

function openRestaurant(slug) {
  const rec = (state.snapshot?.records || []).find(
    (r) => r.slug === slug || r.camis === slug
  );
  if (!rec) return;
  state.selectedRestaurant = rec;
  state.view = 'detail';
  window.history.pushState({}, '', `/restaurant/${encodeURIComponent(rec.slug)}`);
  window.scrollTo({ top: 0, behavior: 'smooth' });
  loadFullRestaurantHistory(rec.slug);
}

function navigate(view) {
  state.view = view;
  if (view !== 'detail') {
    state.selectedRestaurant = null;
    const nextPath =
      view === 'boroughs' ? '/boroughs' : view === 'archive' ? '/archive' : '/';
    window.history.pushState({}, '', nextPath);
  }
  if (view === 'archive' && state.archiveSnapshots.length === 0) {
    fetchArchive();
  }
  render();
}

async function fetchSnapshot(forceRefresh = false) {
  if (forceRefresh) {
    state.syncing = true;
  } else {
    state.loading = true;
  }
  state.error = null;
  render();

  try {
    const res = await fetch(
      forceRefresh ? '/api/inspections?refresh=1' : '/api/inspections'
    );
    if (!res.ok) {
      throw new Error(`Unable to load inspection records (HTTP ${res.status})`);
    }
    state.snapshot = await res.json();
    syncRouteFromLocation();
  } catch (err) {
    state.error =
      err instanceof Error ? err.message : 'Failed to load NYC inspection data.';
  } finally {
    state.loading = false;
    state.syncing = false;
    render();
  }
}

async function fetchArchive() {
  try {
    const res = await fetch('/api/archive');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    state.archiveSnapshots = data.snapshots || [];
    if (state.archiveSnapshots.length > 0 && !state.selectedArchiveDate) {
      state.selectedArchiveDate = state.archiveSnapshots[0].date;
    }
    render();
  } catch (err) {
    state.error = err instanceof Error ? err.message : 'Failed to load archive.';
    render();
  }
}

document.querySelectorAll('[data-nav]').forEach((btn) => {
  btn.addEventListener('click', () => {
    navigate(btn.getAttribute('data-nav'));
  });
});

document.getElementById('header-sync-btn')?.addEventListener('click', () => {
  fetchSnapshot(true);
});

window.addEventListener('popstate', () => {
  syncRouteFromLocation();
  render();
});

fetchSnapshot(false);
