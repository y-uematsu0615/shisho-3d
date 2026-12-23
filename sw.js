// Offline support. Shell (index, icons, thumbnails) is precached; each model HTML is cached when opened
// or when 「全モデルをオフライン保存」 is pressed. Models: cache first, refreshed in the background.
const VER = 'shisho-0d582319d784';
const SHELL = ["./", "index.html", "lock.js", "open.html", "admin.html", "manifest.webmanifest", "icon-180.png", "icon-512.png"];
const LISTS = ["models.json", "locked.json"];   // which models are public / private: always asked from the network first
const name = p => p.slice(p.lastIndexOf('/') + 1);
// drop saved copies of models that are no longer public (models.json) or no longer private (locked.json)
async function purge(cache, which, list) {
  const keep = new Set(which === 'models.json' ? list.sections.flatMap(x => x.models.map(m => m.f)) : list.files);
  for (const req of await cache.keys()) {
    const p = new URL(req.url).pathname, n = name(p);
    if (which === 'models.json') {
      if (/\/thumbs\//.test(p) ? !keep.has(n.replace(/\.jpg$/, '.html')) : /\.html$/.test(n) && !SHELL.includes(n) && !keep.has(n)) await cache.delete(req);
    } else if (/\.enc$/.test(n) && !keep.has(n.replace(/\.enc$/, '.html'))) await cache.delete(req);
  }
}
async function loadList(cache, key) {
  const r = await fetch(key, { cache: 'no-cache' });
  if (r.ok) { await cache.put(key, r.clone()); await purge(cache, name(key), await r.clone().json()).catch(() => {}); }
  return r;
}
self.addEventListener('install', e => {
  e.waitUntil((async () => {
    const c = await caches.open(VER);
    await c.addAll(SHELL.concat(LISTS));
    const m = await (await c.match('models.json')).json();
    await Promise.allSettled(m.sections.flatMap(x => x.models).map(x => c.add('thumbs/' + x.f.replace(/\.html$/, '.jpg'))));
    self.skipWaiting();
  })());
});
self.addEventListener('activate', e => {
  // carry saved models over from the previous version, then refresh them in the background
  e.waitUntil((async () => {
    const keys = await caches.keys(), cur = await caches.open(VER);
    for (const k of keys) if (k !== VER && k.startsWith('shisho-')) {
      const old = await caches.open(k);
      for (const req of await old.keys()) if (!(await cur.match(req))) { const r = await old.match(req); if (r) await cur.put(req, r); }
      await caches.delete(k);
    }
    for (const l of LISTS) { const r = await cur.match(l); if (r) await purge(cur, l, await r.json()).catch(() => {}); }
    await self.clients.claim();
    for (const req of await cur.keys()) if (/\.html$/.test(new URL(req.url).pathname) && !SHELL.includes(name(new URL(req.url).pathname)))
      fetch(req, { cache: 'reload' }).then(r => r.ok ? cur.put(req, r) : r.status === 404 && cur.delete(req)).catch(() => {});
  })());
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const isIndex = e.request.mode === 'navigate' && (u.pathname.endsWith('/') || u.pathname.endsWith('/index.html'));
  e.respondWith((async () => {
    const cache = await caches.open(VER);
    const key = u.pathname.endsWith('/') ? u.pathname + 'index.html' : u.pathname;
    if (isIndex) { // network first so the list stays current
      try { const r = await fetch(e.request); if (r.ok) cache.put(key, r.clone()); return r; }
      catch (err) { return (await cache.match(key)) || (await cache.match('./')) || Response.error(); }
    }
    if (['admin.html', 'open.html', 'lock.js'].includes(name(key))) { // network first: these must match the current site
      try { const r = await fetch(e.request); if (r.ok) cache.put(key, r.clone()); return r; } catch (err) { return (await cache.match(key)) || Response.error(); }
    }
    if (LISTS.includes(name(key))) {
      try { return await loadList(cache, key); } catch (err) { return (await cache.match(key)) || Response.error(); }
    }
    const hit = await cache.match(key);
    const net = fetch(e.request).then(r => { if (r.ok) cache.put(key, r.clone()); else if (r.status === 404) cache.delete(key); return r; });
    if (hit && e.request.cache !== 'reload') { e.waitUntil(net.catch(() => {})); return hit; }
    return net;
  })());
});
