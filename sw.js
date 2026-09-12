/* Keep this version in sync with APP_VERSION in js/90-boot.js. */
const CACHE = "drumbeat-2.0.0";
const SHELL = [
  "./",
  "./index.html",
  "./v2.css",
  "./manifest.webmanifest",
  "./js/10-pure.js",
  "./js/20-audio.js",
  "./js/30-render.js",
  "./js/40-modes.js",
  "./js/50-ui.js",
  "./js/60-io.js",
  "./js/90-boot.js",
  "./assets/img/kit-topview-1000.webp",
  "./assets/img/kit-topview-1448.webp",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  "./assets/icons/icon-512-maskable.png"
];

self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys().then(keys => Promise.all(
      keys.filter(key => key !== CACHE).map(key => caches.delete(key))
    ))
  );
  self.clients.claim();
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if(request.method !== "GET") return;
  const url = new URL(request.url);

  if(request.mode === "navigate"){
    event.respondWith(
      fetch(request).then(response => {
        const copy = response.clone();
        caches.open(CACHE).then(cache => cache.put("./index.html", copy));
        return response;
      }).catch(() => caches.match("./index.html"))
    );
  }else if(url.origin === location.origin){
    event.respondWith(
      caches.match(request).then(hit => hit || fetch(request).then(response => {
        if(response.ok){
          const copy = response.clone();
          caches.open(CACHE).then(cache => cache.put(request, copy));
        }
        return response;
      }))
    );
  }else if(url.hostname === "cdn.jsdelivr.net"){
    event.respondWith(
      fetch(request).then(response => {
        const copy = response.clone();
        caches.open(CACHE).then(cache => cache.put(request, copy));
        return response;
      }).catch(() => caches.match(request))
    );
  }
});
