/**
 * The marks of threads the reader has answered, as every site with a `[replies]` section
 * must show them. A site's spec file is a single `repliesSuite(...)` call.
 */
import type { Page } from '@playwright/test';
import { test, expect, type MarkifyBrowser } from './harness';

export interface RepliesSite {
    /** Stable profile id (config/adapters/<id>.toml). */
    id: string;
    listing: string;
    /** A thread on that listing with several replies, newest first, one with a single reply, and (where the list has one) one without. */
    several: { thread: string; replies: { text: string; url: string }[] };
    single: string;
    none?: string;
    /** Prefixes of what is asked for: who is signed in, where the site has to be told, and the list of replies. */
    requests: { account?: string; list: string };
    /** What the site answers to a reader who is not signed in, to the first of them. */
    signedOut: { status: number; body: string };
}

const STORE = 'markify_replies_v1';
const SIZES = { phone: { width: 390, height: 844 }, tablet: { width: 820, height: 1180 }, desktop: { width: 1440, height: 900 } };

export function repliesSuite({ id, listing, several, single, none, requests, signedOut }: RepliesSite): void {
    const mark = (page: Page, thread: string) => page.locator(`.markify-checkbox-wrapper:has([data-item-id="${thread}"]) .markify-reply-indicator`);
    const card = (page: Page) => page.locator('#markify-reply-card [role="dialog"]');
    const asked = (markify: MarkifyBrowser) => markify.apiRequests(requests.list).length;
    const state = (markify: MarkifyBrowser) => (markify.store.get(STORE) as Record<string, any> | undefined)?.[id];
    const age = (markify: MarkifyBrowser, minutes: number) => markify.store.set(STORE, { [id]: { ...state(markify), checkedAt: new Date(Date.now() - minutes * 60_000).toISOString() } });
    const settle = async (markify: MarkifyBrowser, page: Page) => { await page.reload(); await markify.ready(); await expect(page.locator('.markify-batch-checkbox').first()).toBeVisible(); await page.waitForTimeout(500); };

    test.describe(`${id}: threads the reader has answered`, () => {
        test('are marked on a list though never opened here; hovering shows the replies with their links', async ({ markify, page }) => {
            await markify.open(listing);
            await expect(mark(page, several.thread)).toHaveText(`💬${several.replies.length}`);
            await expect(mark(page, single)).toHaveText('💬');
            if (none) {
                await expect(page.locator(`[data-item-id="${none}"]`)).toBeVisible();
                await expect(mark(page, none)).toHaveCount(0);
            }
            await expect(card(page)).toHaveCount(0);

            await mark(page, several.thread).hover();
            await expect(card(page)).toHaveAttribute('aria-label', `You replied here ${several.replies.length} times`);
            await expect(card(page).locator('.text')).toHaveText(several.replies.map(reply => reply.text));
            expect(await card(page).locator('a').evaluateAll(links => links.map(link => (link as HTMLAnchorElement).href))).toEqual(several.replies.map(reply => reply.url));
            // The pointer can go into the card without losing it, and closes it by leaving.
            await card(page).locator('a').first().hover();
            await page.waitForTimeout(600);
            await expect(card(page)).toBeVisible();
            await page.mouse.move(5, 5);
            await expect(card(page)).toHaveCount(0);
            expect(page.url()).toBe(listing);
        });

        test('one round reads them; the next page load asks for nothing until it is due', async ({ markify, page }) => {
            await markify.open(listing);
            await expect(mark(page, single)).toBeVisible();
            expect(asked(markify)).toBe(1);
            if (requests.account) expect(markify.apiRequests(requests.account)).toHaveLength(1);

            await settle(markify, page);
            await expect(mark(page, single)).toBeVisible();
            expect(asked(markify)).toBe(1);

            age(markify, 11);
            await settle(markify, page);
            await expect.poll(() => asked(markify)).toBe(2);
            await expect(mark(page, several.thread)).toHaveText(`💬${several.replies.length}`);
        });

        test('a click keeps the card open and selects nothing; the keyboard reaches the links; Escape gives the focus back', async ({ markify, page }) => {
            await markify.open(listing);
            await mark(page, single).click();
            await page.mouse.move(5, 5);
            await page.waitForTimeout(600);
            await expect(card(page)).toBeVisible();
            expect(page.url()).toBe(listing);
            await expect(page.locator('.markify-batch-checkbox:checked')).toHaveCount(0);
            await page.mouse.click(5, 5);
            await expect(card(page)).toHaveCount(0);

            await page.locator(`[data-item-id="${several.thread}"]`).focus();
            // The button that hides the thread stands between the two.
            await page.keyboard.press('Tab');
            await page.keyboard.press('Tab');
            await expect(mark(page, several.thread)).toBeFocused();
            await expect(card(page)).toBeVisible();
            await page.keyboard.press('Enter');
            await expect(card(page).locator('a').first()).toBeFocused();
            await page.keyboard.press('Escape');
            await expect(card(page)).toHaveCount(0);
            await expect(mark(page, several.thread)).toBeFocused();
            await expect(mark(page, several.thread)).toHaveAttribute('aria-expanded', 'false');
        });

        test('a reader who is not signed in gets no marks, and what was known is dropped', async ({ markify, page }) => {
            await markify.open(listing);
            await expect(mark(page, single)).toBeVisible();
            markify.intercept(requests.account ?? requests.list, () => ({ ...signedOut, contentType: 'application/json' }));
            age(markify, 11);
            await settle(markify, page);
            await expect(page.locator('.markify-reply-indicator')).toHaveCount(0);
            expect(state(markify).replies).toEqual([]);
        });

        test('a rate limit keeps the marks and makes it wait longer', async ({ markify, page }) => {
            await markify.open(listing);
            await expect(mark(page, single)).toBeVisible();
            markify.intercept(requests.list, () => ({ status: 429, body: '', contentType: 'text/plain' }));
            age(markify, 11);
            await settle(markify, page);
            await expect.poll(() => state(markify).error?.code).toBe('RATE_LIMITED');
            await expect(mark(page, single)).toBeVisible();
            const before = asked(markify);
            age(markify, 60);
            await settle(markify, page);
            expect(asked(markify)).toBe(before);
        });

        test('can be turned off in the settings, which also removes what was read', async ({ markify, page }) => {
            await markify.open(listing);
            await expect(mark(page, single)).toBeVisible();
            await markify.runMenu('Settings');
            await page.locator('#markify-settings [data-field="replies.enabled"]').selectOption('false');
            await Promise.all([page.waitForEvent('load'), page.locator('#markify-settings [data-action="save"]').click()]);
            await markify.ready();
            await expect(page.locator('.markify-batch-checkbox').first()).toBeVisible();
            await expect.poll(() => state(markify)).toBeUndefined();
            await expect(page.locator('.markify-reply-indicator')).toHaveCount(0);
            expect(asked(markify)).toBe(1);
        });

        test('the mark, the number of replies and their length are settings; a value out of range is refused', async ({ markify, page }) => {
            await markify.open(listing);
            await expect(mark(page, single)).toBeVisible();
            await markify.runMenu('Settings');
            const field = (name: string) => page.locator(`#markify-settings [data-field="replies.${name}"]`);
            await expect(field('max_shown')).toHaveAttribute('placeholder', 'Empty = use 3');
            await field('refresh_minutes').fill('1');
            await page.locator('#markify-settings [data-action="save"]').click();
            await expect(page.locator('#markify-settings .error')).toContainText('refresh_minutes');
            await field('refresh_minutes').fill('60');
            await field('icon').fill('★');
            await field('max_shown').fill('1');
            await field('excerpt_length').fill('20');
            await Promise.all([page.waitForEvent('load'), page.locator('#markify-settings [data-action="save"]').click()]);
            await markify.ready();
            expect(markify.store.get('markify_overrides_v1')).toMatchObject({ sites: { [id]: { replies: { icon: '★', max_shown: 1, refresh_minutes: 60, excerpt_length: 20 } } } });
            await expect(mark(page, several.thread)).toHaveText(`★${several.replies.length}`);
            // Another length means reading them again, at once.
            await expect.poll(() => state(markify).replies.every((reply: { text: string }) => reply.text.length <= 21)).toBe(true);
            expect(asked(markify)).toBe(2);
            await mark(page, several.thread).hover();
            await expect(card(page).locator('.reply')).toHaveCount(1);
            await expect(card(page).locator('.more')).toHaveText(`${several.replies.length - 1} earlier`);
            age(markify, 30);
            await settle(markify, page);
            expect(asked(markify)).toBe(2);
        });

        for (const [name, viewport] of Object.entries(SIZES)) {
            test.describe(name, () => {
                test.use({ viewport, hasTouch: name !== 'desktop' });
                test('the card fits the window', async ({ markify, page }, info) => {
                    // Downloaded too, so both marks stand beside the checkbox.
                    markify.store.set('markify_download_history', { [`${id}:${several.thread}`]: { id: several.thread, site: id, title: 'Saved', downloadedAt: '2030-01-01T00:00:00.000Z', type: 'single' } });
                    await markify.open(listing);
                    await expect(mark(page, several.thread)).toBeVisible();
                    if (name === 'desktop') await mark(page, several.thread).hover();
                    else await mark(page, several.thread).tap();
                    await expect(card(page)).toBeVisible();
                    const box = (await card(page).boundingBox())!;
                    expect(box.x).toBeGreaterThanOrEqual(0);
                    expect(box.y).toBeGreaterThanOrEqual(0);
                    expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
                    expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);
                    await info.attach(`replies-${id}-${name}`, { body: await page.screenshot(), contentType: 'image/png' });
                    if (name === 'desktop') return;
                    await mark(page, several.thread).tap();
                    await expect(card(page)).toHaveCount(0);
                });
            });
        }
    });
}
