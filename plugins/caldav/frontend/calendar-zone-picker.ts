import { LitElement, html, css, nothing, type PropertyValues } from 'lit';
import { customElement, property, query, state } from 'lit/decorators.js';
import '../../../frontend/src/components/alps-popup';
import type { AlpsPopup } from '../../../frontend/src/components/alps-popup';
import { isComposingKey } from '../../../frontend/src/utils/active-element';
import { motionStyles } from '../../../frontend/src/utils/motion';
import { renderIcon } from '../../../frontend/src/utils/ui';

export interface ZoneChoice {
    /** An IANA zone name, or '' for the browser's own zone. */
    value: string;
    label: string;
    /** A second line under the label: the zone the browser's choice stands for. */
    detail?: string;
}

/** How far Page Up and Page Down move through the zones. */
const PAGE = 8;

/** Case and the underscores of IANA names folded, so "new york" finds America/New_York. */
const fold = (text: string) => text.toLocaleLowerCase().replace(/_/g, ' ');

/**
 * The display time zone of the Calendar toolbar, to search and choose from:
 * drawn `inline` in the popup that opens beside the toolbar's menu, or as a
 * chip that names the zone in use and opens the zones, beside the title while
 * a zone chosen there, not the saved one, is in use.
 *
 * The search field is a combobox over the list. The focus stays in it while
 * the arrow keys move through the zones, and Enter chooses one. What the
 * button opens is drawn only while it is open: some 400 zones, which a closed
 * button need not carry, and the field and list that share the name of the
 * display zone field in Settings, which is drawn over the calendar.
 *
 * Choosing sends `zone-change` and leaves `value` alone: the page decides the
 * zone in use, and a zone it cannot load is not shown as chosen.
 */
@customElement('calendar-zone-picker')
export class CalendarZonePicker extends LitElement {
    /** The zone in use: an IANA name, or '' for the browser's. */
    @property() value = '';
    @property({ attribute: false }) choices: ZoneChoice[] = [];
    /** Names the dialog and heads it. */
    @property() label = '';
    /** The button's name, which says the zone in use. */
    @property() description = '';
    /** Said when no zone matches the search. */
    @property() empty = '';
    /** The zones alone, open while drawn, in a menu that holds them. */
    @property({ type: Boolean }) inline = false;

    @state() private open = false;
    @state() private search = '';
    /** The zone the arrow keys are on, by its place among those found. */
    @state() private active = 0;

    @query('alps-popup') private popup?: AlpsPopup;
    @query('input') private input?: HTMLInputElement;

    private found: ZoneChoice[] = [];
    /** Where the active zone is to be scrolled once drawn, if anywhere. */
    private reveal?: ScrollLogicalPosition;

    static styles = [motionStyles, css`
        :host {
            display: inline-block;
            flex: none;
            min-inline-size: 0;
        }

        :host([inline]) {
            display: block;
        }

        .chip {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            max-inline-size: 12rem;
            block-size: 26px;
            padding-inline: 8px;
            box-sizing: border-box;
            border: 1px solid var(--border-color, #e5e7eb);
            border-radius: 13px;
            background: transparent;
            color: var(--text-secondary, #4b5563);
            font-family: inherit;
            font-size: 12px;
            font-weight: 500;
            cursor: pointer;
        }

        .chip:hover {
            color: var(--text-primary, #111827);
            background: var(--hover-color, #f3f4f6);
        }

        .chip svg {
            flex: none;
            inline-size: 14px;
            block-size: 14px;
            fill: currentColor;
        }

        .chip bdi {
            overflow: hidden;
            white-space: nowrap;
            text-overflow: ellipsis;
        }

        /* Its own alignment: the menu's align="end" is also the legacy
           alignment attribute, which the browser hands down as text-align. */
        .picker {
            display: flex;
            flex-direction: column;
            min-inline-size: 0;
            color: var(--text-primary, #111827);
            text-align: start;
        }

        .title {
            padding: 8px 16px;
            font-size: 14px;
            font-weight: 500;
        }

        .search {
            position: relative;
            display: flex;
            align-items: center;
            padding: 0 16px 8px;
        }

        .search svg {
            position: absolute;
            inset-inline-start: 26px;
            inline-size: 16px;
            block-size: 16px;
            fill: currentColor;
            color: var(--text-muted, #9ca3af);
            pointer-events: none;
        }

        input {
            inline-size: 100%;
            block-size: 36px;
            padding-block: 0;
            padding-inline: 36px 12px;
            background: var(--alps-input-bg, var(--bg-primary, #ffffff));
            border: 1px solid var(--border-color, #e5e7eb);
            border-radius: var(--input-radius, 6px);
            color: var(--text-primary, #111827);
            font-family: var(--font-base, 'Inter', sans-serif);
            font-size: var(--input-font-size, 14px);
            box-sizing: border-box;
            outline: none;
        }

        /* The transparent outline paints nothing here; forced colors, which
           drop the border colour and the shadow, give it a system colour. */
        input:focus {
            border-color: var(--accent-color, #005A9E);
            box-shadow: 0 0 0 2px rgba(0, 90, 158, 0.2);
            outline: 2px solid transparent;
        }

        input::placeholder {
            color: var(--text-muted, #9ca3af);
        }

        .divider {
            block-size: 1px;
            margin: 0 8px;
            border: 0;
            background: var(--border-color, #e5e7eb);
        }

        .zones {
            max-block-size: min(16rem, 45vh);
            overflow-y: auto;
            padding: 4px 8px;
        }

        .zone {
            display: flex;
            align-items: center;
            gap: 12px;
            min-block-size: 32px;
            padding: 6px 12px;
            box-sizing: border-box;
            border-radius: 6px;
            font-size: 14px;
            cursor: pointer;
        }

        .zone:hover,
        .zone.active {
            background: var(--bg-tertiary, #f3f4f6);
        }

        /* Forced colors drop the background, and give this outline a system
           colour in its place. */
        .zone.active {
            outline: 2px solid transparent;
            outline-offset: -2px;
        }

        .check {
            display: flex;
            flex: none;
            inline-size: 16px;
            block-size: 16px;
            visibility: hidden;
        }

        .check svg {
            inline-size: 100%;
            block-size: 100%;
        }

        .zone[aria-selected="true"] .check {
            visibility: visible;
        }

        .zone[aria-selected="true"] .name {
            font-weight: 600;
        }

        .text {
            display: flex;
            flex-direction: column;
            min-inline-size: 0;
        }

        .name,
        .detail {
            overflow: hidden;
            white-space: nowrap;
            text-overflow: ellipsis;
        }

        .detail {
            font-size: 12px;
            font-weight: 500;
            color: var(--text-muted, #6b7280);
        }

        .zones[hidden] {
            display: none;
        }

        .empty {
            padding: 8px 16px 12px;
            font-size: 13px;
            color: var(--text-muted, #6b7280);
        }
    `];

    protected willUpdate(changed: PropertyValues) {
        if (!changed.has('open') && !changed.has('search') && !changed.has('choices')) return;
        if (!this.open) {
            this.found = [];
            return;
        }
        const search = fold(this.search.trim());
        this.found = search
            ? this.choices.filter(choice => fold(`${choice.label}\n${choice.detail ?? ''}\n${choice.value}`).includes(search))
            : this.choices;
        this.active = Math.min(this.active, Math.max(0, this.found.length - 1));
    }

    protected updated() {
        if (!this.reveal) return;
        const block = this.reveal;
        this.reveal = undefined;
        this.renderRoot.querySelector('.zone.active')?.scrollIntoView({ block });
    }

    private handleOpen = async () => {
        this.open = true;
        this.search = '';
        this.active = Math.max(0, this.choices.findIndex(choice => choice.value === this.value));
        this.reveal = 'center';
        await this.updateComplete;
        await this.popup?.updateComplete;
        this.input?.focus();
    };

    private handleClose = () => {
        this.open = false;
    };

    protected firstUpdated() {
        if (this.inline) void this.handleOpen();
    }

    /** The focus goes to the search, where the zones are looked for. */
    override focus(options?: FocusOptions) {
        if (this.input) this.input.focus(options);
        else super.focus(options);
    }

    private handleSearch = (event: Event) => {
        this.search = (event.target as HTMLInputElement).value;
        this.active = 0;
        this.reveal = 'nearest';
    };

    private handleKeydown = (e: KeyboardEvent) => {
        if (isComposingKey(e)) return;
        const last = this.found.length - 1;
        let next: number;
        switch (e.key) {
            case 'ArrowDown': next = this.active + 1; break;
            case 'ArrowUp': next = this.active - 1; break;
            case 'PageDown': next = this.active + PAGE; break;
            case 'PageUp': next = this.active - PAGE; break;
            case 'Enter': {
                // Taken here, so the menu does not press the field instead.
                e.preventDefault();
                const choice = this.found[this.active];
                if (choice) this.choose(choice);
                return;
            }
            default: return;
        }
        // Taken here, so the menu does not move the focus out of the field.
        e.preventDefault();
        if (last < 0) return;
        this.active = Math.max(0, Math.min(last, next));
        this.reveal = 'nearest';
    };

    private choose(choice: ZoneChoice) {
        this.popup?.close();
        this.dispatchEvent(new CustomEvent('zone-change', { detail: { zone: choice.value }, bubbles: true, composed: true }));
    }

    render() {
        if (this.inline) return this.renderPicker();
        // The browser's choice is named by the zone it stands for.
        const current = this.choices.find(choice => choice.value === this.value);
        const name = current ? (current.value ? current.label : current.detail ?? current.label) : this.value;
        return html`
            <alps-popup align="start" position="bottom"
                style="--popup-width: min(18rem, calc(100vw - 24px)); --popup-max-width: calc(100vw - 24px);"
                @popup-open=${this.handleOpen} @popup-close=${this.handleClose}>
                <button type="button" slot="trigger" class="chip" title=${this.description}
                    aria-haspopup="dialog">${renderIcon('clock')}<bdi>${name}</bdi></button>
                ${this.open ? this.renderPicker() : nothing}
            </alps-popup>
        `;
    }

    private renderPicker() {
        const current = this.choices.find(choice => choice.value === this.value);
        return html`
            <div class="picker" role="dialog" aria-label=${this.label}>
                <label class="title" for="zone-search">${this.label}</label>
                <div class="search">
                    ${renderIcon('magnifyingGlass')}
                    <input id="zone-search" type="text" role="combobox" autocomplete="off" spellcheck="false"
                        aria-expanded="true" aria-controls="zones" aria-autocomplete="list"
                        aria-activedescendant=${this.found.length ? `zone-${this.active}` : nothing}
                        placeholder=${current?.label ?? this.value}
                        .value=${this.search}
                        @input=${this.handleSearch}
                        @keydown=${this.handleKeydown}>
                </div>
                <hr class="divider">
                <div class="zones" id="zones" role="listbox" aria-label=${this.label} ?hidden=${!this.found.length}>
                    ${this.found.map((choice, index) => html`
                        <div class="zone ${index === this.active ? 'active' : ''}" id="zone-${index}"
                            role="option" aria-selected=${String(choice.value === this.value)}
                            @pointerdown=${(event: PointerEvent) => event.preventDefault()}
                            @click=${() => this.choose(choice)}>
                            <span class="check" aria-hidden="true">${renderIcon('check')}</span>
                            <span class="text">
                                <span class="name"><bdi>${choice.label}</bdi></span>
                                ${choice.detail ? html`<span class="detail"><bdi>${choice.detail}</bdi></span>` : nothing}
                            </span>
                        </div>
                    `)}
                </div>
                ${this.found.length ? nothing : html`<div class="empty">${this.empty}</div>`}
            </div>
        `;
    }
}

declare global {
    interface HTMLElementTagNameMap {
        'calendar-zone-picker': CalendarZonePicker;
    }
}
