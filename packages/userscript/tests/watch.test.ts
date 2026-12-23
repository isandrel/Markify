import { describe, expect, test } from 'bun:test';
import { loadConfigFromDisk } from '../../core/src/config/disk';
import { isDue, runWatchRound, type WatchHost, type WatchState } from '../src/watch';

const profile = loadConfigFromDisk().adapters.uscardforum;
const now = Date.parse('2026-03-10T00:00:00Z');
const refused = (code: string) => Object.assign(new Error(`${code}!`), { code });

function host(ids: number[], overrides: Partial<WatchHost> = {}) {
    const calls: string[] = [];
    let state: WatchState = {};
    const value: WatchHost = {
        fetcher: { get: async () => { calls.push('list'); return { status: 200, ok: true, text: JSON.stringify({ topic_list: { topics: ids.map(id => ({ id, title: `bug ${id}`, posts_count: 30 })) } }) }; } },
        history: async () => [],
        export: async hit => { calls.push(`export ${hit.id}`); return { markdown: `# ${hit.id}` }; },
        save: async items => { calls.push(`save ${items.map(item => item.id).join(',')}`); },
        delay: async () => { calls.push('delay'); },
        load: async () => state, store: async next => { state = next; }, now: () => now,
        ...overrides,
    };
    return { value, calls, state: () => state, run: () => runWatchRound(profile, value, new AbortController().signal) };
}

describe('watch round', () => {
    test('is due after the interval, never after a stop', () => {
        expect(isDue({}, 60, now)).toBe(true);
        expect(isDue({ lastRun: new Date(now - 59 * 60_000).toISOString() }, 60, now)).toBe(false);
        expect(isDue({ lastRun: new Date(now - 60 * 60_000).toISOString() }, 60, now)).toBe(true);
        expect(isDue({ stopped: { code: 'CHALLENGE', message: '', at: '' } }, 60, now)).toBe(false);
    });

    test('saves new hits, and saved ones only with enough new replies, up to the limit', async () => {
        const round = host([1, 2, 3, 4, 5, 6, 7, 8], { history: async () => [{ id: '1', replies: 29 }, { id: '2', replies: 5 }] });
        const state = await round.run();
        expect(round.calls).toEqual(['list', ...['2', '3', '4', '5', '6'].flatMap(id => ['delay', `export ${id}`]), 'save 2,3,4,5,6']);
        expect(state.saved?.[0]).toEqual({ id: '2', title: 'bug 2', rule: 'glitch' });
        expect(round.state()).toEqual(state);
    });

    test('a refused thread costs only itself; a rate limit ends the round and keeps what it has', async () => {
        const failing = host([1, 2, 3, 4], { export: async hit => {
            if (hit.id === '1') throw refused('ACCESS_DENIED');
            if (hit.id === '3') throw refused('RATE_LIMITED');
            return { markdown: 'x' };
        } });
        const state = await failing.run();
        expect(failing.calls).toEqual(['list', 'delay', 'delay', 'delay', 'save 2']);
        expect(state.stopped).toMatchObject({ code: 'RATE_LIMITED' });
        expect(state.failed?.map(item => item.id)).toEqual(['1', '3']);
    });

    test('a list that is refused stops the watch; one that is broken is tried again next time', async () => {
        const answer = (status: number) => ({ fetcher: { get: async () => ({ status, ok: false, text: '' }) } });
        expect((await host([], answer(429)).run()).stopped).toMatchObject({ code: 'RATE_LIMITED' });
        const broken = await host([], answer(500)).run();
        expect(broken.stopped).toBeUndefined();
        expect(broken.failed).toHaveLength(1);
    });
});
