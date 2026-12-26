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

test("a bar keeps its size while its action is at work", async ({ page }) => {
  await login(page);
  const sizes = await page.evaluate(async () => {
    await customElements.whenDefined('alps-banner');
    type El = HTMLElement & { updateComplete: Promise<unknown>; busy: boolean };
    const banner = document.createElement('alps-banner') as El;
    banner.toggleAttribute('wraps', true);
    const button = Object.assign(document.createElement('alps-button') as El, { slot: 'action', textContent: 'Save Key' });
    banner.append('A public key is attached. Check its fingerprint with the sender.', button);
    document.body.appendChild(banner);
    const size = async (busy: boolean) => {
      button.busy = busy;
      await button.updateComplete;
      const { width, height } = button.getBoundingClientRect();
      return [banner.offsetHeight, width, height];
    };
    const found = [];
    // Through the widths where the text is about to wrap.
    for (let width = 300; width <= 620; width += 10) {
      banner.style.width = `${width}px`;
      await banner.updateComplete;
      found.push({ width, idle: await size(false), busy: await size(true) });
    }
    const spinner = button.shadowRoot!.querySelector('alps-loader')!.getBoundingClientRect();
    const box = button.getBoundingClientRect();
    banner.remove();
    return { found, offCentre: Math.abs(spinner.x + spinner.width / 2 - box.x - box.width / 2) };
  });
  for (const { width, idle, busy } of sizes.found) expect(busy, `${width}px wide`).toEqual(idle);
  expect(sizes.offCentre).toBeLessThan(1);
});
