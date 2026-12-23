/** Requests of the CLI and MCP server: they say what they are, pause between pages, and report a refusal as it is. */
import { ConversionError } from '../errors';
import type { HttpFetcher } from '../types';
import { attributes, findTags, scanHtml } from './html';

/**
 * The User-Agent to send: the caller's own, else the browser's when running inside
 * one (userscript), else `[http] user_agent` of notifications.toml, which names Markify.
 */
export function getUserAgent(override?: string): string {
    if (override) return override;

    // Bun and Node also define navigator ("Bun/1.x", "Node.js/22"), so require a DOM as well.
    const nav = (globalThis as Record<string, unknown>).navigator as { userAgent?: string } | undefined;
    if (nav?.userAgent && typeof (globalThis as Record<string, unknown>).document !== 'undefined') {
        return nav.userAgent;
    }

    try {
        // Lazy, because config.ts reaches this module through the adapters.
        const { getConfig, interpolate } = require('../config') as typeof import('../config');
        const config = getConfig() as {
            notifications?: { http?: { user_agent?: string } };
            package?: { package?: Record<string, string> };
        };
        const template = config.notifications?.http?.user_agent;
        if (template) return interpolate(template, config.package?.package ?? {});
    } catch {
        // Config not loaded: the name alone is still true.
    }
    return 'Markify';
}

export interface DelayConfig {
    /** Shortest pause in ms (default: 800) */
    min_ms?: number;
    /** Longest pause in ms (default: 2500) */
    max_ms?: number;
    /** Extra spread: ±share of the pause (default: 0.2 = ±20%) */
    jitter?: number;
}

/** Pause between two requests, so a batch does not load a site. Returns the pause in ms. */
export async function pauseBetweenRequests(config?: DelayConfig): Promise<number> {
    const min = config?.min_ms ?? 800;
    const max = config?.max_ms ?? 2500;
    const jitter = config?.jitter ?? 0.2;
    const base = min + Math.random() * (max - min);
    const delay = Math.max(200, Math.round(base + (Math.random() - 0.5) * 2 * base * jitter));
    await sleep(delay);
    return delay;
}

/**
 * Sleep for a specific duration (non-randomized).
 */
export async function sleep(ms: number): Promise<void> {
    await new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Build common request headers with the User-Agent.
 * Merges with any existing headers.
 *
 * @param existing - Headers to merge with
 * @param config - Optional config with user_agent override (from TOML http section)
 */
export function buildHeaders(
    existing?: Record<string, string>,
    config?: { user_agent?: string },
): Record<string, string> {
    return {
        'User-Agent': getUserAgent(config?.user_agent),
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        ...(existing ?? {}),
    };
}

/** `<meta charset="gbk">`, or the older `<meta content="text/html; charset=gbk">`. */
function metaCharset(head: string): string | undefined {
    for (const tag of findTags(scanHtml(head), 'meta')) {
        const values = attributes(tag);
        const charset = values.charset || /charset=([\w-]+)/i.exec(values.content ?? '')?.[1];
        if (charset) return charset;
    }
    return undefined;
}

/**
 * A response body as text, in the charset the site declared. `Response.text()`
 * always decodes UTF-8, which garbles GBK/GB18030 pages (many Discuz! forums):
 * the Content-Type header decides, then a <meta charset> near the top.
 */
export async function responseText(response: { headers: { get(name: string): string | null }; arrayBuffer(): Promise<ArrayBuffer> }): Promise<string> {
    const bytes = new Uint8Array(await response.arrayBuffer());
    const declared = /charset=["']?([\w-]+)/i.exec(response.headers.get('content-type') ?? '')?.[1]
        ?? metaCharset(new TextDecoder('latin1').decode(bytes.subarray(0, 2048)));
    let charset = (declared ?? 'utf-8').toLowerCase();
    // GB2312 and GBK pages often use characters only GB18030 names.
    if (charset === 'gb2312' || charset === 'gbk') charset = 'gb18030';
    try { return new TextDecoder(charset).decode(bytes); } catch { return new TextDecoder('utf-8').decode(bytes); }
}

/** Transport of the CLI and MCP server. */
export const toolFetcher: HttpFetcher = {
    async get(url, options) {
        const response = await fetch(url, { headers: buildHeaders(options?.headers), signal: options?.signal });
        return { status: response.status, ok: response.ok, text: await responseText(response) };
    },
};

/** The page itself, or why the site did not give it. An error page is never taken for the content. */
export async function fetchPage(url: string): Promise<{ html?: string; refusal?: ConversionError }> {
    const { ok, status, text } = await toolFetcher.get(url);
    if (ok) return { html: text };
    const code = status === 429 ? 'RATE_LIMITED' : status === 401 || status === 403 ? 'ACCESS_DENIED' : 'HTTP_ERROR';
    return { refusal: new ConversionError(code, `HTTP ${status}: the site did not give this page to ${getUserAgent()}`, { stage: 'page', status }) };
}
