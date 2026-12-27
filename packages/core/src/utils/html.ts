/**
 * Reads the HTML a site serves where no DOM exists (CLI, MCP, a page fetched by
 * the userscript). One forward scan finds the tags and pairs them, so the time
 * taken grows with the page's length only, whatever the page holds.
 */

export interface HtmlTag {
    /** Lower case; `COMMENT` for a comment. */
    name: string;
    /** The tag as written, `<` to `>`. */
    text: string;
    /** Offsets of the tag itself in the source. */
    start: number;
    end: number;
    /** Position in `HtmlSource.tags`. */
    index: number;
    closing: boolean;
    /** The end tag of this element, when the page has one. */
    close?: HtmlTag;
    /** Without its own end tag: the next one of that name, which is as far as the element can be trusted. */
    stop?: HtmlTag;
}
export interface HtmlSource { source: string; tags: HtmlTag[] }
export type HtmlAttributes = Record<string, string>;

/** What follows these is not markup until their own end tag. */
const RAW_TEXT = new Set(['script', 'style']);
/** The name of a comment among the tags. */
export const COMMENT = '!--';

const ENTITIES: Record<string, string> = { nbsp: ' ', lt: '<', gt: '>', quot: '"', apos: "'", amp: '&', hellip: '…' };

/** One pass, so `&amp;lt;` is the text `&lt;` and not `<`. An unknown entity stays as written. */
export function decodeEntities(text: string): string {
    return text.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (whole, hex: string | undefined, decimal: string | undefined, name: string | undefined) => {
        if (name) return ENTITIES[name.toLowerCase()] ?? whole;
        const code = hex ? parseInt(hex, 16) : Number(decimal);
        return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    });
}

export function escapeHtml(text: string): string {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** Finds every tag and comment. A `<` that opens neither (`a < b`) is text. */
export function scanHtml(source: string): HtmlSource {
    const tags: HtmlTag[] = [];
    const open = new Map<string, HtmlTag[]>();
    const opening = /<(!--|[!?]|\/?[a-z][^\s/>]*)/gi;
    for (let match = opening.exec(source); match; match = opening.exec(source)) {
        const comment = match[1] === COMMENT;
        const until = comment ? source.indexOf('-->', opening.lastIndex) : source.indexOf('>', opening.lastIndex);
        if (until < 0) break;
        const end = until + (comment ? 3 : 1);
        const closing = match[1].startsWith('/');
        const name = match[1].slice(closing ? 1 : 0).toLowerCase();
        const tag: HtmlTag = { name, text: source.slice(match.index, end), start: match.index, end, index: tags.length, closing };
        tags.push(tag);
        opening.lastIndex = end;
        const unclosed = open.get(name);
        if (closing) {
            const opener = unclosed?.pop();
            if (opener) opener.close = tag;
        } else if (unclosed) unclosed.push(tag);
        else open.set(name, [tag]);
        if (!closing && RAW_TEXT.has(name)) {
            const last = new RegExp(`</${name}\\b`, 'gi');
            last.lastIndex = end;
            const found = last.exec(source);
            // Without an end tag the browser shows nothing after it either.
            if (!found) break;
            opening.lastIndex = found.index;
        }
    }
    const next = new Map<string, HtmlTag>();
    for (const tag of [...tags].reverse()) {
        if (tag.closing) next.set(tag.name, tag);
        else if (!tag.close) tag.stop = next.get(tag.name);
    }
    return { source, tags };
}

/** Attribute values by lower-case name, decoded; the first of a repeated name counts, as in a browser. */
export function attributes(tag: HtmlTag): HtmlAttributes {
    const found: HtmlAttributes = {};
    const inside = tag.text.slice(tag.name.length + 1, -1);
    for (const [, name, double, single, bare] of inside.matchAll(/([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'<>]+)))?/g)) {
        const key = name.toLowerCase();
        if (!Object.prototype.hasOwnProperty.call(found, key)) found[key] = decodeEntities(double ?? single ?? bare ?? '');
    }
    return found;
}

export function hasClass(values: HtmlAttributes, name: string): boolean {
    return (values.class ?? '').split(/\s+/).includes(name);
}

/** An opening tag written anew with these attributes. */
export function openTag(name: string, values: HtmlAttributes): string {
    return `<${name}${Object.entries(values).map(([key, value]) => ` ${key}="${escapeHtml(value)}"`).join('')}>`;
}

/** Where to look: after one tag, up to another (or the end of the page). */
export interface HtmlRange { after?: HtmlTag; before?: HtmlTag }
/** The inside of an element. */
export const within = (tag: HtmlTag): HtmlRange => ({ after: tag, before: tag.close });

/** Opening tags in page order. Without a name, any tag. */
export function* findTags(html: HtmlSource, name: string | undefined, where: (values: HtmlAttributes) => boolean = () => true, range: HtmlRange = {}): Generator<HtmlTag> {
    const to = range.before?.index ?? html.tags.length;
    for (let index = (range.after?.index ?? -1) + 1; index < to; index++) {
        const tag = html.tags[index];
        if (!tag.closing && (name ? tag.name === name : tag.name !== COMMENT) && where(attributes(tag))) yield tag;
    }
}

export function findTag(html: HtmlSource, name: string | undefined, where?: (values: HtmlAttributes) => boolean, range?: HtmlRange): HtmlTag | undefined {
    for (const tag of findTags(html, name, where, range)) return tag;
    return undefined;
}

/**
 * What an element holds. Templates and signatures leave elements unclosed: then
 * it runs to the next end tag of that name, or is nothing without one.
 */
export function innerHtml(html: HtmlSource, tag: HtmlTag | undefined): string | undefined {
    const close = tag?.close ?? tag?.stop;
    return tag && close && html.source.slice(tag.end, close.start);
}

/** The text of a fragment as a reader sees it, without scripts, styles and comments; white space as written. */
export function textContent(fragment: string): string {
    const { source, tags } = scanHtml(fragment);
    let text = '';
    let at = 0;
    for (const tag of tags) {
        if (tag.start < at) continue;
        text += source.slice(at, tag.start);
        at = RAW_TEXT.has(tag.name) && !tag.closing ? tag.close?.end ?? source.length : tag.end;
    }
    return decodeEntities(text + source.slice(at));
}

/** `textContent` on one line, for titles and names. */
export const plainText = (fragment: string): string => textContent(fragment).replace(/\s+/g, ' ').trim();

/** What becomes of a tag: `element` replaces it with everything inside, `tag` the opening tag alone. */
export type HtmlChange = { element: string } | { tag: string } | undefined;

/**
 * Rewrites a fragment tag by tag; everything without a change stays exactly as
 * written. An element that is never closed is left alone, so no text is lost.
 */
export function rewriteHtml(fragment: string, change: (tag: HtmlTag, html: HtmlSource) => HtmlChange): string {
    const html = scanHtml(fragment);
    let out = '';
    let at = 0;
    for (const tag of html.tags) {
        if (tag.closing || tag.start < at) continue;
        const made = change(tag, html);
        if (!made) continue;
        const end = 'tag' in made || tag.name === COMMENT ? tag.end : tag.close?.end;
        if (end === undefined) continue;
        out += fragment.slice(at, tag.start) + ('tag' in made ? made.tag : made.element);
        at = end;
    }
    return out + fragment.slice(at);
}
