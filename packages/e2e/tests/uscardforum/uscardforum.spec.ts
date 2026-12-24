import { expect, test, type MarkifyBrowser } from '../../support/harness';
import { discourseSuite } from '../../support/discourse-suite';
import { USCF, uscfSpec } from '../../fixtures';

discourseSuite({ id: 'uscardforum', spec: uscfSpec, tags: ['uscardforum', 'forum', 'credit-cards'] });

test.describe('watch mode', () => {
    const LIST = `${USCF}/latest.json`;
    const turnOn = (markify: MarkifyBrowser, watch: object = {}) => markify.store.set('markify_overrides_v1', { schema_version: 1, global: {}, sites: { uscardforum: { watch: { enabled: true, ...watch } } } });
    const state = (markify: MarkifyBrowser) => (markify.store.get('markify_watch_v1') as Record<string, any> | undefined)?.uscardforum;
    const lists = (markify: MarkifyBrowser) => markify.apiRequests(LIST).length;

    test('is off until turned on from the menu, and off again', async ({ markify, page }) => {
        await markify.open(`${USCF}/latest`);
        await expect.poll(() => page.locator('.markify-batch-checkbox').count()).toBe(3);
        expect(lists(markify)).toBe(0);

        // Turning it on reloads the page. The one "lounge" topic of the list is closed to this user: reported, not saved.
        await Promise.all([page.waitForEvent('load'), markify.runMenu('Watch: save').catch(() => undefined)]);
        await expect.poll(() => state(markify)?.failed, { timeout: 30_000 }).toEqual([{ id: '2004', title: 'Members lounge', reason: expect.stringContaining('HTTP 403') }]);
        expect(lists(markify)).toBe(1);
        expect(markify.store.get('markify_download_history')).toBeUndefined();

        await markify.ready();
        await Promise.all([page.waitForEvent('load'), markify.runMenu('Watch: stop').catch(() => undefined)]);
        await markify.ready();
        expect(markify.store.get('markify_overrides_v1')).toMatchObject({ sites: { uscardforum: { watch: { enabled: false } } } });
    });

    test('saves the picked topics once and waits for the next round', async ({ markify, page }) => {
        turnOn(markify, { rules: [{ name: 'cards', text: 'amex|chase' }] });
        const zip = await markify.downloadZip(() => markify.open(`${USCF}/t/chase-5-24-rule/2002`));
        expect(Object.keys(zip.files).sort()).toEqual(['2001 - Amex Platinum offer.md', '2002 - Chase 5-24 rule.md']);
        expect(zip.name).toMatch(/^uscardforum-watch-2-\d{4}-\d{2}-\d{2}\.zip$/);
        expect(zip.files['2001 - Amex Platinum offer.md']).toContain('Second page reply.');
        await expect.poll(() => Object.keys(markify.store.get('markify_download_history') as object ?? {}).sort()).toEqual(['uscardforum:2001', 'uscardforum:2002']);
        await markify.lastNotification('Watch saved 2 threads');
        await page.reload();
        await markify.ready();
        await page.waitForTimeout(500);
        expect(lists(markify)).toBe(1);
    });

    test('a rate limit stops it until it is turned on again', async ({ markify, page }) => {
        markify.intercept(LIST, () => ({ status: 429, body: '', contentType: 'text/plain' }));
        turnOn(markify);
        await markify.open(`${USCF}/latest`);
        await markify.lastNotification('Watch stopped on US Card Forum');
        expect(state(markify).stopped.code).toBe('RATE_LIMITED');
        markify.store.set('markify_watch_v1', { uscardforum: { ...state(markify), lastRun: '2026-01-01T00:00:00.000Z' } });
        await page.reload();
        await markify.ready();
        await page.waitForTimeout(500);
        expect(lists(markify)).toBe(1);
    });
});
