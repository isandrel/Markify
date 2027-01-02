/** Discourse raw Markdown protocol; endpoints and limits belong to the profile. */
import type { SiteAdapter } from './base';
import type { ApiConversionContext, ExportReport, HttpFetcher } from '../types';
import { getAdapterConfig, interpolate } from '../config';
import { classifyRoute } from './routes';
import { pageTitle } from './title';
import { ConversionError, assertNotAborted, stopsBatch } from '../errors';
import { gapNotes } from '../report';
import { record, isRecord, readPath, blockTemplate, textField, numberField, requestOptions, request, requireOk, pageDelay, fetchHttpFetcher, type JsonRecord } from './protocol';
import { discourseToMarkdown } from './discourse-markdown';
import type { SiteMetadata, ThreadState } from '../types';

/** Compatibility export. Matching is compiled from the current profile. */
export const usCardForumAdapter: SiteAdapter = {
    name: 'US Card Forum',
    get urlPatterns() { return getAdapterConfig('uscardforum')?.activation.matches ?? []; },
    matchesUrl(url) {
        const config = getAdapterConfig('uscardforum');
        return !!config && classifyRoute(url, config)?.kind === 'thread';
    },
    hasApi: true,
    extractMetadata(doc, url) {
        const config = getAdapterConfig('uscardforum');
        return { title: config ? pageTitle(doc, config) : doc.title, url, tags: config?.metadata?.tags };
    },
    async fetchViaApi(url, fetcher, override, context) {
        const config = override ?? getAdapterConfig('uscardforum');
        if (!config) throw new ConversionError('CONFIG_INVALID', 'Missing Discourse profile');
        const route = classifyRoute(url, config as import('../config').AdapterConfig);
        if (route?.kind !== 'thread' || !route.id) throw new ConversionError('UNSUPPORTED_ROUTE', 'Expected a thread route');
        return fetchDiscourseRawContent(route.id, fetcher, config, context);
    },
};

/** What the topic JSON says: metadata, and how many posts the site lists for this reader. */
interface TopicDetails { metadata: Partial<SiteMetadata>; listed?: number }

/**
 * Title, author, date, topic tags and counts from the topic JSON (`api.json_endpoint`).
 * Best effort: the raw pages are the export, so a failure here costs only metadata
 * and the check that every post came.
 */
async function topicDetails(topicId: string, fetcher: HttpFetcher, config: Record<string, unknown>, options: ReturnType<typeof requestOptions>): Promise<TopicDetails> {
    const api = record(config.api, 'api');
    const site = record(config.site, 'site');
    if (typeof api.json_endpoint !== 'string') return { metadata: {} };
    try {
        const url = interpolate(api.json_endpoint, { base_url: String(site.base_url), topic_id: topicId });
        const response = await request(fetcher, url, { ...options, headers: { ...options.headers, Accept: 'application/json' } }, { stage: 'topic-json' });
        if (!response.ok) return { metadata: {} };
        const topic = JSON.parse(response.text) as JsonRecord;
        const metadata: Partial<SiteMetadata> = {};
        if (typeof topic.title === 'string' && topic.title.trim()) metadata.title = topic.title;
        const creator = isRecord(topic.details) && isRecord(topic.details.created_by) ? topic.details.created_by.username : undefined;
        if (typeof creator === 'string') metadata.author = creator;
        if (typeof topic.created_at === 'string') metadata.date = topic.created_at;
        // Newer Discourse versions send tags as objects.
        const tags = Array.isArray(topic.tags) ? topic.tags.map(tag => (isRecord(tag) ? tag.name : tag)).filter((tag): tag is string => typeof tag === 'string' && !!tag) : [];
        const profileTags = isRecord(config.metadata) && Array.isArray(config.metadata.tags) ? config.metadata.tags.filter((tag): tag is string => typeof tag === 'string') : [];
        // Always the site's tags, then the topic's: callers without a page (CLI, MCP) have no other source.
        if (tags.length || profileTags.length) metadata.tags = [...new Set([...profileTags, ...tags])];
        if (typeof topic.views === 'number') metadata.views = topic.views;
        if (typeof topic.posts_count === 'number') metadata.replies = Math.max(0, topic.posts_count - 1);
        if (typeof topic.like_count === 'number') metadata.likes = topic.like_count;
        if (typeof topic.last_posted_at === 'string') metadata.updated = topic.last_posted_at;
        // Ids of every post this reader can see. Deleted posts are not in it, so numbers they leave free
        // are no gap; `posts_count` is no measure, as it leaves out notices such as "closed the topic".
        const stream = readPath(topic, 'post_stream.stream');
        return { metadata, listed: Array.isArray(stream) ? stream.length : undefined };
    } catch (error) {
        if ((error as { name?: string })?.name === 'AbortError' || (error as { code?: string })?.code === 'ABORTED' || stopsBatch(error)) throw error;
        return { metadata: {} };
    }
}

/**
 * Compares the posts in the raw pages with those the site lists. Undefined when that cannot
 * be told: no list, or no line that `snapshot.post_pattern` takes for the start of a post.
 */
function postsReport(pages: readonly string[], listed: number | undefined, config: Record<string, unknown>): ExportReport | undefined {
    const pattern = readPath(config, 'snapshot.post_pattern');
    if (listed === undefined || typeof pattern !== 'string') return undefined;
    // By number, so that a header pasted into another post does not count twice.
    const posts = new Set(pages.flatMap(text => [...text.matchAll(new RegExp(pattern, 'gm'))].map(match => match[1]))).size;
    if (!posts) return undefined;
    const missing = listed > posts ? [{ part: 'posts', count: listed - posts, reason: 'the site lists them but did not send their text' }] : [];
    return { complete: !missing.length, posts: posts - 1, replies: 0, pages: pages.length, missing };
}

/** The topic's reply count and last post time, from the topic JSON alone. */
export async function fetchDiscourseThreadState(topicId: string, fetcher: HttpFetcher, config: Record<string, unknown>, context: ApiConversionContext = {}): Promise<ThreadState> {
    const api = record(config.api, 'api');
    const site = record(config.site, 'site');
    const options = requestOptions(config, context);
    const url = interpolate(textField(api.json_endpoint, 'api.json_endpoint'), { base_url: String(site.base_url), topic_id: topicId });
    const response = await request(fetcher, url, { ...options, headers: { ...options.headers, Accept: 'application/json' } }, { stage: 'topic-json' });
    requireOk(response, 'topic');
    let topic: unknown;
    try { topic = JSON.parse(response.text); } catch { throw new ConversionError('INVALID_RESPONSE', 'Topic JSON is not valid JSON', { stage: 'topic-json' }); }
    if (!isRecord(topic)) throw new ConversionError('INVALID_RESPONSE', 'Topic JSON is not an object', { stage: 'topic-json' });
    return {
        replies: typeof topic.posts_count === 'number' ? Math.max(0, topic.posts_count - 1) : undefined,
        updated: typeof topic.last_posted_at === 'string' ? topic.last_posted_at : undefined,
    };
}

/**
 * Discourse PostsController#markdown_for_topic returns an empty successful body
 * when the requested page has no visible posts. An HTTP failure is not that signal.
 */
export async function fetchDiscourseRawContent(
    topicId: string,
    fetcher: HttpFetcher | undefined,
    config: Record<string, unknown>,
    context: ApiConversionContext = {},
): Promise<string> {
    const api = record(config.api, 'api');
    const site = record(config.site, 'site');
    const rawEndpoint = textField(api.raw_endpoint, 'api.raw_endpoint');
    const maxPages = numberField(api.max_pages, 'api.max_pages');
    const options = requestOptions(config, context);
    const separator = typeof config.page_separator === 'string' ? config.page_separator : '\n\n---\n\n';
    const pages: string[] = [];
    const seen = new Set<string>();
    const baseUrl = String(site.base_url);
    let listed: number | undefined;
    if (context.onMetadata) {
        context.onProgress?.('Fetching topic details');
        const details = await topicDetails(topicId, fetcher ?? fetchHttpFetcher, config, options);
        listed = details.listed;
        if (Object.keys(details.metadata).length) context.onMetadata(details.metadata);
    }
    for (let page = 1; page <= maxPages; page++) {
        assertNotAborted(context.signal);
        context.onProgress?.(`Fetching topic page ${page}`);
        const url = interpolate(rawEndpoint, { base_url: baseUrl, topic_id: topicId, page });
        const response = await request(fetcher ?? fetchHttpFetcher, url, options, { stage: 'topic', page });
        requireOk(response, 'topic');
        if (!response.text.trim()) {
            if (!pages.length) throw new ConversionError('INCOMPLETE_CONTENT', 'Topic response contains no content', { stage: 'topic', page });
            const report = postsReport(pages, listed, config);
            if (report) context.onMetadata?.({ report });
            const notes = gapNotes(report?.missing ?? [], blockTemplate(config, 'not_included'));
            return (notes && `${notes}\n\n`) + pages.map(text => discourseToMarkdown(text, baseUrl)).join(separator);
        }
        if (seen.has(response.text)) throw new ConversionError('REPEATED_PAGE', 'Topic pagination returned a repeated page', { stage: 'topic', page });
        seen.add(response.text);
        pages.push(response.text);
        if (page < maxPages) await pageDelay(api, context.signal);
    }
    throw new ConversionError('PAGE_LIMIT', 'Topic page limit reached before an empty terminal page', { stage: 'topic', page: maxPages });
}

export { fetchDiscourseRawContent as fetchUSCardForumContent };
