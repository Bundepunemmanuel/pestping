import {
  BOROUGH_SLUGS,
  REGION_MAP,
  boroughToSlug,
  buildRestaurantSeo,
  regionDisplayName,
  renderArchiveHtml,
  renderBoroughsHtml,
  renderDetailHtml,
  renderDirectoryHtml,
  renderGuideHtml,
} from '/shared/views.js';

const DEFAULT_TITLE = 'PestPing — US Restaurant Pest Inspection Directory';
const DEFAULT_DESC =
  'Search restaurants recently cited for rats, mice, roaches, flies, or vermin harborage using free daily public health inspection records across NYC, NY State, Chicago, and Seattle.';

const REGION_ROUTES = new Set(['nyc', 'ny-state', 'chicago', 'seattle']);

const state = {
  view: 'directory',
  snapshot: null,
  archiveSnapshots: [],
  selectedArchiveFile: 'data/restaurants.json',
  selectedRestaurant: null,
  detailLoading: false,
  selectedRegion: 'All',
  selectedBorough: 'All',
  selectedCategory: 'All',
  searchQuery: '',
  sortBy: 'newest',
  visibleLimit: 50,
  loading: true,
  syncing: false,
  error: null,
};

function updateSeoMetadata({ title, description, path, robots = 'index, follow', jsonLd }) {
  document.title = title;

  const setMeta = (selector, attr, value) => {
    const el = document.querySelector(selector);
    if (el) el.setAttribute(attr, value);
  };

  const fullUrl = `${window.location.origin}${path}`;
  setMeta('meta[name="robots"]', 'content', robots);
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

function attachViewHandlers() {
  if (state.view === 'directory') {
    document.getElementById('sync-btn')?.addEventListener('click', () => {
      fetchSnapshot(true);
    });
    document.querySelectorAll('[data-region]').forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const reg = link.getAttribute('data-region') || 'All';
        state.selectedRegion = reg;
        state.selectedBorough = 'All';
        state.visibleLimit = 50;
        const nextPath = reg === 'All' ? '/' : `/${reg}`;
        window.history.pushState({}, '', nextPath);
        render();
      });
    });
    document.querySelectorAll('[data-boro]').forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const boro = link.getAttribute('data-boro') || 'All';
        state.selectedRegion = 'nyc';
        state.selectedBorough = boro;
        state.visibleLimit = 50;
        const nextPath = boro === 'All' ? '/nyc' : `/borough/${boroughToSlug(boro)}`;
        window.history.pushState({}, '', nextPath);
        render();
      });
    });
    document.querySelectorAll('[data-quick-cat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedCategory = btn.getAttribute('data-quick-cat') || 'All';
        state.visibleLimit = 50;
        render();
      });
    });
    document.getElementById('search-input')?.addEventListener('input', (e) => {
      state.searchQuery = e.target.value;
      state.visibleLimit = 50;
      render();
      const input = document.getElementById('search-input');
      if (input) {
        input.focus();
        input.setSelectionRange(input.value.length, input.value.length);
      }
    });
    document.getElementById('sort-select')?.addEventListener('change', (e) => {
      state.sortBy = e.target.value;
      state.visibleLimit = 50;
      render();
    });
    document.getElementById('reset-filters-btn')?.addEventListener('click', () => {
      state.searchQuery = '';
      state.selectedRegion = 'All';
      state.selectedBorough = 'All';
      state.selectedCategory = 'All';
      state.visibleLimit = 50;
      window.history.pushState({}, '', '/');
      render();
    });
    document.getElementById('load-more-btn')?.addEventListener('click', () => {
      state.visibleLimit += 50;
      render();
    });
    document.querySelectorAll('#app-main [data-nav="guide"]').forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        navigate('guide');
      });
    });
    document.querySelectorAll('tr[data-slug]').forEach((row) => {
      row.addEventListener('click', (e) => {
        e.preventDefault();
        openRestaurant(row.getAttribute('data-slug'));
      });
    });
  } else if (state.view === 'detail') {
    document.getElementById('back-to-list-btn')?.addEventListener('click', (e) => {
      e.preventDefault();
      state.selectedRegion = 'All';
      state.selectedBorough = 'All';
      state.visibleLimit = 50;
      navigate('directory');
    });
    document.querySelectorAll('[data-filter-region]').forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const reg = link.getAttribute('data-filter-region') || 'All';
        state.selectedRegion = reg;
        state.selectedBorough = 'All';
        state.visibleLimit = 50;
        state.selectedRestaurant = null;
        state.view = 'directory';
        window.history.pushState({}, '', reg === 'All' ? '/' : `/${reg}`);
        render();
      });
    });
    document.querySelectorAll('[data-filter-boro]').forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const boro = link.getAttribute('data-filter-boro') || 'All';
        state.selectedRegion = 'nyc';
        state.selectedBorough = boro;
        state.visibleLimit = 50;
        state.selectedRestaurant = null;
        state.view = 'directory';
        window.history.pushState({}, '', `/borough/${boroughToSlug(boro)}`);
        render();
      });
    });
    document.querySelectorAll('#app-main [data-nav="guide"]').forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        navigate('guide');
      });
    });
    document.querySelectorAll('.nearby-link[data-open-slug]').forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        openRestaurant(link.getAttribute('data-open-slug'));
      });
    });
    document.getElementById('copy-link-btn')?.addEventListener('click', async (e) => {
      try {
        await navigator.clipboard.writeText(window.location.href);
        e.target.textContent = 'URL Copied';
      } catch {
        e.target.textContent = 'Copy Failed';
      }
    });
  } else if (state.view === 'guide') {
    document.querySelectorAll('#app-main [data-nav="directory"]').forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        navigate('directory');
      });
    });
  } else if (state.view === 'boroughs') {
    document.querySelectorAll('[data-filter-region]').forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const reg = link.getAttribute('data-filter-region') || 'All';
        state.selectedRegion = reg;
        state.selectedBorough = 'All';
        state.visibleLimit = 50;
        state.view = 'directory';
        window.history.pushState({}, '', reg === 'All' ? '/' : `/${reg}`);
        render();
      });
    });
    document.querySelectorAll('[data-filter-boro]').forEach((link) => {
      link.addEventListener('click', (e) => {
        e.preventDefault();
        const boro = link.getAttribute('data-filter-boro') || 'All';
        state.selectedRegion = 'nyc';
        state.selectedBorough = boro;
        state.visibleLimit = 50;
        state.view = 'directory';
        window.history.pushState({}, '', `/borough/${boroughToSlug(boro)}`);
        render();
      });
    });
  } else if (state.view === 'archive') {
    document.getElementById('refresh-archive-btn')?.addEventListener('click', () => {
      fetchArchive();
    });
    document.querySelectorAll('[data-archive-file]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.selectedArchiveFile = btn.getAttribute('data-archive-file');
        render();
      });
    });
    document.getElementById('open-archive-btn')?.addEventListener('click', () => {
      const sel =
        state.archiveSnapshots.find((s) => s.filename === state.selectedArchiveFile) ||
        state.archiveSnapshots[0];
      if (sel) {
        state.snapshot = sel;
        state.selectedRegion = 'All';
        state.selectedBorough = 'All';
        navigate('directory');
      }
    });
    document.getElementById('download-archive-btn')?.addEventListener('click', () => {
      const sel =
        state.archiveSnapshots.find((s) => s.filename === state.selectedArchiveFile) ||
        state.archiveSnapshots[0];
      if (!sel) return;
      const blob = new Blob([JSON.stringify(sel, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = sel.filename.split('/').pop() || `pestping-${sel.date}.json`;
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

  if (state.view === 'detail' && state.selectedRestaurant) {
    const seo = buildRestaurantSeo(state.selectedRestaurant, window.location.origin);
    updateSeoMetadata({
      title: seo.title,
      description: seo.desc,
      path: seo.pagePath,
      robots: 'index, follow',
      jsonLd: seo.jsonLd,
    });
    main.innerHTML = renderDetailHtml(
      state.selectedRestaurant,
      state.snapshot?.records || [],
      state.detailLoading
    );
  } else if (state.view === 'boroughs') {
    updateSeoMetadata({
      title: 'Pest Citations by US Region & NYC Borough — PestPing',
      description:
        'Compare active restaurant pest citations across New York City, New York State counties, Chicago, and Seattle / King County over the last 30 days.',
      path: '/boroughs',
      robots: 'index, follow',
    });
    main.innerHTML = renderBoroughsHtml(state.snapshot);
  } else if (state.view === 'guide') {
    updateSeoMetadata({
      title: 'Restaurant Grading & Pest Violation Guide — PestPing',
      description:
        'Reference guide to restaurant health grading and pest violation codes across NYC DOHMH, Chicago CDPH, Seattle / King County, and New York State DOH.',
      path: '/nyc-grading-guide',
      robots: 'index, follow',
    });
    main.innerHTML = renderGuideHtml();
  } else if (state.view === 'archive') {
    updateSeoMetadata({
      title: 'Public JSON Data Exports — PestPing',
      description: 'Download multi-region pest inspection datasets in JSON format.',
      path: '/archive',
      robots: 'noindex, follow',
    });
    main.innerHTML = renderArchiveHtml(
      state.archiveSnapshots,
      state.selectedArchiveFile
    );
  } else {
    const isBoroPage = state.selectedRegion === 'nyc' && state.selectedBorough !== 'All';
    const isRegionPage = state.selectedRegion !== 'All' && !isBoroPage;
    const boro = state.selectedBorough;
    const regLabel = regionDisplayName(state.selectedRegion);

    const seoPath = isBoroPage
      ? `/borough/${boroughToSlug(boro)}`
      : isRegionPage
        ? REGION_MAP[state.selectedRegion]?.path || '/'
        : '/';

    const seoTitle = isBoroPage
      ? `${boro} Restaurant Pest Citations — PestPing`
      : isRegionPage
        ? `${regLabel} Restaurant Pest Citations — PestPing`
        : DEFAULT_TITLE;

    const seoDesc = isBoroPage
      ? `Browse restaurants in ${boro}, NY recently cited by NYC DOHMH inspectors for rats, mice, roaches, flies, or vermin harborage.`
      : isRegionPage
        ? `Browse restaurants and food establishments in ${regLabel} recently cited by public health inspectors for rodents, roaches, flies, or vermin harborage.`
        : DEFAULT_DESC;

    updateSeoMetadata({
      title: seoTitle,
      description: seoDesc,
      path: seoPath,
      robots: 'index, follow',
    });

    main.innerHTML = renderDirectoryHtml(state.snapshot, {
      selectedRegion: state.selectedRegion,
      selectedBorough: state.selectedBorough,
      selectedCategory: state.selectedCategory,
      searchQuery: state.searchQuery,
      sortBy: state.sortBy,
      visibleLimit: state.visibleLimit,
      loading: state.loading,
      syncing: state.syncing,
      error: state.error,
      headingOverride: isBoroPage ? `${boro} Restaurant Pest Citations` : null,
      subtitleOverride: isBoroPage
        ? `Public NYC DOHMH inspection records for ${boro} restaurants cited in the last 30 days for pest or vermin violations.`
        : null,
    });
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
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
  const cleanSlug = pathname.replace(/^\//, '');

  if (pathname.startsWith('/restaurant/')) {
    const slug = decodeURIComponent(pathname.replace(/^\/restaurant\//, ''));
    const match = (state.snapshot?.records || []).find(
      (r) => r.slug === slug || r.camis === slug
    );
    if (match) {
      state.selectedRestaurant = match;
      state.view = 'detail';
      loadFullRestaurantHistory(match.slug);
      return;
    }
  } else if (REGION_ROUTES.has(cleanSlug)) {
    state.selectedRestaurant = null;
    state.selectedRegion = cleanSlug;
    state.selectedBorough = 'All';
    state.view = 'directory';
    return;
  } else if (pathname.startsWith('/borough/')) {
    const boroSlug = pathname.replace(/^\/borough\//, '').toLowerCase();
    const boro = BOROUGH_SLUGS[boroSlug];
    if (boro) {
      state.selectedRestaurant = null;
      state.selectedRegion = 'nyc';
      state.selectedBorough = boro;
      state.view = 'directory';
      return;
    }
  } else if (pathname === '/boroughs') {
    state.selectedRestaurant = null;
    state.view = 'boroughs';
    return;
  } else if (pathname === '/nyc-grading-guide') {
    state.selectedRestaurant = null;
    state.view = 'guide';
    return;
  } else if (pathname === '/archive') {
    state.selectedRestaurant = null;
    state.view = 'archive';
    if (state.archiveSnapshots.length === 0) fetchArchive();
    return;
  }

  state.selectedRestaurant = null;
  state.selectedRegion = 'All';
  state.selectedBorough = 'All';
  state.view = 'directory';
}

function openRestaurant(slug) {
  const rec = (state.snapshot?.records || []).find(
    (r) => r.slug === slug || r.camis === slug
  );
  if (!rec) {
    window.location.href = `/restaurant/${encodeURIComponent(slug)}`;
    return;
  }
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
      view === 'boroughs'
        ? '/boroughs'
        : view === 'guide'
          ? '/nyc-grading-guide'
          : view === 'archive'
            ? '/archive'
            : '/';
    if (view === 'directory') {
      state.selectedRegion = 'All';
      state.selectedBorough = 'All';
      state.visibleLimit = 50;
    }
    window.history.pushState({}, '', nextPath);
  }
  if (view === 'archive' && state.archiveSnapshots.length === 0) {
    fetchArchive();
  }
  window.scrollTo({ top: 0, behavior: 'smooth' });
  render();
}

async function fetchSnapshot(forceRefresh = false) {
  if (forceRefresh) {
    state.syncing = true;
    render();
  } else {
    state.loading = true;
  }
  state.error = null;

  try {
    const res = await fetch(
      forceRefresh ? '/api/inspections?refresh=1' : '/api/inspections'
    );
    if (!res.ok) {
      throw new Error(`Unable to load inspection records (HTTP ${res.status})`);
    }
    const payload = await res.json();
    state.snapshot = payload.latest || payload;
    syncRouteFromLocation();
  } catch (err) {
    state.error =
      err instanceof Error ? err.message : 'Failed to load inspection data.';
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
    if (state.archiveSnapshots.length > 0) {
      state.selectedArchiveFile = state.archiveSnapshots[0].filename;
    }
    render();
  } catch (err) {
    state.error = err instanceof Error ? err.message : 'Failed to load archive.';
    render();
  }
}

document.querySelectorAll('[data-nav]').forEach((link) => {
  link.addEventListener('click', (e) => {
    e.preventDefault();
    navigate(link.getAttribute('data-nav'));
  });
});

document.getElementById('header-sync-btn')?.addEventListener('click', () => {
  fetchSnapshot(true);
});

window.addEventListener('popstate', () => {
  syncRouteFromLocation();
  render();
});

const pathNow = window.location.pathname.replace(/\/+$/, '') || '/';
const cleanNow = pathNow.replace(/^\//, '');
if (pathNow.startsWith('/restaurant/')) {
  state.view = 'detail';
  attachViewHandlers();
  const slug = decodeURIComponent(pathNow.replace(/^\/restaurant\//, ''));
  Promise.all([
    fetch('/api/inspections').then((r) => (r.ok ? r.json() : null)),
    fetch(`/api/restaurants/${encodeURIComponent(slug)}`).then((r) =>
      r.ok ? r.json() : null
    ),
  ])
    .then(([inspPayload, restPayload]) => {
      if (inspPayload) {
        state.snapshot = inspPayload.latest || inspPayload;
        state.loading = false;
      }
      if (restPayload?.record) {
        state.selectedRestaurant = restPayload.record;
        render();
      }
    })
    .catch(() => {});
} else if (
  REGION_ROUTES.has(cleanNow) ||
  pathNow === '/boroughs' ||
  pathNow.startsWith('/borough/') ||
  pathNow === '/nyc-grading-guide' ||
  pathNow === '/archive' ||
  pathNow === '/'
) {
  fetchSnapshot(false);
} else {
  state.loading = false;
}
