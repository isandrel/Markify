/**
 * Discuz! X forums (Hostloc, 恩山, 卡饭, …): every page of a thread, read from
 * the thread's own HTML, which every Discuz! site serves (its mobile JSON API
 * is often switched off). The page layout is Discuz!'s standard one: post blocks
 * `#post_{pid}`, bodies `td.t_f#postmessage_{pid}`, floors, "发表于" times and
 * "共 N 页". Endpoints, time zone, templates and limits belong to the profile.
 */
import type { ApiConversionContext, HttpFetcher, SiteMetadata, ThreadState } from '../types';
import { interpolate } from '../config';
import { ConversionError, assertNotAborted } from '../errors';
import { bodyToMarkdown, renderTemplate } from '../markdown';
import {
    COMMENT, attributes, escapeHtml, findTag, findTags, hasClass, innerHtml, openTag, plainText, rewriteHtml, scanHtml, textContent, within,
    type HtmlAttributes, type HtmlRange, type HtmlSource, type HtmlTag,
} from '../utils/html';
import { record, isRecord, textField, requestOptions, request, requireOk, pageDelay, type JsonRecord } from './protocol';

const DEFAULT_COMMENT = '**#{index} {author}** · *{date}*\n\n{content}\n';
const DEFAULT_HEADER = '{delimiter}\n\n## Replies ({count})\n';

/** One post as the page shows it. */
export interface DiscuzPost { pid: string; floor: number; author: string; date: string; html: string }
export interface DiscuzPage {
    title?: string;
    /** The board the thread is in (breadcrumb). */
    forum?: string;
    tags: string[];
    views?: number;
    replies?: number;
    pages: number;
    posts: DiscuzPost[];
}

/**
 * "2026-10-15 12:58" or "2022-5-5 21:44:42", in the forum's time zone, to ISO.
 * Anything else ("昨天 12:58", "3 天前") is kept as the site showed it.
 */
export function parseForumDate(text: string, utcOffset = '+08:00'): string {
    const match = /(\d{4})-(\d{1,2})-(\d{1,2})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(text);
    if (!match) return text.trim();
    const [, y, mo, d, h = '0', mi = '0', s = '0'] = match;
    const pad = (value: string) => value.padStart(2, '0');
    const time = Date.parse(`${y}-${pad(mo)}-${pad(d)}T${pad(h)}:${pad(mi)}:${pad(s)}${utcOffset}`);
    return Number.isFinite(time) ? new Date(time).toISOString() : text.trim();
}

const HIDDEN = /^display:\s*none;?$/i;
/** Anti-copy filler, and download/zoom pop-ups beside attachments: in the page, never shown as text. */
const isNoise = (name: string, values: HtmlAttributes): boolean =>
    name === COMMENT || name === 'script' || name === 'style'
    || (name === 'font' && values.class === 'jammer')
    || ((name === 'span' || name === 'div') && HIDDEN.test((values.style ?? '').trim()))
    || (name === 'div' && hasClass(values, 'tip_4'));

/** `[code]` as the page shows it: one <li> per line, and a "copy" link beside them. */
function codeBlock(html: HtmlSource, block: HtmlTag): string | undefined {
    const list = findTag(html, 'ol', undefined, within(block));
    if (!list) return undefined;
    const items = [...findTags(html, 'li', undefined, within(list))];
    const end = list.close?.start ?? block.close?.start;
    const lines = items.map((item, index) => textContent(html.source.slice(item.end, items[index + 1]?.start ?? end)).trimEnd());
    return `<pre><code>${escapeHtml(lines.join('\n'))}</code></pre>`;
}

/** Post bodies use lazy images, code blocks, anti-copy noise and hidden pop-ups; make them plain HTML. */
function cleanBody(body: string, pageUrl: string): string {
    const absolute = (url: string) => {
        if (/^(?:[a-z]+:|#)/i.test(url)) return url;
        try { return new URL(url, pageUrl).href; } catch { return url; }
    };
    return rewriteHtml(body, (tag, html) => {
        if (tag.name === 'ignore_js_op') return { tag: '' };
        const values = attributes(tag);
        if (isNoise(tag.name, values)) return { element: '' };
        if (tag.name === 'div' && hasClass(values, 'blockcode')) {
            const code = codeBlock(html, tag);
            return code === undefined ? undefined : { element: code };
        }
        const changed = { ...values };
        if (tag.name === 'img') {
            // Smilies would become noise images.
            if (values.smilieid) return { tag: '' };
            // Lazy images: the real file is in zoomfile/file; src is a placeholder.
            const real = values.zoomfile || values.file;
            if (real) changed.src = real;
        }
        // Site-relative links and images, against the page they came from.
        for (const name of ['href', 'src']) if (changed[name]) changed[name] = absolute(changed[name]);
        return changed.href === values.href && changed.src === values.src ? undefined : { tag: openTag(tag.name, changed) };
    });
}

const byId = (id: string) => (values: HtmlAttributes) => values.id === id;
const POST_ID = /^post_(\d+)$/;

/** One thread page. Throws the forum's own message when it shows one instead (no permission, rate limit, deleted). */
export function parseDiscuzPage(source: string, pageUrl: string, utcOffset?: string): DiscuzPage {
    const html = scanHtml(source);
    const inner = (tag: HtmlTag | undefined) => innerHtml(html, tag);
    const notice = findTag(html, 'div', byId('messagetext'));
    if (notice && !findTag(html, undefined, byId('postlist'))) {
        const message = plainText(inner(findTag(html, 'p', undefined, within(notice))) ?? inner(notice) ?? '') || 'The forum refused the page';
        throw new ConversionError('ACCESS_DENIED', message, { stage: 'thread' });
    }
    // A post runs to the next one: templates and signatures leave divs unclosed, so their nesting can't be trusted.
    const starts = [...findTags(html, 'div', values => POST_ID.test(values.id ?? ''))];
    const listEnd = starts.length ? findTag(html, undefined, byId('postlistreply'), { after: starts[starts.length - 1] }) : undefined;
    const posts = starts.map((start, index): DiscuzPost => {
        const pid = POST_ID.exec(attributes(start).id)![1];
        const range: HtmlRange = { after: start, before: starts[index + 1] ?? listEnd };
        const find = (name: string | undefined, where?: (values: HtmlAttributes) => boolean, after = start) => findTag(html, name, where, { ...range, after });
        // A post hidden by a moderator, or behind a reading permission, shows a notice instead.
        const message = find('td', byId(`postmessage_${pid}`)) ?? find('div', values => hasClass(values, 'locked'));
        // Attachments listed under the post body.
        const attachments = find('div', values => hasClass(values, 'pattl'));
        const number = find(undefined, byId(`postnum${pid}`));
        const floor = Number(plainText(inner(number && find('em', undefined, number)) ?? '') || NaN);
        const avatar = find(undefined, values => /^favatar\d+$/.test(values.id ?? ''));
        const author = avatar && find('div', values => hasClass(values, 'authi'), avatar);
        const posted = find('em', byId(`authorposton${pid}`));
        const stamp = posted && findTag(html, 'span', values => Boolean(values.title), within(posted));
        const date = stamp ? attributes(stamp).title : plainText(inner(posted) ?? '').replace(/^发表于\s*/, '');
        return {
            pid, floor: Number.isInteger(floor) && floor > 0 ? floor : 0,
            author: plainText(inner(author) ?? ''),
            date: parseForumDate(date, utcOffset),
            html: cleanBody((inner(message) ?? '') + (inner(attachments) ?? ''), pageUrl),
        };
    });
    const inside = (tag: HtmlTag | undefined, name: string, where?: (values: HtmlAttributes) => boolean) => (tag ? [...findTags(html, name, where, within(tag))] : []);
    const boards = inside(findTag(html, 'div', byId('pt')), 'a', values => /forum-\d+-\d+\.html|mod=forumdisplay/.test(values.href ?? ''));
    // "查看:" and its number are two spans side by side.
    const spans = [...findTags(html, 'span')];
    const count = (label: string) => {
        const beside = spans.filter((_, index) => index > 0 && [label, `${label}:`].includes(inner(spans[index - 1])?.trim() ?? ''));
        return beside.map(span => parseInt(inner(span) ?? '', 10)).find(Number.isInteger);
    };
    const pageCount = Number(/title="共\s*(\d+)\s*页"/.exec(source)?.[1] ?? 1);
    return {
        title: plainText(inner(findTag(html, 'span', byId('thread_subject'))) ?? '') || undefined,
        forum: boards.length ? plainText(inner(boards[boards.length - 1]) ?? '') : undefined,
        tags: [...new Set(inside(findTag(html, 'div', values => hasClass(values, 'ptg')), 'a').map(tag => plainText(inner(tag) ?? '')).filter(Boolean))],
        views: count('查看'),
        replies: count('回复'),
        pages: Number.isInteger(pageCount) && pageCount > 0 ? pageCount : 1,
        posts,
    };
}

function profileOf(config: JsonRecord) {
    const api = record(config.api, 'api');
    const metadata = isRecord(config.metadata) ? config.metadata : {};
    return {
        api,
        endpoint: textField(api.html_endpoint, 'api.html_endpoint'),
        base: String(record(config.site, 'site').base_url),
        offset: typeof metadata.utc_offset === 'string' ? metadata.utc_offset : '+08:00',
        tags: Array.isArray(metadata.tags) ? metadata.tags.filter((tag): tag is string => typeof tag === 'string') : [],
    };
}

async function loadPage(threadId: string, page: number, fetcher: HttpFetcher, config: JsonRecord, context: ApiConversionContext): Promise<DiscuzPage> {
    const { endpoint, base, offset } = profileOf(config);
    const url = interpolate(endpoint, { base_url: base, thread_id: threadId, topic_id: threadId, page });
    const options = requestOptions(config, context);
    const response = await request(fetcher, url, { ...options, headers: { Accept: 'text/html' } }, { stage: 'thread', page });
    requireOk(response, 'thread');
    return parseDiscuzPage(response.text, url, offset);
}

/** The reply count from the first page; Discuz! shows no thread-wide last-reply time there. */
export async function fetchDiscuzThreadState(threadId: string, fetcher: HttpFetcher, config: JsonRecord, context: ApiConversionContext = {}): Promise<ThreadState> {
    const first = await loadPage(threadId, 1, fetcher, config, context);
    return { replies: first.replies };
}

export async function fetchDiscuzContent(threadId: string, fetcher: HttpFetcher, config: JsonRecord, context: ApiConversionContext = {}): Promise<string> {
    const { api, tags } = profileOf(config);
    const delimiter = typeof config.delimiter === 'string' ? config.delimiter : '---';
    const template = (key: string, fallback: string) => (isRecord(config[key]) && typeof config[key].template === 'string' ? config[key].template : fallback);
    const maxPages = typeof api.max_pages === 'number' ? api.max_pages : 100;

    context.onProgress?.('Fetching thread page 1');
    const first = await loadPage(threadId, 1, fetcher, config, context);
    if (!first.posts.length) throw new ConversionError('INCOMPLETE_CONTENT', 'No posts found on the thread page, the site may show a check or login page instead', { stage: 'thread', page: 1 });
    if (first.pages > maxPages) throw new ConversionError('PAGE_LIMIT', `Thread has ${first.pages} pages; the limit is ${maxPages}`, { stage: 'thread', page: maxPages });
    const posts = new Map(first.posts.map(post => [post.pid, post]));
    // Every page or none: a missing page would look like a complete thread.
    for (let page = 2; page <= first.pages; page++) {
        await pageDelay(api, context.signal);
        assertNotAborted(context.signal);
        context.onProgress?.(`Fetching thread page ${page} of ${first.pages}`);
        for (const post of (await loadPage(threadId, page, fetcher, config, context)).posts) posts.set(post.pid, post);
    }
    // Floors from the page; a template without them falls back to page order.
    const ordered = [...posts.values()].map((post, index) => ({ ...post, floor: post.floor || index + 1 })).sort((a, b) => a.floor - b.floor);
    const [opening, ...replies] = ordered;

    const parts = [bodyToMarkdown(opening.html, 'html').trim()];
    if (replies.length) {
        parts.push(renderTemplate(template('comments_header', DEFAULT_HEADER), { count: replies.length, delimiter }).trim());
        for (const reply of replies) parts.push(renderTemplate(template('comment', DEFAULT_COMMENT), {
            index: reply.floor, author: reply.author, date: reply.date, content: bodyToMarkdown(reply.html, 'html').trim(), delimiter,
        }).trim());
    }
    // <br> leaves hard-break spaces at the end of paragraphs, where they mean nothing.
    const markdown = parts.map(part => part.replace(/^[ \t]+$/gm, '').replace(/[ \t]+(?=\n\n|\n?$)/g, '').replace(/\n{3,}/g, '\n\n').trim()).filter(Boolean).join('\n\n');

    const metadata: Partial<SiteMetadata> = {
        tags: [...new Set([...tags, ...(first.forum ? [first.forum] : []), ...first.tags])],
    };
    if (first.title) metadata.title = first.title;
    if (opening.author) metadata.author = opening.author;
    if (opening.date) metadata.date = opening.date;
    if (typeof first.views === 'number') metadata.views = first.views;
    metadata.replies = first.replies ?? replies.length;
    const last = ordered[ordered.length - 1];
    if (/^\d{4}-\d{2}-\d{2}T/.test(last.date)) metadata.updated = last.date;
    context.onMetadata?.(metadata);
    return `${markdown}\n`;
}
