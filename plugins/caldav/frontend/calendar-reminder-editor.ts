import { LitElement, css, html } from 'lit';
import { customElement, property } from 'lit/decorators.js';
import type { AlpsSelect } from '../../../frontend/src/components/alps-select';
import type { I18nStore } from '../../../frontend/src/store/i18n-store';
import type { Reminder, ReminderUnit, ReminderWhen } from './calendar-service';
import '../../../frontend/src/components/alps-select';
import '../../../frontend/src/components/alps-icon-btn';

const PRESETS: readonly Reminder[] = [
    { amount: 0, unit: 'minute', when: 'before-start' },
    { amount: 5, unit: 'minute', when: 'before-start' },
    { amount: 15, unit: 'minute', when: 'before-start' },
    { amount: 30, unit: 'minute', when: 'before-start' },
    { amount: 1, unit: 'hour', when: 'before-start' },
    { amount: 1, unit: 'day', when: 'before-start' },
];
const CUSTOM: Reminder = { amount: 10, unit: 'minute', when: 'before-start' };
const RELATIONSHIPS: readonly ReminderWhen[] = ['before-start', 'after-start', 'before-end', 'after-end'];
const UNIT_SECONDS: Record<ReminderUnit, number> = { minute: 60, hour: 3600, day: 86400, week: 604800 };
// Like the server, keep offsets within the range of signed nanoseconds.
const MAX_SECONDS = 9_223_372_036;

const OFFSETS: Record<ReminderWhen, string> = {
    'before-start': 'calendar.reminders.presetBeforeStart',
    'after-start': 'calendar.reminders.offsetAfterStart',
    'before-end': 'calendar.reminders.offsetBeforeEnd',
    'after-end': 'calendar.reminders.offsetAfterEnd',
};

/** An event reminder in words, as the editor's list of presets names one. */
export function reminderLabel({ amount, unit, when }: Reminder, i18nStore?: Pick<I18nStore, 't' | 'getIntlLanguage'>): string {
    const t = (key: string, params?: Record<string, unknown>) => i18nStore?.t(key, params) ?? key;
    if (amount === 0) return t(when.endsWith('-end') ? 'calendar.reminders.atEnd' : 'calendar.reminders.atStart');
    const duration = new Intl.NumberFormat(i18nStore?.getIntlLanguage?.(), { style: 'unit', unit, unitDisplay: 'long' }).format(amount);
    return t(OFFSETS[when], { duration });
}

/**
 * A task reminder in words, as the editor's presets name one: a task has a
 * due time, not a start and an end, and its reminders are set against it.
 */
export function taskReminderLabel(reminder: Reminder, i18nStore?: Pick<I18nStore, 't' | 'getIntlLanguage'>): string {
    const { amount, unit, when } = reminder;
    // Set against a start by another client: worded as an event's.
    if (!when.endsWith('-end')) return reminderLabel(reminder, i18nStore);
    const t = (key: string, params?: Record<string, unknown>) => i18nStore?.t(key, params) ?? key;
    if (amount === 0) return t('calendar.reminders.atDue');
    const duration = new Intl.NumberFormat(i18nStore?.getIntlLanguage?.(), { style: 'unit', unit, unitDisplay: 'long' }).format(amount);
    return t(when === 'after-end' ? 'calendar.reminders.offsetAfterDue' : 'calendar.reminders.presetBeforeDue', { duration });
}

@customElement('calendar-reminder-editor')
export class CalendarReminderEditor extends LitElement {
    @property({ attribute: false }) reminders: Reminder[] = [];
    @property({ attribute: false }) i18nStore?: I18nStore;
    @property({ type: Boolean }) otherReminders = false;
    @property({ type: Boolean }) taskMode = false;
    @property({ type: Boolean }) canAdd = true;
    @property({ type: Boolean }) disabled = false;

    static styles = css`
        fieldset { border: 0; padding: 0; margin: 0 0 16px; min-inline-size: 0; }
        legend, label { color: var(--text-primary); font-weight: 500; }
        legend { padding: 0; margin-block-end: 6px; font-size: 14px; }
        label { display: block; margin-block-end: 4px; font-size: 13px; }
        .reminder-row { display: flex; flex-wrap: wrap; align-items: end; gap: 8px; margin-block-end: 8px; }
        .quantity, .unit { flex: 1 1 80px; min-inline-size: 0; }
        .when { flex: 2 1 110px; min-inline-size: 0; }
        .quantity input {
            box-sizing: border-box;
            inline-size: 100%;
            block-size: 36px;
            border: 1px solid var(--border-color);
            border-radius: var(--input-radius, 6px);
            padding-inline: 8px;
            background: var(--bg-primary);
            color: var(--text-primary);
            font: inherit;
        }
        .other-reminders { margin-block: 6px; color: var(--text-secondary); font-size: 13px; }
        .quantity input:disabled { opacity: 0.7; }
    `;

    private t(key: string, params?: Record<string, unknown>) {
        return this.i18nStore?.t(`calendar.reminders.${key}`, params) ?? `calendar.reminders.${key}`;
    }

    reportValidity(): boolean {
        return [...(this.shadowRoot?.querySelectorAll<HTMLInputElement>('input') ?? [])]
            .every(input => input.reportValidity());
    }

    private change(reminders: Reminder[]) {
        this.dispatchEvent(new CustomEvent('reminders-changed', { detail: reminders }));
    }

    private edit(index: number, changes: Partial<Reminder>) {
        this.change(this.reminders.map((reminder, i) => i === index ? { ...reminder, ...changes } : reminder));
    }

    private add(event: Event) {
        const select = event.currentTarget as AlpsSelect;
        const choice = select.value === 'custom' ? CUSTOM : PRESETS.find(({ amount, unit }) => `${amount}-${unit}` === select.value);
        if (choice && !this.disabled && this.canAdd) {
            this.change([...this.reminders, { ...choice, when: this.taskMode ? 'before-end' : choice.when }]);
        }
        select.value = '';
    }

    render() {
        const locked = this.disabled || !this.canAdd;
        const units = Object.keys(UNIT_SECONDS).map(value => ({ value, label: this.t(`units.${value}`) }));
        const relationships = (this.taskMode ? RELATIONSHIPS.slice(2) : RELATIONSHIPS).map(value => ({
            value,
            label: this.t(this.taskMode ? (value === 'before-end' ? 'beforeDue' : 'afterDue') : `when.${value}`),
        }));
        const presets = PRESETS.map(preset => ({
            value: `${preset.amount}-${preset.unit}`,
            label: this.taskMode ? taskReminderLabel({ ...preset, when: 'before-end' }, this.i18nStore) : reminderLabel(preset, this.i18nStore),
        }));
        return html`
            <fieldset>
                <legend>${this.t('title')}</legend>
                ${this.reminders.map((reminder, index) => html`
                    <div class="reminder-row">
                        <div class="quantity">
                            <label for="reminder-amount-${index}">${this.t('amount')}</label>
                            <input id="reminder-amount-${index}" type="number" dir="ltr" min="0" step="1" required
                                ?disabled=${locked}
                                max=${Math.floor(MAX_SECONDS / UNIT_SECONDS[reminder.unit])}
                                .value=${Number.isNaN(reminder.amount) ? '' : String(reminder.amount)}
                                @input=${(event: Event) => this.edit(index, { amount: (event.target as HTMLInputElement).valueAsNumber })}
                            />
                        </div>
                        <div class="unit">
                            <label for="reminder-unit-${index}">${this.t('unit')}</label>
                            <alps-select id="reminder-unit-${index}" class="reminder-unit" label=${this.t('unit')}
                                .options=${units} .value=${reminder.unit} ?disabled=${locked}
                                @change=${(event: Event) => this.edit(index, { unit: (event.currentTarget as AlpsSelect).value as ReminderUnit })}
                            ></alps-select>
                        </div>
                        <div class="when">
                            <label for="reminder-when-${index}">${this.t('relationship')}</label>
                            <alps-select id="reminder-when-${index}" class="reminder-when" label=${this.t('relationship')}
                                .options=${relationships} .value=${reminder.when} ?disabled=${locked}
                                @change=${(event: Event) => this.edit(index, { when: (event.currentTarget as AlpsSelect).value as ReminderWhen })}
                            ></alps-select>
                        </div>
                        ${!this.disabled ? html`
                            <alps-icon-btn icon="trash" title=${this.t('remove')}
                                @click=${() => this.change(this.reminders.filter((_, i) => i !== index))}
                            ></alps-icon-btn>
                        ` : ''}
                    </div>
                `)}
                ${this.otherReminders ? html`<p class="other-reminders">${this.t(this.taskMode ? 'otherTaskKept' : 'otherKept')}</p>` : ''}
                ${!this.disabled && !this.canAdd ? html`<p class="other-reminders">${this.t('taskNeedsDue')}</p>` : ''}
                <alps-select class="add-reminder" label=${this.t('add')} ?disabled=${locked}
                    .options=${[{ value: '', label: this.t('add'), disabled: true }, ...presets, { value: 'custom', label: this.t('custom') }]}
                    @change=${this.add}
                ></alps-select>
            </fieldset>
        `;
    }
}
