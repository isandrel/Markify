/**
 * Threads the reader does not want on lists: marks made by hand, first posts read for
 * the rules that look into them, and the decision for one thread. `row-hiding.ts`
 * draws it. Everything here stays in the userscript's storage on this device.
 */
import { fetchFirstPost, logger, matchHideRules, readCount, ruleFields, stopsBatch } from '@markify/core';
import type { AdapterConfig, HideHit, HttpFetcher, RowField, ThreadFacts } from '@markify/core';
import type { BatchRow } from './batch/BatchDownloadManager';

export const HIDDEN_STORAGE_KEY = 'markify_hidden_v1';
export const POSTS_STORAGE_KEY = 'markify_posts_v1';

/** The reader's own word on a thread, which wins over every rule. */
export interface HiddenMark {
    /** False: always shown. Kept, so that no rule and no older backup hides it again. */
    hidden: boolean;
    title: string;
    at: string;
}
export type SiteMarks = Record<string, HiddenMark>;
export type HiddenMarks = Record<string, SiteMarks>;
export interface HiddenThread { site: string; id: string; title: string; at: string }

export interface ValueStorage {
    getValue(key: string, fallback: unknown): Promise<unknown>;
    setValue(key: string, value: unknown): Promise<unknown>;
}
const storage: ValueStorage = {
    getValue: async (key, fallback) => GM.getValue(key, fallback),
    setValue: (key, value) => GM.setValue(key, value),
};
let writes: Promise<unknown> = Promise.resolve();

export async function loadMarks(store: ValueStorage = storage): Promise<HiddenMarks> {
    return await store.getValue(HIDDEN_STORAGE_KEY, {}) as HiddenMarks;
}

/** Adds marks; of two for the same thread the later one counts. Nothing is removed. Returns how many changed something. */
export function addMarks(incoming: HiddenMarks, store: ValueStorage = storage): Promise<number> {
    const task = writes.catch(() => undefined).then(async () => {
        // Maps, because a backup file can name a site or thread anything.
        const marks = new Map(Object.entries(await loadMarks(store)).map(([site, threads]) => [site, new Map(Object.entries(threads))]));
        let changed = 0;
        for (const [site, threads] of Object.entries(incoming)) for (const [id, mark] of Object.entries(threads)) {
            const here = marks.get(site) ?? new Map<string, HiddenMark>();
            const known = here.get(id);
            if (known && Date.parse(known.at) >= Date.parse(mark.at)) continue;
            marks.set(site, here.set(id, mark));
            changed++;
        }
        if (changed) await store.setValue(HIDDEN_STORAGE_KEY, Object.fromEntries([...marks].map(([site, threads]) => [site, Object.fromEntries(threads)])));
        return changed;
    });
    writes = task;
    return task;
}

export async function markThread(site: string, id: string, title: string, hidden: boolean, store: ValueStorage = storage): Promise<void> {
    const known = (await loadMarks(store))[site]?.[id];
    // Two clicks within a millisecond, or a clock set back, must not lose the second one.
    const at = new Date(Math.max(Date.now(), known ? Date.parse(known.at) + 1 : 0)).toISOString();
    await addMarks(Object.fromEntries([[site, Object.fromEntries([[id, { hidden, title, at }]])]]), store);
}

/** What the reader hid by hand, newest first. */
export function hiddenThreads(marks: HiddenMarks, site?: string): HiddenThread[] {
    return Object.entries(marks).filter(([id]) => !site || id === site)
        .flatMap(([siteId, threads]) => Object.entries(threads).filter(([, mark]) => mark.hidden).map(([id, { title, at }]) => ({ site: siteId, id, title, at })))
        .sort((a, b) => b.at.localeCompare(a.at));
}

/** The settings backup carries the marks beside the settings, under `hidden`. */
export function withMarks(overrides: object, marks: HiddenMarks): object {
    return Object.values(marks).some(threads => Object.keys(threads).length) ? { ...overrides, hidden: marks } : overrides;
}
/** Takes a settings backup apart again; throws when its marks are none. */
export function splitBackup(value: unknown): { overrides: unknown; marks: HiddenMarks } {
    if (typeof value !== 'object' || value === null || !('hidden' in value)) return { overrides: value, marks: {} };
    const { hidden, ...overrides } = value as { hidden: unknown };
    const entries = (item: unknown): [string, unknown][] => {
        if (typeof item !== 'object' || item === null || Array.isArray(item)) throw new Error('hidden: expected threads by site and id');
        return Object.entries(item);
    };
    return {
        overrides,
        marks: Object.fromEntries(entries(hidden).map(([site, threads]) => [site, Object.fromEntries(entries(threads).map(([id, value]) => {
            const mark = value as Partial<HiddenMark> | null;
            if (typeof mark?.hidden !== 'boolean' || typeof mark.title !== 'string' || typeof mark.at !== 'string' || !Number.isFinite(Date.parse(mark.at))) throw new Error(`hidden.${site}.${id}: expected hidden, title and at`);
            return [id, { hidden: mark.hidden, title: mark.title, at: mark.at }];
        }))])),
    };
}

/** Why a thread is not on the list. */
export type Hidden = { by: 'reader' } | ({ by: 'rule' } & HideHit);
export interface HideKnowledge {
    marks: SiteMarks;
    /** First posts read so far. */
    posts: Readonly<Record<string, { text: string }>>;
    /** Threads the reader has answered: no rule hides those. */
    answered: ReadonlySet<string>;
}

/** A thread as a list shows it. */
export type ListedRow = Pick<BatchRow, 'id' | 'title' | 'element' | 'fields'>;
/** What the rules can look at. A post without text (closed to the reader, or only pictures) says nothing either way. */
export function threadFacts(row: ListedRow, posts: HideKnowledge['posts']): ThreadFacts {
    const fields = Object.entries(row.fields ?? {}).map(([name, value]) => [name, ruleFields[name as RowField].kind === 'number' ? readCount(value) : value]);
    return { ...Object.fromEntries(fields), title: row.title, text: [row.title, rowText(row.element)], post: posts[row.id]?.text || undefined };
}

export interface HideDecision {
    hidden?: Hidden;
    /** A rule would know more from the first post, and it was not read yet. */
    needsPost?: boolean;
}
/** Whether to hide a thread on the list at `address`: the reader's own mark first, then the rules. */
export function decide(row: ListedRow, known: HideKnowledge, config: AdapterConfig['hide'], address: string): HideDecision {
    const mark = known.marks[row.id];
    if (mark) return mark.hidden ? { hidden: { by: 'reader' } } : {};
    if (known.answered.has(row.id)) return {};
    const { hit, needsPost } = matchHideRules(config.rules, threadFacts(row, known.posts), address);
    if (hit) return { hidden: { by: 'rule', ...hit } };
    return needsPost && !known.posts[row.id] ? { needsPost } : {};
}

/** The text a row shows, without what Markify put there. Parts of it are kept apart. */
export function rowText(element: Element): string {
    const parts: string[] = [];
    const walk = (node: Node): void => {
        if (node.nodeType === 3) { if (node.textContent?.trim()) parts.push(node.textContent.trim()); return; }
        if (node.nodeType !== 1 || (node as Element).hasAttribute('data-markify-owned')) return;
        node.childNodes.forEach(walk);
    };
    walk(element);
    return parts.join(' ');
}

export interface PostsState {
    posts: Record<string, { text: string; at: string }>;
    /** After a rate limit or human check nothing is asked for until then. */
    pausedUntil?: string;
}
export interface PostsHost {
    fetcher: HttpFetcher;
    load(): Promise<PostsState>;
    store(state: PostsState): Promise<void>;
    now(): number;
    /** The pause between two posts; rejects once the signal is aborted. */
    delay(signal: AbortSignal): Promise<void>;
}

/** Failures that say something about this one post; anything else ends the round. */
const ONE_POST = ['ACCESS_DENIED', 'HTTP_ERROR', 'API_REJECTED', 'INVALID_RESPONSE'];

/**
 * Reads the first posts of these threads one after another, those already known left
 * out, and calls `onRead` after each. A post the site refuses counts as read, so it is
 * not asked for again.
 */
export async function readPosts(ids: readonly string[], profile: AdapterConfig, host: PostsHost, signal: AbortSignal, onRead: (state: PostsState) => void): Promise<void> {
    const { post, max_reads, retry_minutes } = profile.hide;
    let state = await host.load();
    if (!post || (state.pausedUntil && host.now() < Date.parse(state.pausedUntil))) return;
    const oldest = new Date(host.now() - post.keep_days * 86_400_000).toISOString();
    const kept = Object.fromEntries(Object.entries(state.posts).filter(([, entry]) => entry.at >= oldest));
    state = { posts: kept };
    // Another tab may have read some meanwhile.
    onRead(state);
    let first = true;
    for (const id of ids.filter(id => !kept[id]).slice(0, max_reads)) {
        try {
            if (!first) await host.delay(signal);
            first = false;
            if (signal.aborted) return;
            let text = '';
            try { text = await fetchFirstPost(id, host.fetcher, profile, { signal }); }
            catch (error) {
                if (stopsBatch(error) || !ONE_POST.includes(String((error as { code?: unknown }).code))) throw error;
            }
            state = { posts: { ...state.posts, [id]: { text, at: new Date(host.now()).toISOString() } } };
            await host.store(state);
            onRead(state);
        } catch (error) {
            if (signal.aborted) return;
            logger.info(`Posts for the hide rules not read: ${error instanceof Error ? error.message : String(error)}`);
            if (stopsBatch(error)) await host.store({ ...state, pausedUntil: new Date(host.now() + retry_minutes * 60_000).toISOString() });
            return;
        }
    }
}
