import { z } from 'zod';
import { parseRule, rowFieldNames, upgradeRule } from '../rules';

const text = z.string().min(1);
const origin = z.url().refine(value => { const u = new URL(value); return u.origin === value && u.protocol === 'https:'; }, 'Expected an HTTPS origin without path');
const path = text.regex(/^[a-zA-Z_]\w*(\.[a-zA-Z_]\w*)*$/, 'Expected a simple property path');
const pattern = text.refine(value => { try { new RegExp(value); return value.startsWith('^') && value.endsWith('$'); } catch { return false; } }, 'Expected a valid anchored regular expression');
const template = (keys: string[]) => text.refine(value => [...value.matchAll(/\{(\w+)\}/g)].every(m => keys.includes(m[1])), `Allowed placeholders: ${keys.join(', ')}`);
export const filenameSchema = z.strictObject({
    single: template(['title', 'author', 'id', 'date', 'site']),
    batch_item: template(['title', 'author', 'id', 'date', 'site', 'index']),
    batch: template(['site', 'type', 'id', 'date', 'tagname']),
});
const runtimeFields = {
    poll_ms: z.number().int().min(100).max(10000),
    debounce_ms: z.number().int().min(10).max(2000),
    timeout_ms: z.number().int().min(1000).max(120000),
    /** Pause between two threads of a batch; unset uses the global `delays.batch_item`. */
    batch_min_ms: z.number().int().min(0).max(600000),
    batch_max_ms: z.number().int().min(0).max(600000),
};
export const runtimeSchema = z.strictObject({
    poll_ms: runtimeFields.poll_ms.default(500),
    debounce_ms: runtimeFields.debounce_ms.default(100),
    timeout_ms: runtimeFields.timeout_ms.default(30000),
    batch_min_ms: runtimeFields.batch_min_ms.optional(),
    batch_max_ms: runtimeFields.batch_max_ms.optional(),
});
/** For overrides: no defaults, so setting one value never resets the profile's others. */
export const runtimeOverrideSchema = z.strictObject({
    poll_ms: runtimeFields.poll_ms.optional(),
    debounce_ms: runtimeFields.debounce_ms.optional(),
    timeout_ms: runtimeFields.timeout_ms.optional(),
    batch_min_ms: runtimeFields.batch_min_ms.optional(),
    batch_max_ms: runtimeFields.batch_max_ms.optional(),
});
export const routeSchema = z.strictObject({
    name: text, kind: z.enum(['listing', 'thread', 'entry']), pattern,
    id_group: z.number().int().min(1).max(20).optional(),
    /** The id from a query parameter instead (`forum.php?mod=viewthread&tid=123`). */
    id_param: text.optional(),
    /** Query parameters that must have exactly these values (`{ mod = "viewthread" }`). */
    query: z.record(z.string(), z.string()).optional(),
    origins: z.array(origin).min(1).optional(), query_keys: z.array(text).optional(),
});
export const layoutSchema = z.strictObject({
    name: text, route_names: z.array(text).default([]), root_selector: text,
    row_selector: text, link_selector: text, title_selector: text.optional(),
    title_attribute: text.optional(), exclude_selectors: z.array(text).default([]),
    empty_selector: text.optional(), loading_selector: text.optional(),
    /** A row's last activity time (marks downloaded threads that changed since), read from this attribute or the text. */
    activity_selector: text.optional(), activity_attribute: text.optional(),
    /** Where a row shows what a hide rule can look at. Without `selector`: the row itself. */
    fields: z.partialRecord(z.enum(rowFieldNames), z.strictObject({ selector: text.optional(), attribute: text.optional() })).default({}),
});
const regex = text.refine(value => { try { new RegExp(value, 'iu'); return true; } catch { return false; } }, 'Expected a valid regular expression');
const watchFields = {
    enabled: z.boolean(),
    interval_minutes: z.number().int().min(15).max(1440),
    max_saves: z.number().int().min(1).max(20),
    min_new_replies: z.number().int().min(1).max(10000),
};
/** Watch mode: which threads of the site's list to save by themselves. Off unless the user turns it on. */
export const watchSchema = z.strictObject({
    enabled: watchFields.enabled.default(false),
    /** The site's thread list as JSON, asked for once per round. */
    list_endpoint: template(['base_url']),
    items: path,
    fields: z.strictObject({ id: path, title: path, replies: path.optional(), views: path.optional(), likes: path.optional(), created: path.optional(), tags: path.optional() }),
    interval_minutes: watchFields.interval_minutes.default(60),
    /** Most threads saved per round. */
    max_saves: watchFields.max_saves.default(5),
    /** New replies a saved thread needs before it is saved again. */
    min_new_replies: watchFields.min_new_replies.default(20),
    /** A thread that meets any rule is saved; within a rule every condition must hold. */
    rules: z.array(z.strictObject({
        name: text,
        /** Searched in the title and tags, ignoring case. */
        text: regex.optional(),
        min_replies: z.number().int().min(1).optional(), min_views: z.number().int().min(1).optional(), min_likes: z.number().int().min(1).optional(),
        max_age_hours: z.number().min(1).optional(),
    }).refine(rule => Object.keys(rule).length > 1, 'Needs a condition')).min(1),
});
/** For overrides: what a user may change without touching the reviewed profile. */
export const watchOverrideSchema = z.strictObject({
    enabled: watchFields.enabled.optional(), interval_minutes: watchFields.interval_minutes.optional(),
    max_saves: watchFields.max_saves.optional(), min_new_replies: watchFields.min_new_replies.optional(),
    rules: watchSchema.shape.rules.optional(),
});
/** Bounds of what a user may set; the settings page offers the same. */
export const repliesLimits = {
    max_shown: { min: 1, max: 50 },
    refresh_minutes: { min: 5, max: 1440 },
    retry_minutes: { min: 5, max: 1440 },
    max_pages: { min: 1, max: 50 },
    excerpt_length: { min: 20, max: 2000 },
} as const;
const within = ({ min, max }: { min: number; max: number }) => z.number().int().min(min).max(max);
const repliesFields = {
    enabled: z.boolean(),
    /** The mark itself: an emoji or a few letters. */
    icon: z.string().trim().min(1).max(8),
    /** Newest replies on the card; the rest are counted. */
    max_shown: within(repliesLimits.max_shown),
    /** The list is asked for again when a listing is opened this long after the last time. */
    refresh_minutes: within(repliesLimits.refresh_minutes),
    /** The wait after a rate limit or human check. */
    retry_minutes: within(repliesLimits.retry_minutes),
    /** Most pages read at once. Later rounds stop at the first reply they know. */
    max_pages: within(repliesLimits.max_pages),
    /** Characters of a reply that are kept on this device. */
    excerpt_length: within(repliesLimits.excerpt_length),
};
/** The reader's own replies, read from the site's list of them, so that listings can mark the threads they answered. */
export const repliesSchema = z.strictObject({
    enabled: repliesFields.enabled.default(true),
    icon: repliesFields.icon.default('💬'),
    max_shown: repliesFields.max_shown.default(3),
    refresh_minutes: repliesFields.refresh_minutes.default(10),
    retry_minutes: repliesFields.retry_minutes.default(120),
    max_pages: repliesFields.max_pages.default(5),
    excerpt_length: repliesFields.excerpt_length.default(300),
    /** Who is signed in, when the list has to be asked for by name or number; `account_field` holds it. */
    account_endpoint: template(['base_url']).optional(), account_field: path.optional(),
    /** The reader's replies as JSON, newest first. */
    list_endpoint: template(['base_url', 'account', 'offset', 'page', 'page_size', 'cursor']),
    items: path,
    /** Where a page names the next one, for a list that is read by {cursor}, and what stands there for the first page. */
    next_cursor: path.optional(), first_cursor: z.string().default(''),
    fields: z.strictObject({ thread_id: path, id: path, text: path, date: path, number: path.optional() }),
    /** What of `fields.thread_id` is the thread's id (its first group), when the site adds to it. */
    thread_id_pattern: pattern.refine(value => /\((?!\?)/.test(value), 'Must capture the thread id').optional(),
    text_format: z.enum(['text', 'html', 'bbcode']).default('text'),
    reply_url: template(['base_url', 'thread_id', 'id', 'number']),
    page_size: z.number().int().min(1).max(100),
});
/** For overrides: what a user may change without touching the reviewed profile. */
export const repliesOverrideSchema = z.strictObject(repliesFields).partial();
/** Bounds of what a user may set; the settings page offers the same. */
export const hideLimits = {
    max_reads: { min: 0, max: 100 },
    retry_minutes: { min: 5, max: 1440 },
} as const;
const ruleText = z.string().trim().min(1).max(10_000).superRefine((value, ctx) => {
    try { parseRule(value); } catch (error) { ctx.addIssue({ code: 'custom', message: error instanceof Error ? error.message : String(error) }); }
});
const ruleParts = {
    enabled: z.boolean(),
    name: z.string().trim().min(1).max(80),
    /** What a thread says to be hidden: `title contains "x" and not replies > 100` (see `rules/syntax.ts`). */
    when: ruleText,
    /** Only on lists whose address holds one of these (`/forum/42`); without any, on every list. */
    pages: z.array(z.string().trim().min(1).max(200)).max(50),
};
const ruleSchema = z.strictObject({ enabled: ruleParts.enabled.default(true), name: ruleParts.name, when: ruleParts.when, pages: ruleParts.pages.default([]) });
/** Rules as they are handed on: copied from one browser's settings and pasted into another's. */
export const ruleListSchema = z.strictObject({ markify_rules: z.literal(1), rules: z.array(z.preprocess(upgradeRule, ruleSchema)).min(1).max(200) });
const ruleId = z.string().regex(/^[a-z0-9][a-z0-9-]*$/, 'Expected lower-case letters, digits and dashes');
const hideFields = {
    enabled: z.boolean(),
    icon: repliesFields.icon,
    /** Most first posts read per visit to a list. 0 never reads any. */
    max_reads: within(hideLimits.max_reads),
    /** The wait after a rate limit or human check. */
    retry_minutes: within(hideLimits.retry_minutes),
};
/** Threads the reader does not want on lists: marked by hand, or met by a rule. */
export const hideSchema = z.strictObject({
    enabled: hideFields.enabled.default(true),
    icon: hideFields.icon.default('🙈'),
    max_reads: hideFields.max_reads.default(30),
    retry_minutes: hideFields.retry_minutes.default(120),
    /** The user's own, by id. Profiles bring none: what someone does not want to see is theirs to say. */
    rules: z.record(ruleId, ruleSchema).default({}),
    /** How to read a thread's first post alone. Without it, what a rule says about the post stays open. */
    post: z.strictObject({
        endpoint: template(['base_url', 'thread_id']),
        /** Where the text is in a JSON answer; without it the answer is the text. */
        text: path.optional(),
        text_format: z.enum(['text', 'html', 'bbcode']).default('text'),
        /** Characters kept of each, and for how many days, so that a post is asked for once. */
        keep_length: z.number().int().min(100).max(20000).default(4000),
        keep_days: z.number().int().min(1).max(365).default(30),
        /** Pause between two posts. */
        delay: z.strictObject({ min_ms: z.number().int().min(500).max(60000), max_ms: z.number().int().min(500).max(60000) }).default({ min_ms: 1500, max_ms: 3000 }),
    }).optional(),
});
/** For overrides. A site's rule can change parts of one made for all sites. */
export const hideOverrideSchema = z.strictObject({ ...hideFields, rules: z.record(ruleId, z.preprocess(upgradeRule, z.strictObject(ruleParts).partial())) }).partial();
const bodyVars = ['title', 'author', 'posted_at', 'updated_at', 'downloaded_at', 'url', 'views', 'replies', 'favorites', 'frontmatter', 'date', 'content', 'comments', 'index', 'delimiter', 'count', 'nested', 'missing', 'reason', 'score', 'id', 'reply_to', 'stats', 'label', 'value', 'part'];
export const templateBlockSchema = z.strictObject({ template: template(bodyVars) });
/** `locked` is written in place of an answer the site shows only after unlocking it. */
export const optionBlockSchema = templateBlockSchema.extend({ locked: text.optional() });
const endpoint = template(['base_url', 'topic_id', 'thread_id', 'post_id', 'page', 'page_size', 'order', 'children']);
export const profileSchema = z.strictObject({
    schema_version: z.literal(1),
    engine: z.enum(['forum-json', 'discourse-raw', 'v2ex-api', 'reddit-json', 'discuz-html']), transport: z.enum(['gm', 'fetch']), enabled: z.boolean().default(true),
    site: z.strictObject({ id: text.regex(/^[a-z0-9][a-z0-9-]*$/), name: text, base_url: origin, origins: z.array(origin).min(1), aliases: z.array(text).default([]) }),
    activation: z.strictObject({ matches: z.array(text).min(1), connect: z.array(text).default([]) }),
    routes: z.array(routeSchema).min(1),
    batch: z.strictObject({ layouts: z.array(layoutSchema).default([]), label_selector: text.optional(), label_attribute: text.optional() }).default({ layouts: [] }),
    runtime: runtimeSchema.prefault({}),
    watch: watchSchema.optional(),
    replies: repliesSchema.optional(),
    hide: hideSchema.prefault({}),
    api: z.strictObject({
        raw_endpoint: endpoint.optional(), json_endpoint: endpoint.optional(), thread_endpoint: endpoint.optional(), posts_endpoint: endpoint.optional(),
        /** v2ex-api: the topic's web page, for supplements and topic tags the API leaves out. */
        html_endpoint: endpoint.optional(),
        /** forum-json: full nested replies of one post, when the comments page only carries a preview. */
        nested_endpoint: endpoint.optional(),
        /** forum-json: the thread's form fields (company, position, …), asked for only when `fields.has_options` is set on it. */
        options_endpoint: endpoint.optional(),
        /** forum-json: BBCode tags the forum has. Any other [bracketed] text is the author's own and is kept as written. */
        bbcode_tags: z.array(text).optional(),
        /** forum-json: a line the site shows in place of content the reader may not see. */
        hidden_pattern: pattern.optional(),
        max_pages: z.number().int().min(1).max(1000).default(100), page_size: z.number().int().min(1).max(1000).default(20),
        page_delay: z.strictObject({ min_ms: z.number().min(0).max(60000).default(100), max_ms: z.number().min(0).max(60000).default(100), jitter: z.number().min(0).max(1).default(0) }).optional(),
        order: z.enum(['time_asc', 'time_desc', 'hot_desc']).optional(), content_format: z.enum(['bbcode', 'html', 'markdown']).optional(),
        request: z.strictObject({ credentials: z.boolean().optional(), accept: text.optional() }).optional(),
        id_extraction: z.strictObject({ patterns: z.array(text) }).optional(),
        response: z.strictObject({ success_field: path.optional(), success_value: z.union([z.number(), z.string(), z.boolean()]).optional(), data_field: path.optional(), posts_field: path.optional(), nested_posts_field: path.optional(), /** Where a refusal says why, in the site's own words. */ message_field: path.optional() }).optional(),
        fields: z.record(z.string(), z.union([path, z.record(z.string(), path)])).optional(),
    }),
    metadata: z.strictObject({
        title_cleanup: text.optional(),
        /** Elements holding the clean title, tried in order before document.title + title_cleanup. */
        title_selectors: z.array(text).optional(),
        tags: z.array(text).optional(), source_url: endpoint.optional(),
        /** The forum's time zone, for times it shows without one ("2026-10-15 12:58"). */
        utc_offset: z.string().regex(/^[+-]\d{2}:\d{2}$/, 'Expected an offset like +08:00').optional(),
    }).optional(),
    http: z.strictObject({
        user_agent: text.optional(),
        /** Texts of the site's human-check page. Meeting one stops the export and any batch. */
        challenge_markers: z.array(text).optional(),
    }).optional(),
    page_separator: z.string().optional(), delimiter: z.string().default('---'),
    frontmatter: templateBlockSchema.optional(), document: templateBlockSchema.optional(), comment: templateBlockSchema.optional(), comments_header: templateBlockSchema.optional(),
    reply: templateBlockSchema.optional(), replies_gap: templateBlockSchema.optional(),
    /** forum-json, discourse-raw: names in the file a part of the thread it has no other trace of. */
    not_included: templateBlockSchema.default({ template: '*Not included: {part} ({reason}).*' }),
    /** forum-json: whom a nested reply answers, one line per form field, one line of ratings. */
    reply_to: templateBlockSchema.optional(), option: optionBlockSchema.optional(), rating: templateBlockSchema.optional(),
    /** forum-json: names of the form fields and of their coded values, by the ids the API sends. */
    options: z.array(z.strictObject({ id: text, label: text, locked: z.boolean().optional(), values: z.record(z.string(), text).optional() })).optional(),
    /** v2ex-api: one supplement (附言) under the topic body. */
    supplement: templateBlockSchema.optional(),
    /** How a later export updates a saved file: how posts start and which lines change by themselves. Lines are matched without quote marks. */
    snapshot: z.strictObject({
        /** The line that starts a post; its first group is the post's id. */
        post_pattern: pattern.refine(value => /\((?!\?)/.test(value), 'Must capture the post id'),
        /** Lines with counts, which are not an edit. */
        volatile: z.array(pattern).default([]),
        /** The note an export leaves where it could not get every reply. Posts missing from such an export are not taken for removed. */
        gap_pattern: pattern.optional(),
    }).optional(),
    filename: filenameSchema.prefault({ single: '[{id}] {title}', batch_item: '{index} - [{id}] {title}', batch: '[{date}] [{site}] [{type}] [{id}] {tagname}' }),
}).superRefine((p, ctx) => {
    const fail = (key: (string | number)[], message: string) => ctx.addIssue({ code: 'custom', path: key, message });
    if (!p.site.origins.includes(p.site.base_url)) fail(['site', 'origins'], 'Must include site.base_url');
    const names = new Set<string>();
    for (const [i, route] of p.routes.entries()) {
        if (names.has(route.name)) fail(['routes', i, 'name'], 'Duplicate route name');
        names.add(route.name);
        if (route.kind === 'thread' && !route.id_group && !route.id_param) fail(['routes', i, 'id_group'], 'Thread route requires an ID capture or id_param');
        if (route.origins?.some(o => !p.site.origins.includes(o))) fail(['routes', i, 'origins'], 'Route origins must belong to site.origins');
    }
    for (const [i, layout] of p.batch.layouts.entries()) if (layout.route_names.some(n => !names.has(n))) fail(['batch', 'layouts', i, 'route_names'], 'Unknown route name');
    const required = p.engine === 'discourse-raw' ? ['raw_endpoint'] as const : p.engine === 'reddit-json' ? ['thread_endpoint', 'json_endpoint'] as const : p.engine === 'discuz-html' ? ['html_endpoint'] as const : ['thread_endpoint', 'posts_endpoint'] as const;
    for (const key of required) if (!p.api[key]) fail(['api', key], `Required for ${p.engine}`);
    if (p.engine === 'forum-json') {
        for (const key of ['success_field', 'success_value', 'data_field', 'posts_field'] as const) if (p.api.response?.[key] === undefined) fail(['api', 'response', key], 'Required for forum-json');
        for (const key of ['title', 'author', 'content', 'posted_at', 'updated_at', 'views', 'replies', 'favorites']) if (typeof p.api.fields?.[key] !== 'string') fail(['api', 'fields', key], 'Required property path for forum-json');
        const post = p.api.fields?.post;
        for (const key of ['id', 'author', 'content', 'posted_at']) if (!post || typeof post === 'string' || typeof post[key] !== 'string') fail(['api', 'fields', 'post', key], 'Required property path for forum-json');
        if (!p.api.content_format) fail(['api', 'content_format'], 'Required for forum-json');
        if (!p.metadata?.source_url) fail(['metadata', 'source_url'], 'Required for forum-json');
        for (const key of ['frontmatter', 'document', 'comment', 'comments_header'] as const) if (!p[key]) fail([key], 'Required for forum-json');
    }
    if (p.engine !== 'discourse-raw' && p.engine !== 'discuz-html' && !p.api.thread_endpoint?.includes('{thread_id}')) fail(['api', 'thread_endpoint'], 'Must include {thread_id}');
    if (p.engine === 'discuz-html' && !(p.api.html_endpoint?.includes('{thread_id}') && p.api.html_endpoint.includes('{page}'))) fail(['api', 'html_endpoint'], 'Must include {thread_id} and {page}');
    if (p.engine === 'v2ex-api' && !p.api.posts_endpoint?.includes('{thread_id}')) fail(['api', 'posts_endpoint'], 'Must include {thread_id}');
    if (p.engine === 'reddit-json' && p.api.posts_endpoint && !p.api.posts_endpoint.includes('{children}')) fail(['api', 'posts_endpoint'], 'Must include {children}');
    if (p.engine === 'discourse-raw' && !p.api.raw_endpoint?.includes('{topic_id}')) fail(['api', 'raw_endpoint'], 'Must include {topic_id}');
    if (p.api.page_delay && p.api.page_delay.min_ms > p.api.page_delay.max_ms) fail(['api', 'page_delay'], 'min_ms must not exceed max_ms');
    if (p.runtime.batch_min_ms !== undefined && p.runtime.batch_max_ms !== undefined && p.runtime.batch_min_ms > p.runtime.batch_max_ms) fail(['runtime', 'batch_min_ms'], 'Must not exceed batch_max_ms');
    if (p.api.options_endpoint && !p.api.options_endpoint.includes('{thread_id}')) fail(['api', 'options_endpoint'], 'Must include {thread_id}');
    if (p.api.nested_endpoint && !p.api.nested_endpoint.includes('{post_id}')) fail(['api', 'nested_endpoint'], 'Must include {post_id}');
    if (p.watch) {
        try { if (!p.site.origins.includes(new URL(p.watch.list_endpoint.replace('{base_url}', p.site.base_url)).origin)) fail(['watch', 'list_endpoint'], 'Must be on one of site.origins'); }
        catch { fail(['watch', 'list_endpoint'], 'Invalid endpoint URL'); }
    }
    const checkEndpoint = (key: string[], endpoint: string | undefined) => {
        if (!endpoint) return;
        try {
            const url = new URL(endpoint.replace('{base_url}', p.site.base_url).replace(/\{\w+\}/g, '1'));
            if (url.protocol !== 'https:') fail(key, 'Expected an HTTPS endpoint');
            if (!p.site.origins.includes(url.origin) && !p.activation.connect.includes(url.hostname)) fail(['activation', 'connect'], `Missing endpoint host ${url.hostname}`);
        } catch { fail(key, 'Invalid endpoint URL'); }
    };
    if (p.replies) {
        checkEndpoint(['replies', 'account_endpoint'], p.replies.account_endpoint);
        checkEndpoint(['replies', 'list_endpoint'], p.replies.list_endpoint);
        if (!p.replies.account_endpoint !== !p.replies.account_field) fail(['replies', 'account_field'], 'Goes together with account_endpoint');
        if (p.replies.list_endpoint.includes('{account}') && !p.replies.account_endpoint) fail(['replies', 'account_endpoint'], 'Required for {account}');
        if (p.replies.list_endpoint.includes('{cursor}') !== !!p.replies.next_cursor) fail(['replies', 'next_cursor'], 'Goes together with {cursor}');
        if (p.replies.reply_url.includes('{number}') && !p.replies.fields.number) fail(['replies', 'fields', 'number'], 'Required for {number}');
    }
    checkEndpoint(['hide', 'post', 'endpoint'], p.hide.post?.endpoint);
    if (p.hide.post && !p.hide.post.endpoint.includes('{thread_id}')) fail(['hide', 'post', 'endpoint'], 'Must include {thread_id}');
    if (p.hide.post && p.hide.post.delay.min_ms > p.hide.post.delay.max_ms) fail(['hide', 'post', 'delay'], 'min_ms must not exceed max_ms');
    for (const key of ['raw_endpoint', 'json_endpoint', 'thread_endpoint', 'posts_endpoint', 'nested_endpoint', 'options_endpoint', 'html_endpoint'] as const) checkEndpoint(['api', key], p.api[key]);
});

export type AdapterConfig = z.infer<typeof profileSchema>;
export type ResolvedAdapterProfile = AdapterConfig;
export type RouteConfig = z.infer<typeof routeSchema>;
export type LayoutConfig = z.infer<typeof layoutSchema>;

export class ConfigError extends Error {
    readonly code = 'INVALID_CONFIG';
    constructor(public readonly source: string, message: string) { super(`${source}: ${message}`); this.name = 'ConfigError'; }
}
export function deepFreeze<T>(value: T): T {
    if (value && typeof value === 'object' && !Object.isFrozen(value)) {
        Object.freeze(value); for (const child of Object.values(value)) deepFreeze(child);
    }
    return value;
}
export function normalizeProfile(input: unknown, source = 'profile'): AdapterConfig {
    const result = profileSchema.safeParse(input);
    if (!result.success) throw new ConfigError(source, result.error.issues.map(i => `${i.path.join('.') || '<root>'}: ${i.message}`).join('; '));
    return deepFreeze(result.data);
}
export function resolveProfiles(inputs: Record<string, unknown>): Record<string, AdapterConfig> {
    const profiles: Record<string, AdapterConfig> = Object.create(null);
    const aliases = new Map<string, string>();
    for (const [source, input] of Object.entries(inputs).sort(([a], [b]) => a.localeCompare(b))) {
        const p = normalizeProfile(input, source);
        if (profiles[p.site.id]) throw new ConfigError(source, `Duplicate site.id ${p.site.id}`);
        for (const alias of [p.site.id, p.site.name, ...p.site.aliases]) {
            const previous = aliases.get(alias.toLowerCase());
            if (previous && previous !== p.site.id) throw new ConfigError(source, `Alias collision: ${alias} (${previous})`);
            aliases.set(alias.toLowerCase(), p.site.id);
        }
        profiles[p.site.id] = p;
    }
    return deepFreeze(profiles);
}
export function profileMetadata(profiles: Record<string, AdapterConfig>) {
    return { matches: [...new Set(Object.values(profiles).flatMap(p => p.activation.matches))].sort(), connect: [...new Set(Object.values(profiles).flatMap(p => p.activation.connect))].sort() };
}
