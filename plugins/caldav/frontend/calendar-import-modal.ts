import { LitElement, css, html, nothing } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { consume } from '@lit/context';
import { i18nContext, I18nStore } from '../../../frontend/src/store/i18n-store';
import { modalButtonStyles } from '../../../frontend/src/components/ui-modal';
import { HttpStatusError } from '../../../frontend/src/utils/fetch-utils';
import { isolatedSentence } from '../../../frontend/src/utils/bidi';
import { motionStyles } from '../../../frontend/src/utils/motion';
import { calendarService, type CalendarData, type CalendarImportResult } from './calendar-service';

@customElement('calendar-import-modal')
export class CalendarImportModal extends LitElement {
    @consume({ context: i18nContext }) i18nStore?: I18nStore;
    @property({ attribute: false }) calendar!: CalendarData;
    @state() private file?: File;
    @state() private importing = false;
    @state() private result?: CalendarImportResult;
    @state() private errorKey = '';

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
        this.errorKey = '';
    }

    private close() {
        if (!this.importing) {
            this.dispatchEvent(new CustomEvent('close-import', { bubbles: true, composed: true }));
        }
    }

    private async submit(event: SubmitEvent) {
        event.preventDefault();
        if (!this.file || this.importing) return;
        this.importing = true;
        this.errorKey = '';
        try {
            this.result = await calendarService.importCalendar(this.calendar.path, this.file);
            if (this.result.imported > 0) {
                this.dispatchEvent(new CustomEvent('events-imported', { bubbles: true, composed: true }));
            }
        } catch (error) {
            const status = error instanceof HttpStatusError ? error.status : 0;
            this.errorKey = status === 400 ? 'calendar.import.invalidFile'
                : status === 413 ? 'calendar.import.tooLarge' : 'calendar.import.failed';
        } finally {
            this.importing = false;
            await this.updateComplete;
            this.shadowRoot?.querySelector<HTMLElement>(this.result ? '.done' : 'input')?.focus();
        }
    }

    render() {
        const t = (key: string) => this.i18nStore?.t(key);
        return html`
            <ui-modal
                heading=${t('calendar.import.title') ?? ''}
                width="460px"
                ?dismissible=${!this.importing}
                @cancel=${this.close}
            >
                <p class="destination">
                    ${isolatedSentence(this.i18nStore, 'calendar.import.destination', {
                        calendar: html`<bdi>${this.calendar.name}</bdi>`,
                    })}
                </p>
                <div role="status">
                    ${this.result ? this.i18nStore?.t('calendar.import.count', { count: this.result.imported }) : nothing}
                </div>
                ${this.result ? html`
                    ${this.result.issues.length ? html`
                        <ul class="issues">
                            ${this.result.issues.map(issue => html`
                                <li><bdi>${issue.title || t('tasks.untitled')}</bdi> · ${t(`calendar.import.${issue.reason}`)}</li>
                            `)}
                        </ul>
                    ` : nothing}
                ` : html`
                    <form id="calendar-import-form" @submit=${this.submit} aria-busy=${this.importing}>
                        <label for="calendar-import-file">${t('calendar.import.file')}</label>
                        <input id="calendar-import-file" type="file" accept=".ics,text/calendar" required
                            ?disabled=${this.importing} @change=${this.chooseFile}>
                        <p class="error" role="alert">${this.errorKey ? t(this.errorKey) : nothing}</p>
                    </form>
                `}
                <div slot="actions" class="actions">
                    ${this.result ? html`
                        <button type="button" class="btn-confirm done" @click=${this.close}>${t('general.close')}</button>
                    ` : html`
                        <button type="button" class="btn-cancel" ?disabled=${this.importing} @click=${this.close}>${t('general.cancel')}</button>
                        <button type="submit" form="calendar-import-form" class="btn-confirm"
                            ?disabled=${!this.file || this.importing}>${t('calendar.import.submit')}</button>
                    `}
                </div>
            </ui-modal>
        `;
    }
}
