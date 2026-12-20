/**
 * The edges a theme may give raised surfaces, buttons and fields.
 *
 * A menu, a dialog, a window or a toast floats over the page with an edge,
 * corners and a shadow of its own, and a button or a field has a border.
 * Each was written into its component, so a theme could change none of them:
 * in the Pixel theme the windows kept their thin lines, round corners and
 * soft shadows. They read theme tokens now, and fall back to what they drew
 * before, so a theme that sets none looks as it did. jsdom resolves no custom
 * properties, so the rules are read and resolved here.
 */
import { describe, expect, it } from 'vitest';
import type { CSSResult } from 'lit';
import { AlpsPopup } from '../src/components/alps-popup';
import { UIModal } from '../src/components/ui-modal';
import { SettingsWindow } from '../src/components/settings-window';
import { AlpsFloatingComposer } from '../src/components/alps-floating-composer';
import { AlpsAuthCard } from '../src/components/alps-auth-card';
import { AlpsAddressInput } from '../src/components/alps-address-input';
import { AlpsMessageComposer } from '../src/components/alps-message-composer';
import { AlpsToast } from '../src/components/toast-notification';
import { AlpsButton } from '../src/components/alps-button';
import { AlpsInput } from '../src/components/alps-input';
import { AlpsTextarea } from '../src/components/alps-textarea';
import { RawEditor } from '../../plugins/managesieve/frontend/raw-editor';
import { AlpsSelect } from '../src/components/alps-select';
import { LoginPage } from '../src/pages/login-page';
import { checkboxStyles } from '../src/utils/checkbox-styles';
import { LoginWebAuthnPage } from '../src/pages/login-webauthn-page';
import { CalendarZonePicker } from '../../plugins/caldav/frontend/calendar-zone-picker';
import { AlpsHeader } from '../src/components/alps-header';
import { AlpsSidebar } from '../src/components/alps-sidebar';
import { AlpsDetailPanel } from '../src/components/alps-detail-panel';
import { FolderList } from '../src/components/folder-list';
import { AlpsContactsCategories } from '../../plugins/carddav/frontend/contacts-categories';
import { MailboxPage } from '../src/pages/mailbox-page';
import { ContactsPage } from '../../plugins/carddav/frontend/contacts-page';
import { CalendarPage } from '../../plugins/caldav/frontend/calendar-page';
import { TasksPage } from '../../plugins/caldav/frontend/tasks-page';
import { THEME_BUNDLES, type ThemeBundle } from '../src/store/themes';

const cssText = (styles: unknown): string =>
  [styles].flat(Infinity).map((sheet) => (sheet as CSSResult).cssText).join('\n');

/** The declarations of the first rule for exactly `selector`, or of the last. */
function declarations(styles: unknown, selector: string, which: 'first' | 'last' = 'first'): Record<string, string> {
  const text = cssText(styles).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  // The last rule for a selector is the one the cascade keeps, where a
  // component's sheet comes after one it shares.
  const blocks = [...text.matchAll(new RegExp(`(?:^|})\\s*${escaped}\\s*\\{([^}]*)\\}`, 'g'))];
  const block = which === 'first' ? blocks[0] : blocks.at(-1);
  if (!block) throw new Error(`no rule for ${selector}`);
  return Object.fromEntries(block[1]!.split(';').map((d) => d.trim()).filter(Boolean).map((d) => {
    const at = d.indexOf(':');
    return [d.slice(0, at).trim(), d.slice(at + 1).trim().replace(/\s+/g, ' ')];
  }));
}

/** A value with every var() replaced, by the theme's value or the fallback. */
function resolve(value: string, theme?: ThemeBundle): string {
  const values: Record<string, string> = theme ? { ...theme.colors, ...theme.tokens } : {};
  let previous;
  do {
    previous = value;
    value = value.replace(/var\(--([\w-]+)(?:,\s*((?:[^()]|\([^()]*\))*))?\)/g,
      (_, name: string, fallback?: string) => values[name] ?? fallback ?? '');
  } while (value !== previous);
  return value;
}

const SOFT = 'rgba(95, 95, 95, 0.15) 0 4px 12px 0px';
const EDGE = '1px solid #e5e7eb';

/** Each raised surface, and the edge it had before themes could set one. */
const SURFACES = [
  { name: 'a menu', border: EDGE, styles: AlpsPopup.styles, selector: '.popup-content', radius: '6px', shadow: SOFT },
  { name: 'a dialog', border: EDGE, styles: UIModal.styles, selector: '.modal-card', radius: '8px', shadow: '0 8px 24px -6px rgba(0,0,0,0.15)' },
  { name: 'the Settings window', border: EDGE, styles: SettingsWindow.styles, selector: '.window-frame', radius: '8px', shadow: SOFT },
  { name: 'the composer', border: EDGE, styles: AlpsFloatingComposer.styles, selector: '.window-frame', radius: '8px 8px 0 0', shadow: SOFT },
  { name: 'the sign-in card', border: EDGE, styles: AlpsAuthCard.styles, selector: '.card', radius: '8px', shadow: SOFT },
  { name: 'the address suggestions', border: EDGE, styles: AlpsAddressInput.styles, selector: '.suggestions-dropdown', radius: '6px', shadow: SOFT },
  { name: "the editor's link menu", border: EDGE, styles: AlpsMessageComposer.styles, selector: '.bubble-menu-wrapper', radius: '6px', shadow: SOFT },
  { name: 'a toast', border: '1px solid rgba(255, 255, 255, 0.1)', styles: AlpsToast.styles, selector: '.toast-container', radius: '6px', shadow: '0 4px 12px rgba(0,0,0,0.15)' },
] as const;

/** Each button with an edge; `shape` is the rule its corners are in. */
const BUTTONS = [
  { name: 'a button', styles: AlpsButton.styles, selector: ':host([variant="normal"]) button', shape: 'button' },
  { name: 'a primary button', styles: AlpsButton.styles, selector: ':host([variant="primary"]) button', shape: 'button' },
  { name: 'a danger button', styles: AlpsButton.styles, selector: ':host([variant="danger"]) button', shape: 'button' },
  { name: 'the sign-in button', styles: LoginPage.styles, selector: '.submit-btn', shape: '.submit-btn' },
] as const;

const FIELDS = [
  { name: 'a text field', styles: AlpsInput.styles, selector: '.field' },
  { name: 'a text area', styles: AlpsTextarea.styles, selector: '.field' },
  { name: "the filter script's box", styles: RawEditor.styles, selector: '.code-area' },
  { name: 'an outlined address field', styles: AlpsAddressInput.styles, selector: ':host([outlined]) .address-container' },
  { name: 'a select', styles: AlpsSelect.styles, selector: 'select' },
  { name: 'the sign-in fields', styles: LoginPage.styles, selector: '.field' },
  { name: 'the recovery code field', styles: LoginWebAuthnPage.styles, selector: '.field' },
  { name: 'the time zone search', styles: CalendarZonePicker.styles, selector: '.field' },
] as const;

/** The lines between panes, each in the rule that draws it. */
const PANE_EDGES = [
  { name: 'the header', styles: AlpsHeader.styles, selector: ':host', side: 'border-bottom' },
  { name: 'the sidebar', styles: AlpsSidebar.styles, selector: '.sidebar', side: 'border-inline-end' },
  { name: 'the message list', styles: MailboxPage.styles, selector: '.layout-vertical .message-list-pane', side: 'border-inline-end' },
  { name: 'the message list over the reader', styles: MailboxPage.styles, selector: '.layout-horizontal .message-list-pane', side: 'border-bottom' },
  { name: 'the contact list', styles: ContactsPage.styles, selector: '.contact-list-pane', side: 'border-inline-end' },
  { name: 'a panel beside the calendar', styles: CalendarPage.styles, selector: 'task-panel, event-panel, calendar-event-editor', side: 'border-inline-start' },
  { name: 'a panel beside the tasks', styles: TasksPage.styles, selector: 'task-panel', side: 'border-inline-start' },
  { name: "the settings window's sections", styles: SettingsWindow.styles, selector: '.sections', side: 'border-inline-end' },
] as const;

const PIXEL = [THEME_BUNDLES['pixel-light']!, THEME_BUNDLES['pixel-dark']!];
const OTHERS = Object.values(THEME_BUNDLES).filter((theme) => !theme.id.startsWith('pixel-'));

describe('a theme that sets no edges', () => {
  it('is every theme but Pixel', () => {
    const EDGES = /^(raised-|btn-border|btn-shadow|btn-pressed|btn-corner|input-border|checkbox-|pane-|chrome-|pill-|round-|edge-shadow|lift-shadow)/;
    for (const theme of OTHERS) expect(Object.keys(theme.tokens ?? {}).filter((key) => EDGES.test(key)), theme.id).toEqual([]);
  });

  it.each(SURFACES)('leaves $name the edge it had', ({ styles, selector, border, radius, shadow }) => {
    const rule = declarations(styles, selector);
    expect(resolve(rule['border']!)).toBe(border);
    expect(resolve(rule['border-radius']!)).toBe(radius);
    expect(resolve(rule['box-shadow']!)).toBe(shadow);
  });

  it.each(BUTTONS)('leaves $name a 1px border, round corners and no shadow', ({ styles, selector, shape }) => {
    const rule = declarations(styles, selector);
    expect(resolve(rule['border']!)).toMatch(/^1px solid /);
    expect(resolve(declarations(styles, shape)['corner-shape']!)).toBe('round');
    expect(resolve(rule['box-shadow']!)).toBe('none');
  });

  it("draws a menu's arrow toward what opened it", () => {
    expect(resolve(declarations(AlpsPopup.styles, '.popup-content::before, .popup-content::after')['display']!)).toBe('block');
  });

  it('presses a button as before', () => {
    expect(resolve(declarations(AlpsButton.styles, 'button:active:not(:disabled)')['transform']!)).toBe('scale(0.98)');
  });

  it.each(FIELDS)('leaves $name a 1px border', ({ styles, selector }) => {
    expect(resolve(declarations(styles, selector)['border']!)).toBe('1px solid #e5e7eb');
  });

  it.each(PANE_EDGES)('leaves $name its 1px line', ({ styles, selector, side }) => {
    expect(resolve(declarations(styles, selector)[side]!)).toMatch(/^1px solid/);
  });
});

describe.each(PIXEL)('$name', (theme) => {
  const ink = theme.tokens!['raised-border-color'];

  it.each(SURFACES)('gives $name square corners, a 2px edge and a hard shadow', ({ styles, selector }) => {
    const rule = declarations(styles, selector);
    expect(resolve(rule['border']!, theme)).toBe(`2px solid ${ink}`);
    expect(resolve(rule['border-radius']!, theme)).toMatch(/^0( 0)*$/);
    expect(resolve(rule['box-shadow']!, theme)).toMatch(/^4px 4px 0 0 #[0-9a-f]{6}$/);
  });

  it.each(BUTTONS)('gives $name a 2px edge, notched corners and a hard shadow', ({ styles, selector, shape }) => {
    const rule = declarations(styles, selector);
    const corners = declarations(styles, shape);
    expect(resolve(rule['border']!, theme)).toMatch(/^2px solid #[0-9a-f]{6}$/);
    expect(resolve(rule['box-shadow']!, theme)).toMatch(/^2px 2px 0 0 #[0-9a-f]{6}$/);
    // The notch is one pixel of the edge: as deep as the edge is wide. A
    // deeper one steps inward, and the edge breaks at the step.
    expect(resolve(corners['corner-shape']!, theme)).toBe('notch');
    expect(resolve(corners['border-radius']!, theme)).toBe(resolve(rule['border']!, theme).split(' ')[0]);
  });

  it('draws a menu as a plain box, without the arrow', () => {
    expect(resolve(declarations(AlpsPopup.styles, '.popup-content::before, .popup-content::after')['display']!, theme)).toBe('none');
  });

  it('presses a button into its shadow, and lays a disabled one flat', () => {
    const pressed = declarations(AlpsButton.styles, 'button:active:not(:disabled)');
    expect(resolve(pressed['transform']!, theme)).toBe('translate(2px, 2px)');
    // A variant casts the shadow from :host([variant]) button, which outranks
    // button:active and button:disabled: the rule that takes it away is as
    // specific, and comes after every variant.
    const flat = ':host button:active:not(:disabled), :host button:disabled';
    expect(declarations(AlpsButton.styles, flat)['box-shadow']).toBe('none');
    const text = cssText(AlpsButton.styles).replace(/\s+/g, ' ');
    for (const { selector } of BUTTONS.filter((b) => b.styles === AlpsButton.styles)) {
      expect(text.indexOf(flat)).toBeGreaterThan(text.lastIndexOf(selector));
    }
  });

  it.each(FIELDS)('gives $name a 2px edge', ({ styles, selector }) => {
    expect(resolve(declarations(styles, selector)['border']!, theme)).toMatch(/^2px solid #[0-9a-f]{6}$/);
  });

  it.each(PANE_EDGES)('draws no line beside $name', ({ styles, selector, side }) => {
    expect(resolve(declarations(styles, selector)[side]!, theme)).toMatch(/^0(px)? solid/);
  });

  // With no line, each area is told by its ground: the header and sidebars,
  // a pane beside the content, and the content, each its own.
  it('tells the panes apart by their grounds', () => {
    const chrome = resolve(declarations(AlpsSidebar.styles, '.sidebar')['background-color']!, theme);
    expect(resolve(declarations(AlpsHeader.styles, ':host')['background']!, theme)).toBe(chrome);
    // What the sidebars hold paints its own ground, which is the chrome's too.
    for (const styles of [FolderList.styles, AlpsContactsCategories.styles]) {
      expect(resolve(declarations(styles, '.sidebar-wrapper', 'last')['background-color']!, theme)).toBe(chrome);
    }
    const pane = resolve(declarations(MailboxPage.styles, '.pane.message-list-pane')['background']!, theme);
    expect(resolve(declarations(ContactsPage.styles, '.contact-list-pane')['background']!, theme)).toBe(pane);
    // A panel beside the calendar or the tasks takes the pane's ground; a
    // contact, the main content of its page, keeps the content's.
    const panel = declarations(CalendarPage.styles, 'task-panel, event-panel, calendar-event-editor')['--detail-bg']!;
    expect(resolve(panel, theme)).toBe(pane);
    expect(resolve(declarations(TasksPage.styles, 'task-panel')['--detail-bg']!, theme)).toBe(pane);
    expect(declarations(AlpsDetailPanel.styles, ':host')['background']).toMatch(/^var\(--detail-bg, var\(--bg-primary/);
    const content = theme.colors['bg-primary'];
    expect(new Set([chrome, pane, content]).size).toBe(3);
  });

  it("draws a tick box of its own: square, with a field's 2px edge, and a tick when ticked", () => {
    const box = declarations(checkboxStyles, ":where(input[type='checkbox'])");
    expect(resolve(box['appearance']!, theme)).toBe('none');
    expect(resolve(box['border']!, theme)).toBe(`2px solid ${theme.tokens!['input-border-color']}`);
    expect(resolve(box['border-radius']!, theme)).toBe('0');
    const ticked = declarations(checkboxStyles, ":where(input[type='checkbox']:checked)");
    expect(resolve(ticked['background-image']!, theme)).toMatch(/^url\("data:image\/svg\+xml,/);
  });
});
