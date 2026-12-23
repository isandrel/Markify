import { describe, expect, test } from 'bun:test';
import { fetchThreadList, matchWatchRules } from '../src';
import { loadConfigFromDisk } from '../src/config/disk';
import { applyUserOverrides, normalizeProfile } from '../src/config';
import type { HttpFetcher } from '../src/types';

const { adapters } = loadConfigFromDisk();
const profile = adapters.uscardforum;
const now = Date.parse('2026-03-10T00:00:00Z');
const topic = (id: number, title: string, extra: object = {}) => ({ id, title, posts_count: 3, views: 10, like_count: 0, created_at: '2026-03-09T00:00:00.000Z', tags: [], ...extra });

describe('watch rules', () => {
    test('one request reads the list; each hit names its rule', async () => {
        const urls: string[] = [];
        const fetcher: HttpFetcher = { get: async url => { urls.push(url); return { status: 200, ok: true, text: JSON.stringify({ topic_list: { topics: [
            topic(1, 'Best card for groceries'), topic(2, 'Vacuum BUG price'), topic(3, 'Debugging my autopay'), topic(4, '这个帖子要进Lounge了吗'),
            topic(5, 'Bank bonus', { posts_count: 150 }), topic(6, 'Yearly megathread', { posts_count: 9000, created_at: '2025-01-01T00:00:00.000Z' }),
            topic(7, 'Tagged', { tags: [{ name: 'glitch' }, 'glitch'] }), { id: 8 },
        ] } }) }; } };
        const threads = await fetchThreadList(fetcher, profile);
        expect(urls).toEqual(['https://www.uscardforum.com/latest.json']);
        expect(threads).toHaveLength(7);
        expect(matchWatchRules(threads, profile.watch!.rules, now).map(hit => [hit.id, hit.rule])).toEqual([['2', 'glitch'], ['4', 'lounge'], ['5', 'hot'], ['7', 'glitch']]);
    });

    test('a refusal keeps its code, so the watch can stop', async () => {
        const answer = (status: number, text: string): HttpFetcher => ({ get: async () => ({ status, ok: false, text }) });
        await expect(fetchThreadList(answer(429, ''), profile)).rejects.toMatchObject({ code: 'RATE_LIMITED' });
        await expect(fetchThreadList(answer(403, '<!DOCTYPE html><title>Just a moment...</title>'), profile)).rejects.toMatchObject({ code: 'CHALLENGE' });
    });

    test('is off by default; a user can turn it on and change its limits, not where it reads', () => {
        expect(profile.watch).toMatchObject({ enabled: false, interval_minutes: 60 });
        const override = (watch: object) => applyUserOverrides(adapters, { schema_version: 1, sites: { uscardforum: { watch } } }).uscardforum.watch;
        expect(override({ enabled: true, interval_minutes: 120 })).toEqual({ ...profile.watch!, enabled: true, interval_minutes: 120 });
        expect(() => override({ list_endpoint: 'https://example.org/list.json' })).toThrow();
        expect(() => override({ interval_minutes: 1 })).toThrow();
        expect(applyUserOverrides(adapters, { schema_version: 1, sites: { reddit: { watch: { enabled: true } } } }).reddit.watch).toBeUndefined();
        expect(() => normalizeProfile({ ...profile, watch: { ...profile.watch, list_endpoint: 'https://example.org/latest.json' } })).toThrow('site.origins');
    });
});
