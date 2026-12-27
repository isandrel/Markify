import { describe, expect, test } from 'bun:test';
import { loadConfigFromDisk } from '@markify/core/config/disk';
import type { OwnReply } from '@markify/core';
import { mergeReplies, refreshReplies, repliesByThread, repliesDue, type RepliesState } from '../src/replies';

const profile = loadConfigFromDisk().adapters.uscardforum;
const config = profile.replies!;
const now = Date.parse('2026-03-10T00:00:00Z');
const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
const reply = (id: string, day: number, text = id): OwnReply => ({ id, threadId: `t${Number(id) % 2}`, text, date: `2026-01-0${day}T00:00:00.000Z`, url: '' });

describe('own replies on this device', () => {
    test('are read again when due; after a rate limit later', () => {
        const limited = { replies: [], error: { code: 'RATE_LIMITED', message: '' } };
        expect(repliesDue({ replies: [] }, config, now)).toBe(true);
        expect(repliesDue({ ...limited, checkedAt: ago(config.refresh_minutes) }, config, now)).toBe(false);
        expect(repliesDue({ ...limited, checkedAt: ago(config.retry_minutes) }, config, now)).toBe(true);
    });

    test('after a change of what is read, everything is read anew, once', async () => {
        let state: RepliesState = { replies: [] };
        const pages: string[] = [];
        const read = (changed: object = {}) => refreshReplies({ ...profile, api: { ...profile.api, page_delay: undefined }, replies: { ...config, ...changed } }, {
            fetcher: { get: async url => {
                if (url.endsWith('current.json')) return { status: 200, ok: true, text: '{"current_user":{"username":"reader_one"}}' };
                const offset = Number(new URL(url).searchParams.get('offset'));
                pages.push(String(offset));
                return { status: 200, ok: true, text: JSON.stringify({ user_actions: Array.from({ length: config.page_size }, (_, index) => ({
                    topic_id: 1, post_id: 1000 - offset - index, post_number: 2, excerpt: 'x'.repeat(100), created_at: new Date(now - (offset + index) * 60_000).toISOString() })) }) };
            } },
            load: async () => state, store: async next => { state = next; }, now: () => now,
        });
        await read({ max_pages: 2 });
        expect(pages).toEqual(['0', String(config.page_size)]);
        expect(repliesDue(state, { ...config, max_pages: 2 }, now)).toBe(false);
        expect(repliesDue(state, { ...config, max_pages: 2 }, now + config.refresh_minutes * 60_000)).toBe(true);
        // How it is shown and how often it is read change nothing about what is stored.
        expect(repliesDue(state, { ...config, max_pages: 2, icon: '★', max_shown: 9, refresh_minutes: 60 }, now)).toBe(false);

        const shorter = { ...config, max_pages: 2, excerpt_length: 20 };
        expect(repliesDue(state, shorter, now)).toBe(true);
        pages.length = 0;
        await read(shorter);
        expect(pages).toHaveLength(2);
        expect(state.replies.every(entry => entry.text === `${'x'.repeat(20)}…`)).toBe(true);
        expect(repliesDue(state, shorter, now)).toBe(false);
    });

    test('merging follows edits and deletions within what was read and keeps what is older', () => {
        const known = [reply('4', 4), reply('3', 3), reply('2', 2), reply('1', 1)];
        expect(mergeReplies(known, [reply('5', 5), reply('4', 4, 'edited'), reply('2', 2)]).map(entry => entry.text)).toEqual(['5', 'edited', '2', '1']);
        expect(mergeReplies(known, [])).toEqual([]);
    });

    test('are grouped by thread, newest first', () => {
        expect([...repliesByThread([reply('3', 3), reply('2', 2), reply('1', 1)])].map(([thread, list]) => [thread, list.map(entry => entry.id)])).toEqual([['t1', ['3', '1']], ['t0', ['2']]]);
    });
});
