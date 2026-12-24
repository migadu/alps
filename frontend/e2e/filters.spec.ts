// Server-side mail filters (Settings → Filters).
//
// alps edits ONE Sieve script on the account's ManageSieve server: the active
// one, whatever its name. The visual editor compiles its rules into that script
// (carrying the rules themselves in a comment, so they can be read back), and
// the raw editor edits the script text directly. Saving uploads the script and
// activates it; saving no rules at all switches filtering off.
//
// What only a browser test against the real stack can prove:
//
//  1. What the editors emit is what the server accepts, and it is stored AND
//     active — checked by asking the ManageSieve server itself, not alps.
//  2. The stored script really filters: the server runs it on delivery, so a
//     rule built here moves a delivered message into its folder.
//  3. A script the server refuses is refused on save as well as on Validate,
//     the refusal names the offending position, and the stored script is left
//     as it was.
//  4. A script written by another Sieve client is shown as it is and edited in
//     place, never hidden behind "No rules defined." or replaced by a second
//     script.
//  5. Rules switched off from another client, which the page does not show,
//     are not replaced by a rule saved there: they are kept, switched off.
//  6. Each field shows what its rule holds. Which entry a select is on, after
//     its entries were redrawn in place or for a value none of them carries,
//     is the browser's own doing.
//
// Selector note: buttons are addressed by ROLE + accessible name. `alps-button`
// renders a real `<button>` in its shadow root, so a role locator lands on the
// NATIVE control, whose `disabled` the browser honours and Playwright's
// actionability check waits for. The icon buttons have no text; their `title`
// is their name.

import type { Locator, Page } from "@playwright/test";
import { SieveCompiler } from "../../plugins/managesieve/frontend/sieve-compiler";
import { allowConsoleErrors, deliver, expect, login, resetSieve, test, toast } from "./fixtures";
import { storeActiveScript, storeSwitchedOffScript, storedScripts } from "./sieve-server";

let counter = 0;
const uniqueMarker = () => `filter-${Date.now()}-${String(counter++).padStart(2, "0")}`;

/** A folder every account has, and not the Inbox: filing into it is visible. */
const FOLDER = "Archive";

/** Reports `3:1: … unsupported command: fileintoo` — a position that is neither
 * the first line nor the last, so a hardcoded or off-by-one position shows. */
const INVALID = 'require ["fileinto"];\n\nfileintoo "Junk";\n';
/** The parts of the verdict these tests pin: where, and the token echoed back.
 * The prose around them is the parser's to reword. */
const POSITION = "3:1";
const OFFENDER = "fileintoo";

// ---------------------------------------------------------------------------
// The page.
// ---------------------------------------------------------------------------

const settings = (page: Page) => page.locator("alps-managesieve-page");
const visual = (page: Page) => page.locator("alps-visual-editor");
const raw = (page: Page) => page.locator("alps-raw-editor");

const rules = (page: Page) => visual(page).locator(".rule-card");
const emptyState = (page: Page) => visual(page).getByText("No rules defined.", { exact: true });
const newRuleBtn = (page: Page) => visual(page).getByRole("button", { name: "New Rule", exact: true });
const rawSwitchBtn = (page: Page) => visual(page).getByRole("button", { name: "Raw Editor", exact: true });
/** Rendered only while the rules differ from what was last loaded or saved. */
const saveRulesBtn = (page: Page) => visual(page).getByRole("button", { name: "Save", exact: true });

const script = (page: Page) => raw(page).locator("textarea");
const validateBtn = (page: Page) => raw(page).getByRole("button", { name: "Validate", exact: true });
const saveScriptBtn = (page: Page) => raw(page).getByRole("button", { name: "Save", exact: true });

const confirmDialog = (page: Page) => page.locator("ui-confirm");

/** A rule's controls. The selects carry no label of their own, so they are
 * addressed by the row they sit in: the first condition row holds the "all /
 * any" choice, each one after it a condition; each action row an action. */
const condition = (rule: Locator, index = 0) => rule.locator(".condition-row").nth(index + 1);
const action = (rule: Locator, index = 0) => rule.locator(".action-row").nth(index);
const select = (row: Locator, index: number) => row.locator("alps-select select").nth(index);
const conditionValue = (rule: Locator, index = 0) => condition(rule, index).locator("alps-input input");

/** Signs in, opens Filters, and waits for the editor to replace the loader. */
async function openFilters(page: Page): Promise<void> {
  await login(page);
  await page.goto("/#/settings/managesieve");
  await expect(newRuleBtn(page).or(script(page))).toBeVisible();
}

/** Adds a rule, "Subject contains `marker` → move to `folder`", through the
 * editor's own controls, choosing every option by the label a user reads. */
async function addRule(page: Page, marker: string, folder = FOLDER): Promise<Locator> {
  await newRuleBtn(page).click();
  const rule = rules(page).last();
  await select(condition(rule), 0).selectOption({ label: "Subject" });
  await select(condition(rule), 1).selectOption({ label: "Contains" });
  await conditionValue(rule).fill(marker);
  await select(action(rule), 0).selectOption({ label: "Move to folder" });
  // The folder list arrives from its own request, possibly after the rule.
  await expect(select(action(rule), 1).locator(`option[value="${folder}"]`)).toBeAttached();
  await select(action(rule), 1).selectOption(folder);
  return rule;
}

const isScriptPut = (method: string, url: string) =>
  method === "PUT" && new URL(url).pathname === "/managesieve/script";

/** Clicks `button` and hands back the answer to the script upload it sends. */
async function clickAndAwaitSave(page: Page, button: Locator) {
  const put = page.waitForResponse((r) => isScriptPut(r.request().method(), r.url()));
  await button.click();
  return put;
}

/** Saves the visual rules and waits for the server to have them. */
async function saveRules(page: Page): Promise<void> {
  const response = await clickAndAwaitSave(page, saveRulesBtn(page));
  expect(response.status()).toBe(200);
  await expect(saveRulesBtn(page)).toHaveCount(0);
}

/** Swaps the visual editor for the raw one, through its confirmation. */
async function switchToRaw(page: Page): Promise<void> {
  await rawSwitchBtn(page).click();
  await confirmDialog(page).getByRole("button", { name: "Switch", exact: true }).click();
  await expect(confirmDialog(page)).toHaveCount(0);
  await expect(script(page)).toBeVisible();
}

/** Opens the raw editor the way a user reaches it from an empty account. */
async function openRawEditor(page: Page): Promise<void> {
  await openFilters(page);
  await newRuleBtn(page).click();
  await switchToRaw(page);
}

/** Opens a folder freshly: a reload makes the list ask the server again rather
 * than answer from what this session already fetched. */
async function openFolder(page: Page, folder: string): Promise<Locator> {
  await page.goto(`/#/mailbox/${folder}`);
  await page.reload();
  const list = page.locator("alps-message-list");
  await expect(list).toBeVisible();
  return list;
}

// Every script this file stores is ACTIVE while it exists, and an active script
// decides where mail lands for every spec that runs after this one.
test.afterEach(async () => {
  await resetSieve();
});

// --- The visual editor -----------------------------------------------------

test("a rule built in the visual editor is saved and becomes the active script", async ({ page }) => {
  const marker = uniqueMarker();
  await openFilters(page);
  await expect(emptyState(page)).toBeVisible();

  const rule = await addRule(page, marker);
  await expect(conditionValue(rule)).toHaveValue(marker);

  const response = await clickAndAwaitSave(page, saveRulesBtn(page));
  expect(response.status()).toBe(200);
  // What was uploaded is the compile of THESE rules.
  const sent = response.request().postDataJSON() as { content: string };
  expect(sent.content).toContain(`header :contains "Subject" "${marker}"`);
  expect(sent.content).toContain(`fileinto :create "${FOLDER}"`);

  await expect(toast(page, "Rules saved and activated.")).toBeVisible();
  // Nothing left unsaved: Save is offered only while the rules differ from
  // what the server has.
  await expect(saveRulesBtn(page)).toHaveCount(0);

  // Stored AND active is the server's state, so it is the server that is asked.
  const active = (await storedScripts()).filter((s) => s.active);
  expect(active).toHaveLength(1);
  expect(active[0].content).toBe(sent.content);
});

test("a saved rule files matching mail into its folder", async ({ page }) => {
  const marker = uniqueMarker();
  await openFilters(page);
  await addRule(page, marker);
  await saveRules(page);

  // Sieve runs on delivery, so this is the rule doing its job, not alps.
  const filed = `${marker} is filed`;
  const unfiled = `Unfiled ${Date.now()}`;
  await deliver({ subject: filed });
  await deliver({ subject: unfiled });

  const archive = await openFolder(page, FOLDER);
  await expect(archive.getByText(filed)).toBeVisible();

  // The message that did not match is in the Inbox — asserted first, so the
  // absence below is about a list that has loaded.
  const inbox = await openFolder(page, "INBOX");
  await expect(inbox.getByText(unfiled)).toBeVisible();
  await expect(inbox.getByText(filed)).toHaveCount(0);
});

test("saved rules come back after a reload and can be edited in place", async ({ page }) => {
  const first = uniqueMarker();
  const second = uniqueMarker();
  await openFilters(page);
  await addRule(page, first);
  await saveRules(page);

  // The rules are read back from the stored script, with their values.
  await page.reload();
  await expect(rules(page)).toHaveCount(1);
  const rule = rules(page).first();
  await expect(conditionValue(rule)).toHaveValue(first);
  await expect(select(action(rule), 1)).toHaveValue(FOLDER);
  // A rule as loaded is not an unsaved change.
  await expect(saveRulesBtn(page)).toHaveCount(0);

  await conditionValue(rule).fill(second);
  await saveRules(page);

  // Edited, not added to: the active script holds the new value only.
  const [active] = (await storedScripts()).filter((s) => s.active);
  expect(active.content).toContain(`"${second}"`);
  expect(active.content).not.toContain(`"${first}"`);

  await page.reload();
  await expect(rules(page)).toHaveCount(1);
  await expect(conditionValue(rules(page).first())).toHaveValue(second);
});

// An action changed to another kind was left with nothing, whatever the kind.
// Changed back to "Move to folder" it had no folder, under a picker that showed
// the first folder as chosen: there was nothing left to pick, and the rule was
// saved filing into a folder with no name.
test("an action changed to another kind and back files into the folder its picker shows", async ({ page }) => {
  const marker = uniqueMarker();
  await openFilters(page);
  await newRuleBtn(page).click();
  const rule = rules(page).last();
  await conditionValue(rule).fill(marker);
  // The folder list arrives from its own request, possibly after the rule.
  await expect(select(action(rule), 1).locator(`option[value="${FOLDER}"]`)).toBeAttached();

  await select(action(rule), 0).selectOption({ label: "Redirect to email" });
  await expect(select(action(rule), 1)).toHaveCount(0);
  await select(action(rule), 0).selectOption({ label: "Move to folder" });

  // Whichever folder the account lists first: what counts is that the one
  // shown is the one saved.
  const shown = await select(action(rule), 1).inputValue();
  expect(shown).not.toBe("");

  const response = await clickAndAwaitSave(page, saveRulesBtn(page));
  expect(response.status()).toBe(200);
  const sent = response.request().postDataJSON() as { content: string };
  expect(sent.content).toContain(`fileinto :create "${shown}";`);
  const [active] = (await storedScripts()).filter((s) => s.active);
  expect(active.content).toBe(sent.content);
});

// The picker has an entry for each folder, and a select with no entry for its
// value shows its first. A rule filed into a folder that is not in the list,
// one deleted or renamed since, opened under the first folder's name.
test("a rule filed into a folder that is no longer listed shows that folder until another is picked", async ({ page }) => {
  const marker = uniqueMarker();
  const gone = `Gone-${marker}`;
  await storeActiveScript(
    "filed-elsewhere",
    SieveCompiler.compile({
      rules: [
        {
          id: "gone",
          matchType: "all",
          conditions: [{ field: "Subject", operator: "contains", value: marker }],
          actions: [{ type: "fileinto", value: gone }],
        },
      ],
    }),
  );

  await openFilters(page);
  const folder = select(action(rules(page).first()), 1);
  // The folder list arrives from its own request, possibly after the rule.
  await expect(folder.locator(`option[value="${FOLDER}"]`)).toBeAttached();
  await expect(folder).toHaveValue(gone);
  // A rule as loaded is not an unsaved change.
  await expect(saveRulesBtn(page)).toHaveCount(0);

  await folder.selectOption(FOLDER);
  await expect(folder).toHaveValue(FOLDER);
  // Offered only while the rule held it.
  await expect(folder.locator(`option[value="${gone}"]`)).toHaveCount(0);
  await saveRules(page);
  const [active] = (await storedScripts()).filter((s) => s.active);
  expect(active.content).toContain(`fileinto :create "${FOLDER}";`);
  expect(active.content).not.toContain(gone);
});

// A condition is drawn in the fields of one removed above it, and the select
// there stayed on the entry beside the one that was picked for the condition
// removed: an operator read "Over" for a condition that held "Under".
test("a condition shows the operator it holds once the condition above it is removed", async ({ page }) => {
  await openFilters(page);
  await newRuleBtn(page).click();
  const rule = rules(page).last();
  await select(condition(rule, 0), 1).selectOption({ label: "Does not contain" });
  await condition(rule, 0).getByRole("button", { name: "Add", exact: true }).click();
  await select(condition(rule, 1), 0).selectOption({ label: "Size" });
  await select(condition(rule, 1), 1).selectOption({ label: "Under" });
  await conditionValue(rule, 1).fill("5M");

  await condition(rule, 0).getByRole("button", { name: "Remove", exact: true }).click();

  await expect(conditionValue(rule, 0)).toHaveValue("5M");
  await expect(select(condition(rule, 0), 0)).toHaveValue("Size");
  await expect(select(condition(rule, 0), 1)).toHaveValue("under");
  // What it shows is what is saved.
  const response = await clickAndAwaitSave(page, saveRulesBtn(page));
  expect(response.status()).toBe(200);
  const sent = response.request().postDataJSON() as { content: string };
  expect(sent.content).toContain("size :under 5M");
});

test("removing every rule turns filtering off", async ({ page }) => {
  const marker = uniqueMarker();
  await openFilters(page);
  await addRule(page, marker);
  await saveRules(page);
  expect((await storedScripts()).some((s) => s.active)).toBe(true);

  // Removing the rule is an edit like any other: nothing changes on the server
  // until it is saved.
  await rules(page).first().getByRole("button", { name: "Delete Rule", exact: true }).click();
  await expect(emptyState(page)).toBeVisible();
  expect((await storedScripts()).some((s) => s.active)).toBe(true);

  const response = await clickAndAwaitSave(page, saveRulesBtn(page));
  expect(response.status()).toBe(200);
  await expect(toast(page, "Rules deactivated.")).toBeVisible();

  // The server has no active script left — listed positively first, so the
  // check below is about a real listing.
  const scripts = await storedScripts();
  expect(scripts.length).toBeGreaterThan(0);
  expect(scripts.filter((s) => s.active)).toEqual([]);
  // Emptied too, so that it is not taken for rules switched off elsewhere,
  // which a later save keeps.
  expect(scripts.map((s) => s.content)).toEqual([""]);

  // And filtering really is off: mail the rule would have filed stays put.
  const subject = `${marker} stays`;
  await deliver({ subject });
  const inbox = await openFolder(page, "INBOX");
  await expect(inbox.getByText(subject)).toBeVisible();

  await page.goto("/#/settings/managesieve");
  await expect(emptyState(page)).toBeVisible();
  await expect(rules(page)).toHaveCount(0);
});

// Filters paused from another client, or by an administrator, leave their
// script stored with none active. The page reads only the active script, so it
// shows no rules, and a rule saved there replaced the paused ones unseen.
test("rules switched off elsewhere are kept when a rule is saved", async ({ page }) => {
  const paused = uniqueMarker();
  const added = uniqueMarker();
  const written = [
    'require ["fileinto"];',
    `if header :contains "Subject" "${paused}" {`,
    '\tfileinto "Junk";',
    "}",
    "",
  ].join("\n");
  await storeSwitchedOffScript("alps-filters", written);

  await openFilters(page);
  await expect(emptyState(page)).toBeVisible();
  await addRule(page, added);
  await saveRules(page);

  // The paused rules are as they were, and still switched off.
  const scripts = await storedScripts();
  expect(scripts.find((s) => s.name === "alps-filters")).toEqual({
    name: "alps-filters",
    active: false,
    content: written,
  });
  // The rule saved is in a script of its own, the one switched on.
  const active = scripts.filter((s) => s.active);
  expect(active).toHaveLength(1);
  expect(active[0].content).toContain(`"${added}"`);
  expect(active[0].content).not.toContain(`"${paused}"`);
});

test("switching to the raw editor asks first, then shows the script the rules compile to", async ({ page }) => {
  const marker = uniqueMarker();
  await openFilters(page);
  await addRule(page, marker);

  await rawSwitchBtn(page).click();
  const dialog = confirmDialog(page);
  // The switch is one-way for these rules, so the question says so.
  await expect(dialog.getByRole("button", { name: "Switch", exact: true })).toBeVisible();
  await expect(dialog).toContainText("no longer be editable visually");

  // Declining leaves the rules where they were.
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(conditionValue(rules(page).first())).toHaveValue(marker);

  await switchToRaw(page);
  await expect(visual(page)).toHaveCount(0);
  // The only way a user sees what the rules became — and it is THESE rules.
  await expect(script(page)).toHaveValue(/require \["fileinto", "mailbox"\];/);
  await expect(script(page)).toHaveValue(new RegExp(`header :contains "Subject" "${marker}"`));
  await expect(script(page)).toHaveValue(new RegExp(`fileinto :create "${FOLDER}"`));

  // Switching is a change of view, not a save.
  expect((await storedScripts()).some((s) => s.active)).toBe(false);
});

// Rules switched to the raw editor are text the server has never seen, so
// they can be saved from there; otherwise leaving the page loses them.
test("rules switched to the raw editor before they were saved can still be saved", async ({ page }) => {
  const marker = uniqueMarker();
  await openFilters(page);
  await addRule(page, marker);
  await switchToRaw(page);

  await expect(saveScriptBtn(page)).toBeEnabled();
  const response = await clickAndAwaitSave(page, saveScriptBtn(page));
  expect(response.status()).toBe(200);
  const [active] = (await storedScripts()).filter((s) => s.active);
  expect(active.content).toContain(`"${marker}"`);
});

// --- The raw editor --------------------------------------------------------

test("a script written by another client is opened as it is and edited in place", async ({ page }) => {
  const marker = uniqueMarker();
  const name = "catchall";
  const written = [
    'require ["fileinto"];',
    "# Kept by hand.",
    `if address :is "from" "${marker}@remote.test" {`,
    '\tfileinto "Junk";',
    "}",
    "",
  ].join("\n");
  await storeActiveScript(name, written);

  // Not "No rules defined.": it is the account's active script, and it has no
  // visual rules to show, so it opens as text — exactly as stored.
  await openFilters(page);
  await expect(script(page)).toHaveValue(written);
  await expect(visual(page)).toHaveCount(0);

  const edited = written.replace('fileinto "Junk"', `fileinto "${FOLDER}"`);
  await script(page).fill(edited);
  const response = await clickAndAwaitSave(page, saveScriptBtn(page));
  expect(response.status()).toBe(200);

  // Saved into THAT script: still the only one, still active, now edited.
  expect(await storedScripts()).toEqual([{ name, active: true, content: edited }]);
});

// A script name is a quoted string in the server's answers, with a quote or a
// backslash in it escaped. Such a name was read cut short at its first escaped
// quote, and the script could not be read by it: the page offered no editor.
test("a script whose name holds a quote and a backslash is opened and edited in place", async ({ page }) => {
  const marker = uniqueMarker();
  const name = 'Kept "by hand" \\ here';
  const written = [
    'require ["fileinto"];',
    `if address :is "from" "${marker}@remote.test" {`,
    '\tfileinto "Junk";',
    "}",
    "",
  ].join("\n");
  await storeActiveScript(name, written);

  await openFilters(page);
  await expect(script(page)).toHaveValue(written);

  const edited = written.replace('fileinto "Junk"', `fileinto "${FOLDER}"`);
  await script(page).fill(edited);
  const response = await clickAndAwaitSave(page, saveScriptBtn(page));
  expect(response.status()).toBe(200);

  expect(await storedScripts()).toEqual([{ name, active: true, content: edited }]);
});

test("an invalid script is reported with its line and column", async ({ page }) => {
  await openRawEditor(page);
  await script(page).fill(INVALID);

  // The refusal is the behaviour under test, and Chromium logs every non-2xx
  // response as a console error — a network line, not something alps wrote.
  // Allowed by exact status, so a 500 from the same call still fails.
  allowConsoleErrors(page, /Failed to load resource:.*\b400\b/i);

  const checked = page.waitForResponse(
    (r) => r.request().method() === "POST" && new URL(r.url()).pathname === "/managesieve/validate",
  );
  await validateBtn(page).click();
  const response = await checked;
  expect(response.status()).toBe(400);
  const { error } = (await response.json()) as { error: string };
  expect(error).toContain(POSITION);
  expect(error).toContain(OFFENDER);

  // The user sees the parser's own verdict — where, and what it choked on —
  // not a generic failure.
  const verdict = toast(page, OFFENDER);
  await expect(verdict).toBeVisible();
  await expect(verdict).toContainText(POSITION);
  await expect(toast(page, "Script is valid!")).toHaveCount(0);
});

test("a valid script checks clean, saves, and survives a reload", async ({ page }) => {
  const marker = uniqueMarker();
  // imap4flags is not something the parser allows on its own: the check passes
  // only because the server advertises it.
  const valid = [
    'require ["fileinto", "imap4flags"];',
    `if header :contains "Subject" "${marker}" {`,
    '\taddflag "\\\\Flagged";',
    `\tfileinto "${FOLDER}";`,
    "}",
    "",
  ].join("\n");

  await openRawEditor(page);
  await script(page).fill(valid);

  await validateBtn(page).click();
  await expect(toast(page, "Script is valid!")).toBeVisible();

  const response = await clickAndAwaitSave(page, saveScriptBtn(page));
  expect(response.status()).toBe(200);
  await expect(toast(page, "Rules saved and activated.")).toBeVisible();
  // Nothing left unsaved.
  await expect(saveScriptBtn(page)).toBeDisabled();

  const [active] = (await storedScripts()).filter((s) => s.active);
  expect(active.content).toBe(valid);

  await page.reload();
  await expect(script(page)).toHaveValue(valid);
});

// The raw editor is handed the script the rules compile to, and that script
// carries the rules in a comment. A rule written over the compiled one, with
// that comment left in place, came back on the next visit as the rules from
// before the switch, in the visual editor: the script saved could not be seen.
test("a script edited in place in the raw editor reopens there as it was saved", async ({ page }) => {
  const marker = uniqueMarker();
  await openRawEditor(page);
  const compiled = await script(page).inputValue();
  expect(compiled).toMatch(/^# ALPS_VISUAL_STATE: /m);

  // Only the rule is rewritten; the require and the comment above it stay.
  const edited =
    compiled.slice(0, compiled.indexOf("if ")) +
    [`if header :contains "subject" ["${marker}"] {`, "    discard;", "    stop;", "}", ""].join("\n");
  await script(page).fill(edited);
  const response = await clickAndAwaitSave(page, saveScriptBtn(page));
  expect(response.status()).toBe(200);
  const [active] = (await storedScripts()).filter((s) => s.active);
  expect(active.content).toBe(edited);

  await page.reload();
  await expect(script(page)).toHaveValue(edited);
  await expect(visual(page)).toHaveCount(0);
  await expect(saveScriptBtn(page)).toBeDisabled();
});

test("saving a script that does not compile is refused and leaves the stored one intact", async ({ page }) => {
  const stored = 'require ["fileinto"];\n';
  await openRawEditor(page);
  await script(page).fill(stored);
  expect((await clickAndAwaitSave(page, saveScriptBtn(page))).status()).toBe(200);
  await expect(saveScriptBtn(page)).toBeDisabled();

  await script(page).fill(INVALID);
  // A deliberate "store it anyway": nothing stops the click, so the refusal
  // below is the server's, not the editor declining to send.
  await expect(saveScriptBtn(page)).toBeEnabled();

  allowConsoleErrors(page, /Failed to load resource:.*\b400\b/i);
  const response = await clickAndAwaitSave(page, saveScriptBtn(page));
  expect(response.status()).toBe(400);
  // A refused save names the position the same way a check does.
  const verdict = toast(page, OFFENDER);
  await expect(verdict).toBeVisible();
  await expect(verdict).toContainText(POSITION);
  // Still unsaved, so still offered.
  await expect(saveScriptBtn(page)).toBeEnabled();

  // And the refusal is real: the stored script is the one that compiled.
  await page.reload();
  await expect(script(page)).toHaveValue(stored);
  const [active] = (await storedScripts()).filter((s) => s.active);
  expect(active.content).toBe(stored);
});

// A script's name goes to the server as a quoted string, and in one only a
// quote and a backslash are escaped. Written with Go's escapes, the joiner
// inside an emoji family went as "\u200d", which the server reads as "u200d":
// the script could not be read by its name, and the page offered no editor.
test("a script whose name holds a joined emoji is opened and edited in place", async ({ page }) => {
  const marker = uniqueMarker();
  const name = "Family \u{1F468}\u200D\u{1F469}\u200D\u{1F467}";
  const written = [
    'require ["fileinto"];',
    `if address :is "from" "${marker}@remote.test" {`,
    '\tfileinto "Junk";',
    "}",
    "",
  ].join("\n");
  await storeActiveScript(name, written);

  await openFilters(page);
  await expect(script(page)).toHaveValue(written);

  const edited = written.replace('fileinto "Junk"', `fileinto "${FOLDER}"`);
  await script(page).fill(edited);
  const response = await clickAndAwaitSave(page, saveScriptBtn(page));
  expect(response.status()).toBe(200);

  expect(await storedScripts()).toEqual([{ name, active: true, content: edited }]);
});

// --- Words -----------------------------------------------------------------

// Button labels are checked as ACCESSIBLE NAMES: the role locators resolve to
// the `<button>` inside `alps-button`'s shadow root, whose only child is an
// empty `<slot>`, and Playwright's text matching does not follow slot
// assignment. Name computation does — and the name is what a screen reader
// announces anyway.
test("the filter controls are labelled in words, not i18n keys", async ({ page }) => {
  await openFilters(page);

  await expect(page.locator("settings-window alps-category-item").filter({ hasText: /^\s*Filters\s*$/ })).toBeVisible();
  const group = settings(page).locator("alps-setting-group");
  await expect(group.locator(".setting-label")).toHaveText("Filters");
  await expect(group.locator(".setting-description")).toHaveText(
    "Add custom rules for how messages are processed and filed.",
  );
  await expect(emptyState(page)).toBeVisible();
  await expect(newRuleBtn(page)).toHaveAccessibleName("New Rule");

  await newRuleBtn(page).click();
  const rule = rules(page).first();
  await expect(rule).toContainText("IF");
  await expect(rule).toContainText("of the following conditions match");
  await expect(rule).toContainText("THEN");
  // What each choice reads as, not just what it stores.
  await expect(select(rule.locator(".condition-row").first(), 0).locator("option")).toHaveText(["ALL", "ANY"]);
  await expect(select(condition(rule), 0).locator("option")).toHaveText(["Subject", "From", "To", "Body", "Size"]);
  await expect(select(condition(rule), 1).locator("option")).toHaveText([
    "Contains",
    "Does not contain",
    "Is exactly",
    "Is not exactly",
  ]);
  await expect(select(action(rule), 0).locator("option")).toHaveText([
    "Move to folder",
    "Redirect to email",
    "Discard (Delete)",
    "Stop evaluating rules",
  ]);
  // The icon buttons have no text: their title is all a user is told.
  await expect(rule.getByRole("button", { name: "Delete Rule", exact: true })).toBeVisible();
  await expect(condition(rule).getByRole("button", { name: "Add", exact: true })).toBeVisible();
  await expect(saveRulesBtn(page)).toHaveAccessibleName("Save");
  await expect(rawSwitchBtn(page)).toHaveAccessibleName("Raw Editor");

  await rawSwitchBtn(page).click();
  const dialog = confirmDialog(page);
  await expect(dialog.getByRole("button", { name: "Switch", exact: true })).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Cancel", exact: true })).toBeVisible();
  await expect(dialog).toContainText("Switch to Raw Mode");
  await expect(dialog).toContainText(
    "Switching to raw mode means the script will no longer be editable visually. Continue?",
  );
  await dialog.getByRole("button", { name: "Switch", exact: true }).click();

  await expect(validateBtn(page)).toHaveAccessibleName("Validate");
  await expect(saveScriptBtn(page)).toHaveAccessibleName("Save");

  // Nothing on the page is an unresolved key. Asserted last, after the words
  // above, so it cannot pass against a page that has not rendered.
  await expect(settings(page)).not.toContainText("managesieve.");
});

// The raw editor colours keywords, operators, strings and comments for a light
// or a dark page. It chose by the system's setting, not by alps's theme, so the
// Light theme on a dark system drew pale blue strings on white, and the Dark
// theme on a light system dark navy ones on the dark field.
for (const [system, theme, string, keyword] of [
  ["dark", "light", "rgb(3, 47, 98)", "rgb(215, 58, 73)"],
  ["light", "dark", "rgb(165, 214, 255)", "rgb(255, 123, 114)"],
] as const) {
  test(`the raw editor's highlighting follows the ${theme} theme on a ${system} system`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: system });
    await page.addInitScript((theme) => {
      if (window !== window.top || !location.protocol.startsWith("http")) return;
      localStorage.setItem("alps_settings", JSON.stringify({ themeMode: theme }));
    }, theme);
    await openRawEditor(page);
    await script(page).fill('require "fileinto";\n# sorted\nif header :contains "Subject" "x" { fileinto "Archive"; }');

    const colourOf = (selector: string) => raw(page).locator(selector).first().evaluate((el) => getComputedStyle(el).color);
    await expect.poll(() => colourOf(".sieve-string")).toBe(string);
    await expect.poll(() => colourOf(".sieve-keyword")).toBe(keyword);
  });
}
