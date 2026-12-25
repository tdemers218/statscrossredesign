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
    0, 1, 21, 11, 4, 5, 8, 10, 15, 9, 3, 31, 6, 13, 26, 18,
    14, 16, 28, 22, 17, 24, 27, 7, 42, 38, 25, 30, 108, 29, 23, 43,
    36, 19, 35, 34, 46, 60, 40, 48, 33, 47, 20, 12, 44, 41, 50, 65,
    45, 55, 51, 52, 54, 39, 63, 84, 56, 49, 53, 58, 64, 37, 73, 32,
    57, 69, 62, 66, 68, 78, 72, 71, 86, 95, 75, 61, 77, 59, 80, 76,
    74, 87, 82, 83, 81, 89, 70, 91, 85, 67, 90, 92, 93, 94, 88, 102,
    79, 106, 98, 99, 97, 100, 2, 103, 96, 105, 101, 107, 110, 109, 104, 114,
    112, 111, 118, 127, 113, 117, 120, 116, 121, 123, 115, 122, 119, 124, 129, 128,
    146, 142, 139, 126, 130, 136, 133, 131, 140, 132, 148, 137, 143, 141, 125, 134,
    135, 145, 138, 147, 144
  ],
  11: [
    0, 4, 5, 8, 11, 6, 36, 15, 9, 10, 21, 17, 38, 22, 14, 16,
    13, 12, 24, 18, 56, 27, 3, 28, 42, 26, 25, 20, 63, 31, 2, 138,
    47, 59, 23, 37, 34, 65, 128, 48, 45, 39, 43, 121, 54, 35, 33, 49,
    123, 51, 52, 40, 19, 58, 118, 57, 41, 30, 112, 46, 69, 68, 53, 73,
    71, 64, 29, 32, 77, 80, 66, 90, 75, 72, 67, 88, 74, 78, 82, 70,
    83, 50, 61, 85, 91, 76, 81, 89, 87, 93, 92, 86, 79, 98, 94, 99,
    103, 109, 131, 106, 84, 101, 97, 95, 102, 105, 100, 107, 104, 108, 62, 110,
    1, 115, 96, 113, 117, 7, 44, 111, 60, 124, 119, 126, 141, 127, 125, 122,
    133, 114, 130, 139, 132, 55, 148, 135, 134, 140, 142, 144, 116, 137, 136, 143,
    147, 145, 146, 120, 129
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

function enhanceSort(select) {
  if (typeof HTMLElement.prototype.showPopover !== 'function') return;
  const control = select.closest('.chart-control');
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'chart-sort-trigger';
  trigger.setAttribute('aria-controls', 'chart-sort-menu');
  trigger.setAttribute('aria-expanded', 'false');

  const menu = document.createElement('div');
  menu.id = 'chart-sort-menu';
  menu.className = 'chart-sort-menu';
  menu.setAttribute('popover', 'auto');
  menu.setAttribute('role', 'group');
  menu.setAttribute('aria-label', 'Sort by');

  const options = Array.from(select.options, option => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'chart-sort-option';
    button.textContent = option.textContent;
    button.addEventListener('click', () => {
      if (select.value !== option.value) {
        select.value = option.value;
        select.dispatchEvent(new Event('change', { bubbles: true }));
      }
      menu.hidePopover();
      trigger.focus({ preventScroll: true });
    });
    menu.append(button);
    return button;
  });

  function updateSelection() {
    trigger.textContent = 'Sort by · ' + select.options[select.selectedIndex].textContent;
    options.forEach((button, index) => {
      button.setAttribute('aria-pressed', String(index === select.selectedIndex));
    });
  }

  trigger.addEventListener('click', () => {
    if (menu.matches(':popover-open')) {
      menu.hidePopover();
      return;
    }
    const anchor = trigger.getBoundingClientRect();
    menu.style.insetInlineStart = Math.max(12, Math.min(anchor.left, window.innerWidth - 232)) + 'px';
    const spaceBelow = window.innerHeight - anchor.bottom - 18;
    const spaceAbove = anchor.top - 18;
    const openAbove = spaceBelow < 230 && spaceAbove > spaceBelow;
    menu.style.top = openAbove ? 'auto' : anchor.bottom + 6 + 'px';
    menu.style.bottom = openAbove ? window.innerHeight - anchor.top + 6 + 'px' : 'auto';
    menu.style.maxHeight = Math.max(0, openAbove ? spaceAbove : spaceBelow) + 'px';
    menu.showPopover();
    options[select.selectedIndex]?.focus({ preventScroll: true });
  });
  menu.addEventListener('toggle', event => {
    trigger.setAttribute('aria-expanded', String(event.newState === 'open'));
  });
  select.addEventListener('change', updateSelection);
  updateSelection();
  control.before(trigger, menu);
  control.hidden = true;
}

function initChart(table, entryScroll) {
  const body = table.tBodies[0];
  const bar = document.querySelector('.chart-bar');
  const updateHeaderOffset = () => {
    table.style.setProperty('--chart-bar-height', bar.getBoundingClientRect().height + 'px');
  };
  updateHeaderOffset();
  new ResizeObserver(updateHeaderOffset).observe(bar);
  const sort = document.querySelector('#chart-sort');
  enhanceSort(sort);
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
  let loadingStartedAt;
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
    const top = Math.max(offset, table.tHead.getBoundingClientRect().bottom);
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
    if (!revealed) loadingStartedAt ??= performance.now();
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
  status.replaceChildren('Updating stats', dots);
  status.hidden = false;
  applyControls();
}

function filmKey(kind, title) {
  return kind + ':' + title.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]/g, '');
}

function rankRecentFilms(table, titles) {
  const body = table.tBodies[0];
  const existing = Array.from(body.rows);
  const leading = existing.slice(0, 12);
  const remainder = existing.slice(leading.length);
  const catalog = new Map(remainder.slice().reverse().map(row => [
    filmKey(row.dataset.kind, row.querySelector('.title-name').textContent), row
  ]));
  const ranked = new Set();
  for (const item of titles) {
    if (typeof item.title !== 'string' || !['tv', 'movies'].includes(item.kind)) continue;
    const key = filmKey(item.kind, item.title);
    const row = catalog.get(key);
    if (row) ranked.add(row);
  }
  if (!ranked.size) return;

  const baseline = remainder.filter(row => !ranked.has(row));
  const order = [...leading, ...ranked, ...baseline];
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
  const film = chart?.dataset.category === 'Film & TV' ? chart : null;
  const initialScroll = window.scrollY;
  if (film && location.protocol !== 'file:') {
    const controls = Array.from(document.querySelectorAll('.chart-controls select'), control => [control, control.value]);
    try {
      const response = await fetch('/api/recent-film-tv', { signal: AbortSignal.timeout(2500) });
      if (response.ok) {
        const { titles } = await response.json();
        if (Array.isArray(titles) && Math.abs(window.scrollY - initialScroll) < scrollTolerance &&
            controls.every(([control, value]) => control.value === value)) {
          rankRecentFilms(film, titles);
        }
      }
    } catch {
      // Start with the published snapshot when the source or connection is unavailable.
    }
  }
  if (chart) initChart(chart, initialScroll);
}

startCharts();
