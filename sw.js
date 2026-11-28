const CACHE_PREFIX = "zeno-app-";
const CACHE_NAME = CACHE_PREFIX + "v6";
const shell = new URL("./index.html", self.registration.scope).href;
const files = [
  "./index.html", "./style.css", "./app.js", "./brain.js", "./manifest.webmanifest",
  "./assets/zeno.png", "./assets/favicon.png", "./assets/brain.png",
  "./assets/brain-mesh.bin", "./assets/brain-normal.jpg",
  "./assets/pwa/icon-192.png", "./assets/pwa/icon-512.png",
  "./assets/pwa/icon-maskable-512.png", "./assets/pwa/apple-touch-icon.png",
].map(path => new URL(path, self.registration.scope).href);
const staticFiles = new Set(files);
const home = new URL("./", self.registration.scope).href;
const matchesFileType = (response, url) => {
  const type = response.headers.get("Content-Type") || "";
  return url === shell ? type.includes("text/html") : !type.includes("text/html");
};

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll(files.map(url => new Request(url, { cache: "reload" })));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const existing = await caches.keys();
    await Promise.all(existing.filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const { request } = event;
  if (request.method !== "GET" || request.headers.has("Range")) return;
  const url = new URL(request.url);
  url.search = "";
  const navigation = request.mode === "navigate" && (url.href === home || url.href === shell);
  if (!navigation && !staticFiles.has(url.href)) return;

  const key = navigation ? shell : url.href;
  const network = fetch(request).then(response => ({
    response,
    copy: response.ok && matchesFileType(response, key) ? response.clone() : null,
  }));
  const cache = caches.open(CACHE_NAME);
  event.waitUntil(Promise.all([network, cache]).then(([{ copy }, store]) => {
    if (copy) return store.put(key, copy);
  }).catch(() => {}));
  event.respondWith(network.then(({ response }) => response,
    async () => (await (await cache).match(key)) || Response.error()));

});
