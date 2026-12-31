// No application requests, signed URLs, video or records enter Cache Storage.
// The offline page is part of the worker itself. Normal navigations are network-only.
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.mode !== "navigate" || request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith("/api/"))
    return;
  event.respondWith(
    fetch(request).catch(
      () =>
        new Response(
          `<!doctype html>
  <html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>StrideGuard offline</title><style>body{background:#07121f;color:white;font:1.2rem/1.6 system-ui;margin:10vw}a{color:#89e3ce}</style>
  <main><h1>StrideGuard is offline</h1><p>Reconnect to sign in, pair a camera or open records. Check your session before repeating any assessment.</p>
  <a href="/">Retry StrideGuard</a></main></html>`,
          {
            status: 503,
            headers: {
              "content-type": "text/html;charset=utf-8",
              "cache-control": "no-store",
              "content-security-policy":
                "default-src 'none'; style-src 'unsafe-inline'",
            },
          },
        ),
    ),
  );
});
