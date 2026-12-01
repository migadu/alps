// Each account and VAPID key has its own registration. The worker does not
// control the application or fetch account data.
const title = new URL(self.location.href).searchParams.get('title');

self.addEventListener('push', event => {
    if (!event.data) return;
    const payload = event.data.text();
    if (!payload || payload.length > 65536) return;
    event.waitUntil(Promise.all([
        self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clients => {
            for (const client of clients) {
                client.postMessage({ type: 'alps-calendar-push', scope: self.registration.scope, payload });
            }
        }),
        title ? self.registration.showNotification(title, { tag: self.registration.scope }) : undefined,
    ]));
});

self.addEventListener('pushsubscriptionchange', event => {
    event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clients => {
        for (const client of clients) {
            client.postMessage({ type: 'alps-calendar-push-renew', scope: self.registration.scope });
        }
    }));
});
