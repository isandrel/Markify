/**
 * The userscript contract every Discourse site must meet, derived from its fixture
 * spec. A site's spec file is a single `discourseSuite(...)` call.
 */
import { parse as parseYaml } from 'yaml';
import { test, expect } from './harness';
import { discourseReplies, discourseRows, type DiscourseSpec } from '../fixtures';
import { hideSuite } from './hide-suite';
import { repliesSuite } from './replies-suite';
import { today } from './time';

type Page = import('@playwright/test').Page;

export interface DiscourseSite {
    /** Stable profile id (config/adapters/<id>.toml). */
    id: string;
    spec: DiscourseSpec;
    /** Profile metadata tags expected in frontmatter. */
    tags: string[];
}

/** Mirrors core's filename sanitising for the characters these fixtures use. */
const fileName = (title: string) => title.replace(/[<>:"/\\|?*]/g, '-').replace(/-+/g, '-').trim();
const boxIds = (page: Page) => page.locator('.markify-batch-checkbox').evaluateAll(list => list.map(box => (box as HTMLInputElement).dataset.itemId));

export function discourseSuite({ id, spec, tags }: DiscourseSite): void {
    const origin = spec.origin;
    const entries = Object.entries(spec.topics);
    const [multiId, multi] = entries.find(([, topic]) => !topic.status && topic.pages.length > 1)!;
    const [singleId, single] = entries.find(([, topic]) => !topic.status && topic.pages.length === 1)!;
    const failing = entries.filter(([, topic]) => topic.status);
    const ok = (ids: string[]) => ids.filter(topic => !spec.topics[topic].status);

    test.describe(`${id}: topic page`, () => {
        test('Download joins every raw page, with the clean topic title and profile tags', async ({ markify, page }) => {
            await markify.open(`${origin}/t/some-slug/${multiId}`);
            await expect(page.locator('#markify-container')).toBeVisible();
            // The page title carries the category too; the export must not.
            expect(await page.title()).toBe(`${multi.title} - ${multi.category} - ${spec.siteTitle}`);

            const { name, text } = await markify.download(() => page.locator('#markify-download-btn').click());
            expect(name).toBe(`${fileName(multi.title)}.md`);
            expect(text.startsWith(`---\ntitle: "${multi.title}"\nsource: ${origin}/t/some-slug/${multiId}\n`)).toBe(true);
            expect(text).toContain(`tags:\n${tags.map(tag => `  - ${tag}`).join('\n')}\n`);
            expect(text).toContain(`${multi.pages[0]}\n\n---\n\n${multi.pages[1]}`);

            const raw = markify.apiRequests(`${origin}/raw/`);
            expect(raw.map(r => r.url)).toEqual(Array.from({ length: multi.pages.length + 1 }, (_, i) => `${origin}/raw/${multiId}?page=${i + 1}`));
            expect(raw.every(r => r.via === 'page' && r.headers.accept === 'text/plain')).toBe(true);
            await expect.poll(() => Object.keys((markify.store.get('markify_download_history') ?? {}) as object)).toEqual([`${id}:${multiId}`]);
        });

        test('Copy, slugless and post-number URLs resolve the same topic', async ({ markify, page }) => {
            await markify.open(`${origin}/t/topic/${singleId}/5`);
            await page.locator('#markify-copy-btn').click();
            await markify.lastNotification('Copied to clipboard!');
            expect(markify.clipboard[0]).toContain(single.pages[0]);
            expect(markify.clipboard[0]).toContain(`title: "${single.title}"`);

            await markify.open(`${origin}/t/${singleId}`);
            expect((await markify.download(() => page.locator('#markify-download-btn').click())).name).toBe(`${fileName(single.title)}.md`);
        });

        test('scrolling, which changes the address, asks for nothing, cancels nothing and leaves the site\'s header alone', async ({ markify, page }) => {
            markify.store.set('markify_download_history', { [`${id}:${multiId}`]: { id: multiId, site: id, title: multi.title, downloadedAt: '2030-01-01T00:00:00.000Z', type: 'single' } });
            await markify.open(`${origin}/t/some-slug/${multiId}`);
            const mark = page.locator('[data-markify-owned="history"]');
            const checks = () => markify.apiRequests(`${origin}/t/${multiId}.json`).length;
            await expect(page.locator('#topic-title [data-markify-owned="history"]')).toHaveCount(1);
            await expect.poll(checks).toBe(1);
            // Discourse docks the title in its header and puts the post number in the address.
            await page.evaluate(() => {
                document.querySelector('#topic-title')!.remove();
                document.body.insertAdjacentHTML('afterbegin', '<header class="d-header"><h1 class="header-title">Docked</h1></header>');
            });
            const { text } = await markify.download(async () => {
                await page.locator('#markify-download-btn').click();
                for (const post of [5, 9]) {
                    await page.evaluate(number => history.replaceState(null, '', location.pathname.replace(/(\/t\/[^/]+\/\d+).*/, `$1/${number}`)), post);
                    await page.waitForTimeout(700);
                }
            });
            expect(text).toContain(multi.pages[0]);
            await expect(page.locator('.d-header [data-markify-owned="history"]')).toHaveCount(0);
            await expect(mark).toHaveCount(1);
            // The export reads the topic's details once; nothing else asked for them.
            expect(checks()).toBeLessThanOrEqual(2);
        });

        for (const [topicId, topic] of failing) {
            test(`HTTP ${topic.status} from /raw/ fails visibly without history`, async ({ markify, page }) => {
                await markify.open(`${origin}/t/x/${topicId}`);
                let downloads = 0;
                page.on('download', () => downloads++);
                await page.locator('#markify-download-btn').click();
                const { text } = await markify.lastNotification('Failed to convert page');
                expect(text).toContain(`HTTP ${topic.status} during topic`);
                if (topic.status === 403 || topic.status === 404) expect(text).toContain('login');
                expect(downloads).toBe(0);
                expect(markify.store.get('markify_download_history')).toBeUndefined();
                await expect(page.locator('#markify-download-btn')).toHaveText('📥 Download');
            });
        }

        if (spec.rich) {
            const { id: richId, expect: expected } = spec.rich;
            const rich = spec.topics[richId];
            test('Discourse-only syntax becomes portable Markdown, with topic details from /t/{id}.json', async ({ markify, page }) => {
                await markify.open(`${origin}/t/x/${richId}`);
                const { text } = await markify.download(() => page.locator('#markify-download-btn').click());
                for (const fragment of expected) expect(text).toContain(fragment);
                expect(text).not.toMatch(/upload:\/\/|\[\/?(?:quote|details|spoiler)\b/);
                const meta = parseYaml(text.match(/^---\n([\s\S]*?)\n---\n/)![1]);
                expect(meta).toMatchObject({ title: rich.title, author: rich.author, views: 321, likes: 12, tags: [...tags, ...(rich.tags ?? [])] });
            });
        }

        if (spec.gap) {
            const { id: gapId, missing } = spec.gap;
            test('posts the site lists but does not send are counted in the file and the message; numbers of deleted posts are no gap', async ({ markify, page }) => {
                await markify.open(`${origin}/t/x/${gapId}`);
                const { text } = await markify.download(() => page.locator('#markify-download-btn').click());
                expect(text).toMatch(new RegExp(`^\\*Not included: posts ×${missing} \\(.+\\)\\.\\*$`, 'm'));
                expect(text).toContain(spec.topics[gapId].pages[0].split('\n')[0]);
                expect((await markify.lastNotification('Downloaded as')).text).toContain(`Not included: posts ×${missing} (`);

                // This one's numbers jump from #1 to #21, and every post it lists is there.
                await markify.open(`${origin}/t/x/${multiId}`);
                const whole = await markify.download(() => page.locator('#markify-download-btn').click());
                expect(whole.text).not.toContain('Not included');
                expect((await markify.lastNotification(`Downloaded as ${fileName(multi.title)}`)).text).not.toContain('Not included');
            });
        }

        test('categories home shows no Markify controls', async ({ markify, page }) => {
            await markify.open(`${origin}/categories`);
            await expect(page.locator('#markify-container')).toBeHidden();
            await expect(page.locator('#markify-batch-panel')).toHaveCount(0);
        });
    });

    test.describe(`${id}: listings`, () => {
        test('category batch: rows in the topic list only; failures stay selected', async ({ markify, page }) => {
            await markify.open(`${origin}/c/${spec.category.path}`);
            await expect.poll(() => boxIds(page)).toEqual(spec.category.ids);
            await expect(page.locator('td.main-link .markify-checkbox-wrapper')).toHaveCount(spec.category.ids.length);
            await expect(page.locator('aside .markify-batch-checkbox')).toHaveCount(0);

            await page.locator('#markify-select-all').check();
            const zip = await markify.downloadZip(() => page.locator('#markify-batch-panel button').click());
            expect(zip.name).toBe(`${id}-category-${spec.category.name}-${today()}.zip`);
            const succeeded = ok(spec.category.ids);
            expect(Object.keys(zip.files).sort()).toEqual(succeeded.map(topic => `${topic} - ${fileName(spec.topics[topic].title)}.md`).sort());
            const failed = spec.category.ids.filter(topic => spec.topics[topic].status);
            const notice = await markify.lastNotification('Download started for');
            expect(notice.text).toContain(`${succeeded.length}/${spec.category.ids.length} items`);
            for (const topic of failed) {
                expect(notice.text).toContain(`${spec.topics[topic].title}: HTTP ${spec.topics[topic].status} during topic`);
                await expect(page.locator(`[data-item-id="${topic}"]`)).toBeChecked();
            }
            const history = Object.keys(markify.store.get('markify_download_history') as object).sort();
            expect(history).toEqual(succeeded.map(topic => `${id}:${topic}`).sort());
        });

        test('latest: rows loaded by infinite scroll join the selection list', async ({ markify, page }) => {
            await markify.open(`${origin}/latest`);
            await expect.poll(() => boxIds(page)).toEqual(spec.latest);
            await page.locator(`[data-item-id="${spec.latest[0]}"]`).check();
            const more = Object.keys(spec.topics).filter(topic => !spec.latest.includes(topic)).slice(0, 1);
            await page.evaluate(rows => document.querySelector('#main-outlet .topic-list-body')!.insertAdjacentHTML('beforeend', rows), discourseRows(spec, more));
            await expect.poll(() => boxIds(page)).toEqual([...spec.latest, ...more]);
            await expect(page.locator(`[data-item-id="${spec.latest[0]}"]`)).toBeChecked();
            await expect(page.locator('#markify-batch-panel button')).toHaveText('📥 Download Selected (1)');
            const zip = await markify.downloadZip(() => page.locator('#markify-batch-panel button').click());
            expect(zip.name).toBe(`${id}-latest-latest-${today()}.zip`);
            // The row says so at once, without a reload.
            await expect(page.locator(`.markify-checkbox-wrapper:has([data-item-id="${spec.latest[0]}"]) .markify-history-indicator`)).toHaveAttribute('data-markify-status', /downloaded|updated/);
            expect(Object.keys(zip.files)).toEqual([`${spec.latest[0]} - ${fileName(spec.topics[spec.latest[0]].title)}.md`]);
        });

        test('tag and search listings use their own layouts', async ({ markify, page }) => {
            await markify.open(`${origin}/tag/${spec.tag.name}`);
            await expect.poll(() => boxIds(page)).toEqual(spec.tag.ids);

            await markify.open(`${origin}/search?q=${spec.search.query}`);
            await expect.poll(() => boxIds(page)).toEqual(spec.search.ids);
            await page.locator('#markify-select-all').check();
            const zip = await markify.downloadZip(() => page.locator('#markify-batch-panel button').click());
            expect(zip.name).toBe(`${id}-search-Search results-${today()}.zip`);
            expect(Object.keys(zip.files).sort()).toEqual(ok(spec.search.ids).map(topic => `${topic} - ${fileName(spec.topics[topic].title)}.md`).sort());
        });

        test('topics already downloaded are marked on listings', async ({ markify, page }) => {
            await markify.open(`${origin}/t/x/${singleId}`);
            await markify.download(() => page.locator('#markify-download-btn').click());
            await expect.poll(() => markify.store.has('markify_download_history')).toBe(true);
            await markify.open(`${origin}/c/${spec.category.path}`);
            const marked = page.locator('.markify-checkbox-wrapper:has(span[title="Already downloaded"]) input');
            await expect(marked).toHaveCount(1);
            await expect(marked).toHaveAttribute('data-item-id', singleId);
        });
    });

    const [several, once] = spec.latest;
    hideSuite({
        id, listing: `${origin}/latest`, threads: [...spec.latest].reverse().map(topic => ({ id: topic, title: spec.topics[topic].title, url: `${origin}/t/x/${topic}` })),
        // The line after "name | time | #1".
        post: { thread: several, words: spec.topics[several].pages[0].split('\n').filter(Boolean)[1], request: `${origin}/raw/` },
    });
    repliesSuite({
        id, listing: `${origin}/latest`, single: once, none: spec.latest[2],
        several: { thread: several, replies: discourseReplies(spec).filter(reply => reply.topic === several).map(reply => ({ text: reply.text, url: `${origin}/t/${several}/${reply.number}` })) },
        requests: { account: `${origin}/session/current.json`, list: `${origin}/user_actions.json` },
        signedOut: { status: 404, body: '' },
    });
}
