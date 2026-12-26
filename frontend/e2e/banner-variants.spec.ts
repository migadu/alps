import { expect, login, test } from './fixtures';

for (const [mode, background, text, warning] of [
  ['light', '#ffffff', '#111827', '#8f4f00'],
  ['dark', '#111827', '#f9fafb', '#f59e0b'],
] as const) {
  test(`each banner has a surface of its own and no side edge in ${mode} mode`, async ({ page }) => {
    await login(page);
    const colors = await page.evaluate(async ({ mode, background, text, warning }) => {
      await customElements.whenDefined('alps-banner');
      const values: Record<string, { background: string; border: string; edge: string }> = {};
      for (const variant of ['info', 'privacy', 'encryption', 'warning', 'success', 'error']) {
        const banner = document.createElement('alps-banner') as HTMLElement & { updateComplete: Promise<unknown> };
        banner.setAttribute('variant', variant);
        banner.style.colorScheme = mode;
        banner.style.setProperty('--warning', warning);
        banner.style.setProperty('--bg-primary', background);
        banner.style.setProperty('--text-primary', text);
        banner.textContent = `${variant}: the request could not be completed`;
        document.body.appendChild(banner);
        await banner.updateComplete;
        const style = getComputedStyle(banner.shadowRoot!.querySelector('.banner')!);
        values[variant] = { background: style.backgroundColor, border: style.borderBottomColor, edge: style.borderInlineStartWidth };
        banner.remove();
      }
      return values;
    }, { mode, background, text, warning });
    expect(new Set(Object.values(colors).map(c => c.background)).size).toBe(6);
    expect(colors.error.border).not.toBe(colors.warning.border);
    expect(new Set(Object.values(colors).map(c => c.edge))).toEqual(new Set(['0px']));
  });
}

test('error banners honor semantic surface, border and text tokens', async ({ page }) => {
  await login(page);
  const colors = await page.evaluate(async () => {
    await customElements.whenDefined('alps-banner');
    const banner = document.createElement('alps-banner') as HTMLElement & { updateComplete: Promise<unknown> };
    banner.setAttribute('variant', 'error');
    banner.style.cssText = '--error-surface: rgb(255, 230, 230); --error-border: rgb(153, 27, 27); --error-text: rgb(127, 29, 29)';
    banner.textContent = 'This operation failed.';
    document.body.appendChild(banner);
    await banner.updateComplete;
    const style = getComputedStyle(banner.shadowRoot!.querySelector('.banner')!);
    const colors = { background: style.backgroundColor, border: style.borderBottomColor, text: style.color };
    banner.remove();
    return colors;
  });
  expect(colors).toEqual({ background: 'rgb(255, 230, 230)', border: 'rgb(153, 27, 27)', text: 'rgb(127, 29, 29)' });
});
