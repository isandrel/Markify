import type { Page } from '@playwright/test';
import { test, expect, type MarkifyBrowser } from '../../support/harness';
import { P3A, P3A_API, V2EX, musicIds, p3aThreads } from '../../fixtures';
import { hideButton, hideSuite, note, row, setRules, toggle } from '../../support/hide-suite';

const ID = '1point3acres';
const BOARD = `${P3A}/home/forum/160`;
const OVERRIDES = 'markify_overrides_v1';
const posts = `${P3A_API}/api/v3/home-threads/`;
const entry = (id: string) => ({ id, title: p3aThreads[id].subject, url: `${P3A}/home/thread/${id}` });
const settings = (page: Page, selector: string) => page.locator(`#markify-settings ${selector}`);
const save = async (markify: MarkifyBrowser, page: Page) => {
    await Promise.all([page.waitForEvent('load'), settings(page, '[data-action="save"]').click()]);
    await markify.ready();
};
const stored = (markify: MarkifyBrowser) => (markify.store.get(OVERRIDES) as any).sites[ID].hide.rules;

hideSuite({ id: ID, listing: BOARD, threads: musicIds.map(entry), post: { thread: musicIds[0], words: 'six nylon strings', request: posts } });

test.describe('rules on a board', () => {
    test('conditions in groups, across title, list and first post; a post is read only where it matters', async ({ markify, page }, info) => {
        await markify.open(BOARD);
        await expect(page.locator('.markify-batch-checkbox')).toHaveCount(musicIds.length);
        expect(markify.apiRequests(posts)).toHaveLength(0);
        await expect(row(page, '1002').locator('.markify-reply-indicator')).toBeVisible();
        await markify.runMenu('Settings');
        await settings(page, '[data-action="rule-add"]').click();
        await page.keyboard.type('Strings');
        const rule = settings(page, '[data-rule]');
        const part = (path: string) => rule.locator(`[data-path="${path}"]`);

        // (list or post says "nylon strings") and none of: title says "ten", list says "北京"
        await part('0').locator('[data-rule-action="remove"]').click();
        await part('').locator('> .buttons [data-rule-action="add-group"]').click();
        await part('1').locator('[data-form="match"]').selectOption('any');
        await part('1.0').locator('[data-form="values"]').fill('nylon strings');
        await part('1').locator('> .buttons [data-rule-action="add-test"]').click();
        await expect(part('1.1').locator('[data-form="field"]')).toBeFocused();
        await part('1.1').locator('[data-form="field"]').selectOption('post');
        await part('1.1').locator('[data-form="op"]').selectOption('matches');
        await part('1.1').locator('[data-form="values"]').fill('nylon\\s+strings?');
        await part('').locator('> .buttons [data-rule-action="add-group"]').click();
        await part('2').locator('[data-form="match"]').selectOption('none');
        await part('2.0').locator('[data-form="field"]').selectOption('title');
        await part('2.0').locator('[data-form="values"]').fill('ten');
        await part('2').locator('> .buttons [data-rule-action="add-test"]').click();
        await part('2.1').locator('[data-form="values"]').fill('北京');
        const when = '("nylon strings" or post matches /nylon\\s+strings?/) and not (title contains "ten" or "北京")';
        await expect(rule.locator('[data-rule-field="when"]')).toHaveValue(when);

        // 1034 is kept by its title and 1032 by its region without reading them; 1002 was answered.
        const preview = rule.locator('[data-part="preview"]');
        await expect(preview).toContainText(`Hides 0 of ${musicIds.length} threads`);
        await expect(preview).toContainText('3 more depend on their first post');
        await rule.locator('[data-rule-action="here"]').click();
        await expect(rule.locator('[data-rule-field="pages"]')).toHaveValue('/home/forum/160');
        await rule.scrollIntoViewIfNeeded();
        await info.attach('rule-builder', { body: await page.screenshot(), contentType: 'image/png' });
        await save(markify, page);
        expect(Object.values(stored(markify))).toEqual([{ enabled: true, name: 'Strings', when, pages: ['/home/forum/160'] }]);

        await expect(toggle(page)).toHaveText('🙈 1 hidden', { timeout: 30_000 });
        await expect.poll(() => markify.apiRequests(posts).map(request => request.url.slice(posts.length)).sort(), { timeout: 30_000 }).toEqual(['1031', '1033', '1035']);
        await expect(row(page, '1031')).toBeHidden();
        for (const id of ['1002', '1032', '1033', '1034', '1035']) await expect(row(page, id)).toBeVisible();
        await toggle(page).click();
        await expect(note(page, '1031')).toContainText('Hidden by the rule “Strings”: Comes with six nylon strings.');

        await page.reload();
        await markify.ready();
        await expect(toggle(page)).toHaveText('🙈 1 hidden');
        await page.waitForTimeout(1000);
        expect(markify.apiRequests(posts)).toHaveLength(3);
        // Posts that were read count in the settings too.
        await markify.runMenu('Settings');
        await expect(settings(page, '[data-rule] [data-part="preview"] summary')).toHaveText(`Hides 1 of ${musicIds.length} threads on the list behind this page`);
        await expect(settings(page, '[data-rule] [data-part="preview"]')).not.toContainText('depend on');
        await page.keyboard.press('Escape');

        // Another board is none of its business.
        await markify.open(`${P3A}/home/forum/146`);
        await expect(page.locator('.markify-batch-checkbox').first()).toBeVisible();
        await page.waitForTimeout(500);
        expect(markify.apiRequests(posts)).toHaveLength(3);
        await markify.runMenu('Settings');
        await expect(settings(page, '[data-rule] [data-part="preview"]')).toContainText('Not used on the list behind this page (/home/forum/146)');
    });

    test('as text: checked while typing, shown as conditions, refused while it is wrong', async ({ markify, page }, info) => {
        await markify.open(BOARD);
        await markify.runMenu('Settings');
        await settings(page, '[data-action="rule-add"]').click();
        await page.keyboard.type('Drums');
        const rule = settings(page, '[data-rule]');
        await rule.locator('[data-part="text"] summary').click();
        const text = rule.locator('[data-rule-field="when"]');
        const error = rule.locator('[data-part="error"]');
        await text.fill('title contains "drum" and (');
        await expect(error).toContainText('A bracket is not closed (at character 28)');
        await expect(rule.locator('[data-part="form"]')).toHaveAttribute('inert', '');
        await page.screenshot({ path: '/tmp/shots/error.jpg', type: 'jpeg', quality: 70 });
        await info.attach('rule-error', { body: await page.screenshot(), contentType: 'image/png' });
        await settings(page, '[data-action="save"]').click();
        await expect(settings(page, 'footer .error')).toContainText('Drums: A bracket is not closed');
        expect(markify.store.get(OVERRIDES)).toEqual({ schema_version: 1, global: {}, sites: {} });

        await text.fill('title contains 【“drum”，"cymbal"】 and not region is "北京"');
        await expect(error).toBeEmpty();
        await expect(rule.locator('[data-path="0"] [data-form="values"]')).toHaveValue('drum\ncymbal');
        await expect(rule.locator('[data-path="1"] [data-form="op"]')).toHaveValue('not is');
        await text.press('End');
        await text.pressSequentially(' or bass');
        await expect(text).toBeFocused();
        await expect(rule.locator('[data-form="match"]').first()).toHaveValue('any');
        await text.fill('drum');
        await expect(rule.locator('[data-part="preview"] summary')).toHaveText(/^Hides 1 of/);
        await rule.locator('[data-part="preview"] summary').click();
        await expect(rule.locator('[data-part="preview"] li')).toContainText('Drum kit, barely used');
        await save(markify, page);
        await expect(row(page, '1033')).toBeHidden();
        expect(markify.apiRequests(posts)).toHaveLength(0);
    });

    test('rules are handed on as text; one with the same name is replaced; nothing counts before saving', async ({ markify, page }) => {
        const drums = { enabled: true, name: 'Drums', when: 'drum', pages: ['/home/forum/160'] };
        setRules(markify, ID, { 'user-a': drums });
        await markify.open(BOARD);
        await expect(row(page, '1033')).toBeHidden();
        await markify.runMenu('Settings');
        await settings(page, '[data-list="rules"] summary').click();
        await settings(page, '[data-action="rules-copy"]').click();
        await expect.poll(() => markify.clipboard.length).toBe(1);
        expect(JSON.parse(markify.clipboard[0])).toEqual({ markify_rules: 1, rules: [drums] });

        const paste = async (value: string) => {
            await settings(page, '[data-input="rules"]').fill(value);
            await settings(page, '[data-action="rules-paste"]').click();
        };
        await paste('{"markify_rules":1,"rules":[{"name":"x","when":"title contains"}]}');
        await expect(settings(page, 'footer .error')).toContainText('Something is missing after “contains”');
        await paste(JSON.stringify({ markify_rules: 1, rules: [{ ...drums, when: 'violin' }, { name: 'Pianos', when: '电钢琴' }] }));
        await expect(settings(page, '[data-rule]')).toHaveCount(2);
        expect(stored(markify)).toEqual({ 'user-a': drums });
        await save(markify, page);
        expect(stored(markify)['user-a']).toEqual({ ...drums, when: 'violin' });
        await expect(toggle(page)).toHaveText('🙈 2 hidden');
        for (const id of ['1032', '1035']) await expect(row(page, id)).toBeHidden();
        await expect(row(page, '1033')).toBeVisible();
    });

    test('a rule for all sites works everywhere and can be turned off for one', async ({ markify, page }) => {
        markify.store.set(OVERRIDES, { schema_version: 1, global: { hide: { rules: { 'user-a': { enabled: true, name: 'Everywhere', when: '["drum", "Docker"]', pages: [] } } } }, sites: {} });
        await markify.open(`${V2EX}/recent`);
        await expect(toggle(page)).toHaveText('🙈 1 hidden');
        await markify.open(BOARD);
        await expect(toggle(page)).toHaveText('🙈 1 hidden');
        await markify.runMenu('Settings');
        await expect(settings(page, '[data-rule="user-a"]')).toContainText('Made for all sites');
        await settings(page, '[data-rule="user-a"] [data-rule-field="enabled"]').uncheck();
        await save(markify, page);
        expect(stored(markify)).toEqual({ 'user-a': { enabled: false } });
        await expect(row(page, '1033')).toBeVisible();
        await expect(toggle(page)).toHaveCount(0);
        await markify.open(`${V2EX}/recent`);
        await expect(toggle(page)).toHaveText('🙈 1 hidden');
    });

    test('rules stored by the first version keep working and are stored anew', async ({ markify, page }) => {
        setRules(markify, ID, { 'user-a': { name: 'Old', any: ['drum', '/violins?/'], none: ['barely'], look_in: 'title', pages: [] }, shipped: { enabled: true } });
        await markify.open(BOARD);
        await expect(toggle(page)).toHaveText('🙈 1 hidden');
        await expect(row(page, '1035')).toBeHidden();
        await markify.runMenu('Settings');
        await expect(settings(page, '[data-rule]')).toHaveCount(1);
        await save(markify, page);
        expect(stored(markify)['user-a']).toEqual({ enabled: true, name: 'Old', when: '(title contains "drum" or title matches /violins?/) and not title contains "barely"', pages: [] });
    });

    test('a rate limit stops the reading at once and keeps it off for a while', async ({ markify, page }) => {
        setRules(markify, ID, { 'user-a': { name: 'Strings', when: 'anywhere contains "nylon"' } });
        markify.intercept(posts, () => ({ status: 429, body: '', contentType: 'text/plain' }));
        await markify.open(BOARD);
        await expect.poll(() => (markify.store.get('markify_posts_v1') as any)?.[ID]?.pausedUntil).toBeTruthy();
        await page.reload();
        await markify.ready();
        await expect(toggle(page)).toHaveText('🙈 1 hidden');
        await page.waitForTimeout(1000);
        expect(markify.apiRequests(posts)).toHaveLength(1);
    });

    test('no rule hides a thread the reader has answered; by hand it can still go', async ({ markify, page }) => {
        setRules(markify, ID, { 'user-a': { name: 'Timelines', when: 'timeline' } });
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
        markify.store.set('markify_agent_api_v1', { sites: { [ID]: { token, createdAt: '' } } });
        setRules(markify, ID, { 'user-a': { name: 'Shanghai', when: '上海' } });
        await markify.open(BOARD);
        await hideButton(page, '1032').click();
        await expect(toggle(page)).toHaveText('🙈 2 hidden');
        const items = await page.evaluate(async value => (await (await (window as any).markify.connect(value)).list()).items, token);
        expect(Object.fromEntries(items.filter((item: any) => item.hidden).map((item: any) => [item.id, item.hidden]))).toEqual({
            1032: { by: 'reader' }, 1033: { by: 'rule', rule: 'Shanghai', text: expect.stringContaining('上海') },
        });
    });
});

for (const [name, viewport] of Object.entries({ phone: { width: 390, height: 844 }, tablet: { width: 820, height: 1180 }, desktop: { width: 1440, height: 900 } })) {
    test.describe(`rule editor, ${name}`, () => {
        test.use({ viewport, hasTouch: name !== 'desktop' });
        test('groups, a pattern and the preview fit the window', async ({ markify, page }, info) => {
            setRules(markify, ID, { 'user-a': { name: 'Strings', when: '(title contains ["guitar", "吉他"] or anywhere matches /nylon strings?|violin bows?/) and not ("上海" or ("piano" and title contains "digital"))', pages: ['/home/forum/160'] } });
            await markify.open(BOARD);
            await markify.runMenu('Settings');
            const rule = settings(page, '[data-rule="user-a"]');
            await rule.locator('[data-part="rule"] > summary').click();
            await rule.locator('[data-part="text"] > summary').click();
            await rule.locator('[data-part="preview"] summary').click();
            await rule.scrollIntoViewIfNeeded();
            const card = (await rule.boundingBox())!;
            for (const part of await rule.locator('select, textarea, button, input, .group').all()) {
                if (!await part.isVisible()) continue;
                const box = (await part.boundingBox())!;
                expect(box.x).toBeGreaterThanOrEqual(card.x);
                expect(box.x + box.width).toBeLessThanOrEqual(card.x + card.width);
            }
            const picture = await rule.screenshot();
            await rule.screenshot({ path: `/tmp/shots/editor-${name}.jpg`, type: 'jpeg', quality: 70 });
            await info.attach(`rule-editor-${name}`, { body: picture, contentType: 'image/png' });
        });
    });
}

test.describe('in Chinese', () => {
    test.use({ locale: 'zh-CN' });
    test('reasons and what is wrong with a rule follow the browser language', async ({ markify, page }, info) => {
        setRules(markify, ID, { 'user-a': { name: '上海的', when: '上海' } });
        await markify.open(BOARD);
        await expect(toggle(page)).toHaveText('🙈 已隐藏 1');
        await toggle(page).click();
        await expect(note(page, '1033')).toContainText('被规则“上海的”隐藏');
        await expect(note(page, '1033').getByRole('button')).toHaveText('这个帖子一直显示');
        await markify.runMenu('Settings');
        await settings(page, '[data-action="rule-add"]').click();
        await page.keyboard.type('鼓');
        const rule = settings(page, '[data-rule]').last();
        await rule.locator('[data-part="text"] summary').click();
        await rule.locator('[data-rule-field="when"]').fill('title contains “drum');
        await expect(rule.locator('[data-part="error"]')).toContainText(/[一-鿿]/);
        await rule.locator('[data-rule-field="when"]').fill('title contains “drum”');
        await expect(rule.locator('[data-part="error"]')).toBeEmpty();
        await expect(rule.locator('[data-part="preview"] summary')).toHaveText(`当前列表的 ${musicIds.length} 个帖子里会隐藏 1 个`);
        await rule.scrollIntoViewIfNeeded();
        await page.screenshot({ path: '/tmp/shots/zh.jpg', type: 'jpeg', quality: 70 });
        await info.attach('rule-builder-zh', { body: await page.screenshot(), contentType: 'image/png' });
    });
});
