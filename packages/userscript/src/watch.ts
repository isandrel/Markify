/**
 * Watch mode: while a tab of the site is open, reads the site's list at the profile's
 * interval and saves the threads its `[watch]` rules pick. Off until the user turns it
 * on. A rate limit or human check stops it until the user turns it on again.
 */
import { fetchThreadList, matchWatchRules, stopsBatch } from '@markify/core';
import type { AdapterConfig, HttpFetcher, WatchHit } from '@markify/core';
import type { DownloadRecord } from './utils/download-history';

export const WATCH_STORAGE_KEY = 'markify_watch_v1';

export interface WatchState {
    lastRun?: string;
    /** What the last round saved. */
    saved?: { id: string; title: string; rule: string }[];
    /** What it could not save, and why. */
    failed?: { id: string; title: string; reason: string }[];
    /** Set when the site asked to stop; no round runs until the watch is turned on again. */
    stopped?: { code: string; message: string; at: string };
}

export interface WatchHost {
    fetcher: HttpFetcher;
    history(): Promise<Pick<DownloadRecord, 'id' | 'replies'>[]>;
    export(hit: WatchHit, signal: AbortSignal): Promise<{ markdown: string; metadata?: Record<string, unknown> }>;
    /** Downloads what a round saved and records it in the history. */
    save(items: { id: string; title: string; markdown: string; metadata?: Record<string, unknown> }[]): Promise<void>;
    delay(signal: AbortSignal): Promise<void>;
    load(): Promise<WatchState>;
    store(state: WatchState): Promise<void>;
    now(): number;
}

export function isDue(state: WatchState, intervalMinutes: number, now: number): boolean {
    return !state.stopped && (!state.lastRun || now - Date.parse(state.lastRun) >= intervalMinutes * 60_000);
}

/** Hits that are not saved yet, or have enough new replies since. */
export function threadsToSave(hits: readonly WatchHit[], history: readonly Pick<DownloadRecord, 'id' | 'replies'>[], minNewReplies: number): WatchHit[] {
    const saved = new Map(history.map(record => [record.id, record]));
    return hits.filter(hit => {
        const record = saved.get(hit.id);
        return !record || (hit.replies !== undefined && record.replies !== undefined && hit.replies - record.replies >= minNewReplies);
    });
}

export async function runWatchRound(profile: AdapterConfig, host: WatchHost, signal: AbortSignal): Promise<WatchState> {
    const watch = profile.watch!;
    const at = new Date(host.now()).toISOString();
    // Written first, so a reload or another tab does not repeat the round.
    await host.store({ ...await host.load(), lastRun: at });
    const state: WatchState = { lastRun: at, saved: [], failed: [] };
    const stop = (error: unknown) => {
        state.stopped = { code: String((error as { code?: unknown }).code), message: error instanceof Error ? error.message : String(error), at };
    };
    const files: Parameters<WatchHost['save']>[0] = [];
    try {
        const hits = matchWatchRules(await fetchThreadList(host.fetcher, profile, { signal }), watch.rules, host.now());
        for (const hit of threadsToSave(hits, await host.history(), watch.min_new_replies).slice(0, watch.max_saves)) {
            await host.delay(signal);
            try {
                files.push({ id: hit.id, title: hit.title, ...await host.export(hit, signal) });
                state.saved!.push({ id: hit.id, title: hit.title, rule: hit.rule });
            } catch (error) {
                if (signal.aborted) throw error;
                state.failed!.push({ id: hit.id, title: hit.title, reason: error instanceof Error ? error.message : String(error) });
                if (stopsBatch(error)) { stop(error); break; }
            }
        }
    } catch (error) {
        if (signal.aborted) throw error;
        // A list that could not be read is tried again next time, unless the site asked to stop.
        if (stopsBatch(error)) stop(error);
        else state.failed!.push({ id: '', title: '', reason: error instanceof Error ? error.message : String(error) });
    }
    if (files.length) await host.save(files);
    await host.store(state);
    return state;
}
