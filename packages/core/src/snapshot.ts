/**
 * Updates a saved thread with a newer export of the same thread. The newer export
 * wins; what the site no longer has is kept from the saved file and marked, so a
 * snapshot never loses text. Works on the files alone: no request, any engine whose
 * profile has a `[snapshot]` section that says how a post starts.
 */
import type { AdapterConfig } from './config/schema';
import { renderTemplate } from './markdown';

export type SnapshotRules = NonNullable<AdapterConfig['snapshot']>;
/** Notes for kept text (`[snapshot]` of templates.toml). Placeholder: {date}. */
export interface SnapshotTexts { removed: string; earlier: string }

export interface SnapshotChanges {
    /** Posts the saved file did not have. */
    added: string[];
    /** Posts whose text changed. Text that is gone from them is kept under the new text. */
    edited: string[];
    /** Posts found gone from the site now, kept in place with a note. */
    removed: string[];
    /** Posts missing from the newer export while that export itself has gaps: kept, not marked. */
    unconfirmed: string[];
    unchanged: number;
    /** The opening post (or anything before the first reply) changed. */
    openingEdited: boolean;
}

/** One post: its marker line, its text and the unquoted rule that ends it. */
interface Segment { id: string; depth: number; marker: string; lines: string[]; tail: string[] }

// Written into the file so a later update recognizes its own notes; hidden when rendered.
const REMOVED = '<!-- markify:removed -->';
const EARLIER = '<!-- markify:earlier -->';
const EARLIER_END = '<!-- /markify:earlier -->';

const FRONTMATTER = /^---\n[\s\S]*?\n---(?:\n|$)/;
const QUOTE = /^(?:> ?)*/;
const depthOf = (line: string): number => (QUOTE.exec(line)![0].match(/>/g) ?? []).length;
const prefix = (depth: number): string => '> '.repeat(depth);
/** A line without the quote marks that only say how deep its post is nested. */
const bare = (line: string, depth: number): string => {
    let text = line;
    for (let level = 0; level < depth; level++) text = text.replace(/^> ?/, '');
    return text;
};

function parse(markdown: string, marker: RegExp): { opening: Segment; posts: Segment[] } {
    const opening: Segment = { id: '', depth: 0, marker: '', lines: [], tail: [] };
    const posts: Segment[] = [];
    let current = opening;
    for (const line of markdown.split('\n')) {
        const id = marker.exec(line.replace(QUOTE, ''))?.[1];
        if (id === undefined) { current.lines.push(line); continue; }
        current = { id, depth: depthOf(line), marker: line, lines: [], tail: [] };
        posts.push(current);
    }
    for (const segment of [opening, ...posts]) {
        let end = segment.lines.length;
        while (end > 0 && /^(?:-{3,})?\s*$/.test(segment.lines[end - 1])) end--;
        segment.tail = segment.lines.splice(end);
    }
    return { opening, posts };
}

/** Takes the notes and earlier versions this module added out of a post, leaving the post as the site had it. */
function ownNotes(segment: Segment): { text: string[]; removed: string[]; earlier: string[] } {
    const text: string[] = [];
    const removed: string[] = [];
    const earlier: string[] = [];
    let into: string[] | undefined;
    for (const line of segment.lines) {
        const content = bare(line, segment.depth);
        if (content.endsWith(REMOVED)) { removed.push(line); continue; }
        if (content === EARLIER) into = earlier;
        (into ?? text).push(line);
        if (content === EARLIER_END) into = undefined;
    }
    return { text, removed, earlier };
}

/**
 * The newer frontmatter, plus what only the saved one has: fields and list entries
 * (tags) someone added to the note.
 */
function mergeFrontmatter(previous: string, current: string): string {
    if (!previous || !current) return current || previous;
    const fields = (text: string) => new Map(text.replace(/^---\n|---\n?$/g, '').split(/\n(?=\S)/).map(block => block.replace(/\n$/, '')).filter(Boolean).map(block => [block.split(':')[0], block]));
    const merged = fields(current);
    for (const [key, block] of fields(previous)) {
        const now = merged.get(key);
        if (now === undefined) { merged.set(key, block); continue; }
        const entries = (text: string) => text.split('\n').slice(1);
        const extra = entries(now).length ? entries(block).filter(entry => !entries(now).includes(entry)) : [];
        if (extra.length) merged.set(key, [now, ...extra].join('\n'));
    }
    return `---\n${[...merged.values()].join('\n')}\n---\n`;
}

/** Compares without what changes by itself: counts (`volatile`) and the query of an address, which can be a signature. */
const comparable = (line: string): string => line.trim().replace(/(https?:\/\/[^\s)?]+)\?[^\s)]*/g, '$1');

/** Puts `lines` after the text, one blank quoted line apart. */
const append = (segment: Segment, lines: string[]): void => {
    if (lines.length) segment.lines.push(prefix(segment.depth).trimEnd(), ...lines);
};

export function updateSnapshot(
    previous: string, current: string, rules: SnapshotRules, texts: SnapshotTexts, dates: { saved: string; now: string },
): { markdown: string; changes: SnapshotChanges } {
    const marker = new RegExp(rules.post_pattern);
    const volatile = rules.volatile.map(source => new RegExp(source));
    const gap = rules.gap_pattern ? new RegExp(rules.gap_pattern) : undefined;
    const frontmatter = FRONTMATTER.exec(current)?.[0] ?? '';
    const before = parse(previous.replace(FRONTMATTER, ''), marker);
    const after = parse(current.slice(frontmatter.length), marker);
    const changes: SnapshotChanges = { added: [], edited: [], removed: [], unconfirmed: [], unchanged: 0, openingEdited: false };
    const isContent = (line: string) => line !== '' && !volatile.some(pattern => pattern.test(line)) && !gap?.test(line);
    const content = (lines: string[], depth: number) => lines.map(line => bare(line, depth)).filter(line => isContent(line.trim()));

    /** Brings what the saved version of a post had and the new one lacks into the new one. Returns whether the text differs. */
    const reconcile = (old: Segment, now: Segment): boolean => {
        const { text, earlier } = ownNotes(old);
        const oldText = content(text, old.depth);
        const newText = content(now.lines, now.depth);
        const known = new Set(newText.map(comparable));
        const had = new Set(oldText.map(comparable));
        append(now, earlier);
        if (oldText.some(line => !known.has(comparable(line)))) {
            const quoted = text.map(line => bare(line, old.depth)).filter(line => !volatile.some(pattern => pattern.test(line.trim())));
            const start = quoted.findIndex(line => line.trim());
            while (!quoted.at(-1)?.trim()) quoted.pop();
            append(now, [EARLIER, `> [!quote]- ${renderTemplate(texts.earlier, { date: dates.saved })}`, ...quoted.slice(start).map(line => (line ? `> ${line}` : '>')), EARLIER_END]
                .map(line => prefix(now.depth) + line));
            return true;
        }
        return newText.some(line => !had.has(comparable(line)));
    };

    changes.openingEdited = reconcile(before.opening, after.opening);
    const saved = new Map(before.posts.map(post => [post.id, post]));
    for (const post of after.posts) {
        const old = saved.get(post.id);
        if (!old) changes.added.push(post.id);
        else if (reconcile(old, post)) changes.edited.push(post.id);
        else changes.unchanged++;
    }

    const incomplete = !!gap && current.split('\n').some(line => gap.test(line.replace(QUOTE, '').trim()));
    const present = new Set(after.posts.map(post => post.id));
    const result = [...after.posts];
    let position = 0; // where the next kept post goes: after the last saved post seen
    for (const old of before.posts) {
        const index = result.findIndex(post => post.id === old.id);
        if (present.has(old.id)) { position = index + 1; continue; }
        const { removed } = ownNotes(old);
        const kept: Segment = { ...old, lines: [...old.lines] };
        if (removed.length) changes.unchanged++;
        else if (incomplete) changes.unconfirmed.push(old.id);
        else {
            changes.removed.push(old.id);
            kept.lines.unshift(`${prefix(old.depth)}*${renderTemplate(texts.removed, { date: dates.now })}* ${REMOVED}`, prefix(old.depth).trimEnd());
        }
        // Behind the replies of the post it follows.
        while (position < result.length && result[position].depth > old.depth) position++;
        const last = result[position - 1] ?? after.opening;
        if (old.depth > 0 && last.tail.some(line => /^-{3,}\s*$/.test(line))) { kept.tail = last.tail; last.tail = ['']; }
        else if (!kept.tail.length) kept.tail = [''];
        result.splice(position++, 0, kept);
    }

    const write = (segment: Segment) => [...(segment.marker ? [segment.marker] : []), ...segment.lines, ...segment.tail];
    return { markdown: mergeFrontmatter(FRONTMATTER.exec(previous)?.[0] ?? '', frontmatter) + [after.opening, ...result].flatMap(write).join('\n'), changes };
}

/** The thread a saved file came from and when it was saved, from its frontmatter. */
export function snapshotSource(markdown: string): { url?: string; saved?: string } {
    const frontmatter = FRONTMATTER.exec(markdown)?.[0] ?? '';
    return {
        url: /^source:.*?(https?:\/\/[^\s)"\]]+)/m.exec(frontmatter)?.[1],
        saved: /^downloaded(?:_at)?:\s*"?(\d{4}-\d{2}-\d{2}[^"\s]*)/m.exec(frontmatter)?.[1],
    };
}
