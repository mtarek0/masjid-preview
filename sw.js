/* sw.js — يخزّن هيكل التطبيق فقط، ولا يلمس أي طلب لـ Supabase */
const CACHE = 'masjid-shell-v1';
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
  './icons/apple-touch-icon.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    await Promise.all(SHELL.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => { })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

function isSupabase(url) {
  try {
    const h = new URL(url).hostname;
    return h === 'supabase.co' || h.endsWith('.supabase.co') || h.endsWith('.supabase.in');
  } catch (e) { return false; }
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  // بيانات المحاسبة لا تُخزَّن أبدًا: أي طلب لقاعدة البيانات يروح للشبكة مباشرة
  if (isSupabase(req.url)) return;

  const sameOrigin = new URL(req.url).origin === self.location.origin;
  if (!sameOrigin) return;

  // صفحات التنقل: الشبكة أولًا، وعند انقطاعها نعرض نسخة التطبيق المخزّنة
  if (req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const fresh = await fetch(req);
        const c = await caches.open(CACHE);
        c.put('./index.html', fresh.clone()).catch(() => { });
        return fresh;
      } catch (err) {
        const c = await caches.open(CACHE);
        return (await c.match('./index.html')) || (await c.match('./')) || Response.error();
      }
    })());
    return;
  }

  // بقية ملفات التطبيق: المخزّن أولًا مع تحديث في الخلفية
  e.respondWith((async () => {
    const c = await caches.open(CACHE);
    const hit = await c.match(req);
    if (hit) {
      fetch(req).then((r) => { if (r && r.ok) c.put(req, r.clone()).catch(() => { }); }).catch(() => { });
      return hit;
    }
    try {
      const r = await fetch(req);
      if (r && r.ok) c.put(req, r.clone()).catch(() => { });
      return r;
    } catch (err) {
      return Response.error();
    }
  })());
});
