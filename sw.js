/* 자비스 PWA 서비스 워커 — 오프라인 기본 쉘만 캐시하고, 외부 API·동기화 요청은 캐시하지 않습니다. */
const CACHE_NAME = 'jarvis-chan-shell-v2';
const SHELL = ['./', './index.html', './manifest.json', './icon.svg'];

function scopePath_() {
  try { return new URL(self.registration.scope).pathname; } catch (_) { return '/'; }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (_) { return; }
  // 같은 출처(자비스 페이지 자체)만 다룬다. Open-Meteo·Apps Script·GitHub API 등은 그대로 네트워크로 보낸다.
  if (url.origin !== self.location.origin) return;

  const scope = scopePath_();
  const isAppPage = url.pathname === scope || url.pathname === scope + 'index.html' || url.pathname === scope + 'sw.js';

  if (req.mode === 'navigate') {
    // 자비스 앱 페이지가 아닌 같은 출처 탐색은 캐시하지 않고 그대로 둔다.
    if (!isAppPage) return;
    // 페이지는 네트워크 우선(최신 버전 유지), 오프라인일 때만 캐시 사용
    event.respondWith(
      fetch(req)
        .then((res) => {
          try {
            if (res && res.ok) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy)).catch(() => {});
            }
          } catch (_) {}
          return res;
        })
        .catch(() => caches.match('./index.html').then((hit) => hit || caches.match('./')))
    );
    return;
  }

  // 정적 파일(아이콘·매니페스트 등)은 캐시 우선
  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        try {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
        } catch (_) {}
        return res;
      });
    })
  );
});
