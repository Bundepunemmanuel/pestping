# PestPing

A free public website that tracks New York City restaurants recently cited by health inspectors for pest problems, turning daily city inspection records into clean, Google-indexable restaurant pages.

## How It Works

1. **Nightly Collection**: Every night, `scripts/collect.js` queries NYC Open Data (DOHMH Restaurant Inspection Results, dataset `43nn-pn8j`) for pest- and vermin-related violation codes (`04K` Rats, `04L` Mice, `04M` Roaches, `04N` Flies, `04O` Live Animals, `08A` Vermin Harborage, `08B` Pest-Prone Garbage, `08C` Improper Pesticides). It overwrites `data/latest.json` (last 30 days) and merges new citations into the permanent SEO master index `data/restaurants.json`.
2. **Search-Indexed Restaurant Pages**: Each cited establishment gets a permanent, fast-loading URL (`/restaurant/<slug>`) backed by `data/restaurants.json`, with structured `Schema.org/Restaurant` JSON-LD, OpenGraph/Twitter tags, and a dynamically generated `/sitemap.xml` and `/robots.txt` for Google Search indexing.
3. **100% Free Public Access**: Visitors can search by restaurant name, street, ZIP code, borough, or pest type without logins, paywalls, or subscriptions.

## Running Locally

```bash
npm install
npm run dev
```

To run the nightly collector script manually:

```bash
npm run collect
```

### Automated Daily GitHub Action

`.github/workflows/collect-daily.yml` runs every day at `11:30 UTC` (6:30 AM EST, after NYC DOHMH updates `43nn-pn8j`) and can also be triggered manually via **Actions -> Collect Daily NYC Pest Inspections -> Run workflow**. It runs `node scripts/collect.js` and commits updated `data/latest.json` and `data/restaurants.json` files without creating duplicate daily snapshots.

---

## Future Monetization & Subscription Model (Planned)

Once the site builds steady organic Google Search impressions and clicks, add B2B email alert subscriptions for local pest control companies:

### Target Customer
Licensed NYC pest control operators and commercial exterminators looking for timely local leads when nearby food establishments are cited for rodents, roaches, flies, or vermin harborage.

### Planned Subscription Tiers
- **Single-Territory Route ($79/month)**
  - Up to 15 NYC ZIP codes or 1 full borough
  - Daily 6:00 AM EST email digest with restaurant name, street address, phone, DOHMH score, and exact violation codes (`04K`, `04L`, `04M`, `04N`, `08A`)
- **Multi-Borough Commercial Fleet ($249/month)**
  - All 5 NYC boroughs and unlimited ZIP code territories
  - Immediate alerts upon nightly sync plus CSV/JSON export
  - Multiple dispatch email recipients

### Planned Alert Rule Fields
- Company name & dispatch email address
- Target boroughs (`Manhattan`, `Brooklyn`, `Queens`, `Bronx`, `Staten Island`)
- Specific 5-digit NYC ZIP codes
- Pest citation categories (`Rats`, `Mice`, `Roaches`, `Flies`, `Vermin Harborage`)
- Delivery cadence (`Daily Digest` or `Immediate`)
