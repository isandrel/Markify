import { describe, expect, test } from 'bun:test';
import { fetchOwnReplies } from '../src';
import { loadConfigFromDisk } from '../src/config/disk';
import { applyUserOverrides, normalizeProfile, repliesLimits } from '../src/config';
import type { AdapterConfig } from '../src/config';
import type { HttpFetcher } from '../src/types';

const { adapters } = loadConfigFromDisk();
/** Without the pause between two requests. */
const quick = (profile: AdapterConfig): AdapterConfig => ({ ...profile, api: { ...profile.api, page_delay: undefined } });
const forum = quick(adapters.uscardforum);
const reddit = quick(adapters.reddit);
const day = (number: number) => new Date(Date.UTC(2026, 0, 1) - number * 86_400_000).toISOString();
const action = (number: number) => ({ topic_id: 100 + number, post_id: 5000 - number, post_number: 2, excerpt: `Reply &amp; <b>${number}</b>&hellip;`, created_at: day(number) });

function site(respond: (url: URL) => { status?: number; body?: unknown }) {
    const asked: string[] = [];
    const fetcher: HttpFetcher = { get: async address => {
        const url = new URL(address);
        asked.push(url.pathname + url.search);
        const { status = 200, body = '' } = respond(url);
        return { status, ok: status < 300, text: typeof body === 'string' ? body : JSON.stringify(body) };
    } };
    return { asked, fetcher };
}
const discourse = (total: number, user = 'reader_one') => site(url => url.pathname === '/session/current.json'
    ? { body: { current_user: { username: user } } }
    : { body: { user_actions: Array.from({ length: total }, (_, index) => action(index)).slice(Number(url.searchParams.get('offset'))).slice(0, Number(url.searchParams.get('limit'))) } });

describe('own replies', () => {
    test('the first round reads page after page to the end; text is plain and the link opens the reply', async () => {
        const size = forum.replies!.page_size;
        const { asked, fetcher } = discourse(size + 5);
        const result = await fetchOwnReplies(fetcher, forum);
        expect(asked).toEqual(['/session/current.json', ...[0, size].map(offset => `/user_actions.json?username=reader_one&filter=5&offset=${offset}&limit=${size}`)]);
        expect(result).toMatchObject({ account: 'reader_one', signedOut: false });
        expect(result.replies).toHaveLength(size + 5);
        expect(result.replies[1]).toEqual({ id: '4999', threadId: '101', text: 'Reply & 1…', date: day(1), url: 'https://www.uscardforum.com/t/101/2' });
    });

    test('a later round stops at a reply it knows, but not at one of another account', async () => {
        const known = { account: 'reader_one', ids: new Set(['4990']) };
        const same = discourse(1000);
        await fetchOwnReplies(same.fetcher, forum, known);
        expect(same.asked).toHaveLength(2);
        const other = discourse(1000, 'reader_two');
        await fetchOwnReplies(other.fetcher, forum, known);
        expect(other.asked).toHaveLength(1 + forum.replies!.max_pages);
    });

    test('a list read by cursor follows it and ends without one', async () => {
        const comment = (id: string, thread: string) => ({ kind: 't1', data: { id, link_id: thread, body: `Text\n\nof ${id}`, created_utc: 1767225600 } });
        const { asked, fetcher } = site(url => url.pathname === '/api/me.json' ? { body: { data: { name: 'reader_one' } } }
            : { body: { data: url.searchParams.get('after') ? { after: null, children: [comment('c2', 't3_def')] } : { after: 't1_c1', children: [comment('c1', 't3_abc'), comment('x', 'broken')] } } });
        const { replies } = await fetchOwnReplies(fetcher, reddit);
        expect(asked.slice(1)).toEqual(['/user/reader_one/comments.json?raw_json=1&limit=100&after=', '/user/reader_one/comments.json?raw_json=1&limit=100&after=t1_c1']);
        expect(replies.map(({ threadId, text, url }) => [threadId, text, url])).toEqual([
            ['abc', 'Text of c1', 'https://www.reddit.com/comments/abc/_/c1/'], ['def', 'Text of c2', 'https://www.reddit.com/comments/def/_/c2/']]);
    });

    test('1Point3Acres: another service, a numbered reader and pages from 0; forum code reads as text, without what was quoted', async () => {
        const profile = quick(adapters['1point3acres']);
        const post = (pid: number, message_bbcode: string) => ({ pid, tid: 1001, dateline: 1767225600 - pid, message_bbcode, thread: { tid: 1001, subject: 'x' } });
        const pages = [[post(1, '[quote]alice: hi[/quote]Thanks [b]you[/b], see nums[0] and [url=https://example.org/a]the guide[/url]')], [post(2, 'Second')]];
        const inputs: unknown[] = [];
        const { fetcher } = site(url => {
            if (url.pathname === '/trpc/user.me') return { body: { result: { data: { json: { uid: 7 } } } } };
            const { json } = JSON.parse(url.searchParams.get('input')!);
            inputs.push(json);
            return { body: { result: { data: { json: { data: pages[json.cursor], cursor: json.cursor ? null : 1, hasHidden: false } } } } };
        });
        const { account, replies } = await fetchOwnReplies(fetcher, profile);
        expect(account).toBe('7');
        expect(inputs).toEqual([{ uid: 7, cursor: 0 }, { uid: 7, cursor: 1 }]);
        expect(replies.map(({ threadId, text, url }) => [threadId, text, url])).toEqual([
            ['1001', 'Thanks you, see nums[0] and the guide', 'https://www.1point3acres.com/home/post/1'], ['1001', 'Second', 'https://www.1point3acres.com/home/post/2']]);
    });

    test('nobody signed in is an answer; a rate limit or human check is an error with its code', async () => {
        for (const answer of [{ status: 404 }, { status: 200, body: {} }]) {
            const { asked, fetcher } = site(() => answer);
            expect(await fetchOwnReplies(fetcher, forum)).toEqual({ signedOut: true, replies: [] });
            expect(asked).toHaveLength(1);
        }
        await expect(fetchOwnReplies(site(() => ({ status: 429 })).fetcher, forum)).rejects.toMatchObject({ code: 'RATE_LIMITED' });
        await expect(fetchOwnReplies(site(() => ({ status: 403, body: '<!DOCTYPE html><title>Just a moment...</title>' })).fetcher, forum)).rejects.toMatchObject({ code: 'CHALLENGE' });
    });

    test('long replies are kept as an excerpt', async () => {
        const { fetcher } = site(url => ({ body: url.pathname === '/session/current.json' ? { current_user: { username: 'a' } } : { user_actions: [{ ...action(1), excerpt: '回'.repeat(1000) }] } }));
        expect((await fetchOwnReplies(fetcher, forum)).replies[0].text).toBe(`${'回'.repeat(forum.replies!.excerpt_length)}…`);
    });

    test('a user can change how it looks and how often it reads, not where; the profile is checked', () => {
        const override = (replies: object) => applyUserOverrides(adapters, { schema_version: 1, sites: { uscardforum: { replies } } }).uscardforum.replies;
        const own = { enabled: false, icon: '★', max_shown: 10, refresh_minutes: 60, retry_minutes: 30, max_pages: 1, excerpt_length: 50 };
        expect(override(own)).toEqual({ ...adapters.uscardforum.replies!, ...own });
        for (const [key, { min, max }] of Object.entries(repliesLimits)) for (const value of [min - 1, max + 1, min + 0.5]) expect(() => override({ [key]: value })).toThrow();
        expect(() => override({ icon: '' })).toThrow();
        // For all sites at once; a site's own value wins, and a site without the feature stays without.
        const all = applyUserOverrides(adapters, { schema_version: 1, global: { replies: { max_shown: 5 } }, sites: { reddit: { replies: { max_shown: 1 } } } });
        expect([all.uscardforum, all.reddit, all.v2ex].map(profile => profile.replies?.max_shown)).toEqual([5, 1, undefined]);
        expect(() => override({ list_endpoint: 'https://example.org/x.json' })).toThrow();
        const check = (replies: object) => () => normalizeProfile({ ...adapters.uscardforum, replies: { ...adapters.uscardforum.replies, ...replies } });
        expect(check({ list_endpoint: 'https://example.org/{account}' })).toThrow('Missing endpoint host example.org');
        expect(check({ account_endpoint: undefined, account_field: undefined })).toThrow('Required for {account}');
        expect(check({ list_endpoint: '{base_url}/x?after={cursor}' })).toThrow('next_cursor');
    });
});
