/**
 * Markify settings page: an in-page dialog (Tampermonkey menu → ⚙️ Settings)
 * for the options that actually drive exports. It edits the validated user
 * overrides (markify_overrides_v1): per site or for all sites, an empty field
 * inherits. It also manages the AI console API, download history and the
 * configuration file.
 *
 * The dialog lives in a shadow root so page styles cannot break it, and its
 * buttons ignore synthetic clicks, so page scripts cannot press them. No secret
 * is ever rendered: tokens only go to the clipboard.
 */
import { applyFilenameTemplate } from '@markify/core';
import type { AdapterConfig } from '@markify/core';
import { formatRuleList, hideLimits, mergeHideRules, parseRuleList, repliesLimits, type UserOverrides } from '@markify/core/config';
import { DIALOG_STYLE as STYLE, escape, mountDialog, t } from './dialog';
import { isHistoryBackup } from './utils/download-history';
import type { HiddenThread } from './hide';
import { RuleEditor, newRuleId, type OpenList, type Rule } from './rule-editor';

export interface HistoryEntry { id: string; site: string; title: string; downloadedAt: string; type: string }

/** What the page needs from the userscript; main.ts supplies the real ones. */
export interface SettingsHost {
    /** Built-in profiles, before user overrides: the defaults fields fall back to. */
    profiles: AdapterConfig[];
    /** The site of the open page, selected first. */
    currentSiteId?: string;
    loadOverrides(): Promise<UserOverrides>;
    /** Validates and stores; throws with the reason when invalid. */
    saveOverrides(next: unknown): Promise<void>;
    /** The backup text: these settings, and the threads hidden by hand. */
    exportSettings(overrides: object): Promise<string>;
    /** Stores a parsed backup; throws with the reason when invalid. */
    importSettings(value: unknown): Promise<void>;
    /** Threads hidden by hand, newest first; how many of them the page lists. */
    hidden(siteId?: string): Promise<HiddenThread[]>;
    hiddenListMax: number;
    /** The list the page is opened on, to show there what a rule would hide. */
    openList(): Promise<OpenList | undefined>;
    showAgain(thread: HiddenThread): Promise<void>;
    threadUrl(siteId: string, id: string): string | undefined;
    agentEnabled(siteId: string): Promise<boolean>;
    agentCopyToken(siteId: string): Promise<void>;
    agentRevoke(siteId: string): Promise<void>;
    history(): Promise<HistoryEntry[]>;
    clearHistory(siteId?: string): Promise<void>;
    resetButtonPosition(): Promise<void>;
    /** Opens the download history page. */
    openHistory(): void;
    copy(text: string): Promise<void>;
    notify(text: string): void;
    reload(): void;
}

type Layer = Record<string, any>;
const TEMPLATE_BLOCKS = ['document', 'frontmatter', 'comments_header', 'comment', 'reply', 'replies_gap', 'supplement'] as const;
const FILENAMES = ['single', 'batch_item', 'batch'] as const;
const SAMPLE = { title: '示例标题 Example', id: '12345', author: 'author', date: '2026-01-01', index: '001', type: 'category', tagname: 'tag' };

const L = {
    title: t('Markify Settings', 'Markify 设置'),
    scope: t('Applies to', '应用于'),
    allSites: t('All sites (defaults)', '所有站点（默认）'),
    thisSite: t('this page', '当前页面'),
    enabled: t('Enable Markify on this site', '在此站点启用 Markify'),
    enabledHint: t('Off: no buttons or checkboxes here until you turn it back on (the menu stays).', '关闭后此站点不显示按钮和复选框（菜单仍可用）。'),
    replies: t('Threads I replied to', '我回复过的帖子'),
    repliesOn: t('Mark them on lists', '在列表上标出'),
    on: t('On', '开'),
    off: t('Off', '关'),
    repliesIcon: t('Mark', '标记图标'),
    repliesNumbers: {
        max_shown: t('Replies shown on the card', '卡片上显示几条回复'),
        refresh_minutes: t('Read again after (minutes)', '隔多久重新读取（分钟）'),
        retry_minutes: t('Wait after a rate limit (minutes)', '被限流后等多久（分钟）'),
        max_pages: t('Pages read the first time', '首次读取几页'),
        excerpt_length: t('Characters kept per reply', '每条回复保留多少字'),
    } satisfies Record<keyof typeof repliesLimits, string>,
    repliesHint: t('Hover or tap the mark to read your replies. They are read from the site and kept on this device only.', '悬停或点一下标记可看你的回复。内容从网站读取，只保存在这台设备上。'),
    hide: t('Hide threads', '隐藏帖子'),
    hideHint: t('🙈 on a row hides that thread. Hidden threads are counted in the panel at the bottom right of a list; click there to see them with the reason and bring them back.', '点帖子旁的 🙈 就不再显示它。列表右下角会写隐藏了几个，点一下能看到它们和隐藏的原因，也能恢复。'),
    hideOn: t('Hide button and rules', '隐藏按钮和规则'),
    hideIcon: t('Button', '按钮图标'),
    hideNumbers: {
        max_reads: t('Posts read per visit to a list', '每次打开列表最多读几个帖子'),
        retry_minutes: t('Wait after a rate limit (minutes)', '被限流后等多久（分钟）'),
    } satisfies Record<keyof typeof hideLimits, string>,
    readsHint: t('Only for rules that look at the first post, and only when the list leaves the answer open: one request per thread, once. 0 = never.', '只有条件里用到正文的规则才会读，而且只在列表上看不出结果时读：每个帖子请求一次，读过的不再读。0 = 不读。'),
    rules: t('Rules', '规则'),
    rulesHint: t('A thread that meets a rule is hidden, unless you replied to it or chose to always show it.', '符合规则的帖子会隐藏。你回复过的，或选了“一直显示”的，不会隐藏。'),
    rulesAllSites: t('Rules made here work on every site.', '这里建的规则对所有站点有效。'),
    ruleAdd: t('Add a rule', '添加规则'),
    rulesCopy: t('Copy these rules', '复制这些规则'),
    rulesPaste: t('Add copied rules', '导入规则'),
    rulesPasteHint: t('Paste copied rules here. A rule with the same name is replaced. Nothing is stored until you save.', '在此粘贴复制的规则。同名的规则会被替换，点保存后才生效。'),
    rulesShare: t('Copy or paste rules', '导出和导入规则'),
    rulesCopied: (count: number) => t(`${count} rules copied`, `已复制 ${count} 条规则`),
    rulesPasted: (count: number) => t(`${count} rules added. Save to use them.`, `已导入 ${count} 条规则，点保存后生效。`),
    ruleIncomplete: t('A rule needs a name and at least one condition.', '规则要有名称，并且至少填一个条件。'),
    hiddenList: (count: number) => t(`Threads you hid (${count})`, `你手动隐藏的帖子（${count}）`),
    hiddenMore: (count: number) => t(`${count} older ones are not listed`, `还有更早的 ${count} 个没有列出`),
    showAgain: t('Show again', '恢复显示'),
    filenames: t('File names', '文件名'),
    single: t('Single thread', '单个帖子'),
    batchItem: t('File inside a ZIP', 'ZIP 内的文件'),
    batch: t('ZIP archive', 'ZIP 压缩包'),
    inherit: t('Empty = use', '留空 = 使用'),
    preview: t('Preview', '预览'),
    placeholders: t('Placeholders', '可用占位符'),
    network: t('Network', '网络'),
    timeout: t('Request timeout (seconds)', '请求超时（秒）'),
    templates: t('Templates (advanced)', '模板（高级）'),
    templatesHint: t('Empty = the built-in template shown in grey.', '留空 = 使用灰色显示的内置模板。'),
    agent: t('AI Console API', 'AI 控制台 API'),
    agentOn: t('On: agents with this site\'s token can export through window.markify.', '已开启：持有本站令牌的 AI 可通过 window.markify 导出。'),
    agentOff: t('Off.', '已关闭。'),
    agentCopy: t('Copy token (turns it on)', '复制令牌（同时开启）'),
    agentRevoke: t('Turn off and revoke', '关闭并吊销令牌'),
    history: t('Download history', '下载记录'),
    historyCount: (all: number, site?: number) => site === undefined ? t(`${all} downloads`, `共 ${all} 条`) : t(`${site} on this site, ${all} in total`, `本站 ${site} 条，共 ${all} 条`),
    clearSite: t('Clear this site', '清除本站记录'),
    clearAll: t('Clear all', '清除全部记录'),
    manageHistory: t('Manage and check for updates…', '管理与检查更新…'),
    resetButton: t('Reset button position', '重置按钮位置'),
    config: t('Settings backup', '设置备份'),
    configHint: t('The settings on this page and the threads you hid. Importing adds hidden threads to those already here. The download history is backed up separately, on the Download History page.', '包含本页的设置和你手动隐藏的帖子，导入时隐藏的帖子会合并。下载记录单独备份，在“下载记录”页面导出/导入。'),
    historyBackup: t('Back up download history…', '备份下载记录…'),
    export: t('Copy settings (JSON)', '复制设置（JSON）'),
    import: t('Import settings', '导入设置'),
    importHint: t('Paste copied settings JSON here, then Import settings', '在此粘贴复制的设置 JSON，然后点“导入设置”'),
    notSettings: t('This is a download history backup, not settings. Import it on the Download History page.', '这是下载记录备份，不是设置。请在“下载记录”页面导入。'),
    resetSite: t('Reset this site', '重置本站设置'),
    resetAll: t('Reset everything', '重置全部设置'),
    cancel: t('Cancel', '取消'),
    save: t('Save and reload', '保存并刷新'),
    saved: t('Settings saved', '设置已保存'),
    confirmClearAll: t('Clear the whole download history?', '确定清除全部下载记录？'),
    confirmResetAll: t('Reset every setting to the defaults?', '确定将所有设置恢复默认？'),
    copied: t('Settings copied to the clipboard (without the download history)', '设置已复制到剪贴板（不含下载记录）'),
    done: t('Done', '完成'),
};

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value ?? null));

/** Drops empty values so a layer only holds what the user actually set. */
function prune(layer: Layer): Layer {
    const out: Layer = {};
    for (const [key, value] of Object.entries(layer)) {
        if (value === undefined || value === '' || value === null) continue;
        if (typeof value === 'object' && !Array.isArray(value)) {
            const inner = prune(value);
            if (Object.keys(inner).length) out[key] = inner;
        } else out[key] = value;
    }
    return out;
}


/** Opens the settings dialog; resolves once it is shown. */
export async function showSettings(host: SettingsHost): Promise<void> {
    const saved = await host.loadOverrides();
    const draft: { global: Layer; sites: Record<string, Layer> } = { global: clone(saved.global), sites: clone(saved.sites) };
    const profiles = host.profiles;
    let scope = profiles.some(profile => profile.site.id === host.currentSiteId) ? host.currentSiteId! : '';

    const { root, close } = mountDialog('markify-settings');

    /** Which rules, and whether the list of hidden threads, stand open; drawing the form again keeps them so. */
    const openRules = new Set<string>();
    let openHidden = false;
    let editor: RuleEditor | undefined;
    const openList = await host.openList();

    const layerOf = (id: string): Layer => (id ? (draft.sites[id] ??= {}) : draft.global);
    const profileOf = (id: string) => profiles.find(profile => profile.site.id === id);

    /** What an empty field falls back to: the global override, then the profile default. */
    const inherited = (id: string, read: (layer: Layer) => unknown, fromProfile: (profile: AdapterConfig) => unknown): string => {
        if (id) {
            const global = read(draft.global);
            if (global !== undefined && global !== '') return String(global);
            return String(fromProfile(profileOf(id)!) ?? '');
        }
        // A site without the feature has no say in its default.
        const values = [...new Set(profiles.map(fromProfile).filter(value => value !== undefined).map(String))];
        return values.length === 1 ? values[0] : t('each site\'s default', '各站点默认值');
    };

    const placeholder = (value: string) => escape(`${L.inherit} ${value}`);
    /** What an empty field of `[replies]` or `[hide]` falls back to. */
    const fallback = (group: 'replies' | 'hide', key: string) => inherited(scope, l => l[group]?.[key], p => (p[group] as Layer | undefined)?.[key]);

    function switchRow(group: 'replies' | 'hide', label: string, own: Layer): string {
        const state = fallback(group, 'enabled');
        const inheritedName = ({ true: L.on, false: L.off } as Record<string, string>)[state] ?? state;
        const option = (value: string, text: string) => `<option value="${value}" ${String(own.enabled ?? '') === value ? 'selected' : ''}>${escape(text)}</option>`;
        return `<label class="row"><span>${label}</span><select data-field="${group}.enabled" data-type="boolean">${option('', `${L.inherit} ${inheritedName}`)}${option('true', L.on)}${option('false', L.off)}</select></label>`;
    }
    const iconRow = (group: 'replies' | 'hide', label: string, own: Layer) =>
        `<label class="row"><span>${label}</span><input type="text" data-field="${group}.icon" value="${escape(own.icon)}" placeholder="${placeholder(fallback(group, 'icon'))}"></label>`;
    const numberRows = <K extends string>(group: 'replies' | 'hide', limits: Record<K, { min: number; max: number }>, labels: Record<K, string>, own: Layer) =>
        (Object.keys(limits) as K[]).map(key => `<label class="row"><span>${labels[key]}</span><input type="number" step="1" min="${limits[key].min}" max="${limits[key].max}"
            data-field="${group}.${key}" data-type="number" value="${escape(own[key])}" placeholder="${placeholder(fallback(group, key))}"></label>`).join('');

    function repliesSection(own: Layer): string {
        return `<section><h3>${L.replies}</h3><p class="hint">${L.repliesHint}</p>
            ${switchRow('replies', L.repliesOn, own)}${iconRow('replies', L.repliesIcon, own)}${numberRows('replies', repliesLimits, L.repliesNumbers, own)}</section>`;
    }

    /** Rules made for all sites, seen from one of them. */
    const rulesBelow = (id: string): Record<string, Rule> => (id ? mergeHideRules({}, draft.global.hide?.rules) : {});

    function hideSection(own: Layer, hidden: readonly HiddenThread[]): string {
        const listed = hidden.slice(0, host.hiddenListMax);
        const entry = ({ site, id, title }: HiddenThread) => {
            const url = host.threadUrl(site, id);
            const name = escape(title || id);
            return `<li>${url ? `<a href="${escape(url)}" target="_blank" rel="noopener">${name}</a>` : `<span>${name}</span>`}<button data-action="show-again" data-site="${escape(site)}" data-id="${escape(id)}">${L.showAgain}</button></li>`;
        };
        return `<section><h3>${L.hide}</h3><p class="hint">${L.hideHint}</p>
            ${switchRow('hide', L.hideOn, own)}${iconRow('hide', L.hideIcon, own)}
            <h4>${L.rules}</h4><p class="hint">${L.rulesHint}${scope ? '' : ` ${L.rulesAllSites}`}</p>
            <div data-rules></div>
            <div class="buttons"><button data-action="rule-add">${L.ruleAdd}</button></div>
            <details data-list="rules"><summary>${L.rulesShare}</summary><div class="buttons"><button data-action="rules-copy">${L.rulesCopy}</button></div>
                <textarea data-input="rules" spellcheck="false" aria-label="${escape(L.rulesPaste)}" placeholder="${escape(L.rulesPasteHint)}"></textarea>
                <div class="buttons"><button data-action="rules-paste">${L.rulesPaste}</button></div></details>
            ${numberRows('hide', hideLimits, L.hideNumbers, own)}<p class="hint">${L.readsHint}</p>
            ${hidden.length ? `<details ${openHidden ? 'open' : ''} data-list="hidden"><summary>${L.hiddenList(hidden.length)}</summary><ul class="threads">${listed.map(entry).join('')}</ul>
                ${hidden.length > listed.length ? `<p class="hint">${L.hiddenMore(hidden.length - listed.length)}</p>` : ''}</details>` : ''}</section>`;
    }

    /** Rules that were added and left empty are dropped; half a rule is an error. */
    function checkRules(): void {
        const problem = editor?.problem();
        if (problem) throw new Error(problem);
        for (const [site, layer] of [['', draft.global] as const, ...Object.entries(draft.sites)]) {
            const rules: Record<string, Rule> = layer.hide?.rules ?? {};
            const below = rulesBelow(site);
            for (const [id, rule] of Object.entries(rules)) {
                if (!rule.pages || below[id]) continue;
                if (!rule.name && !rule.when) delete rules[id];
                else if (!rule.name || !rule.when) throw new Error(L.ruleIncomplete);
            }
        }
    }
    /** The whole rules of the current scope, as they are handed on. */
    const ownRules = () => Object.values((layerOf(scope).hide?.rules ?? {}) as Record<string, Rule>)
        .flatMap(({ enabled = true, name, when, pages = [] }) => (name && when ? [{ enabled, name, when, pages }] : []));

    async function render(): Promise<void> {
        const layer = layerOf(scope);
        const profile = scope ? profileOf(scope) : undefined;
        const history = await host.history();
        const hidden = await host.hidden(scope || undefined);
        const agentOn = scope ? await host.agentEnabled(scope) : false;

        const filenameRows = FILENAMES.map(key => {
            const label = { single: L.single, batch_item: L.batchItem, batch: L.batch }[key];
            const fallback = inherited(scope, l => l.filename?.[key], p => p.filename[key]);
            const keys = key === 'batch' ? 'site, type, id, date, tagname' : `title, author, id, date, site${key === 'batch_item' ? ', index' : ''}`;
            return `<label class="row"><span>${label}</span><span>
                <input type="text" data-field="filename.${key}" value="${escape(layer.filename?.[key])}" placeholder="${escape(`${L.inherit} ${fallback}`)}">
                <div class="hint">${L.placeholders}: ${keys.split(', ').map(k => `{${k}}`).join(' ')}</div>
                <div class="hint">${L.preview}: <span class="preview" data-preview="${key}"></span></div></span></label>`;
        }).join('');

        const blocks = profile ? TEMPLATE_BLOCKS.filter(block => (profile as any)[block]?.template) : [];
        const templates = blocks.length ? `<section><details><summary>${L.templates}</summary><p class="hint">${L.templatesHint}</p>
            ${blocks.map(block => `<label class="row"><span>${block}</span><textarea data-field="${block}.template" placeholder="${escape((profile as any)[block].template)}">${escape(layer[block]?.template)}</textarea></label>`).join('')}
            </details></section>` : '';

        const fallbackMs = inherited(scope, l => l.runtime?.timeout_ms, p => p.runtime.timeout_ms);
        const timeoutFallback = /^\d+$/.test(fallbackMs) ? String(Number(fallbackMs) / 1000) : fallbackMs;
        const replies = !scope || profile?.replies ? repliesSection(layer.replies ?? {}) : '';
        const siteCount = scope ? history.filter(entry => entry.site === scope).length : undefined;
        root.innerHTML = `<style>${STYLE}</style>
            <div class="overlay" part="overlay"><div class="panel" role="dialog" aria-modal="true" aria-label="${escape(L.title)}">
            <header><h2>⚙️ ${L.title}</h2>
                <label class="check">${L.scope}
                <select data-action="scope">
                    <option value="">${L.allSites}</option>
                    ${profiles.map(p => `<option value="${escape(p.site.id)}" ${p.site.id === scope ? 'selected' : ''}>${escape(p.site.name)}${p.site.id === host.currentSiteId ? ` (${L.thisSite})` : ''}</option>`).join('')}
                </select></label>
            </header>
            <main>
                ${scope ? `<section><label class="check"><input type="checkbox" data-field="enabled" ${layer.enabled === false ? '' : 'checked'}> ${L.enabled}</label>
                    <p class="hint">${L.enabledHint}</p></section>` : ''}
                <section><h3>${L.filenames}</h3>${filenameRows}</section>
                <section><h3>${L.network}</h3>
                    <label class="row"><span>${L.timeout}</span><input type="number" min="1" max="120" step="1" data-field="runtime.timeout_ms"
                        value="${layer.runtime?.timeout_ms ? layer.runtime.timeout_ms / 1000 : ''}" placeholder="${escape(`${L.inherit} ${timeoutFallback}`)}"></label>
                </section>
                ${hideSection(layer.hide ?? {}, hidden)}
                ${replies}
                ${scope ? `<section><h3>${L.agent}</h3><p class="hint" data-status="agent">${agentOn ? L.agentOn : L.agentOff}</p>
                    <div class="buttons"><button data-action="agent-copy">${L.agentCopy}</button>${agentOn ? `<button class="danger" data-action="agent-revoke">${L.agentRevoke}</button>` : ''}</div></section>` : ''}
                <section><h3>${L.history}</h3><p class="hint" data-status="history">${L.historyCount(history.length, siteCount)}</p>
                    <div class="buttons">${scope ? `<button data-action="clear-site">${L.clearSite}</button>` : ''}
                    <button class="danger" data-action="clear-all">${L.clearAll}</button><button data-action="reset-button">${L.resetButton}</button><button class="primary" data-action="open-history">${L.manageHistory}</button></div></section>
                ${templates}
                <section><h3>${L.config}</h3><p class="hint">${L.configHint}</p>
                    <div class="buttons"><button data-action="export">${L.export}</button>
                    ${scope ? `<button data-action="reset-site">${L.resetSite}</button>` : ''}<button class="danger" data-action="reset-all">${L.resetAll}</button></div>
                    <textarea data-input="import" placeholder="${escape(L.importHint)}"></textarea>
                    <div class="buttons"><button data-action="import">${L.import}</button><button data-action="open-history">${L.historyBackup}</button></div>
                </section>
            </main>
            <footer><span class="error" role="alert"></span><button data-action="cancel">${L.cancel}</button><button class="primary" data-action="save">${L.save}</button></footer>
            </div></div>`;
        editor = new RuleEditor({
            container: root.querySelector<HTMLElement>('[data-rules]')!, inherited: rulesBelow(scope), own: { ...layer.hide?.rules },
            list: !scope || scope === host.currentSiteId ? openList : undefined, open: openRules,
        });
        updatePreviews();
    }

    /** Copies the form into the draft layer of the current scope. */
    function collect(): void {
        const layer = layerOf(scope);
        for (const input of Array.from(root.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>('[data-field]'))) {
            const [group, key] = input.dataset.field!.split('.');
            let value: unknown = input instanceof HTMLInputElement && input.type === 'checkbox' ? (input.checked ? undefined : false) : input.value.trim();
            if (value !== '' && input.dataset.type === 'number') value = Number(value);
            if (value !== '' && input.dataset.type === 'boolean') value = value === 'true';
            if (group === 'runtime' && value !== '') value = Math.round(Number(value) * 1000);
            if (key) layer[group] = { ...(layer[group] ?? {}), [key]: value };
            else layer[group] = value;
        }
        layer.hide = { ...layer.hide, rules: editor!.collect() };
        openHidden = root.querySelector<HTMLDetailsElement>('[data-list="hidden"]')?.open ?? false;
        const pruned = prune(layer);
        if (scope) {
            if (Object.keys(pruned).length) draft.sites[scope] = pruned; else delete draft.sites[scope];
        } else draft.global = pruned;
    }

    function updatePreviews(): void {
        const site = scope || profiles[0]?.site.id || 'site';
        for (const key of FILENAMES) {
            const input = root.querySelector<HTMLInputElement>(`[data-field="filename.${key}"]`);
            const target = root.querySelector(`[data-preview="${key}"]`);
            if (!input || !target) continue;
            const template = input.value.trim() || (scope ? (draft.global.filename?.[key] || profileOf(scope)!.filename[key]) : profileOf(site)?.filename[key] ?? '{title}');
            try {
                target.textContent = applyFilenameTemplate(template, { ...SAMPLE, site }) + (key === 'batch' ? '.zip' : '.md');
            } catch (error) {
                target.textContent = error instanceof Error ? error.message : String(error);
            }
        }
    }

    const fail = (error: unknown) => {
        const box = root.querySelector('.error');
        if (box) box.textContent = error instanceof Error ? error.message : String(error);
    };
    const overrides = () => ({ schema_version: 1, global: prune(draft.global), sites: Object.fromEntries(Object.entries(draft.sites).map(([id, layer]) => [id, prune(layer)]).filter(([, layer]) => Object.keys(layer as Layer).length)) });

    async function act(action: string, target: HTMLElement): Promise<void> {
        switch (action) {
            case 'cancel': close(); return;
            case 'save':
                collect();
                checkRules();
                await host.saveOverrides(overrides());
                host.notify(L.saved);
                close();
                host.reload();
                return;
            case 'rule-add': {
                collect();
                const id = newRuleId();
                const layer = layerOf(scope);
                layer.hide = { ...layer.hide, rules: { ...layer.hide?.rules, [id]: { name: '', when: '', pages: [] } } };
                openRules.add(id);
                await render();
                editor!.focus(id);
                return;
            }
            case 'rules-copy': {
                collect();
                checkRules();
                const rules = ownRules();
                if (rules.length) await host.copy(formatRuleList(rules));
                host.notify(L.rulesCopied(rules.length));
                return;
            }
            case 'rules-paste': {
                const added = parseRuleList(root.querySelector<HTMLTextAreaElement>('[data-input="rules"]')!.value);
                collect();
                const layer = layerOf(scope);
                const rules: Record<string, Rule> = { ...layer.hide?.rules };
                for (const rule of added) rules[Object.keys(rules).find(id => rules[id].pages && rules[id].name === rule.name) ?? newRuleId()] = rule;
                layer.hide = { ...layer.hide, rules };
                await render();
                host.notify(L.rulesPasted(added.length));
                return;
            }
            case 'show-again': {
                const { site, id } = target.dataset;
                const thread = (await host.hidden(site)).find(entry => entry.id === id);
                if (thread) await host.showAgain(thread);
                break;
            }
            case 'agent-copy': await host.agentCopyToken(scope); break;
            case 'agent-revoke': await host.agentRevoke(scope); break;
            case 'clear-site': await host.clearHistory(scope); break;
            case 'clear-all': if (!confirm(L.confirmClearAll)) return; await host.clearHistory(); break;
            case 'reset-button': await host.resetButtonPosition(); host.notify(L.done); return;
            case 'open-history': close(); host.openHistory(); return;
            case 'export': collect(); checkRules(); await host.copy(await host.exportSettings(overrides())); host.notify(L.copied); return;
            case 'import': {
                const text = root.querySelector<HTMLTextAreaElement>('[data-input="import"]')!.value;
                const parsed = JSON.parse(text);
                if (isHistoryBackup(parsed)) throw new Error(L.notSettings);
                await host.importSettings(parsed);
                host.notify(L.saved);
                close();
                host.reload();
                return;
            }
            case 'reset-site':
                // Only this site's stored settings go; unsaved edits elsewhere are dropped with the reload.
                await host.saveOverrides({ ...saved, sites: Object.fromEntries(Object.entries(saved.sites).filter(([id]) => id !== scope)) });
                host.notify(L.saved);
                close();
                host.reload();
                return;
            case 'reset-all':
                if (!confirm(L.confirmResetAll)) return;
                await host.saveOverrides({ schema_version: 1, global: {}, sites: {} });
                host.notify(L.saved);
                close();
                host.reload();
                return;
            default: return;
        }
        // Drawing the form again must not lose what was typed and not saved yet.
        collect();
        await render();
    }

    root.addEventListener('click', event => {
        // Page scripts can dispatch clicks into an open shadow root; only a real user may press these.
        if (!event.isTrusted) return;
        const target = event.target as HTMLElement;
        if (target.classList.contains('overlay')) { close(); return; }
        const pressed = target.closest<HTMLElement>('[data-action]');
        const action = pressed?.dataset.action;
        if (!action || action === 'scope') return;
        fail('');
        void act(action, pressed).catch(fail);
    });
    root.addEventListener('change', event => {
        // Switching the viewed site saves nothing, so it needs no isTrusted check.
        const target = event.target as HTMLElement;
        if (target.dataset.action !== 'scope') return;
        collect();
        scope = (target as HTMLSelectElement).value;
        void render().catch(fail);
    });
    root.addEventListener('input', () => updatePreviews());

    await render();
}
