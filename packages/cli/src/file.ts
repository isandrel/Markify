/** `markify file`: puts exported threads into a folder of notes, updating the note a thread already has. */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';
import { classifyRegistryRoute, getConfig, snapshotSource, updateSnapshot } from '@markify/core';
import type { SnapshotChanges, SnapshotTexts } from '@markify/core';

export interface FiledThread {
    source: string;
    status: 'new' | 'updated' | 'unchanged' | 'older' | 'skipped';
    note?: string;
    thread?: string;
    changes?: SnapshotChanges;
    /** Why a file was left alone. */
    reason?: string;
}

interface Snapshot { path: string; markdown: string; thread?: string; profileId?: string; saved: string }

/** Markdown files of a folder and its subfolders, without hidden folders (`.obsidian`, `.trash`). */
function markdownFiles(path: string): string[] {
    if (!statSync(path).isDirectory()) return [path];
    return readdirSync(path, { withFileTypes: true }).filter(entry => !entry.name.startsWith('.')).flatMap(entry => {
        const child = join(path, entry.name);
        return entry.isDirectory() ? markdownFiles(child) : extname(entry.name).toLowerCase() === '.md' ? [child] : [];
    });
}

function read(path: string): Snapshot {
    const markdown = readFileSync(path, 'utf8').replace(/\r\n/g, '\n');
    const { url, saved } = snapshotSource(markdown);
    const route = url ? classifyRegistryRoute(url, getConfig().adapters) : null;
    const known = route?.kind === 'thread' && route.id ? route : undefined;
    return { path, markdown, saved: saved ?? '', profileId: known?.profileId, thread: known && `${known.profileId}:${known.id}` };
}

export function fileThreads(inputs: string[], into: string, options: { dryRun?: boolean } = {}): FiledThread[] {
    const folder = resolve(into);
    const texts = (getConfig().templates as { snapshot?: Partial<SnapshotTexts> } | undefined)?.snapshot;
    if (!texts?.removed || !texts.earlier) throw new Error('templates.toml has no [snapshot] texts');
    const notes = new Map<string, Snapshot>();
    if (existsSync(folder)) for (const note of markdownFiles(folder).map(read)) if (note.thread && !notes.has(note.thread)) notes.set(note.thread, note);
    const write = (path: string, action: () => void) => { if (!options.dryRun) { mkdirSync(folder, { recursive: true }); action(); } return path; };
    const taken = new Set<string>();

    // Oldest first, so several exports of one thread are applied in order.
    const files = inputs.flatMap(input => markdownFiles(resolve(input))).map(read).sort((a, b) => a.saved.localeCompare(b.saved));
    return files.map((file): FiledThread => {
        const source = file.path;
        if (!file.thread) return { source, status: 'skipped', reason: 'not a thread Markify exported' };
        const { thread } = file;
        const note = notes.get(thread);
        if (!note) {
            const extension = extname(source);
            const used = (path: string) => existsSync(path) || taken.has(path.toLowerCase());
            let path = join(folder, basename(source));
            if (used(path)) path = join(folder, `${basename(source, extension)} [${thread.split(':')[1]}]${extension}`);
            if (used(path)) return { source, thread, status: 'skipped', reason: `another file is already named ${basename(path)}` };
            taken.add(path.toLowerCase());
            write(path, () => copyFileSync(source, path));
            notes.set(thread, { ...file, path });
            return { source, thread, status: 'new', note: path };
        }
        if (note.path === source) return { source, thread, status: 'skipped', reason: 'this is the note itself' };
        if (file.saved < note.saved) return { source, thread, status: 'older', note: note.path };
        const rules = getConfig().adapters[file.profileId!].snapshot;
        if (!rules) return { source, thread, status: 'skipped', note: note.path, reason: 'the site profile has no [snapshot] rules to compare with' };
        const { markdown, changes } = updateSnapshot(note.markdown, file.markdown, rules, texts as SnapshotTexts, { saved: note.saved.slice(0, 10), now: file.saved.slice(0, 10) });
        const changed = changes.openingEdited || changes.added.length + changes.edited.length + changes.removed.length > 0;
        if (!changed) return { source, thread, status: 'unchanged', note: note.path, changes };
        write(note.path, () => writeFileSync(note.path, markdown));
        notes.set(thread, { ...file, path: note.path, markdown });
        return { source, thread, status: 'updated', note: note.path, changes };
    });
}
