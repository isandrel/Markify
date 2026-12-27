/**
 * The mark on a listing row whose thread the reader has answered, and the card with those
 * replies. The card opens on hover or keyboard focus and stays open after a click or tap;
 * Enter moves into it, Escape or a click elsewhere closes it.
 */
import type { OwnReply, RepliesConfig } from '@markify/core';
import type { RowMarks } from './batch/BatchDownloadManager';
import { t } from './dialog';

export interface ReplyMarkOptions {
    document: Document;
    load: () => Promise<ReadonlyMap<string, readonly OwnReply[]>>;
    /** The user's settings for this site. */
    config: Pick<RepliesConfig, 'icon' | 'max_shown'>;
    look: ReplyLook;
    colors: { background: string; text: string; muted: string; link: string };
    zIndex: number;
    fontFamily: string;
}
/** `[ui.replies]` in config/ui.toml. */
export interface ReplyLook { width: string; open_delay_ms: number; close_delay_ms: number }

const MARK = 'markify-reply-indicator';
const GAP = 6;
const L = {
    title: (count: number) => (count === 1 ? t('You replied here', '你回复过这个帖子') : t(`You replied here ${count} times`, `你在这个帖子回复过 ${count} 次`)),
    open: t('Open', '查看'),
    openHint: t('Open this reply in a new tab', '在新标签页打开这条回复'),
    noText: t('(no text)', '（没有文字）'),
    more: (count: number) => t(`${count} earlier`, `还有更早的 ${count} 条`),
};

export class ReplyMarks implements RowMarks {
    private threads: ReadonlyMap<string, readonly OwnReply[]> = new Map();
    private card: { host: HTMLElement; anchor: HTMLElement; pinned: boolean; stop: () => void } | undefined;
    /** Escape gives the focus back to the mark, which must not open the card again. */
    private returning = false;
    private timer: ReturnType<typeof setTimeout> | undefined;

    constructor(private readonly options: ReplyMarkOptions) {}

    async prepare(): Promise<void> {
        this.threads = await this.options.load();
        if (this.card && !this.card.anchor.isConnected) this.close();
    }

    place(wrapper: HTMLElement, threadId: string): void {
        const replies = this.threads.get(threadId);
        const existing = wrapper.querySelector<HTMLElement>(`.${MARK}`);
        if (!replies?.length) {
            if (existing && this.card?.anchor === existing) this.close();
            existing?.remove();
            return;
        }
        const mark = existing ?? this.create(threadId);
        mark.textContent = replies.length > 1 ? `${this.options.config.icon}${replies.length}` : this.options.config.icon;
        mark.setAttribute('aria-label', L.title(replies.length));
        if (existing) return;
        // Under the checkbox, whatever else stands beside it.
        wrapper.style.display = 'grid';
        wrapper.style.gridTemplateColumns = 'min-content 1fr';
        wrapper.appendChild(mark);
    }

    clear(): void {
        clearTimeout(this.timer);
        this.close();
    }

    private create(threadId: string): HTMLElement {
        const mark = this.options.document.createElement('button');
        mark.type = 'button';
        mark.className = MARK;
        mark.setAttribute('aria-haspopup', 'dialog');
        mark.setAttribute('aria-expanded', 'false');
        mark.style.cssText = `grid-column:1/-1;justify-self:start;appearance:none;background:none;border:0;border-radius:4px;box-shadow:none;margin:0;padding:2px 0;min-width:24px;min-height:24px;color:inherit;font:600 12px/1.2 ${this.options.fontFamily};text-align:left;white-space:nowrap;cursor:pointer;`;
        mark.addEventListener('pointerenter', event => { if (event.pointerType !== 'touch') this.later(() => this.open(mark, threadId), this.options.look.open_delay_ms); });
        mark.addEventListener('pointerleave', event => { if (event.pointerType !== 'touch') this.leave(); });
        mark.addEventListener('focus', () => { if (!this.returning && mark.matches(':focus-visible')) this.open(mark, threadId); });
        mark.addEventListener('blur', () => this.leave());
        mark.addEventListener('click', event => {
            event.preventDefault();
            clearTimeout(this.timer);
            if (this.card?.anchor === mark && this.card.pinned) { this.close(); return; }
            this.open(mark, threadId);
            if (!this.card) return;
            this.card.pinned = true;
            // A click without a pointer comes from the keyboard: go on inside the card.
            if (event.detail === 0) this.card.host.shadowRoot!.querySelector<HTMLElement>('a')?.focus();
        });
        return mark;
    }

    private later(action: () => void, delay: number): void {
        clearTimeout(this.timer);
        this.timer = setTimeout(action, delay);
    }

    /** Closes soon, unless the pointer or the focus arrives in the card first or a click keeps it open. */
    private leave(): void {
        this.later(() => { if (this.card && !this.card.pinned) this.close(); }, this.options.look.close_delay_ms);
    }

    private open(anchor: HTMLElement, threadId: string): void {
        clearTimeout(this.timer);
        if (this.card?.anchor === anchor) return;
        this.close();
        const replies = this.threads.get(threadId);
        if (!replies?.length || !anchor.isConnected) return;
        const { document } = this.options;
        const host = document.createElement('div');
        host.id = 'markify-reply-card';
        host.dataset.markifyOwned = 'reply-card';
        const root = host.attachShadow({ mode: 'open' });
        root.append(this.style(), this.content(replies));
        document.body.appendChild(host);
        anchor.setAttribute('aria-expanded', 'true');

        const inside = (event: Event) => event.composedPath().some(node => node === host || node === anchor);
        const onPointer = (event: Event) => { if (!inside(event)) this.close(); };
        const onKey = (event: KeyboardEvent) => {
            if (event.key !== 'Escape') return;
            event.stopPropagation();
            this.close();
            this.returning = true;
            anchor.focus();
            this.returning = false;
        };
        const place = () => this.position(host, anchor);
        const view = document.defaultView!;
        document.addEventListener('pointerdown', onPointer, true);
        document.addEventListener('keydown', onKey, true);
        view.addEventListener('scroll', place, { capture: true, passive: true });
        view.addEventListener('resize', place);
        host.addEventListener('pointerenter', () => clearTimeout(this.timer));
        host.addEventListener('pointerleave', event => { if (event.pointerType !== 'touch') this.leave(); });
        host.addEventListener('focusin', () => clearTimeout(this.timer));
        host.addEventListener('focusout', () => { if (this.card) { this.card.pinned = false; this.leave(); } });
        this.card = {
            host, anchor, pinned: false,
            stop: () => {
                document.removeEventListener('pointerdown', onPointer, true);
                document.removeEventListener('keydown', onKey, true);
                view.removeEventListener('scroll', place, true);
                view.removeEventListener('resize', place);
            },
        };
        place();
    }

    private close(): void {
        const card = this.card;
        if (!card) return;
        this.card = undefined;
        card.stop();
        card.host.remove();
        card.anchor.setAttribute('aria-expanded', 'false');
    }

    /** Below the mark, or above it where there is no room, and always inside the window. */
    private position(host: HTMLElement, anchor: HTMLElement): void {
        const view = this.options.document.defaultView!;
        const mark = anchor.getBoundingClientRect();
        if (!anchor.isConnected || mark.bottom < 0 || mark.top > view.innerHeight) { this.close(); return; }
        const panel = host.shadowRoot!.querySelector<HTMLElement>('.card')!;
        const { width, height } = panel.getBoundingClientRect();
        const below = mark.bottom + GAP;
        const top = below + height <= view.innerHeight ? below : Math.max(GAP, mark.top - GAP - height);
        panel.style.top = `${top}px`;
        panel.style.left = `${Math.max(GAP, Math.min(mark.left, view.innerWidth - width - GAP))}px`;
    }

    private content(replies: readonly OwnReply[]): HTMLElement {
        const element = (name: string, className: string, text = '') => {
            const node = this.options.document.createElement(name);
            node.className = className;
            node.textContent = text;
            return node;
        };
        const card = element('div', 'card');
        card.setAttribute('role', 'dialog');
        card.setAttribute('aria-label', L.title(replies.length));
        card.append(element('div', 'title', L.title(replies.length)));
        for (const reply of replies.slice(0, this.options.config.max_shown)) {
            const entry = element('div', 'reply');
            const line = element('div', 'line');
            const time = element('time', 'date', new Date(reply.date).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }));
            time.setAttribute('datetime', reply.date);
            const link = element('a', 'open', `${L.open} ↗`) as HTMLAnchorElement;
            link.href = reply.url;
            link.target = '_blank';
            link.rel = 'noopener';
            link.title = L.openHint;
            line.append(time, link);
            entry.append(line, element('div', 'text', reply.text || L.noText));
            card.append(entry);
        }
        const hidden = replies.length - this.options.config.max_shown;
        if (hidden > 0) card.append(element('div', 'more', L.more(hidden)));
        return card;
    }

    private style(): HTMLElement {
        const { colors, look, zIndex, fontFamily } = this.options;
        const style = this.options.document.createElement('style');
        style.textContent = `
:host { all: initial; }
.card { position: fixed; box-sizing: border-box; width: min(${look.width}, calc(100vw - ${GAP * 2}px)); max-height: calc(100vh - ${GAP * 2}px); overflow-y: auto; z-index: ${zIndex};
  padding: 12px 14px; border-radius: 10px; background: ${colors.background}; color: ${colors.text}; font: 13px/1.5 ${fontFamily}; box-shadow: 0 8px 28px rgba(0,0,0,.35); }
.title { font-weight: 600; }
.reply { margin-top: 10px; }
.line { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; }
.date, .more { color: ${colors.muted}; font-size: 12px; }
.text { overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 4; overflow: hidden; }
.more { margin-top: 8px; }
a { color: ${colors.link}; text-decoration: none; padding: 2px 0; white-space: nowrap; }
a:hover { text-decoration: underline; }
a:focus-visible { outline: 2px solid ${colors.link}; outline-offset: 2px; border-radius: 3px; }
`;
        return style;
    }
}
