import { test, expect } from '../../support/harness';
import { P3A, P3A_API, p3aThreads, referralIds } from '../../fixtures';
import { hideButton, hideSuite, note, row, setRules, toggle } from '../../support/hide-suite';

const BOARD = `${P3A}/home/forum/198`;
const posts = `${P3A_API}/api/v3/home-threads/`;
const entry = (id: string) => ({ id, title: p3aThreads[id].subject, url: `${P3A}/home/thread/${id}` });

hideSuite({ id: '1point3acres', listing: BOARD, threads: referralIds.map(entry), post: { thread: referralIds[0], words: 'Must be a US citizen', request: posts } });

test.describe('the rules that come with 1Point3Acres', () => {
    const rule = (page: import('@playwright/test').Page, id: string) => page.locator(`#markify-settings [data-rule="${id}"]`);

    test('are off, and ask for nothing, until turned on in the settings; then posts are read once', async ({ markify, page }, info) => {
        await markify.open(BOARD);
        await expect(page.locator('.markify-batch-checkbox')).toHaveCount(referralIds.length);
        await page.waitForTimeout(1000);
        await expect(toggle(page)).toHaveCount(0);
        expect(markify.apiRequests(posts)).toHaveLength(0);

        await markify.runMenu('Settings');
        await expect(rule(page, 'citizens')).toContainText('Jobs for citizens or with a security clearance only');
        await rule(page, 'citizens').locator('[data-rule-field="enabled"]').check();
        await rule(page, 'citizens').locator('summary').click();
        await rule(page, 'citizens').scrollIntoViewIfNeeded();
        await page.screenshot({ path: '/tmp/shots/settings.jpg', type: 'jpeg', quality: 70 });
        await info.attach('hide-settings', { body: await page.screenshot(), contentType: 'image/png' });
        await Promise.all([page.waitForEvent('load'), page.locator('#markify-settings [data-action="save"]').click()]);
        await markify.ready();
        // Only what was changed is stored, so the words follow later versions.
        expect(markify.store.get('markify_overrides_v1')).toEqual({ schema_version: 1, global: {}, sites: { '1point3acres': { hide: { rules: { citizens: { enabled: true } } } } } });

        // 1034 says it in the title, 1031 in the post; 1035 is closed to the reader; 1002 was answered.
        await expect(toggle(page)).toHaveText('🙈 2 hidden', { timeout: 30_000 });
        await expect.poll(() => markify.apiRequests(posts).map(request => request.url.slice(posts.length)).sort(), { timeout: 30_000 }).toEqual(['1031', '1032', '1033', '1035']);
        for (const id of ['1031', '1034']) await expect(row(page, id)).toBeHidden();
        for (const id of ['1002', '1032', '1033', '1035']) await expect(row(page, id)).toBeVisible();
        await toggle(page).click();
        await expect(note(page, '1031')).toContainText('Must be a US citizen');
        await expect(note(page, '1034')).toHaveAttribute('data-markify-reason', 'citizens');

        await page.reload();
        await markify.ready();
        await expect(toggle(page)).toHaveText('🙈 2 hidden');
        await page.waitForTimeout(1000);
        expect(markify.apiRequests(posts)).toHaveLength(4);

        // Another board is none of its business.
        await markify.open(`${P3A}/home/forum/146`);
        await expect(page.locator('.markify-batch-checkbox').first()).toBeVisible();
        await page.waitForTimeout(500);
        expect(markify.apiRequests(posts)).toHaveLength(4);
    });

    test('outside the US: by the region the list shows, without a request', async ({ markify, page }) => {
        setRules(markify, '1point3acres', { 'outside-us': { enabled: true } });
        await markify.open(BOARD);
        await expect(toggle(page)).toHaveText('🙈 1 hidden');
        await expect(row(page, '1033')).toBeHidden();
        expect(markify.apiRequests(posts)).toHaveLength(0);
    });

    test('a rate limit stops the reading at once and keeps it off for a while', async ({ markify, page }) => {
        setRules(markify, '1point3acres', { citizens: { enabled: true } });
        markify.intercept(posts, () => ({ status: 429, body: '', contentType: 'text/plain' }));
        await markify.open(BOARD);
        await expect.poll(() => (markify.store.get('markify_posts_v1') as any)?.['1point3acres']?.pausedUntil).toBeTruthy();
        await page.reload();
        await markify.ready();
        await expect(toggle(page)).toHaveText('🙈 1 hidden');
        await page.waitForTimeout(1000);
        expect(markify.apiRequests(posts)).toHaveLength(1);
    });

    test('no rule hides a thread the reader has answered; by hand it can still go', async ({ markify, page }) => {
        setRules(markify, '1point3acres', { 'user-a': { name: 'Visas', any: ['visa'] } });
        await markify.open(BOARD);
        await expect(row(page, '1002').locator('.markify-reply-indicator')).toBeVisible();
        await expect(row(page, '1002')).toBeVisible();
        await expect(toggle(page)).toHaveCount(0);
        await hideButton(page, '1002').click();
        await expect(row(page, '1002')).toBeHidden();
    });

    test('favorites, whose rows are links: hiding and restoring opens nothing', async ({ markify, page }) => {
        await markify.open(`${P3A}/home/favorite`);
        await hideButton(page, '1429').click();
        await expect(row(page, '1429')).toBeHidden();
        await toggle(page).click();
        await note(page, '1429').getByRole('button').click();
        await expect(note(page, '1429')).toHaveCount(0);
        await expect(row(page, '1429')).toBeVisible();
        expect(page.url()).toBe(`${P3A}/home/favorite`);
    });

    test('agents get hidden threads with the reason', async ({ markify, page }) => {
        const token = `mfy_${'a'.repeat(32)}`;
        markify.store.set('markify_agent_api_v1', { sites: { '1point3acres': { token, createdAt: '' } } });
        setRules(markify, '1point3acres', { 'outside-us': { enabled: true } });
        await markify.open(BOARD);
        await hideButton(page, '1032').click();
        await expect(toggle(page)).toHaveText('🙈 2 hidden');
        const items = await page.evaluate(async value => (await (await (window as any).markify.connect(value)).list()).items, token);
        expect(Object.fromEntries(items.filter((item: any) => item.hidden).map((item: any) => [item.id, item.hidden]))).toEqual({
            1032: { by: 'reader' }, 1033: { by: 'rule', rule: 'Jobs outside the US', text: expect.stringContaining('加拿大') },
        });
    });
});

test.describe('in Chinese', () => {
    test.use({ locale: 'zh-CN' });
    test('rules and reasons follow the browser language', async ({ markify, page }) => {
        setRules(markify, '1point3acres', { 'outside-us': { enabled: true } });
        await markify.open(BOARD);
        await expect(toggle(page)).toHaveText('🙈 已隐藏 1');
        await toggle(page).click();
        await expect(note(page, '1033')).toContainText('被规则“不在美国的职位”隐藏');
        await expect(note(page, '1033').getByRole('button')).toHaveText('这个帖子一直显示');
    });
});
