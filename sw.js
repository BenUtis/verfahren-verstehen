/* Service Worker: speichert alle Dateien für den Offline-Betrieb.
   Diese Datei wird von build_webapp.py erzeugt – Version und Dateiliste nicht von Hand ändern. */
const VERSION = "1f901e1e1d";
const CACHE = "verfahren-" + VERSION;
const FILES = [
  "./",
  "icons/icon-180.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "index.html",
  "manifest.webmanifest"
];
// Falls eine App-Datei noch CDN-Adressen enthält: lokale Kopie ausliefern.
const CDN_MAP = {
  "https://cdn.jsdelivr.net/npm/three@0.147.0/build/three.min.js": "vendor/three.min.js",
  "https://cdn.jsdelivr.net/npm/three@0.147.0/examples/js/controls/OrbitControls.js": "vendor/OrbitControls.js"
};
const FONT_CSS = "https://fonts.googleapis.com/css2";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("verfahren-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

function local(path) {
  const url = new URL(path, self.registration.scope).href;
  return caches.match(url).then((r) => r || fetch(url));
}

function timeout(ms) {
  return new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms));
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = req.url;

  if (CDN_MAP[url]) { event.respondWith(local(CDN_MAP[url])); return; }
  if (url.startsWith(FONT_CSS)) { event.respondWith(local("vendor/fonts/fonts.css")); return; }
  if (new URL(url).origin !== self.location.origin) return;

  const isPage = req.mode === "navigate" || (req.headers.get("accept") || "").includes("text/html");
  if (isPage) {
    // Seiten: zuerst online (damit Änderungen sofort ankommen), sonst aus dem Speicher.
    event.respondWith(
      Promise.race([fetch(req), timeout(4000)])
        .then((res) => {
          if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true })
          .then((r) => r || caches.match(new URL("index.html", self.registration.scope).href)))
    );
    return;
  }
  // Alles andere (three.js, Schriften, Icons): zuerst aus dem Speicher.
  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((r) => r || fetch(req).then((res) => {
      if (res && res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }))
  );
});
