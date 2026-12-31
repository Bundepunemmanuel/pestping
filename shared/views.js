export const BOROUGHS = ['All', 'Manhattan', 'Brooklyn', 'Queens', 'Bronx', 'Staten Island'];
export const FIVE_BOROUGHS = ['Manhattan', 'Brooklyn', 'Queens', 'Bronx', 'Staten Island'];
export const CATEGORIES = [
  'Rats',
  'Mice',
  'Roaches',
  'Flies',
  'Live Animals',
  'Vermin Harborage',
  'Pest-Prone Garbage',
  'Improper Pesticides',
];

export const BOROUGH_SLUGS = {
  manhattan: 'Manhattan',
  brooklyn: 'Brooklyn',
  queens: 'Queens',
  bronx: 'Bronx',
  'staten-island': 'Staten Island',
};

export function boroughToSlug(boro) {
  return String(boro || '')
    .toLowerCase()
    .replace(/\s+/g, '-');
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 10) {
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
  }
  return raw || 'Unavailable';
}

export function formatGrade(grade) {
  if (!grade) return 'Ungraded';
  const g = String(grade).trim().toUpperCase();
  if (g === 'Z') return 'Grade Z (Pending)';
  if (g === 'P') return 'Grade P (Pending)';
  if (g === 'N') return 'Not Yet Graded';
  return `Grade ${g}`;
}

export function categoryClass(category) {
  if (category === 'Rats' || category === 'Mice' || category === 'Live Animals') {
    return 'cat-critical';
  }
  if (category === 'Roaches' || category === 'Flies') return 'cat-warning';
  return 'cat-default';
}

export function computeBenchmarks(rec, allRecords = []) {
  const zipPeers = allRecords.filter(
    (r) => rec.zipcode && r.zipcode === rec.zipcode
  );
  const zipScored = zipPeers.filter((r) => typeof r.latestScore === 'number');
  const zipAvgScore =
    zipScored.length > 0
      ? Math.round(
          zipScored.reduce((sum, r) => sum + r.latestScore, 0) / zipScored.length
        )
      : null;

  const boroPeers = allRecords.filter((r) => r.boro === rec.boro);
  const cuisineBoroPeers = boroPeers.filter(
    (r) => r.cuisineDescription === rec.cuisineDescription
  );

  let scoreComparison = 'Pending final DOHMH score';
  if (typeof rec.latestScore === 'number' && zipAvgScore !== null && zipPeers.length > 1) {
    const diff = rec.latestScore - zipAvgScore;
    if (diff > 3) {
      scoreComparison = `${diff} pts higher than the ZIP ${rec.zipcode} average (${zipAvgScore} pts)`;
    } else if (diff < -3) {
      scoreComparison = `${Math.abs(diff)} pts lower than the ZIP ${rec.zipcode} average (${zipAvgScore} pts)`;
    } else {
      scoreComparison = `In line with the ZIP ${rec.zipcode} average (${zipAvgScore} pts)`;
    }
  }

  return {
    zipCount: zipPeers.length,
    zipAvgScore,
    boroCount: boroPeers.length,
    cuisineBoroCount: cuisineBoroPeers.length,
    scoreComparison,
  };
}

export function buildUniqueNarrative(rec, benchmarks) {
  const streetAddr = `${rec.building} ${rec.street}`.trim();
  const uniqueDates = Array.from(
    new Set(rec.violations.map((v) => v.inspectionDate))
  ).sort((a, b) => b.localeCompare(a));
  const earliestDate = uniqueDates[uniqueDates.length - 1] || rec.latestInspectionDate;

  const latestVisitViols = rec.violations.filter(
    (v) => v.inspectionDate === rec.latestInspectionDate
  );
  const latestCategories = Array.from(
    new Set(latestVisitViols.map((v) => v.category.toLowerCase()))
  );
  const categoryListText =
    latestCategories.length > 1
      ? `${latestCategories.slice(0, -1).join(', ')} and ${
          latestCategories[latestCategories.length - 1]
        }`
      : latestCategories[0] || rec.primaryCategory.toLowerCase();

  const closureEntry = rec.violations.find((v) => {
    const act = String(v.action || '').toLowerCase();
    return act.includes('closed by dohmh') || act.includes('re-closed by dohmh');
  });
  const reopenedEntry = rec.violations.find((v) =>
    String(v.action || '').toLowerCase().includes('re-opened by dohmh')
  );

  const codeCounts = new Map();
  for (const v of rec.violations) {
    codeCounts.set(v.category, (codeCounts.get(v.category) || 0) + 1);
  }
  const topRecurring = Array.from(codeCounts.entries()).sort((a, b) => b[1] - a[1]);

  let lead = '';
  let context = '';

  if (closureEntry) {
    const isReclosed = String(closureEntry.action).toLowerCase().includes('re-closed');
    lead = `NYC health inspectors ordered ${rec.dba} (${streetAddr}) ${
      isReclosed ? 're-closed' : 'closed'
    } on ${closureEntry.inspectionDate} after documenting ${categoryListText}${
      rec.latestScore !== null ? ` alongside a ${rec.latestScore}-point inspection score` : ''
    }.`;
  } else if (reopenedEntry) {
    lead = `Following a prior closure, ${rec.dba} at ${streetAddr} underwent a DOHMH reopening check on ${reopenedEntry.inspectionDate} where inspectors still noted ${categoryListText}.`;
  } else if (uniqueDates.length >= 2) {
    lead = `Between ${earliestDate} and ${rec.latestInspectionDate}, ${rec.dba} accumulated ${rec.violationCount} pest or vermin citations across ${uniqueDates.length} separate DOHMH inspections—most frequently for ${topRecurring[0][0].toLowerCase()} (${topRecurring[0][1]}x).`;
  } else if (rec.latestGrade === 'A' || rec.criticalCount === 0) {
    lead = `While ${rec.dba} (${streetAddr}) ${
      rec.latestGrade === 'A'
        ? `maintained a Grade A (${rec.latestScore} points)`
        : `recorded ${rec.latestScore ?? 'no'} critical pest violations`
    } on ${rec.latestInspectionDate}, inspectors cited ${categoryListText} during their visit.`;
  } else if (rec.latestScore !== null && rec.latestScore >= 28) {
    lead = `A ${
      latestVisitViols[0]?.inspectionType || 'DOHMH inspection'
    } at ${rec.dba} on ${rec.latestInspectionDate} resulted in ${
      rec.latestScore
    } total violation points—above NYC's 28-point Grade C threshold—including citations for ${categoryListText}.`;
  } else {
    lead = `On ${rec.latestInspectionDate}, NYC health inspectors cited ${rec.dba} (${streetAddr}) for ${categoryListText} (${
      latestVisitViols.map((v) => v.code).join(', ')
    }), leaving the ${rec.cuisineDescription.toLowerCase()} spot with ${
      rec.latestScore !== null ? `${rec.latestScore} total points` : 'an unfinalized score'
    } (${formatGrade(rec.latestGrade)}).`;
  }

  const peerNotes = [];
  if (benchmarks.zipCount > 1 && rec.zipcode) {
    peerNotes.push(
      `It is one of ${benchmarks.zipCount} cited establishments in ZIP ${rec.zipcode} (${benchmarks.scoreComparison}).`
    );
  }
  if (benchmarks.cuisineBoroCount > 1) {
    peerNotes.push(
      `Citywide records also list ${benchmarks.cuisineBoroCount} ${rec.cuisineDescription} venues with recent pest citations in ${rec.boro}.`
    );
  } else if (benchmarks.boroCount > 1) {
    peerNotes.push(
      `Across ${rec.boro}, ${benchmarks.boroCount} establishments appear in the active pest index.`
    );
  }

  context = peerNotes.join(' ');
  return { lead, context };
}

export function buildRestaurantSeo(record, baseUrl) {
  const streetAddr = `${record.building} ${record.street}`.trim();
  const pagePath = `/restaurant/${encodeURIComponent(record.slug)}`;
  const canonicalUrl = `${baseUrl}${pagePath}`;
  const title = `${record.dba} — ${streetAddr}, ${record.boro} Pest Inspection`;
  const desc = `${record.dba} at ${streetAddr}, ${record.boro} NY ${record.zipcode}: ${record.violationCount} DOHMH pest citation(s) through ${record.latestInspectionDate} (${record.primaryCategory}). View score, grade, and timeline.`;

  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'Restaurant',
      name: record.dba,
      servesCuisine: record.cuisineDescription,
      telephone: record.phone || undefined,
      url: canonicalUrl,
      address: {
        '@type': 'PostalAddress',
        streetAddress: streetAddr,
        addressLocality: record.boro,
        addressRegion: 'NY',
        postalCode: record.zipcode,
        addressCountry: 'US',
      },
      identifier: `NYC-DOHMH-${record.camis}`,
    },
    {
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: [
        {
          '@type': 'Question',
          name: `What pest violations were cited at ${record.dba} (${streetAddr})?`,
          acceptedAnswer: {
            '@type': 'Answer',
            text: `${record.dba} has ${record.violationCount} recorded NYC DOHMH pest citation(s), most recently on ${record.latestInspectionDate} for ${record.primaryCategory} (${record.violations[0]?.code || ''}).`,
          },
        },
        {
          '@type': 'Question',
          name: `What is ${record.dba}'s latest NYC inspection score and grade?`,
          acceptedAnswer: {
            '@type': 'Answer',
            text: `${record.dba} recorded ${record.latestScore !== null ? `${record.latestScore} total points` : 'a pending score'} and ${formatGrade(record.latestGrade)} on ${record.latestInspectionDate}.`,
          },
        },
      ],
    },
  ];

  return { title, desc, canonicalUrl, pagePath, jsonLd };
}

export function renderDirectoryHtml(
  snap,
  {
    selectedBorough = 'All',
    selectedCategory = 'All',
    searchQuery = '',
    sortBy = 'newest',
    visibleLimit = 50,
    loading = false,
    syncing = false,
    error = null,
    headingOverride = null,
    subtitleOverride = null,
  } = {}
) {
  const records = snap?.records || [];
  const q = searchQuery.trim().toLowerCase();

  const boroScoped = records.filter(
    (rec) => selectedBorough === 'All' || rec.boro === selectedBorough
  );

  const categoryCounts = {};
  for (const cat of CATEGORIES) categoryCounts[cat] = 0;
  for (const rec of boroScoped) {
    const seen = new Set();
    for (const v of rec.violations) {
      if (!seen.has(v.category)) {
        categoryCounts[v.category] = (categoryCounts[v.category] || 0) + 1;
        seen.add(v.category);
      }
    }
  }

  const filtered = boroScoped
    .filter((rec) => {
      if (
        selectedCategory !== 'All' &&
        !rec.violations.some((v) => v.category === selectedCategory)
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
    })
    .sort((a, b) => {
      if (sortBy === 'score') return (b.latestScore ?? -1) - (a.latestScore ?? -1);
      if (sortBy === 'citations') return b.violationCount - a.violationCount;
      return b.latestInspectionDate.localeCompare(a.latestInspectionDate);
    });

  const shownRecords = filtered.slice(0, visibleLimit);
  const criticalCount = filtered.reduce((sum, r) => sum + (r.criticalCount || 0), 0);
  const totalShownCitations = filtered.reduce((sum, r) => sum + (r.violationCount || 0), 0);

  let topBorough = 'Manhattan';
  if (snap?.boroughCounts) {
    const sorted = Object.entries(snap.boroughCounts).sort((a, b) => b[1] - a[1]);
    topBorough = sorted[0]?.[0] || 'Manhattan';
  }

  const windowText =
    snap?.windowStart && snap?.latestInspectionDate
      ? `${snap.windowStart} to ${snap.latestInspectionDate}`
      : 'Last 30 days';

  const titleText = headingOverride || 'NYC Restaurant Pest Inspection Tracker';
  const subText =
    subtitleOverride ||
    'Public NYC Department of Health inspection citations from the last 30 days—filtered to active rodent, roach, fly, harborage, and pesticide violations.';

  return `
    <div class="section-stack">
      <section class="hero-ledger">
        <div class="hero-copy">
          <div style="display:flex;flex-direction:column;gap:10px;">
            <p class="kicker">NYC DOHMH Dataset 43nn-pn8j · Inspections ${escapeHtml(
              windowText
            )}</p>
            <h1 class="page-title">${escapeHtml(titleText)}</h1>
            <p class="page-subtitle">${escapeHtml(subText)}</p>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;">
            <button type="button" id="sync-btn" class="btn-secondary" ${
              syncing || loading ? 'disabled' : ''
            }>
              ${syncing ? 'Syncing NYC Open Data...' : 'Sync Latest NYC Records'}
            </button>
            <a href="/nyc-grading-guide" class="btn-secondary" data-nav="guide">
              How NYC Codes Work
            </a>
          </div>
        </div>

        <div class="ledger-box" aria-label="Registry summary">
          <div class="ledger-cell">
            <p class="kpi-label">Cited Restaurants</p>
            <p class="kpi-value mono">${loading ? '—' : filtered.length}</p>
            <p class="kpi-note">${escapeHtml(windowText)}</p>
          </div>
          <div class="ledger-cell">
            <p class="kpi-label">Critical Citations</p>
            <p class="kpi-value critical mono">${loading ? '—' : criticalCount}</p>
            <p class="kpi-note">Out of ${totalShownCitations} total</p>
          </div>
          <div class="ledger-cell">
            <p class="kpi-label">${
              selectedBorough === 'All' ? 'Top Borough' : 'Selected Borough'
            }</p>
            <p class="kpi-value">${
              loading
                ? '—'
                : escapeHtml(selectedBorough === 'All' ? topBorough : selectedBorough)
            }</p>
            <p class="kpi-note mono">${
              loading
                ? ''
                : `${
                    snap?.boroughCounts?.[
                      selectedBorough === 'All' ? topBorough : selectedBorough
                    ] ?? filtered.length
                  } establishments`
            }</p>
          </div>
          <div class="ledger-cell">
            <p class="kpi-label">DOHMH Record Date</p>
            <p class="kpi-value mono">${
              loading ? '—' : escapeHtml(snap?.recordDate || snap?.date || '—')
            }</p>
            <p class="kpi-note">${escapeHtml(snap?.source || 'NYC Open Data')}</p>
          </div>
        </div>
      </section>

      ${
        error
          ? `<div class="alert-banner error" role="alert">${escapeHtml(error)}</div>`
          : ''
      }

      <section class="category-strip" aria-label="Quick pest type filter">
        <button type="button" class="cat-filter-btn ${
          selectedCategory === 'All' ? 'active' : ''
        }" data-quick-cat="All">
          All Codes <span class="mono">(${boroScoped.length})</span>
        </button>
        ${CATEGORIES.map(
          (cat) => `
          <button type="button" class="cat-filter-btn ${
            selectedCategory === cat ? 'active' : ''
          }" data-quick-cat="${escapeHtml(cat)}">
            ${escapeHtml(cat)} <span class="mono">(${categoryCounts[cat] || 0})</span>
          </button>
        `
        ).join('')}
      </section>

      <section class="toolbar">
        <div class="segmented-bar" role="tablist" aria-label="Filter by borough">
          ${BOROUGHS.map((b) => {
            const href = b === 'All' ? '/' : `/borough/${boroughToSlug(b)}`;
            return `
            <a href="${href}" class="seg-btn ${
              selectedBorough === b ? 'active' : ''
            }" data-boro="${escapeHtml(b)}">
              ${b === 'All' ? 'All Boroughs' : escapeHtml(b)}
            </a>
          `;
          }).join('')}
        </div>

        <div class="filter-controls">
          <input
            type="search"
            id="search-input"
            class="input"
            placeholder="Search restaurant, street, ZIP..."
            value="${escapeHtml(searchQuery)}"
            aria-label="Search restaurants"
          />
          <select id="sort-select" class="select" aria-label="Sort records">
            <option value="newest" ${
              sortBy === 'newest' ? 'selected' : ''
            }>Newest Inspection</option>
            <option value="score" ${
              sortBy === 'score' ? 'selected' : ''
            }>Highest Inspection Score</option>
            <option value="citations" ${
              sortBy === 'citations' ? 'selected' : ''
            }>Most Pest Citations</option>
          </select>
        </div>
      </section>

      <section class="card">
        ${
          loading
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
                        <th>Restaurant &amp; Location</th>
                        <th>Borough · ZIP</th>
                        <th>Primary Citation</th>
                        <th class="text-right">Score / Grade</th>
                        <th class="text-right">Inspected</th>
                        <th class="text-right">Record</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${shownRecords
                        .map((rec) => {
                          const firstCode = rec.violations[0]?.code || '';
                          const gradeLabel = rec.latestGrade
                            ? ` · ${formatGrade(rec.latestGrade)}`
                            : '';
                          const closedFlag = rec.violations.some((v) =>
                            String(v.action || '').toLowerCase().includes('closed by dohmh')
                          );
                          return `
                            <tr data-slug="${escapeHtml(rec.slug)}">
                              <td>
                                <div class="dba-title">
                                  ${escapeHtml(rec.dba)}
                                  ${
                                    closedFlag
                                      ? '<span class="closure-note">· Closed by DOHMH</span>'
                                      : ''
                                  }
                                </div>
                                <div class="dba-meta">
                                  ${escapeHtml(rec.building)} ${escapeHtml(rec.street)} ·
                                  ${escapeHtml(rec.cuisineDescription)} ·
                                  ${escapeHtml(formatPhone(rec.phone))}
                                </div>
                              </td>
                              <td>
                                ${escapeHtml(rec.boro)} ·
                                <span class="mono" style="font-size:12px;color:var(--text-muted);">
                                  ${escapeHtml(rec.zipcode || '—')}
                                </span>
                              </td>
                              <td>
                                <span class="${categoryClass(rec.primaryCategory)}">
                                  ${escapeHtml(rec.primaryCategory)}
                                </span>
                                ·
                                <span class="mono" style="font-size:12px;color:var(--text-muted);">
                                  ${escapeHtml(firstCode)}
                                </span>
                                ${
                                  rec.violationCount > 1
                                    ? `<span class="mono" style="font-size:12px;color:var(--text-muted);"> (+${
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
                              <td class="text-right mono" style="font-size:12px;color:var(--text-secondary);">
                                ${escapeHtml(rec.latestInspectionDate)}
                              </td>
                              <td class="text-right">
                                <a href="/restaurant/${encodeURIComponent(
                                  rec.slug
                                )}" class="link-btn" data-open-slug="${escapeHtml(
                            rec.slug
                          )}">
                                  View Record →
                                </a>
                              </td>
                            </tr>
                          `;
                        })
                        .join('')}
                    </tbody>
                  </table>
                </div>
                <div class="table-footer-bar">
                  <span class="kicker">
                    Showing <strong class="mono">${shownRecords.length}</strong> of
                    <strong class="mono">${filtered.length}</strong> matching NYC restaurants
                  </span>
                  ${
                    shownRecords.length < filtered.length
                      ? `<button type="button" id="load-more-btn" class="btn-secondary">
                          Show ${Math.min(50, filtered.length - shownRecords.length)} More
                        </button>`
                      : ''
                  }
                </div>
              `
        }
      </section>
    </div>
  `;
}

export function renderDetailHtml(rec, allRecords = [], detailLoading = false) {
  const streetAddr = `${rec.building} ${rec.street}`.trim();
  const benchmarks = computeBenchmarks(rec, allRecords);
  const narrative = buildUniqueNarrative(rec, benchmarks);

  const sameZip = allRecords
    .filter((r) => r.camis !== rec.camis && rec.zipcode && r.zipcode === rec.zipcode)
    .slice(0, 6);

  // Group violations by inspection visit date
  const visitsMap = new Map();
  for (const v of rec.violations) {
    if (!visitsMap.has(v.inspectionDate)) {
      visitsMap.set(v.inspectionDate, []);
    }
    visitsMap.get(v.inspectionDate).push(v);
  }
  const visits = Array.from(visitsMap.entries()).sort((a, b) =>
    b[0].localeCompare(a[0])
  );

  const totalViolNote = rec.latestInspectionTotalViolations
    ? `${rec.latestInspectionTotalViolations} total DOHMH violations on ${rec.latestInspectionDate}`
    : 'Total DOHMH inspection score across all violations';

  return `
    <div class="section-stack">
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;padding-bottom:16px;border-bottom:1px solid var(--border);">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <a href="/" id="back-to-list-btn" class="btn-secondary">
            ← All NYC Citations
          </a>
          <a href="/borough/${boroughToSlug(rec.boro)}" class="btn-secondary" data-filter-boro="${escapeHtml(
    rec.boro
  )}">
            More in ${escapeHtml(rec.boro)}
          </a>
        </div>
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
            <h1 class="page-title" style="margin-top:8px;">
              ${escapeHtml(rec.dba)} — ${escapeHtml(streetAddr)}
            </h1>
            <p class="page-subtitle" style="margin-top:10px;">
              ${escapeHtml(streetAddr)}, ${escapeHtml(rec.boro)}, NY ${escapeHtml(
    rec.zipcode
  )} ·
              <span class="mono">${escapeHtml(formatPhone(rec.phone))}</span>
            </p>

            <div class="stats-3 divider-top">
              <div>
                <p class="kpi-label">Latest Pest Inspection</p>
                <p class="mono" style="margin-top:4px;font-weight:600;">
                  ${escapeHtml(rec.latestInspectionDate)}
                </p>
                <p class="kicker" style="margin-top:2px;">
                  ${visits.length} cited inspection date${visits.length === 1 ? '' : 's'}
                </p>
              </div>
              <div>
                <p class="kpi-label">Total Score &amp; Grade</p>
                <p class="mono" style="margin-top:4px;font-weight:600;">
                  ${
                    rec.latestScore !== null ? `${rec.latestScore} pts` : 'Pending'
                  } · ${escapeHtml(formatGrade(rec.latestGrade))}
                </p>
                <p class="kicker" style="margin-top:2px;">${escapeHtml(totalViolNote)}</p>
              </div>
              <div>
                <p class="kpi-label">Pest Citations Logged</p>
                <p class="mono" style="margin-top:4px;font-weight:600;color:var(--critical);">
                  ${rec.violationCount} (${rec.criticalCount} critical)
                </p>
                <p class="kicker" style="margin-top:2px;">
                  Primary: ${escapeHtml(rec.primaryCategory)}
                </p>
              </div>
            </div>
          </div>

          <section class="card panel-pad">
            <h2 style="font-size:18px;font-weight:600;margin-bottom:10px;">
              Inspection Overview
            </h2>
            <p class="summary-prose">${escapeHtml(narrative.lead)}</p>
            ${
              narrative.context
                ? `<p class="summary-prose" style="margin-top:12px;">${escapeHtml(
                    narrative.context
                  )}</p>`
                : ''
            }
          </section>

          <section class="card" style="overflow:hidden;">
            <div style="padding:14px 24px;border-bottom:1px solid var(--border);background:var(--bg);display:flex;justify-content:space-between;align-items:center;font-weight:600;font-size:14px;">
              <span>Inspection Timeline</span>
              ${
                detailLoading
                  ? `<span class="kicker" style="font-weight:400;">Syncing full DOHMH history...</span>`
                  : `<span class="kicker mono" style="font-weight:400;">${visits.length} visit${
                      visits.length === 1 ? '' : 's'
                    } · ${rec.violations.length} citations</span>`
              }
            </div>
            <div>
              ${visits
                .map(([visitDate, visitViols]) => {
                  const first = visitViols[0];
                  return `
                <div class="visit-group">
                  <div class="visit-header">
                    <div>
                      <span class="mono" style="font-weight:600;">${escapeHtml(
                        visitDate
                      )}</span>
                      <span class="kicker"> · ${escapeHtml(
                        first.inspectionType || 'Cycle Inspection'
                      )}</span>
                    </div>
                    <div class="kicker mono">
                      ${first.score !== null ? `${first.score} pts` : 'Score pending'}${
                    first.grade ? ` · ${escapeHtml(formatGrade(first.grade))}` : ''
                  }
                    </div>
                  </div>
                  ${visitViols
                    .map(
                      (v) => `
                    <article class="violation-item">
                      <div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:6px;">
                        <div style="font-size:14px;">
                          <span class="mono" style="font-weight:600;">Code ${escapeHtml(
                            v.code
                          )}</span> ·
                          <span class="${
                            v.criticalFlag === 'Critical'
                              ? 'cat-critical'
                              : 'cat-warning'
                          }">
                            ${escapeHtml(v.category)} (${escapeHtml(v.criticalFlag)})
                          </span>
                        </div>
                      </div>
                      <p style="font-size:14px;line-height:1.6;color:var(--text);">
                        ${escapeHtml(v.description)}
                      </p>
                      <p style="font-size:12px;color:var(--text-muted);margin-top:6px;">
                        Action: ${escapeHtml(v.action)}
                      </p>
                    </article>
                  `
                    )
                    .join('')}
                </div>
              `;
                })
                .join('')}
            </div>
          </section>
        </div>

        <aside class="section-stack">
          <div class="card panel-pad">
            <h2 style="font-size:15px;font-weight:600;margin-bottom:8px;">
              Neighborhood Comparison
            </h2>
            <div class="benchmark-row">
              <span style="color:var(--text-secondary);">This Restaurant</span>
              <span class="mono" style="font-weight:600;">
                ${rec.latestScore !== null ? `${rec.latestScore} pts` : 'Pending'}
              </span>
            </div>
            <div class="benchmark-row">
              <span style="color:var(--text-secondary);">ZIP ${escapeHtml(
                rec.zipcode || 'Area'
              )} Avg Score</span>
              <span class="mono" style="font-weight:600;">
                ${
                  benchmarks.zipAvgScore !== null
                    ? `${benchmarks.zipAvgScore} pts`
                    : '—'
                }
              </span>
            </div>
            <div class="benchmark-row">
              <span style="color:var(--text-secondary);">Cited in ZIP ${escapeHtml(
                rec.zipcode || '—'
              )}</span>
              <span class="mono">${benchmarks.zipCount} places</span>
            </div>
            <div class="benchmark-row">
              <span style="color:var(--text-secondary);">${escapeHtml(
                rec.cuisineDescription
              )} in ${escapeHtml(rec.boro)}</span>
              <span class="mono">${benchmarks.cuisineBoroCount} places</span>
            </div>
            <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border);font-size:12px;">
              <a href="/nyc-grading-guide" data-nav="guide" style="color:var(--accent);font-weight:600;text-decoration:none;">
                Read NYC Grade &amp; Violation Code Guide →
              </a>
            </div>
          </div>

          <div class="card panel-pad">
            <h2 style="font-size:15px;font-weight:600;">
              ${
                rec.zipcode
                  ? `Nearby Cited Restaurants in ZIP ${escapeHtml(rec.zipcode)}`
                  : `Other Cited Restaurants in ${escapeHtml(rec.boro)}`
              }
            </h2>
            ${
              sameZip.length === 0
                ? `<p class="kicker" style="margin-top:10px;line-height:1.5;">No other establishments in ZIP ${escapeHtml(
                    rec.zipcode
                  )} appear in the current index. <a href="/borough/${boroughToSlug(
                    rec.boro
                  )}" style="color:var(--accent);">Browse ${escapeHtml(
                    rec.boro
                  )} records</a>.</p>`
                : `<div class="nearby-list" style="margin-top:8px;">
                    ${sameZip
                      .map(
                        (near) => `
                      <a href="/restaurant/${encodeURIComponent(
                        near.slug
                      )}" class="nearby-link" data-open-slug="${escapeHtml(near.slug)}">
                        <div class="nearby-title">${escapeHtml(near.dba)}</div>
                        <div class="nearby-meta">
                          ${escapeHtml(near.building)} ${escapeHtml(near.street)} ·
                          ${escapeHtml(near.primaryCategory)} ·
                          <span class="mono">${escapeHtml(
                            near.latestInspectionDate
                          )}</span>
                        </div>
                      </a>
                    `
                      )
                      .join('')}
                  </div>`
            }
          </div>
        </aside>
      </div>
    </div>
  `;
}

export function renderGuideHtml() {
  return `
    <div class="section-stack">
      <section class="page-header">
        <div class="page-header-copy">
          <p class="kicker">NYC Department of Health &amp; Mental Hygiene Reference</p>
          <h1 class="page-title">NYC Restaurant Grading &amp; Pest Violation Guide</h1>
          <p class="page-subtitle">
            Understand what NYC letter grades, inspection scores, and DOHMH pest violation
            codes mean when reading a restaurant's public inspection record.
          </p>
        </div>
        <a href="/" class="btn-secondary" data-nav="directory">
          ← Browse Cited Restaurants
        </a>
      </section>

      <div class="detail-grid">
        <section class="card panel-pad">
          <h2 style="font-size:18px;font-weight:600;margin-bottom:14px;">
            Pest &amp; Vermin Violation Codes Tracked
          </h2>
          <dl class="guide-list">
            <div>
              <dt>Code 04K — Rats or Evidence of Rats (Critical · NYCHC §81.23(a))</dt>
              <dd>Inspectors observed live rats, droppings, gnaw marks, or burrows in food preparation or storage areas.</dd>
            </div>
            <div>
              <dt>Code 04L — Mice or Evidence of Mice (Critical · NYCHC §81.23(a))</dt>
              <dd>Live mice, droppings, or nesting evidence documented on premises.</dd>
            </div>
            <div>
              <dt>Code 04M — Live Roaches (Critical · NYCHC §81.23(a))</dt>
              <dd>Live cockroaches observed in kitchen, storage, or dining areas.</dd>
            </div>
            <div>
              <dt>Code 04N — Filth or FRSA Flies (Critical · NYCHC §81.23(a))</dt>
              <dd>Presence of filth flies or food/refuse/sewage-associated flies such as drain, fruit, or house flies.</dd>
            </div>
            <div>
              <dt>Code 04O — Unauthorized Live Animals (Critical · NYCHC §81.25)</dt>
              <dd>Live animals other than fish in a tank or permitted service animals inside the food facility.</dd>
            </div>
            <div>
              <dt>Code 08A — Vermin Harborage Conditions (General · NYCHC §81.23)</dt>
              <dd>Structural gaps, missing door sweeps, or clutter allowing pests to enter or shelter.</dd>
            </div>
            <div>
              <dt>Code 08B — Pest-Prone Garbage Receptacles (General · NYCHC §81.24)</dt>
              <dd>Uncovered, leaking, or poorly maintained garbage containers that attract rodents and insects.</dd>
            </div>
            <div>
              <dt>Code 08C — Improper Pesticide Use or Storage (General · NYCHC §81.23(d))</dt>
              <dd>Unlabeled chemicals, unprotected bait stations, or pesticides applied improperly near food areas.</dd>
            </div>
          </dl>
        </section>

        <aside class="card panel-pad">
          <h2 style="font-size:16px;font-weight:600;margin-bottom:14px;">
            NYC Letter Grades &amp; Point Scale
          </h2>
          <dl class="guide-list">
            <div>
              <dt>Grade A (0–13 points)</dt>
              <dd>Lowest violation point total; passed routine inspection standards.</dd>
            </div>
            <div>
              <dt>Grade B (14–27 points)</dt>
              <dd>Moderate violations cited; restaurant may post Grade B or Grade Pending while awaiting re-inspection.</dd>
            </div>
            <div>
              <dt>Grade C (28+ points)</dt>
              <dd>High total violation points across the inspection visit; triggers stricter follow-up.</dd>
            </div>
            <div>
              <dt>Grade Z or P (Pending)</dt>
              <dd>Grade Pending during adjudication (Z) or following a DOHMH closure and reopening check (P).</dd>
            </div>
            <div>
              <dt>Note on Total Inspection Score</dt>
              <dd>DOHMH scores combine points from <em>all</em> violations found during a visit (food temperature, sanitization, plumbing, and pests), not pest violations alone.</dd>
            </div>
          </dl>
        </aside>
      </div>
    </div>
  `;
}

export function renderBoroughsHtml(snap) {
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
                <a href="/borough/${boroughToSlug(
                  s.boro
                )}" class="btn-secondary" data-filter-boro="${escapeHtml(s.boro)}">
                  View ${escapeHtml(s.boro)} →
                </a>
              </div>
            `;
          })
          .join('')}
      </section>
    </div>
  `;
}

export function renderArchiveHtml(list, selectedFile = null) {
  const selected =
    list.find((s) => s.filename === selectedFile) || list[0] || null;

  return `
    <div class="section-stack">
      <section class="page-header">
        <div class="page-header-copy">
          <p class="kicker">Open JSON Datasets · NYC DOHMH Pest Citations</p>
          <h1 class="page-title">Public JSON Data Exports</h1>
          <p class="page-subtitle">
            Download the permanent master restaurant index, the rolling 30-day dataset,
            or daily slices grouped by actual NYC DOHMH inspection date.
          </p>
        </div>
        <button type="button" id="refresh-archive-btn" class="btn-secondary">
          Refresh Exports
        </button>
      </section>

      <div class="split-grid">
        <div class="card">
          <div style="padding:12px 18px;border-bottom:1px solid var(--border);background:var(--bg);font-size:12px;font-weight:600;color:var(--text-secondary);">
            Available JSON Files
          </div>
          ${
            list.length === 0
              ? `<div class="loading-box">Loading datasets...</div>`
              : list
                  .map(
                    (s) => `
                  <button type="button" class="archive-item ${
                    selected?.filename === s.filename ? 'active' : ''
                  }" data-archive-file="${escapeHtml(s.filename)}">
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
                      } violations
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
                        filename: selected.filename,
                        date: selected.date,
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
              : `<div class="empty-box">Select a dataset to preview and download JSON.</div>`
          }
        </div>
      </div>
    </div>
  `;
}

export function renderNotFoundHtml(path) {
  return `
    <div class="card empty-box" style="margin-top:16px;">
      <h1 class="page-title" style="font-size:26px;margin-bottom:10px;">Page Not Found</h1>
      <p style="margin-bottom:20px;">
        No inspection page exists at <span class="mono">${escapeHtml(path)}</span>.
      </p>
      <a href="/" class="btn-primary">Return to NYC Citations Directory</a>
    </div>
  `;
}
