import { registry } from '../../../frontend/src/plugin-registry';
import type { AddressSuggestion, ContactGroupSuggestion } from '../../../frontend/src/components/alps-address-input';
import { parseWrittenAddress } from '../../../frontend/src/utils/address-display';
import { contactsService, isAddressBookUnavailable } from './contacts-service';

registry.registerSettingsTab({
    id: 'carddav',
    pluginId: 'carddav',
    labelKey: 'navigation.contacts',
    icon: 'users',
    component: 'alps-carddav-settings',
    load: () => import('../../../frontend/src/components/dav-connection-settings'),
});

registry.registerRoute({
    path: '/contacts/*',
    component: 'contacts-page',
    // As caldav: the tab was gated, the route was not.
    pluginId: 'carddav',
    load: () => import('./contacts-page'),
});

registry.registerNavTab({
    id: 'contacts',
    pluginId: 'carddav',
    labelKey: 'navigation.contacts',
    icon: 'users',
    order: 10
});

registry.registerHook('composer:send', async ({ recipients }: { recipients: string[] }) => {
    if (!recipients || !Array.isArray(recipients)) return;
    
    for (const addr of recipients) {
        // Read as the pill reads it: a quoted name has a quote or backslash in
        // it escaped, and stripping only the outer quotes saved the escapes
        // into the contact's name.
        const { name, email } = parseWrittenAddress(addr);

        try {
            await contactsService.createContact({
                name: name,
                email: email
            });
        } catch (e) {
            if (isAddressBookUnavailable(e)) return;
            console.error('Failed to auto-save contact', e);
        }
    }
}, 'carddav');

registry.registerHook('composer:suggest', async ({ query, contactGroups }: { query: string; contactGroups?: boolean }) => {
    try {
        const result = await contactsService.fetchContacts(query);
        const contactsList = result.contacts || [];
        const suggestions: (AddressSuggestion | ContactGroupSuggestion)[] = [];
        const seen = new Set<string>();

        for (const c of contactsList) {
            if (contactGroups && c.group) continue;
            const name = c.name || '';
            const emails: Array<{ value: string; type?: string }> = (c.emails && c.emails.length > 0)
                ? c.emails
                : (c.email ? [{ value: c.email }] : []);

            for (const em of emails) {
                const addr = em.value?.trim();
                if (addr && !seen.has(addr.toLowerCase())) {
                    seen.add(addr.toLowerCase());
                    suggestions.push({
                        name,
                        address: addr
                    });
                }
            }
        }
        if (contactGroups && contactsList.some((contact: { group?: boolean }) => contact.group)) {
            try {
                suggestions.push(...await contactsService.fetchContactGroups(query));
            } catch {
                // Contacts and typed addresses remain usable if group expansion is unavailable.
            }
        }
        return suggestions;
    } catch (e) {
        if (!isAddressBookUnavailable(e)) console.error('Failed to fetch contact suggestions', e);
        return [];
    }
}, 'carddav');
