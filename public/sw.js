/* Service worker de Arburt: avisos push y pantalla sin conexión. NO guarda páginas ni datos privados. */
const OFFLINE = "/offline";
const CACHE = "arburt-offline-v1";

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add(OFFLINE)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
// Solo las navegaciones sin red muestran la pantalla "sin conexión"; el resto va siempre a la red.
self.addEventListener("fetch", (e) => {
  if (e.request.mode === "navigate") e.respondWith(fetch(e.request).catch(() => caches.match(OFFLINE)));
});

self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch { d = {}; }
  const titulo = typeof d.titulo === "string" && d.titulo ? d.titulo : "Arburt";
  e.waitUntil(self.registration.showNotification(titulo, {
    body: typeof d.cuerpo === "string" ? d.cuerpo : "",
    icon: "/icons/icono-192.png", badge: "/icons/icono-192.png",
    tag: typeof d.tag === "string" ? d.tag : undefined,
    data: { url: typeof d.url === "string" && d.url.startsWith("/") ? d.url : "/notificaciones" },
  }));
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "/notificaciones";
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => {
    for (const c of cs) { if ("focus" in c) { c.navigate(url); return c.focus(); } }
    return self.clients.openWindow(url);
  }));
});
