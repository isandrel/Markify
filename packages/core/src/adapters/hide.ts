/**
 * Rules for threads a reader does not want on lists. They read what the list already
 * shows; a rule may also look into the first post, which costs one light request per
 * thread. Plain word and pattern matching, so the same post always gets the same answer.
 */
import type { AdapterConfig } from '../config';
import { interpolate } from '../config';
import { ConversionError } from '../errors';
import type { ApiConversionContext, HttpFetcher } from '../types';
import { readableText } from '../utils/readable';
import { parseJson, readPath, request, requestOptions, requireOk } from './protocol';

export type HideConfig = AdapterConfig['hide'];
export type HideRules = HideConfig['rules'];
export interface ThreadTexts {
    title: string;
    /** Everything the row shows. */
    row: string;
    /** The first post, once it was read. */
    post?: string;
}
/** Which rule hides a thread, and the words it met with some of what stands around them. */
export interface HideHit { rule: string; name: string; name_zh?: string; text: string }

/** Characters shown on either side of the words a rule met. */
const AROUND = 30;
const patterns = new Map<string, RegExp>();

/** Full-width letters and line breaks do not keep words from being found. */
const normal = (text: string): string => text.normalize('NFKC').replace(/\s+/g, ' ');
const literal = (text: string): string => text.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');

function patternOf(words: string): RegExp {
    let pattern = patterns.get(words);
    if (!pattern) patterns.set(words, pattern = new RegExp(/^\/(.+)\/$/.exec(words)?.[1] ?? literal(normal(words)), 'iu'));
    return pattern;
}

function find(texts: readonly string[], words: readonly string[]): string | undefined {
    for (const text of texts) for (const entry of words) {
        const match = patternOf(entry).exec(text);
        if (!match) continue;
        const [start, end] = [match.index - AROUND, match.index + match[0].length + AROUND];
        return `${start > 0 ? '…' : ''}${text.slice(Math.max(0, start), end).trim()}${end < text.length ? '…' : ''}`;
    }
    return undefined;
}

/** Whether a list's address holds one of `pages`; `/forum/19` is not found in `/forum/198`. */
function onPage(pages: readonly string[], address: string): boolean {
    return !pages.length || pages.some(page => new RegExp(literal(page) + (/\w$/.test(page) ? '(?![\\w-])' : ''), 'iu').test(address));
}

const active = (rules: HideRules, address: string) => Object.entries(rules).filter(([, rule]) => rule.enabled && onPage(rule.pages, address));

/** The first rule that hides the thread on the list at `address`. */
export function matchHideRules(rules: HideRules, thread: ThreadTexts, address: string): HideHit | undefined {
    const title = normal(thread.title);
    const texts = { title: [title], row: [title, normal(thread.row)], post: [title, normal(thread.row), normal(thread.post ?? '')] };
    for (const [id, rule] of active(rules, address)) {
        const text = find(texts[rule.look_in], rule.any);
        if (text !== undefined && find(texts[rule.look_in], rule.none) === undefined) return { rule: id, name: rule.name, name_zh: rule.name_zh, text };
    }
    return undefined;
}

/** Whether any rule on this list looks into posts, so that it is worth asking for them. */
export function rulesNeedPosts(config: HideConfig, address: string): boolean {
    return !!config.post && config.max_reads > 0 && active(config.rules, address).some(([, rule]) => rule.look_in === 'post');
}

/** The beginning of a thread's first post as plain text: one request. */
export async function fetchFirstPost(id: string, fetcher: HttpFetcher, profile: AdapterConfig, context: ApiConversionContext = {}): Promise<string> {
    const { post } = profile.hide;
    if (!post) throw new ConversionError('CONFIG_INVALID', `${profile.site.name} has no [hide.post] section`);
    const response = profile.api.response ?? {};
    const answer = await request(fetcher, interpolate(post.endpoint, { base_url: profile.site.base_url, thread_id: encodeURIComponent(id) }), requestOptions(profile, context), { stage: 'post' });
    requireOk(answer, 'post', response);
    const value = post.text ? readPath(parseJson(answer.text, response, 'post'), post.text) : answer.text;
    return readableText(value, post.text_format, profile.api.bbcode_tags ?? [], { quotes: true }).slice(0, post.keep_length);
}
