// Renaissance Commerce service worker.
//
// It does one thing: when a page cannot be loaded because the phone is offline, it shows a small
// "You are offline" page instead of the browser's error. It never stores or serves the app's own
// pages or data, so nothing private is kept on the device and nobody is ever shown stale numbers.
const CACHE = "rc-offline-v1";
const OFFLINE = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll([OFFLINE, "/icons/icon-192.png"])).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.mode === "navigate") {
    event.respondWith(fetch(req).catch(() => caches.match(OFFLINE)));
    return;
  }
  // The offline page's own icon, when there is no network to fetch it.
  if (new URL(req.url).pathname === "/icons/icon-192.png") {
    event.respondWith(fetch(req).catch(() => caches.match(req)));
  }
});
