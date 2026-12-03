import { allowConsoleErrors, expect, login, resetSettings, test, toast, USER } from './fixtures';

test.use({ locale: 'de-DE' });
test.beforeEach(async () => { await resetSettings(); });
test.afterEach(async ({ page }) => { await page.goto('about:blank'); await resetSettings(); });

test('the German sign-in countdown includes a German duration', async ({ page }) => {
  allowConsoleErrors(page, /429/);
  await page.route('**/session', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    await route.fulfill({ status: 429, json: { error: 'Too many login attempts', retry_after: 30 } });
  });
  await page.goto('/#/login');
  await page.locator('login-page #username').fill(USER.address);
  await page.locator('login-page #password').fill(USER.password);
  await page.locator('login-page button[type=submit]').click();
  await expect(page.locator('login-page .error-text')).toContainText(/Bitte warten \d+ Sekunden/);
});

test('a wrong current password is reported in German by the real server', async ({ page }) => {
  allowConsoleErrors(page, /403/);
  await login(page);
  await page.goto('/#/settings/password');
  const form = page.locator('alps-password-settings');
  await form.locator('input').nth(0).fill('not-the-current-password');
  await form.locator('input').nth(1).fill('unused-new-password');
  await form.locator('input').nth(2).fill('unused-new-password');
  await form.locator('alps-button').click();
  await expect(toast(page, 'Dieses Passwort ist nicht richtig.')).toBeVisible();
  await expect(form.locator('input').first()).toHaveValue('not-the-current-password');
});

test('the German password form shows and checks the minimum in Unicode code points', async ({ page }) => {
  const submittedPasswords: string[] = [];
  await page.route('**/password/policy', route => route.fulfill({ json: { min_length: 5 } }));
  await page.route('**/password/change', async route => {
    submittedPasswords.push(route.request().postDataJSON().password);
    await route.fulfill({ json: { code: 'password_changed' } });
  });
  await login(page);
  await page.goto('/#/settings/password');
  const form = page.locator('alps-password-settings');
  const inputs = form.locator('input');
  const submit = form.locator('alps-button');
  await expect(form.getByText('Das neue Passwort muss mindestens 5 Zeichen lang sein.')).toBeVisible();

  // The emoji takes two UTF-16 code units but counts as one character.
  await inputs.nth(0).fill(USER.password);
  await inputs.nth(1).fill('abc😀');
  await inputs.nth(2).fill('abc😀');
  await submit.click();
  await expect(toast(page, 'Das neue Passwort ist zu kurz. Geben Sie mindestens 5 Zeichen ein.')).toBeVisible();
  await expect(inputs.nth(1)).toHaveValue('abc😀');
  expect(submittedPasswords).toEqual([]);

  await inputs.nth(1).fill('abcd😀');
  await inputs.nth(2).fill('abcd😀');
  await submit.click();
  await expect(toast(page, 'Ihr Passwort wurde geändert.')).toBeVisible();
  expect(submittedPasswords).toEqual(['abcd😀']);
});

for (const answer of [
  {
    name: 'generic refusal',
    status: 400,
    body: { error: 'Password change rejected by server', code: 'password_change_rejected' },
    message: 'Ihr Passwort konnte nicht geändert werden. Bitte versuchen Sie es erneut.',
  },
  {
    name: 'command minimum',
    status: 400,
    body: { code: 'password_too_short' },
    message: 'Das neue Passwort ist zu kurz.',
  },
  {
    name: 'configured minimum',
    status: 400,
    body: { code: 'password_too_short', min_length: 30 },
    message: 'Das neue Passwort ist zu kurz. Geben Sie mindestens 30 Zeichen ein.',
  },
  {
    name: 'weak password',
    status: 400,
    body: { code: 'password_too_weak' },
    message: 'Das neue Passwort ist zu schwach. Wählen Sie ein stärkeres Passwort.',
  },
  {
    name: 'sign-in required',
    status: 200,
    body: { message: 'Password changed, but please log in again', code: 'reauthenticate' },
    message: 'Ihr Passwort wurde geändert. Bitte melden Sie sich erneut an.',
  },
]) {
  test(`the German password form translates ${answer.name}`, async ({ page }) => {
    if (answer.status >= 400) allowConsoleErrors(page, /status of 400/);
    await login(page);
    await page.route('**/password/change', route => route.fulfill({ status: answer.status, json: answer.body }));
    await page.goto('/#/settings/password');
    const form = page.locator('alps-password-settings');
    await form.locator('input').nth(0).fill(USER.password);
    await form.locator('input').nth(1).fill('unused-new-password');
    await form.locator('input').nth(2).fill('unused-new-password');
    await form.locator('alps-button').click();
    await expect(page.locator('alps-toast').getByText(answer.message, { exact: true })).toBeVisible();
  });
}
