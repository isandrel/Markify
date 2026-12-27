import { describe, expect, test } from 'bun:test';
import { loadConfigFromDisk } from '@markify/core/config/disk';
import type { OwnReply } from '@markify/core';
import { mergeReplies, repliesByThread, repliesDue } from '../src/replies';

const config = loadConfigFromDisk().adapters.uscardforum.replies!;
const now = Date.parse('2026-03-10T00:00:00Z');
const ago = (minutes: number) => new Date(now - minutes * 60_000).toISOString();
const reply = (id: string, day: number, text = id): OwnReply => ({ id, threadId: `t${Number(id) % 2}`, text, date: `2026-01-0${day}T00:00:00.000Z`, url: '' });

describe('own replies on this device', () => {
    test('are read again when due; after a rate limit later', () => {
        const limited = { replies: [], error: { code: 'RATE_LIMITED', message: '' } };
        expect(repliesDue({ replies: [] }, config, now)).toBe(true);
        expect(repliesDue({ replies: [], checkedAt: ago(config.refresh_minutes - 1) }, config, now)).toBe(false);
        expect(repliesDue({ replies: [], checkedAt: ago(config.refresh_minutes) }, config, now)).toBe(true);
        expect(repliesDue({ ...limited, checkedAt: ago(config.refresh_minutes) }, config, now)).toBe(false);
        expect(repliesDue({ ...limited, checkedAt: ago(config.retry_minutes) }, config, now)).toBe(true);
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
