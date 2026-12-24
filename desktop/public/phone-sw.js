// The phone app's own files, kept on the phone by keepPages() in src/phone/open.tsx: its icon opens it even while the Mac is away.
// Only those files. Nothing the Mac answers (/api) passes through here or is kept.
const SLOW_MS = 1500

self.addEventListener("install", () => self.skipWaiting())
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()))

/** The Mac's own page when it comes soon enough, else the kept one. */
async function page(request) {
  const kept = await caches.match("/")
  const fresh = fetch(request)
  if (!kept) return fresh
  const answered = fresh.then((response) => (response.ok ? response : kept), () => kept)
  return Promise.race([answered, new Promise((done) => setTimeout(() => done(kept), SLOW_MS))])
}

self.addEventListener("fetch", (event) => {
  const { request } = event
  if (request.mode === "navigate") event.respondWith(page(request))
  else if (new URL(request.url).pathname.startsWith("/assets/")) event.respondWith(caches.match(request).then((kept) => kept ?? fetch(request)))
})
