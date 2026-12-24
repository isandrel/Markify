#!/usr/bin/env bun
/**
 * Markify MCP Server
 *
 * Exposes Markify's page-to-markdown conversion as MCP tools
 * for AI agents (Claude Desktop, Cursor, Windsurf, etc.)
 *
 * Tools:
 *   convert_url     Convert a web page to Obsidian Markdown
 *   convert_html    Convert raw HTML string to Markdown
 *   batch_convert   Convert multiple URLs in one call
 *   list_adapters   List site adapters with API capabilities
 *   get_config      Show active TOML configuration
 *
 * Through the user's own Chrome (logged in, past bot checks), via the
 * userscript's token-gated window.markify:
 *   browser_status       Open Markify-site tabs and whether the API answers there
 *   browser_export       Export one thread
 *   browser_list         Threads on the open listing tab
 *   browser_export_many  Export several threads, optionally as a ZIP download
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { convert, describeGaps, listAdapters, hasSiteApi, getConfig, setConfig, routeLogsToStderr, stopsBatch } from '@markify/core';
import type { ConvertResult, ExportReport, MinimalDocument } from '@markify/core';
import { fetchPage, pauseBetweenRequests, toolFetcher } from '@markify/core/utils/http';
import { loadConfigFromDisk } from '@markify/core/config/disk';
import type { AdapterConfig } from '@markify/core';
import { BrowserBridge, BrowserError, parseTokens } from './browser';

routeLogsToStderr();
setConfig(loadConfigFromDisk());

// ─── Server setup ────────────────────────────────────────────────────

const server = new McpServer({
    name: 'markify',
    version: String((getConfig().package as { package?: { version?: string } } | undefined)?.package?.version ?? 'unknown'),
    description:
        'Markify converts web pages to clean, Obsidian-compatible Markdown with YAML frontmatter. ' +
        'It uses a 3-tier conversion strategy: site-specific APIs for supported forums, ' +
        'Jina Reader AI for general pages, and DOM parsing as fallback. ' +
        'Ideal for research, archiving, and importing web content into knowledge bases.',
});

// ─── Helper: parse HTML for DOM-based conversion ─────────────────────

async function loadPage(url: string): Promise<{ document?: MinimalDocument; pageRefusal?: Error }> {
    const { html, refusal } = await fetchPage(url);
    if (html === undefined) return { pageRefusal: refusal };
    const { parseHTML } = await import('linkedom');
    return { document: parseHTML(html).document as unknown as MinimalDocument };
}

/** What the site did not give (e.g. replies it shows only after a login), or '' for a complete export. */
const gapsOf = (result: ConvertResult): string => describeGaps([result.metadata.report as ExportReport | undefined]);

// ─── Tool: convert_url ──────────────────────────────────────────────

server.tool(
    'convert_url',
    'Convert a web page URL to Obsidian-formatted Markdown with YAML frontmatter.\n\n' +
    'This is the primary tool for converting web content to Markdown. It supports:\n' +
    '- **Forum threads** (US Card Forum, 1Point3Acres) via dedicated APIs\n' +
    '- **Any public URL** via Jina Reader AI (default)\n' +
    '- **DOM parsing** fallback for pages that block Jina\n\n' +
    'The output includes:\n' +
    '- YAML frontmatter with title, author, date, URL, and tags\n' +
    '- Clean Markdown content with preserved formatting\n' +
    '- Forum-specific extras: comments, view counts, etc.\n\n' +
    'Returns Markdown text on stdout. Use this when you need to:\n' +
    '- Save web articles for offline reading\n' +
    '- Import web content into Obsidian vaults\n' +
    '- Extract structured text from web pages\n' +
    '- Archive forum threads with full comment history',
    {
        url: z.string().url().describe(
            'Full URL of the web page to convert (e.g., "https://example.com/article")'
        ),
        adapter: z.string().optional().describe(
            'Force a specific site adapter by name. Use list_adapters to see options. ' +
            'If omitted, the adapter is auto-detected from the URL pattern.'
        ),
        include_frontmatter: z.boolean().default(true).describe(
            'Include YAML frontmatter (title, author, date, tags) at the top of the output'
        ),
        strategy: z.enum(['api-first', 'api-only', 'dom-only']).default('api-first').describe(
            'Conversion strategy:\n' +
            '- api-first (default): Try site API → Jina Reader → DOM fallback\n' +
            '- api-only: Only APIs, error if none available\n' +
            '- dom-only: Fetch raw HTML and parse with Turndown'
        ),
    },
    async ({ url, adapter, include_frontmatter, strategy }) => {
        try {
            const page = strategy === 'api-only' ? {} : await loadPage(url);

            const result = await convert({
                url,
                ...page,
                adapterName: adapter,
                includeFrontmatter: include_frontmatter,
                fetcher: toolFetcher,
                strategy,
                readerConfig: { jinaToken: process.env.JINA_TOKEN },
            });

            const hasApi = hasSiteApi(url);
            const info = [
                `| Property | Value |`,
                `|----------|-------|`,
                `| Adapter | ${result.adapter} |`,
                `| Strategy | ${strategy} |`,
                `| Source | ${hasApi ? 'Site API (dedicated)' : strategy === 'dom-only' ? 'DOM parsing' : 'Jina Reader'} |`,
                `| Filename | \`${result.filename}.md\` |`,
                ...(gapsOf(result) ? [`| Not included | ${gapsOf(result)} |`] : []),
            ].join('\n');

            return {
                content: [
                    { type: 'text' as const, text: `${info}\n\n---\n\n${result.markdown}` },
                ],
            };
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            return {
                content: [{ type: 'text' as const, text: `Error converting URL: ${message}` }],
                isError: true,
            };
        }
    },
);

// ─── Tool: convert_html ──────────────────────────────────────────────

server.tool(
    'convert_html',
    'Convert raw HTML content to Obsidian-formatted Markdown.\n\n' +
    'Use this when you already have HTML content (e.g., from clipboard, API response, ' +
    'or a previous fetch). This tool always uses DOM parsing with Turndown — ' +
    'it does NOT call any external APIs.\n\n' +
    'Useful for:\n' +
    '- Processing HTML from API responses\n' +
    '- Converting HTML snippets to Markdown\n' +
    '- Cleaning up HTML content from other tools',
    {
        html: z.string().describe('The raw HTML content to convert to Markdown'),
        title: z.string().optional().describe('Page title (used in YAML frontmatter)'),
        url: z.string().optional().describe('Original URL (used in frontmatter source field)'),
    },
    async ({ html, title, url }) => {
        try {
            const { parseHTML } = await import('linkedom');
            const { document } = parseHTML(html);

            if (title) {
                (document as { title: string }).title = title;
            }

            const result = await convert({
                url: url ?? 'about:blank',
                document: document as unknown as MinimalDocument,
                includeFrontmatter: true,
                fetcher: toolFetcher,
                strategy: 'dom-only',
            });

            return {
                content: [{ type: 'text' as const, text: result.markdown }],
            };
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            return {
                content: [{ type: 'text' as const, text: `Error converting HTML: ${message}` }],
                isError: true,
            };
        }
    },
);

// ─── Tool: batch_convert ─────────────────────────────────────────────

server.tool(
    'batch_convert',
    'Convert multiple URLs to Obsidian Markdown in a single call.\n\n' +
    'Each URL is converted independently using the api-first strategy. ' +
    'Results include per-URL metadata and content. Pauses are ' +
    'applied between requests to avoid rate limiting.\n\n' +
    'Use this when you need to:\n' +
    '- Archive multiple articles at once\n' +
    '- Build a collection of Markdown files from a list of URLs\n' +
    '- Process research materials in bulk\n\n' +
    'Maximum 20 URLs per call. For larger jobs, call multiple times.',
    {
        urls: z.array(z.string().url()).min(1).max(20).describe(
            'List of URLs to convert (1-20). Each URL is processed sequentially with delays.'
        ),
        include_frontmatter: z.boolean().default(true).describe(
            'Include YAML frontmatter in each converted document'
        ),
    },
    async ({ urls, include_frontmatter }) => {
        const results: string[] = [];
        /** Sites that asked for a pause or a human check: not asked again in this call. */
        const paused = new Set<string>();

        for (let i = 0; i < urls.length; i++) {
            const url = urls[i];
            const { host } = new URL(url);
            if (paused.has(host)) {
                results.push(`## ${i + 1}. Error: ${url}\nNot asked for: ${host} asked to stop earlier in this call\n\n---\n`);
                continue;
            }
            try {
                const page = await loadPage(url).catch((error: Error) => ({ pageRefusal: error }));

                const result = await convert({
                    url,
                    ...page,
                    includeFrontmatter: include_frontmatter,
                    fetcher: toolFetcher,
                    strategy: 'api-first',
                    readerConfig: { jinaToken: process.env.JINA_TOKEN },
                });

                const source = hasSiteApi(url) ? 'Site API' : 'Jina Reader';
                results.push(
                    `## ${i + 1}. ${result.filename}.md\n` +
                    `**Adapter:** ${result.adapter} | **Source:** ${source}${gapsOf(result) ? ` | **Not included:** ${gapsOf(result)}` : ''}\n\n` +
                    `${result.markdown}\n\n---\n`
                );
            } catch (error) {
                const message = error instanceof Error ? error.message : String(error);
                results.push(`## ${i + 1}. Error: ${url}\n${message}\n\n---\n`);
                if (stopsBatch(error)) paused.add(host);
            }

            // Pause between requests (skip after last)
            if (i < urls.length - 1) {
                await pauseBetweenRequests({ min_ms: 1000, max_ms: 3000, jitter: 0.25 });
            }
        }

        return {
            content: [{
                type: 'text' as const,
                text: `# Batch Conversion Results\n\n**Total:** ${urls.length} URLs\n\n---\n\n${results.join('\n')}`,
            }],
        };
    },
);

// ─── Tool: list_adapters ─────────────────────────────────────────────

server.tool(
    'list_adapters',
    'List all available Markify site adapters and their capabilities.\n\n' +
    'Shows which sites have dedicated API adapters for deterministic, ' +
    'high-quality conversion. Sites without adapters still work via Jina Reader.\n\n' +
    'Use this to discover which adapters are available before calling convert_url ' +
    'with a specific adapter name.',
    {},
    async () => {
        const adapters = listAdapters();

        const lines = adapters.map(a => {
            const badge = a.hasApi ? '🔌 **API**' : '📄 DOM';
            const patterns = a.patterns.map(p => `  - \`${p}\``).join('\n');
            return `### ${a.name} (${badge})\n${patterns}`;
        });

        return {
            content: [{
                type: 'text' as const,
                text: [
                    '# Available Markify Adapters\n',
                    ...lines,
                    '',
                    '---',
                    '**Legend:**',
                    '- 🔌 **API** — Uses site-specific API for deterministic, structured conversion',
                    '- 📄 **DOM** — Uses DOM parsing with adapter-specific selectors and cleanup',
                    '',
                    'Sites without a listed adapter use Jina Reader (api-first) or DOM fallback.',
                ].join('\n'),
            }],
        };
    },
);

// ─── Tool: get_config ────────────────────────────────────────────────

server.tool(
    'get_config',
    'Show the active Markify configuration loaded from TOML files.\n\n' +
    'Returns the merged configuration including adapter settings, ' +
    'templates, delays, and HTTP config. Useful for debugging ' +
    'or checking which TOML configs are loaded.',
    {
        section: z.string().optional().describe(
            'Optional: show only a specific config section (e.g., "adapters", "notifications", "templates")'
        ),
    },
    async ({ section }) => {
        const config = getConfig() as Record<string, unknown>;

        let output: unknown;
        if (section) {
            output = config[section] ?? `Section "${section}" not found. Available: ${Object.keys(config).join(', ')}`;
        } else {
            output = config;
        }

        return {
            content: [{
                type: 'text' as const,
                text: `\`\`\`json\n${JSON.stringify(output, null, 2)}\n\`\`\``,
            }],
        };
    },
);

// ─── Browser tools: the user's own logged-in Chrome ─────────────────

const browser = new BrowserBridge({
    endpoint: process.env.MARKIFY_BROWSER || 'auto',
    tokens: parseTokens(process.env.MARKIFY_TOKENS),
    profiles: () => Object.values(getConfig().adapters) as AdapterConfig[],
});

const BROWSER_INTRO = 'Runs in the user\'s own Chrome through the Markify userscript, so it reaches content behind '
    + 'login and bot protection that convert_url cannot (e.g. 1Point3Acres nested replies). Needs Chrome with remote '
    + 'debugging on, a tab of the site open, and the site\'s token in MARKIFY_TOKENS. ';

/** Browser tool results: text on success, a readable error with its code otherwise. */
async function browserTool(work: () => Promise<string>) {
    try {
        return { content: [{ type: 'text' as const, text: await work() }] };
    } catch (error) {
        const code = error instanceof BrowserError ? `${error.code}: ` : '';
        return { content: [{ type: 'text' as const, text: `${code}${error instanceof Error ? error.message : String(error)}` }], isError: true };
    }
}

const exportText = (result: any): string => result.ok
    ? `| Property | Value |\n|----------|-------|\n| Site | ${result.site} |\n| Thread | ${result.id} |\n| Filename | \`${result.filename}\` |\n| Source | Your browser (window.markify) |\n\n---\n\n${result.markdown}`
    : `${result.error.code}: ${result.error.message}${result.id ? ` (thread ${result.id})` : ''}`;

server.tool(
    'browser_status',
    BROWSER_INTRO + 'Lists open tabs on Markify sites, the page kind (thread or listing) and whether the API answers '
    + 'there (ready, NO_TOKEN, DISABLED, UNAUTHORIZED, NOT_INSTALLED). Call this first when a browser tool fails.',
    {},
    () => browserTool(async () => JSON.stringify(await browser.status(), null, 2)),
);

server.tool(
    'browser_export',
    BROWSER_INTRO + 'Exports one thread as Markdown with frontmatter and every comment the user can see.',
    {
        target: z.string().describe('Thread URL, or a numeric thread id together with "site"'),
        site: z.string().optional().describe('Site id (1point3acres, uscardforum, linuxdo); only needed for a bare thread id'),
        download: z.boolean().default(false).describe('Also save the .md file in the browser and record it in download history'),
        title: z.string().optional().describe('Title to use when the site API has none (Discourse) and the thread is not the open page'),
    },
    async ({ target, site, download, title }) => browserTool(async () => {
        const result = await browser.exportThread(target, { site, download, title });
        if (!result.ok) throw new BrowserError(result.error.code, exportText(result));
        return exportText(result);
    }),
);

server.tool(
    'browser_list',
    BROWSER_INTRO + 'Lists the threads on the open listing tab of a site (feed, category, tag, search or latest), '
    + 'with ids, titles and whether each was downloaded before. Use the ids with browser_export_many.',
    {
        site: z.string().optional().describe('Site id; optional when only one site has a token'),
        tab: z.string().optional().describe('Text the listing tab URL contains, when several are open'),
    },
    async ({ site, tab }) => browserTool(async () => JSON.stringify(await browser.list({ site, tab }), null, 2)),
);

server.tool(
    'browser_export_many',
    BROWSER_INTRO + 'Exports up to 50 threads one after another with polite delays. Failures do not stop the rest.',
    {
        targets: z.array(z.string()).min(1).max(50).describe('Thread URLs or ids of one site'),
        site: z.string().optional().describe('Site id; needed when targets are bare ids and several sites have tokens'),
        zip: z.boolean().default(false).describe('Also download a ZIP of the successful exports in the browser'),
    },
    async ({ targets, site, zip }) => browserTool(async () => {
        const { results, zip: archive } = await browser.exportMany(targets, { site, zip });
        const ok = results.filter((result: any) => result.ok).length;
        return [`# Browser export: ${ok}/${results.length} threads${archive ? `, ZIP ${archive}` : ''}`,
            ...results.map((result: any, index: number) => `## ${index + 1}. ${result.ok ? result.title : `Failed: ${result.id ?? targets[index]}`}\n\n${exportText(result)}`)]
            .join('\n\n---\n\n');
    }),
);

// ─── Start server ────────────────────────────────────────────────────

const transport = new StdioServerTransport();
await server.connect(transport);
