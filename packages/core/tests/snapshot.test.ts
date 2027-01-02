import { describe, expect, test } from 'bun:test';
import { snapshotSource, updateSnapshot } from '../src';
import { loadConfigFromDisk } from '../src/config/disk';
import { fetchForumApiContent } from '../src/adapters/1point3acres';
import { fetchRedditContent } from '../src/adapters/reddit';
import type { SnapshotTexts } from '../src/snapshot';
import type { HttpFetcher } from '../src/types';

const config = loadConfigFromDisk();
const texts = (config.templates as { snapshot: SnapshotTexts }).snapshot;
const dates = { saved: '2026-01-01', now: '2026-02-01' };

describe('a saved 1Point3Acres thread', () => {
    const profile = config.adapters['1point3acres'];
    const rules = profile.snapshot!;
    const reply = (pid: number, text: string, extra: object = {}) => ({ pid, author: `user${pid}`, message_bbcode: text, dateline: pid, ...extra });
    /** The Markdown Markify exports for a thread in this state. */
    const exported = (opening: string, posts: object[], views = 1) => fetchForumApiContent('123', {
        get: async url => ({ status: 200, ok: true, text: JSON.stringify(url.includes('/posts/')
            ? { errno: 1, msg: 'login first' }
            : url.includes('nested-posts') ? { errno: 0, posts }
                : { errno: 0, thread: { subject: 'Title', author: 'Alice', message_bbcode: opening, dateline: 1, lastpost: 2, views, replies: posts.length, favtimes: 0 } }) }),
    } satisfies HttpFetcher, profile);
    const nested = (...data: object[]) => ({ replies: { count: data.length, data } });
    const update = async (previous: string, current: string) => updateSnapshot(previous, current, rules, texts, dates);

    test('gets new replies; counts are not an edit; the same export changes nothing', async () => {
        const saved = await exported('Hello', [reply(1, 'one')]);
        const { markdown, changes } = await update(saved, await exported('Hello', [reply(1, 'one', { votes: { upvote: 4 } }), reply(2, 'two')], 99));
        expect(changes).toEqual({ added: ['2'], edited: [], removed: [], unconfirmed: [], unchanged: 1, openingEdited: false });
        expect(markdown).toContain('**user1** - *1970-01-01T00:00:01.000Z* · 赞 4');
        expect(markdown).toContain('views: 99');
        expect((await update(markdown, markdown)).markdown).toBe(markdown);
    });

    test('keeps removed posts in their place and text an edit took away, once', async () => {
        const saved = await exported('Hello\nsecret', [reply(1, 'one', nested(reply(11, 'n1'), reply(12, 'n2'))), reply(2, 'two'), reply(3, 'three')]);
        const later = await exported('Hello', [reply(1, 'one', nested(reply(11, '[b]edited[/b]'))), reply(3, 'three')]);
        const first = await update(saved, later);
        expect(first.changes).toEqual({ added: [], edited: ['11'], removed: ['12', '2'], unconfirmed: [], unchanged: 2, openingEdited: true });
        const order = ['secret', '**edited**', '> > n1', 'post:12', '> n2', 'post:2 ', 'two', 'post:3 '].map(text => first.markdown.indexOf(text));
        expect(order.every((at, index) => at > (order[index - 1] ?? 0))).toBe(true);
        expect(first.markdown).toContain('<!-- post:2 -->\n*No longer on the site (2026-02-01); kept from the saved copy.* <!-- markify:removed -->');
        expect(first.markdown).toContain('> [!quote]- Earlier version, saved 2026-01-01');
        const second = await update(first.markdown, later);
        expect(second.markdown).toBe(first.markdown);
        expect(second.changes).toMatchObject({ added: [], edited: [], removed: [], openingEdited: false });
    });

    test('an export with gaps never declares a post removed', async () => {
        const saved = await exported('Hello', [reply(1, 'one', nested(reply(11, 'n1'), reply(12, 'n2')))]);
        const { markdown, changes } = await update(saved, await exported('Hello', [reply(1, 'one', { replies: { count: 2, data: [reply(11, 'n1')] } })]));
        expect(changes).toMatchObject({ removed: [], unconfirmed: ['12'] });
        expect(markdown).toContain('> n2');
        expect(markdown).not.toContain('No longer on the site');
    });

    test('content hidden without a login is kept from the saved copy, and its notice is not an edit', async () => {
        const notice = '本帖隐藏内容需要积分高于 100 才可浏览。';
        const [open, closed] = [await exported('Hello\nsecret', [reply(1, 'one')]), await exported(`Hello\n${notice}`, [reply(1, 'one')])];
        expect((await update(open, closed)).markdown).toContain('> secret');
        const opened = await update(closed, open);
        expect(opened.markdown).toContain('secret');
        expect(opened.markdown).not.toContain(notice);
        expect(opened.markdown).not.toContain('Earlier version');
    });

    test('a note about a part left out is not an edit, and comes and goes with the export', async () => {
        const note = '*Not included: poll (Markify cannot convert this part yet).*';
        const plain = await exported('Hello', [reply(1, 'one')]);
        const noted = plain.replace('Hello', `Hello\n\n${note}`);
        for (const [from, to] of [[plain, noted], [noted, plain]]) {
            const { markdown, changes } = await update(from, to);
            expect(changes).toMatchObject({ edited: [], openingEdited: false });
            expect(markdown.includes('Not included')).toBe(to === noted);
        }
    });

    test('keeps fields and tags added to the note', async () => {
        const saved = (await exported('Hello', [])).replace('tags:\n', 'rating: 5\ntags:\n  - mine\n');
        const { markdown } = await update(saved, await exported('Hello', []));
        expect(markdown).toMatch(/\ntags:\n  - 1point3acres\n  - forum\n  - mine\nrating: 5\n---\n/);
        expect(snapshotSource(markdown)).toEqual({ url: 'https://www.1point3acres.com/bbs/thread-123-1-1.html', saved: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/) });
    });
});

test('a Discourse topic is compared by post number', () => {
    const rules = config.adapters.uscardforum.snapshot!;
    const topic = (...posts: string[]) => posts.join('\n\n-------------------------\n\n');
    const saved = topic('amy | 2026-01-01 00:00:00 UTC | #1\n\nDeal', 'bob | 2026-01-01 00:00:00 UTC | #2\n\n> Deal\n\nGone soon', 'cat | 2026-01-01 00:00:00 UTC | #3\n\nThanks');
    const { markdown, changes } = updateSnapshot(saved, topic('amy | 2026-01-01 00:00:00 UTC | #1\n\nDeal', 'cat | 2026-01-01 00:00:00 UTC | #3\n\nThanks', 'dan | 2026-01-02 00:00:00 UTC | #4\n\nNew'), rules, texts, dates);
    expect(changes).toMatchObject({ added: ['4'], removed: ['2'], edited: [], unchanged: 2 });
    expect(markdown.indexOf('Gone soon')).toBeLessThan(markdown.indexOf('#3'));
});

test('posts a Discourse export could not get are kept, not taken for removed', () => {
    const post = (number: number) => `amy | 2026-01-01 00:00:00 UTC | #${number}\n\ntext ${number}`;
    const current = `*Not included: posts ×1 (reason).*\n\n${post(1)}\n\n${post(3)}`;
    for (const site of ['uscardforum', 'linuxdo']) {
        const { markdown, changes } = updateSnapshot([1, 2, 3].map(post).join('\n\n'), current, config.adapters[site].snapshot!, texts, dates);
        expect(changes).toMatchObject({ removed: [], unconfirmed: ['2'], openingEdited: false });
        expect(markdown).toContain('text 2');
        expect(markdown).not.toContain('No longer on the site');
    }
});

test('a Reddit comment that was deleted keeps its text', async () => {
    const profile = config.adapters.reddit;
    const listing = (children: unknown[]) => ({ kind: 'Listing', data: { children } });
    const exported = (body: string, score: number) => fetchRedditContent('p1', { get: async () => ({ status: 200, ok: true, text: JSON.stringify([
        listing([{ kind: 't3', data: { id: 'p1', title: 'Post', author: 'op', subreddit: 'test', created_utc: 1767225600, score: 5, num_comments: 1, is_self: true, selftext: 'Hi' } }]),
        listing([{ kind: 't1', data: { id: 'c1', author: 'ann', body, score, created_utc: 1767225600, parent_id: 't3_p1', replies: '' } }]),
    ]) }) }, profile);
    const saved = await exported('Useful answer', 1);
    expect(updateSnapshot(saved, await exported('Useful answer', 7), profile.snapshot!, texts, dates).changes).toMatchObject({ edited: [], unchanged: 1 });
    const { markdown, changes } = updateSnapshot(saved, await exported('[deleted]', 1), profile.snapshot!, texts, dates);
    expect(changes.edited).toEqual(['c1']);
    expect(markdown).toContain('[deleted]');
    expect(markdown).toContain('> Useful answer');
});
