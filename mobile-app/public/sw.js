// H.İ.V Halısaha - Progressive Web App Service Worker
const CACHE_NAME = 'hiv-halisaha-pwa-v3';
const PRECACHE_URLS = [
  '/',
  '/manifest.json',
  '/icons/icon-192x192.png',
  '/icons/icon-512x512.png',
  '/icons/apple-touch-icon.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(PRECACHE_URLS).catch(() => {});
    }).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => {
      return Promise.all(
        keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET' || !event.request.url.startsWith('http')) {
    return;
  }

  const url = new URL(event.request.url);

  // Only handle same-origin requests so external CORS API/CDN responses do not bloat cache
  if (url.origin !== self.location.origin) {
    return;
  }

  // Bypass Web Admin, Privacy Policy and Delete Account routes
  if (
    url.pathname.startsWith('/admin') ||
    url.pathname.startsWith('/privacy') ||
    url.pathname.startsWith('/delete-account')
  ) {
    return;
  }

  // Bypass Firestore and Firebase APIs
  if (
    url.hostname.includes('firestore.googleapis.com') ||
    url.hostname.includes('firebase') ||
    url.hostname.includes('identitytoolkit')
  ) {
    return;
  }

  // Network-first strategy (ensures fresh _expo/static/ chunks and eliminates ChunkLoadError)
  event.respondWith(
    fetch(event.request)
      .then((networkResponse) => {
        if (
          networkResponse &&
          networkResponse.status === 200 &&
          (networkResponse.type === 'basic' || networkResponse.type === 'cors')
        ) {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(event.request, responseClone).catch(() => {});
          });
        }
        return networkResponse;
      })
      .catch(async () => {
        const cached = await caches.match(event.request);
        if (cached) return cached;
        if (event.request.mode === 'navigate') {
          const indexCached = await caches.match('/');
          if (indexCached) return indexCached;
        }
        return new Response('Offline — Please check your connection / Çevrimdışı — Bağlantınızı kontrol edin', { status: 503, statusText: 'Offline' });
      })
  );
});
