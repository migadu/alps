import { LitElement, html, css } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import { CATEGORY_FAVORITES } from './constants';
import { consume } from '@lit/context';
import { i18nContext, I18nStore } from '../../../frontend/src/store/i18n-store';
import { composeContext, ComposeStore } from '../../../frontend/src/store/compose-store';
import { activeUsername, settingsContext, SettingsStore } from '../../../frontend/src/store/settings-store';
import { dateFieldOrder, formatDateOnly, formatDayMonth, renderIcon } from '../../../frontend/src/utils/ui';
import '../../../frontend/src/components/alps-button';
import '../../../frontend/src/components/alps-icon-btn';
import '../../../frontend/src/components/alps-input';
import '../../../frontend/src/components/alps-select';
import '../../../frontend/src/components/alps-avatar';
import '../../../frontend/src/components/alps-detail-panel';
import '../../../frontend/src/components/alps-popup';
import '../../../frontend/src/components/ui-confirm';
import { popupStyles } from '../../../frontend/src/components/alps-popup';
import { isolatedCaption } from '../../../frontend/src/utils/bidi';
import { writtenAddress } from '../../../frontend/src/utils/address-display';
import { focusIsLost, hasFocusWithin, isComposingKey } from '../../../frontend/src/utils/active-element';
import type { AlpsInput } from '../../../frontend/src/components/alps-input';
import type { AlpsIconBtn } from '../../../frontend/src/components/alps-icon-btn';
import { ADDRESS_PARTS, type AddressParts } from './contacts-service';
import { motionStyles } from '../../../frontend/src/utils/motion';
import { UnsavedEditHold } from '../../../frontend/src/utils/kept-edits';

/** The label of each part of a postal address. */
const ADDRESS_PART_LABELS: Record<keyof AddressParts, string> = {
  street: 'contacts.addressStreet',
  extended: 'contacts.addressExtended',
  po_box: 'contacts.addressPoBox',
  locality: 'contacts.addressCity',
  region: 'contacts.addressRegion',
  postal_code: 'contacts.addressPostcode',
  country: 'contacts.addressCountry',
};

/** A birthday's day, month and year as its fields in the editor hold them. */
type BirthdayFields = Record<'day' | 'month' | 'year', string>;

/** A date with its fields in range, the year set as written: `new Date`
 * with a year below 100 takes it for 19xx. */
function dateOf(year: number, month: number, day: number): Date | null {
  const d = new Date(2000, 0, 1);
  d.setFullYear(year, month - 1, day);
  return d.getMonth() === month - 1 && d.getDate() === day ? d : null;
}

/**
 * The day, month and year a vCard birthday names, without a year when the
 * card gives none; null for anything else, a year alone or a text value.
 *
 * The vCard forms are read here, and no text is parsed by `new Date`, which
 * makes up what a form leaves out: Chromium reads `--10-31` as 31 October
 * 2001, `--1031` as 1 January 1031 and `1985` as 1 January 1985.
 */
function birthdayParts(raw: string): { year?: number; month: number; day: number } | null {
  // A birthday with no year, `--1031` (RFC 6350) or `--10-31`, is a day and
  // a month; so is the year 0000 some address books put in its place. 2000
  // is a leap year, so it lets 29 February through.
  const yearless = /^(?:--|0000-?)(\d{2})-?(\d{2})(?:T.*)?$/.exec(raw);
  if (yearless) {
    const [month, day] = [Number(yearless[1]), Number(yearless[2])];
    return dateOf(2000, month, day) ? { month, day } : null;
  }
  // A date, `1990-05-15` or the basic `19900515`. A date-time is the date it
  // names, its time set aside: a birthday is a day, not a moment to move
  // into the reader's zone.
  const full = /^(\d{4})-?(\d{2})-?(\d{2})(?:T.*)?$/.exec(raw);
  if (!full) return null;
  const [year, month, day] = [Number(full[1]), Number(full[2]), Number(full[3])];
  return dateOf(year, month, day) ? { year, month, day } : null;
}

/** The editor's fields for a stored birthday: empty for one it cannot read. */
function birthdayFields(raw: string): BirthdayFields {
  const parts = birthdayParts(raw);
  return {
    day: parts ? String(parts.day) : '',
    month: parts ? String(parts.month) : '',
    year: parts?.year !== undefined ? String(parts.year).padStart(4, '0') : '',
  };
}

/**
 * The vCard value the editor's birthday fields make: `1985-10-31`, or
 * `--1031` (RFC 6350) without a year. '' when all three are empty, and null
 * while they make no date: a day without a month, a year still being typed,
 * 30 February.
 */
function writtenBirthday({ day, month, year }: BirthdayFields): string | null {
  year = year.trim();
  if (!day && !month && !year) return '';
  if (!day || !month || (year && !/^\d{4}$/.test(year))) return null;
  const [mm, dd] = [month.padStart(2, '0'), day.padStart(2, '0')];
  if (!year) return dateOf(2000, Number(month), Number(day)) ? `--${mm}${dd}` : null;
  return dateOf(Number(year), Number(month), Number(day)) ? `${year}-${mm}-${dd}` : null;
}

@customElement('alps-contact-view')
export class AlpsContactView extends LitElement {
  @property({ type: Object }) contact: any = null;
  @property({ type: Boolean }) isEditing = false;
  @property({ type: Boolean }) saving = false;
  @property({ type: Array }) uniqueCategories: string[] = [];
  @property({ type: Boolean }) isMobile = false;
  @property({ type: Number }) selectedCount = 0;
  @property({ type: Boolean }) allSelectedStarred = false;

  @consume({ context: i18nContext })
  i18nStore!: I18nStore;

  @consume({ context: composeContext })
  composeStore!: ComposeStore;

  @consume({ context: settingsContext, subscribe: true })
  settingsStore!: SettingsStore;

  @state() private editForm: any = {};
  /**
   * The birthday as its fields hold it. A date input cannot hold a birthday
   * without a year, and showed one as empty, as it did a date in the basic
   * form, `19851031`; a date picked there replaced it with a full one. So the
   * day, the month and the year, which may be left out, are fields of their
   * own. They may make no date for a moment, a month picked before its day,
   * and the form's birthday changes only when they make one.
   */
  @state() private birthday: BirthdayFields = { day: '', month: '', year: '' };
  @state() private newCategoryName = '';
  /** The "Discard changes?" question, open while the page waits on it. */
  @state() private askDiscard = false;
  private answerDiscard?: (discard: boolean) => void;
  /** The form as it opened, to tell whether anything has changed since. */
  private opened = '';

  private handleAddCategory() {
    const name = this.newCategoryName.trim();
    if (name) {
      this.dispatchEvent(new CustomEvent('update-categories', { detail: { category: name }, bubbles: true, composed: true }));
      this.newCategoryName = '';
      const popup = this.shadowRoot?.querySelector('alps-popup') as any;
      if (popup) popup.close();
    }
  }

  static styles = [
    motionStyles,
    popupStyles,
    css`
    :host {
      display: flex;
      flex-direction: column;
      height: 100%;
      background: var(--bg-primary, #ffffff);
    }
    
    .desktop-only {
      display: block;
    }
    @media (max-width: 768px) {
      .desktop-only {
        display: none !important;
      }
    }

    .empty-state {
      display: flex;
      align-items: center;
      justify-content: center;
      height: 100%;
      color: var(--text-muted, #9ca3af);
    }

    /* Decoration, drawn as alps-icon-btn draws its icon, without the button. */
    .selection-icon {
      display: flex;
      padding: 6px;
      margin-inline-end: 8px;
    }

    .selection-icon .icon {
      width: 18px;
      height: 18px;
      fill: currentColor;
    }

    .contact-detail-header {
      font-size: 24px;
      font-weight: 600;
      margin-bottom: 24px;
      text-align: center;
    }
    .contact-detail-email {
      font-size: 16px;
      color: var(--text-secondary, #4b5563);
      margin-bottom: 24px;
    }
    .edit-form {
      display: flex;
      flex-direction: column;
      gap: 16px;
      max-width: 400px;
      width: 100%;
      margin: 0 auto;
    }
    .edit-textarea {
      width: 100%;
      min-height: 80px;
      padding: 8px 12px;
      border: 1px solid var(--border-color, #d1d5db);
      border-radius: 6px;
      font-family: inherit;
      font-size: 14px;
      resize: vertical;
      box-sizing: border-box;
    }
    .multi-field-row {
      display: flex;
      gap: 8px;
      align-items: center;
    }
    .multi-field-row alps-input {
      flex: 1;
    }
    .birthday-label, .address-label {
      font-size: 13px;
      color: var(--text-secondary, #4b5563);
      margin-bottom: 6px;
    }
    .address-fields {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .birthday-fields > * {
      flex: 1;
      min-width: 0;
    }
    .birthday-fields .birthday-month {
      flex: 2;
    }
    .multi-field-type {
      height: 36px;
      padding: 0 8px;
      background: var(--bg-primary, #ffffff);
      border: 1px solid var(--border-color, #e5e7eb);
      border-radius: var(--input-radius, 6px);
      color: var(--text-primary, #111827);
      font-size: 13px;
      outline: none;
      cursor: pointer;
    }
    /* Focus as alps-select shows it. The transparent outline paints nothing
       here; forced colors, which drop the border colour and the shadow, give
       it a system colour. */
    .multi-field-type:focus,
    .new-category-input:focus {
      border-color: var(--accent-color, #005A9E);
      box-shadow: 0 0 0 2px rgba(0, 90, 158, 0.2);
      outline: 2px solid transparent;
    }
    .new-category-input {
      flex: 1;
      min-width: 0;
      padding: 4px 8px;
      background: var(--bg-primary, #ffffff);
      border: 1px solid var(--border-color, #e5e7eb);
      border-radius: 4px;
      color: var(--text-primary);
      font-size: 13px;
      outline: none;
    }
    .add-field-btn {
      align-self: flex-start;
      background: none;
      border: none;
      color: var(--link-color, var(--primary, #2563eb));
      font-size: 13px;
      cursor: pointer;
      padding: 2px 4px;
      margin-top: -8px;
      margin-bottom: 4px;
    }
    .add-field-btn:hover {
      text-decoration: underline;
    }
    .view-header {
      display: flex;
      flex-direction: column;
      align-items: center;
      margin-bottom: 32px;
    }
    .view-name {
      font-size: 24px;
      font-weight: 600;
      margin-top: 16px;
      margin-bottom: 4px;
      text-align: center;
      color: var(--text-primary);
    }
    .view-organization {
      font-size: 14px;
      color: var(--text-secondary, #6b7280);
      margin-bottom: 12px;
      text-align: center;
    }
    .view-categories {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      justify-content: center;
    }
    .category-pill {
      background: var(--bg-selected, #eff6ff);
      color: var(--accent-hover, #2563eb);
      padding: 4px 12px;
      border-radius: 16px;
      font-size: 12px;
      font-weight: 500;
    }
    .view-details {
      display: flex;
      flex-direction: column;
      gap: 16px;
      max-width: 400px;
      width: 100%;
      margin: 0 auto;
    }
    .detail-group {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    .detail-group:not(:last-child) {
      border-bottom: 1px solid var(--border-color, #e5e7eb);
      padding-bottom: 16px;
    }
    .group-label {
      font-size: 11px;
      font-weight: 400;
      color: var(--text-muted, #9ca3af);
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .group-value {
      font-size: 15px;
      color: var(--text-primary);
      word-break: break-word;
      white-space: pre-wrap;
    }
    .group-value a {
      color: var(--accent-hover, #2563eb);
      text-decoration: none;
    }
    .group-value a:hover {
      text-decoration: underline;
    }
    .view-categories alps-button {
      --btn-padding: 2px 8px;
    }

    .dropdown-item {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .heading {
      margin: 0;
      overflow: hidden;
      font-size: 16px;
      font-weight: 600;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      width: 100%;
    }
    .actions .delete {
      margin-inline-end: auto;
    }
  `];

  /** The edit ended with the focus in it, on Save or Cancel or a field. */
  private focusToPen = false;
  /** Save was pressed on a new contact with nothing typed: the name says
   * what Save needs, until something is typed. */
  @state() private nothingTyped = false;

  willUpdate(changedProperties: Map<string, any>) {
    // Anything typed, in any field, is something to save.
    if (this.nothingTyped && this.dirty) this.nothingTyped = false;
    // An edit ending takes the button or field that had the focus away with
    // it: the pen takes it then, as a task's does. Not when the focus is
    // somewhere else, in the list say.
    if (changedProperties.has('isEditing') && changedProperties.get('isEditing') && !this.isEditing) {
      this.focusToPen = hasFocusWithin(this) || focusIsLost();
    }
  }

  updated(changedProperties: Map<string, any>) {
    this.nameRegion();
    this.moveFocus(changedProperties);
    if (changedProperties.has('contact') || changedProperties.has('isEditing')) {
      // From the card each time editing STARTS, as well as on a different card:
      // editing the same card again kept the previous form, so after a refused
      // save and a cancel the form came back holding the refused values rather
      // than the version just read. A newer copy of the card being edited, its
      // version moved on by a star in the list, leaves the form as typed.
      const startedEditing = changedProperties.has('isEditing') && this.isEditing;
      const before = changedProperties.get('contact');
      const anotherNew = before?.isTemporary && this.contact?.isTemporary && before !== this.contact;
      if (this.contact && this.isEditing && (startedEditing || anotherNew || !this.editForm || this.editForm.path !== this.contact.path)) {
        this.editContact = this.contact;
        this.editUsername = activeUsername() ?? (this.settingsStore?.getState().loginUsername || '');
        this.editForm = { ...this.contact };
        this.birthday = birthdayFields(String(this.editForm.birthday || ''));
        if (Array.isArray(this.editForm.emails) && this.editForm.emails.length > 0) {
          this.editForm.emails = this.editForm.emails.map((e: any, i: number) => ({ ...e, id: e.id || `emails:${i}` }));
        } else if (this.editForm.email) {
          this.editForm.emails = [{ value: this.editForm.email, type: '', id: 'emails:0' }];
        } else {
          this.editForm.emails = [{ value: '', type: '', id: crypto.randomUUID() }];
        }
        if (Array.isArray(this.editForm.phones) && this.editForm.phones.length > 0) {
          this.editForm.phones = this.editForm.phones.map((p: any, i: number) => ({ ...p, id: p.id || `phones:${i}` }));
        } else if (this.editForm.phone) {
          this.editForm.phones = [{ value: this.editForm.phone, type: '', id: 'phones:0' }];
        } else {
          this.editForm.phones = [{ value: '', type: '', id: crypto.randomUUID() }];
        }
        this.opened = this.formState();
      }
    }
  }

  /**
   * A region named for what it shows, as a task's panel is: the contact, a
   * new one, or the contacts ticked. Empty, it is no region.
   */
  private nameRegion() {
    const t = (key: string, params?: Record<string, number>) => this.i18nStore?.t(key, params) ?? key;
    const label = this.selectedCount > 0 ? t('contacts.selectedContacts', { count: this.selectedCount })
      : this.contact?.isTemporary ? t('contacts.newContact')
      : this.contact ? this.contact.name || this.contact.email || t('contacts.unnamedContact')
      : '';
    if (!label) {
      this.removeAttribute('role');
      this.removeAttribute('aria-label');
      return;
    }
    if (this.getAttribute('role') !== 'region') this.setAttribute('role', 'region');
    if (this.getAttribute('aria-label') !== label) this.setAttribute('aria-label', label);
  }

  /**
   * An edit begun starts in the name, as a task's does in its title; one
   * ended hands the focus to the pen (see willUpdate).
   */
  private moveFocus(changedProperties: Map<string, any>) {
    if (changedProperties.has('isEditing') && this.isEditing && this.selectedCount === 0) {
      this.nothingTyped = false;
      const name = this.shadowRoot?.querySelector<AlpsInput>('.edit-form alps-input');
      if (name) void name.updateComplete.then(() => name.focus());
    }
    if (this.focusToPen) {
      this.focusToPen = false;
      const pen = this.shadowRoot?.querySelector<AlpsIconBtn>('.edit-btn');
      if (pen) void pen.updateComplete.then(() => pen.focus());
    }
  }

  /** The card the form was opened on, retained until its save is answered. */
  private editContact: any;
  private editUsername = '';
  /** An unsaved edit holds automatic reloads back, and the browser asks
   * before the tab goes. */
  readonly unsavedEdit = new UnsavedEditHold(this, () => this.dirty);

  disconnectedCallback() {
    super.disconnectedCallback();
    this.settleDiscard(false);
  }

  /**
   * What the form holds, to compare with what it opened with. An email or
   * phone row added and left empty is no change, nor is a field typed into
   * and emptied again.
   */
  private formState(): string {
    const form = this.editForm || {};
    const text = (value: unknown) => String(value ?? '');
    const filled = (list: any[] = []) => list.filter((p: any) => text(p.value).trim()).map((p: any) => [text(p.value), text(p.type)]);
    return JSON.stringify([
      ['name', 'nickname', 'organization', 'title', 'url', 'note', 'public_key'].map(field => text(form[field])),
      ADDRESS_PARTS.map(part => text(form.address_parts?.[part])),
      filled(form.emails), filled(form.phones), this.birthday,
    ]);
  }

  /** Whether the form holds a change not yet saved. */
  get dirty(): boolean {
    return this.isEditing && this.formState() !== this.opened;
  }

  /**
   * Whether the edit may be left: at once when nothing is unsaved, and
   * otherwise once the user agrees to discard the changes. Not while a save
   * is on its way.
   *
   * The page asks before it opens another card, a category or a new contact;
   * the view asks before its own Cancel and back.
   */
  confirmLeave(): Promise<boolean> {
    if (this.saving) return Promise.resolve(false);
    if (!this.dirty) return Promise.resolve(true);
    this.answerDiscard?.(false);
    this.askDiscard = true;
    return new Promise(resolve => { this.answerDiscard = resolve; });
  }

  private settleDiscard(discard: boolean) {
    this.askDiscard = false;
    const answer = this.answerDiscard;
    this.answerDiscard = undefined;
    answer?.(discard);
  }

  private async cancelEdit() {
    if (await this.confirmLeave()) this.dispatchEvent(new CustomEvent('cancel-edit'));
  }

  /**
   * The phone's back arrow: out of an edit, as Cancel does, and then out of
   * the card. A new contact has no stored card to go back to, and its Cancel
   * closes it.
   */
  private handleBack() {
    if (this.isEditing && this.selectedCount === 0) void this.cancelEdit();
    else this.dispatchEvent(new CustomEvent('close'));
  }

  /** Escape, which steps back as the arrow does. Ticked contacts have nothing
   * to close. The card has no close button: it stays beside the list, as a
   * message does beside its folder, until another is opened. */
  private handleEscape() {
    if (this.selectedCount === 0) this.handleBack();
  }

  private handleInput(field: string, value: unknown) {
    this.editForm = { ...this.editForm, [field]: value };
  }

  private handleAddressInput(part: keyof AddressParts, value: string) {
    this.handleInput('address_parts', { ...this.editForm.address_parts, [part]: value });
  }

  private handleBirthdayInput(field: keyof BirthdayFields, value: string) {
    this.birthday = { ...this.birthday, [field]: value };
    const written = writtenBirthday(this.birthday);
    // Compared with the stored birthday as the fields read it: a stored
    // `19851031` is not rewritten as `1985-10-31` when its year is typed again.
    if (written !== null && written !== writtenBirthday(birthdayFields(String(this.editForm.birthday || '')))) {
      this.handleInput('birthday', written);
    }
  }

  private handleMultiInput(field: 'emails' | 'phones', index: number, prop: 'value' | 'type', val: string) {
    const list = [...(this.editForm[field] || [])];
    if (list[index]) {
      list[index] = { ...list[index], [prop]: val };
      this.editForm = {
        ...this.editForm,
        [field]: list,
        ...(field === 'emails' ? { email: list[0]?.value || '' } : { phone: list[0]?.value || '' })
      };
    }
  }

  private addMultiField(field: 'emails' | 'phones') {
    const list = [...(this.editForm[field] || [])];
    list.push({ value: '', type: '', id: crypto.randomUUID() });
    this.editForm = { ...this.editForm, [field]: list };
    this.requestUpdate();
  }

  private removeMultiField(field: 'emails' | 'phones', index: number) {
    const list = [...(this.editForm[field] || [])];
    list.splice(index, 1);
    this.editForm = {
      ...this.editForm,
      [field]: list,
      ...(field === 'emails' ? { email: list[0]?.value || '' } : { phone: list[0]?.value || '' })
    };
  }

  private formatTypeLabel(type: string | undefined, defaultLabel: string): string {
    if (!type) return defaultLabel;
    const clean = type.toLowerCase();
    const map: Record<string, string> = {
      home: this.i18nStore?.t('contacts.typeHome') || 'Home',
      work: this.i18nStore?.t('contacts.typeWork') || 'Work',
      other: this.i18nStore?.t('contacts.typeOther') || 'Other',
      cell: this.i18nStore?.t('contacts.typeMobile') || 'Mobile',
      mobile: this.i18nStore?.t('contacts.typeMobile') || 'Mobile',
    };
    const prefix = map[clean] || (type.charAt(0).toUpperCase() + type.slice(1).toLowerCase());
    return `${prefix} ${defaultLabel}`;
  }

  /**
   * Save: the form goes to the page, which writes it and ends the edit once
   * the server has it. A form with nothing changed ends the edit with
   * nothing written.
   */
  private handleSave() {
    if (this.saving) return;
    if (!this.dirty) {
      if (!this.contact?.isTemporary) {
        this.dispatchEvent(new CustomEvent('cancel-edit'));
        return;
      }
      // Nothing to save yet: said beside the name, where the focus goes.
      this.nothingTyped = true;
      this.shadowRoot?.querySelector<AlpsInput>('.edit-form alps-input')?.focus();
      return;
    }
    this.dispatchEvent(Object.assign(new CustomEvent('save', {
      detail: this.editForm,
      bubbles: true,
      composed: true
    }), { sourceContact: this.editContact, sourceUsername: this.editUsername }));
  }

  private renderDetailRow(label: string, value: string, isEmail = false, isPhone = false) {
    if (!value) return '';
    
    let content = html`${value}`;
    // An address, a number or a link is written left to right in every
    // language; anything else takes the direction of its own text.
    let dir = 'auto';
    if (isEmail || label === 'Email Address' || label === 'Email' || label.endsWith('Email') || label.endsWith(this.i18nStore?.t('contacts.email') || 'Email')) {
      content = html`<a href="mailto:${value}" @click=${(e: Event) => {
        e.preventDefault();
        const formattedEmail = writtenAddress(this.contact?.name, value);
        this.composeStore?.openComposer({ to: [formattedEmail] });
      }}>${value}</a>`;
      dir = 'ltr';
    } else if (isPhone || label === 'Phone' || label.endsWith('Phone') || label.endsWith(this.i18nStore?.t('contacts.phone') || 'Phone')) {
      content = html`<a href="tel:${value}">${value}</a>`;
      dir = 'ltr';
    } else if (label === 'URL') {
      const url = value.startsWith('http') ? value : `https://${value}`;
      content = html`<a href=${url} target="_blank" rel="noopener noreferrer">${value}</a>`;
      dir = 'ltr';
    }

    return html`
      <div class="detail-group">
        <div class="group-label">${label}</div>
        <div class="group-value" dir=${dir}>${content}</div>
      </div>
    `;
  }

  private get isStarred() {
    // The banner's threshold: from the first tick the toolbar is about the ticked contacts.
    if (this.selectedCount > 0) {
      return this.allSelectedStarred;
    }
    return this.contact?.categories?.includes(CATEGORY_FAVORITES) || false;
  }

  private get formattedBirthday() {
    if (!this.contact?.birthday) return '';
    // What is not read as a date, a year alone or a text value, is shown as
    // written.
    const raw = String(this.contact.birthday);
    const dateFormat = this.settingsStore?.getState()?.dateFormat || 'auto';
    const parts = birthdayParts(raw);
    if (!parts) return raw;
    if (parts.year === undefined) return formatDayMonth(parts.month, parts.day, dateFormat);
    // That day where the reader is: read as UTC midnight, which west of UTC
    // is the evening before, the birthday showed a day early.
    return formatDateOnly(dateOf(parts.year, parts.month, parts.day)!, dateFormat);
  }

  /**
   * The postal address as the card shows it: its parts one to a line, as on
   * an envelope. On one line, as the server gives it too, a post office box
   * was left out, and a street that holds a comma could not be told from the
   * city after it.
   */
  private get shownAddress(): string {
    const parts: AddressParts | undefined = this.contact?.address_parts;
    if (!parts) return this.contact?.address || '';
    return ADDRESS_PARTS.map(part => (parts[part] || '').trim()).filter(Boolean).join('\n');
  }

  /**
   * The postal address part by part. Edited as one line, the server could
   * tell the parts apart again only while the line kept its shape: a part
   * added or emptied made the whole line the street, and the post office
   * box, which the line leaves out, was lost.
   */
  private renderAddress() {
    const t = (key: string) => this.i18nStore?.t(key) || '';
    const parts: AddressParts = this.editForm.address_parts || {};
    return html`
      <div role="group" aria-labelledby="address-label">
        <div class="address-label" id="address-label">${t('contacts.address')}</div>
        <div class="address-fields">
          ${ADDRESS_PARTS.map(part => html`
            <alps-input class="address-${part.replace('_', '-')}" placeholder=${t(ADDRESS_PART_LABELS[part])} label=${t(ADDRESS_PART_LABELS[part])}
              .value=${parts[part] || ''} @input=${(e: any) => this.handleAddressInput(part, e.target.value)}></alps-input>
          `)}
        </div>
      </div>
    `;
  }

  /** The birthday's day, month and year, in the order the date format puts them. */
  private renderBirthday() {
    const t = (key: string) => this.i18nStore?.t(key) || '';
    const monthName = new Intl.DateTimeFormat(this.i18nStore?.getIntlLanguage?.(), { month: 'long' });
    const numbers = (count: number, label: (n: number) => string) =>
      Array.from({ length: count }, (_, i) => ({ value: String(i + 1), label: label(i + 1) }));
    const day = html`<alps-select class="birthday-day" label=${t('contacts.birthdayDay')} .value=${this.birthday.day}
      .options=${[{ value: '', label: t('contacts.birthdayDay') }, ...numbers(31, String)]}
      @change=${(e: any) => this.handleBirthdayInput('day', e.target.value)}></alps-select>`;
    const month = html`<alps-select class="birthday-month" label=${t('contacts.birthdayMonth')} .value=${this.birthday.month}
      .options=${[{ value: '', label: t('contacts.birthdayMonth') }, ...numbers(12, m => monthName.format(new Date(2000, m - 1, 1)))]}
      @change=${(e: any) => this.handleBirthdayInput('month', e.target.value)}></alps-select>`;
    const year = html`<alps-input class="birthday-year" placeholder=${t('contacts.birthdayYear')} label=${t('contacts.birthdayYear')} .value=${this.birthday.year}
      @input=${(e: any) => this.handleBirthdayInput('year', e.target.value)}></alps-input>`;
    const byField = { year, month, day };
    const fields = dateFieldOrder(this.settingsStore?.getState()?.dateFormat || 'auto').map((field) => byField[field]);
    return html`
      <div role="group" aria-labelledby="birthday-label">
        <div class="birthday-label" id="birthday-label">${t('contacts.birthday')}</div>
        <div class="multi-field-row birthday-fields">${fields}</div>
      </div>
    `;
  }

  render() {
    if (!this.contact && !this.isEditing && this.selectedCount === 0) {
      return html`
        <div class="empty-state">${this.i18nStore?.t('contacts.selectContact')}</div>
      `;
    }

    // Ticked contacts take the pane over an edit, which waits beneath them.
    const editing = this.isEditing && this.selectedCount === 0;
    const isNew = !!this.contact?.isTemporary;
    return html`
      <alps-detail-panel ?back=${this.isMobile} backLabel=${this.i18nStore?.t('contacts.back') ?? ''}
        @panel-back=${this.handleBack} @panel-escape=${this.handleEscape}>
        ${editing ? html`
          <h2 slot="actions" class="heading">${this.i18nStore?.t(isNew ? 'contacts.newContact' : 'contacts.editContact')}</h2>
        ` : html`
        <alps-icon-btn slot="actions" title="${this.i18nStore?.t('contacts.delete')}" @click=${() => this.dispatchEvent(new CustomEvent('delete'))} icon="trash"></alps-icon-btn>
        
        <alps-popup slot="actions" align="end" @popup-close=${() => {}}>
          <alps-icon-btn slot="trigger" title="${this.i18nStore?.t('contacts.addToCategory')}" icon="folderOpen"></alps-icon-btn>
          
          <div style="padding: 8px; display: flex; gap: 8px; cursor: default; min-width: 200px;" @click=${(e: Event) => e.stopPropagation()}>
            <input
              type="text"
              class="new-category-input"
              placeholder="${this.i18nStore?.t('contacts.newCategory') || 'New Category'}" 
              .value=${this.newCategoryName} 
              @input=${(e: any) => this.newCategoryName = e.target.value}
              @keydown=${(e: KeyboardEvent) => {
                if (e.key === 'Enter' && !isComposingKey(e)) {
                  e.preventDefault();
                  this.handleAddCategory();
                }
              }}>
            <alps-button variant="normal" @click=${this.handleAddCategory} style="--btn-padding: 4px 12px; --btn-font-size: 13px;">${this.i18nStore?.t('contacts.add') || 'Add'}</alps-button>
          </div>
          
          ${(this.contact?.categories && this.contact.categories.length > 0) || this.uniqueCategories.length > 0 ? html`<div class="dropdown-divider"></div>` : ''}

          ${this.uniqueCategories.map(cat => {
            const isActive = this.contact?.categories?.includes(cat);
            return html`
              <button class="dropdown-item ${isActive ? 'active' : ''}" @click=${(e: Event) => {
                e.stopPropagation();
                this.dispatchEvent(new CustomEvent('update-categories', { detail: { category: cat }, bubbles: true, composed: true }));
              }}>
                ${isActive ? renderIcon('check') : html`<div style="width: 16px;"></div>`}
                <span class="item-text">${cat}</span>
              </button>
            `;
          })}

          ${this.contact?.categories && this.contact.categories.length > 0 ? html`
            ${this.uniqueCategories.length > 0 ? html`<div class="dropdown-divider"></div>` : ''}
            <button class="dropdown-item" @click=${() => {
              this.dispatchEvent(new CustomEvent('update-categories', { detail: { category: '' }, bubbles: true, composed: true }));
              const popup = this.shadowRoot?.querySelector('alps-popup') as any;
              if (popup) popup.close();
            }}>
              <span class="item-text" style="font-weight: 500;">${this.i18nStore?.t('contacts.uncategorized')}</span>
            </button>
          ` : ''}
        </alps-popup>

        <div slot="actions" class="toolbar-separator"></div>
        
        <alps-icon-btn slot="actions"
          title="${this.i18nStore?.t('contacts.toggleStar')}" 
          @click=${() => this.dispatchEvent(new CustomEvent('toggle-star'))} 
          icon=${this.isStarred ? 'starFourFill' : 'starFour'}
          ?active=${this.isStarred}
        ></alps-icon-btn>
        
        ${this.selectedCount > 0 ? '' : html`
          <alps-icon-btn slot="end" class="edit-btn"
            title=${this.i18nStore?.t('contacts.editContact')}
            @click=${() => this.dispatchEvent(new CustomEvent('edit'))}
            icon="pen"
          ></alps-icon-btn>
        `}
        `}

        ${this.selectedCount > 0 ? html`
          <div class="empty-state" style="flex-direction: column; gap: 16px;">
            <div class="selection-icon">${renderIcon('users')}</div>
            <span>${this.i18nStore?.t('contacts.selectedContacts', { count: this.selectedCount })}</span>
          </div>
        ` : html`
        <div class="view-header">
          <alps-avatar .name=${(this.isEditing ? (this.editForm.name || this.editForm.email) : (this.contact?.name || this.contact?.email)) || this.i18nStore?.t('contacts.unnamedContact') || ''} .email=${this.isEditing ? this.editForm.email : this.contact?.email} .src=${this.contact?.avatar || ''} .size=${100}></alps-avatar>
        </div>

        ${this.isEditing ? html`
          <div class="edit-form">
            <alps-input 
              placeholder="${this.i18nStore?.t('contacts.name')}" 
              .value=${this.editForm.name || ''} 
              .errorMessage=${this.nothingTyped ? this.i18nStore?.t('contacts.nothingToSave') : undefined}
              @input=${(e: any) => this.handleInput('name', e.target.value)}>
            </alps-input>
            <alps-input placeholder="${this.i18nStore?.t('contacts.nickname')}" .value=${this.editForm.nickname || ''} @input=${(e: any) => this.handleInput('nickname', e.target.value)}></alps-input>
            <alps-input placeholder="${this.i18nStore?.t('contacts.organization')}" .value=${this.editForm.organization || ''} @input=${(e: any) => this.handleInput('organization', e.target.value)}></alps-input>
            <alps-input placeholder="${this.i18nStore?.t('contacts.titleField')}" .value=${this.editForm.title || ''} @input=${(e: any) => this.handleInput('title', e.target.value)}></alps-input>

            ${(this.editForm.emails || []).map((em: any, index: number) => html`
              <div class="multi-field-row">
                <alps-input 
                  placeholder="${this.i18nStore?.t('contacts.email')}" 
                  type="email"
                  .value=${em.value || ''} 
                  @input=${(e: any) => this.handleMultiInput('emails', index, 'value', e.target.value)}>
                </alps-input>
                <select class="multi-field-type" .value=${em.type || ''} @change=${(e: any) => this.handleMultiInput('emails', index, 'type', e.target.value)}>
                  <option value="" ?selected=${!em.type}>${this.i18nStore?.t('contacts.typeDefault') || 'Default'}</option>
                  <option value="home" ?selected=${em.type?.toLowerCase() === 'home'}>${this.i18nStore?.t('contacts.typeHome') || 'Home'}</option>
                  <option value="work" ?selected=${em.type?.toLowerCase() === 'work'}>${this.i18nStore?.t('contacts.typeWork') || 'Work'}</option>
                  <option value="other" ?selected=${em.type?.toLowerCase() === 'other'}>${this.i18nStore?.t('contacts.typeOther') || 'Other'}</option>
                </select>
                ${(this.editForm.emails || []).length > 1 ? html`
                  <alps-icon-btn icon="trash" @click=${() => this.removeMultiField('emails', index)} title="${this.i18nStore?.t('contacts.delete')}"></alps-icon-btn>
                ` : ''}
              </div>
            `)}
            <button type="button" class="add-field-btn" @click=${() => this.addMultiField('emails')}>
              + ${this.i18nStore?.t('contacts.addEmail') || 'Add Email'}
            </button>

            ${(this.editForm.phones || []).map((ph: any, index: number) => html`
              <div class="multi-field-row">
                <alps-input 
                  placeholder="${this.i18nStore?.t('contacts.phone')}" 
                  .value=${ph.value || ''} 
                  @input=${(e: any) => this.handleMultiInput('phones', index, 'value', e.target.value)}>
                </alps-input>
                <select class="multi-field-type" .value=${ph.type || ''} @change=${(e: any) => this.handleMultiInput('phones', index, 'type', e.target.value)}>
                  <option value="" ?selected=${!ph.type}>${this.i18nStore?.t('contacts.typeDefault') || 'Default'}</option>
                  <option value="cell" ?selected=${ph.type?.toLowerCase() === 'cell' || ph.type?.toLowerCase() === 'mobile'}>${this.i18nStore?.t('contacts.typeMobile') || 'Mobile'}</option>
                  <option value="home" ?selected=${ph.type?.toLowerCase() === 'home'}>${this.i18nStore?.t('contacts.typeHome') || 'Home'}</option>
                  <option value="work" ?selected=${ph.type?.toLowerCase() === 'work'}>${this.i18nStore?.t('contacts.typeWork') || 'Work'}</option>
                  <option value="other" ?selected=${ph.type?.toLowerCase() === 'other'}>${this.i18nStore?.t('contacts.typeOther') || 'Other'}</option>
                </select>
                ${(this.editForm.phones || []).length > 1 ? html`
                  <alps-icon-btn icon="trash" @click=${() => this.removeMultiField('phones', index)} title="${this.i18nStore?.t('contacts.delete')}"></alps-icon-btn>
                ` : ''}
              </div>
            `)}
            <button type="button" class="add-field-btn" @click=${() => this.addMultiField('phones')}>
              + ${this.i18nStore?.t('contacts.addPhone') || 'Add Phone'}
            </button>

            ${this.renderAddress()}
            <alps-input placeholder="${this.i18nStore?.t('contacts.url')}" type="url" .value=${this.editForm.url || ''} @input=${(e: any) => this.handleInput('url', e.target.value)}></alps-input>
            ${this.renderBirthday()}
            <textarea class="edit-textarea" dir="auto" placeholder="${this.i18nStore?.t('contacts.notes')}" .value=${this.editForm.note || ''} @input=${(e: any) => this.handleInput('note', e.target.value)}></textarea>
            <textarea class="edit-textarea" dir="ltr" placeholder="${this.i18nStore?.t('contacts.publicKey') || 'GPG Public Key Block'}" .value=${this.editForm.public_key || ''} @input=${(e: any) => this.handleInput('public_key', e.target.value)} style="font-family: monospace; white-space: pre;"></textarea>
          </div>
        ` : html`
          <div class="view-header" style="margin-top: -32px;">
            <div class="view-name">
              ${this.contact.name || this.contact.email ? isolatedCaption(this.contact.name, this.contact.email) : this.i18nStore?.t('contacts.unnamedContact') || 'Unnamed Contact'} ${this.contact.nickname ? `(${this.contact.nickname})` : ''}
            </div>
            ${this.contact.organization || this.contact.title ? html`
              <div class="view-organization">
                <bdi>${[this.contact.title, this.contact.organization].filter(Boolean).join(', ')}</bdi>
              </div>
            ` : ''}
            ${this.contact.categories && this.contact.categories.length > 0 ? html`
              <div class="view-categories">
                ${this.contact.categories.map((cat: string) => html`<span class="category-pill"><bdi>${cat}</bdi></span>`)}
              </div>
            ` : ''}
          </div>
          <div class="view-details">
            ${(this.contact.emails && this.contact.emails.length > 0)
              ? this.contact.emails.map((e: any) => this.renderDetailRow(this.formatTypeLabel(e.type, this.i18nStore?.t('contacts.email') || 'Email'), e.value, true))
              : this.renderDetailRow(this.i18nStore?.t('contacts.email') || 'Email', this.contact.email, true)
            }
            ${(this.contact.phones && this.contact.phones.length > 0)
              ? this.contact.phones.map((p: any) => this.renderDetailRow(this.formatTypeLabel(p.type, this.i18nStore?.t('contacts.phone') || 'Phone'), p.value, false, true))
              : this.renderDetailRow(this.i18nStore?.t('contacts.phone') || 'Phone', this.contact.phone, false, true)
            }
            ${this.renderDetailRow(this.i18nStore?.t('contacts.address'), this.shownAddress)}
            ${this.renderDetailRow(this.i18nStore?.t('contacts.birthday'), this.formattedBirthday)}
            ${this.renderDetailRow(this.i18nStore?.t('contacts.url'), this.contact.url)}
            ${this.renderDetailRow(this.i18nStore?.t('contacts.notes'), this.contact.note)}
            ${this.renderDetailRow(this.i18nStore?.t('contacts.publicKey') || 'Public Key', this.contact.public_key)}
          </div>
        `}
        `}

        ${editing ? html`
          <div slot="footer" class="actions">
            ${isNew ? '' : html`
              <alps-button class="delete" variant="danger" ?disabled=${this.saving}
                @click=${() => this.dispatchEvent(new CustomEvent('delete'))}>${this.i18nStore?.t('contacts.delete')}</alps-button>
            `}
            <alps-button class="cancel" variant="text" ?disabled=${this.saving} @click=${this.cancelEdit}>${this.i18nStore?.t('contacts.cancel')}</alps-button>
            <alps-button class="save" variant="primary"
              ?busy=${this.saving}
              @click=${this.handleSave}>${this.i18nStore?.t('contacts.save')}</alps-button>
          </div>
        ` : ''}
      </alps-detail-panel>

      ${this.askDiscard ? html`
        <ui-confirm
          class="discard"
          heading=${this.i18nStore?.t('contacts.discardTitle') ?? ''}
          message=${this.i18nStore?.t('contacts.discardMessage') ?? ''}
          confirmText=${this.i18nStore?.t('contacts.discard') ?? ''}
          cancelText=${this.i18nStore?.t('contacts.keepEditing') ?? ''}
          isDanger
          @confirm=${() => this.settleDiscard(true)}
          @cancel=${() => this.settleDiscard(false)}
        ></ui-confirm>
      ` : ''}
    `;
  }
}
