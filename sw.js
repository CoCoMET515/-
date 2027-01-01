/* v36에서 설치된 오프라인 저장본을 지우고 스스로 해제합니다. 단어장 데이터(localStorage)는 건드리지 않습니다. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k.startsWith("eng-app-")).map((k) => caches.delete(k))))
    .then(() => self.registration.unregister()));
});
