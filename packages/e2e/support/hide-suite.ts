/**
 * Hiding threads, as every site with lists must do it: by hand on a row or on the thread's
 * page, and by a rule of the reader's own. A site's spec file is a single `hideSuite(...)` call.
 */
import type { Page } from '@playwright/test';
import { test, expect, type MarkifyBrowser } from './harness';

export interface HideSite {
    /** Stable profile id (config/adapters/<id>.toml). */
    id: string;
    listing: string;
    /** Every thread on that list, one the reader has not answered first. */
    threads: { id: string; title: string; url: string }[];
    /** Words in the first post of the thread at the top of the list and nowhere on the list, and what is asked for to read it. */
    post: { thread: string; words: string; request: string };
}

const HIDDEN = 'markify_hidden_v1';
const OVERRIDES = 'markify_overrides_v1';
const SIZES = { phone: { width: 390, height: 844 }, tablet: { width: 820, height: 1180 }, desktop: { width: 1440, height: 900 } };

export const row = (page: Page, thread: string) => page.locator(`.markify-checkbox-wrapper:has([data-item-id="${thread}"])`);
export const hideButton = (page: Page, thread: string) => row(page, thread).locator('.markify-hide-button');
export const toggle = (page: Page) => page.locator('#markify-hidden-toggle');
/** The reason under a hidden row, once the hidden rows are shown. */
export const note = (page: Page, thread: string) => page.locator(`:has(> .markify-checkbox-wrapper [data-item-id="${thread}"]) > .markify-hidden-note`);
/** Words as a rule's text holds them. */
export const quoted = (words: string) => `"${words.replace(/[\\"]/g, '\\$&')}"`;
export const setRules = (markify: MarkifyBrowser, site: string, rules: object, others: { hide?: object; replies?: object } = {}) =>
    markify.store.set(OVERRIDES, { schema_version: 1, global: {}, sites: { [site]: { ...others, hide: { ...others.hide, rules } } } });

export function hideSuite({ id, listing, threads, post }: HideSite): void {
    const [first, second] = threads;
    const settings = (page: Page, selector: string) => page.locator(`#markify-settings ${selector}`);
    const reload = async (markify: MarkifyBrowser, page: Page) => { await page.reload(); await markify.ready(); await expect(page.locator('#markify-batch-panel')).toBeVisible(); };
    const save = async (markify: MarkifyBrowser, page: Page) => {
        await Promise.all([page.waitForEvent('load'), settings(page, '[data-action="save"]').click()]);
        await markify.ready();
    };

    test.describe(`${id}: hiding threads`, () => {
        test('by hand: gone at once and after a reload; the panel counts it, says why and brings it back', async ({ markify, page }) => {
            await markify.open(listing);
            await expect(hideButton(page, first.id)).toHaveAttribute('aria-label', `Hide ${first.title}`);
            await expect(toggle(page)).toHaveCount(0);
            await hideButton(page, first.id).click();
            await expect(row(page, first.id)).toBeHidden();
            await expect(row(page, second.id)).toBeVisible();
            await expect(toggle(page)).toHaveText('🙈 1 hidden');
            expect(page.url()).toBe(listing);
            await expect(page.locator('.markify-batch-checkbox:checked')).toHaveCount(0);

            await reload(markify, page);
            await expect(toggle(page)).toHaveText('🙈 1 hidden');
            await expect(row(page, first.id)).toBeHidden();

            await toggle(page).click();
            await expect(row(page, first.id)).toBeVisible();
            await expect(note(page, first.id)).toContainText('You hid this');
            await expect(hideButton(page, first.id)).toHaveCount(0);
            await toggle(page).click();
            await expect(row(page, first.id)).toBeHidden();

            await toggle(page).click();
            await note(page, first.id).getByRole('button', { name: 'Show again' }).click();
            await expect(note(page, first.id)).toHaveCount(0);
            await expect(toggle(page)).toHaveCount(0);
            expect(page.url()).toBe(listing);
            await reload(markify, page);
            await expect(row(page, first.id)).toBeVisible();
        });

        test('Select All leaves hidden threads out', async ({ markify, page }) => {
            await markify.open(listing);
            await expect(page.locator('.markify-batch-checkbox')).toHaveCount(threads.length);
            await page.locator('#markify-select-all').check();
            const count = page.locator('#markify-batch-panel button').first();
            await expect(count).toHaveText(`📥 Download Selected (${threads.length})`);
            await hideButton(page, first.id).click();
            await expect(count).toHaveText(`📥 Download Selected (${threads.length - 1})`);
            await expect(page.locator('#markify-select-all')).toBeChecked();
        });

        test('from the menu on the thread\'s own page, and back', async ({ markify, page }) => {
            await markify.open(first.url);
            await markify.runMenu('Hide this thread');
            await markify.lastNotification(`Hidden on lists: ${first.title}`);
            await markify.open(listing);
            await expect(row(page, second.id)).toBeVisible();
            await expect(row(page, first.id)).toBeHidden();
            await markify.runMenu('Hide this thread');
            await markify.lastNotification('Open a thread first');
            await markify.open(first.url);
            await markify.runMenu('Hide this thread');
            await markify.lastNotification('Shown on lists again');
            await markify.open(listing);
            await expect(row(page, first.id)).toBeVisible();
        });

        test('a rule put together in the settings: shows what it would hide, then hides it and says why; "always show" wins over it', async ({ markify, page }) => {
            await markify.open(listing);
            await expect(row(page, first.id)).toBeVisible();
            await markify.runMenu('Settings');
            await settings(page, '[data-action="rule-add"]').click();
            const rule = settings(page, '[data-rule^="user-"]');
            await expect(rule.locator('[data-rule-field="name"]')).toBeFocused();
            await page.keyboard.type('Not for me');
            await settings(page, '[data-action="save"]').click();
            await expect(settings(page, 'footer .error')).toHaveText('A rule needs a name and at least one condition.');
            await rule.locator('[data-form="field"]').selectOption('title');
            await rule.locator('[data-form="values"]').fill(`no such words\n${first.title.toUpperCase()}`);
            const when = `title contains ["no such words", ${quoted(first.title.toUpperCase())}]`;
            await expect(rule.locator('[data-rule-field="when"]')).toHaveValue(when);
            await expect(rule.locator('[data-part="preview"] summary')).toHaveText(`Hides 1 of ${threads.length} threads on the list behind this page`);
            await save(markify, page);
            const stored = (markify.store.get(OVERRIDES) as any).sites[id].hide.rules;
            expect(Object.values(stored)).toEqual([{ name: 'Not for me', enabled: true, when, pages: [] }]);

            await expect(toggle(page)).toHaveText('🙈 1 hidden');
            await expect(row(page, first.id)).toBeHidden();
            await toggle(page).click();
            await expect(note(page, first.id)).toContainText(`Hidden by the rule “Not for me”: ${first.title}`);
            await note(page, first.id).getByRole('button', { name: 'Always show this one' }).click();
            await expect(toggle(page)).toHaveCount(0);
            await reload(markify, page);
            await expect(row(page, first.id)).toBeVisible();

            // Deleting the rule leaves nothing of it behind.
            await markify.runMenu('Settings');
            await rule.locator('summary').first().click();
            await rule.locator('[data-rule-action="delete"]').click();
            await expect(settings(page, '[data-rule^="user-"]')).toHaveCount(0);
            await save(markify, page);
            expect(markify.store.get(OVERRIDES)).toEqual({ schema_version: 1, global: {}, sites: {} });
        });

        test('settings: list and restore, back up and bring back, own icon, all of it off', async ({ markify, page }) => {
            await markify.open(listing);
            await hideButton(page, first.id).click();
            await hideButton(page, second.id).click();
            await expect(toggle(page)).toHaveText('🙈 2 hidden');
            await markify.runMenu('Settings');
            await settings(page, '[data-action="export"]').click();
            await expect.poll(() => markify.clipboard.length).toBe(1);
            const backup = markify.clipboard[0];
            expect(Object.keys(JSON.parse(backup).hidden[id]).sort()).toEqual([first.id, second.id].sort());

            await settings(page, '[data-list="hidden"] summary').click();
            const entries = settings(page, '.threads li');
            await expect(entries).toHaveCount(2);
            await entries.filter({ hasText: first.title }).getByRole('button').click();
            await expect(entries).toHaveCount(1);
            await settings(page, '[data-field="hide.icon"]').fill('✕');
            await save(markify, page);
            await expect(row(page, first.id)).toBeVisible();
            await expect(hideButton(page, first.id)).toHaveText('✕');
            await expect(toggle(page)).toHaveText('✕ 1 hidden');

            // Another browser: the backup hides both there.
            markify.store.clear();
            await reload(markify, page);
            await expect(row(page, second.id)).toBeVisible();
            await markify.runMenu('Settings');
            await settings(page, '[data-input="import"]').fill(backup);
            await Promise.all([page.waitForEvent('load'), settings(page, '[data-action="import"]').click()]);
            await markify.ready();
            await expect(toggle(page)).toHaveText('🙈 2 hidden');

            await markify.runMenu('Settings');
            await settings(page, '[data-field="hide.enabled"]').selectOption('false');
            await save(markify, page);
            await expect(row(page, first.id)).toBeVisible();
            await expect(page.locator('.markify-hide-button')).toHaveCount(0);
            await expect(toggle(page)).toHaveCount(0);
            expect(Object.keys((markify.store.get(HIDDEN) as any)[id])).toHaveLength(2);
        });

        test('a rule can look into the first post: one request per thread, once', async ({ markify, page }) => {
            const reads = () => markify.apiRequests(`${post.request}${post.thread}`).length;
            setRules(markify, id, { 'user-a': { name: 'Inside', when: `post contains ${quoted(post.words)}` } }, { hide: { max_reads: 1 }, replies: { enabled: false } });
            await markify.open(listing);
            await expect(toggle(page)).toHaveText('🙈 1 hidden', { timeout: 20_000 });
            await expect(row(page, post.thread)).toBeHidden();
            await toggle(page).click();
            await expect(note(page, post.thread)).toContainText(post.words);
            expect(reads()).toBe(1);
            expect(markify.apiRequests(post.request)).toHaveLength(1);
            await reload(markify, page);
            await expect(toggle(page)).toContainText('1 hidden');
            // The next visit goes on with the next thread and leaves this one alone.
            await expect.poll(() => markify.apiRequests(post.request).length).toBe(2);
            expect(reads()).toBe(1);
        });

        for (const [name, viewport] of Object.entries(SIZES)) {
            test.describe(name, () => {
                test.use({ viewport, hasTouch: name !== 'desktop' });
                test('button, reason and panel fit the window', async ({ markify, page }, info) => {
                    await markify.open(listing);
                    const press = (target: ReturnType<typeof toggle>) => (name === 'desktop' ? target.click() : target.tap());
                    await press(hideButton(page, first.id));
                    await info.attach(`hidden-${id}-${name}`, { body: await page.screenshot(), contentType: 'image/png' });
                    await press(toggle(page));
                    for (const part of [page.locator('#markify-batch-panel'), hideButton(page, second.id), note(page, first.id)]) {
                        const box = (await part.boundingBox())!;
                        expect(box.x).toBeGreaterThanOrEqual(0);
                        expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
                    }
                    await info.attach(`revealed-${id}-${name}`, { body: await page.screenshot(), contentType: 'image/png' });
                });
            });
        }
    });
}
