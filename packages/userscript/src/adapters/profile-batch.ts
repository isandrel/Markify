import { classifyRoute, parseForumDate } from '@markify/core';
import type { AdapterConfig, FilenameContext } from '@markify/core';
import type { BatchCapability, BatchRow, BatchItem } from '../batch/BatchDownloadManager';

export type BatchContentFetcher = (id: string, onProgress?: (message: string) => void, signal?: AbortSignal, item?: BatchItem) => Promise<string | null>;
export interface BatchEnvironment { document?: Document; url?: () => string }
export interface ExtractionDiagnostic {
    site: string;
    route?: string;
    layout?: string;
    status: 'ready' | 'empty' | 'loading' | 'unsupported';
    count: number;
}

/**
 * A row's last activity as ISO time: epoch milliseconds or seconds, or a date the
 * forum shows in its own time zone. The first match that reads as a time wins;
 * a match without the attribute is read by its text ("2026-10-15 12:58" in a link).
 */
function activityOf(element: HTMLElement, layout: AdapterConfig['batch']['layouts'][number], utcOffset?: string): string | undefined {
    if (!layout.activity_selector) return undefined;
    for (const node of Array.from(element.querySelectorAll(layout.activity_selector))) {
        const raw = ((layout.activity_attribute && node.getAttribute(layout.activity_attribute)) || node.textContent)?.trim();
        if (!raw) continue;
        if (/^\d+$/.test(raw)) { const number = Number(raw); return new Date(number < 1e12 ? number * 1000 : number).toISOString(); }
        // A time without a zone is in the forum's own, when the profile names it.
        if (utcOffset && !/T|[zZ]$|[+-]\d{2}:?\d{2}$/.test(raw)) {
            const forum = parseForumDate(raw, utcOffset);
            if (/^\d{4}-\d{2}-\d{2}T/.test(forum)) return forum;
        }
        const time = Date.parse(raw);
        if (Number.isFinite(time)) return new Date(time).toISOString();
    }
    return undefined;
}

/** What the row shows of the fields a hide rule can look at; those it does not show are left out. */
function fieldsOf(element: HTMLElement, layout: AdapterConfig['batch']['layouts'][number]): BatchRow['fields'] {
    return Object.fromEntries(Object.entries(layout.fields).flatMap(([name, { selector, attribute }]) => {
        const node = selector ? element.querySelector(selector) : element;
        const value = (attribute ? node?.getAttribute(attribute) : node?.textContent)?.trim();
        return value ? [[name, value]] : [];
    }));
}

/** DOM behavior is selected by a validated profile; protocols remain injected. */
export class ProfileBatchCapability implements BatchCapability {
    readonly document: Document;
    private readonly currentURL: () => string;
    diagnostic: ExtractionDiagnostic;

    constructor(readonly profile: AdapterConfig, private readonly fetchContent: BatchContentFetcher, environment: BatchEnvironment = {}) {
        this.document = environment.document ?? document;
        this.currentURL = environment.url ?? (() => window.location.href);
        this.diagnostic = { site: profile.site.id, status: 'unsupported', count: 0 };
    }

    get siteId(): string { return this.profile.site.id; }
    get debounceMs(): number { return this.profile.runtime.debounce_ms; }
    get filename(): AdapterConfig['filename'] { return this.profile.filename; }
    get pageKey(): string { return classifyRoute(this.currentURL(), this.profile)?.key ?? this.currentURL(); }
    isListingPage(): boolean { return classifyRoute(this.currentURL(), this.profile)?.kind === 'listing'; }

    extractRows(): BatchRow[] {
        const route = classifyRoute(this.currentURL(), this.profile);
        this.diagnostic = { site: this.siteId, route: route?.name, status: 'unsupported', count: 0 };
        if (route?.kind !== 'listing') return [];
        for (const layout of this.profile.batch.layouts) {
            if (!layout.route_names.includes(route.name)) continue;
            try {
                const roots = Array.from(this.document.querySelectorAll(layout.root_selector));
                if (!roots.length) continue;
                if (layout.loading_selector && roots.some(root => root.querySelector(layout.loading_selector!))) {
                    this.diagnostic = { ...this.diagnostic, layout: layout.name, status: 'loading' };
                    return [];
                }
                const rows: BatchRow[] = [];
                const seen = new Set<string>();
                for (const root of roots) {
                    for (const element of Array.from(root.querySelectorAll<HTMLElement>(layout.row_selector))) {
                        if (layout.exclude_selectors.some(selector => element.closest(selector))) continue;
                        // A row can itself be the link (1Point3Acres favorites).
                        const links = Array.from(element.querySelectorAll<HTMLAnchorElement>(layout.link_selector));
                        if (element.matches(layout.link_selector)) links.unshift(element as HTMLAnchorElement);
                        for (const link of links) {
                            const href = link.getAttribute('href');
                            if (!href) continue;
                            let url: URL;
                            try { url = new URL(href, route.url); } catch { continue; }
                            const thread = classifyRoute(url.href, this.profile);
                            if (thread?.kind !== 'thread' || !thread.id || seen.has(thread.id)) continue;
                            const titleNode = layout.title_selector ? element.querySelector(layout.title_selector) : link;
                            const title = (layout.title_attribute
                                ? titleNode?.getAttribute(layout.title_attribute)?.trim() || titleNode?.textContent?.trim()
                                : titleNode?.textContent?.trim());
                            // Reject structural fallback rows without a verified title node.
                            if (!title) continue;
                            seen.add(thread.id);
                            rows.push({ id: thread.id, title, url: url.href, element, link, activity: activityOf(element, layout, this.profile.metadata?.utc_offset), fields: fieldsOf(element, layout) });
                            break;
                        }
                    }
                }
                if (rows.length) {
                    this.diagnostic = { ...this.diagnostic, layout: layout.name, status: 'ready', count: rows.length };
                    return rows;
                }
                if (layout.empty_selector && roots.some(root => root.querySelector(layout.empty_selector!))) {
                    this.diagnostic = { ...this.diagnostic, layout: layout.name, status: 'empty' };
                    return [];
                }
            } catch (error) {
                throw new Error(`[${this.siteId}] batch.layouts.${layout.name}: ${error instanceof Error ? error.message : String(error)}`);
            }
        }
        return [];
    }

    fetchItem(id: string, onProgress?: (message: string) => void, signal?: AbortSignal, item?: BatchItem): Promise<string | null> {
        return this.fetchContent(id, onProgress, signal, item);
    }

    getFilenameContext(): FilenameContext {
        const route = classifyRoute(this.currentURL(), this.profile);
        if (route?.kind !== 'listing') throw new Error(`[${this.siteId}] Not a supported listing`);
        const id = route.id ?? route.url.searchParams.get('q') ?? route.name;
        const labelNode = this.profile.batch.label_selector ? this.document.querySelector(this.profile.batch.label_selector) : null;
        const label = (this.profile.batch.label_attribute ? labelNode?.getAttribute(this.profile.batch.label_attribute) : labelNode?.textContent)?.trim();
        return { site: this.siteId, type: route.name, id, tagname: label || id };
    }
}
