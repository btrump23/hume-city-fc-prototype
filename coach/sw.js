/* Hume City FC Coach — service worker (network-first, offline fallback only). Scope: coach/ */
var VERSION = "v4";
var CACHE = "hcfc-coach-" + VERSION;
var PRECACHE = ["./", "./index.html", "./manifest.webmanifest", "./icons/icon-192.png", "./icons/icon-512.png", "./icons/apple-touch-icon.png"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(PRECACHE.map(function (u) { return c.add(new Request(u, { cache: "reload" })).catch(function () {}); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf("hcfc-coach-") === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function cacheKey(req) {
  // ignore ?v= cache-busting query strings so every variant maps to the same cached page
  var u = new URL(req.url);
  if (req.mode === "navigate") { u.search = ""; }
  return u.href;
}

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf(new URL(self.registration.scope).pathname) !== 0) return;
  e.respondWith(
    fetch(req, { cache: "no-cache" }).then(function (res) {
      if (res && res.ok && res.type === "basic") {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(cacheKey(req), copy); }).catch(function () {});
      }
      return res;
    }).catch(function () {
      return caches.open(CACHE).then(function (c) {
        return c.match(cacheKey(req)).then(function (hit) {
          if (hit) return hit;
          if (req.mode === "navigate") return c.match("./index.html").then(function (h) { return h || c.match("./"); });
          return Response.error();
        });
      });
    })
  );
});
