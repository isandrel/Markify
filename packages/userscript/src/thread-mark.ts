/**
 * The "already downloaded" mark on a thread page. Single-page sites replace their
 * title while the reader scrolls or right after a navigation, so the mark is put
 * back whenever the title it belongs to changed. It makes no request.
 */
export interface MarkState { status: 'downloaded' | 'updated'; text: string; title: string; color: string }
export interface MarkOptions {
    document: Document;
    /** The site's own title elements, most precise first; without any, the page's main heading. */
    selectors: readonly string[];
    /** Where the mark goes while the page shows no title, for example far down a long Discourse topic. */
    fallback: string;
    fontSize: string;
}

const HEADINGS = ['main h1', 'h1'];

export class ThreadMark {
    private node: HTMLElement | undefined;
    private timer: ReturnType<typeof setInterval> | undefined;

    constructor(private readonly options: MarkOptions, private readonly pollMs: number) {}

    show(state: MarkState): void {
        const node = this.node ??= this.options.document.createElement('span');
        node.dataset.markifyOwned = 'history';
        node.dataset.markifyStatus = state.status;
        node.textContent = state.text;
        node.title = state.title;
        node.style.cssText = `color:${state.color};font-size:${this.options.fontSize};margin-right:6px;font-weight:bold;`;
        this.place();
        this.timer ??= setInterval(() => this.place(), this.pollMs);
    }

    clear(): void {
        clearInterval(this.timer);
        this.timer = undefined;
        this.node?.remove();
        this.node = undefined;
    }

    private place(): void {
        if (!this.node) return;
        const { document, selectors, fallback } = this.options;
        for (const selector of [...(selectors.length ? selectors : HEADINGS), fallback]) {
            const found = document.querySelector(selector);
            if (!found) continue;
            // Beside the title's text, so what reads the title does not read the mark.
            const host = found.closest('h1') ?? found;
            if (this.node.parentElement !== host) host.insertBefore(this.node, host.firstChild);
            return;
        }
        this.node.remove();
    }
}
