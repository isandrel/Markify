import { describe, expect, test } from 'bun:test';
import { fetchFirstPost, matchHideRules, rulesNeedPosts, type ThreadFacts } from '../src';
import { loadConfigFromDisk } from '../src/config/disk';
import { applyUserOverrides, formatRuleList, hideLimits, normalizeProfile, parseRuleList, type AdapterConfig } from '../src/config';
import type { HttpFetcher } from '../src/types';

const { adapters } = loadConfigFromDisk();
const acres = adapters['1point3acres'];
const BOARD = '/home/forum/160?page=2';
const change = (hide: object, layer: 'global' | 'sites' = 'sites') => applyUserOverrides(adapters, { schema_version: 1, ...(layer === 'global' ? { global: { hide } } : { sites: { '1point3acres': { hide } } }) });
const own = (rule: object) => change({ rules: { 'user-a': { name: 'Mine', ...rule } } })['1point3acres'].hide;
const thread = (title: string, others: ThreadFacts = {}): ThreadFacts => ({ title, text: [title], ...others });

describe('hide rules', () => {
    test('no site brings rules: what someone does not want to see is theirs to say', () => {
        for (const profile of Object.values(adapters)) {
            expect(profile.hide.rules).toEqual({});
            expect(rulesNeedPosts(profile.hide, BOARD)).toBe(false);
        }
    });

    test('the first one a thread meets hides it; one that is off does not', () => {
        const { rules } = change({ rules: { 'user-a': { name: 'A', when: 'guitar', enabled: false }, 'user-b': { name: 'B', when: 'title contains "guitar"' }, 'user-c': { name: 'C', when: 'guitar' } } })['1point3acres'].hide;
        expect(matchHideRules(rules, thread('A guitar'), BOARD)).toEqual({ hit: { rule: 'user-b', name: 'B', text: 'A guitar' } });
        expect(matchHideRules(rules, thread('A piano'), BOARD)).toEqual({});
        expect(matchHideRules(own({ when: 'not piano' }).rules, thread('A guitar'), BOARD)).toEqual({ hit: { rule: 'user-a', name: 'Mine', text: '' } });
    });

    test('only on its lists; a board number is not found inside a longer one', () => {
        const hide = own({ when: 'guitar or post contains "guitar"', pages: ['/home/forum/160'] });
        for (const address of ['/home/forum/160', '/home/forum/160/', BOARD]) expect(matchHideRules(hide.rules, thread('A guitar'), address).hit?.rule).toBe('user-a');
        for (const address of ['/home/forum/1600', '/home/forum/145', '/home/favorite']) expect(matchHideRules(hide.rules, thread('A guitar'), address)).toEqual({});
        expect(rulesNeedPosts(hide, '/home/forum/145')).toBe(false);
        expect(rulesNeedPosts(hide, BOARD)).toBe(true);
        expect(rulesNeedPosts({ ...hide, max_reads: 0 }, BOARD)).toBe(false);
        expect(rulesNeedPosts(own({ when: 'guitar' }), BOARD)).toBe(false);
    });

    test('the first post is asked for only while it could change the answer', () => {
        const { rules } = own({ when: 'title contains "guitar" and post contains "broken"' });
        expect(matchHideRules(rules, thread('A guitar'), BOARD)).toEqual({ needsPost: true });
        expect(matchHideRules(rules, thread('A piano'), BOARD)).toEqual({});
        expect(matchHideRules(rules, thread('A guitar', { post: 'It is broken' }), BOARD).hit?.text).toBe('A guitar');
        expect(matchHideRules(rules, thread('A guitar', { post: 'Like new' }), BOARD)).toEqual({});
        // Another field the list does not show is no reason to read the post.
        expect(matchHideRules(own({ when: 'region is "x"' }).rules, thread('A guitar'), BOARD)).toEqual({});
    });
});

describe('hide settings', () => {
    test('a change of one rule keeps its other parts; the site wins over all sites; a change to a rule that is not there is nothing', () => {
        const all = applyUserOverrides(adapters, { schema_version: 1,
            global: { hide: { max_reads: 5, rules: { gone: { enabled: true }, 'user-a': { name: 'Mine', when: 'x' } } } },
            sites: { '1point3acres': { hide: { rules: { 'user-a': { enabled: false } } } } } });
        expect(all['1point3acres'].hide.rules).toEqual({ 'user-a': { name: 'Mine', when: 'x', pages: [], enabled: false } });
        expect(all.v2ex.hide.rules['user-a'].enabled).toBe(true);
        expect(all.v2ex.hide).toMatchObject({ max_reads: 5, enabled: true, icon: '🙈' });
    });

    test('rules stored by the first version still work', () => {
        const { rules } = own({ any: ['guitar'], none: ['bass'], look_in: 'title' });
        expect(rules['user-a'].when).toBe('title contains "guitar" and not title contains "bass"');
        expect(matchHideRules(rules, thread('A guitar'), BOARD).hit?.name).toBe('Mine');
        // One that came with the site and was only turned on.
        expect(change({ rules: { shipped: { enabled: true } } })['1point3acres'].hide.rules).toEqual({});
    });

    test('rules can be handed on as text', () => {
        const rules = [{ enabled: false, name: 'Mine', when: 'title matches /a\\d/', pages: ['/forum/9'] }];
        expect(parseRuleList(formatRuleList(rules))).toEqual(rules);
        expect(parseRuleList('{"markify_rules":1,"rules":[{"name":"Short","when":"guitar"}]}')).toEqual([{ enabled: true, name: 'Short', when: 'guitar', pages: [] }]);
        expect(() => parseRuleList('nonsense')).toThrow('rules');
        expect(() => parseRuleList('{"schema_version":1}')).toThrow('markify_rules');
        expect(() => parseRuleList('{"markify_rules":1,"rules":[{"name":"x","when":"title contains"}]}')).toThrow('rules.0.when: Something is missing after “contains”');
    });

    test('what cannot work is refused', () => {
        for (const [key, { min, max }] of Object.entries(hideLimits)) for (const value of [min - 1, max + 1]) expect(() => change({ [key]: value })).toThrow();
        expect(() => own({ when: 'title matches /(/' })).toThrow('This pattern does not work');
        expect(() => own({ when: '' })).toThrow();
        expect(() => own({})).toThrow();
        expect(() => change({ rules: { 'user-a': { name: 'Nothing' } } }, 'global')).toThrow('A rule has to say what it looks for');
        expect(() => change({ post: { endpoint: 'https://example.org/{thread_id}' } })).toThrow();
        const post = (changes: object) => () => normalizeProfile({ ...acres, hide: { ...acres.hide, post: { ...acres.hide.post, ...changes } } });
        expect(post({ endpoint: 'https://example.org/{thread_id}' })).toThrow('Missing endpoint host example.org');
        expect(post({ endpoint: '{base_url}/x' })).toThrow('Must include {thread_id}');
        expect(post({ delay: { min_ms: 3000, max_ms: 1000 } })).toThrow('min_ms must not exceed max_ms');
    });
});

describe('first post', () => {
    const answer = (body: unknown, status = 200) => {
        const asked: string[] = [];
        const fetcher: HttpFetcher = { get: async url => { asked.push(url); return { status, ok: status < 300, text: typeof body === 'string' ? body : JSON.stringify(body) }; } };
        return { asked, fetcher };
    };
    const read = (profile: AdapterConfig, body: unknown, status?: number) => fetchFirstPost('1001', answer(body, status).fetcher, profile);

    test('one request; forum code reads as text, what is quoted included', async () => {
        const { asked, fetcher } = answer({ errno: 0, thread: { message_bbcode: '[quote]Six\n[b]nylon strings[/b][/quote]See nums[0] [img]https://example.org/a.png[/img]' } });
        expect(await fetchFirstPost('1001', fetcher, acres)).toBe('Six nylon strings See nums[0]');
        expect(asked).toEqual(['https://api.1point3acres.com/api/v3/home-threads/1001']);
        const forum = answer('Plain **text**');
        expect(await fetchFirstPost('7', forum.fetcher, adapters.uscardforum)).toBe('Plain **text**');
        expect(forum.asked).toEqual(['https://www.uscardforum.com/raw/7/1']);
    });
    test('kept to a length; a refusal, a rate limit and a site without the section say so', async () => {
        expect(await read(acres, { errno: 0, thread: { message_bbcode: 'x'.repeat(9999) } })).toHaveLength(acres.hide.post!.keep_length);
        await expect(read(acres, { errno: 1, msg: '请先登录' })).rejects.toMatchObject({ code: 'API_REJECTED' });
        await expect(read(acres, '', 403)).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
        await expect(read(acres, '', 429)).rejects.toMatchObject({ code: 'RATE_LIMITED' });
        await expect(read(adapters.v2ex, '')).rejects.toMatchObject({ code: 'CONFIG_INVALID' });
    });
});
