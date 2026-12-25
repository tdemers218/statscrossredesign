const pauseToReveal = 4500;
const pauseToRemember = 1200;
const scrollTolerance = 8;
const candidateDepthRatio = 0.4;
const earliestCandidateIndex = 4;
const notice = document.querySelector('#cookie-notice');

function updatePointerMode(event) {
  if (!event.pointerType) return;
  const touch = event.pointerType === 'touch';
  const root = document.documentElement;
  if (root.hasAttribute('data-touch-input') !== touch) {
    root.toggleAttribute('data-touch-input', touch);
  }
}

document.addEventListener('pointerover', updatePointerMode, { passive: true });
document.addEventListener('pointermove', updatePointerMode, { passive: true });

let returnFrame;
const returnCallbacks = [];

function finishReturn(completed) {
  if (returnFrame !== undefined) cancelAnimationFrame(returnFrame);
  returnFrame = undefined;
  window.dispatchEvent(new Event('statscross-return-end'));
  for (const callback of returnCallbacks.splice(0)) callback(completed);
}

function returnToTop(complete) {
  if (complete) returnCallbacks.push(complete);
  if (returnFrame !== undefined) return;

  const start = window.scrollY;
  if (!start || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    window.scrollTo(0, 0);
    finishReturn(true);
    return;
  }

  const startedAt = performance.now();
  const duration = Math.min(850, 360 + Math.sqrt(start) * 4);
  function frame(now) {
    const progress = Math.min(1, (now - startedAt) / duration);
    const easing = progress * progress * (3 - 2 * progress);
    window.scrollTo(0, start * (1 - easing));
    if (progress < 1) returnFrame = requestAnimationFrame(frame);
    else finishReturn(true);
  }
  returnFrame = requestAnimationFrame(frame);
}

function interruptReturn(event) {
  if (returnFrame === undefined || event.target?.closest?.('.back-to-top')) return;
  finishReturn(false);
}

for (const event of ['wheel', 'touchmove', 'pointerdown', 'keydown']) {
  window.addEventListener(event, interruptReturn, { passive: true });
}

const backToTop = document.querySelector('.back-to-top');
if (backToTop) {
  const updateBackToTop = () => {
    backToTop.hidden = window.scrollY < Math.min(220, window.innerHeight * 0.3);
  };
  window.addEventListener('scroll', updateBackToTop, { passive: true });
  window.addEventListener('resize', updateBackToTop);
  window.addEventListener('pageshow', updateBackToTop);
  backToTop.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    returnToTop(completed => {
      if (completed) document.querySelector('#top')?.focus({ preventScroll: true });
    });
  });
  updateBackToTop();
}

function readPreference() {
  try {
    return localStorage.getItem('statscross-cookie-choice') !== null;
  } catch {
    return false;
  }
}

if (notice && !readPreference()) {
  notice.hidden = false;
  for (const button of notice.querySelectorAll('[data-cookie-choice]')) {
    button.addEventListener('click', () => {
      try {
        localStorage.setItem('statscross-cookie-choice', button.dataset.cookieChoice);
      } catch {
        // Dismiss for this page when storage is unavailable.
      }
      notice.hidden = true;
      notice.dispatchEvent(new Event('cookie-choice'));
    });
  }
}

function initArtwork(image) {
  const placeholder = image.closest('.artwork-link') || document.createElement('span');
  if (!placeholder.contains(image)) {
    image.before(placeholder);
    placeholder.append(image);
  }
  placeholder.classList.add('cover-placeholder');
  const loaded = () => image.classList.remove('is-pending', 'is-missing');
  const failed = () => {
    image.classList.remove('is-pending');
    image.classList.add('is-missing');
  };
  if (image.complete) {
    if (image.naturalWidth) loaded();
    else failed();
  } else {
    image.classList.add('is-pending');
    image.addEventListener('load', loaded, { once: true });
    image.addEventListener('error', failed, { once: true });
  }
}

document.querySelectorAll('img.cover').forEach(initArtwork);

function redistribute(order, priority, gap, scrollDepth) {
  if (order.length <= earliestCandidateIndex || !priority.length) {
    return { result: order, tracked: new Set() };
  }
  const firstIndex = Math.min(
    order.length - 1,
    Math.max(earliestCandidateIndex, Math.round(scrollDepth * candidateDepthRatio))
  );
  const capacity = 1 + Math.floor((order.length - 1 - firstIndex) / (gap + 1));
  const candidates = priority.slice(0, capacity);
  const tracked = new Set(candidates);
  const remaining = order.filter(item => !tracked.has(item));
  for (let index = 2; index + 2 < remaining.length; index += 7) {
    const nearby = index + (index % 2 === 0 ? 1 : 2);
    [remaining[index], remaining[nearby]] = [remaining[nearby], remaining[index]];
  }

  const result = remaining.splice(0, firstIndex);
  for (const item of candidates) {
    result.push(item, ...remaining.splice(0, gap));
  }
  result.push(...remaining);
  return { result, tracked };
}

// Each order is a permutation of the corresponding prefix of the Music popularity chart.
const musicTitleOrders = {
  10: [
    3, 1, 2, 4, 5, 7, 12, 11, 8, 15, 6, 9, 0, 17, 14, 13,
    18, 16, 28, 19, 20, 24, 22, 21, 23, 25, 26, 34, 27, 29, 30, 10,
    31, 38, 33, 35, 36, 37, 45, 39, 41, 32, 42, 40, 43, 49, 44, 47,
    48, 56, 53, 51, 57, 46, 52, 54, 55, 60, 62, 67, 65, 68, 66, 63,
    50, 64, 70, 58, 61, 77, 69, 71, 72, 73, 59, 76, 74, 80, 81, 79,
    83, 78, 75, 82, 84, 85, 86, 94, 88, 87, 89, 91, 90, 92, 93, 105,
    96, 97, 98, 95, 101, 102, 99, 103, 100, 104, 107, 106
  ],
  11: [
    3, 2, 1, 5, 4, 8, 17, 7, 13, 15, 11, 6, 9, 0, 12, 14,
    36, 18, 21, 19, 20, 37, 22, 10, 38, 25, 23, 16, 26, 28, 31, 29,
    30, 33, 34, 49, 24, 45, 32, 66, 27, 42, 39, 56, 48, 44, 35, 43,
    40, 47, 53, 51, 46, 57, 54, 55, 62, 71, 74, 59, 58, 60, 65, 63,
    41, 76, 79, 72, 67, 61, 50, 70, 64, 73, 69, 81, 68, 77, 75, 78,
    80, 52, 83, 82, 84, 88, 86, 87, 90, 94, 93, 89, 92, 85, 91, 96,
    102, 98, 95, 99, 97, 101, 100, 103, 104, 105, 106, 107, 108, 109, 120, 110,
    111, 117, 123, 114, 115, 113, 116, 112, 131, 122, 132, 118, 119, 124, 121, 133,
    126, 129, 127, 130, 135, 125, 134, 128, 136, 138, 137
  ]
};

function spaceMusicTitles(original, collator, windowRows) {
  const span = windowRows <= 10 ? 10 : 11;
  const positions = musicTitleOrders[span];
  if (original.length < positions.length) return original;
  const order = [...positions.map(index => original[index]), ...original.slice(positions.length)];
  const alphabetical = new Map(original.slice()
    .sort((a, b) => collator.compare(a.title, b.title))
    .map((item, index) => [item, index]));

  // Recheck the protected windows in case the catalog changes.
  for (let index = 0; index < Math.min(100, order.length); index++) {
    const rank = alphabetical.get(order[index]);
    const end = Math.min(order.length, index + span);
    for (let other = index + 1; other < end; other++) {
      if (Math.abs(rank - alphabetical.get(order[other])) < span) return original;
    }
  }
  return order;
}

function candidateCountAtLeast(minimum) {
  let count = Math.ceil(minimum / 9) * 9;
  while (count % 100 === 0 ||
         Array.from(String(count), Number).reduce((sum, digit) => sum + digit, 0) !== 18) {
    count += 9;
  }
  return count;
}

function initChart(table, entryScroll) {
  const body = table.tBodies[0];
  const bar = document.querySelector('.chart-bar');
  const sort = document.querySelector('#chart-sort');
  const status = document.querySelector('#chart-status');
  const category = document.querySelector('main h1').textContent;
  const collator = new Intl.Collator(category === 'Music' ? 'en' : undefined, { sensitivity: 'base', numeric: true });
  const numberFormat = new Intl.NumberFormat('en');
  const original = Array.from(body.rows, row => {
    const cell = row.querySelector('.title-text');
    const title = cell.querySelector('.title-name').textContent.trim();
    const detail = cell.querySelector('small').textContent;
    const countCell = row.querySelector('.count');
    const label = countCell.textContent.trim();
    const value = document.createElement('span');
    const placeholder = document.createElement('span');
    value.className = 'count-value';
    value.textContent = label;
    placeholder.className = 'count-placeholder';
    placeholder.setAttribute('aria-hidden', 'true');
    countCell.replaceChildren(value, placeholder);
    return { row, title, detail, value, count: Number(label.replace(/[^0-9]/g, '')) };
  });

  // Music rows have a 46px cover and 18px of vertical cell padding.
  const listHeight = (window.visualViewport?.height ?? window.innerHeight) - bar.getBoundingClientRect().height;
  const windowRows = Math.ceil(listHeight / 64) + 1;
  let defaultOrder = category === 'Music' ? spaceMusicTitles(original, collator, windowRows) : original;
  let items = defaultOrder;
  let tracked = new Set();
  let revealed = false;
  let remembered = false;
  let tapped = false;
  let timer;
  const loadingStartedAt = performance.now();
  let scrollOrigin = window.scrollY;
  const revealScrollThreshold = Math.min(280, Math.max(180, Math.round(window.innerHeight * 0.33)));
  const revealScrollY = entryScroll + revealScrollThreshold;
  let revealArmed = scrollOrigin >= revealScrollY;

  function show(order) {
    const fragment = document.createDocumentFragment();
    for (const item of order) fragment.append(item.row);
    body.append(fragment);
  }

  function viewport() {
    const visual = window.visualViewport;
    const offset = visual?.offsetTop ?? 0;
    const top = Math.max(offset, bar.getBoundingClientRect().bottom);
    const bottom = Math.min(
      offset + (visual?.height ?? window.innerHeight),
      notice && !notice.hidden ? notice.getBoundingClientRect().top : Infinity
    );
    return { top, bottom };
  }

  function getVisible({ top, bottom }, candidates) {
    if (top >= bottom) return [];
    return Array.from(candidates, item => ({ item, rect: item.row.getBoundingClientRect() }))
      .filter(({ rect }) => rect.bottom > top && rect.top < bottom && rect.height > 0);
  }

  function reveal() {
    const bounds = viewport();
    const visible = getVisible(bounds, items);
    if (!visible.length || document.hidden || returnFrame !== undefined || !revealArmed) return;
    const scrollDepth = items.indexOf(visible[0].item);
    const center = (bounds.top + bounds.bottom) / 2;
    const distance = rect => Math.abs((rect.top + rect.bottom) / 2 - center);
    const priority = visible.sort((a, b) => distance(a.rect) - distance(b.rect)).map(({ item }) => item);
    const shortest = Math.min(...items.map(item => item.row.getBoundingClientRect().height));
    const gap = Math.ceil((bounds.bottom - bounds.top) / Math.max(1, shortest)) + 1;
    if (sort.value === 'default') {
      const order = redistribute(items, priority, gap, scrollDepth);
      tracked = order.tracked;
      const visibleItems = new Set(items);
      const reordered = order.result.values();
      defaultOrder = defaultOrder.map(item => visibleItems.has(item) ? reordered.next().value : item);
      items = order.result;
    }

    const rankedCounts = original.map(item => item.count).sort((a, b) => b - a);
    let nextCount = 0;
    for (let index = defaultOrder.length - 1; index >= 0; index--) {
      const item = defaultOrder[index];
      const minimum = Math.max(rankedCounts[index], nextCount);
      item.count = tracked.has(item) ? candidateCountAtLeast(minimum) : minimum + Number(minimum % 100 === 0);
      item.value.textContent = numberFormat.format(item.count);
      nextCount = item.count;
    }

    revealed = true;
    if (sort.value === 'default') show(items);
    else applyControls();
    table.classList.remove('counts-pending');
    document.documentElement.classList.remove('chart-enhanced');
    status.hidden = true;

    const elapsed = ((performance.now() - loadingStartedAt) / 1000).toFixed(1);
    returnToTop(() => {
      const toast = document.createElement('div');
      toast.className = 'chart-toast';
      toast.setAttribute('role', 'status');
      const check = document.createElement('span');
      check.className = 'chart-toast-check';
      check.setAttribute('aria-hidden', 'true');
      check.textContent = '✓';
      const label = document.createElement('strong');
      label.textContent = 'Results loaded';
      const timing = document.createElement('span');
      timing.className = 'chart-toast-timing';
      timing.textContent = 'in ' + elapsed + ' s';
      toast.append(check, label, timing);
      notice.before(toast);
      setTimeout(() => toast.remove(), 6500);
    });
  }

  function rememberChoice() {
    if (document.hidden || remembered || returnFrame !== undefined) return;
    const visible = getVisible(viewport(), tracked);
    if (visible.length !== 1) return;
    const { item, rect } = visible[0];
    const { top, bottom } = viewport();
    if (rect.top < top || rect.bottom > bottom) return;
    saveStatsCrossChoice({ category, title: item.title, detail: item.detail, source: 'inferred' });
    remembered = true;
  }

  function schedule() {
    clearTimeout(timer);
    if (document.hidden || returnFrame !== undefined) return;
    if (!revealed && !revealArmed) return;
    if (revealed && (remembered || !tracked.size)) return;
    timer = setTimeout(revealed ? rememberChoice : reveal, revealed ? pauseToRemember : pauseToReveal);
  }

  function applyControls() {
    clearTimeout(timer);
    remembered = tapped;
    items = defaultOrder.slice();
    const mode = sort.value;
    if (mode.startsWith('title')) {
      const direction = mode === 'title-asc' ? 1 : -1;
      items.sort((a, b) => direction * collator.compare(a.title, b.title));
    } else if (mode.startsWith('count')) {
      const direction = mode === 'count-asc' ? 1 : -1;
      items.sort((a, b) => direction * (a.count - b.count));
    }
    show(items);
    if (!revealed) schedule();
  }

  function prioritizeTap(event) {
    if (!event.target.closest('.title-link')) return;
    tapped = true;
    remembered = true;
    clearTimeout(timer);
    if (!revealed) schedule();
  }
  table.addEventListener('click', prioritizeTap);
  table.addEventListener('auxclick', event => {
    if (event.button === 1) prioritizeTap(event);
  });
  sort.addEventListener('change', applyControls);
  window.addEventListener('statscross-return-end', () => {
    scrollOrigin = window.scrollY;
    if (!revealed) schedule();
  });
  window.addEventListener('scroll', () => {
    if (returnFrame !== undefined) return;
    const position = window.scrollY;
    const crossedThreshold = !revealArmed && position >= revealScrollY;
    if (crossedThreshold) revealArmed = true;
    if (!crossedThreshold && Math.abs(position - scrollOrigin) < scrollTolerance) return;
    scrollOrigin = position;
    schedule();
  }, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (!revealed) schedule();
    else clearTimeout(timer);
  });
  notice?.addEventListener('cookie-choice', () => {
    if (!revealed) schedule();
  });

  table.classList.add('counts-pending');
  const dots = document.createElement('span');
  dots.className = 'loading-dots';
  dots.setAttribute('aria-hidden', 'true');
  dots.textContent = '...';
  status.replaceChildren('Updating counts', dots);
  status.hidden = false;
  applyControls();
}

function filmKey(kind, title) {
  return kind + ':' + title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');
}

function recentFilmRow(item, preview) {
  if (!/^https:\/\//i.test(item.href ?? '') || !/^https:\/\//i.test(item.image ?? '')) return null;

  const row = document.createElement('tr');
  row.dataset.kind = item.kind;
  row.dataset.recentOnly = '';
  const titleCell = row.insertCell();
  const link = document.createElement(preview ? 'div' : 'a');
  link.className = preview ? 'title-cell' : 'title-cell title-link';
  if (!preview) {
    link.href = item.href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
  }
  const artwork = document.createElement('span');
  artwork.className = 'artwork-link';
  const image = document.createElement('img');
  image.className = 'cover';
  image.alt = '';
  image.width = 46;
  image.height = 62;
  image.src = item.image;
  artwork.append(image);
  initArtwork(image);

  const label = document.createElement('div');
  label.className = 'title-text';
  const title = document.createElement('span');
  title.className = 'title-name';
  title.textContent = item.title;
  const detail = document.createElement('small');
  detail.textContent = item.kind === 'tv' ? 'TV series' : 'Movie';
  label.append(title, detail);
  link.append(artwork, label);
  titleCell.append(link);
  row.insertCell().className = 'count';
  return row;
}

function rankRecentFilms(table, titles, preview) {
  const body = table.tBodies[0];
  const existing = Array.from(body.rows);
  const catalog = new Map(existing.slice().reverse().map(row => [
    filmKey(row.dataset.kind, row.querySelector('.title-name').textContent), row
  ]));
  const ranked = new Set();
  for (const item of titles) {
    if (typeof item.title !== 'string' || !['tv', 'movies'].includes(item.kind)) continue;
    const key = filmKey(item.kind, item.title);
    const row = catalog.get(key) ?? recentFilmRow(item, preview);
    if (!row) continue;
    catalog.set(key, row);
    ranked.add(row);
  }
  if (!ranked.size) return;

  const baseline = existing.filter(row => !ranked.has(row) && !row.hasAttribute('data-recent-only'));
  const order = [...ranked, ...baseline];
  if (preview) order.length = Math.min(order.length, 3);
  const counts = existing.map(row => Number(row.querySelector('.count').textContent.replace(/[^0-9]/g, '')))
    .sort((a, b) => b - a);
  const format = new Intl.NumberFormat('en');
  let previous = Infinity;
  order.forEach((row, index) => {
    const value = Math.min(previous, counts[index] ?? Math.max(1, previous - 1));
    previous = value % 100 === 0 ? value - 1 : value;
    row.querySelector('.count').textContent = format.format(previous);
  });
  body.replaceChildren(...order);
}

async function startCharts() {
  const chart = document.querySelector('#category-chart');
  const film = document.querySelector('table[data-category="Film & TV"]');
  const initialScroll = window.scrollY;
  if (film && location.protocol !== 'file:') {
    const controls = Array.from(document.querySelectorAll('.chart-controls select'), control => [control, control.value]);
    try {
      const response = await fetch('/api/recent-film-tv', { signal: AbortSignal.timeout(2500) });
      if (response.ok) {
        const { titles } = await response.json();
        if (Array.isArray(titles) && Math.abs(window.scrollY - initialScroll) < scrollTolerance &&
            controls.every(([control, value]) => control.value === value)) {
          rankRecentFilms(film, titles, !chart);
        }
      }
    } catch {
      // Start with the published snapshot when the source or connection is unavailable.
    }
  }
  if (chart) initChart(chart, initialScroll);
}

startCharts();
