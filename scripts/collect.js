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

export const REGIONS = {
  nyc: {
    id: 'nyc',
    label: 'New York City, NY',
    shortLabel: 'NYC',
    state: 'NY',
    agency: 'NYC DOHMH (43nn-pn8j)',
    gradeLabel: 'DOHMH Score & Grade',
    datasetUrl:
      'https://data.cityofnewyork.us/Health/DOHMH-New-York-City-Restaurant-Inspection-Results/43nn-pn8j',
  },
  chicago: {
    id: 'chicago',
    label: 'Chicago, IL',
    shortLabel: 'Chicago',
    state: 'IL',
    agency: 'Chicago CDPH (4ijn-s7e5)',
    gradeLabel: 'CDPH Inspection Result',
    datasetUrl:
      'https://data.cityofchicago.org/Health-Human-Services/Food-Inspections/4ijn-s7e5',
  },
  seattle: {
    id: 'seattle',
    label: 'Seattle / King County, WA',
    shortLabel: 'Seattle',
    state: 'WA',
    agency: 'King County PH (r878-4sxa)',
    gradeLabel: 'King County Score & Rating',
    datasetUrl:
      'https://data.kingcounty.gov/Health-Wellness/Food-Establishment-Inspection-Data/r878-4sxa',
  },
  'ny-state': {
    id: 'ny-state',
    label: 'New York State (Outside NYC)',
    shortLabel: 'NY State',
    state: 'NY',
    agency: 'NY State DOH (cnih-y5dw)',
    gradeLabel: 'NYSDOH Violation Summary',
    datasetUrl:
      'https://health.data.ny.gov/Health/Food-Service-Establishment-Last-Inspection/cnih-y5dw',
  },
};

const VALID_NYC_BOROUGHS = new Set([
  'Manhattan',
  'Brooklyn',
  'Queens',
  'Bronx',
  'Staten Island',
]);

// Verified real NYC DOHMH records used only if live NYC Open Data is unreachable
export const FALLBACK_RECORDS = [
  {
    camis: '50077053',
    slug: 'tony-s-pizza-50077053',
    region: 'nyc',
    state: 'NY',
    agency: 'NYC DOHMH',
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
    primaryCode: '04L',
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
    region: 'nyc',
    state: 'NY',
    agency: 'NYC DOHMH',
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
    primaryCode: '04M',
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
];

function slugifyDba(dba, id) {
  const base = String(dba || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${base || 'restaurant'}-${String(id).toLowerCase()}`;
}

function formatIsoDate(raw) {
  if (!raw) return new Date().toISOString().slice(0, 10);
  return String(raw).slice(0, 10);
}

function normalizeWhitespace(str) {
  return String(str || '').replace(/\s+/g, ' ').trim();
}

function titleCase(str) {
  return normalizeWhitespace(str)
    .toLowerCase()
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function extractChicagoNotes(segment) {
  const match = String(segment || '').match(/(?:-\s*)?Comments?\s*:\s*(.*)$/i);
  return match ? match[1].trim() : '';
}

export function classifyInspectorNotes(rawNotes) {
  const text = String(rawNotes || '').trim();
  if (!text) {
    return { category: 'Unspecified Pest Code', critical: false };
  }

  // Split into sentence-like clauses so a negation in one clause doesn't hide a real sighting in another.
  const clauses = text
    .split(/[.;!\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const positiveClauses = [];
  for (const clause of clauses) {
    const isAdminOnly =
      /\b(no\s+pest\s+control|pest\s+control\s+(log\s*book|service|report|document|record|provider|operator|company|contract|invoice|license|receipt|binder)|must\s+provide.*log\s*book|obtain.*pest\s+control|notify\s+pest\s+control|consult\s+with\s+pest\s+control|additional\s+pest\s+control|licensed\s+(?:illinois\s+)?(?:pest\s+control|exterminator)|shall\s+contract\s+with|provide\s+(?:insect|rodent|pest|vermin)\s+(?:and|or)\s+(?:insect|rodent|pest|vermin)\s+services?|7-38-020\(?\s*c\s*\)?)\b/i.test(
        clause
      ) &&
      !/\b(droppings?|mice|mouse|rat|rats|roach(?:es)?|cockroach(?:es)?|fl(?:y|ies)|gnats?|live|dead|evidence\s+of|observed\s+(?:approx|\d|over|several|many))\b/i.test(
        clause
      );
    if (isAdminOnly) continue;

    // Strip negated phrases ("no mice observed", "no evidence of rodents", "free of pests", etc.)
    // and preventive/equipment wording ("to prevent insect breeding", "rodent box traps", "door rodent-proofed").
    const cleaned = clause
      .replace(
        /\b(?:no|zero|none|without|free\s+of|absent|negative\s+for|did\s+not\s+observe|not\s+observe[d]?|unable\s+to\s+observe|never\s+observed|no\s+evidence\s+of|no\s+signs?\s+of|no\s+active|no\s+visual|no\s+sight|no\s+trace\s+of)\b(?:\s+(?:of|any|active|live|dead|small|large|adult|visible|visual|evidence|signs?|traces?|fresh|old|other))*\s+(?:(?:mice|mouse|rats?|roach(?:es)?|cockroach(?:es)?|fl(?:y|ies)|gnats?|insects?|rodents?|pests?|vermin|droppings?|animals?)(?:\s*(?:,\s*(?:and|or)\b|,|\/|\band\b|\bor\b)\s*(?:(?:of|any|active|live|dead|small|large|other)\s+)*)?)+/gi,
        ' '
      )
      .replace(
        /\b(?:to\s+prevent|to\s+avoid|to\s+deter|to\s+minimize|to\s+discourage|to\s+keep\s+out|from\s+entering|for\s+the\s+prevention\s+of|to\s+eliminate\s+harbor\w*|eliminate\s+harbor\w*)\b[^,;]*/gi,
        ' '
      )
      .replace(/\b(?:hot|corn|chili)\s+dogs?\b/gi, ' ')
      .replace(/\b(?:electrical|electronic)\s+insect\s+(?:control\s+)?device\b/gi, ' ')
      .replace(
        /\b(?:(?:insect|pest|rodent|mouse|mice|rat)[/\s-]+)+(?:control\s+)?(?:sticky\s+|glue\s+|box\s+|snap\s+)?traps?\b/gi,
        ' '
      )
      .replace(/\b(?:glue\s+boards?|bait\s+boxes?|sticky\s+traps?)\b/gi, ' ')
      .replace(
        /\b(?:rodent|insect|mice|mouse|rat|roach|pest)\s*[/ -]?\s*(?:proof(?:ed|ing)?|tight|resistant)\b/gi,
        ' '
      )
      .replace(
        /\b(?:rodent|insect|pest)\s+(?:control|service|entry|entrance|access|harborage|activity\s+prevent\w*)\b/gi,
        ' '
      )
      .replace(/\bprevent\b[^,;]*/gi, ' ');

    positiveClauses.push(cleaned);
  }

  const body = positiveClauses.join(' ').trim();

  // Only name a specific pest when the inspector's affirmative notes actually report it.
  if (/\b(?:norway\s+rats?|live\s+rats?|dead\s+rats?|rat\s+droppings?|rats?)\b/i.test(body)) {
    return { category: 'Rats', critical: true };
  }
  if (/\b(?:live\s+mice|dead\s+mice|mice\s+droppings?|mouse\s+droppings?|mice|mouse)\b/i.test(body)) {
    return { category: 'Mice', critical: true };
  }
  if (/\b(?:cockroach(?:es)?|roach(?:es)?)\b/i.test(body)) {
    return { category: 'Roaches', critical: true };
  }
  if (
    /\b(?:fruit\s+fl(?:y|ies)|drain\s+fl(?:y|ies)|filth\s+fl(?:y|ies)|house\s+fl(?:y|ies)|small\s+fl(?:y|ies)|flying\s+insects?|fl(?:y|ies)|gnats?)\b/i.test(
      body
    )
  ) {
    return { category: 'Flies', critical: true };
  }
  if (
    /\b(?:live\s+animals?|birds?|pigeons?|dogs?|cats?|pets?)\b/i.test(body) &&
    !/\bservice\s+animals?\b/i.test(body)
  ) {
    return { category: 'Live Animals', critical: true };
  }
  if (/\b(?:rodent\s+droppings?|rodents?|insects?|vermin|ants?)\b/i.test(body)) {
    return { category: 'Insects & Rodents', critical: true };
  }
  if (
    /\b(?:pesticides?|rodenticides?|insecticides?|bait\s+stations?|bug\s+spray)\b/i.test(
      text
    )
  ) {
    return { category: 'Improper Pesticides', critical: false };
  }
  if (
    /\b(?:door\s+sweeps?|gaps?|openings?|holes?|seals?|tight[- ]?fitting|unsealed|harbor\w*|weather\s*strip|mesh\s+guard|window\s+screen|rodent[- ]?proof|insect[- ]?proof|pest\s+entry|pest\s+entrance|pest\s+access)\b/i.test(
      text
    )
  ) {
    return { category: 'Vermin Harborage', critical: false };
  }
  if (/\b(?:dumpsters?|garbage|trash|refuse)\b/i.test(text)) {
    return { category: 'Pest-Prone Garbage', critical: false };
  }
  return { category: 'Unspecified Pest Code', critical: false };
}

export function pickPrimaryViolation(violations) {
  if (!Array.isArray(violations) || violations.length === 0) {
    return { category: 'Unspecified Pest Code', code: '' };
  }
  const latestDate = violations[0].inspectionDate;
  const latestDay = violations.filter((v) => v.inspectionDate === latestDate);
  const chosen =
    latestDay.find((v) => v.criticalFlag === 'Critical') || latestDay[0];
  return {
    category: chosen.category,
    code: chosen.code || '',
    violation: chosen,
  };
}

function appendRecord(grouped, baseRecord, violation) {
  const existing = grouped.get(baseRecord.camis);
  if (!existing) {
    grouped.set(baseRecord.camis, {
      ...baseRecord,
      latestInspectionDate: violation.inspectionDate,
      latestScore: violation.score,
      latestGrade: violation.grade,
      primaryCategory: violation.category,
      primaryCode: violation.code,
      violationCount: 1,
      criticalCount: violation.criticalFlag === 'Critical' ? 1 : 0,
      violations: [violation],
    });
    return;
  }

  existing.violations.push(violation);
  existing.violationCount = existing.violations.length;
  if (violation.criticalFlag === 'Critical') {
    existing.criticalCount += 1;
  }

  if (violation.inspectionDate > existing.latestInspectionDate) {
    existing.latestInspectionDate = violation.inspectionDate;
    existing.latestScore = violation.score;
    existing.latestGrade = violation.grade;
  } else if (violation.inspectionDate === existing.latestInspectionDate) {
    if (existing.latestScore === null && violation.score !== null) {
      existing.latestScore = violation.score;
    }
    if (!existing.latestGrade && violation.grade) {
      existing.latestGrade = violation.grade;
    }
  }
}

function finalizeGrouped(grouped) {
  for (const rec of grouped.values()) {
    rec.violations.sort((a, b) => b.inspectionDate.localeCompare(a.inspectionDate));
    const primary = pickPrimaryViolation(rec.violations);
    rec.primaryCategory = primary.category;
    rec.primaryCode = primary.code;
  }
  return Array.from(grouped.values()).sort((a, b) =>
    b.latestInspectionDate.localeCompare(a.latestInspectionDate)
  );
}

export function normalizeRows(rows) {
  const grouped = new Map();

  for (const row of rows) {
    if (!row.camis || !row.dba || !row.violation_code) continue;
    const category = PEST_CODES[row.violation_code];
    if (!category) continue;

    const boro = VALID_NYC_BOROUGHS.has(row.boro) ? row.boro : 'Manhattan';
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

    appendRecord(
      grouped,
      {
        camis: String(row.camis),
        slug: slugifyDba(row.dba, row.camis),
        region: 'nyc',
        state: 'NY',
        agency: 'NYC DOHMH',
        dba: normalizeWhitespace(row.dba),
        boro,
        building: normalizeWhitespace(row.building),
        street: normalizeWhitespace(row.street),
        zipcode: normalizeWhitespace(row.zipcode),
        phone: normalizeWhitespace(row.phone),
        cuisineDescription: normalizeWhitespace(row.cuisine_description) || 'Restaurant',
      },
      violation
    );
  }

  return finalizeGrouped(grouped);
}

export function normalizeChicagoRows(rows) {
  const grouped = new Map();
  const pestSegmentRegex =
    /^\s*38\b|\b(insect|insects|rodent|rodents|mice|mouse|rat|rats|roach|roaches|cockroach|flies|vermin|pesticide|harborage|droppings)\b/i;

  for (const row of rows) {
    if (!row.dba_name || !row.violations) continue;
    const rawLicense = normalizeWhitespace(row.license_);
    const idSuffix =
      rawLicense && rawLicense !== '0'
        ? rawLicense
        : `I${normalizeWhitespace(row.inspection_id)}`;
    if (!idSuffix) continue;

    const camis = `CHI-${idSuffix}`;
    const inspectionDate = formatIsoDate(row.inspection_date);
    const segments = String(row.violations)
      .split('|')
      .map((s) => normalizeWhitespace(s))
      .filter((s) => pestSegmentRegex.test(s));

    if (segments.length === 0) continue;

    const resultStr = normalizeWhitespace(row.results) || null;
    for (const seg of segments) {
      const codeMatch = seg.match(/^\s*(\d{1,2})\./);
      const code = codeMatch ? `CDPH-${codeMatch[1]}` : 'CDPH-38';
      // Classify strictly from inspector's notes (after "Comments:"), ignoring general code wording.
      const inspectorNotes = extractChicagoNotes(seg);
      const { category, critical } = classifyInspectorNotes(inspectorNotes);
      const isFail = /fail/i.test(resultStr || '');
      const criticalFlag = critical || (isFail && category !== 'Unspecified Pest Code') ? 'Critical' : 'Not Critical';
      const cleanDesc = seg.length > 380 ? `${seg.slice(0, 377)}...` : seg;

      appendRecord(
        grouped,
        {
          camis,
          slug: slugifyDba(row.dba_name, camis),
          region: 'chicago',
          state: 'IL',
          agency: 'Chicago CDPH',
          dba: normalizeWhitespace(row.dba_name),
          boro: 'Chicago',
          building: '',
          street: normalizeWhitespace(row.address),
          zipcode: normalizeWhitespace(row.zip).slice(0, 5),
          phone: '',
          cuisineDescription: normalizeWhitespace(row.facility_type) || 'Restaurant',
        },
        {
          code,
          category,
          description: cleanDesc,
          criticalFlag,
          inspectionDate,
          action: `${resultStr || 'Inspected'}${row.risk ? ` (${row.risk})` : ''}`,
          score: null,
          grade: resultStr,
          inspectionType: normalizeWhitespace(row.inspection_type) || 'Canvass',
        }
      );
    }
  }

  return finalizeGrouped(grouped);
}

export function normalizeSeattleRows(rows) {
  const grouped = new Map();
  const pestDescRegex =
    /^\s*3200\b|\b(insect|insects|rodent|rodents|mice|mouse|rat|rats|roach|roaches|cockroach|flies|vermin|pesticide|rodenticide)\b/i;

  for (const row of rows) {
    if (!row.name || !row.violation_description) continue;
    if (!pestDescRegex.test(row.violation_description)) continue;

    const rawId = normalizeWhitespace(
      row.business_id || row.parcel_number || row.inspection_serial_num
    );
    if (!rawId) continue;

    const camis = `SEA-${rawId}`;
    const inspectionDate = formatIsoDate(row.inspection_date);
    const parsedScore =
      row.inspection_score && !Number.isNaN(Number(row.inspection_score))
        ? Math.round(Number(row.inspection_score))
        : null;
    // King County's Socrata dataset does not publish inspector narrative notes; never infer a specific pest from general code wording.
    const category = 'Unspecified Pest Code';
    const isRed = String(row.violation_type || '').toUpperCase() === 'RED';
    const criticalFlag = isRed ? 'Critical' : 'Not Critical';
    const codeMatch = String(row.violation_description).match(/^\s*(\d{4})\b/);
    const code = codeMatch ? `KC-${codeMatch[1]}` : 'KC-3200';
    const cleanGrade =
      normalizeWhitespace(row.grade || row.inspection_result) || null;
    const closedAction =
      String(row.inspection_closed_business || '').toLowerCase() === 'yes'
        ? 'Business closed during inspection.'
        : `${normalizeWhitespace(row.inspection_result) || 'Cited'} (${
            row.violation_points ? `${row.violation_points} violation pts` : 'King County'
          })`;

    appendRecord(
      grouped,
      {
        camis,
        slug: slugifyDba(row.name, camis),
        region: 'seattle',
        state: 'WA',
        agency: 'King County PH',
        dba: normalizeWhitespace(row.name),
        boro: titleCase(row.city || 'Seattle'),
        building: '',
        street: normalizeWhitespace(row.address),
        zipcode: normalizeWhitespace(row.zip_code).slice(0, 5),
        phone: '',
        cuisineDescription: normalizeWhitespace(row.classification) || 'Food Service',
      },
      {
        code,
        category,
        description: normalizeWhitespace(row.violation_description),
        criticalFlag,
        inspectionDate,
        action: closedAction,
        score: parsedScore,
        grade: cleanGrade,
        inspectionType:
          normalizeWhitespace(row.inspection_type) || 'Routine Inspection',
      }
    );
  }

  return finalizeGrouped(grouped);
}

export function normalizeNyStateRows(rows) {
  const grouped = new Map();
  const pestItemRegex =
    /\bItem\s*14[A-Z]?\b|\b(insect|insects|rodent|rodents|mice|mouse|rat|rats|roach|roaches|cockroach|flies|vermin|pesticide)\b/i;

  for (const row of rows) {
    const dbaName = normalizeWhitespace(row.facility || row.operation_name);
    if (!dbaName || !row.violations) continue;

    const rawId = normalizeWhitespace(row.nys_health_operation_id);
    if (!rawId) continue;

    const camis = `NYS-${rawId}`;
    const inspectionDate = formatIsoDate(row.date);
    const segments = String(row.violations)
      .split(';')
      .map((s) => normalizeWhitespace(s))
      .filter((s) => pestItemRegex.test(s));

    if (segments.length === 0) continue;

    const totalCrit = Number(row.total_critical_violations || 0);
    const totalNonCrit = Number(row.total_noncritical_violations || 0);
    const gradeSummary =
      totalCrit > 0
        ? `${totalCrit} Critical / ${totalNonCrit} Non-Crit`
        : `${totalNonCrit} Non-Critical`;
    const countyName = row.county ? `${titleCase(row.county)} County` : 'New York State';
    const cleanCuisine =
      normalizeWhitespace(row.description)
        .replace(/^Food Service Establishment\s*-\s*/i, '')
        .replace(/\s*\(.*?\)\s*/g, ' ')
        .trim() || 'Food Service';

    for (const seg of segments) {
      const itemMatch = seg.match(/Item\s*([0-9]+[A-Z]?)/i);
      const code = itemMatch ? `NYS-${itemMatch[1].toUpperCase()}` : 'NYS-14A';
      let category = 'Unspecified Pest Code';
      let critical = false;
      if (code === 'NYS-14A') {
        category = 'Insects & Rodents';
        critical = true;
      } else if (code === 'NYS-14B') {
        category = 'Vermin Harborage';
      } else if (code === 'NYS-14C') {
        category = 'Improper Pesticides';
      } else if (code === 'NYS-13A') {
        category = 'Pest-Prone Garbage';
      } else {
        const res = classifyInspectorNotes(seg);
        category = res.category;
        critical = res.critical;
      }
      const isRed = /critical violation|\[red\]/i.test(seg);
      const criticalFlag = isRed || critical ? 'Critical' : 'Not Critical';
      const cleanDesc = seg.length > 360 ? `${seg.slice(0, 357)}...` : seg;

      appendRecord(
        grouped,
        {
          camis,
          slug: slugifyDba(dbaName, camis),
          region: 'ny-state',
          state: 'NY',
          agency: `${titleCase(row.local_health_department || countyName)} DOH`,
          dba: dbaName,
          boro: countyName,
          building: '',
          street: normalizeWhitespace(row.facility_address || row.address),
          zipcode: normalizeWhitespace(row.zip_code).slice(0, 5),
          phone: '',
          cuisineDescription: cleanCuisine,
        },
        {
          code,
          category,
          description: cleanDesc,
          criticalFlag,
          inspectionDate,
          action: `${countyName} inspection (${gradeSummary})`,
          score: Number.isFinite(totalCrit) ? totalCrit : null,
          grade: gradeSummary,
          inspectionType: normalizeWhitespace(row.inspection_type) || 'Inspection',
        }
      );
    }
  }

  return finalizeGrouped(grouped);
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

  const regionCounts = {
    nyc: 0,
    chicago: 0,
    seattle: 0,
    'ny-state': 0,
  };

  const categoryCounts = {};
  for (const cat of Object.values(PEST_CODES)) {
    categoryCounts[cat] = 0;
  }
  categoryCounts['Insects & Rodents'] = 0;
  categoryCounts['Unspecified Pest Code'] = 0;

  let totalCitations = 0;
  let latestInspectionDate = null;
  let earliestInspectionDate = null;

  for (const r of records) {
    const reg = r.region || 'nyc';
    regionCounts[reg] = (regionCounts[reg] || 0) + 1;

    if (reg === 'nyc') {
      boroughCounts[r.boro] = (boroughCounts[r.boro] || 0) + 1;
    }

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
    regionCounts,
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
      region: rec.region || 'nyc',
      state: rec.state || 'NY',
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
    const primary = pickPrimaryViolation(combinedViolations);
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
      primaryCategory: primary.category || inc.primaryCategory,
      primaryCode: primary.code || inc.primaryCode || '',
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

async function fetchSocrataJson(url, timeoutMs = 25000, retries = 1) {
  const headers = {
    Accept: 'application/json',
    'User-Agent': 'PestPing/1.0',
  };
  if (process.env.NYC_OPEN_DATA_APP_TOKEN && url.includes('cityofnewyork.us')) {
    headers['X-App-Token'] = process.env.NYC_OPEN_DATA_APP_TOKEN;
  }

  let lastErr = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(url, { headers, signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) {
        throw new Error(`Open Data returned HTTP ${res.status} for ${url}`);
      }
      return await res.json();
    } catch (err) {
      clearTimeout(timer);
      lastErr = err;
      if (attempt < retries) {
        await new Promise((resolve) => setTimeout(resolve, 1500));
      }
    }
  }
  throw lastErr;
}

async function collectNycRegion(start) {
  const codeList = Object.keys(PEST_CODES)
    .map((c) => `'${c}'`)
    .join(',');
  const params = new URLSearchParams({
    $where: `violation_code in(${codeList}) AND inspection_date >= '${start}T00:00:00.000'`,
    $order: 'inspection_date DESC',
    $limit: '5000',
  });
  const rows = await fetchSocrataJson(
    `https://data.cityofnewyork.us/resource/43nn-pn8j.json?${params.toString()}`
  );
  const records = normalizeRows(rows);
  const recordDate = rows[0]?.record_date
    ? String(rows[0].record_date).slice(0, 10)
    : null;
  return { records, recordDate };
}

async function collectChicagoRegion(start) {
  const params = new URLSearchParams({
    $where: `inspection_date >= '${start}T00:00:00.000' AND (violations like '%38.%' OR upper(violations) like '%RODENT%' OR upper(violations) like '%MICE%' OR upper(violations) like '%RAT%' OR upper(violations) like '%ROACH%')`,
    $order: 'inspection_date DESC',
    $limit: '5000',
  });
  const rows = await fetchSocrataJson(
    `https://data.cityofchicago.org/resource/4ijn-s7e5.json?${params.toString()}`
  );
  return { records: normalizeChicagoRows(rows) };
}

async function collectSeattleRegion(start) {
  const params = new URLSearchParams({
    $where: `inspection_date >= '${start}T00:00:00.000' AND (violation_description like '3200%' OR upper(violation_description) like '%RODENT%' OR upper(violation_description) like '%INSECT%' OR upper(violation_description) like '%VERMIN%' OR upper(violation_description) like '%ROACH%' OR upper(violation_description) like '%PESTICIDE%')`,
    $order: 'inspection_date DESC',
    $limit: '5000',
  });
  const rows = await fetchSocrataJson(
    `https://data.kingcounty.gov/resource/r878-4sxa.json?${params.toString()}`
  );
  return { records: normalizeSeattleRows(rows) };
}

async function collectNyStateRegion(start) {
  const params = new URLSearchParams({
    $where: `date >= '${start}T00:00:00.000' AND (upper(violations) like '%ITEM 14%' OR upper(violations) like '%INSECT%' OR upper(violations) like '%RODENT%' OR upper(violations) like '%VERMIN%' OR upper(violations) like '%ROACH%')`,
    $order: 'date DESC',
    $limit: '5000',
  });
  const rows = await fetchSocrataJson(
    `https://health.data.ny.gov/resource/cnih-y5dw.json?${params.toString()}`
  );
  return { records: normalizeNyStateRows(rows) };
}

export async function collectNycInspections(daysBack = 30) {
  const today = new Date().toISOString().slice(0, 10);
  const start = new Date(Date.now() - daysBack * 86400 * 1000)
    .toISOString()
    .slice(0, 10);

  const [nycRes, chiRes, seaRes, nysRes] = await Promise.allSettled([
    collectNycRegion(start),
    collectChicagoRegion(start),
    collectSeattleRegion(start),
    collectNyStateRegion(start),
  ]);

  const combined = [];
  const activeSources = [];
  let recordDate = today;

  if (nycRes.status === 'fulfilled' && nycRes.value.records.length > 0) {
    combined.push(...nycRes.value.records);
    activeSources.push('NYC DOHMH');
    if (nycRes.value.recordDate) recordDate = nycRes.value.recordDate;
  } else if (nycRes.status === 'rejected') {
    console.warn('[PestPing] NYC fetch failed:', nycRes.reason?.message || nycRes.reason);
  }

  if (chiRes.status === 'fulfilled' && chiRes.value.records.length > 0) {
    combined.push(...chiRes.value.records);
    activeSources.push('Chicago CDPH');
  } else if (chiRes.status === 'rejected') {
    console.warn('[PestPing] Chicago fetch failed:', chiRes.reason?.message || chiRes.reason);
  }

  if (seaRes.status === 'fulfilled' && seaRes.value.records.length > 0) {
    combined.push(...seaRes.value.records);
    activeSources.push('King County PH');
  } else if (seaRes.status === 'rejected') {
    console.warn('[PestPing] Seattle fetch failed:', seaRes.reason?.message || seaRes.reason);
  }

  if (nysRes.status === 'fulfilled' && nysRes.value.records.length > 0) {
    combined.push(...nysRes.value.records);
    activeSources.push('NY State DOH');
  } else if (nysRes.status === 'rejected') {
    console.warn('[PestPing] NY State fetch failed:', nysRes.reason?.message || nysRes.reason);
  }

  if (combined.length === 0) {
    console.warn('[PestPing] All live Open Data sources failed, using verified fallback snapshot');
    return buildSnapshotSummary(
      FALLBACK_RECORDS,
      '2026-12-28',
      'Cached NYC DOHMH Snapshot (Offline Fallback)',
      '2026-12-28',
      '2026-12-30',
      'data/latest.json'
    );
  }

  combined.sort((a, b) => b.latestInspectionDate.localeCompare(a.latestInspectionDate));

  return buildSnapshotSummary(
    combined,
    today,
    activeSources.join(' · '),
    start,
    recordDate,
    'data/latest.json'
  );
}

export async function fetchRestaurantHistoryByCamis(camis) {
  const id = String(camis || '').trim();
  if (!id) return null;

  if (id.startsWith('CHI-')) {
    const rawLic = id.replace(/^CHI-/, '');
    if (rawLic.startsWith('I')) return null;
    const params = new URLSearchParams({
      $where: `license_='${rawLic.replace(/[^a-zA-Z0-9]/g, '')}'`,
      $order: 'inspection_date DESC',
      $limit: '200',
    });
    const rows = await fetchSocrataJson(
      `https://data.cityofchicago.org/resource/4ijn-s7e5.json?${params.toString()}`,
      8000
    );
    const normalized = normalizeChicagoRows(rows);
    return normalized[0] || null;
  }

  if (id.startsWith('SEA-')) {
    const bizId = id.replace(/^SEA-/, '').replace(/[^a-zA-Z0-9-]/g, '');
    const params = new URLSearchParams({
      $where: `business_id='${bizId}'`,
      $order: 'inspection_date DESC',
      $limit: '200',
    });
    const rows = await fetchSocrataJson(
      `https://data.kingcounty.gov/resource/r878-4sxa.json?${params.toString()}`,
      8000
    );
    const normalized = normalizeSeattleRows(rows);
    return normalized[0] || null;
  }

  if (id.startsWith('NYS-')) {
    const opId = id.replace(/^NYS-/, '').replace(/[^0-9]/g, '');
    if (!opId) return null;
    const params = new URLSearchParams({
      $where: `nys_health_operation_id='${opId}'`,
      $order: 'date DESC',
      $limit: '200',
    });
    const rows = await fetchSocrataJson(
      `https://health.data.ny.gov/resource/cnih-y5dw.json?${params.toString()}`,
      8000
    );
    const normalized = normalizeNyStateRows(rows);
    return normalized[0] || null;
  }

  const numericCamis = id.replace(/[^0-9]/g, '');
  if (!numericCamis) return null;
  const params = new URLSearchParams({
    $where: `camis='${numericCamis}'`,
    $order: 'inspection_date DESC',
    $limit: '500',
  });
  const rows = await fetchSocrataJson(
    `https://data.cityofnewyork.us/resource/43nn-pn8j.json?${params.toString()}`,
    8000
  );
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
  let latestSnapshot = await collectNycInspections(30);
  const dataDir = path.resolve(process.cwd(), 'data');
  await fs.mkdir(dataDir, { recursive: true });

  const latestPath = path.join(dataDir, 'latest.json');
  let prevLatestRecords = [];
  try {
    const rawPrevLatest = await fs.readFile(latestPath, 'utf8');
    const parsedPrevLatest = JSON.parse(rawPrevLatest);
    if (Array.isArray(parsedPrevLatest.records)) {
      prevLatestRecords = parsedPrevLatest.records;
    }
  } catch {
    prevLatestRecords = [];
  }

  // If any single region failed transiently, retain its rolling 30-day records from prior latest.json
  const regionLabels = {
    nyc: 'NYC DOHMH',
    chicago: 'Chicago CDPH',
    seattle: 'King County PH',
    'ny-state': 'NY State DOH',
  };
  const missingRegions = Object.keys(regionLabels).filter(
    (reg) => (latestSnapshot.regionCounts?.[reg] || 0) === 0
  );
  if (missingRegions.length > 0 && prevLatestRecords.length > 0) {
    const cutoff = latestSnapshot.windowStart || new Date(Date.now() - 30 * 86400 * 1000).toISOString().slice(0, 10);
    const carried = prevLatestRecords.filter(
      (r) => missingRegions.includes(r.region || 'nyc') && r.latestInspectionDate >= cutoff
    );
    if (carried.length > 0) {
      const combined = [...latestSnapshot.records, ...carried].sort((a, b) =>
        b.latestInspectionDate.localeCompare(a.latestInspectionDate)
      );
      const sources = Array.from(
        new Set(
          [
            ...latestSnapshot.source.split(' · ').filter(Boolean),
            ...missingRegions
              .filter((reg) => carried.some((r) => (r.region || 'nyc') === reg))
              .map((reg) => `${regionLabels[reg]} (cached)`),
          ]
        )
      );
      latestSnapshot = buildSnapshotSummary(
        combined,
        latestSnapshot.date,
        sources.join(' · '),
        latestSnapshot.windowStart,
        latestSnapshot.recordDate,
        'data/latest.json'
      );
    }
  }

  await fs.writeFile(latestPath, JSON.stringify(latestSnapshot, null, 2), 'utf8');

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
    `Updated data/latest.json (${latestSnapshot.totalRestaurants} recent: NYC=${latestSnapshot.regionCounts.nyc}, Chicago=${latestSnapshot.regionCounts.chicago}, Seattle=${latestSnapshot.regionCounts.seattle}, NY State=${latestSnapshot.regionCounts['ny-state']}) and data/restaurants.json (${masterSnapshot.totalRestaurants} total indexed)`
  );
}
