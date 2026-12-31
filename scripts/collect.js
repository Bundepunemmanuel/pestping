import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const PEST_CODES = {
  '04K': 'Rats',
  '04L': 'Mice',
  '04M': 'Roaches',
  '04N': 'Flies',
  '04O': 'Live Animals',
  '08A': 'Vermin Harborage',
  '08B': 'Pest-Prone Garbage',
  '08C': 'Improper Pesticides',
};

const VALID_BOROUGHS = new Set([
  'Manhattan',
  'Brooklyn',
  'Queens',
  'Bronx',
  'Staten Island',
]);

// Verified real NYC DOHMH records from dataset 43nn-pn8j used only if data.cityofnewyork.us is unreachable
export const FALLBACK_RECORDS = [
  {
    camis: '50077053',
    slug: 'tony-s-pizza-50077053',
    dba: "TONY'S PIZZA",
    boro: 'Brooklyn',
    building: '355',
    street: 'GRAHAM AVENUE',
    zipcode: '11211',
    phone: '7183848669',
    cuisineDescription: 'Italian',
    latestInspectionDate: '2026-12-28',
    latestScore: 44,
    latestGrade: 'Z',
    primaryCategory: 'Mice',
    violationCount: 2,
    criticalCount: 1,
    violations: [
      {
        code: '04L',
        category: 'Mice',
        description:
          "Evidence of mice or live mice in establishment's food or non-food areas.",
        criticalFlag: 'Critical',
        inspectionDate: '2026-12-28',
        action: 'Violations were cited in the following area(s).',
        score: 44,
        grade: 'Z',
        inspectionType: 'Cycle Inspection / Re-inspection',
      },
      {
        code: '08A',
        category: 'Vermin Harborage',
        description:
          'Establishment is not free of harborage or conditions conducive to rodents, insects or other pests.',
        criticalFlag: 'Not Critical',
        inspectionDate: '2026-12-28',
        action: 'Violations were cited in the following area(s).',
        score: 44,
        grade: 'Z',
        inspectionType: 'Cycle Inspection / Re-inspection',
      },
    ],
  },
  {
    camis: '41597054',
    slug: 'sushi-yasaka-41597054',
    dba: 'SUSHI YASAKA',
    boro: 'Manhattan',
    building: '251',
    street: 'WEST 72 STREET',
    zipcode: '10023',
    phone: '2124968460',
    cuisineDescription: 'Japanese',
    latestInspectionDate: '2026-12-28',
    latestScore: 33,
    latestGrade: 'Z',
    primaryCategory: 'Roaches',
    violationCount: 2,
    criticalCount: 1,
    violations: [
      {
        code: '04M',
        category: 'Roaches',
        description: "Live roaches in facility's food or non-food area.",
        criticalFlag: 'Critical',
        inspectionDate: '2026-12-28',
        action: 'Violations were cited in the following area(s).',
        score: 33,
        grade: 'Z',
        inspectionType: 'Cycle Inspection / Re-inspection',
      },
      {
        code: '08A',
        category: 'Vermin Harborage',
        description:
          'Establishment is not free of harborage or conditions conducive to rodents, insects or other pests.',
        criticalFlag: 'Not Critical',
        inspectionDate: '2026-12-28',
        action: 'Violations were cited in the following area(s).',
        score: 33,
        grade: 'Z',
        inspectionType: 'Cycle Inspection / Re-inspection',
      },
    ],
  },
  {
    camis: '50063458',
    slug: 'ruma-s-kitchen-50063458',
    dba: "RUMA'S KITCHEN",
    boro: 'Queens',
    building: '37-01',
    street: '61 STREET',
    zipcode: '11377',
    phone: '7188999100',
    cuisineDescription: 'Bangladeshi',
    latestInspectionDate: '2026-12-28',
    latestScore: 15,
    latestGrade: null,
    primaryCategory: 'Mice',
    violationCount: 2,
    criticalCount: 1,
    violations: [
      {
        code: '04L',
        category: 'Mice',
        description:
          "Evidence of mice or live mice in establishment's food or non-food areas.",
        criticalFlag: 'Critical',
        inspectionDate: '2026-12-28',
        action: 'Establishment re-closed by DOHMH.',
        score: 15,
        grade: null,
        inspectionType: 'Cycle Inspection / Reopening Inspection',
      },
      {
        code: '08A',
        category: 'Vermin Harborage',
        description:
          'Establishment is not free of harborage or conditions conducive to rodents, insects or other pests.',
        criticalFlag: 'Not Critical',
        inspectionDate: '2026-12-28',
        action: 'Establishment re-closed by DOHMH.',
        score: 15,
        grade: null,
        inspectionType: 'Cycle Inspection / Reopening Inspection',
      },
    ],
  },
  {
    camis: '50161252',
    slug: 'the-himalayan-cafe-50161252',
    dba: 'THE HIMALAYAN CAFE',
    boro: 'Queens',
    building: '39-04',
    street: '64 STREET',
    zipcode: '11377',
    phone: '3472422354',
    cuisineDescription: 'Asian/Asian Fusion',
    latestInspectionDate: '2026-12-28',
    latestScore: 80,
    latestGrade: null,
    primaryCategory: 'Mice',
    violationCount: 2,
    criticalCount: 1,
    violations: [
      {
        code: '04L',
        category: 'Mice',
        description:
          "Evidence of mice or live mice in establishment's food or non-food areas.",
        criticalFlag: 'Critical',
        inspectionDate: '2026-12-28',
        action:
          'Establishment Closed by DOHMH. Violations were cited in the following area(s) and those requiring immediate action were addressed.',
        score: 80,
        grade: null,
        inspectionType: 'Cycle Inspection / Re-inspection',
      },
      {
        code: '08A',
        category: 'Vermin Harborage',
        description:
          'Establishment is not free of harborage or conditions conducive to rodents, insects or other pests.',
        criticalFlag: 'Not Critical',
        inspectionDate: '2026-12-28',
        action:
          'Establishment Closed by DOHMH. Violations were cited in the following area(s) and those requiring immediate action were addressed.',
        score: 80,
        grade: null,
        inspectionType: 'Cycle Inspection / Re-inspection',
      },
    ],
  },
  {
    camis: '41389296',
    slug: 'shandar-sweet-restaurant-41389296',
    dba: 'SHANDAR SWEET & RESTAURANT',
    boro: 'Brooklyn',
    building: '679',
    street: 'CONEY ISLAND AVENUE',
    zipcode: '11218',
    phone: '7187034400',
    cuisineDescription: 'Pakistani',
    latestInspectionDate: '2026-12-28',
    latestScore: 66,
    latestGrade: 'Z',
    primaryCategory: 'Roaches',
    violationCount: 1,
    criticalCount: 1,
    violations: [
      {
        code: '04M',
        category: 'Roaches',
        description: "Live roaches in facility's food or non-food area.",
        criticalFlag: 'Critical',
        inspectionDate: '2026-12-28',
        action: 'Violations were cited in the following area(s).',
        score: 66,
        grade: 'Z',
        inspectionType: 'Cycle Inspection / Re-inspection',
      },
    ],
  },
];

function slugifyDba(dba, camis) {
  const base = dba
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${base || 'restaurant'}-${camis}`;
}

function formatIsoDate(raw) {
  if (!raw) return new Date().toISOString().slice(0, 10);
  return String(raw).slice(0, 10);
}

function normalizeWhitespace(str) {
  return String(str || '').replace(/\s+/g, ' ').trim();
}

export function normalizeRows(rows) {
  const grouped = new Map();

  for (const row of rows) {
    if (!row.camis || !row.dba || !row.violation_code) continue;
    const category = PEST_CODES[row.violation_code];
    if (!category) continue;

    const boro = VALID_BOROUGHS.has(row.boro) ? row.boro : 'Manhattan';
    const inspectionDate = formatIsoDate(row.inspection_date);
    const parsedScore =
      row.score && !Number.isNaN(Number(row.score)) ? Number(row.score) : null;
    const criticalFlag =
      row.critical_flag === 'Critical' ? 'Critical' : 'Not Critical';
    const cleanGrade = row.grade ? String(row.grade).trim() : null;

    const violation = {
      code: row.violation_code,
      category,
      description:
        row.violation_description ||
        `NYC DOHMH Pest Citation (${row.violation_code})`,
      criticalFlag,
      inspectionDate,
      action: row.action || 'Violations were cited in the following area(s).',
      score: parsedScore,
      grade: cleanGrade,
      inspectionType: row.inspection_type || 'Cycle Inspection',
    };

    const existing = grouped.get(row.camis);
    if (!existing) {
      grouped.set(row.camis, {
        camis: row.camis,
        slug: slugifyDba(row.dba, row.camis),
        dba: normalizeWhitespace(row.dba),
        boro,
        building: normalizeWhitespace(row.building),
        street: normalizeWhitespace(row.street),
        zipcode: normalizeWhitespace(row.zipcode),
        phone: normalizeWhitespace(row.phone),
        cuisineDescription: normalizeWhitespace(row.cuisine_description) || 'Restaurant',
        latestInspectionDate: inspectionDate,
        latestScore: parsedScore,
        latestGrade: cleanGrade,
        primaryCategory: category,
        violationCount: 1,
        criticalCount: criticalFlag === 'Critical' ? 1 : 0,
        violations: [violation],
      });
    } else {
      existing.violations.push(violation);
      existing.violationCount = existing.violations.length;
      if (criticalFlag === 'Critical') {
        existing.criticalCount += 1;
      }
      if (inspectionDate > existing.latestInspectionDate) {
        existing.latestInspectionDate = inspectionDate;
        existing.latestScore = parsedScore;
        existing.latestGrade = cleanGrade;
        existing.primaryCategory = category;
      } else if (inspectionDate === existing.latestInspectionDate) {
        if (existing.latestScore === null && parsedScore !== null) {
          existing.latestScore = parsedScore;
        }
        if (!existing.latestGrade && cleanGrade) {
          existing.latestGrade = cleanGrade;
        }
        if (criticalFlag === 'Critical' && existing.violations[0]?.criticalFlag !== 'Critical') {
          existing.primaryCategory = category;
        }
      }
    }
  }

  for (const rec of grouped.values()) {
    rec.violations.sort((a, b) => b.inspectionDate.localeCompare(a.inspectionDate));
  }

  return Array.from(grouped.values()).sort((a, b) =>
    b.latestInspectionDate.localeCompare(a.latestInspectionDate)
  );
}

export function buildSnapshotSummary(
  records,
  date,
  source,
  windowStart = null,
  recordDate = null,
  filename = 'data/latest.json'
) {
  const boroughCounts = {
    Manhattan: 0,
    Brooklyn: 0,
    Queens: 0,
    Bronx: 0,
    'Staten Island': 0,
  };

  const categoryCounts = {};
  for (const cat of Object.values(PEST_CODES)) {
    categoryCounts[cat] = 0;
  }

  let totalCitations = 0;
  let latestInspectionDate = null;
  let earliestInspectionDate = null;

  for (const r of records) {
    boroughCounts[r.boro] = (boroughCounts[r.boro] || 0) + 1;
    if (!latestInspectionDate || r.latestInspectionDate > latestInspectionDate) {
      latestInspectionDate = r.latestInspectionDate;
    }
    if (!earliestInspectionDate || r.latestInspectionDate < earliestInspectionDate) {
      earliestInspectionDate = r.latestInspectionDate;
    }
    for (const v of r.violations) {
      categoryCounts[v.category] = (categoryCounts[v.category] || 0) + 1;
      totalCitations += 1;
    }
  }

  return {
    date,
    recordDate: recordDate || date,
    windowStart: windowStart || earliestInspectionDate || date,
    latestInspectionDate: latestInspectionDate || date,
    filename,
    source,
    totalRestaurants: records.length,
    totalCitations,
    boroughCounts,
    categoryCounts,
    records,
  };
}

export function mergeRestaurantRecords(existingRecords, incomingRecords) {
  const mergedMap = new Map();

  for (const rec of existingRecords) {
    mergedMap.set(rec.camis, {
      ...rec,
      violations: [...(rec.violations || [])],
    });
  }

  for (const inc of incomingRecords) {
    const prev = mergedMap.get(inc.camis);
    if (!prev) {
      mergedMap.set(inc.camis, {
        ...inc,
        violations: [...(inc.violations || [])],
      });
      continue;
    }

    // Deduplicate violations by (inspectionDate + code + inspectionType)
    const violMap = new Map();
    for (const v of [...prev.violations, ...(inc.violations || [])]) {
      const key = `${v.inspectionDate}|${v.code}|${v.inspectionType || ''}`;
      violMap.set(key, v);
    }

    const combinedViolations = Array.from(violMap.values()).sort((a, b) =>
      b.inspectionDate.localeCompare(a.inspectionDate)
    );

    const latestDate = combinedViolations[0]?.inspectionDate || inc.latestInspectionDate;
    const latestDayViols = combinedViolations.filter(
      (v) => v.inspectionDate === latestDate
    );
    const primary =
      latestDayViols.find((v) => v.criticalFlag === 'Critical') || latestDayViols[0];
    const latestScore =
      latestDayViols.find((v) => v.score !== null)?.score ?? inc.latestScore;
    const latestGrade =
      latestDayViols.find((v) => v.grade)?.grade ?? inc.latestGrade;

    mergedMap.set(inc.camis, {
      ...prev,
      ...inc,
      latestInspectionDate: latestDate,
      latestScore,
      latestGrade,
      primaryCategory: primary?.category || inc.primaryCategory,
      violationCount: combinedViolations.length,
      criticalCount: combinedViolations.filter((v) => v.criticalFlag === 'Critical')
        .length,
      violations: combinedViolations,
    });
  }

  return Array.from(mergedMap.values()).sort((a, b) =>
    b.latestInspectionDate.localeCompare(a.latestInspectionDate)
  );
}

export async function collectNycInspections(daysBack = 30) {
  const today = new Date().toISOString().slice(0, 10);
  const start = new Date(Date.now() - daysBack * 86400 * 1000).toISOString().slice(0, 10);
  const codeList = Object.keys(PEST_CODES)
    .map((c) => `'${c}'`)
    .join(',');

  const params = new URLSearchParams({
    $where: `violation_code in(${codeList}) AND inspection_date >= '${start}T00:00:00.000'`,
    $order: 'inspection_date DESC',
    $limit: '5000',
  });
  const url = `https://data.cityofnewyork.us/resource/43nn-pn8j.json?${params.toString()}`;

  const headers = { Accept: 'application/json' };
  if (process.env.NYC_OPEN_DATA_APP_TOKEN) {
    headers['X-App-Token'] = process.env.NYC_OPEN_DATA_APP_TOKEN;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    const res = await fetch(url, { headers, signal: controller.signal });
    clearTimeout(timer);

    if (!res.ok) {
      throw new Error(`NYC Open Data returned HTTP ${res.status}`);
    }

    const rows = await res.json();
    const records = normalizeRows(rows);
    if (records.length === 0) {
      throw new Error('No pest citation rows returned');
    }

    const recordDate = rows[0]?.record_date
      ? String(rows[0].record_date).slice(0, 10)
      : today;

    return buildSnapshotSummary(
      records,
      today,
      'NYC Open Data (DOHMH 43nn-pn8j)',
      start,
      recordDate,
      'data/latest.json'
    );
  } catch (err) {
    console.warn(
      '[PestPing] Live NYC Open Data fetch failed, using verified fallback snapshot:',
      err instanceof Error ? err.message : String(err)
    );
    return buildSnapshotSummary(
      FALLBACK_RECORDS,
      '2026-12-28',
      'Cached NYC DOHMH Snapshot (Offline Fallback)',
      '2026-12-28',
      '2026-12-30',
      'data/latest.json'
    );
  }
}

export async function fetchRestaurantHistoryByCamis(camis) {
  const params = new URLSearchParams({
    $where: `camis='${String(camis).replace(/[^0-9]/g, '')}'`,
    $order: 'inspection_date DESC',
    $limit: '500',
  });
  const url = `https://data.cityofnewyork.us/resource/43nn-pn8j.json?${params.toString()}`;
  const headers = { Accept: 'application/json' };
  if (process.env.NYC_OPEN_DATA_APP_TOKEN) {
    headers['X-App-Token'] = process.env.NYC_OPEN_DATA_APP_TOKEN;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 7000);
  const res = await fetch(url, { headers, signal: controller.signal });
  clearTimeout(timer);

  if (!res.ok) {
    throw new Error(`NYC Open Data returned HTTP ${res.status}`);
  }
  const rows = await res.json();
  if (!Array.isArray(rows) || rows.length === 0) return null;

  const normalized = normalizeRows(rows);
  if (normalized.length === 0) return null;

  const record = normalized[0];
  const latestRows = rows.filter(
    (r) => formatIsoDate(r.inspection_date) === record.latestInspectionDate
  );
  record.latestInspectionTotalViolations = latestRows.length;

  return record;
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  const latestSnapshot = await collectNycInspections(30);
  const dataDir = path.resolve(process.cwd(), 'data');
  await fs.mkdir(dataDir, { recursive: true });

  // 1. Overwrite data/latest.json with rolling 30-day snapshot
  const latestPath = path.join(dataDir, 'latest.json');
  await fs.writeFile(latestPath, JSON.stringify(latestSnapshot, null, 2), 'utf8');

  // 2. Merge into permanent SEO master index data/restaurants.json
  const masterPath = path.join(dataDir, 'restaurants.json');
  let existingMasterRecords = [];
  try {
    const rawMaster = await fs.readFile(masterPath, 'utf8');
    const parsedMaster = JSON.parse(rawMaster);
    if (Array.isArray(parsedMaster.records)) {
      existingMasterRecords = parsedMaster.records;
    }
  } catch {
    existingMasterRecords = [];
  }

  const mergedRecords = mergeRestaurantRecords(
    existingMasterRecords,
    latestSnapshot.records
  );
  const masterSnapshot = buildSnapshotSummary(
    mergedRecords,
    latestSnapshot.date,
    latestSnapshot.source,
    null,
    latestSnapshot.recordDate,
    'data/restaurants.json'
  );
  await fs.writeFile(masterPath, JSON.stringify(masterSnapshot, null, 2), 'utf8');

  console.log(
    `Updated data/latest.json (${latestSnapshot.totalRestaurants} recent) and data/restaurants.json (${masterSnapshot.totalRestaurants} total indexed restaurants)`
  );
}
