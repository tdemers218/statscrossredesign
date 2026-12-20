const choiceKey = 'statscross-choice';
const injectKey = 'statscross-inject-id';

function readSession(key) {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeSession(key, value) {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
  } catch {
    // Item links remain usable without browser storage.
  }
}

let currentChoice = null;
try {
  currentChoice = JSON.parse(readSession(choiceKey));
} catch {
  // Ignore invalid data from an old session.
}

let injectId = readSession(injectKey);
let connecting = false;
let delivery = Promise.resolve();

async function injectRequest(id, value) {
  const response = await fetch('/api/inject', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, value }),
    keepalive: true
  });
  if (!response.ok) throw new Error('Inject request failed.');
}

function sendChoice(choice) {
  if (connecting || !choice?.title) return;
  const id = injectId ?? undefined;
  delivery = delivery
    .then(() => injectRequest(id, choice.title))
    .catch(() => {});
}

function saveStatsCrossChoice(choice) {
  currentChoice = choice;
  writeSession(choiceKey, JSON.stringify(choice));
  sendChoice(choice);
}

function saveTappedTitle(event) {
  const row = event.target.closest('.title-link')?.closest('tr');
  if (!row) return;
  saveStatsCrossChoice({
    category: row.closest('table').dataset.category,
    title: row.querySelector('.title-name').textContent.trim(),
    detail: row.querySelector('.title-text small').textContent.trim(),
    source: 'tap'
  });
}

document.addEventListener('click', saveTappedTitle);
document.addEventListener('auxclick', event => {
  if (event.button === 1) saveTappedTitle(event);
});

const brand = document.querySelector('.brand');
if (brand) {
  let peek;
  let peekTimer;

  function hidePeek() {
    clearTimeout(peekTimer);
    peek?.remove();
    peek = undefined;
  }

  brand.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !currentChoice?.title) return;
    event.preventDefault();
    if (peek) {
      hidePeek();
      return;
    }

    peek = document.createElement('div');
    peek.className = 'selection-peek';
    peek.setAttribute('role', 'status');
    const title = document.createElement('strong');
    title.textContent = currentChoice.title;
    peek.append(title);
    if (currentChoice.detail) {
      const detail = document.createElement('small');
      detail.textContent = currentChoice.detail;
      peek.append(detail);
    }

    brand.after(peek);
    peekTimer = setTimeout(hidePeek, 4000);
  });

  document.addEventListener('pointerdown', event => {
    if (peek && !brand.contains(event.target) && !peek.contains(event.target)) hidePeek();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') hidePeek();
  });
}

async function connectFromPath() {
  const path = location.pathname.match(/^\/i\/([^/]+)\/?$/i);
  if (!path) return;

  history.replaceState(history.state, '', '/' + location.search + location.hash);
  connecting = true;
  const savedChoice = currentChoice;

  const message = document.createElement('p');
  message.className = 'sample inject-status';
  message.setAttribute('role', 'status');
  message.textContent = 'Connecting to Inject…';
  document.querySelector('.overview').after(message);

  try {
    const id = decodeURIComponent(path[1]);
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) throw new Error('Invalid Inject ID.');
    await injectRequest(id, savedChoice?.title);
    injectId = id;
    writeSession(injectKey, id);
    message.textContent = 'Inject connected.';
    setTimeout(() => message.remove(), 2500);
  } catch {
    message.textContent = 'Could not connect to Inject. Check the short ID and try again.';
  } finally {
    connecting = false;
    if (currentChoice !== savedChoice) sendChoice(currentChoice);
  }
}

connectFromPath();
