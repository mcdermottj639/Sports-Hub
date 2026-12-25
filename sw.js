// Sports-Hub service worker. Only the app's own files pass through here; ESPN
// and every other server go straight to the network.
//
// 1. App files carry the release number (app.js?v=...) and never change without
//    a new one, so this release's saved copy is used at once, and so are the
//    fonts. They used to come down again on every open: 1.1 MB, and most of the
//    wait on a weak signal.
// 2. Everything else (the page itself and the data files) is asked for first, so
//    a new release still shows on the next open. Its saved copy is the fallback
//    with no signal.
//
// ⚠️ So a changed app file reaches a device only with a new number: APP_VERSION,
// the ?v= in index.html and CACHE below, together (tests/release.test.js).
const CACHE = 'sportshub-v405';
const RELEASE = CACHE.split('-v')[1];
const isFont = (url) => url.pathname.includes('/fonts/');

// For some minutes after a new release a server can still hand out the file from
// the one before. Everything in one publish has the same time, so a file older
// than its page is used, but not saved as this release's copy.
let pageTime = 0;
const published = (res) => Date.parse(res?.headers.get('last-modified')) || 0;
const saveAs = (req, res, page) => !/[?&]v=/.test(req.url) || (page && published(res) >= page - 10000)
  ? req : `${req.url}&unsure`;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(
  // Drop any older sportshub-* caches, then take control of open pages.
  caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => /^sportshub-v\d+$/.test(k) && k !== CACHE)
      .map((k) => takeOver(k).catch(() => {}).then(() => caches.delete(k)))))
    .then(() => self.clients.claim())
));

// The first open of a new release runs under the worker before it, which has
// already saved the new files. Keep those, and the page and data files. Without
// them the second open would download everything again, and one with no signal
// right after an update would show nothing. An app left open updates behind the
// page it is showing, so the files that page uses stay as well.
async function takeOver(name) {
  const [old, now] = await Promise.all([caches.open(name), caches.open(CACHE)]);
  const page = await old.match('./');
  const keep = [`?v=${RELEASE}`, ...(page ? (await page.clone().text()).match(/\?v=\d+/g) || [] : [])];
  for (const req of await old.keys()) {
    const url = new URL(req.url);
    if (isFont(url) || (url.search && !keep.includes(url.search)) || await now.match(req)) continue;
    const res = await old.match(req);
    await now.put(url.search === keep[0] ? saveAs(req, res, published(page)) : req, res);
  }
}

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return; // let ESPN/X/etc. hit the network directly
  e.respondWith(answer(e, url));
});

async function answer(e, url) {
  const req = e.request;
  if (url.searchParams.get('v') === RELEASE || isFont(url)) {
    const saved = await caches.open(CACHE).then((c) => c.match(req)).catch(() => null);
    if (saved) return saved;
  }
  let res;
  try {
    // `no-store` bypasses GitHub's 10-min HTTP cache so we always get the
    // newest deploy when online; the Cache API copy is the offline fallback.
    res = await fetch(req, { cache: 'no-store' });
  } catch (_) {
    return (await caches.match(req)) || (await caches.match(req, { ignoreSearch: true }))
      || caches.match('./', { ignoreSearch: true }); // fall back to the app shell offline
  }
  if (res && res.status === 200 && res.type === 'basic') {
    if (req.mode === 'navigate') pageTime = published(res);
    const key = saveAs(req, res, pageTime), copy = res.clone();
    const kept = caches.open(CACHE).then((c) => c.put(key, copy)).catch((err) => console.warn('[sw] cache put failed', err));
    try { e.waitUntil(kept); } catch (_) {} // it is saved either way
  }
  return res;
}
