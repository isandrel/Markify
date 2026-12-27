/**
 * The reader's own replies, from the list the site keeps of them: one or two requests
 * tell which threads they answered, without opening any. A profile's `[replies]`
 * section says where the list is and what its fields are called.
 */
import type { AdapterConfig } from '../config';
import { interpolate } from '../config';
import { ConversionError } from '../errors';
import type { ApiConversionContext, HttpFetcher } from '../types';
import { plainText } from '../utils/html';
import { isBlank, isRecord, pacedFetcher, parseJson, readPath, request, requestOptions, requireOk, type JsonRecord } from './protocol';

export type RepliesConfig = NonNullable<AdapterConfig['replies']>;
export interface OwnReply {
    id: string;
    threadId: string;
    /** The beginning of the reply, on one line. */
    text: string;
    /** ISO time. */
    date: string;
    url: string;
}
export interface OwnReplies {
    /** Whose replies these are, where the site is asked by name or number. */
    account?: string;
    /** Nobody is signed in, so there is nothing to read. */
    signedOut: boolean;
    /** Newest first. */
    replies: OwnReply[];
}
/** What an earlier round found; reading stops where the two meet. */
export interface KnownReplies { account?: string; ids: ReadonlySet<string> }

/** Unix seconds or a date text as ISO time. */
function isoDate(value: unknown): string | undefined {
    const time = typeof value === 'number' ? value * 1000 : typeof value === 'string' ? Date.parse(value) : NaN;
    return Number.isFinite(time) ? new Date(time).toISOString() : undefined;
}

/** Forum code as a reader sees it, without what was quoted from others and without pictures and files. */
function bbcodeText(value: string, tags: readonly string[]): string {
    const names = tags.map(tag => tag.replace(/[^\w]/g, '\\$&')).join('|');
    return value.replace(/\[(quote|img|attach|attachimg)\b[^\]]*\][\s\S]*?\[\/\1\]/gi, ' ').replace(new RegExp(`\\[/?(?:${names})(?:=[^\\]]*)?\\]`, 'gi'), '');
}

function excerpt(value: unknown, config: RepliesConfig, tags: readonly string[]): string {
    const raw = typeof value !== 'string' ? '' : config.text_format === 'html' ? plainText(value) : config.text_format === 'bbcode' ? bbcodeText(value, tags) : value;
    const text = raw.replace(/\s+/g, ' ').trim();
    const characters = [...text];
    return characters.length > config.excerpt_length ? `${characters.slice(0, config.excerpt_length).join('').trimEnd()}…` : text;
}

function toReply(item: unknown, config: RepliesConfig, profile: AdapterConfig): OwnReply[] {
    if (!isRecord(item)) return [];
    const read = (path: string | undefined) => (path ? readPath(item, path) : undefined);
    const [thread, id, number] = [read(config.fields.thread_id), read(config.fields.id), read(config.fields.number)];
    const date = isoDate(read(config.fields.date));
    const threadId = config.thread_id_pattern ? new RegExp(config.thread_id_pattern).exec(String(thread))?.[1] : String(thread);
    if (isBlank(thread) || isBlank(id) || !threadId || !date || (config.fields.number && isBlank(number))) return [];
    return [{
        id: String(id), threadId, date, text: excerpt(read(config.fields.text), config, profile.api.bbcode_tags ?? []),
        url: interpolate(config.reply_url, { base_url: profile.site.base_url, thread_id: threadId, id: String(id), number: String(number) }),
    }];
}

/** Statuses a site answers "who am I" and "my replies" with when nobody is signed in. */
const SIGNED_OUT = [401, 404];

export async function fetchOwnReplies(source: HttpFetcher, profile: AdapterConfig, known: KnownReplies = { ids: new Set() }, context: ApiConversionContext = {}): Promise<OwnReplies> {
    const config = profile.replies;
    if (!config) throw new ConversionError('CONFIG_INVALID', `${profile.site.name} has no [replies] section`);
    const { headers, ...options } = requestOptions(profile, context);
    const fetcher = pacedFetcher(source, profile.api);
    const base_url = profile.site.base_url;
    /** The answer, or nothing when it says that nobody is signed in. */
    const read = async (url: string, stage: string): Promise<JsonRecord | undefined> => {
        const answer = await request(fetcher, url, { ...options, headers: { ...headers, Accept: 'application/json' } }, { stage });
        if (SIGNED_OUT.includes(answer.status)) return undefined;
        requireOk(answer, stage);
        // The list can be on another service than the threads, so the profile's `api.response` does not apply.
        return parseJson(answer.text, {}, stage);
    };

    let account: string | undefined;
    if (config.account_endpoint) {
        const answer = await read(interpolate(config.account_endpoint, { base_url }), 'account');
        const name = answer && readPath(answer, config.account_field!);
        if ((typeof name !== 'string' && typeof name !== 'number') || !name) return { signedOut: true, replies: [] };
        account = String(name);
    }
    const ids = known.account === account ? known.ids : new Set<string>();
    const replies = new Map<string, OwnReply>();
    let offset = 0;
    let cursor = encodeURIComponent(config.first_cursor);
    for (let page = 1; page <= config.max_pages; page++) {
        const answer = await read(interpolate(config.list_endpoint, { base_url, account: encodeURIComponent(account ?? ''), offset, page, page_size: config.page_size, cursor }), 'replies');
        if (!answer) return { account, signedOut: true, replies: [] };
        const items = readPath(answer, config.items);
        if (!Array.isArray(items)) throw new ConversionError('INVALID_RESPONSE', `Expected array at ${config.items}`, { stage: 'replies' });
        const found = items.flatMap(item => toReply(item, config, profile));
        const fresh = found.filter(reply => !replies.has(reply.id));
        for (const reply of fresh) replies.set(reply.id, reply);
        offset += items.length;
        const next = config.next_cursor ? readPath(answer, config.next_cursor) : undefined;
        const more = config.next_cursor ? (typeof next === 'string' && !!next) || typeof next === 'number' : items.length >= config.page_size;
        cursor = encodeURIComponent(String(next ?? ''));
        // A page without anything new would only repeat itself.
        if (!more || !fresh.length || found.some(reply => ids.has(reply.id))) break;
    }
    return { account, signedOut: false, replies: [...replies.values()].sort((a, b) => b.date.localeCompare(a.date)) };
}
