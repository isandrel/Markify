/**
 * Takes threads the reader does not want off a list. Each row gets a button that hides
 * it; one button in the panel brings every hidden row back, with the reason and a way
 * to keep it. Nothing disappears without being counted there.
 */
import { rulesNeedPosts } from '@markify/core';
import type { AdapterConfig } from '@markify/core';
import type { BatchRow, RowHiding } from './batch/BatchDownloadManager';
import { t } from './dialog';
import { hiddenBy, rowText, type Hidden, type HideKnowledge, type PostsState } from './hide';

export interface RowHiderOptions {
    document: Document;
    config: AdapterConfig['hide'];
    /** The list's address, path and query. */
    address: string;
    /** What can change while the list is open: the reader's marks and replies. */
    load: () => Promise<Omit<HideKnowledge, 'posts'>>;
    /** First posts read earlier; asked for once, and only where a rule looks into posts. */
    posts: () => Promise<HideKnowledge['posts']>;
    mark: (id: string, title: string, hidden: boolean) => Promise<void>;
    /** Reads first posts for the rules that need them, until aborted; ends early when the site asks for a pause. */
    read: (ids: readonly string[], signal: AbortSignal, onRead: (state: PostsState) => void) => Promise<void>;
    /** Goes through the rows again. */
    refresh: () => void;
    fontFamily: string;
}

const BUTTON = 'markify-hide-button';
const NOTE = 'markify-hidden-note';
const L = {
    hide: (title: string) => t(`Hide ${title}`, `不再显示：${title}`),
    hideHint: t('Hide this thread on lists', '以后在列表里不显示这个帖子'),
    byReader: t('You hid this', '你隐藏的'),
    byRule: (name: string, text: string) => t(`Hidden by the rule “${name}”: ${text}`, `被规则“${name}”隐藏：${text}`),
    showAgain: t('Show again', '恢复显示'),
    alwaysShow: t('Always show this one', '这个帖子一直显示'),
    count: (count: number) => t(`${count} hidden`, `已隐藏 ${count}`),
    reading: (count: number) => t(`checking ${count}`, `还在检查 ${count}`),
    reveal: t('Show the hidden threads with the reason', '显示已隐藏的帖子和原因'),
    conceal: t('Hide them again', '重新隐藏'),
};

export class RowHider implements RowHiding {
    readonly control: HTMLButtonElement;
    private posts: HideKnowledge['posts'] | undefined;
    private readonly decided = new Map<string, Hidden | undefined>();
    private readonly shown = new Map<HTMLElement, string>();
    private reveal = false;
    private readonly abort = new AbortController();
    /** Threads whose posts are still to be read in this round. */
    private waiting = new Set<string>();
    /** Threads asked about since the list was opened. */
    private readonly asked = new Set<string>();
    private reading = false;

    constructor(private readonly options: RowHiderOptions) {
        this.control = options.document.createElement('button');
        this.control.type = 'button';
        this.control.id = 'markify-hidden-toggle';
        this.control.style.cssText = 'background:transparent;color:inherit;border:1px solid currentColor;border-radius:8px;padding:10px 14px;font:inherit;cursor:pointer;';
        this.control.addEventListener('click', () => { this.reveal = !this.reveal; options.refresh(); });
    }

    async prepare(rows: readonly BatchRow[]): Promise<void> {
        const { config, address } = this.options;
        const looks = rulesNeedPosts(config, address);
        const { marks, answered } = await this.options.load();
        if (looks) this.posts ??= await this.options.posts();
        const posts = this.posts ?? {};
        this.decided.clear();
        for (const row of rows) this.decided.set(row.id, hiddenBy({ id: row.id, title: row.title, row: rowText(row.element) }, { marks, answered, posts }, config, address));
        if (!looks) return;
        const open = rows.map(row => row.id).filter(id => !this.decided.get(id) && !marks[id] && !answered.has(id) && !posts[id] && !this.asked.has(id));
        // A visit to a list reads a limited number, however many rows are loaded while scrolling.
        const next = open.slice(0, Math.max(0, config.max_reads - this.asked.size));
        if (next.length && !this.reading) void this.read(next);
    }

    private async read(ids: readonly string[]): Promise<void> {
        this.reading = true;
        this.waiting = new Set(ids);
        for (const id of ids) this.asked.add(id);
        try {
            await this.options.read(ids, this.abort.signal, ({ posts }) => {
                this.posts = posts;
                for (const id of ids) if (posts[id]) this.waiting.delete(id);
                if (!this.abort.signal.aborted) this.options.refresh();
            });
        } finally {
            this.reading = false;
            this.waiting.clear();
            if (!this.abort.signal.aborted) this.options.refresh();
        }
    }

    place(row: BatchRow, host: HTMLElement, wrapper: HTMLElement): boolean {
        const hidden = this.decided.get(row.id);
        const visible = !hidden || this.reveal;
        this.placeButton(row, wrapper, !hidden);
        this.placeNote(row, host, visible ? hidden : undefined);
        if (visible) this.show(row.element);
        else {
            if (!this.shown.has(row.element)) this.shown.set(row.element, row.element.style.display);
            // Set again each time: the site may have written the row's style anew.
            row.element.style.setProperty('display', 'none', 'important');
        }
        return visible;
    }

    release(row: BatchRow, host: HTMLElement): void {
        this.show(row.element);
        this.placeNote(row, host, undefined);
    }

    update(): boolean {
        const count = [...this.decided.values()].filter(Boolean).length;
        const parts = [...(count ? [L.count(count)] : []), ...(this.waiting.size ? [L.reading(this.waiting.size)] : [])];
        this.control.textContent = `${this.options.config.icon} ${parts.join(' · ')}`;
        this.control.disabled = !count;
        this.control.title = this.reveal ? L.conceal : L.reveal;
        this.control.setAttribute('aria-pressed', String(this.reveal));
        return parts.length > 0;
    }

    clear(): void { this.abort.abort(); }

    private show(element: HTMLElement): void {
        const display = this.shown.get(element);
        if (display === undefined) return;
        element.style.display = display;
        this.shown.delete(element);
    }

    private placeButton(row: BatchRow, wrapper: HTMLElement, wanted: boolean): void {
        const existing = wrapper.querySelector<HTMLElement>(`.${BUTTON}`);
        if (!wanted || existing) { if (!wanted) existing?.remove(); return; }
        const button = this.button(this.options.config.icon, () => this.options.mark(row.id, row.title, true));
        button.className = BUTTON;
        button.title = L.hideHint;
        button.setAttribute('aria-label', L.hide(row.title));
        button.style.cssText = 'grid-area:1/2;background:none;border:0;border-radius:4px;box-shadow:none;margin:0;padding:0;min-width:24px;min-height:24px;font-size:14px;line-height:1;cursor:pointer;';
        // Beside the checkbox, also for the Tab key; the other marks go below the two.
        wrapper.style.setProperty('--markify-saved', '2/1');
        wrapper.style.setProperty('--markify-replied', '2/2');
        wrapper.firstElementChild!.after(button);
    }

    private placeNote(row: BatchRow, host: HTMLElement, hidden: Hidden | undefined): void {
        const existing = [...host.children].find((child): child is HTMLElement => child.classList.contains(NOTE));
        if (!hidden) { existing?.remove(); return; }
        const reason = hidden.by === 'reader' ? L.byReader : L.byRule(t(hidden.name, hidden.name_zh ?? hidden.name), hidden.text);
        if (existing?.firstChild?.textContent === reason) return;
        existing?.remove();
        const { document, fontFamily } = this.options;
        const note = document.createElement('div');
        note.className = NOTE;
        note.dataset.markifyOwned = 'hidden';
        note.dataset.markifyReason = hidden.by === 'reader' ? 'reader' : hidden.rule;
        note.style.cssText = `position:relative;z-index:20;grid-column:1/-1;display:flex;flex-wrap:wrap;gap:4px 10px;align-items:center;margin-top:6px;font:12px/1.5 ${fontFamily};overflow-wrap:anywhere;`;
        const text = document.createElement('span');
        text.textContent = reason;
        const back = this.button(hidden.by === 'reader' ? L.showAgain : L.alwaysShow, () => this.options.mark(row.id, row.title, false));
        back.style.cssText = 'background:transparent;color:inherit;border:1px solid currentColor;border-radius:6px;padding:4px 10px;min-height:24px;font:inherit;cursor:pointer;';
        note.append(text, back);
        host.append(note);
    }

    private button(text: string, act: () => Promise<void>): HTMLButtonElement {
        const button = this.options.document.createElement('button');
        button.type = 'button';
        button.textContent = text;
        for (const event of ['pointerdown', 'keydown']) button.addEventListener(event, e => e.stopPropagation());
        button.addEventListener('click', event => {
            // A row can itself be a link, or be covered by one.
            event.preventDefault();
            event.stopPropagation();
            void act().then(() => this.options.refresh());
        });
        return button;
    }
}
