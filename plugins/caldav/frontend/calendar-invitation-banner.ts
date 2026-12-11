import { TimeFormatController } from '../../../frontend/src/utils/time-format-controller';
import { LitElement, html, css, nothing, type PropertyValues } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { consume } from '@lit/context';
import { i18nContext, I18nStore } from '../../../frontend/src/store/i18n-store';
import { renderIcon } from '../../../frontend/src/utils/ui';
import { isVersionConflict } from '../../../frontend/src/utils/fetch-utils';
import { isolatedCaption, isolatedEmail, isolatedSentence } from '../../../frontend/src/utils/bidi';
import '../../../frontend/src/components/alps-button';
import '../../../frontend/src/components/alps-select';
import { invitationService, statusKey, type InvitationView } from './invitation-service';
import { writableCalendars } from './calendar-service';

type Answer = 'accepted' | 'tentative' | 'declined';

/** The line each state says; 'answer' says the user's own answer instead. */
const STATE_KEYS: Record<string, string> = {
    'update': 'update',
    'outdated': 'outdated',
    'organizer': 'organizer',
    'not-invited': 'notInvited',
    'cancel': 'cancel',
    'cancelled': 'cancelled',
    'reply': 'reply',
    'replied': 'replied',
    'unknown': 'unknown',
    'add': 'add',
    'added': 'added',
    'unsupported': 'unsupported',
};

/**
 * The invitation a message carries, above the message: what it is, when, who
 * asks, whether it clashes with the calendar, and the answers.
 *
 * Everything it shows and does is the server's reading of the message in the
 * mailbox; nothing is parsed here. An update, cancellation or reply that its
 * rightful sender sent is applied as the message opens, which is the closest
 * a webmail with no delivery hook comes to the calendar keeping itself up to
 * date; anything else waits for a click.
 */
@customElement('calendar-invitation-banner')
export class CalendarInvitationBanner extends LitElement {
    private clock = new TimeFormatController(this);

    @consume({ context: i18nContext })
    i18nStore!: I18nStore;

    @property() mailbox = '';
    @property() uid = '';
    /** In the inbox, opening the disclosure is only an inspection. */
    @property({ type: Boolean, reflect: true }) inbox = false;

    @state() view: InvitationView | null = null;
    @state() busy = false;
    @state() notice: { key: string; tone: 'info' | 'error' } | null = null;
    @state() calendarPath = '';
    @state() private inspectionStatus = 'messageList.loading';

    /** Drops a read that a newer one for another message has overtaken. */
    private loadSeq = 0;
    /**
     * Counts the messages the banner has been handed. The reader keeps one
     * banner and hands it each message it opens, so an answer or an update can
     * come back after the user moved on, or moved on and came back to the same
     * message. What it says belongs to the visit that asked, and so does the
     * lock it holds on the buttons.
     */
    private visit = 0;
    /** Messages applied on opening once already, so a failure is not retried in a loop. */
    private autoApplied = new Set<string>();

    static styles = css`
        :host {
            display: block;
            margin: 12px 16px 0;
        }
        :host([inbox]) {
            margin: .625rem 0 0;
        }
        .card {
            display: flex;
            gap: 12px;
            padding: 12px 16px;
            border: 1px solid var(--border-color, #e5e7eb);
            border-radius: var(--radius-lg, 8px);
            background: var(--bg-secondary, #f9fafb);
            color: var(--text-primary, #111827);
            font-size: 13px;
        }
        .icon svg {
            width: 22px;
            height: 22px;
            fill: currentColor;
            color: var(--accent-color, #2563eb);
        }
        .body {
            flex: 1;
            min-width: 0;
            display: flex;
            flex-direction: column;
            gap: 4px;
        }
        .eyebrow {
            font-size: 11px;
            font-weight: 600;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            color: var(--text-muted, #6b7280);
        }
        .title {
            font-size: 15px;
            font-weight: 600;
            word-break: break-word;
        }
        .title.struck {
            text-decoration: line-through;
        }
        .muted {
            color: var(--text-secondary, #4b5563);
        }
        .clash {
            color: var(--warning-text, #b45309);
        }
        .warning, .notice.error {
            color: var(--error, #b91c1c);
        }
        .actions {
            display: flex;
            flex-wrap: wrap;
            align-items: center;
            gap: 8px;
            margin-top: 6px;
        }
        .actions:empty {
            display: none;
        }
        .destination {
            display: grid;
            gap: 4px;
            min-width: 140px;
        }
    `;

    protected willUpdate(changed: PropertyValues<this>) {
        if (changed.has('mailbox') || changed.has('uid')) {
            this.visit++;
            this.view = null;
            this.notice = null;
            // A request still on its way for the last message must not keep
            // this one's buttons disabled.
            this.busy = false;
            void this.load();
        }
    }

    private isCurrent(visit: number): boolean {
        return visit === this.visit;
    }

    private t(key: string, params?: Record<string, unknown>): string {
        return this.i18nStore?.t(key, params) ?? key;
    }

    private canWrite(v: InvitationView): boolean {
        const copy = v.copy;
        return copy
            ? !copy.readOnly && !v.calendars.some(calendar => calendar.path === copy.calendarPath && calendar.readOnly)
            : v.calendars.some(calendar => !calendar.readOnly);
    }

    async load() {
        const seq = ++this.loadSeq;
        const { mailbox, uid } = this;
        if (!mailbox || !uid) return;
        this.inspectionStatus = 'messageList.loading';
        let view: InvitationView | null;
        try {
            view = await invitationService.fetchInvitation(mailbox, uid);
        } catch (err) {
            console.error('Failed to read the invitation', err);
            if (seq === this.loadSeq) {
                this.view = null;
                this.inspectionStatus = 'invitations.inboxFailed';
            }
            return;
        }
        if (seq !== this.loadSeq) return;
        this.view = view;
        if (!view) {
            this.inspectionStatus = 'invitations.inboxChanged';
            return;
        }
        const choices = writableCalendars(view.calendars);
        if (view.copy || !choices.some(c => c.path === this.calendarPath)) {
            this.calendarPath = view.copy?.calendarPath || choices[0]?.path || '';
        }
        const key = JSON.stringify([mailbox, uid]);
        if (!this.inbox && view.autoApply && this.canWrite(view) && !this.autoApplied.has(key)) {
            this.autoApplied.add(key);
            await this.apply();
        }
    }

    private reportSaved(key: string, tone: 'info' | 'error' = 'info'): void {
        if (this.inbox) this.dispatchEvent(new CustomEvent('invitation-saved', { detail: key }));
        else this.notice = { key, tone };
    }

    private async respond(status: Answer) {
        const view = this.view;
        if (!view || this.busy || !this.canWrite(view)) return;
        const visit = this.visit;
        this.busy = true;
        this.notice = null;
        try {
            const saved = await invitationService.respond({
                mailbox: this.mailbox,
                uid: this.uid,
                status,
                calendarPath: view.copy ? undefined : this.calendarPath,
                lang: this.i18nStore?.getLanguage?.(),
            });
            // Answered all the same once the user has moved on: the next read
            // of that message shows the answer.
            if (!this.isCurrent(visit)) return;
            const key = saved.sendFailed ? 'invitations.sendFailed' : saved.sent ? 'invitations.sent' : 'invitations.saved';
            this.reportSaved(key, saved.sendFailed ? 'error' : 'info');
        } catch (err) {
            console.error('Failed to answer the invitation', err);
            if (!this.isCurrent(visit)) return;
            this.notice = { key: isVersionConflict(err) ? 'invitations.changedElsewhere' : 'invitations.answerFailed', tone: 'error' };
        } finally {
            if (this.isCurrent(visit)) this.busy = false;
        }
        await this.load();
    }

    private async apply() {
        const view = this.view;
        if (!view || this.busy || !this.canWrite(view)) return;
        const visit = this.visit;
        this.busy = true;
        this.notice = null;
        try {
            const saved = await invitationService.apply({ mailbox: this.mailbox, uid: this.uid, calendarPath: this.calendarPath });
            if (!this.isCurrent(visit)) return;
            const key = saved.removed ? 'invitations.removed' : view.state === 'add' ? 'invitations.added' : 'invitations.updated';
            this.reportSaved(key);
        } catch (err) {
            console.error('Failed to update the calendar', err);
            if (!this.isCurrent(visit)) return;
            this.notice = { key: isVersionConflict(err) ? 'invitations.changedElsewhere' : 'invitations.applyFailed', tone: 'error' };
        } finally {
            if (this.isCurrent(visit)) this.busy = false;
        }
        await this.load();
    }

    private kindKey(v: InvitationView): string {
        switch (v.method) {
            case 'cancel': return 'cancelled';
            case 'reply': return 'reply';
            case 'request':
                if (v.kind === 'task') return 'task';
                return v.state === 'update' ? 'updated' : 'invitation';
        }
        return v.kind === 'task' ? 'task' : 'event';
    }

    /** When, in the reader's own zone and language. */
    private when(v: InvitationView): string {
        const locale = this.i18nStore?.getIntlLanguage?.() || undefined;
        const day = new Intl.DateTimeFormat(locale, { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
        const dateOnly = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00`);
        if (v.kind === 'task' && !v.start) {
            if (!v.end) return '';
            const due = v.allDay ? day.format(dateOnly(v.end)) : new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short', hour12: this.clock.hour12 }).format(new Date(v.end));
            return this.t('invitations.dueOn', { date: due });
        }
        if (!v.start) return '';
        if (v.allDay) {
            const first = dateOnly(v.start);
            if (!v.end) return day.format(first);
            const last = dateOnly(v.end);
            last.setDate(last.getDate() - 1);
            return last > first ? `${day.format(first)} - ${day.format(last)}` : day.format(first);
        }
        const start = new Date(v.start);
        const end = v.end ? new Date(v.end) : start;
        const format = new Intl.DateTimeFormat(locale, { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', hour12: this.clock.hour12 });
        const range = (format as Intl.DateTimeFormat & { formatRange?: (a: Date, b: Date) => string }).formatRange;
        return end > start && range ? range.call(format, start, end) : format.format(start);
    }

    /** "Your answer: Accepted", with the colon as its language writes it:
     * French puts a space before one, and a colon written in the code had
     * none. */
    private answerLine(status: string) {
        return this.t('invitations.yourAnswerIs', { status: this.t(`invitations.statuses.${statusKey(status)}`) });
    }

    private renderStateLine(v: InvitationView) {
        if (v.ended) {
            return html`
                <div class="muted state ended">${this.t('invitations.states.ended')}</div>
                ${v.status && v.status !== 'needs-action' ? html`<div class="muted answer">${this.answerLine(v.status)}</div>` : nothing}
            `;
        }
        if (v.state === 'answer') {
            if (!v.status || v.status === 'needs-action') return nothing;
            return html`<div class="muted answer">${this.answerLine(v.status)}</div>`;
        }
        const key = STATE_KEYS[v.state];
        return key ? html`<div class="muted state">${this.t(`invitations.states.${key}`)}</div>` : nothing;
    }

    private renderClashes(v: InvitationView) {
        if (v.ended || v.kind !== 'event' || v.method !== 'request' || (v.state !== 'answer' && v.state !== 'update') || v.status === 'declined') {
            return nothing;
        }
        if (!v.clashes.length) {
            return html`<div class="muted clashes">${this.t('invitations.noConflicts')}</div>`;
        }
        // Each name in an isolate, and the sentence built around them. A
        // summary is whatever the event's author wrote; given to t() as text,
        // an override or a right-to-left title in one reordered "Conflicts
        // with" and the names after it.
        const names = html`${v.clashes.map((c, i) => html`${i ? ', ' : ''}<bdi>${c.summary || this.t('calendar.noTitle')}</bdi>`)}`;
        return html`<div class="clash clashes">${isolatedSentence(this.i18nStore, 'invitations.conflictsWith', { names })}</div>`;
    }

    /** Only where the sender is who may change the calendar: a first invitation, an update, a cancellation, a reply. */
    private renderSender(v: InvitationView) {
        if (v.ended || v.senderVerified || !v.sender || !['answer', 'update', 'cancel', 'reply'].includes(v.state)) return nothing;
        const key = v.method === 'reply' ? 'invitations.unverifiedReply' : 'invitations.unverified';
        // Isolated, so that an override in the address cannot scramble the
        // warning about it.
        return html`<div class="warning sender">${isolatedSentence(this.i18nStore, key, { sender: isolatedEmail(v.sender) })}</div>`;
    }

    private renderPicker(v: InvitationView) {
        const choices = writableCalendars(v.calendars);
        if (v.copy || choices.length < 2) return nothing;
        return html`
            <label class="destination">${this.t('invitations.calendar')}
                <alps-select
                    .value=${this.calendarPath}
                    .options=${choices.map(c => ({ value: c.path, label: c.name }))}
                    label=${this.t('invitations.calendar')}
                    ?disabled=${this.busy}
                    @change=${(e: Event) => { this.calendarPath = (e.target as HTMLSelectElement).value; }}
                ></alps-select>
            </label>
        `;
    }

    private renderActions(v: InvitationView) {
        // Over: an answer would tell the organizer about the past, and an
        // update or cancellation would only rewrite its record.
        if (v.ended || !this.canWrite(v)) return nothing;
        if (v.method === 'request' && ['answer', 'update', 'outdated'].includes(v.state) && v.me) {
            const answer = (status: Answer, label: string) => html`
                <alps-button
                    class="answer-${status}"
                    variant=${v.status === status ? 'primary' : 'normal'}
                    aria-pressed=${v.status === status ? 'true' : 'false'}
                    ?disabled=${this.busy}
                    @click=${() => this.respond(status)}
                >${this.t(label)}</alps-button>
            `;
            return html`
                ${this.renderPicker(v)}
                ${answer('accepted', 'invitations.accept')}
                ${answer('tentative', 'invitations.maybe')}
                ${answer('declined', 'invitations.decline')}
                ${v.state === 'update' ? this.applyButton('invitations.updateCalendar') : nothing}
            `;
        }
        switch (v.state) {
            case 'update': return this.applyButton('invitations.updateCalendar');
            case 'cancel': return this.applyButton('invitations.removeFromCalendar');
            case 'reply': return this.applyButton('invitations.recordAnswer');
            case 'add': return html`${this.renderPicker(v)}${this.applyButton('invitations.addToCalendar')}`;
        }
        return nothing;
    }

    private applyButton(label: string) {
        return html`<alps-button class="apply" variant="normal" ?disabled=${this.busy} @click=${() => this.apply()}>${this.t(label)}</alps-button>`;
    }

    render() {
        const v = this.view;
        if (!v) return this.inbox ? html`<div role="status">${this.t(this.inspectionStatus)}</div>` : nothing;
        const cancelled = v.method === 'cancel';
        const kind = this.t(`invitations.kinds.${this.kindKey(v)}`);
        const when = this.when(v);
        return html`
            <div class="card" role="region" aria-label=${this.inbox && v.summary ? v.summary : kind}>
                ${this.inbox ? nothing : html`<div class="icon">${renderIcon(v.kind === 'task' ? 'checkCircle' : 'calendar')}</div>`}
                <div class="body">
                    ${this.inbox ? nothing : html`
                        <div class="eyebrow">${kind}</div>
                        <div class="title ${cancelled ? 'struck' : ''}"><bdi>${v.summary || this.t('calendar.noTitle')}</bdi></div>
                    `}
                    ${when ? html`<div class="when">${when}${v.rrule ? html`, ${this.t('invitations.repeats')}` : nothing}</div>` : nothing}
                    ${v.location ? html`<div class="muted where">${v.location}</div>` : nothing}
                    ${v.method === 'reply' && v.replier
                        ? html`<div class="replier">${isolatedSentence(this.i18nStore, `invitations.answered.${statusKey(v.replier.status)}`, { name: isolatedCaption(v.replier.name, v.replier.email) })}</div>`
                        : v.organizer ? html`<div class="muted organizer">${isolatedSentence(this.i18nStore, 'invitations.organizerIs', { name: isolatedCaption(v.organizer.name, v.organizer.email) })}</div>` : nothing}
                    ${this.renderClashes(v)}
                    ${this.renderStateLine(v)}
                    ${v.copy && !this.canWrite(v) ? html`<div class="muted">${this.t('calendar.readOnly')}</div>` : nothing}
                    ${this.renderSender(v)}
                    ${this.notice ? html`<div class="notice ${this.notice.tone}" role="status">${this.t(this.notice.key)}</div>` : nothing}
                    <div class="actions">${this.renderActions(v)}</div>
                </div>
            </div>
        `;
    }
}
