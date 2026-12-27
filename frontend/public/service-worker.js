/* Service Worker for Service Centre PWA
 *
 * Strategy:
 * - App shell (index.html, JS, CSS, manifest, icons): CacheFirst — works offline
 * - API calls (/api/*): NetworkFirst — falls back to cache when offline
 * - Other assets: CacheFirst
 *
 * The list of precached assets is injected at build time by `precacheManifest`.
 */

const CACHE_NAME = "service-centre-v1";
const API_CACHE_NAME = "service-centre-api-v1";
const OFFLINE_URL = "/";

const PRECACHE_URLS = ["/", "/index.html", "/manifest.json", "/icon-192.svg", "/icon-512.svg"];

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS))
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((names) => {
      return Promise.all(
        names.filter((name) => name !== CACHE_NAME && name !== API_CACHE_NAME).map((name) => caches.delete(name))
      );
    }).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);

  // Navigation requests -> app shell (CacheFirst with network refresh)
  if (request.mode === "navigate") {
    event.respondWith(
      caches.match(OFFLINE_URL).then((cached) => {
        return cached || fetch(request);
      })
    );
    return;
  }

  // API requests -> NetworkFirst, fall back to cache
  if (url.pathname.startsWith("/api/")) {
    event.respondWith(
      fetch(request).then((response) => {
        // Clone and cache successful GET responses
        if (response.ok && request.method === "GET") {
          const clone = response.clone();
          caches.open(API_CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      }).catch(() => {
        return caches.match(request);
      })
    );
    return;
  }

  // Static assets -> CacheFirst
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return response;
      });
    })
  );
});
