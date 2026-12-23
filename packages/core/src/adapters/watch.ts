/**
 * Finds threads worth saving before a forum moves or removes them: one request for
 * the site's list, then the profile's `[watch]` rules. Nothing is opened here.
 */
import type { AdapterConfig } from '../config';
import { interpolate } from '../config';
import type { ApiConversionContext, HttpFetcher } from '../types';
import { ConversionError } from '../errors';
import { isBlank, isRecord, parseJson, readAll, readPath, request, requestOptions, requireOk } from './protocol';

export type WatchConfig = NonNullable<AdapterConfig['watch']>;
export interface ListedThread { id: string; title: string; replies?: number; views?: number; likes?: number; created?: string; tags: string[] }
/** A listed thread and the name of the rule it met. */
export interface WatchHit extends ListedThread { rule: string }

export async function fetchThreadList(fetcher: HttpFetcher, profile: AdapterConfig, context: ApiConversionContext = {}): Promise<ListedThread[]> {
    const watch = profile.watch;
    if (!watch) throw new ConversionError('CONFIG_INVALID', `${profile.site.name} has no [watch] section`);
    const { headers, ...options } = requestOptions(profile, context);
    const response = await request(fetcher, interpolate(watch.list_endpoint, { base_url: profile.site.base_url }), { ...options, headers: { ...headers, Accept: 'application/json' } }, { stage: 'list' });
    requireOk(response, 'list');
    const items = readPath(parseJson(response.text, {}, 'list'), watch.items);
    if (!Array.isArray(items)) throw new ConversionError('INVALID_RESPONSE', `Expected array at ${watch.items}`, { stage: 'list' });
    return items.filter(isRecord).flatMap(item => {
        const read = (path: string | undefined) => (path ? readAll(item, path) : undefined);
        const count = (path: string | undefined) => { const value = read(path); return typeof value === 'number' ? value : undefined; };
        const id = read(watch.fields.id);
        const title = read(watch.fields.title);
        if (isBlank(id) || typeof title !== 'string' || !title.trim()) return [];
        const created = read(watch.fields.created);
        const tags = read(watch.fields.tags);
        return [{
            id: String(id), title: title.trim(),
            replies: count(watch.fields.replies), views: count(watch.fields.views), likes: count(watch.fields.likes),
            created: typeof created === 'string' ? created : undefined,
            tags: Array.isArray(tags) ? tags.filter((tag): tag is string => typeof tag === 'string') : [],
        }];
    });
}

/** The threads that meet a rule: every condition of the rule holds. The first rule met names the hit. */
export function matchWatchRules(threads: readonly ListedThread[], rules: WatchConfig['rules'], now = Date.now()): WatchHit[] {
    const reaches = (value: number | undefined, minimum: number | undefined) => minimum === undefined || (value !== undefined && value >= minimum);
    return threads.flatMap(thread => {
        const age = thread.created ? (now - Date.parse(thread.created)) / 3_600_000 : NaN;
        const rule = rules.find(entry => (entry.text === undefined || [thread.title, ...thread.tags].some(text => new RegExp(entry.text!, 'iu').test(text)))
            && reaches(thread.replies, entry.min_replies) && reaches(thread.views, entry.min_views) && reaches(thread.likes, entry.min_likes)
            && (entry.max_age_hours === undefined || age <= entry.max_age_hours));
        return rule ? [{ ...thread, rule: rule.name }] : [];
    });
}
