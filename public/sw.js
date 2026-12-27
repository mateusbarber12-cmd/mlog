// Notificações da Mlog. Não guarda páginas nem dados no aparelho.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => {
  let d = {};
  try { d = e.data.json(); } catch { /* aviso sem texto */ }
  e.waitUntil(self.registration.showNotification(d.title || "Novidade na Mlog", { body: d.body || "", icon: "/app-192.png", badge: "/badge-96.png", tag: d.tag, lang: "pt-BR", data: { path: d.path } }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const path = String(e.notification.data?.path || "/conta"), url = new URL(path.startsWith("/conta") ? path : "/conta", self.location.origin).href;
  e.waitUntil((async () => {
    const open = (await self.clients.matchAll({ type: "window", includeUncontrolled: true })).find((c) => new URL(c.url).pathname.startsWith("/conta"));
    if (open) { try { await open.focus(); await open.navigate(url); return; } catch { /* abre outra janela */ } }
    await self.clients.openWindow(url);
  })());
});
