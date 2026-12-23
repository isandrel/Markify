/**
 * Site Adapter Interface
 *
 * Defines how to extract and convert content from specific websites.
 * Adapters can work via DOM selectors (userscript) or API endpoints (CLI/MCP).
 */

import type { MinimalDocument, MinimalElement, HttpFetcher, SiteMetadata, ApiConversionContext } from '../types';
import type { AdapterConfig } from '../config';

export interface SiteAdapter {
    /** Site name for identification */
    name: string;

    /** URL patterns to match (supports wildcards and regex) */
    urlPatterns: (string | RegExp)[];
    /** A configured adapter uses exact origins and compiled thread routes. */
    matchesUrl?: (url: string) => boolean;
    /** Resolved job configuration for profile-backed adapters. */
    config?: AdapterConfig;
    id?: string;

    /** Selectors for main content (DOM-based strategy) */
    contentSelectors?: string[];

    /** Selectors to remove before conversion (DOM-based strategy) */
    removeSelectors?: string[];

    /**
     * Custom metadata extraction
     * @param doc - Document interface (browser DOM or linkedom)
     * @param url - The page URL (replaces window.location dependency)
     */
    extractMetadata?: (doc: MinimalDocument, url: string) => Partial<SiteMetadata> | Promise<Partial<SiteMetadata>>;

    /** Pre-processing hook before conversion */
    preProcess?: (element: MinimalElement) => MinimalElement;

    /** Post-processing hook after markdown conversion */
    postProcess?: (markdown: string) => string;

    /** Indicates adapter already includes frontmatter in output */
    includesFrontmatter?: boolean;

    /** Custom frontmatter fields */
    frontmatterFields?: Record<string, string | string[]>;

    // ─── API-based adapter support ───────────────────────────────────

    /**
     * Whether this adapter has a dedicated API for content fetching.
     * When true, the converter will try fetchViaApi() before DOM/Jina.
     */
    hasApi?: boolean;

    /**
     * Fetch content via the site's API.
     * Returns Markdown, or null only when unsupported. Attempted failures throw.
     *
     * @param url - The page URL
     * @param fetcher - HTTP fetcher implementation
     * @param config - Adapter-specific config from TOML
     */
    fetchViaApi?: (
        url: string,
        fetcher: HttpFetcher,
        config?: Record<string, any>,
        context?: ApiConversionContext,
    ) => Promise<string | null>;
}

// Re-export SiteMetadata from types for convenience
export type { SiteMetadata } from '../types';

/** `*` stands for any text, everything else for itself. */
function matchesWildcard(text: string, pattern: string): boolean {
    const [first, ...rest] = pattern.split('*');
    const last = rest.pop();
    if (last === undefined) return text === pattern;
    if (!text.startsWith(first)) return false;
    let at = first.length;
    for (const part of rest) {
        const found = text.indexOf(part, at);
        if (found < 0) return false;
        at = found + part.length;
    }
    return text.length - at >= last.length && text.endsWith(last);
}

/**
 * Test if a URL matches a pattern. In `scheme://host/path` each part is compared
 * with its own part of the URL, so a wildcard in the host never reaches into the
 * path of another site.
 */
export function matchesPattern(url: string, pattern: string | RegExp): boolean {
    if (pattern instanceof RegExp) return pattern.test(url);
    const [, scheme, host, path] = /^([^:/]+):\/\/([^/]+)(\/.*)$/.exec(pattern) ?? [];
    if (scheme === undefined) return matchesWildcard(url, pattern);
    let target: URL;
    try { target = new URL(url); } catch { return false; }
    return matchesWildcard(target.protocol, `${scheme}:`) && matchesWildcard(target.host, host)
        && matchesWildcard(target.pathname + target.search + target.hash, path);
}

/**
 * Find the appropriate site adapter for a URL
 */
export function findSiteAdapter(url: string, adapters: SiteAdapter[]): SiteAdapter | null {
    for (const adapter of adapters) {
        if (adapter.matchesUrl) {
            if (adapter.matchesUrl(url)) return adapter;
            continue;
        }
        for (const pattern of adapter.urlPatterns) {
            if (matchesPattern(url, pattern)) {
                return adapter;
            }
        }
    }
    return null;
}
