/**
 * The fields of the calendar share dialog and of a contact, now shared ones.
 *
 * The share dialog's address and level were a native input and select in a
 * native form, which checked the address before sending it; the address is
 * checked by its alps-input now, and the dialog still opens on it. A
 * contact's types were native selects that matched a type in any case, and
 * a mobile number as a cell's; their alps-selects do as well.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, mount, shadow, waitFor } from './helpers/dom';
import { deepActiveElement } from '../src/utils/active-element';
import { I18nStore } from '../src/store/i18n-store';
import { calendarService } from '../../plugins/caldav/frontend/calendar-service';
import '../../plugins/caldav/frontend/calendar-share-dialog';
import '../../plugins/carddav/frontend/contact-view';

type El = HTMLElement & Record<string, any>;

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

/** Types into a field inside a shadow root, as a browser does. */
function type(field: HTMLInputElement | HTMLTextAreaElement, value: string) {
  field.value = value;
  field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
}

describe("the calendar share dialog's form", () => {
  async function dialog() {
    const el = await mount<El>('calendar-share-dialog', {
      calendar: { name: 'Work', description: '', path: '/calendar/work/' },
      sharees: [],
      i18nStore: new I18nStore(),
    });
    const email = shadow<El>(el, '#calendar-share-email');
    const access = shadow<El>(el, '#calendar-share-access');
    await Promise.all([email.updateComplete, access.updateComplete]);
    return { el, email, access, form: shadow<HTMLFormElement>(el, 'form') };
  }

  it('opens with the focus in the address field, as it did when that was a native input', async () => {
    const { email } = await dialog();
    await waitFor(() => deepActiveElement() === shadow(email, 'input'), 'the focus in the address field');
  });

  it('sends nothing for what is not an address', async () => {
    const change = vi.spyOn(calendarService, 'changeCalendarSharing');
    const { email, form } = await dialog();
    type(shadow<HTMLInputElement>(email, 'input'), 'teammate');
    form.requestSubmit();
    await Promise.resolve();
    expect(change).not.toHaveBeenCalled();
  });

  it('grants the address and the level picked, then starts again from an empty form', async () => {
    const change = vi.spyOn(calendarService, 'changeCalendarSharing').mockResolvedValue({ available: true, sharees: [] });
    const { el, email, access, form } = await dialog();
    type(shadow<HTMLInputElement>(email, 'input'), ' teammate@example.com ');
    const level = shadow<HTMLSelectElement>(access, 'select');
    level.value = 'read-write';
    level.dispatchEvent(new Event('change'));
    form.requestSubmit();
    await waitFor(() => change.mock.calls.length === 1, 'the grant');
    expect(change).toHaveBeenCalledWith('/calendar/work/', { email: 'teammate@example.com', access: 'read-write' });
    await waitFor(() => !el.busy && email.value === '', 'the form to be emptied');
    await el.updateComplete;
    await access.updateComplete;
    expect([email.value, access.value, level.value]).toEqual(['', 'read', 'read']);
  });
});

describe("a contact's address and number types", () => {
  it('are shown whatever case the card wrote them in, and a mobile number as Mobile', async () => {
    const el = await mount<El>('alps-contact-view', {
      i18nStore: { t: (key: string) => key, getLanguage: () => 'en', getIntlLanguage: () => 'en' },
      settingsStore: { getState: () => ({ dateFormat: 'YYYY-MM-DD' }) },
      contact: {
        name: 'Ada Lovelace', path: '/card/ada.vcf',
        emails: [{ value: 'ada@home.example', type: 'HOME' }],
        phones: [{ value: '+44 20 7946 0000', type: 'mobile' }],
      },
      isEditing: true,
    });
    await el.updateComplete;
    const menus = [...el.shadowRoot!.querySelectorAll<El>('alps-select.multi-field-type')];
    await Promise.all(menus.map((menu) => menu.updateComplete));
    expect(menus.map((menu) => shadow<HTMLSelectElement>(menu, 'select').value)).toEqual(['home', 'cell']);
  });
});
