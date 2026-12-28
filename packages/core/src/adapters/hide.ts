/**
 * Rules for threads a reader does not want on lists. They read what the list already
 * shows; a rule may also look into the first post, which costs one light request per
 * thread. Plain comparisons (`rules/`), so the same post always gets the same answer.
 */
import type { AdapterConfig } from '../config';
import { interpolate } from '../config';
import { ConversionError } from '../errors';
import { comparable, evaluateRule, fieldsOf, parseRule, type RuleNode, type ThreadFacts } from '../rules';
import type { ApiConversionContext, HttpFetcher } from '../types';
import { readableText } from '../utils/readable';
import { parseJson, readPath, request, requestOptions, requireOk } from './protocol';

export type HideConfig = AdapterConfig['hide'];
export type HideRules = HideConfig['rules'];
/** Which rule hides a thread, and what it met with some of what stands around it. `text` is empty when the rule only says what is not there. */
export interface HideHit { rule: string; name: string; text: string }
export interface HideAnswer {
    hit?: HideHit;
    /** No rule hides the thread so far, and one of them would know more from its first post. */
    needsPost?: boolean;
}

const literal = (text: string): string => text.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');
/** Whether a rule for `pages` is used on the list at `address`; `/forum/19` is not found in `/forum/198`. */
export function usedOn(pages: readonly string[], address: string): boolean {
    return !pages.length || pages.some(page => new RegExp(literal(page) + (/\w$/.test(page) ? '(?![\\w-])' : ''), 'iu').test(address));
}

interface ReadRule { node: RuleNode; post: boolean }
const read = new Map<string, ReadRule>();
function readRule(when: string): ReadRule {
    let rule = read.get(when);
    if (!rule) {
        const node = parseRule(when);
        read.set(when, rule = { node, post: fieldsOf(node).includes('post') });
    }
    return rule;
}
const active = (rules: HideRules, address: string) => Object.entries(rules).filter(([, rule]) => rule.enabled && usedOn(rule.pages, address));

/** The first rule that hides the thread on the list at `address`. */
export function matchHideRules(rules: HideRules, thread: ThreadFacts, address: string): HideAnswer {
    const facts = comparable(thread);
    let needsPost = false;
    for (const [id, { name, when }] of active(rules, address)) {
        const { node, post } = readRule(when);
        const { met, text = '' } = evaluateRule(node, facts);
        if (met) return { hit: { rule: id, name, text } };
        needsPost ||= met === undefined && post && facts.post === undefined;
    }
    return needsPost ? { needsPost } : {};
}

/** Whether any rule on this list looks into posts, so that it is worth asking for them. */
export function rulesNeedPosts(config: HideConfig, address: string): boolean {
    return !!config.post && config.max_reads > 0 && active(config.rules, address).some(([, { when }]) => readRule(when).post);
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
