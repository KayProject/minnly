// Take over straight away, so the first visit can subscribe without a reload.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

// Shows a Minnly gift update and opens the app when it is tapped.
self.addEventListener("push", (event) => {
  let m = {};
  try { m = event.data ? event.data.json() : {}; } catch (e) { m = {}; }
  event.waitUntil(self.registration.showNotification(m.title || "Minnly", {
    body: m.body || "Open Minnly to see your gifts.",
    icon: "/apple-icon.png",
    tag: m.tag || "minnly",
    data: { url: m.url || "/app" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || "/app", self.location.origin).href;
  event.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of open) if (c.url === url && "focus" in c) return c.focus();
    return self.clients.openWindow(url);
  })());
});
