/* sw.js — 页面文件离线可用；data/contests.json 走网络优先，断网才用缓存。
   改了任何页面文件就把 VERSION 加一（数据文件不用）。
*/

const VERSION = "zhengwen-v3";
const ASSETS = ["./", "index.html", "app.css", "app.js", "manifest.webmanifest",
                "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png"];
const DATA = "data/contests.json";

self.addEventListener("install", e => {
  e.waitUntil(
    caches.open(VERSION)
      .then(c => Promise.all(ASSETS.map(u =>
        fetch(u, { cache: "reload" }).then(r => { if (!r.ok) throw new Error(u); return c.put(u, r); })
      )))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith("zhengwen-") && k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  if (url.pathname.endsWith("/" + DATA)) {
    e.respondWith(
      fetch(req, { cache: "no-cache" })
        .then(r => { const copy = r.clone(); caches.open(VERSION).then(c => c.put(DATA, copy)); return r; })
        .catch(() => caches.match(DATA))
    );
    return;
  }

  if (req.mode === "navigate") {
    e.respondWith(fetch(req).catch(() => caches.match("index.html")));
    return;
  }
  e.respondWith(caches.match(req, { ignoreSearch: true }).then(r => r || fetch(req)));
});
