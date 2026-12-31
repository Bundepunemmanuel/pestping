export const BOROUGHS = ['All', 'Manhattan', 'Brooklyn', 'Queens', 'Bronx', 'Staten Island'];
export const FIVE_BOROUGHS = ['Manhattan', 'Brooklyn', 'Queens', 'Bronx', 'Staten Island'];

export const REGIONS = [
  { id: 'All', label: 'All Regions', shortLabel: 'All Regions', path: '/' },
  {
    id: 'nyc',
    label: 'New York City, NY',
    shortLabel: 'NYC',
    path: '/nyc',
    datasetLabel: 'NYC Open Data — DOHMH Restaurant Inspection Results (43nn-pn8j)',
    datasetUrl:
      'https://data.cityofnewyork.us/Health/DOHMH-New-York-City-Restaurant-Inspection-Results/43nn-pn8j',
  },
  {
    id: 'ny-state',
    label: 'New York State',
    shortLabel: 'NY State',
    path: '/ny-state',
    datasetLabel: 'NY State Open Data — Food Service Establishment Last Inspection (cnih-y5dw)',
    datasetUrl:
      'https://health.data.ny.gov/Health/Food-Service-Establishment-Last-Inspection/cnih-y5dw',
  },
  {
    id: 'chicago',
    label: 'Chicago, IL',
    shortLabel: 'Chicago',
    path: '/chicago',
    datasetLabel: 'Chicago Data Portal — Food Inspections (4ijn-s7e5)',
    datasetUrl:
      'https://data.cityofchicago.org/Health-Human-Services/Food-Inspections/4ijn-s7e5',
  },
  {
    id: 'seattle',
    label: 'Seattle / King County, WA',
    shortLabel: 'Seattle',
    path: '/seattle',
    datasetLabel: 'King County Open Data — Food Establishment Inspection Data (r878-4sxa)',
    datasetUrl:
      'https://data.kingcounty.gov/Health-Wellness/Food-Establishment-Inspection-Data/r878-4sxa',
  },
];

export const REGION_MAP = Object.fromEntries(REGIONS.map((r) => [r.id, r]));

export const CATEGORIES = [
  'Rats',
  'Mice',
  'Roaches',
  'Flies',
  'Insects & Rodents',
  'Vermin Harborage',
  'Live Animals',
  'Pest-Prone Garbage',
  'Improper Pesticides',
  'Unspecified Pest Code',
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
  return raw || '';
}

export function formatGrade(grade) {
  if (!grade) return 'Ungraded';
  const g = String(grade).trim();
  const up = g.toUpperCase();
  if (up === 'Z') return 'Grade Z (Pending)';
  if (up === 'P') return 'Grade P (Pending)';
  if (up === 'N') return 'Not Yet Graded';
  if (up === 'A' || up === 'B' || up === 'C') return `Grade ${up}`;
  return g;
}

export function formatOutcome(rec) {
  const region = rec.region || 'nyc';
  if (region === 'nyc') {
    const scorePart = rec.latestScore !== null ? `${rec.latestScore} pts` : '—';
    const gradePart = rec.latestGrade ? ` · ${formatGrade(rec.latestGrade)}` : '';
    return `${scorePart}${gradePart}`;
  }
  if (region === 'seattle') {
    const scorePart = rec.latestScore !== null ? `${rec.latestScore} pts` : '—';
    const gradePart = rec.latestGrade ? ` · ${rec.latestGrade}` : '';
    return `${scorePart}${gradePart}`;
  }
  if (region === 'chicago') {
    return rec.latestGrade || 'Inspected';
  }
  return rec.latestGrade || 'Cited';
}

export function regionDisplayName(region) {
  return REGION_MAP[region]?.label || 'New York City, NY';
}

export function regionShortName(region) {
  return REGION_MAP[region]?.shortLabel || 'NYC';
}

export function categoryClass(category) {
  if (
    category === 'Rats' ||
    category === 'Mice' ||
    category === 'Live Animals' ||
    category === 'Insects & Rodents'
  ) {
    return 'cat-critical';
  }
  if (category === 'Roaches' || category === 'Flies') return 'cat-warning';
  return 'cat-default';
}

export function getPrimaryCode(rec) {
  if (!rec) return '';
  if (rec.primaryCode) return rec.primaryCode;
  const viols = Array.isArray(rec.violations) ? rec.violations : [];
  const matchingCritical = viols.find(
    (v) => v.category === rec.primaryCategory && v.criticalFlag === 'Critical'
  );
  if (matchingCritical?.code) return matchingCritical.code;
  const matchingAny = viols.find((v) => v.category === rec.primaryCategory);
  if (matchingAny?.code) return matchingAny.code;
  return viols[0]?.code || '';
}

export function getClosureEntry(rec) {
  const viols = Array.isArray(rec?.violations) ? rec.violations : [];
  const closures = viols.filter((v) => {
    const act = String(v.action || '').toLowerCase();
    return (
      act.includes('closed by dohmh') ||
      act.includes('re-closed by dohmh') ||
      act.includes('business closed during inspection')
    );
  });
  if (closures.length === 0) return null;
  closures.sort((a, b) =>
    String(b.inspectionDate || '').localeCompare(String(a.inspectionDate || ''))
  );
  return closures[0];
}

export function computeBenchmarks(rec, allRecords = []) {
  const region = rec.region || 'nyc';
  const regionPeers = allRecords.filter((r) => (r.region || 'nyc') === region);
  const zipPeers = regionPeers.filter(
    (r) => rec.zipcode && r.zipcode === rec.zipcode
  );

  const zipScored = zipPeers.filter(
    (r) => typeof r.latestScore === 'number' && (region === 'nyc' || region === 'seattle')
  );
  const zipAvgScore =
    zipScored.length > 0
      ? Math.round(
          zipScored.reduce((sum, r) => sum + r.latestScore, 0) / zipScored.length
        )
      : null;

  const areaPeers = regionPeers.filter((r) => r.boro === rec.boro);
  const cuisineAreaPeers = areaPeers.filter(
    (r) => r.cuisineDescription === rec.cuisineDescription
  );

  let scoreComparison = '';
  if (
    (region === 'nyc' || region === 'seattle') &&
    typeof rec.latestScore === 'number' &&
    zipAvgScore !== null &&
    zipScored.length > 1 &&
    rec.zipcode
  ) {
    const diff = rec.latestScore - zipAvgScore;
    if (diff > 0) {
      scoreComparison = `Its score was ${rec.latestScore}, ${diff} point${
        diff === 1 ? '' : 's'
      } above the ZIP ${rec.zipcode} average of ${zipAvgScore}.`;
    } else if (diff < 0) {
      const absDiff = Math.abs(diff);
      scoreComparison = `Its score was ${rec.latestScore}, ${absDiff} point${
        absDiff === 1 ? '' : 's'
      } below the ZIP ${rec.zipcode} average of ${zipAvgScore}.`;
    } else {
      scoreComparison = `Its score was ${rec.latestScore}, matching the ZIP ${rec.zipcode} average of ${zipAvgScore}.`;
    }
  }

  return {
    regionCount: regionPeers.length,
    zipCount: zipPeers.length,
    zipScoredCount: zipScored.length,
    zipAvgScore,
    areaCount: areaPeers.length,
    cuisineAreaCount: cuisineAreaPeers.length,
    scoreComparison,
  };
}

export function buildUniqueNarrative(rec, benchmarks) {
  const region = rec.region || 'nyc';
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

  const closureEntry = getClosureEntry(rec);
  const reopenedEntry = rec.violations.find((v) =>
    String(v.action || '').toLowerCase().includes('re-opened by dohmh')
  );

  const codeCounts = new Map();
  for (const v of rec.violations) {
    codeCounts.set(v.category, (codeCounts.get(v.category) || 0) + 1);
  }
  const topRecurring = Array.from(codeCounts.entries()).sort((a, b) => b[1] - a[1]);

  let lead = '';

  if (closureEntry) {
    const isReclosed = String(closureEntry.action).toLowerCase().includes('re-closed');
    const agencyLabel =
      region === 'seattle' ? 'King County Public Health' : 'NYC health inspectors';
    lead = `${agencyLabel} recorded ${rec.dba} (${streetAddr}) as ${
      isReclosed ? 're-closed at inspection' : 'closed at inspection'
    } on ${closureEntry.inspectionDate} after documenting ${categoryListText}${
      rec.latestScore !== null ? ` alongside a ${rec.latestScore}-point inspection score` : ''
    }.`;
  } else if (reopenedEntry) {
    lead = `Following a prior closure, ${rec.dba} at ${streetAddr} underwent a DOHMH reopening check on ${reopenedEntry.inspectionDate} where inspectors still noted ${categoryListText}.`;
  } else if (uniqueDates.length >= 2) {
    lead = `Between ${earliestDate} and ${rec.latestInspectionDate}, ${rec.dba} (${rec.boro}, ${rec.state}) accumulated ${rec.violationCount} pest or vermin citations across ${uniqueDates.length} separate inspections—most frequently for ${topRecurring[0][0].toLowerCase()} (${topRecurring[0][1]}x).`;
  } else if (region === 'chicago') {
    const resultWord = rec.latestGrade || 'Inspected';
    lead = `Chicago Department of Public Health inspectors logged a "${resultWord}" inspection for ${rec.dba} (${streetAddr}) on ${rec.latestInspectionDate} after citing ${categoryListText} during a ${
      latestVisitViols[0]?.inspectionType || 'food safety'
    } review.`;
  } else if (region === 'seattle') {
    lead = `Public Health – Seattle & King County cited ${rec.dba} in ${rec.boro}, WA (${streetAddr}) on ${rec.latestInspectionDate} for ${categoryListText}, recording ${
      rec.latestScore !== null ? `${rec.latestScore} inspection points` : 'a violation notice'
    }${rec.latestGrade ? ` (${rec.latestGrade})` : ''}.`;
  } else if (region === 'ny-state') {
    lead = `${rec.boro} health inspectors cited ${rec.dba} (${streetAddr}) on ${rec.latestInspectionDate} for ${categoryListText} (${
      latestVisitViols.map((v) => v.code).join(', ')
    }), with ${
      rec.latestGrade ? `${rec.latestGrade} citations` : 'inspection findings'
    } recorded across that visit.`;
  } else if (rec.latestGrade === 'A' || rec.criticalCount === 0) {
    lead = `While ${rec.dba} (${streetAddr}) ${
      rec.latestGrade === 'A'
        ? `maintained a Grade A (${rec.latestScore} points)`
        : 'recorded no critical pest violations'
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
    }), leaving the ${rec.cuisineDescription.toLowerCase()} establishment with ${
      rec.latestScore !== null ? `${rec.latestScore} total points` : 'an unfinalized score'
    } (${formatGrade(rec.latestGrade)}).`;
  }

  const peerNotes = [];
  if (benchmarks.scoreComparison) {
    peerNotes.push(benchmarks.scoreComparison);
  }
  if (benchmarks.zipCount > 1 && rec.zipcode) {
    peerNotes.push(
      `It is one of ${benchmarks.zipCount} cited food establishments in ZIP ${rec.zipcode}.`
    );
  }
  if (benchmarks.cuisineAreaCount > 1) {
    peerNotes.push(
      `Public records also list ${benchmarks.cuisineAreaCount} ${rec.cuisineDescription} venues with recent pest citations in ${rec.boro}.`
    );
  } else if (benchmarks.regionCount > 1) {
    peerNotes.push(
      `Across ${regionDisplayName(region)}, ${benchmarks.regionCount} food establishments appear in the active pest index.`
    );
  }

  return { lead, context: peerNotes.join(' ') };
}

function shortenCategoryForTitle(cat) {
  if (cat === 'Vermin Harborage') return 'Vermin Harborage';
  if (cat === 'Insects & Rodents') return 'Insects & Rodents';
  if (cat === 'Pest-Prone Garbage') return 'Garbage & Pests';
  if (cat === 'Improper Pesticides') return 'Pesticides';
  if (cat === 'Unspecified Pest Code') return 'Pest Code';
  return cat || 'Pest Citations';
}

function shortRegionLocation(record) {
  const region = record.region || 'nyc';
  if (region === 'nyc') return record.boro || 'NYC';
  if (region === 'chicago') return 'Chicago';
  if (region === 'seattle') {
    return record.boro === 'Seattle' ? 'Seattle' : `${record.boro}, WA`;
  }
  const countyClean = String(record.boro || 'NY').replace(/\s+County$/i, '');
  return `${countyClean}, NY`;
}

export function buildRestaurantSeo(record, baseUrl) {
  const streetAddr = `${record.building} ${record.street}`.trim();
  const stateCode = record.state || 'NY';
  const pagePath = `/restaurant/${encodeURIComponent(record.slug)}`;
  const canonicalUrl = `${baseUrl}${pagePath}`;
  const year =
    String(record.latestInspectionDate || '').slice(0, 4) ||
    String(new Date().getFullYear());
  const loc = shortRegionLocation(record);
  const catShort = shortenCategoryForTitle(record.primaryCategory);
  const primaryCode = getPrimaryCode(record);
  const closureEntry = getClosureEntry(record);

  const isFail = /^fail$/i.test(String(record.latestGrade || '').trim());
  const isUnsat = /unsatisfactory/i.test(String(record.latestGrade || ''));

  const suffix = closureEntry
    ? `Closed at inspection (${closureEntry.inspectionDate}) — ${catShort}`
    : isFail
      ? `Failed — ${catShort} (${year})`
      : isUnsat
        ? `Unsatisfactory — ${catShort} (${year})`
        : `${catShort} Cited (${year})`;

  const prefixMeta = ` (${loc}): ${suffix}`;
  const maxDbaLen = Math.max(16, (closureEntry ? 78 : 64) - prefixMeta.length);
  const dbaTitle =
    record.dba.length > maxDbaLen
      ? `${record.dba.slice(0, maxDbaLen - 1).trim()}…`
      : record.dba;

  const title = `${dbaTitle}${prefixMeta}`;
  const closureDesc = closureEntry
    ? ` Closed at inspection (${closureEntry.inspectionDate}).`
    : '';
  const codeText = primaryCode ? ` (${primaryCode})` : '';
  const desc = `${record.dba} at ${streetAddr}, ${record.boro}, ${stateCode} ${record.zipcode}: ${record.violationCount} food establishment pest citation(s) through ${record.latestInspectionDate} (${record.primaryCategory}${codeText}; ${formatOutcome(record)}).${closureDesc} Check the official record.`;

  const jsonLd = [
    {
      '@context': 'https://schema.org',
      '@type': 'FoodEstablishment',
      name: record.dba,
      servesCuisine: record.cuisineDescription,
      telephone: record.phone || undefined,
      url: canonicalUrl,
      address: {
        '@type': 'PostalAddress',
        streetAddress: streetAddr,
        addressLocality: record.boro,
        addressRegion: stateCode,
        postalCode: record.zipcode,
        addressCountry: 'US',
      },
      identifier: `${record.agency || 'DOHMH'}-${record.camis}`,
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
            text: `${record.dba} has ${record.violationCount} recorded public health pest citation(s), most recently on ${record.latestInspectionDate} for ${record.primaryCategory}${codeText}.${closureDesc} Citations may be disputed or changed. Check the official record.`,
          },
        },
        {
          '@type': 'Question',
          name: `What was ${record.dba}'s inspection outcome on ${record.latestInspectionDate}?`,
          acceptedAnswer: {
            '@type': 'Answer',
            text: `${record.dba} recorded ${formatOutcome(record)} during its ${record.latestInspectionDate} inspection.`,
          },
        },
      ],
    },
  ];

  return { title, desc, canonicalUrl, pagePath, jsonLd };
}

export function buildDirectorySeo({
  selectedRegion = 'All',
  selectedBorough = 'All',
  snapshot = null,
} = {}) {
  const year = String(new Date().getFullYear());
  const records = snapshot?.records || [];

  if (selectedRegion === 'nyc' && selectedBorough !== 'All') {
    const count = records.filter(
      (r) => (r.region || 'nyc') === 'nyc' && r.boro === selectedBorough
    ).length;
    return {
      title: `${selectedBorough} Food Establishment Pest Inspections (${year})`,
      description: `See ${count || 'recent'} ${selectedBorough}, NY food establishments cited by NYC DOHMH inspectors for rats, mice, roaches, flies, or vermin harborage in the last 30 days.`,
      path: `/borough/${boroughToSlug(selectedBorough)}`,
    };
  }

  if (selectedRegion !== 'All') {
    const count = records.filter((r) => (r.region || 'nyc') === selectedRegion).length;
    const label = regionDisplayName(selectedRegion);
    const titles = {
      nyc: `NYC Food Establishment Pest Inspections (${year})`,
      chicago: `Chicago Food Establishment Pest Inspections (${year})`,
      seattle: `Seattle / King County Food Establishment Pest Inspections (${year})`,
      'ny-state': `NY State Food Establishment Pest Inspections (${year})`,
    };
    return {
      title: titles[selectedRegion] || `${label} Food Establishment Pest Inspections (${year})`,
      description: `Browse ${count || 'recent'} food establishments in ${label} cited by public health inspectors for pest violations over the last 30 days.`,
      path: REGION_MAP[selectedRegion]?.path || '/',
    };
  }

  return {
    title: 'Food Establishment Pest Inspections: NYC, NY State, Chicago and Seattle',
    description:
      'Food establishment pest inspections across NYC, NY State, Chicago, and Seattle / King County. Search recent citations from official public health records.',
    path: '/',
  };
}

export function buildStaticPageSeo(page) {
  const year = String(new Date().getFullYear());
  if (page === 'boroughs') {
    return {
      title: `Food Establishment Pest Citations by Region & NYC Borough (${year})`,
      description:
        'Compare active food establishment pest citations across New York City boroughs, New York State counties, Chicago, and Seattle / King County over the last 30 days.',
      path: '/boroughs',
    };
  }
  return {
    title: `Food Establishment Grading & Pest Violation Codes (${year})`,
    description:
      'Reference guide to food establishment health grading and pest violation codes across NYC DOHMH, Chicago CDPH, Seattle / King County, and New York State DOH.',
    path: '/nyc-grading-guide',
  };
}

export function renderDirectoryHtml(
  snap,
  {
    selectedRegion = 'All',
    selectedBorough = 'All',
    selectedCategory = 'All',
    searchQuery = '',
    sortBy = 'newest',
    visibleLimit = 50,
    loading = false,
    error = null,
    headingOverride = null,
    subtitleOverride = null,
  } = {}
) {
  const records = snap?.records || [];
  const q = searchQuery.trim().toLowerCase();

  const regionScoped = records.filter(
    (rec) => selectedRegion === 'All' || (rec.region || 'nyc') === selectedRegion
  );

  const areaScoped = regionScoped.filter((rec) => {
    if (selectedRegion === 'nyc' && selectedBorough !== 'All') {
      return rec.boro === selectedBorough;
    }
    return true;
  });

  const categoryCounts = {};
  for (const cat of CATEGORIES) categoryCounts[cat] = 0;
  for (const rec of areaScoped) {
    const seen = new Set();
    for (const v of rec.violations) {
      if (!seen.has(v.category)) {
        categoryCounts[v.category] = (categoryCounts[v.category] || 0) + 1;
        seen.add(v.category);
      }
    }
  }

  const filtered = areaScoped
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
        rec.boro.toLowerCase().includes(q) ||
        rec.zipcode.toLowerCase().includes(q) ||
        rec.cuisineDescription.toLowerCase().includes(q) ||
        rec.camis.toLowerCase().includes(q)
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

  let topLocation = 'New York City';
  let topLocationCount = filtered.length;
  if (selectedRegion === 'nyc') {
    const counts = snap?.boroughCounts || {};
    const sorted = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    topLocation = selectedBorough === 'All' ? sorted[0]?.[0] || 'Manhattan' : selectedBorough;
    topLocationCount =
      selectedBorough === 'All' ? sorted[0]?.[1] ?? filtered.length : filtered.length;
  } else if (selectedRegion === 'All' && snap?.regionCounts) {
    const sorted = Object.entries(snap.regionCounts).sort((a, b) => b[1] - a[1]);
    const topKey = sorted[0]?.[0] || 'nyc';
    topLocation = regionShortName(topKey);
    topLocationCount = sorted[0]?.[1] ?? filtered.length;
  } else {
    topLocation = regionShortName(selectedRegion);
    topLocationCount = filtered.length;
  }

  const windowText =
    snap?.windowStart && snap?.latestInspectionDate
      ? `${snap.windowStart} to ${snap.latestInspectionDate}`
      : 'Last 30 days';

  const titleText =
    headingOverride ||
    (selectedRegion === 'All'
      ? 'Food Establishment Pest Inspections: NYC, NY State, Chicago and Seattle'
      : `${regionDisplayName(selectedRegion)} Food Establishment Pest Inspections`);
  const subText =
    subtitleOverride ||
    'Public health inspection citations from the last 30 days across New York City, New York State, Chicago, and Seattle / King County.';

  return `
    <div class="section-stack">
      <section class="hero-ledger">
        <div class="hero-copy">
          <div style="display:flex;flex-direction:column;gap:10px;">
            <p class="kicker">${escapeHtml(
              snap?.source || 'NYC DOHMH · NY State DOH · Chicago CDPH · King County PH'
            )} · Inspections ${escapeHtml(windowText)}</p>
            <h1 class="page-title">${escapeHtml(titleText)}</h1>
            <p class="page-subtitle">${escapeHtml(subText)}</p>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;">
            <a href="/nyc-grading-guide" class="btn-secondary" data-nav="guide">
              How Inspection Grading Works
            </a>
          </div>
        </div>

        <div class="ledger-box" aria-label="Registry summary">
          <div class="ledger-cell">
            <p class="kpi-label">Cited Establishments</p>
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
              selectedRegion === 'nyc' ? 'NYC Borough Lead' : 'Top Region'
            }</p>
            <p class="kpi-value">${loading ? '—' : escapeHtml(topLocation)}</p>
            <p class="kpi-note mono">${
              loading ? '' : `${topLocationCount} establishments`
            }</p>
          </div>
          <div class="ledger-cell">
            <p class="kpi-label">Latest Inspection</p>
            <p class="kpi-value mono">${
              loading ? '—' : escapeHtml(snap?.latestInspectionDate || snap?.date || '—')
            }</p>
            <p class="kpi-note">Updated daily · 4 regions</p>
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
          All Pest Codes <span class="mono">(${areaScoped.length})</span>
        </button>
        ${CATEGORIES.filter((cat) => (categoryCounts[cat] || 0) > 0 || selectedCategory === cat)
          .map(
            (cat) => `
          <button type="button" class="cat-filter-btn ${
            selectedCategory === cat ? 'active' : ''
          }" data-quick-cat="${escapeHtml(cat)}">
            ${escapeHtml(cat)} <span class="mono">(${categoryCounts[cat] || 0})</span>
          </button>
        `
          )
          .join('')}
      </section>

      <section class="toolbar">
        <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;">
          <div class="segmented-bar" role="tablist" aria-label="Filter by region">
            ${REGIONS.map((reg) => {
              const count =
                reg.id === 'All'
                  ? records.length
                  : snap?.regionCounts?.[reg.id] ??
                    records.filter((r) => (r.region || 'nyc') === reg.id).length;
              return `
              <a href="${reg.path}" class="seg-btn ${
                selectedRegion === reg.id ? 'active' : ''
              }" data-region="${escapeHtml(reg.id)}">
                ${escapeHtml(reg.shortLabel)} <span class="mono" style="opacity:0.75;">(${count})</span>
              </a>
            `;
            }).join('')}
          </div>

          ${
            selectedRegion === 'nyc'
              ? `<div class="segmented-bar" role="tablist" aria-label="Filter NYC borough">
                  ${BOROUGHS.map((b) => {
                    const href = b === 'All' ? '/nyc' : `/borough/${boroughToSlug(b)}`;
                    return `
                    <a href="${href}" class="seg-btn ${
                      selectedBorough === b ? 'active' : ''
                    }" data-boro="${escapeHtml(b)}">
                      ${b === 'All' ? 'All NYC' : escapeHtml(b)}
                    </a>
                  `;
                  }).join('')}
                </div>`
              : ''
          }
        </div>

        <div class="filter-controls">
          <input
            type="search"
            id="search-input"
            class="input"
            placeholder="Search name, street, county, ZIP..."
            value="${escapeHtml(searchQuery)}"
            aria-label="Search establishments"
          />
          <select id="sort-select" class="select" aria-label="Sort records">
            <option value="newest" ${
              sortBy === 'newest' ? 'selected' : ''
            }>Newest Inspection</option>
            <option value="citations" ${
              sortBy === 'citations' ? 'selected' : ''
            }>Most Pest Citations</option>
            <option value="score" ${
              sortBy === 'score' ? 'selected' : ''
            }>Highest Score (NYC/Seattle)</option>
          </select>
        </div>
      </section>

      <section class="card">
        ${
          loading
            ? `<div class="loading-box">Fetching latest 30 days of public health pest inspection records...</div>`
            : filtered.length === 0
              ? `
                <div class="empty-box">
                  <p><strong>No matching pest citations found</strong></p>
                  <p style="margin: 8px 0 16px;">Try clearing your search or region filters.</p>
                  <button type="button" id="reset-filters-btn" class="btn-primary">Reset Filters</button>
                </div>
              `
              : `
                <div class="table-wrap">
                  <table class="records-table">
                    <thead>
                      <tr>
                        <th>Food Establishment &amp; Address</th>
                        <th>City / Area · ZIP</th>
                        <th>Primary Citation</th>
                        <th class="text-right">Result / Score</th>
                        <th class="text-right">Inspected</th>
                        <th class="text-right">Record</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${shownRecords
                        .map((rec) => {
                          const matchingCode = getPrimaryCode(rec);
                          const streetAddr = `${rec.building} ${rec.street}`.trim();
                          const phoneText = formatPhone(rec.phone);
                          const closureEntry = getClosureEntry(rec);
                          return `
                            <tr data-slug="${escapeHtml(rec.slug)}">
                              <td>
                                <div class="dba-title">
                                  ${escapeHtml(rec.dba)}
                                  ${
                                    closureEntry
                                      ? `<span class="closure-note">· Closed at inspection (${escapeHtml(
                                          closureEntry.inspectionDate
                                        )})</span>`
                                      : ''
                                  }
                                </div>
                                <div class="dba-meta">
                                  ${escapeHtml(streetAddr)} ·
                                  ${escapeHtml(rec.cuisineDescription)}${
                            phoneText ? ` · ${escapeHtml(phoneText)}` : ''
                          }
                                </div>
                              </td>
                              <td>
                                ${escapeHtml(rec.boro)}, ${escapeHtml(rec.state || 'NY')} ·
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
                                  ${escapeHtml(matchingCode)}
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
                                ${escapeHtml(formatOutcome(rec))}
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
                    <strong class="mono">${filtered.length}</strong> matching food establishments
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
  const region = rec.region || 'nyc';
  const streetAddr = `${rec.building} ${rec.street}`.trim();
  const phoneText = formatPhone(rec.phone);
  const benchmarks = computeBenchmarks(rec, allRecords);
  const narrative = buildUniqueNarrative(rec, benchmarks);

  const sameZip = allRecords
    .filter(
      (r) =>
        r.camis !== rec.camis &&
        (r.region || 'nyc') === region &&
        rec.zipcode &&
        r.zipcode === rec.zipcode
    )
    .slice(0, 6);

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

  const outcomeSubnote =
    region === 'nyc' && rec.latestInspectionTotalViolations
      ? `${rec.latestInspectionTotalViolations} total DOHMH violations on ${rec.latestInspectionDate}`
      : rec.agency || regionDisplayName(region);

  const regPath = REGION_MAP[region]?.path || '/nyc';
  const regionInfo = REGION_MAP[region] || REGION_MAP.nyc;
  const primaryCode = getPrimaryCode(rec);
  const closureEntry = getClosureEntry(rec);

  return `
    <div class="section-stack">
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;padding-bottom:16px;border-bottom:1px solid var(--border);">
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;">
          <a href="/" id="back-to-list-btn" class="btn-secondary">
            ← All Citations
          </a>
          <a href="${regPath}" class="btn-secondary" data-filter-region="${escapeHtml(region)}">
            More in ${escapeHtml(regionShortName(region))}
          </a>
          ${
            region === 'nyc'
              ? `<a href="/borough/${boroughToSlug(rec.boro)}" class="btn-secondary" data-filter-boro="${escapeHtml(
                  rec.boro
                )}">
                  More in ${escapeHtml(rec.boro)}
                </a>`
              : ''
          }
        </div>
        <button type="button" id="copy-link-btn" class="btn-secondary">
          Copy Page URL
        </button>
      </div>

      <div class="detail-grid">
        <div class="section-stack">
          <div class="card panel-pad">
            <p class="kicker">
              ${escapeHtml(regionDisplayName(region))} · ${escapeHtml(
    rec.cuisineDescription
  )} · ${escapeHtml(rec.agency || 'Health Record')} ID
              <span class="mono">${escapeHtml(rec.camis)}</span>
            </p>
            <h1 class="page-title" style="margin-top:8px;">
              ${escapeHtml(rec.dba)} — ${escapeHtml(streetAddr)}
            </h1>
            <p class="page-subtitle" style="margin-top:10px;">
              ${escapeHtml(streetAddr)}, ${escapeHtml(rec.boro)}, ${escapeHtml(
    rec.state || 'NY'
  )} ${escapeHtml(rec.zipcode)}${
    phoneText ? ` · <span class="mono">${escapeHtml(phoneText)}</span>` : ''
  }
            </p>
            ${
              closureEntry
                ? `<p class="closure-note" style="margin-top:8px;font-size:14px;">
                    Closed at inspection (${escapeHtml(closureEntry.inspectionDate)})
                  </p>`
                : ''
            }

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
                <p class="kpi-label">Official Outcome</p>
                <p class="mono" style="margin-top:4px;font-weight:600;">
                  ${escapeHtml(formatOutcome(rec))}
                </p>
                <p class="kicker" style="margin-top:2px;">${escapeHtml(outcomeSubnote)}</p>
              </div>
              <div>
                <p class="kpi-label">Pest Citations Logged</p>
                <p class="mono" style="margin-top:4px;font-weight:600;color:var(--critical);">
                  ${rec.violationCount} (${rec.criticalCount} critical)
                </p>
                <p class="kicker" style="margin-top:2px;">
                  Primary: ${escapeHtml(rec.primaryCategory)}${
    primaryCode ? ` (<span class="mono">${escapeHtml(primaryCode)}</span>)` : ''
  }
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
                  ? `<span class="kicker" style="font-weight:400;">Loading agency history...</span>`
                  : `<span class="kicker mono" style="font-weight:400;">${visits.length} visit${
                      visits.length === 1 ? '' : 's'
                    } · ${rec.violations.length} citations</span>`
              }
            </div>
            <div>
              ${visits
                .map(([visitDate, visitViols]) => {
                  const first = visitViols[0];
                  const visitOutcome =
                    region === 'nyc' || region === 'seattle'
                      ? `${first.score !== null ? `${first.score} pts` : 'Score pending'}${
                          first.grade ? ` · ${formatGrade(first.grade)}` : ''
                        }`
                      : first.grade || 'Inspected';
                  return `
                <div class="visit-group">
                  <div class="visit-header">
                    <div>
                      <span class="mono" style="font-weight:600;">${escapeHtml(
                        visitDate
                      )}</span>
                      <span class="kicker"> · ${escapeHtml(
                        first.inspectionType || 'Inspection'
                      )}</span>
                    </div>
                    <div class="kicker mono">
                      ${escapeHtml(visitOutcome)}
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
                              : categoryClass(v.category)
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

          <section class="card panel-pad" aria-label="Official government source and disclaimer">
            <h2 style="font-size:15px;font-weight:600;margin-bottom:8px;">
              Official Source &amp; Verification
            </h2>
            <p style="font-size:14px;line-height:1.6;color:var(--text);">
              This record comes from an official government open dataset (no direct per-establishment permalink is published in the feed). View the official dataset page:
              <a
                href="${escapeHtml(regionInfo.datasetUrl)}"
                target="_blank"
                rel="noopener noreferrer"
                style="color:var(--accent);font-weight:600;text-decoration:underline;"
              >${escapeHtml(regionInfo.datasetLabel)}</a>.
            </p>
            <p style="font-size:13px;line-height:1.5;color:var(--text-secondary);margin-top:8px;">
              Citations may be disputed or changed. Check the official record.
            </p>
          </section>
        </div>

        <aside class="section-stack">
          <div class="card panel-pad">
            <h2 style="font-size:15px;font-weight:600;margin-bottom:8px;">
              Local Comparison
            </h2>
            ${
              benchmarks.scoreComparison
                ? `<p style="font-size:13px;line-height:1.55;color:var(--text);margin-bottom:10px;">
                    ${escapeHtml(benchmarks.scoreComparison)}
                  </p>`
                : ''
            }
            <div class="benchmark-row">
              <span style="color:var(--text-secondary);">This Establishment</span>
              <span class="mono" style="font-weight:600;">
                ${escapeHtml(formatOutcome(rec))}
              </span>
            </div>
            ${
              benchmarks.zipAvgScore !== null && benchmarks.zipScoredCount > 1
                ? `<div class="benchmark-row">
                    <span style="color:var(--text-secondary);">ZIP ${escapeHtml(
                      rec.zipcode || 'Area'
                    )} Avg Score</span>
                    <span class="mono" style="font-weight:600;">
                      ${benchmarks.zipAvgScore} pts
                    </span>
                  </div>`
                : ''
            }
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
              <span class="mono">${benchmarks.cuisineAreaCount} places</span>
            </div>
            <div style="margin-top:14px;padding-top:12px;border-top:1px solid var(--border);font-size:12px;">
              <a href="/nyc-grading-guide" data-nav="guide" style="color:var(--accent);font-weight:600;text-decoration:none;">
                Read Inspection Grading &amp; Code Guide →
              </a>
            </div>
          </div>

          <div class="card panel-pad">
            <h2 style="font-size:15px;font-weight:600;">
              ${
                rec.zipcode
                  ? `Nearby Cited Places in ZIP ${escapeHtml(rec.zipcode)}`
                  : `Other Cited Places in ${escapeHtml(regionShortName(region))}`
              }
            </h2>
            ${
              sameZip.length === 0
                ? `<p class="kicker" style="margin-top:10px;line-height:1.5;">No other establishments in ZIP ${escapeHtml(
                    rec.zipcode
                  )} appear in the current index. <a href="${regPath}" data-filter-region="${escapeHtml(
                    region
                  )}" style="color:var(--accent);">Browse ${escapeHtml(
                    regionShortName(region)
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
                          ${escapeHtml(`${near.building} ${near.street}`.trim())} ·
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
          <p class="kicker">Multi-Agency Public Health Reference</p>
          <h1 class="page-title">Food Establishment Grading &amp; Pest Violation Guide</h1>
          <p class="page-subtitle">
            Each city and state health department uses its own scoring scale and pest
            violation codes. Use this reference to read records across NYC, New York
            State, Chicago, and Seattle / King County.
          </p>
        </div>
        <a href="/" class="btn-secondary" data-nav="directory">
          ← Browse All Citations
        </a>
      </section>

      <div class="detail-grid">
        <section class="card panel-pad">
          <h2 style="font-size:18px;font-weight:600;margin-bottom:14px;">
            Pest Violation Codes &amp; Labeling Rules
          </h2>
          <dl class="guide-list">
            <div>
              <dt>NYC DOHMH — Codes 04K, 04L, 04M, 04N, 04O (Critical)</dt>
              <dd>04K = Rats, 04L = Mice, 04M = Roaches, 04N = Flies, and 04O = Live Animals.</dd>
            </div>
            <div>
              <dt>NYC DOHMH — Codes 08A, 08B, 08C (General)</dt>
              <dd>08A is labeled strictly as &ldquo;Vermin Harborage&rdquo; (never rats/mice/roaches/flies). 08B = Pest-Prone Garbage, 08C = Improper Pesticides.</dd>
            </div>
            <div>
              <dt>Chicago CDPH — Code 38 / 54</dt>
              <dd>A specific pest is named only when the inspector&rsquo;s comments for that record affirmatively report it. General code wording, preventive advice, and negated phrases (such as &ldquo;no mice observed&rdquo;) are ignored.</dd>
            </div>
            <div>
              <dt>Seattle / King County PH — Code 3200</dt>
              <dd>The public King County dataset does not include inspector notes or comments, so Code 3200 citations are labeled &ldquo;Unspecified Pest Code&rdquo; rather than inferring a species from the general code title.</dd>
            </div>
            <div>
              <dt>New York State DOH — Item 14A, 14B, 14C, 13A (Outside NYC)</dt>
              <dd>14A = Insects &amp; Rodents (critical), 14B = Vermin Harborage, 14C = Improper Pesticides, and 13A = Pest-Prone Garbage.</dd>
            </div>
          </dl>
        </section>

        <aside class="card panel-pad">
          <h2 style="font-size:16px;font-weight:600;margin-bottom:14px;">
            How Each Region Grades Inspections
          </h2>
          <dl class="guide-list">
            <div>
              <dt>New York City (A / B / C / Z / P)</dt>
              <dd>0–13 pts = Grade A; 14–27 = Grade B; 28+ = Grade C. Grade Z/P means Pending adjudication or reopening review. Points reflect <em>all</em> violations found on that date.</dd>
            </div>
            <div>
              <dt>Chicago, IL (Pass / Pass w/ Conditions / Fail)</dt>
              <dd>Chicago does not publish point totals or letter grades; establishments receive Pass, Pass with Conditions, or Fail based on Risk 1–3 critical violations.</dd>
            </div>
            <div>
              <dt>Seattle / King County, WA</dt>
              <dd>Publishes cumulative inspection points alongside food-safety ratings (Excellent, Good, Okay, Needs to Improve) and Unsatisfactory flags.</dd>
            </div>
            <div>
              <dt>New York State (Counties Outside NYC)</dt>
              <dd>Reports counts of Critical [RED] vs. Non-Critical violations per inspection rather than a letter grade.</dd>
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

  const regionStats = REGIONS.filter((r) => r.id !== 'All').map((reg) => {
    const regRecords = records.filter((r) => (r.region || 'nyc') === reg.id);
    const critical = regRecords.reduce((sum, r) => sum + (r.criticalCount || 0), 0);
    const citations = regRecords.reduce((sum, r) => sum + (r.violationCount || 0), 0);
    return { ...reg, total: regRecords.length, critical, citations };
  });
  const maxRegionTotal = Math.max(1, ...regionStats.map((s) => s.total));

  const nycRecords = records.filter((r) => (r.region || 'nyc') === 'nyc');
  const boroStats = FIVE_BOROUGHS.map((boro) => {
    const boroRecords = nycRecords.filter((r) => r.boro === boro);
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
  const maxBoroTotal = Math.max(1, ...boroStats.map((s) => s.total));

  return `
    <div class="section-stack">
      <section class="page-header">
        <div class="page-header-copy">
          <p class="kicker">Multi-Region &amp; Borough Breakdown · Inspections ${escapeHtml(
            windowText
          )}</p>
          <h1 class="page-title">Pest Citations by City, State &amp; NYC Borough</h1>
          <p class="page-subtitle">
            Compare active pest citation volume across New York City, New York State
            counties, Chicago, and Seattle / King County over the rolling 30-day window.
          </p>
        </div>
      </section>

      <section class="card">
        <div style="padding:14px 24px;border-bottom:1px solid var(--border);background:var(--bg);font-size:13px;font-weight:600;color:var(--text-secondary);">
          Tracked US Cities &amp; States
        </div>
        ${regionStats
          .map((s) => {
            const pct = Math.round((s.total / maxRegionTotal) * 100);
            return `
              <div class="borough-row">
                <div style="flex:1;min-width:260px;">
                  <div style="display:flex;justify-content:space-between;align-items:baseline;gap:12px;">
                    <h2 style="font-size:18px;font-weight:600;">${escapeHtml(s.label)}</h2>
                    <span class="mono" style="font-size:13px;color:var(--text-secondary);">
                      ${s.total} establishments · ${s.citations} citations (${s.critical} critical)
                    </span>
                  </div>
                  <div class="bar-track">
                    <div class="bar-fill" style="width:${pct}%"></div>
                  </div>
                </div>
                <a href="${s.path}" class="btn-secondary" data-filter-region="${escapeHtml(
              s.id
            )}">
                  View ${escapeHtml(s.shortLabel)} →
                </a>
              </div>
            `;
          })
          .join('')}
      </section>

      <section class="card">
        <div style="padding:14px 24px;border-bottom:1px solid var(--border);background:var(--bg);font-size:13px;font-weight:600;color:var(--text-secondary);">
          New York City Five-Borough Breakdown
        </div>
        ${boroStats
          .map((s) => {
            const pct = Math.round((s.total / maxBoroTotal) * 100);
            return `
              <div class="borough-row">
                <div style="flex:1;min-width:260px;">
                  <div style="display:flex;justify-content:space-between;align-items:baseline;gap:12px;">
                    <h2 style="font-size:18px;font-weight:600;">${escapeHtml(s.boro)}</h2>
                    <span class="mono" style="font-size:13px;color:var(--text-secondary);">
                      ${s.total} food establishments · ${s.critical} critical citations
                    </span>
                  </div>
                  <div class="bar-track">
                    <div class="bar-fill" style="width:${pct}%"></div>
                  </div>
                  <div style="display:flex;flex-wrap:wrap;gap:12px;font-size:12px;color:var(--text-secondary);" class="mono">
                    ${CATEGORIES.filter((c) => s.counts[c] > 0)
                      .map((c) => `<span>${escapeHtml(c)}: ${s.counts[c]}</span>`)
                      .join('')}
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

export function renderNotFoundHtml(path) {
  return `
    <div class="card empty-box" style="margin-top:16px;">
      <h1 class="page-title" style="font-size:26px;margin-bottom:10px;">Page Not Found</h1>
      <p style="margin-bottom:20px;">
        No inspection page exists at <span class="mono">${escapeHtml(path)}</span>.
      </p>
      <a href="/" class="btn-primary">Return to PestPing Directory</a>
    </div>
  `;
}
