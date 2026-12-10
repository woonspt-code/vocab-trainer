"use strict";

// Bump the version whenever any cached file changes.
const CACHE_PREFIX = "vocab-ipad-";
const CACHE_NAME = CACHE_PREFIX + "v7";
const ASSETS = [
  "./", "./toefl",
  "./styles/tokens.css", "./styles/base.css", "./styles/tablet.css", "./styles/mobile.css",
  "./vocab-core.js", "./app.js", "./toefl-app.js", "./core-words.js", "./toefl-random-words.js",
  "./mobile.js", "./pwa.js", "./manifest.webmanifest", "./icons/icon-180.png",
  "./icons/icon-192.png", "./icons/icon-512.png"
];
const URLS = ASSETS.map(path => new URL(path, self.registration.scope).href);

let repairPromise = null;

async function ensureCacheComplete(cache) {
  const files = await Promise.all(URLS.map(url => cache.match(url)));
  if (files.every(Boolean)) {
    return true;
  }
  if (!repairPromise) {
    repairPromise = (async () => {
      try {
        await cache.addAll(URLS.map(url => new Request(url, { cache: "reload", redirect: "error" })));
        return true;
      } catch (error) {
        return false;
      } finally {
        repairPromise = null;
      }
    })();
  }
  return repairPromise;
}

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      // A rejected download leaves the currently active version in place.
      await cache.addAll(URLS.map(url => new Request(url, { cache: "reload", redirect: "error" })));
    } catch (error) {
      await caches.delete(CACHE_NAME);
      throw error;
    }
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  url.search = "";
  // Keep existing home-screen icons and bookmarks within the offline cache.
  if (url.href === new URL("index.html", self.registration.scope).href) {
    url.pathname = new URL(self.registration.scope).pathname;
  } else if (url.href === new URL("toefl.html", self.registration.scope).href) {
    url.pathname = new URL("toefl", self.registration.scope).pathname;
  }
  if (!URLS.includes(url.href)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(url.href);
    return cached || fetch(event.request);
  })());
});

self.addEventListener("message", event => {
  if (event.data !== "OFFLINE_STATUS" || !event.ports[0]) return;
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    const ready = await ensureCacheComplete(cache);
    event.ports[0].postMessage({ ready: ready, version: CACHE_NAME });
  })());
});
