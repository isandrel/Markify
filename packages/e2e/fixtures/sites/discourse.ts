/**
 * Discourse stand-in shared by every Discourse forum (US Card Forum, LINUX DO, …):
 * topic pages titled "Topic - Category - Site" with the clean title in
 * #topic-title, `/raw/{id}?page=N` Markdown pages ending in an empty page,
 * topic lists (latest/new/top, categories, tags) and full-page search.
 * A new Discourse site is one `discourseSite({...})` call.
 */
import { html, json, page, text, type FakeResponse, type FakeSite } from '../types';

export interface DiscourseTopic {
    title: string;
    category: string;
    /** Raw Markdown pages; an empty body follows the last one. */
    pages: string[];
    /** Posts the site lists for the topic (post_stream); defaults to those in `pages`. */
    listed?: number;
    /** HTTP status of /raw/ (403 restricted category, 404 deleted, 429 rate limited). */
    status?: number;
    /** Topic tags and starter in /t/{id}.json. */
    tags?: string[];
    author?: string;
    /** Last post time (listing rows and last_posted_at); defaults to 2026-02-02. */
    updated?: string;
    /** Creation time in the topic list; defaults to long ago. */
    created?: string;
}

export interface DiscourseSpec {
    origin: string;
    siteTitle: string;
    topics: Record<string, DiscourseTopic>;
    /** Category path (as in /c/<path>), its heading, and topics. */
    category: { path: string; name: string; ids: string[] };
    tag: { name: string; ids: string[] };
    latest: string[];
    search: { query: string; ids: string[] };
    /** A topic using Discourse-only syntax, and what its export must contain. */
    rich?: { id: string; expect: string[] };
    /** A topic that lists more posts than its raw pages hold, and how many more. */
    gap?: { id: string; missing: number };
}

/** The signed-in reader, and what they answered: twice in the first topic of the latest list, once in the second. */
export const DISCOURSE_READER = 'reader_one';
export function discourseReplies(spec: DiscourseSpec) {
    const [several, single] = spec.latest;
    return [
        { topic: several, number: 27, excerpt: 'It worked on the <b>second</b> try, thanks &amp; good luck&hellip;', text: 'It worked on the second try, thanks & good luck…', date: '2026-02-03T18:30:00.000Z' },
        { topic: single, number: 4, excerpt: 'Same question here.', text: 'Same question here.', date: '2026-02-02T09:00:00.000Z' },
        { topic: several, number: 12, excerpt: '<img src="/images/emoji/twitter/+1.png" alt=":+1:"> Following.', text: 'Following.', date: '2026-02-01T08:15:00.000Z' },
    ];
}

export const DEFAULT_UPDATED = '2026-02-02T00:00:00.000Z';
/** Posts in the raw pages. Their numbers can skip some, as on a real forum where posts were deleted. */
const postsIn = (topic: DiscourseTopic) => topic.pages.join('\n').match(/^\S+ \| [^|]+ \| #\d+$/gm)?.length ?? 0;
const slug = (title: string) => title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'topic';
const escape = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/** Current Discourse topic-list row markup. */
export function discourseRows(spec: DiscourseSpec, ids: string[]): string {
    return ids.map(id => {
        const topic = spec.topics[id];
        return `<tr data-topic-id="${id}" class="topic-list-item category-${slug(topic.category)}">`
            + `<td class="main-link topic-list-data"><span class="link-top-line">`
            + `<a href="/t/${slug(topic.title)}/${id}" class="title raw-link raw-topic-link" data-topic-id="${id}">${escape(topic.title)}</a>`
            + `</span><div class="link-bottom-line"><span class="badge-category__name">${escape(topic.category)}</span></div></td>`
            + `<td class="posters topic-list-data"><a href="/u/x" data-user-card="${topic.author ?? (topic.pages[0]?.split(' ')[0] || 'someone')}"></a><a href="/u/y" class="latest" data-user-card="last_one"></a></td>`
            + `<td class="num posts-map posts topic-list-data"><button class="btn-link posts-map badge-posts"><span class="number">${topic.pages.length * 20}</span></button></td>`
            + `<td class="num activity topic-list-data age"><a class="post-activity" href="/t/${slug(topic.title)}/${id}/last">`
            + `<span class="relative-date" data-time="${Date.parse(topic.updated ?? DEFAULT_UPDATED)}">1d</span></a></td></tr>`;
    }).join('');
}

function list(spec: DiscourseSpec, title: string, heading: string, ids: string[]): FakeResponse {
    // Sidebar copies of topics must never get checkboxes.
    const sidebar = `<aside class="sidebar"><table><tbody>${discourseRows(spec, ids.slice(0, 1))}</tbody></table></aside>`;
    return page(html(`${title} - ${spec.siteTitle}`, `${sidebar}<div id="main-outlet">${heading}`
        + `<table class="topic-list"><tbody class="topic-list-body">${discourseRows(spec, ids)}</tbody></table></div>`));
}

export function discourseSite(spec: DiscourseSpec): FakeSite {
    const respond = (url: URL): FakeResponse => {
        if (url.pathname === '/session/current.json') return json({ current_user: { id: 7, username: DISCOURSE_READER, name: '' } });
        if (url.pathname === '/user_actions.json') {
            // Only the reader's replies (filter 5) are asked for, 30 at a time.
            if (url.searchParams.get('username') !== DISCOURSE_READER || url.searchParams.get('filter') !== '5') return json({ errors: ['bad request'] }, 400);
            const actions = discourseReplies(spec).map((reply, index) => ({
                action_type: 5, topic_id: Number(reply.topic), post_id: 9000 - index, post_number: reply.number, title: spec.topics[reply.topic].title,
                excerpt: reply.excerpt, created_at: reply.date, username: DISCOURSE_READER, acting_username: DISCOURSE_READER, deleted: false, hidden: false,
            }));
            const offset = Number(url.searchParams.get('offset'));
            return json({ user_actions: actions.slice(offset, offset + Number(url.searchParams.get('limit'))) });
        }
        // With a post number, that post alone; the first one opens the first page.
        const raw = url.pathname.match(/^\/raw\/(\d+)(?:\/1)?$/);
        if (raw) {
            const topic = spec.topics[raw[1]];
            if (!topic) return text('not found', 404);
            if (topic.status) return text(topic.status === 429 ? 'You have performed this action too many times.' : 'error', topic.status);
            return text(topic.pages[Number(url.searchParams.get('page') ?? '1') - 1] ?? '');
        }
        const topicJson = url.pathname.match(/^\/t\/(\d+)\.json$/);
        if (topicJson) {
            const topic = spec.topics[topicJson[1]];
            if (!topic) return json({ errors: ['not found'] }, 404);
            if (topic.status) return json({ errors: ['denied'] }, topic.status);
            return json({
                id: Number(topicJson[1]), title: topic.title, created_at: '2026-02-01T08:00:00.000Z', views: 321,
                last_posted_at: topic.updated ?? DEFAULT_UPDATED,
                posts_count: topic.pages.length * 20, like_count: 12,
                // The ids of every post this reader can see; deleted ones are not among them.
                post_stream: { posts: [], stream: Array.from({ length: topic.listed ?? postsIn(topic) }, (_, index) => 9000 + index) },
                // Current Discourse sends tag objects; older versions send names.
                tags: (topic.tags ?? []).map((name, index) => (index % 2 ? name : { id: index + 1, name, slug: name })),
                details: { created_by: { username: topic.author ?? 'starter' } },
            });
        }
        const thread = url.pathname.match(/^\/t\/(?:[^/]+\/)?(\d+)(?:\/\d+)?\/?$/);
        if (thread && spec.topics[thread[1]]) {
            const topic = spec.topics[thread[1]];
            return page(html(`${topic.title} - ${topic.category} - ${spec.siteTitle}`, `<div id="main-outlet"><div id="topic-title">`
                + `<h1 data-topic-id="${thread[1]}"><a href="/t/${slug(topic.title)}/${thread[1]}" class="fancy-title">${escape(topic.title)}</a></h1>`
                + `<div class="topic-category"><span class="badge-category__name">${escape(topic.category)}</span></div></div>`
                + `<div class="post-stream"><article class="topic-post"><div class="cooked"><p>${escape(topic.title)} body</p></div></article></div></div>`));
        }
        if (url.pathname === `/c/${spec.category.path}`) return list(spec, spec.category.name, `<h1>${escape(spec.category.name)}</h1>`, spec.category.ids);
        if (url.pathname === `/tag/${spec.tag.name}`) return list(spec, `Topics tagged ${spec.tag.name}`, `<h1>${escape(spec.tag.name)}</h1>`, spec.tag.ids);
        if (url.pathname === '/latest.json') {
            return json({ topic_list: { topics: spec.latest.map(id => ({
                id: Number(id), title: spec.topics[id].title, slug: slug(spec.topics[id].title), posts_count: spec.topics[id].pages.length * 20,
                created_at: spec.topics[id].created ?? '2026-02-01T08:00:00.000Z', views: 321, like_count: 12,
                pinned: false, closed: false, archived: false,
                tags: spec.tag.ids.includes(id) ? [spec.tag.name] : [],
                last_posted_at: spec.topics[id].updated ?? DEFAULT_UPDATED,
            })) } });
        }
        if (url.pathname === '/categories.json') {
            const [categorySlug, categoryId] = spec.category.path.split('/');
            return json({ category_list: { categories: [{ id: Number(categoryId), slug: categorySlug, name: spec.category.name }] } });
        }
        // Discourse redirects short upload URLs to the file; the stand-in serves it directly.
        if (url.pathname.startsWith('/uploads/short-url/')) return { status: 200, body: 'image', contentType: 'image/png' };
        if (/^\/(latest|new|top|hot)\/?$/.test(url.pathname)) return list(spec, 'Latest topics', '', spec.latest);
        if (url.pathname === '/search') {
            const results = spec.search.ids.map(id => `<div class="fps-result"><div class="topic"><a class="search-link" href="/t/${slug(spec.topics[id].title)}/${id}">`
                + `<span class="topic-title">${escape(spec.topics[id].title)}</span></a></div></div>`).join('');
            return page(html(`Search results for ${url.searchParams.get('q')} - ${spec.siteTitle}`, `<div id="main-outlet"><h1>Search results</h1><div class="search-results">${results}</div></div>`));
        }
        if (url.pathname === '/' || url.pathname === '/categories') return page(html(spec.siteTitle, '<div id="main-outlet"><table class="category-list"></table></div>'));
        return page(html('Not found', '<h1>404</h1>'), 404);
    };
    return { origins: [spec.origin], respond };
}
