/**
 * Markify Userscript — Browser entry point
 *
 * This is the Tampermonkey/Violentmonkey userscript that provides
 * the browser UI (buttons, settings, notifications, batch downloads).
 *
 * Conversion logic is provided by @markify/core.
 */

import {
    applyFilenameTemplate,
    convert,
    describeGaps,
    classifyRegistryRoute,
    classifyRoute,
    findProfileAdapter,
    findSiteAdapter,
    builtInAdapters,
    fetchThreadState,
    interpolate,
    formatDate,
    formatMessage,
    logger,
} from '@markify/core';
import type { AdapterConfig, ConvertResult, ExportReport, FilenameContext, RepliesConfig, SiteMetadata } from '@markify/core';
import type { DelayConfig } from '@markify/core/utils/http';
import { showSettings } from './settings';
import { showHistory } from './history-page';
import { t } from './dialog';
import { compiledConfig, getProfiles, initializeConfig, loadOverrides, notifications, pkg, resetOverridesForSite, saveOverrides, templates, theme, ui } from './config';
import { createFetchFetcher, createProfileFetcher } from './http';
import { NavigationController } from './navigation';
import { ProfileBatchCapability } from './adapters/profile-batch';
import { BatchDownloadManager, initiateDownload } from './batch/BatchDownloadManager';
import { ThreadMark } from './thread-mark';
import { clearHistory, clearSiteHistory, configureHistoryProfiles, exportHistory, getDownloadHistory, importHistory, isDownloaded, isHistoryBackup, markAsDownloaded, markManyAsDownloaded, recordCheck, removeDownload, type ThreadSnapshot, type UpdateStatus } from './utils/download-history';
import { AGENT_API_STORAGE_KEY, createAgentApi, installAgentApi, newAgentToken, normalizeAgentSettings, type AgentHost } from './agent-api';
import { REPLIES_STORAGE_KEY, refreshReplies, repliesByThread, repliesDue, type RepliesState } from './replies';
import { ReplyMarks } from './reply-marks';
import { POSTS_STORAGE_KEY, addMarks, decide, hiddenThreads, loadMarks, markThread, readPosts, splitBackup, threadFacts, withMarks, type HideKnowledge, type PostsState } from './hide';
import { RowHider } from './row-hiding';
import type { OpenList } from './rule-editor';
import { WATCH_STORAGE_KEY, isDue, runWatchRound, type WatchState } from './watch';
import { downloadZip } from 'client-zip';

// Global button references for progress updates
let downloadButton: HTMLButtonElement | null = null;
let copyButton: HTMLButtonElement | null = null;
let activeButton: HTMLButtonElement | null = null;
let activeSingleAbort: AbortController | null = null;
let activeBatchManager: BatchDownloadManager | null = null;
let routeGeneration = 0;
let threadMark: ThreadMark | undefined;

/** The thread state an export reported (reply count, last activity), saved with its history record. */
function snapshotOf(metadata: Record<string, unknown> | undefined): ThreadSnapshot {
    return {
        replies: typeof metadata?.replies === 'number' ? metadata.replies : undefined,
        updated: typeof metadata?.updated === 'string' ? metadata.updated : undefined,
    };
}

/** "Not included: …" to add to a success message, or nothing when the exports hold everything. */
function gapsNote(reports: readonly unknown[]): string {
    const gaps = describeGaps(reports as (ExportReport | undefined)[]);
    return gaps && ` ${formatMessage(notifications.messages.export_gaps, { gaps })}`;
}

type ActiveRoute = NonNullable<ReturnType<typeof classifyRegistryRoute>> & { pollMs: number };

/** A random pause within the configured range; stops at once when cancelled. */
function pause(delay: DelayConfig, signal: AbortSignal): Promise<void> {
    const min = delay.min_ms ?? 1000;
    const base = min + Math.random() * Math.max(0, (delay.max_ms ?? min) - min);
    const milliseconds = Math.max(0, Math.round(base * (1 + (Math.random() * 2 - 1) * (delay.jitter ?? 0))));
    return new Promise((resolve, reject) => {
        const timer = setTimeout(finish, milliseconds);
        function finish() { signal.removeEventListener('abort', cancel); resolve(); }
        function cancel() { clearTimeout(timer); signal.removeEventListener('abort', cancel); reject(new DOMException('Download cancelled', 'AbortError')); }
        if (signal.aborted) cancel(); else signal.addEventListener('abort', cancel, { once: true });
    });
}

/** Pause between two threads: the site's own (`runtime.batch_*_ms`), else the global one. */
function configuredBatchDelay(signal: AbortSignal, profile: AdapterConfig | undefined = currentProfile()): Promise<void> {
    const delay = notifications.delays.batch_item;
    return pause({ ...delay, min_ms: profile?.runtime.batch_min_ms ?? delay.min_ms, max_ms: profile?.runtime.batch_max_ms ?? delay.max_ms }, signal);
}

async function activateRoute(route: ActiveRoute | null): Promise<void> {
    const generation = ++routeGeneration;
    activeSingleAbort?.abort();
    activeBatchManager?.destroy();
    activeBatchManager = null;
    threadMark?.clear();
    threadMark = undefined;
    const toolbar = document.querySelector<HTMLElement>('#markify-container');
    if (toolbar) toolbar.style.display = 'none';
    if (!route) return;
    const profile = getProfiles()[route.profileId];
    if (!profile) return;
    if (route.kind === 'thread') {
        if (toolbar) toolbar.style.display = 'flex';
        await showDownloadStatus(route, profile, generation);
        return;
    }
    if (route.kind !== 'listing' || generation !== routeGeneration) return;
    // Each export reports its thread state; the history record keeps it.
    const snapshots = new Map<string, ThreadSnapshot>();
    const reports = new Map<string, unknown>();
    const capability = new ProfileBatchCapability(profile, async (id, onProgress, signal, item) => {
        if (!item) throw new Error('Batch item URL is missing');
        // The same conversion as a single download, so every ZIP entry has its frontmatter.
        const result = await convert({
            url: item.url, templates, fetcher: createProfileFetcher(profile), adapterConfig: profile, signal, onProgress,
            metadataSnapshot: { title: item.title, url: item.url, id, tags: profile.metadata?.tags, date: formatDate(), downloaded: formatDate() },
            includeFrontmatter: true, strategy: 'api-only',
        });
        snapshots.set(id, snapshotOf(result.metadata));
        reports.set(id, result.metadata.report);
        return result.markdown;
    }, { document, url: () => window.location.href });
    const manager = new BatchDownloadManager(capability, {
        saveHistory: (items, site, active) => markManyAsDownloaded(items.map(item => ({ ...item, ...snapshots.get(item.id) })), site, 'batch', active),
        note: items => gapsNote(items.map(item => reports.get(item.id))),
        delay: signal => configuredBatchDelay(signal, profile),
        notify: text => GM.notification({
            text,
            title: pkg?.package?.strings?.app_title_batch || 'Markify Batch Download',
            timeout: notifications?.timeouts?.long || 5000,
        }),
        marks: profile.replies?.enabled ? replyMarks(profile.site.id, profile.replies) : undefined,
        hiding: profile.hide.enabled ? rowHider(profile, () => { void manager.refresh(); }) : undefined,
    });
    if (generation !== routeGeneration) { manager.destroy(); return; }
    activeBatchManager = manager;
    manager.initializeUI();
    if (await updateReplies(profile) && generation === routeGeneration) void manager.refresh();
}

const loadReplies = async (siteId: string): Promise<RepliesState> => ((await GM.getValue(REPLIES_STORAGE_KEY, {})) as Record<string, RepliesState>)[siteId] ?? { replies: [] };
const storeReplies = async (siteId: string, state: RepliesState | undefined): Promise<void> => {
    await GM.setValue(REPLIES_STORAGE_KEY, { ...(await GM.getValue(REPLIES_STORAGE_KEY, {})) as object, [siteId]: state });
};

/** The marks of threads the reader answered, from what this device knows. */
function replyMarks(siteId: string, config: RepliesConfig): ReplyMarks {
    return new ReplyMarks({
        document, load: async () => repliesByThread((await loadReplies(siteId)).replies), config, look: ui.ui.replies,
        colors: { background: theme.colors.surface, text: theme.colors.text_primary, muted: theme.colors.text_muted, link: theme.colors.text_secondary },
        zIndex: ui.ui.position.z_index + 1, fontFamily: ui.ui.style.font_family,
    });
}

const loadPosts = async (siteId: string): Promise<PostsState> => ((await GM.getValue(POSTS_STORAGE_KEY, {})) as Record<string, PostsState>)[siteId] ?? { posts: {} };
const storePosts = async (siteId: string, state: PostsState): Promise<void> => {
    await GM.setValue(POSTS_STORAGE_KEY, { ...(await GM.getValue(POSTS_STORAGE_KEY, {})) as object, [siteId]: state });
};
const listAddress = () => window.location.pathname + window.location.search;

/** The reader's own marks and the threads they answered. */
async function hideKnowledge(siteId: string): Promise<Omit<HideKnowledge, 'posts'>> {
    const [marks, { replies }] = await Promise.all([loadMarks(), loadReplies(siteId)]);
    return { marks: marks[siteId] ?? {}, answered: new Set(replies.map(reply => reply.threadId)) };
}

const allHideKnowledge = async (siteId: string): Promise<HideKnowledge> => ({ ...await hideKnowledge(siteId), posts: (await loadPosts(siteId)).posts });
/** The threads of the open list, without touching it. */
const openRows = (profile: AdapterConfig) => new ProfileBatchCapability(profile, async () => null, { document, url: () => window.location.href }).extractRows();

/** The open list as the settings page needs it to try rules on. */
async function openList(): Promise<OpenList | undefined> {
    const profile = currentProfile();
    if (!profile || classifyRoute(window.location.href, profile)?.kind !== 'listing') return undefined;
    const { marks, answered, posts } = await allHideKnowledge(profile.site.id);
    const rows = openRows(profile).map(row => ({ title: row.title, facts: threadFacts(row, posts), kept: answered.has(row.id) || marks[row.id]?.hidden === false, asked: !!posts[row.id] }));
    return rows.length ? { address: listAddress(), rows } : undefined;
}

/** Waits until the reader looks at this tab again. */
function untilVisible(signal: AbortSignal): Promise<void> {
    if (document.visibilityState === 'visible' || signal.aborted) return Promise.resolve();
    return new Promise(resolve => {
        const check = () => {
            if (document.visibilityState !== 'visible' && !signal.aborted) return;
            document.removeEventListener('visibilitychange', check);
            signal.removeEventListener('abort', check);
            resolve();
        };
        document.addEventListener('visibilitychange', check);
        signal.addEventListener('abort', check);
    });
}

/** Takes threads the reader does not want off the open list. One tab of the site at a time reads posts for it. */
function rowHider(profile: AdapterConfig, refresh: () => void): RowHider {
    const { hide, site: { id: siteId } } = profile;
    return new RowHider({
        document, config: hide, address: listAddress(), refresh, fontFamily: ui.ui.style.font_family,
        load: () => hideKnowledge(siteId),
        posts: async () => (await loadPosts(siteId)).posts,
        mark: (id, title, hidden) => markThread(siteId, id, title, hidden),
        read: (ids, signal, onRead) => navigator.locks.request(`${POSTS_STORAGE_KEY}:${siteId}`, { signal }, () => readPosts(ids, profile, {
            fetcher: createProfileFetcher(profile), load: () => loadPosts(siteId), store: state => storePosts(siteId, state), now: Date.now,
            delay: async abort => { await pause(hide.post!.delay, abort); await untilVisible(abort); },
        }, signal, onRead)).catch(error => { if (!signal.aborted) console.error('[Markify] Reading posts for the hide rules failed', error); }),
    });
}

/** From the menu on a thread's own page: hides it on lists, or shows it again. */
async function toggleHidden(): Promise<void> {
    const route = routeFor(window.location.href);
    const profile = route ? getProfiles()[route.profileId] : undefined;
    const say = (text: string) => GM.notification({ text, title: pkg.package.strings.app_title, timeout: notifications.timeouts.medium });
    if (route?.kind !== 'thread' || !route.id || !profile) { say(formatMessage(notifications.messages.not_a_thread, { icon: currentProfile()?.hide.icon })); return; }
    const title = (await getPageMetadata(window.location.href)).metadata.title;
    const hidden = !(await loadMarks())[profile.site.id]?.[route.id]?.hidden;
    await markThread(profile.site.id, route.id, title, hidden);
    say(formatMessage(hidden ? notifications.messages.thread_hidden : notifications.messages.thread_shown, { title }));
}

/** Settings and the threads hidden by hand, as one backup. */
const exportSettings = async (overrides: object): Promise<string> => JSON.stringify(withMarks(overrides, await loadMarks()), null, 2);
/** Replaces the settings; hidden threads are added to those already here. */
async function importSettings(value: unknown): Promise<void> {
    const { overrides, marks } = splitBackup(value);
    await saveOverrides(overrides);
    await addMarks(marks);
}

/** Reads the reader's own replies when that is due, in one tab of the site at a time. Returns whether they were read. */
async function updateReplies(profile: AdapterConfig): Promise<boolean> {
    const { replies: config, site: { id } } = profile;
    if (!config) return false;
    if (!config.enabled) {
        // Turned off: what was read is not kept either.
        if ((await loadReplies(id)).checkedAt) await storeReplies(id, undefined);
        return false;
    }
    return navigator.locks.request(`${REPLIES_STORAGE_KEY}:${id}`, { ifAvailable: true }, async lock => {
        if (!lock || !repliesDue(await loadReplies(id), config, Date.now())) return false;
        return refreshReplies(profile, { fetcher: createProfileFetcher(profile), load: () => loadReplies(id), store: state => storeReplies(id, state), now: Date.now });
    });
}

/**
 * Convert the captured page using an immutable profile and cancellation signal.
 */
async function convertToMarkdown(
    url: string,
    metadataSnapshot: SiteMetadata,
    profile: AdapterConfig | undefined,
    signal: AbortSignal,
): Promise<ConvertResult> {
    const adapter = findProfileAdapter(url) ?? findSiteAdapter(url, builtInAdapters);

    logger.info(`Using adapter: ${adapter?.name || 'None'}`);

    return convert({
        url,
        document: document as any,
        templates,
        fetcher: profile ? createProfileFetcher(profile) : createFetchFetcher(30000),
        adapterConfig: profile,
        metadataSnapshot,
        signal,
        onProgress: progress => { if (!signal.aborted && activeButton) activeButton.textContent = progress; },
        includeFrontmatter: true,
        conversion: {
            headingStyle: (ui?.conversion?.heading_style || 'atx') as any,
            codeBlockStyle: (ui?.conversion?.code_block_style || 'fenced') as any,
            emDelimiter: (ui?.conversion?.em_delimiter || '*') as any,
            strongDelimiter: (ui?.conversion?.strong_delimiter || '**') as any,
            linkStyle: (ui?.conversion?.link_style || 'inlined') as any,
            removeElements: ui?.conversion?.remove_elements?.tags || ['script', 'style', 'nav', 'header', 'footer', 'aside', 'iframe'],
        },
    });
}

/**
 * Extract metadata for filename and download tracking
 */
async function getPageMetadata(url: string): Promise<{ metadata: SiteMetadata; adapter: ReturnType<typeof findSiteAdapter> }> {
    const adapter = findProfileAdapter(url) ?? findSiteAdapter(url, builtInAdapters);

    const metadata: SiteMetadata = {
        title: document.title || 'Untitled',
        url,
        date: formatDate(),
        downloaded: formatDate(),
    };

    if (adapter?.extractMetadata) {
        const customMetadata = await adapter.extractMetadata(document as any, url);
        Object.assign(metadata, customMetadata);
    } else {
        const authorMeta = document.querySelector('meta[name="author"]') as HTMLMetaElement;
        const descMeta = document.querySelector('meta[name="description"]') as HTMLMetaElement;
        const keywordsMeta = document.querySelector('meta[name="keywords"]') as HTMLMetaElement;

        if (authorMeta?.content) metadata.author = authorMeta.content;
        if (descMeta?.content) metadata.description = descMeta.content;

        const tags = keywordsMeta?.content
            .split(',')
            .map(tag => tag.trim())
            .filter(tag => tag.length > 0) || ['web-clip'];

        metadata.tags = tags;
    }

    if (adapter?.frontmatterFields) {
        Object.assign(metadata, adapter.frontmatterFields);
    }

    return { metadata, adapter };
}

/**
 * Download markdown content as a file
 */
function downloadMarkdown(content: string, filename: string) {
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);

    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';

    document.body.appendChild(a);
    a.click();

    setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    }, notifications?.delays?.cleanup || 100);
}

/**
 * Extract ID from URL (site-specific)
 */
function routeFor(url: string) {
    return classifyRegistryRoute(url, getProfiles());
}

/**
 * Handle download button click
 */
async function handleDownload(mode: 'download' | 'clipboard' = 'download') {
    if (activeSingleAbort) return;
    const startUrl = window.location.href;
    const route = routeFor(startUrl);
    const profile = route ? getProfiles()[route.profileId] : undefined;
    const controller = new AbortController();
    activeSingleAbort = controller;
    try {
        const captured = await getPageMetadata(startUrl);
        const result = await convertToMarkdown(startUrl, captured.metadata, profile, controller.signal);
        if (controller.signal.aborted) return;
        const metadata = result.metadata;
        const adapter = captured.adapter;
        const filenameTemplate = profile?.filename.single ?? templates?.filename?.single ?? '{title}';

        const { applyFilenameTemplate } = await import('@markify/core');
        const filename = applyFilenameTemplate(filenameTemplate, {
            title: metadata.title || captured.metadata.title || 'untitled',
            id: route?.id,
            author: metadata.author,
            site: profile?.site.id ?? adapter?.name,
            date: formatDate(),
        }) + '.md';

        if (mode === 'clipboard') {
            await GM.setClipboard(result.markdown, 'text');
            GM.notification({
                text: (notifications?.messages?.clipboard_success || 'Copied to clipboard!') + gapsNote([metadata.report]),
                title: pkg?.package?.strings?.app_title || 'Markify',
                timeout: notifications?.timeouts?.short || 2000,
            });
        } else {
            downloadMarkdown(result.markdown, filename);
            GM.notification({
                text: formatMessage(notifications?.messages?.download_success || 'Downloaded {filename}', { filename }) + gapsNote([metadata.report]),
                title: pkg?.package?.strings?.app_title || 'Markify',
                timeout: notifications?.timeouts?.medium || 3000,
            });

            if (route?.id && profile) {
                await markAsDownloaded(route.id, profile.site.id, metadata.title || captured.metadata.title, 'single', snapshotOf(metadata));
                refreshMarks(profile.site.id, [route.id]);
            }
        }

        const stats = await GM.getValue('markify_stats', 0) as number;
        await GM.setValue('markify_stats', stats + 1);
    } catch (error) {
        if (controller.signal.aborted) return;
        console.error('Failed to convert page:', error);
        GM.notification({
            text: formatMessage(notifications.messages.conversion_failed, { reason: error instanceof Error ? error.message : String(error) }),
            title: pkg?.package?.strings?.app_title || 'Markify',
            timeout: notifications?.timeouts?.long || 5000,
        });
    } finally {
        if (activeSingleAbort === controller) activeSingleAbort = null;
        if (activeButton) {
            activeButton.textContent = activeButton === downloadButton
                ? (ui?.ui?.buttons?.download_text || '📥 Markify')
                : (ui?.ui?.buttons?.copy_text || '📋 Copy');
            activeButton = null;
        }
    }
}

const isCurrent = (route: ActiveRoute): boolean => routeFor(window.location.href)?.key === route.key;

function showMark(route: ActiveRoute, profile: AdapterConfig, change?: UpdateStatus): void {
    const icon = ui?.ui?.indicators?.downloaded_icon || '✓';
    threadMark ??= new ThreadMark({
        document, selectors: profile.metadata?.title_selectors ?? [], fallback: '#markify-container', fontSize: ui?.ui?.indicators?.font_size_title || '1.2em',
    }, route.pollMs);
    threadMark.show(!change?.changed
        ? { status: 'downloaded', text: icon, title: ui?.ui?.indicators?.downloaded_tooltip || 'Already downloaded', color: theme?.colors?.success || '#22c55e' }
        : {
            status: 'updated',
            text: `${icon} ↻${change.newReplies ? ` +${change.newReplies}` : ''}`,
            title: change.newReplies ? t(`Downloaded; ${change.newReplies} new replies since`, `已下载；之后新增 ${change.newReplies} 条回复`) : t('Downloaded; updated since', '已下载；之后有更新'),
            color: theme?.colors?.warning || '#f59e0b',
        });
}

/**
 * Marks the open thread when it is in the download history, then asks the site once
 * whether it changed since.
 */
async function showDownloadStatus(route: ActiveRoute, profile: AdapterConfig, generation: number): Promise<void> {
    const active = () => generation === routeGeneration && isCurrent(route);
    if (!route.id || !await isDownloaded(route.id, profile.site.id) || !active()) return;
    showMark(route, profile);
    try {
        const status = await recordCheck(route.id, profile.site.id, await fetchThreadState(route.id, createProfileFetcher(profile), profile));
        if (active() && status?.changed) showMark(route, profile, status);
    } catch (error) {
        logger.info(`Update check skipped: ${error instanceof Error ? error.message : String(error)}`);
    }
}

/** After a download: the open thread or listing shows it at once. */
function refreshMarks(site: string, ids: readonly string[]): void {
    const route = routeFor(window.location.href);
    const profile = route ? getProfiles()[route.profileId] : undefined;
    if (!route || !profile || profile.site.id !== site) return;
    if (route.kind === 'thread' && route.id && ids.includes(route.id)) showMark({ ...route, pollMs: profile.runtime.poll_ms }, profile);
    else void activeBatchManager?.refresh();
}

/**
 * Create and inject download buttons
 */
async function createDownloadButton() {
    const container = document.createElement('div');
    container.id = 'markify-container';

    Object.assign(container.style, {
        position: 'fixed',
        top: ui?.ui?.position?.default_top || '20px',
        right: ui?.ui?.position?.default_right || '20px',
        zIndex: String(ui?.ui?.position?.z_index || 9999),
        display: 'flex',
        gap: ui?.ui?.buttons?.gap || '8px',
        flexDirection: 'row',
        cursor: 'move',
        userSelect: 'none',
    });
    container.style.display = 'none';

    // Make container draggable
    let isDragging = false;
    let currentX: number;
    let currentY: number;
    let initialX: number;
    let initialY: number;

    container.addEventListener('mousedown', (e) => {
        if ((e.target as HTMLElement).tagName === 'BUTTON') return;
        // Without this, passing over a link starts a native drag and mouseup never arrives.
        e.preventDefault();
        isDragging = true;
        const rect = container.getBoundingClientRect();
        initialX = e.clientX - rect.left;
        initialY = e.clientY - rect.top;
        container.style.cursor = 'grabbing';
    });

    document.addEventListener('mousemove', (e) => {
        if (!isDragging) return;
        e.preventDefault();
        currentX = e.clientX - initialX;
        currentY = e.clientY - initialY;
        const maxX = window.innerWidth - container.offsetWidth;
        const maxY = window.innerHeight - container.offsetHeight;
        currentX = Math.max(0, Math.min(currentX, maxX));
        currentY = Math.max(0, Math.min(currentY, maxY));
        container.style.left = currentX + 'px';
        container.style.top = currentY + 'px';
        container.style.right = 'auto';
        container.style.bottom = 'auto';
    });

    document.addEventListener('mouseup', () => {
        if (isDragging) {
            isDragging = false;
            container.style.cursor = 'move';
            const rect = container.getBoundingClientRect();
            GM.setValue('markify_button_x', rect.left);
            GM.setValue('markify_button_y', rect.top);
        }
    });

    const savedX = await GM.getValue('markify_button_x', null) as number | null;
    const savedY = await GM.getValue('markify_button_y', null) as number | null;

    if (savedX !== null && savedY !== null) {
        container.style.left = savedX + 'px';
        container.style.top = savedY + 'px';
        container.style.right = 'auto';
    }

    const baseButtonStyle = {
        padding: ui?.ui?.style?.padding || '10px 18px',
        border: 'none',
        borderRadius: ui?.ui?.style?.border_radius || '8px',
        fontSize: ui?.ui?.style?.font_size || '14px',
        fontWeight: ui?.ui?.style?.font_weight || '600',
        cursor: 'pointer',
        transition: ui?.ui?.animations?.transition || 'all 0.2s ease',
        fontFamily: ui?.ui?.style?.font_family || '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        color: 'white',
    };

    // Download button
    const downloadBtn = document.createElement('button');
    downloadBtn.textContent = ui?.ui?.buttons?.download_text || '📥 Markify';
    downloadButton = downloadBtn;
    downloadBtn.id = 'markify-download-btn';
    Object.assign(downloadBtn.style, {
        ...baseButtonStyle,
        backgroundColor: theme?.colors?.primary || '#7c3aed',
        boxShadow: ui?.ui?.shadows?.button_default || '0 2px 4px rgba(0,0,0,0.1)',
    });

    downloadBtn.addEventListener('mouseenter', () => {
        downloadBtn.style.backgroundColor = theme?.colors?.primary_hover || '#6d28d9';
        downloadBtn.style.transform = ui?.ui?.animations?.hover_transform || 'translateY(-2px)';
        downloadBtn.style.boxShadow = ui?.ui?.shadows?.button_hover || '0 4px 8px rgba(0,0,0,0.2)';
    });
    downloadBtn.addEventListener('mouseleave', () => {
        downloadBtn.style.backgroundColor = theme?.colors?.primary || '#7c3aed';
        downloadBtn.style.transform = 'translateY(0)';
        downloadBtn.style.boxShadow = ui?.ui?.shadows?.button_default || '0 2px 4px rgba(0,0,0,0.1)';
    });
    downloadBtn.addEventListener('click', () => {
        if (activeSingleAbort) return;
        activeButton = downloadBtn;
        void handleDownload('download');
    });

    // Copy button
    const copyBtn = document.createElement('button');
    copyBtn.textContent = ui?.ui?.buttons?.copy_text || '📋 Copy';
    copyButton = copyBtn;
    copyBtn.id = 'markify-copy-btn';
    Object.assign(copyBtn.style, {
        ...baseButtonStyle,
        backgroundColor: theme?.colors?.secondary || '#059669',
        boxShadow: ui?.ui?.shadows?.copy_default || '0 2px 4px rgba(0,0,0,0.1)',
    });

    copyBtn.addEventListener('mouseenter', () => {
        copyBtn.style.backgroundColor = theme?.colors?.secondary_hover || '#047857';
        copyBtn.style.transform = ui?.ui?.animations?.hover_transform || 'translateY(-2px)';
        copyBtn.style.boxShadow = ui?.ui?.shadows?.copy_hover || '0 4px 8px rgba(0,0,0,0.2)';
    });
    copyBtn.addEventListener('mouseleave', () => {
        copyBtn.style.backgroundColor = theme?.colors?.secondary || '#059669';
        copyBtn.style.transform = 'translateY(0)';
        copyBtn.style.boxShadow = ui?.ui?.shadows?.copy_default || '0 2px 4px rgba(0,0,0,0.1)';
    });
    copyBtn.addEventListener('click', () => {
        if (activeSingleAbort) return;
        activeButton = copyBtn;
        void handleDownload('clipboard');
    });

    container.appendChild(downloadBtn);
    container.appendChild(copyBtn);
    document.body.appendChild(container);
}

/** The enabled profile whose origins include the current page. */
function currentProfile(): AdapterConfig | undefined {
    return Object.values(getProfiles()).find(profile => profile.enabled && profile.site.origins.includes(window.location.origin));
}

/** What the open listing calls itself, for the name of an archive. */
function listingName(profile: AdapterConfig): FilenameContext {
    const listing = new ProfileBatchCapability(profile, async () => null, { document, url: () => window.location.href });
    return listing.isListingPage() ? listing.getFilenameContext() : {};
}

const agentHost: AgentHost = {
    version: pkg?.package?.version ?? 'dev',
    location: () => window.location.href,
    profile: currentProfile,
    async exportThread(url, options) {
        const profile = currentProfile()!;
        const route = classifyRoute(url, profile);
        const current = classifyRoute(window.location.href, profile);
        // The open thread page has the real title; other threads get what the API returns.
        const snapshot: SiteMetadata = current?.kind === 'thread' && current.id === route?.id
            ? (await getPageMetadata(window.location.href)).metadata
            : { title: options.title || 'Untitled', url, id: route?.id, tags: profile.metadata?.tags, date: formatDate(), downloaded: formatDate() };
        const result = await convertToMarkdown(url, { ...snapshot, url }, profile, options.signal ?? new AbortController().signal);
        const title = result.metadata.title || snapshot.title || 'untitled';
        const filename = applyFilenameTemplate(profile.filename.single, { title, id: route?.id, author: result.metadata.author, site: profile.site.id, date: formatDate() }) + '.md';
        if (options.download) {
            downloadMarkdown(result.markdown, filename);
            if (route?.id) {
                await markAsDownloaded(route.id, profile.site.id, title, 'single', snapshotOf(result.metadata));
                refreshMarks(profile.site.id, [route.id]);
            }
        }
        const { report, ...metadata } = result.metadata;
        return { markdown: result.markdown, filename, title, metadata, report: report as ExportReport | undefined };
    },
    async listRows() {
        const profile = currentProfile();
        if (!profile || classifyRoute(window.location.href, profile)?.kind !== 'listing') return null;
        const rows = openRows(profile);
        const done = new Set((await getDownloadHistory()).filter(record => record.site === profile.site.id).map(record => record.id));
        const known = await allHideKnowledge(profile.site.id);
        return rows.map(row => {
            const hidden = profile.hide.enabled ? decide(row, known, profile.hide, listAddress()).hidden : undefined;
            return {
                id: row.id, title: row.title, url: row.url, downloaded: done.has(row.id),
                ...(profile.replies?.enabled ? { replied: known.answered.has(row.id) } : {}),
                ...(hidden ? { hidden: hidden.by === 'reader' ? { by: hidden.by } : { by: hidden.by, rule: hidden.name, text: hidden.text } } : {}),
            };
        });
    },
    async replies() {
        const profile = currentProfile();
        if (!profile?.replies?.enabled) return null;
        const { checkedAt, replies, error } = await loadReplies(profile.site.id);
        return { checkedAt, items: replies, ...(error ? { error } : {}) };
    },
    async history(siteId) {
        return (await getDownloadHistory()).filter(record => record.site === siteId)
            .map(({ id, title, downloadedAt, type }) => ({ id, title, downloadedAt, type }));
    },
    async watch() {
        const profile = currentProfile();
        if (!profile?.watch) return null;
        return { enabled: profile.watch.enabled, intervalMinutes: profile.watch.interval_minutes, ...(await loadWatch())[profile.site.id] };
    },
    async changed(id) {
        const profile = currentProfile()!;
        const status = await recordCheck(id, profile.site.id, await fetchThreadState(id, createProfileFetcher(profile), profile));
        return status?.changed ?? true;
    },
    async downloadZip(items, type) {
        const profile = currentProfile()!;
        const context = { type: type ?? 'export', tagname: String(items.length), ...(type ? {} : listingName(profile)), site: profile.site.id, date: formatDate() };
        const used = new Set<string>();
        const files = items.map((item, index) => {
            const base = applyFilenameTemplate(profile.filename.batch_item, { ...context, id: item.id, title: item.title, index: String(index + 1).padStart(3, '0') });
            let name = `${base}.md`;
            if (used.has(name.toLowerCase())) name = `${base} [${item.id}].md`;
            used.add(name.toLowerCase());
            return { name, input: item.markdown };
        });
        const archive = `${applyFilenameTemplate(profile.filename.batch, context)}.zip`;
        initiateDownload(await downloadZip(files).blob(), archive);
        await markManyAsDownloaded(items.map(({ id, title, metadata }) => ({ id, title, ...snapshotOf(metadata) })), profile.site.id, 'batch');
        refreshMarks(profile.site.id, items.map(item => item.id));
        return archive;
    },
    delay: signal => configuredBatchDelay(signal ?? new AbortController().signal),
    async token(siteId) {
        return normalizeAgentSettings(await GM.getValue(AGENT_API_STORAGE_KEY, null)).sites[siteId]?.token;
    },
};
const agentApi = createAgentApi(agentHost);
let agentApiInstalled = false;

/** Defines window.markify on sites where the user enabled it (it stays until reload; a revoked token disables it). */
function installAgentApiOnce(): boolean {
    if (!agentApiInstalled) agentApiInstalled = installAgentApi(typeof unsafeWindow !== 'undefined' ? unsafeWindow : window, agentApi);
    return agentApiInstalled;
}

async function agentApiMenu(action: 'token' | 'disable', profile: AdapterConfig | undefined = currentProfile()): Promise<void> {
    if (!profile) {
        GM.notification({ text: 'Markify has no profile for this site.', title: 'Markify', timeout: 3000 });
        return;
    }
    const settings = normalizeAgentSettings(await GM.getValue(AGENT_API_STORAGE_KEY, null));
    if (action === 'disable') {
        delete settings.sites[profile.site.id];
        await GM.setValue(AGENT_API_STORAGE_KEY, settings);
        GM.notification({ text: `AI console API turned off for ${profile.site.name}; its token is revoked.`, title: 'Markify', timeout: 4000 });
        return;
    }
    // Never shown in the page (prompt/alert/DOM are readable by page scripts); it only goes to the clipboard.
    const token = settings.sites[profile.site.id]?.token ?? newAgentToken();
    settings.sites[profile.site.id] = { token, createdAt: settings.sites[profile.site.id]?.createdAt || new Date().toISOString() };
    await GM.setValue(AGENT_API_STORAGE_KEY, settings);
    agentApi.resetLock();
    // window.markify only exists on the site it is for; other sites get it on their next load.
    const installed = profile.site.id !== currentProfile()?.site.id || installAgentApiOnce();
    await GM.setClipboard(token, 'text');
    GM.notification({
        text: installed
            ? `AI console API on for ${profile.site.name}. Token copied; give it to your agent: await markify.connect(token)`
            : 'Token copied, but this page blocks window.markify. Reload and try again.',
        title: 'Markify',
        timeout: 6000,
    });
}

const loadWatch = async () => (await GM.getValue(WATCH_STORAGE_KEY, {})) as Record<string, WatchState>;
const storeWatch = async (siteId: string, state: WatchState | undefined) => GM.setValue(WATCH_STORAGE_KEY, { ...await loadWatch(), [siteId]: state });

/** Turns watch mode on or off for a site. Turning it on starts a round after the reload and clears an earlier stop. */
async function toggleWatch(profile: AdapterConfig): Promise<void> {
    const enabled = !profile.watch?.enabled;
    const overrides = await loadOverrides();
    const site = overrides.sites[profile.site.id];
    await saveOverrides({ ...overrides, sites: { ...overrides.sites, [profile.site.id]: { ...site, watch: { ...site?.watch, enabled } } } });
    if (enabled) await storeWatch(profile.site.id, {});
    GM.notification({
        text: formatMessage(enabled ? notifications.messages.watch_on : notifications.messages.watch_off, { site: profile.site.name, minutes: profile.watch?.interval_minutes }),
        title: pkg.package.strings.app_title, timeout: notifications.timeouts.long,
    });
    window.location.reload();
}

/** Looks once a minute whether a round is due. One tab of the site at a time does it. */
function startWatch(profile: AdapterConfig): void {
    const watch = profile.watch;
    if (!watch?.enabled) return;
    const site = profile.site.id;
    const signal = new AbortController().signal;
    const load = async () => (await loadWatch())[site] ?? {};
    const tick = () => navigator.locks.request(`${WATCH_STORAGE_KEY}:${site}`, { ifAvailable: true }, async lock => {
        if (!lock || !isDue(await load(), watch.interval_minutes, Date.now())) return;
        const state = await runWatchRound(profile, {
            fetcher: createProfileFetcher(profile),
            history: async () => (await getDownloadHistory()).filter(record => record.site === site),
            export: (hit, abort) => agentHost.exportThread(threadUrl(profile, hit.id)!, { title: hit.title, download: false, signal: abort }),
            save: async items => { await agentHost.downloadZip(items, 'watch'); },
            delay: abort => configuredBatchDelay(abort, profile),
            load, store: state => storeWatch(site, state).then(() => undefined), now: Date.now,
        }, signal);
        const text = state.stopped ? formatMessage(notifications.messages.watch_stopped, { site: profile.site.name, reason: state.stopped.message })
            : state.saved?.length ? formatMessage(notifications.messages.watch_saved, { site: profile.site.name, count: state.saved.length, titles: state.saved.map(item => item.title).join(', ') }) : '';
        if (text) GM.notification({ text, title: pkg.package.strings.app_title, timeout: notifications.timeouts.long });
    }).catch(error => console.error('[Markify] Watch round failed', error));
    void tick();
    setInterval(() => void tick(), 60_000);
}

/** A thread's canonical URL on its site, from the profile's source_url template. */
function threadUrl(profile: AdapterConfig, id: string): string | undefined {
    const template = profile.metadata?.source_url;
    return template ? interpolate(template, { base_url: profile.site.base_url, thread_id: id, topic_id: id }) : undefined;
}

/** The download history page, wired to storage, the site API and the export pipeline. */
function openHistory(): Promise<void> {
    const builtIn = Object.values(compiledConfig.adapters);
    const profileFor = (siteId: string) => getProfiles()[siteId] ?? compiledConfig.adapters[siteId];
    return showHistory({
        profiles: builtIn,
        currentSiteId: currentProfile()?.site.id,
        history: getDownloadHistory,
        check: (siteId, id) => fetchThreadState(id, createProfileFetcher(profileFor(siteId)), profileFor(siteId)),
        recordCheck: (siteId, id, state) => recordCheck(id, siteId, state),
        async redownload(record) {
            const url = threadUrl(profileFor(record.site), record.id);
            if (!url) throw new Error(`${record.site} has no thread URL template`);
            const { filename } = await agentHost.exportThread(url, { title: record.title, download: true });
            GM.notification({ text: formatMessage(notifications?.messages?.download_success || 'Downloaded {filename}', { filename }), title: 'Markify', timeout: 3000 });
        },
        async remove(siteId, id) {
            await removeDownload(id, siteId);
            const route = routeFor(window.location.href);
            if (route?.profileId === siteId && route.id === id) { threadMark?.clear(); threadMark = undefined; }
            void activeBatchManager?.refresh();
        },
        sourceUrl: (siteId, id) => threadUrl(profileFor(siteId), id),
        delay: signal => pause(notifications.delays.update_check, signal),
        notify: text => { GM.notification({ text, title: 'Markify', timeout: 3000 }); },
        async exportHistory() {
            const backup = await exportHistory();
            initiateDownload(new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }), `markify-download-history-${formatDate()}.json`);
            return backup.records.length;
        },
        importHistory: text => importHistory(text),
    });
}

/** Settings imports refuse a download history backup and say where it goes. */
function parseSettingsBackup(text: string): unknown {
    const value = JSON.parse(text);
    if (isHistoryBackup(value)) throw new Error(t('This is a download history backup, not settings. Import it on the 📜 Download History page.', '这是下载记录备份，不是设置。请在“📜 下载记录”页面导入。'));
    return value;
}

/** The settings page, wired to the real storage and actions. */
function openSettings(): Promise<void> {
    const builtIn = Object.values(compiledConfig.adapters);
    return showSettings({
        profiles: builtIn,
        // Also on a site the user turned off, so it can be turned back on.
        currentSiteId: builtIn.find(profile => profile.site.origins.includes(window.location.origin))?.site.id,
        loadOverrides,
        saveOverrides,
        exportSettings,
        importSettings,
        hidden: async siteId => hiddenThreads(await loadMarks(), siteId),
        hiddenListMax: ui.ui.hidden.list_max,
        openList,
        showAgain: thread => markThread(thread.site, thread.id, thread.title, false),
        threadUrl: (siteId, id) => threadUrl(compiledConfig.adapters[siteId], id),
        agentEnabled: async siteId => !!(await agentHost.token(siteId)),
        agentCopyToken: siteId => agentApiMenu('token', getProfiles()[siteId] ?? compiledConfig.adapters[siteId]),
        agentRevoke: siteId => agentApiMenu('disable', getProfiles()[siteId] ?? compiledConfig.adapters[siteId]),
        history: getDownloadHistory,
        clearHistory: siteId => (siteId ? clearSiteHistory(siteId) : clearHistory()),
        async resetButtonPosition() {
            await GM.deleteValue('markify_button_x');
            await GM.deleteValue('markify_button_y');
            const toolbar = document.querySelector<HTMLElement>('#markify-container');
            if (toolbar) Object.assign(toolbar.style, { left: '', top: ui?.ui?.position?.default_top || '20px', right: ui?.ui?.position?.default_right || '20px' });
        },
        copy: text => GM.setClipboard(text, 'text'),
        notify: text => { GM.notification({ text, title: pkg?.package?.strings?.app_title || 'Markify', timeout: notifications?.timeouts?.short || 2000 }); },
        reload: () => window.location.reload(),
        openHistory: () => { void openHistory(); },
    });
}

/**
 * Main entry point
 */
(async function main() {
    if (document.readyState === 'loading') {
        await new Promise(resolve => {
            document.addEventListener('DOMContentLoaded', resolve);
        });
    }

    await initializeConfig();
    configureHistoryProfiles(Object.values(getProfiles()));

    // Register menu commands
    GM.registerMenuCommand(pkg?.package?.menu?.settings || '⚙️ Settings', () => {
        void openSettings().catch(error => console.error('[Markify] Settings failed to open', error));
    });

    GM.registerMenuCommand(pkg?.package?.menu?.stats || '📊 View Stats', async () => {
        const count = await GM.getValue('markify_stats', 0) as number;
        const { getDownloadStats } = await import('./utils/download-history');
        const stats = await getDownloadStats();

        GM.notification({
            text: formatMessage(notifications?.messages?.stats_summary || 'Total: {total} | Single: {single} | Batch: {batch} | Tracked: {tracked}', {
                total: count,
                single: stats.single,
                batch: stats.batch,
                tracked: stats.total,
            }),
            title: pkg?.package?.strings?.app_title_stats || 'Markify Stats',
            timeout: notifications?.timeouts?.long || 5000,
        });
    });

    GM.registerMenuCommand(pkg?.package?.menu?.history || '📜 Download History', () => openHistory().catch(error => console.error('[Markify] History failed to open', error)));

    GM.registerMenuCommand(pkg?.package?.menu?.clear_history || '🗑️ Clear History', async () => {
        if (confirm(notifications?.messages?.clear_history_confirm || 'Clear download history?')) {
            const { clearHistory } = await import('./utils/download-history');
            await clearHistory();
            GM.notification({
                text: notifications?.messages?.history_cleared || 'History cleared',
                title: pkg?.package?.strings?.app_title || 'Markify',
                timeout: notifications?.timeouts?.short || 2000,
            });
        }
    });

    GM.registerMenuCommand(pkg?.package?.menu?.reset_stats || '🔄 Reset Stats', async () => {
        await GM.setValue('markify_stats', 0);
        GM.notification({
            text: notifications?.messages?.stats_reset || 'Stats reset',
            title: pkg?.package?.strings?.app_title || 'Markify',
            timeout: notifications?.timeouts?.short || 2000,
        });
    });

    GM.registerMenuCommand('📤 Export Configuration', async () => {
        await GM.setClipboard(await exportSettings(await loadOverrides()), 'text');
        GM.notification({ text: 'Settings copied to the clipboard. The download history is not included: export it on the Download History page.', title: 'Markify', timeout: 4000 });
    });

    GM.registerMenuCommand('📥 Import Configuration', async () => {
        const value = prompt('Paste exported Markify configuration JSON:');
        if (!value) return;
        try {
            await importSettings(parseSettingsBackup(value));
            GM.notification({ text: 'Configuration saved. Reloading the page.', title: 'Markify', timeout: 2000 });
            window.location.reload();
        } catch (error) {
            GM.notification({ text: `Invalid configuration: ${error instanceof Error ? error.message : String(error)}`, title: 'Markify', timeout: 5000 });
        }
    });

    GM.registerMenuCommand('↩️ Reset Current Site Configuration', async () => {
        const route = routeFor(window.location.href);
        if (!route) return;
        await resetOverridesForSite(route.profileId);
        GM.notification({ text: `Reset ${route.profileId} configuration. Reloading the page.`, title: 'Markify', timeout: 2000 });
        window.location.reload();
    });

    GM.registerMenuCommand('🤖 AI Console API: copy token (turns it on for this site)', () => agentApiMenu('token'));
    GM.registerMenuCommand('🤖 AI Console API: turn off and revoke token (this site)', () => agentApiMenu('disable'));
    const agentSite = currentProfile();
    if (agentSite && await agentHost.token(agentSite.site.id)) installAgentApiOnce();
    if (agentSite?.hide.enabled) GM.registerMenuCommand(pkg.package.menu.hide_thread, () => toggleHidden().catch(error => console.error('[Markify] Hiding the thread failed', error)));
    if (agentSite?.watch) GM.registerMenuCommand(agentSite.watch.enabled ? pkg.package.menu.watch_off : pkg.package.menu.watch_on, () => toggleWatch(agentSite));

    // Create download button
    await createDownloadButton();

    const navigation = new NavigationController<ActiveRoute>({
        window,
        resolve: url => {
            const route = classifyRegistryRoute(url, getProfiles());
            if (!route) return null;
            return { ...route, pollMs: getProfiles()[route.profileId].runtime.poll_ms };
        },
        onRoute: route => { void activateRoute(route).catch(error => console.error('[Markify] Route activation failed', error)); },
        onError: error => console.error('[Markify] Route classification failed', error),
    });
    navigation.start();
    if (agentSite) startWatch(agentSite);

    console.log('[Markify] Ready.');
})();
