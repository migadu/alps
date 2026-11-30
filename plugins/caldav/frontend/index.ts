import { html } from 'lit';
import { registry } from '../../../frontend/src/plugin-registry';
// The pages load when first shown (see Route.load). The banner stays static:
// the mail reader shows it.
import './calendar-invitation-banner';
import { hasCalendarPart } from './invitation-service';

registry.registerSettingsTab({
    id: 'caldav',
    pluginId: 'caldav',
    labelKey: 'navigation.calendar',
    icon: 'calendar',
    component: 'alps-caldav-settings',
    load: () => import('../../../frontend/src/components/dav-connection-settings'),
});

registry.registerRoute({
    path: '/calendar/*',
    component: 'calendar-page',
    // Without this the nav tab vanished when caldav was disabled but
    // `#/calendar/...` still resolved to the page behind it.
    pluginId: 'caldav',
    load: () => import('./calendar-page'),
});

registry.registerRoute({
    path: '/calendar/invitations',
    component: 'calendar-invitations-page',
    pluginId: 'caldav',
    load: () => import('./calendar-invitations-page'),
});

registry.registerNavTab({
    id: 'calendar',
    pluginId: 'caldav',
    labelKey: 'navigation.calendar',
    icon: 'calendar',
    order: 20
});

// Tasks are the VTODOs in the same calendars, so they belong to this plugin:
// with caldav disabled there is nothing to list them from.
registry.registerRoute({
    path: '/tasks/*',
    component: 'tasks-page',
    pluginId: 'caldav',
    load: () => import('./tasks-page'),
});

registry.registerNavTab({
    id: 'tasks',
    pluginId: 'caldav',
    labelKey: 'navigation.tasks',
    icon: 'checkCircle',
    order: 30
});

// An invitation in a message is shown above it, with its answers. The banner
// asks the server what the message's calendar part is; the structure check
// only keeps it from asking about every message.
registry.registerHook('reader:content', (payload: any) => {
    const message = payload?.message;
    if (!message || !hasCalendarPart(message.BodyStructure)) return;
    const mailbox = payload.mailbox || message.Mailbox;
    if (!mailbox || message.UID === undefined) return;
    payload.banners = payload.banners || [];
    payload.banners.push(html`<calendar-invitation-banner .mailbox=${mailbox} .uid=${String(message.UID)}></calendar-invitation-banner>`);
}, 'caldav');
