import { html } from 'lit';
import { registry } from '../../../frontend/src/plugin-registry';
import { handleAttachedKeys, handlePresend, handleReaderContent } from './gpg-crypto.ts';
import { handleDraft, handlePresave, isUnlocking, toggleLock } from './gpg-drafts.ts';
import './gpg-key-notice.ts';

// Register Settings Tab
registry.registerSettingsTab({
    id: 'gpg',
    labelKey: 'settings.gpg',
    icon: 'key',
    component: 'alps-gpg-settings',
    load: () => import('./gpg-settings.ts'),
});

// Register Composer Toggle Button
registry.registerHook('composer:toolbar', (payload: any) => {
    const instance = payload.instance;
    const composer = payload.composer;
    const isEncrypted = instance.encryptGpg || false;
    
    return html`
        <alps-icon-btn 
            title="${composer.i18nStore?.t('gpg.toggleEncryption')}" 
            icon="lock"
            ?active=${isEncrypted}
            .pressed=${isEncrypted}
            ?disabled=${isUnlocking(instance.id)}
            @click=${() => toggleLock(composer, instance.id)}>
        </alps-icon-btn>
    `;
}, 'gpg');

// Register Crypto Hooks
registry.registerHook('composer:presave', handlePresave, 'gpg');
registry.registerHook('composer:presend', handlePresend, 'gpg');
registry.registerHook('reader:draft', handleDraft, 'gpg');
registry.registerHook('reader:content', handleReaderContent, 'gpg');
registry.registerHook('reader:content', handleAttachedKeys, 'gpg');
