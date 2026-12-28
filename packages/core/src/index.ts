/**
 * @markify/core — Platform-agnostic conversion engine
 *
 * Shared by:
 * - @markify/userscript (browser Tampermonkey)
 * - @markify/cli (terminal)
 * - @markify/mcp (MCP server for AI agents)
 */

// Main converter
export { convert } from './converter';

// Configuration
export {
    getConfig,
    setConfig,
    getAdapterConfig,
    extractIdFromUrl,
    interpolate,
} from './config';
export type { AdapterConfig, MarkifyConfig } from './config';

// Reader (API-based conversion)
export { fetchViaJinaReader, hasSiteApi } from './reader';
export type { ReaderConfig, ReaderResult } from './reader';

// Types
export type {
    ConvertOptions,
    ConvertResult,
    ConvertStrategy,
    ConversionConfig,
    SiteMetadata,
    ThreadState,
    ExportReport,
    MinimalDocument,
    MinimalElement,
    HttpFetcher,
    FetchOptions,
    FetchResponse,
    ApiConversionContext,
} from './types';

// Adapters
export {
    findSiteAdapter,
    matchesPattern,
    builtInAdapters,
    getBuiltInAdapters,
    listAdapters,
    fetchUSCardForumContent,
    fetchDiscourseRawContent,
    fetch1Point3AcresContent,
    fetchForumApiContent,
    parseForumDate,
} from './adapters';
export { createProfileAdapter, getProfileAdapters, findProfileAdapter, contentEngines, fetchThreadState } from './adapters/engines';
export { fetchThreadList, matchWatchRules } from './adapters/watch';
export type { ListedThread, WatchConfig, WatchHit } from './adapters/watch';
export { fetchOwnReplies } from './adapters/replies';
export type { OwnReplies, OwnReply, RepliesConfig } from './adapters/replies';
export { fetchFirstPost, matchHideRules, rulesNeedPosts, usedOn } from './adapters/hide';
export type { HideAnswer, HideConfig, HideHit, HideRules } from './adapters/hide';
export { RuleSyntaxError, comparable, evaluateRule, fieldsOf, formatRule, group, operatorsFor, parseRule, readCount, rowFieldNames, ruleFieldNames, ruleFields, ruleOperators, valueFor } from './rules';
export type { RowField, RuleField, RuleNode, RuleOperator, RuleTest, ThreadFacts } from './rules';
export { classifyRoute, classifyRegistryRoute } from './adapters/routes';
export type { SiteAdapter } from './adapters/base';
export { ConversionError, stopsBatch } from './errors';
export { describeGaps } from './report';
export { updateSnapshot, snapshotSource } from './snapshot';
export type { SnapshotChanges, SnapshotRules, SnapshotTexts } from './snapshot';

// Templates
export {
    replacePlaceholders,
    applyCommentTemplate,
    applyDocumentTemplate,
    defaultTemplates,
} from './templates';
export type { MarkdownTemplates } from './templates';

// Utilities
export {
    sanitizeFilename,
    formatDate,
    generateFrontmatter,
    extractMainContent,
    formatMessage,
} from './utils';

export { applyFilenameTemplate } from './utils/filename';
export type { FilenameContext } from './utils/filename';

export { Logger, LogLevel, logger, batchLogger, adapterLogger, routeLogsToStderr } from './utils/logger';

export { getUserAgent, pauseBetweenRequests, sleep, buildHeaders, responseText, toolFetcher, fetchPage } from './utils/http';
export type { DelayConfig } from './utils/http';
