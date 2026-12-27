import { describe, expect, test } from 'bun:test';
import { fetchOwnReplies } from '../src';
import { loadConfigFromDisk } from '../src/config/disk';
import { applyUserOverrides, normalizeProfile } from '../src/config';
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
        const { asked, fetcher } = discourse(35);
        const result = await fetchOwnReplies(fetcher, forum);
        expect(asked).toEqual(['/session/current.json', '/user_actions.json?username=reader_one&filter=5&offset=0&limit=30', '/user_actions.json?username=reader_one&filter=5&offset=30&limit=30']);
        expect(result).toMatchObject({ account: 'reader_one', signedOut: false });
        expect(result.replies).toHaveLength(35);
        expect(result.replies[1]).toEqual({ id: '4999', threadId: '101', text: 'Reply & 1…', date: day(1), url: 'https://www.uscardforum.com/t/101/2' });
    });

    test('a later round stops at a reply it knows, but not at one of another account', async () => {
        const known = { account: 'reader_one', ids: new Set(['4990']) };
        const same = discourse(200);
        await fetchOwnReplies(same.fetcher, forum, known);
        expect(same.asked).toHaveLength(2);
        const other = discourse(200, 'reader_two');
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

    test('a user can turn it off and change its pace, not where it reads; the profile is checked', () => {
        const override = (replies: object) => applyUserOverrides(adapters, { schema_version: 1, sites: { uscardforum: { replies } } }).uscardforum.replies;
        expect(override({ enabled: false, refresh_minutes: 60 })).toEqual({ ...adapters.uscardforum.replies!, enabled: false, refresh_minutes: 60 });
        expect(() => override({ list_endpoint: 'https://example.org/x.json' })).toThrow();
        const check = (replies: object) => () => normalizeProfile({ ...adapters.uscardforum, replies: { ...adapters.uscardforum.replies, ...replies } });
        expect(check({ list_endpoint: 'https://example.org/{account}' })).toThrow('Missing endpoint host example.org');
        expect(check({ account_endpoint: undefined, account_field: undefined })).toThrow('Required for {account}');
        expect(check({ list_endpoint: '{base_url}/x?after={cursor}' })).toThrow('next_cursor');
    });
});
