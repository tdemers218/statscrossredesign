const choiceKey = 'statscross-choice';
const injectKey = 'statscross-inject-id';
const deliveredKey = 'statscross-inject-delivered';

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
let queuedChoice;
let deliveryState;
let deliveryFailure;
const deliveryMessages = {
  'default-missing': 'Default Inject ID is missing',
  'id-not-found': 'Inject ID could not be found',
  invalid: 'Inject rejected the ID or title',
  lookup: 'Inject lookup unavailable',
  destination: 'Inject destination unavailable',
  network: 'Could not reach the Inject relay'
};

async function injectRequest(id, value, keepalive = true) {
  const response = await fetch('/api/inject', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, value }),
    keepalive
  });
  if (!response.ok) {
    const error = new Error('Inject request failed.');
    const info = await response.json().catch(() => ({}));
    error.deliveryCode = info?.code;
    error.retryable = (response.status >= 500 || response.status === 429) && error.deliveryCode !== 'default-missing';
    throw error;
  }
}

function choiceFingerprint(choice) {
  return JSON.stringify(choice);
}

function markDelivered(choice) {
  if (!choice || choice !== currentChoice) return;
  const fingerprint = choiceFingerprint(choice);
  const storedChoice = readSession(choiceKey);
  if (storedChoice === null || storedChoice === fingerprint) writeSession(deliveredKey, fingerprint);
  deliveryState = 'sent';
}

function sendChoice(choice) {
  if (connecting || !choice?.title || queuedChoice === choice ||
      readSession(deliveredKey) === choiceFingerprint(choice)) return;
  queuedChoice = choice;
  deliveryState = 'pending';
  deliveryFailure = undefined;
  delivery = delivery.then(async () => {
    if (choice !== currentChoice || connecting) return;
    const id = injectId ?? undefined;
    try {
      try {
        await injectRequest(id, choice.title);
      } catch (error) {
        if (error.retryable === false) throw error;
        await new Promise(resolve => setTimeout(resolve, 900));
        if (choice !== currentChoice || connecting) return;
        await injectRequest(id, choice.title, false);
      }
      markDelivered(choice);
    } catch (error) {
      if (choice === currentChoice) {
        deliveryState = 'failed';
        deliveryFailure = error.deliveryCode ?? (error instanceof TypeError ? 'network' : undefined);
      }
    }
  }).finally(() => {
    if (queuedChoice === choice) queuedChoice = undefined;
  });
}

function saveStatsCrossChoice(choice) {
  currentChoice = { ...choice, savedAt: Date.now() };
  writeSession(choiceKey, choiceFingerprint(currentChoice));
  sendChoice(currentChoice);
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
    title.className = 'selection-peek-title';
    title.textContent = currentChoice.title;
    peek.append(title);
    if (currentChoice.detail) {
      const detail = document.createElement('small');
      detail.className = 'selection-peek-detail';
      detail.textContent = currentChoice.detail;
      peek.append(detail);
    }

    const deliveryNote = document.createElement('small');
    deliveryNote.className = 'selection-peek-delivery';
    const sent = deliveryState === 'sent' || readSession(deliveredKey) === choiceFingerprint(currentChoice);
    deliveryNote.dataset.state = sent ? 'sent' : deliveryState === 'failed' ? 'failed' : 'pending';
    deliveryNote.textContent = sent ? 'Sent to Inject' :
      deliveryState === 'failed' ? (deliveryMessages[deliveryFailure] ?? 'Inject delivery failed') : 'Inject delivery pending';
    peek.append(deliveryNote);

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
  if (!path) {
    sendChoice(currentChoice);
    return;
  }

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
    markDelivered(savedChoice);
    message.textContent = 'Inject connected.';
    setTimeout(() => message.remove(), 2500);
  } catch {
    message.textContent = 'Could not connect to Inject. Check the short ID and try again.';
  } finally {
    connecting = false;
    sendChoice(currentChoice);
  }
}

connectFromPath();
window.addEventListener('online', () => sendChoice(currentChoice));
window.addEventListener('pageshow', event => {
  if (event.persisted) {
    try {
      currentChoice = JSON.parse(readSession(choiceKey));
      deliveryState = undefined;
    } catch {
      return;
    }
    sendChoice(currentChoice);
  }
});
