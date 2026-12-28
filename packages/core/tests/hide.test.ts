import { describe, expect, test } from 'bun:test';
import { fetchFirstPost, matchHideRules, rulesNeedPosts } from '../src';
import { loadConfigFromDisk } from '../src/config/disk';
import { applyUserOverrides, hideLimits, normalizeProfile, type AdapterConfig } from '../src/config';
import type { HttpFetcher } from '../src/types';

const { adapters } = loadConfigFromDisk();
const acres = adapters['1point3acres'];
const BOARD = '/home/forum/198?page=2';
const change = (hide: object, layer: 'global' | 'sites' = 'sites') => applyUserOverrides(adapters, { schema_version: 1, ...(layer === 'global' ? { global: { hide } } : { sites: { '1point3acres': { hide } } }) });
/** The rules with these of the profile's turned on. */
const on = (...ids: string[]) => change({ rules: Object.fromEntries(ids.map(id => [id, { enabled: true }])) })['1point3acres'].hide;
const own = (rule: object) => change({ rules: { 'user-a': { name: 'Mine', ...rule } } })['1point3acres'].hide.rules;
const thread = (title: string, row = '', post?: string) => ({ title, row, post });

describe('hide rules', () => {
    test('nothing is hidden until a rule is turned on, on any site', () => {
        for (const profile of Object.values(adapters)) {
            expect(Object.values(profile.hide.rules).filter(rule => rule.enabled)).toEqual([]);
            expect(rulesNeedPosts(profile.hide, BOARD)).toBe(false);
        }
        expect(matchHideRules(acres.hide.rules, thread('US citizens only', '', 'Must be a US citizen.'), BOARD)).toBeUndefined();
    });

    test.each([
        'Applicants must be a U.S. citizen.', 'US citizenship is required for this role', 'US Citizens only', 'Active security clearance needed', 'needs TS/SCI',
        'USC or GC only', '只要美国公民', '这个组必须是公民才能申请', '岗位要求 US citizen，base 西雅图', 'Ｕ．Ｓ． Citizen only', 'open roles\nrequire US\ncitizenship',
        'MUST be a U.S. citizen or Green Card holder',
    ])('citizens: hides “%s”', post => {
        expect(matchHideRules(on('citizens').rules, thread('Acme is hiring', '', post), BOARD)?.rule).toBe('citizens');
    });
    test.each([
        'We sponsor H1B.', 'No citizenship requirement', '不要求公民身份，可以办 H1B', '无需公民', 'US citizenship is not required, but we need Java', 'Security clearance is not required',
        '部分岗位需要公民，其他都可以投', 'Some roles need US citizens, most do not', 'We are a good corporate citizen', '',
    ])('citizens: keeps “%s”', post => {
        expect(matchHideRules(on('citizens').rules, thread('Acme is hiring', '', post), BOARD)).toBeUndefined();
    });

    test.each(['No visa sponsorship', 'We cannot sponsor visas', "Acme doesn't sponsor H1B", '不提供 sponsor', '无法办H1B', '不能 sponsor', '不sponser', 'no sponsership', '不提供签证赞助', 'Green card only', '只要绿卡'])('no sponsorship: hides “%s”', post => {
        expect(matchHideRules(on('no-sponsorship').rules, thread('Acme is hiring', '', post), BOARD)?.rule).toBe('no-sponsorship');
    });
    test.each(['Visa sponsorship available', 'We will sponsor H1B', '可以 sponsor H1B', '可以sponser', '支持 H1B transfer', '有绿卡最好', '入职就办绿卡', '不用担心，公司 sponsor'])('no sponsorship: keeps “%s”', post => {
        expect(matchHideRules(on('no-sponsorship').rules, thread('Acme is hiring', '', post), BOARD)).toBeUndefined();
    });

    test('outside the US: goes by the region on the list, costs no request', () => {
        const { hide } = change({ rules: { 'outside-us': { enabled: true } } })['1point3acres'];
        expect(rulesNeedPosts(hide, BOARD)).toBe(false);
        expect(matchHideRules(hide.rules, thread('SDE 内推', '我司要招人 Acme 全职 加拿大'), BOARD)?.text).toContain('加拿大');
        for (const row of ['全职 大纽约地区', '全职 美国/加拿大']) expect(matchHideRules(hide.rules, thread('SDE 内推', row), BOARD)).toBeUndefined();
    });

    test('only on its lists; a board number is not found inside a longer one', () => {
        const { rules } = on('citizens');
        const only = thread('US citizens only');
        for (const address of ['/home/forum/198', '/home/forum/198/', BOARD]) expect(matchHideRules(rules, only, address)?.rule).toBe('citizens');
        for (const address of ['/home/forum/1980', '/home/forum/145', '/home/favorite']) expect(matchHideRules(rules, only, address)).toBeUndefined();
        expect(rulesNeedPosts(on('citizens'), '/home/forum/145')).toBe(false);
        expect(rulesNeedPosts(on('citizens'), BOARD)).toBe(true);
        expect(rulesNeedPosts({ ...on('citizens'), max_reads: 0 }, BOARD)).toBe(false);
    });

    test('own words: anywhere, any case, no pattern unless between slashes; the reason shows what stands around them', () => {
        const words = own({ any: ['c++ (senior)', '/^intern\\b/'], none: ['remote'] });
        expect(matchHideRules(words, thread('Hiring C++ (Senior) now'), '/')).toMatchObject({ rule: 'user-a', name: 'Mine', text: 'Hiring C++ (Senior) now' });
        expect(matchHideRules(words, thread('Intern 2027'), '/')?.rule).toBe('user-a');
        for (const title of ['Summer intern', 'C++ (senior), remote', 'c (senior)']) expect(matchHideRules(words, thread(title), '/')).toBeUndefined();
        const long = `${'a'.repeat(100)} needle ${'b'.repeat(100)}`;
        expect(matchHideRules(own({ any: ['needle'], look_in: 'post' }), thread('x', '', long), '/')?.text).toBe(`…${'a'.repeat(29)} needle ${'b'.repeat(29)}…`);
    });

    test('looks only where the rule says', () => {
        const hit = (look_in: string, ...texts: [string, string, string]) => !!matchHideRules(own({ any: ['x1'], look_in }), thread(...texts), '/');
        expect(['title', 'row', 'post'].map(place => hit(place, 'x1', '', ''))).toEqual([true, true, true]);
        expect(['title', 'row', 'post'].map(place => hit(place, '', 'x1', ''))).toEqual([false, true, true]);
        expect(['title', 'row', 'post'].map(place => hit(place, '', '', 'x1'))).toEqual([false, false, true]);
    });
});

describe('hide settings', () => {
    test('a change of one rule keeps its other parts; the site wins over all sites; a change to a rule a site lacks is nothing there', () => {
        const all = applyUserOverrides(adapters, { schema_version: 1,
            global: { hide: { max_reads: 5, rules: { citizens: { enabled: true }, 'user-a': { name: 'Mine', any: ['x'] } } } },
            sites: { '1point3acres': { hide: { rules: { 'user-a': { enabled: false }, citizens: { any: ['only this'] } } } } } });
        expect(all['1point3acres'].hide.rules.citizens).toEqual({ ...acres.hide.rules.citizens, enabled: true, any: ['only this'] });
        expect(all['1point3acres'].hide.rules['user-a']).toEqual({ name: 'Mine', any: ['x'], none: [], pages: [], look_in: 'row', enabled: false });
        expect(Object.keys(all.v2ex.hide.rules)).toEqual(['user-a']);
        expect(all.v2ex.hide).toMatchObject({ max_reads: 5, enabled: true, icon: '🙈' });
        expect(acres.hide.rules.citizens.enabled).toBe(false);
    });

    test('what cannot work is refused', () => {
        for (const [key, { min, max }] of Object.entries(hideLimits)) for (const value of [min - 1, max + 1]) expect(() => change({ [key]: value })).toThrow();
        expect(() => own({ any: ['/(/'] })).toThrow('valid regular expression');
        expect(() => own({ any: [] })).toThrow();
        expect(() => own({})).toThrow();
        expect(() => own({ any: ['x'], look_in: 'comments' })).toThrow();
        expect(() => change({ rules: { 'user-a': { name: 'No words' } } }, 'global')).toThrow('A rule needs the words');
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
        const { asked, fetcher } = answer({ errno: 0, thread: { message_bbcode: '[quote]Must be a\n[b]US citizen[/b][/quote]See nums[0] [img]https://example.org/a.png[/img]' } });
        expect(await fetchFirstPost('1001', fetcher, acres)).toBe('Must be a US citizen See nums[0]');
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
