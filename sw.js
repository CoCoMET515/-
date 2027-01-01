/* 오프라인 지원.
   온라인이면 항상 서버의 최신 파일을 쓰고, 연결이 안 되면 기기에 저장해 둔 파일을 씁니다.
   단어장·오답노트 데이터는 localStorage에 있으며 여기서 건드리지 않습니다. */
const CACHE = "eng-app-v36.1";
const FILES = [
  "./", "index.html", "vocab.html", "lc.html", "manifest.webmanifest",
  "css/theme.css", "css/app.css", "css/tailwind.css", "css/shell.css", "css/vocab.css", "css/lc.css",
  "js/translate.js", "js/core.js", "js/omr.js", "js/pdf.js", "js/translate-ui.js", "js/cloud-files.js", "js/cloud.js", "js/shell.js",
  "js/vocab.js", "js/lc.js",
  "vendor/pdfjs/pdf.min.js", "vendor/pdfjs/pdf.worker.min.js",
  "icon.svg", "icon-192.png"
];
self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "no-cache" }))))
    .then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith("eng-app-") && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || !url.href.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    /* 용량이 큰 PDF 뷰어는 바뀌지 않으므로 저장된 것을 먼저 씁니다. */
    if (url.pathname.includes("/vendor/")) {
      const hit = await cache.match(e.request, { ignoreSearch: true });
      if (hit) return hit;
    }
    try {
      const res = await fetch(url.href, { cache: "no-cache" });
      if (res.ok) e.waitUntil(cache.put(url.origin + url.pathname, res.clone()));
      return res;
    } catch (err) {
      const hit = await cache.match(e.request, { ignoreSearch: true });
      if (hit) return hit;
      throw err;
    }
  })());
});
