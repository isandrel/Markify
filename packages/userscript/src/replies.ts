/**
 * Keeps the reader's own replies on this device, so that listings can mark the threads
 * they answered, opened here before or not. Opening a listing asks the site for its list
 * of them at most every `refresh_minutes`; a rate limit or human check makes it wait longer.
 */
import { fetchOwnReplies, logger, stopsBatch } from '@markify/core';
import type { AdapterConfig, HttpFetcher, OwnReply, RepliesConfig } from '@markify/core';

export const REPLIES_STORAGE_KEY = 'markify_replies_v1';

export interface RepliesState {
    /** When the site was last asked. */
    checkedAt?: string;
    /** Whose replies these are, where the site says it. */
    account?: string;
    /** Newest first. */
    replies: OwnReply[];
    /** What the replies were read with. After a change of these settings they are read anew. */
    basis?: string;
    /** Why the last round failed. */
    error?: { code: string; message: string };
}

export interface RepliesHost {
    fetcher: HttpFetcher;
    load(): Promise<RepliesState>;
    store(state: RepliesState): Promise<void>;
    now(): number;
}

export function repliesDue(state: RepliesState, config: RepliesConfig, now: number): boolean {
    if (!state.checkedAt) return true;
    // Settings changed: at once, unless the last round failed.
    if (!state.error && state.basis !== basisOf(config)) return true;
    const minutes = state.error && stopsBatch(state.error) ? config.retry_minutes : config.refresh_minutes;
    return now - Date.parse(state.checkedAt) >= minutes * 60_000;
}

/** The settings that decide what is read and kept. */
const basisOf = (config: RepliesConfig): string => `${config.max_pages} pages, ${config.excerpt_length} characters`;

/** What was just read replaces what was known of the same time, so replies deleted or edited since follow; older ones stay. */
export function mergeReplies(known: readonly OwnReply[], read: readonly OwnReply[]): OwnReply[] {
    const oldest = read.at(-1)?.date;
    if (!oldest) return [];
    const ids = new Set(read.map(reply => reply.id));
    return [...read, ...known.filter(reply => reply.date <= oldest && !ids.has(reply.id))];
}

/** Asks the site once. Returns whether there is something new to show. */
export async function refreshReplies(profile: AdapterConfig, host: RepliesHost): Promise<boolean> {
    const state = await host.load();
    const checkedAt = new Date(host.now()).toISOString();
    // Written first, so a reload or another tab does not repeat the round.
    await host.store({ ...state, checkedAt });
    try {
        const basis = basisOf(profile.replies!);
        const usable = state.basis === basis ? state.replies : [];
        const answer = await fetchOwnReplies(host.fetcher, profile, { account: state.account, ids: new Set(usable.map(reply => reply.id)) });
        const known = answer.account === state.account ? usable : [];
        await host.store(answer.signedOut ? { checkedAt, basis, replies: [] } : { checkedAt, basis, account: answer.account, replies: mergeReplies(known, answer.replies) });
        return true;
    } catch (error) {
        const code = String((error as { code?: unknown }).code ?? 'FAILED');
        const message = error instanceof Error ? error.message : String(error);
        logger.info(`Own replies not read: ${message}`);
        await host.store({ ...state, checkedAt, error: { code, message } });
        return false;
    }
}

export function repliesByThread(replies: readonly OwnReply[]): Map<string, OwnReply[]> {
    const threads = new Map<string, OwnReply[]>();
    for (const reply of replies) threads.set(reply.threadId, [...threads.get(reply.threadId) ?? [], reply]);
    return threads;
}
