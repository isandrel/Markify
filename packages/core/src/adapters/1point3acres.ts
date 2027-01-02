/** Configured forum JSON protocol. Site endpoints and mappings live in profiles. */
import type { SiteAdapter } from './base';
import type { ApiConversionContext, ExportReport, HttpFetcher, ThreadState } from '../types';
import { getAdapterConfig, interpolate } from '../config';
import { classifyRoute } from './routes';
import { ConversionError, assertNotAborted, stopsBatch } from '../errors';
import { gapNotes } from '../report';
import { bodyToMarkdown, renderFrontmatter, renderTemplate, type Attachment } from '../markdown';
import {
    field, readPath, readAll, isBlank, record, isRecord, blockTemplate, textField, numberField, dateField, parseJson,
    requestOptions, request, requireOk, pacedFetcher, type JsonRecord,
} from './protocol';

/** Compatibility export; dynamic registry uses the same protocol for every profile. */
export const onePoint3AcresAdapter: SiteAdapter = {
    name: '1Point3Acres',
    get urlPatterns() { return getAdapterConfig('1point3acres')?.activation.matches ?? []; },
    matchesUrl(url) {
        const config = getAdapterConfig('1point3acres');
        return !!config && classifyRoute(url, config)?.kind === 'thread';
    },
    hasApi: true,
    includesFrontmatter: true,
    async fetchViaApi(url, fetcher, override, context) {
        const config = override ?? getAdapterConfig('1point3acres');
        if (!config) throw new ConversionError('CONFIG_INVALID', 'Missing forum profile');
        const route = classifyRoute(url, config as import('../config').AdapterConfig);
        if (route?.kind !== 'thread' || !route.id) throw new ConversionError('UNSUPPORTED_ROUTE', 'Expected a thread route');
        return fetchForumApiContent(route.id, fetcher, config, context?.onProgress, context);
    },
};

/**
 * Attachments of one thread or post, keyed by id, when the profile maps them
 * (`fields.attachments` / `fields.post.attachments` plus `fields.attachment`).
 * Malformed entries are skipped; the body then names the attachment instead.
 */
function attachmentsOf(item: unknown, mapping: JsonRecord, fields: JsonRecord): Map<string, Attachment> | undefined {
    const shape = fields.attachment;
    if (typeof mapping.attachments !== 'string' || !isRecord(shape)) return undefined;
    const list = readPath(item, mapping.attachments);
    if (!Array.isArray(list)) return undefined;
    const files = new Map<string, Attachment>();
    for (const entry of list) {
        const id = typeof shape.id === 'string' ? readPath(entry, shape.id) : undefined;
        const url = typeof shape.url === 'string' ? readPath(entry, shape.url) : undefined;
        if ((typeof id !== 'string' && typeof id !== 'number') || typeof url !== 'string' || !/^https?:\/\//.test(url)) continue;
        const name = typeof shape.name === 'string' ? readPath(entry, shape.name) : undefined;
        const image = typeof shape.image === 'string' ? readPath(entry, shape.image) : undefined;
        files.set(String(id), { url, name: typeof name === 'string' ? name : undefined, image: image === true || image === 1 || image === '1' });
    }
    return files;
}

/** Name → value of the mapped extras an item has (`fields.extra`, `fields.post_extra`); blank ones are left out. */
function extrasOf(item: unknown, mapping: unknown): [string, unknown][] {
    if (!isRecord(mapping)) return [];
    return Object.entries(mapping).flatMap(([name, path]) => {
        const value = typeof path === 'string' ? readAll(item, path) : undefined;
        return isBlank(value) ? [] : [[name, value] as [string, unknown]];
    });
}

/** Adds scalar and list extras to a frontmatter block, before its closing line. */
function extendFrontmatter(frontmatter: string, extras: [string, unknown][]): string {
    if (!extras.length) return frontmatter;
    const lines = extras.map(([name, value]) => (Array.isArray(value)
        ? `${name}:\n${value.map(entry => `  - ${JSON.stringify(entry)}`).join('\n')}`
        : `${name}: ${JSON.stringify(value)}`));
    return frontmatter.replace(/\n---\s*$/, () => `\n${lines.join('\n')}\n---\n`);
}

/** The ratings (points with a comment) an item received, one template line each. */
function ratingsOf(item: unknown, fields: JsonRecord, template: string | undefined): string {
    const shape = fields.rating;
    if (!template || typeof fields.ratings !== 'string' || !isRecord(shape)) return '';
    const list = readPath(item, fields.ratings);
    if (!Array.isArray(list)) return '';
    const read = (entry: unknown, key: string) => { const value = typeof shape[key] === 'string' ? readPath(entry, shape[key]) : undefined; return isBlank(value) ? '' : String(value); };
    return list.map(entry => renderTemplate(template, { author: read(entry, 'author'), score: read(entry, 'score'), content: read(entry, 'reason') }).trimEnd()).join('\n');
}

/** Attachments a body refers to that the API did not describe. */
function unresolvedAttachments(body: string, files: ReadonlyMap<string, Attachment> | undefined): number {
    return [...body.matchAll(/\[attach\]\s*(\d+)\s*\[\/attach\]/gi)].filter(match => !files?.has(match[1])).length;
}

/**
 * The form fields of a thread (company, position, result, …). Costs one request, made
 * only for threads that have a form. The API sends ids and codes; the profile names
 * them (`options`). An id or code without a name is shown as sent and reported.
 */
async function threadOptions(thread: JsonRecord, threadId: string, config: JsonRecord, fetcher: HttpFetcher, options: import('../types').FetchOptions, missing: ExportReport['missing']): Promise<string> {
    const api = record(config.api, 'api');
    const fields = record(api.fields, 'api.fields');
    const template = blockTemplate(config, 'option');
    const shape = fields.option;
    if (!template || typeof api.options_endpoint !== 'string' || typeof fields.has_options !== 'string' || typeof fields.options !== 'string' || !isRecord(shape)) return '';
    if (isBlank(readPath(thread, fields.has_options))) return '';
    try {
        const response = await request(fetcher, interpolate(api.options_endpoint, { thread_id: threadId }), options, { stage: 'options' });
        requireOk(response, 'options', record(api.response, 'api.response'));
        const list = readPath(parseJson(response.text, record(api.response, 'api.response'), 'options'), fields.options);
        if (!Array.isArray(list)) throw new ConversionError('INVALID_RESPONSE', `Expected array at ${fields.options}`, { stage: 'options' });
        const names = Array.isArray(config.options) ? config.options.filter(isRecord) : [];
        const lines = list.map(entry => ({ id: String(field(entry, 'id', shape)), value: String(field(entry, 'value', shape) ?? '') })).filter(entry => entry.value !== '');
        const order = (id: string) => { const index = names.findIndex(name => name.id === id); return index < 0 ? names.length : index; };
        const notice = isRecord(config.option) && typeof config.option.locked === 'string' ? config.option.locked : '';
        let unnamed = 0;
        let locked = 0;
        const rendered = lines.sort((a, b) => order(a.id) - order(b.id)).map(({ id, value }) => {
            const name = names.find(entry => entry.id === id);
            const values = isRecord(name?.values) ? name.values : undefined;
            const label = typeof name?.label === 'string' ? name.label : undefined;
            if (label && name?.locked === true) {
                locked++;
                return renderTemplate(template, { label, value: notice }).trimEnd();
            }
            const text = values ? codedAnswer(values, value) : value;
            if (!label || typeof text !== 'string') unnamed++;
            return renderTemplate(template, { label: label ?? id, value: typeof text === 'string' ? text : value }).trimEnd();
        });
        if (locked) missing.push({ part: 'locked options', count: locked, reason: 'the site shows these only after they are unlocked there' });
        if (unnamed) missing.push({ part: 'option names', count: unnamed, reason: 'the profile has no name for these ids or codes; they are shown as sent' });
        return rendered.join('\n');
    } catch (error) {
        if (stopsBatch(error) || (error instanceof ConversionError && error.code === 'ABORTED')) throw error;
        missing.push({ part: 'options', reason: error instanceof Error ? error.message : String(error) });
        return '';
    }
}

/** The name of a coded answer. An entry that allows several sends its codes separated by blanks. */
function codedAnswer(values: JsonRecord, value: string): string | undefined {
    const names = value.trim().split(/\s+/).map(code => values[code]);
    return names.every(name => typeof name === 'string') ? names.join('、') : undefined;
}

/** The thread's reply count and last activity, from the thread endpoint alone. */
export async function fetchForumThreadState(threadId: string, fetcher: HttpFetcher, config: Record<string, unknown>, context: ApiConversionContext = {}): Promise<ThreadState> {
    const api = record(config.api, 'api');
    const fields = record(api.fields, 'api.fields');
    const responseConfig = record(api.response, 'api.response');
    const response = await request(fetcher, interpolate(textField(api.thread_endpoint, 'api.thread_endpoint'), { thread_id: threadId }), requestOptions(config, context), { stage: 'thread' });
    requireOk(response, 'thread', responseConfig);
    const dataPath = textField(responseConfig.data_field, 'api.response.data_field');
    const thread = record(readPath(parseJson(response.text, responseConfig, 'thread'), dataPath), dataPath);
    return {
        replies: numberField(field(thread, 'replies', fields), 'thread.replies'),
        updated: dateField(field(thread, 'updated_at', fields), 'thread.updated_at'),
    };
}

/**
 * Exports only after every page validates and pagination terminates. Reply totals
 * are metadata, not a stopping condition: nested replies can affect their meaning.
 * The optional fourth callback is retained for existing callers.
 */
export async function fetchForumApiContent(
    threadId: string,
    transport: HttpFetcher,
    config: Record<string, unknown>,
    onProgress?: (message: string) => void,
    context: ApiConversionContext = {},
): Promise<string> {
    const api = record(config.api, 'api');
    const fetcher = pacedFetcher(transport, api);
    const fields = record(api.fields, 'api.fields');
    const postFields = record(fields.post, 'api.fields.post');
    const responseConfig = record(api.response, 'api.response');
    const options = requestOptions(config, context);
    const progress = onProgress ?? context.onProgress;
    const endpoint = textField(api.thread_endpoint, 'api.thread_endpoint');
    const response = await request(fetcher, interpolate(endpoint, { thread_id: threadId }), options, { stage: 'thread' });
    requireOk(response, 'thread', responseConfig);
    const parsed = parseJson(response.text, responseConfig, 'thread');
    const dataPath = textField(responseConfig.data_field, 'api.response.data_field');
    const thread = record(readPath(parsed, dataPath), dataPath);
    const title = textField(field(thread, 'title', fields), 'thread.title');
    const author = textField(field(thread, 'author', fields), 'thread.author');
    const content = textField(field(thread, 'content', fields), 'thread.content');
    const postedAt = dateField(field(thread, 'posted_at', fields), 'thread.posted_at');
    const updatedAt = dateField(field(thread, 'updated_at', fields), 'thread.updated_at');
    const views = numberField(field(thread, 'views', fields), 'thread.views');
    const replies = numberField(field(thread, 'replies', fields), 'thread.replies');
    const favorites = numberField(field(thread, 'favorites', fields) ?? 0, 'thread.favorites');
    const format = textField(api.content_format, 'api.content_format');
    const delimiter = typeof config.delimiter === 'string' ? config.delimiter : '---';
    const metadata = record(config.metadata, 'metadata');
    const site = record(config.site, 'site');
    const source = interpolate(textField(metadata.source_url, 'metadata.source_url'), {
        thread_id: threadId, base_url: String(site.base_url),
    });
    const bbcodeTags = Array.isArray(api.bbcode_tags) ? api.bbcode_tags.filter((tag): tag is string => typeof tag === 'string') : undefined;
    const ratingTemplate = blockTemplate(config, 'rating');
    const missing: ExportReport['missing'] = [];
    let lostAttachments = 0;
    const hiddenLine = typeof api.hidden_pattern === 'string' ? new RegExp(api.hidden_pattern, 'gm') : undefined;
    let hidden = 0;
    /** A body as Markdown, followed by the ratings it got. */
    const body = (item: JsonRecord, text: string, mapping: JsonRecord): string => {
        const files = attachmentsOf(item, mapping, fields);
        lostAttachments += unresolvedAttachments(text, files);
        if (hiddenLine) hidden += [...text.matchAll(hiddenLine)].length;
        const ratings = ratingsOf(item, fields, ratingTemplate);
        return bodyToMarkdown(text, format, files, bbcodeTags) + (ratings ? `\n\n${ratings}` : '');
    };
    /** " · 赞 3 · 踩 1": the counts of one post the profile names. */
    const stats = (item: JsonRecord): string => extrasOf(item, fields.post_extra).map(([name, value]) => ` · ${name} ${String(value)}`).join('');
    const threadForm = await threadOptions(thread, threadId, config, fetcher, options, missing);
    for (const [name] of extrasOf(thread, fields.unsupported)) missing.push({ part: name, reason: 'Markify cannot convert this part yet' });
    // Without a count, a part is left out whole. The others leave a trace where they belong.
    const notes = gapNotes(missing.filter(({ count }) => count === undefined), blockTemplate(config, 'not_included'));
    const allPosts: JsonRecord[] = [];
    const seen = new Set<string>();
    const signatures = new Set<string>();
    let complete = replies === 0;
    let pageCount = 0;

    if (replies > 0) {
        const maxPages = numberField(api.max_pages, 'api.max_pages');
        const pageSize = numberField(api.page_size, 'api.page_size');
        if (!Number.isInteger(maxPages) || maxPages < 1 || !Number.isInteger(pageSize) || pageSize < 1) throw new ConversionError('CONFIG_INVALID', 'Pagination limits must be positive integers');
        const postsEndpoint = textField(api.posts_endpoint, 'api.posts_endpoint');
        const postsPath = textField(responseConfig.posts_field, 'api.response.posts_field');
        for (let page = 1; page <= maxPages; page++) {
            assertNotAborted(context.signal);
            progress?.(`Fetching comments page ${page}`);
            const url = interpolate(postsEndpoint, {
                thread_id: threadId, page_size: pageSize, order: String(api.order), page,
            });
            const postsResponse = await request(fetcher, url, options, { stage: 'comments', page });
            requireOk(postsResponse, 'comments', responseConfig);
            const pageData = parseJson(postsResponse.text, responseConfig, 'comments');
            const posts = readPath(pageData, postsPath);
            if (!Array.isArray(posts)) throw new ConversionError('INVALID_RESPONSE', `Expected array at ${postsPath}`, { stage: 'comments', page });
            const ids: string[] = [];
            let newCount = 0;
            for (const value of posts) {
                const post = record(value, 'post');
                const id = field(post, 'id', postFields);
                if ((typeof id !== 'string' && typeof id !== 'number') || String(id) === '') throw new ConversionError('INVALID_RESPONSE', 'Missing post ID', { stage: 'comments', page });
                const key = String(id);
                ids.push(key);
                if (!seen.has(key)) { seen.add(key); allPosts.push(post); newCount++; }
            }
            const signature = JSON.stringify(ids);
            if (posts.length && (signatures.has(signature) || newCount === 0)) throw new ConversionError('REPEATED_PAGE', 'Comments pagination returned no new posts', { stage: 'comments', page });
            signatures.add(signature);
            pageCount = page;
            // Offset pagination ends on a short or empty page, independent of reply totals.
            if (posts.length < pageSize) { complete = true; break; }
        }
        if (!complete) throw new ConversionError('PAGE_LIMIT', 'Comments page limit reached before a terminal page', { stage: 'comments', page: pageCount });
    }
    assertNotAborted(context.signal);
    let comments = '';
    let exported = allPosts.length;
    let missingTotal = 0;
    let missingReason: string | undefined;
    if (allPosts.length) {
        const commentTemplate = textField(record(config.comment, 'comment').template, 'comment.template');
        const headerTemplate = textField(record(config.comments_header, 'comments_header').template, 'comments_header.template');
        const replyTemplate = isRecord(config.reply) && typeof config.reply.template === 'string' ? config.reply.template : '> **{author}** - *{date}*\n>\n{content}\n';
        const replyToTemplate = blockTemplate(config, 'reply_to');
        /** Whom a nested reply answers, when that is not the post it sits under. */
        const replyTo = (reply: JsonRecord, parent: JsonRecord): string => {
            const name = typeof postFields.reply_to === 'string' ? readPath(reply, postFields.reply_to) : undefined;
            const target = typeof postFields.reply_to_id === 'string' ? readPath(reply, postFields.reply_to_id) : undefined;
            if (!replyToTemplate || typeof name !== 'string' || !name || (target !== undefined && String(target) === String(field(parent, 'id', postFields)))) return '';
            return renderTemplate(replyToTemplate, { author: name });
        };
        const gapTemplate = isRecord(config.replies_gap) && typeof config.replies_gap.template === 'string' ? config.replies_gap.template : '> *{missing} more replies are not included ({reason}).*\n';
        if (api.order === 'time_desc') allPosts.reverse();
        const rendered: string[] = [];
        const replyContext: ReplyContext = { api, postFields, responseConfig, options, fetcher, threadId, signal: context.signal, progress };
        for (const [index, post] of allPosts.entries()) {
            const thread = await collectReplies(post, replyContext);
            exported += thread.replies.length;
            missingTotal += thread.missing;
            if (thread.missing) missingReason ??= thread.reason;
            let nested = thread.replies.map(reply => renderTemplate(replyTemplate, {
                author: textField(field(reply, 'author', postFields), 'reply.author'),
                date: dateField(field(reply, 'posted_at', postFields), 'reply.posted_at'),
                content: quote(body(reply, textField(field(reply, 'content', postFields), 'reply.content', true), postFields)),
                id: String(field(reply, 'id', postFields)), reply_to: replyTo(reply, post), stats: stats(reply), delimiter,
            })).join('\n');
            if (thread.missing) nested += `${nested ? '\n' : ''}${renderTemplate(gapTemplate, { missing: thread.missing, reason: thread.reason ?? 'not returned by the API' })}`;
            if (nested) nested += '\n';
            const values = {
                author: textField(field(post, 'author', postFields), 'post.author'),
                date: dateField(field(post, 'posted_at', postFields), 'post.posted_at'),
                content: body(post, textField(field(post, 'content', postFields), 'post.content', true), postFields),
                id: String(field(post, 'id', postFields)), stats: stats(post), index: index + 1, delimiter, nested,
            };
            // A customised comment template without {nested} still keeps the replies.
            rendered.push(commentTemplate.includes('{nested}') ? renderTemplate(commentTemplate, values) : renderTemplate(commentTemplate, values) + nested);
        }
        comments = renderTemplate(headerTemplate, { count: exported, delimiter }) + rendered.join('');
    }
    const downloadedAt = new Date().toISOString();
    const values = {
        title, author, posted_at: postedAt, updated_at: updatedAt, downloaded_at: downloadedAt,
        url: `[${title.replace(/[\\[\]]/g, '\\$&')}](${source})`,
        views, replies, favorites,
    };
    const frontmatter = extendFrontmatter(
        renderFrontmatter(textField(record(config.frontmatter, 'frontmatter').template, 'frontmatter.template'), values),
        extrasOf(thread, fields.extra),
    );
    const main = body(thread, content, fields) + (notes && `\n\n${notes}`);
    const result = renderTemplate(textField(record(config.document, 'document').template, 'document.template'), {
        ...values, frontmatter, content: threadForm ? `${threadForm}\n\n${delimiter}\n\n${main}` : main, comments, delimiter, date: postedAt,
    });
    if (missingTotal) missing.push({ part: 'nested replies', count: missingTotal, reason: missingReason ?? 'not returned by the API' });
    if (hidden) missing.push({ part: 'hidden content', count: hidden, reason: 'the site shows a notice instead, a login or more points may open it' });
    if (lostAttachments) missing.push({ part: 'attachments', count: lostAttachments, reason: 'the API gives no address for them' });
    const report: ExportReport = { complete: !missing.length, posts: allPosts.length, replies: exported - allPosts.length, pages: pageCount, missing };
    context.onMetadata?.({
        // replies/updated: the thread's state when exported, so later checks can tell it changed.
        title, author, id: threadId, source, date: postedAt, downloaded: downloadedAt, replies, updated: updatedAt,
        commentsExported: exported, commentsMissing: missingTotal, commentsPages: pageCount, report,
    });
    return result;
}

/** Prefixes every line so a reply renders inside a Markdown blockquote. */
function quote(markdown: string): string {
    return markdown.split('\n').map(line => line ? `> ${line}` : '>').join('\n');
}

interface ReplyContext {
    api: JsonRecord;
    postFields: JsonRecord;
    responseConfig: JsonRecord;
    options: import('../types').FetchOptions;
    fetcher: HttpFetcher;
    threadId: string;
    signal?: AbortSignal;
    progress?: (message: string) => void;
    /** Set after a login refusal so the rest of the export doesn't ask again. */
    denied?: string;
}

/**
 * Nested replies of one post. The comments page carries a preview of the first few
 * (`fields.post.children`) and the total (`fields.post.children_count`); the rest come
 * from `api.nested_endpoint`, which may need a logged-in session. Anything not
 * obtained is reported as missing (rendered visibly), never dropped silently, and
 * never fails the whole export. Cancellation still propagates.
 */
async function collectReplies(post: JsonRecord, context: ReplyContext): Promise<{ replies: JsonRecord[]; missing: number; reason?: string }> {
    const { api, postFields } = context;
    const childPath = typeof postFields.children === 'string' ? postFields.children : undefined;
    if (!childPath) return { replies: [], missing: 0 };
    const preview = readPath(post, childPath);
    const replies = Array.isArray(preview) ? preview.filter(isRecord) : [];
    const counted = typeof postFields.children_count === 'string' ? readPath(post, postFields.children_count) : undefined;
    const total = typeof counted === 'number' && Number.isFinite(counted) ? counted : replies.length;
    let reason = total > replies.length ? context.denied : undefined;
    const postId = field(post, 'id', postFields);
    if (!reason && total > replies.length && typeof api.nested_endpoint === 'string' && (typeof postId === 'string' || typeof postId === 'number')) {
        try {
            const seen = new Set(replies.map(reply => String(field(reply, 'id', postFields))));
            const pageSize = typeof api.page_size === 'number' ? api.page_size : 20;
            const maxPages = typeof api.max_pages === 'number' ? api.max_pages : 100;
            const postsPath = typeof context.responseConfig.nested_posts_field === 'string' ? context.responseConfig.nested_posts_field : textField(context.responseConfig.posts_field, 'api.response.posts_field');
            for (let page = 1; page <= maxPages && seen.size < total; page++) {
                context.progress?.(`Fetching replies to post ${postId}`);
                const url = interpolate(api.nested_endpoint, { post_id: String(postId), thread_id: context.threadId, page_size: pageSize, page });
                const response = await request(context.fetcher, url, context.options, { stage: 'replies', page });
                if (response.status === 401 || response.status === 403) throw new ConversionError('ACCESS_DENIED', 'login required', { stage: 'replies', status: response.status });
                if (!response.ok) throw new ConversionError('HTTP_ERROR', `HTTP ${response.status}`, { stage: 'replies', status: response.status });
                const pageData = parseJson(response.text, context.responseConfig, 'replies');
                const items = readPath(pageData, postsPath);
                if (!Array.isArray(items)) throw new ConversionError('INVALID_RESPONSE', `Expected array at ${postsPath}`);
                let added = 0;
                for (const item of items.filter(isRecord)) {
                    const key = String(field(item, 'id', postFields));
                    if (!seen.has(key)) { seen.add(key); replies.push(item); added++; }
                }
                if (items.length < pageSize || added === 0) break;
            }
        } catch (error) {
            assertNotAborted(context.signal);
            if (stopsBatch(error) || (error instanceof ConversionError && error.code === 'ABORTED')) throw error;
            reason = error instanceof Error ? error.message : String(error);
            if (error instanceof ConversionError && error.code === 'ACCESS_DENIED') context.denied = reason;
        }
    }
    replies.sort((a, b) => Number(field(a, 'posted_at', postFields)) - Number(field(b, 'posted_at', postFields)));
    return { replies, missing: Math.max(0, total - replies.length), reason };
}

export { fetchForumApiContent as fetch1Point3AcresContent };
