import { describe, expect, test } from 'bun:test';
import { loadConfigFromDisk } from '@markify/core/config/disk';
import { applyUserOverrides } from '@markify/core/config';
import { HIDDEN_STORAGE_KEY, addMarks, decide, hiddenThreads, loadMarks, markThread, readPosts, splitBackup, threadFacts, withMarks, type PostsState, type ValueStorage } from '../src/hide';

const { adapters } = loadConfigFromDisk();
const profile = applyUserOverrides(adapters, { schema_version: 1, sites: { '1point3acres': { hide: { max_reads: 3, rules: { 'user-a': { name: 'Mine', when: 'guitar or post contains "guitar"' } } } } } })['1point3acres'];
const BOARD = '/home/forum/160';
const memory = (): ValueStorage & { data: Map<string, unknown> } => {
    const data = new Map<string, unknown>();
    return { data, getValue: async (key, fallback) => data.get(key) ?? fallback, setValue: async (key, value) => { data.set(key, value); } };
};
const mark = (hidden: boolean, day: number, title = 'T') => ({ hidden, title, at: `2026-01-0${day}T00:00:00.000Z` });

describe('threads hidden by hand', () => {
    test('two marks at once are both kept; the later word on a thread counts', async () => {
        const store = memory();
        await Promise.all([markThread('a', '1', 'One', true, store), markThread('a', '2', 'Two', true, store), markThread('b', '1', 'Other', true, store)]);
        expect(hiddenThreads(await loadMarks(store), 'a').map(entry => entry.id).sort()).toEqual(['1', '2']);
        await markThread('a', '1', 'One', false, store);
        expect(hiddenThreads(await loadMarks(store)).map(({ site, id }) => `${site}:${id}`).sort()).toEqual(['a:2', 'b:1']);
        expect((await loadMarks(store)).a['1'].hidden).toBe(false);
    });

    test('a backup is added to what is here and never overrides a later word', async () => {
        const store = memory();
        store.data.set(HIDDEN_STORAGE_KEY, { a: { 1: mark(false, 5), 2: mark(true, 1) } });
        expect(await addMarks({ a: { 1: mark(true, 3), 2: mark(false, 2), 3: mark(true, 1) } }, store)).toBe(2);
        expect(await loadMarks(store)).toEqual({ a: { 1: mark(false, 5), 2: mark(false, 2), 3: mark(true, 1) } });
    });

    test('the settings backup carries them and is checked', () => {
        const settings = { schema_version: 1, global: {}, sites: {} };
        const marks = { a: { 1: mark(true, 1) } };
        expect(withMarks(settings, {})).toBe(settings);
        expect(splitBackup(JSON.parse(JSON.stringify(withMarks(settings, marks))))).toEqual({ overrides: settings, marks });
        expect(splitBackup(settings)).toEqual({ overrides: settings, marks: {} });
        for (const hidden of [[], { a: 1 }, { a: { 1: true } }, { a: { 1: { ...mark(true, 1), at: 'soon' } } }]) expect(() => splitBackup({ ...settings, hidden })).toThrow('hidden');
    });
});

describe('the decision for a thread', () => {
    const element = { nodeType: 1, childNodes: [{ nodeType: 3, textContent: ' Music shop ' }], hasAttribute: () => false } as unknown as HTMLElement;
    const row = (title: string, fields = {}) => ({ id: '1', title, element, fields });
    const known = { marks: {}, posts: {}, answered: new Set<string>() };
    test('the reader\'s own word, then an answered thread stays, then the rules', () => {
        const guitar = row('A guitar');
        expect(decide(guitar, known, profile.hide, BOARD)).toEqual({ hidden: { by: 'rule', rule: 'user-a', name: 'Mine', text: 'A guitar' } });
        expect(decide(guitar, { ...known, answered: new Set(['1']) }, profile.hide, BOARD)).toEqual({});
        expect(decide(guitar, { ...known, marks: { 1: mark(false, 1) } }, profile.hide, BOARD)).toEqual({});
        expect(decide(guitar, { ...known, marks: { 1: mark(true, 1) }, answered: new Set(['1']) }, profile.hide, '/')).toEqual({ hidden: { by: 'reader' } });
    });
    test('the first post is wanted once; one without text leaves the thread on the list', () => {
        const other = row('For sale');
        expect(decide(other, known, profile.hide, BOARD)).toEqual({ needsPost: true });
        expect(decide(other, { ...known, posts: { 1: { text: 'An old guitar' } } }, profile.hide, BOARD).hidden).toMatchObject({ text: 'An old guitar' });
        for (const text of ['', 'A piano']) expect(decide(other, { ...known, posts: { 1: { text } } }, profile.hide, BOARD)).toEqual({});
    });
    test('what the list shows becomes text and numbers', () => {
        expect(threadFacts(row('T', { author: 'mia', replies: '1.2k' }), {})).toEqual({ title: 'T', text: ['T', 'Music shop'], author: 'mia', replies: 1200, post: undefined });
    });
});

describe('reading first posts', () => {
    const now = Date.parse('2026-03-10T00:00:00Z');
    const day = (ago: number) => new Date(now - ago * 86_400_000).toISOString();
    const round = async (state: PostsState, ids: string[], respond: (id: string) => { status: number; body?: string }, stopAfter = Infinity) => {
        const asked: string[] = [];
        const abort = new AbortController();
        let pauses = 0;
        await readPosts(ids, profile, {
            fetcher: { get: async url => {
                const id = url.split('/').at(-1)!;
                asked.push(id);
                const { status, body = JSON.stringify({ errno: 0, thread: { message_bbcode: `Post ${id}` } }) } = respond(id);
                return { status, ok: status < 300, text: body };
            } },
            load: async () => state, store: async next => { state = next; }, now: () => now,
            delay: async () => { if (++pauses >= stopAfter) { abort.abort(); throw new Error('aborted'); } },
        }, abort.signal, () => undefined);
        return { asked, state, pauses };
    };

    test('each once, with a pause between two, at most as many as allowed; old ones are dropped', async () => {
        const { asked, state, pauses } = await round({ posts: { 1: { text: 'known', at: day(1) }, 9: { text: 'old', at: day(profile.hide.post!.keep_days + 1) } } }, ['1', '2', '3', '4', '5'], () => ({ status: 200 }));
        expect(asked).toEqual(['2', '3', '4']);
        expect(pauses).toBe(2);
        expect(Object.entries(state.posts).map(([id, post]) => [id, post.text])).toEqual([['1', 'known'], ['2', 'Post 2'], ['3', 'Post 3'], ['4', 'Post 4']]);
    });
    test('a post the site refuses is not asked for again; an outage ends the round without a mark', async () => {
        const { asked, state } = await round({ posts: {} }, ['1', '2', '3'], id => (id === '1' ? { status: 403 } : id === '2' ? { status: 200, body: 'broken' } : { status: 200 }));
        expect(asked).toEqual(['1', '2', '3']);
        expect(state.posts['1'].text).toBe('');
        const down = await round({ posts: {} }, ['1', '2'], () => { throw new Error('offline'); });
        expect(down.asked).toEqual(['1']);
        expect(down.state.posts).toEqual({});
    });
    test('a rate limit ends it and keeps it quiet for a while; leaving the list ends it too', async () => {
        const limited = await round({ posts: {} }, ['1', '2', '3'], id => ({ status: id === '2' ? 429 : 200 }));
        expect(limited.asked).toEqual(['1', '2']);
        expect(Object.keys(limited.state.posts)).toEqual(['1']);
        expect(Date.parse(limited.state.pausedUntil!) - now).toBe(profile.hide.retry_minutes * 60_000);
        expect((await round(limited.state, ['3'], () => ({ status: 200 }))).asked).toEqual([]);
        expect((await round({ ...limited.state, pausedUntil: day(0) }, ['3'], () => ({ status: 200 }))).asked).toEqual(['3']);
        expect((await round({ posts: {} }, ['1', '2', '3'], () => ({ status: 200 }), 1)).asked).toEqual(['1']);
    });
});
