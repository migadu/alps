import { LitElement, css, html, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { consume } from '@lit/context';
import { ifDefined } from 'lit/directives/if-defined.js';
import { i18nContext, I18nStore } from '../../../frontend/src/store/i18n-store';
import { modalButtonStyles } from '../../../frontend/src/components/ui-modal';
import { isolatedSentence } from '../../../frontend/src/utils/bidi';
import { motionStyles } from '../../../frontend/src/utils/motion';
import type { CalendarData, CalendarImportCounts, CalendarImportProgress, CalendarImportResult } from './calendar-service';

export function renderImportProgress(i18n: I18nStore | undefined, progress?: CalendarImportProgress) {
    return progress
        ? html`${i18n?.t('calendar.import.processing')} <bdi>${progress.processed} / ${progress.total}</bdi>`
        : i18n?.t('calendar.import.preparing');
}

export function renderImportCounts(i18n: I18nStore | undefined, counts: CalendarImportCounts) {
    return html`
        ${i18n?.t('calendar.import.count', { count: counts.imported })}
        · ${i18n?.t('calendar.import.skippedLabel')} <bdi>${counts.skipped}</bdi>
        · ${i18n?.t('calendar.import.failedLabel')} <bdi>${counts.failed}</bdi>
    `;
}

@customElement('calendar-import-modal')
export class CalendarImportModal extends LitElement {
    @consume({ context: i18nContext }) i18nStore?: I18nStore;
    @property({ attribute: false }) calendar!: CalendarData;
    @property({ type: Boolean }) importing = false;
    @property({ attribute: false }) progress?: CalendarImportProgress;
    @property({ attribute: false }) result?: CalendarImportResult;
    @property({ attribute: false }) errorKey = '';
    @state() private file?: File;

    static styles = [motionStyles, modalButtonStyles, css`
        .destination {
            margin: 0 0 16px;
            overflow-wrap: anywhere;
        }

        label {
            display: block;
            margin-block-end: 6px;
            font-weight: 500;
        }

        input {
            max-inline-size: 100%;
            color: inherit;
            font: inherit;
        }

        progress {
            inline-size: 100%;
            accent-color: var(--accent-color);
        }

        .error {
            color: var(--error, #ef4444);
        }

        .error:empty {
            margin: 0;
        }

        .issues {
            padding-inline-start: 1.25em;
            overflow-wrap: anywhere;
        }

        .issues li + li {
            margin-block-start: 6px;
        }

        .actions {
            display: flex;
            gap: 8px;
        }
    `];

    private chooseFile(event: Event) {
        this.file = (event.currentTarget as HTMLInputElement).files?.[0];
    }

    private close() {
        this.dispatchEvent(new CustomEvent('close-import', { bubbles: true, composed: true }));
    }

    private submit(event: SubmitEvent) {
        event.preventDefault();
        if (!this.file || this.importing) return;
        const file = this.file;
        this.file = undefined;
        this.dispatchEvent(new CustomEvent('start-import', { detail: file, bubbles: true, composed: true }));
    }

    protected updated(changed: PropertyValues<this>) {
        if (changed.has('importing') && this.importing) {
            this.shadowRoot?.querySelector<HTMLButtonElement>('.close-import')?.focus();
        }
    }

    render() {
        const t = (key: string) => this.i18nStore?.t(key);
        return html`
            <ui-modal heading=${t('calendar.import.title') ?? ''} width="460px" @cancel=${this.close}>
                <p class="destination">
                    ${isolatedSentence(this.i18nStore, 'calendar.import.destination', {
                        calendar: html`<bdi>${this.calendar.name}</bdi>`,
                    })}
                </p>
                <div role="status">${this.result ? renderImportCounts(this.i18nStore, this.result) : nothing}</div>
                ${this.importing ? html`
                    <progress aria-label=${t('calendar.import.progressTitle') ?? ''}
                        max=${ifDefined(this.progress?.total || undefined)}
                        value=${ifDefined(this.progress?.processed)}></progress>
                    <p>${renderImportProgress(this.i18nStore, this.progress)}</p>
                ` : this.result ? html`
                    ${this.result.issues.length ? html`
                        <ul class="issues">
                            ${this.result.issues.map(issue => html`
                                <li><bdi>${issue.title || t('tasks.untitled')}</bdi> · ${t(`calendar.import.${issue.reason}`)}</li>
                            `)}
                        </ul>
                    ` : nothing}
                ` : html`
                    ${this.errorKey && this.progress ? renderImportCounts(this.i18nStore, this.progress) : nothing}
                    <form id="calendar-import-form" @submit=${this.submit}>
                        <label for="calendar-import-file">${t('calendar.import.file')}</label>
                        <input id="calendar-import-file" type="file" accept=".ics,text/calendar" required @change=${this.chooseFile}>
                        <p class="error" role="alert">${this.errorKey ? t(this.errorKey) : nothing}</p>
                    </form>
                `}
                <div slot="actions" class="actions">
                    ${this.importing || this.result ? html`
                        <button type="button" class="btn-confirm close-import" @click=${this.close}>${t('general.close')}</button>
                    ` : html`
                        <button type="button" class="btn-cancel" @click=${this.close}>${t('general.cancel')}</button>
                        <button type="submit" form="calendar-import-form" class="btn-confirm"
                            ?disabled=${!this.file}>${t('calendar.import.submit')}</button>
                    `}
                </div>
            </ui-modal>
        `;
    }
}
