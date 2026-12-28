/**
 * The rules on the settings page. Each can be put together from conditions or written
 * as text; the two are views of the same rule. Under it stands what it would hide on
 * the list that is open behind the page. Nothing is stored here: `collect` hands the
 * rules to the page, which saves them.
 */
import { fieldsOf, formatRule, matchHideRules, operatorsFor, parseRule, RuleSyntaxError, ruleFieldNames, ruleFields, ruleOperators, usedOn } from '@markify/core';
import type { RuleField, RuleNode, RuleOperator, ThreadFacts } from '@markify/core';
import type { HideRuleChanges } from '@markify/core/config';
import { escape, t } from './dialog';
import { emptyGroup, emptyTest, fromForm, toForm, type FormGroup, type FormItem, type FormTest } from './rule-form';

export type Rule = HideRuleChanges[string];
export interface OpenList {
    address: string;
    /** `kept`: answered, or marked to be always shown; no rule hides it. `asked`: its first post was asked for, even if the site refused it. */
    rows: { title: string; facts: ThreadFacts; kept: boolean; asked: boolean }[];
}
export interface RuleEditorOptions {
    container: HTMLElement;
    /** Rules made for all sites, seen from one site: there they can only be turned off. */
    inherited: Record<string, Rule>;
    own: Record<string, Rule>;
    /** The list the settings were opened on, when the rules shown apply there. */
    list?: OpenList;
    /** Rules that stand open; kept by the page while it is drawn again. */
    open: Set<string>;
}

const OWN_RULE = 'user-';
export const newRuleId = () => `${OWN_RULE}${crypto.randomUUID().slice(0, 8)}`;
/** Whether this is a rule, not a change to one that is not there (any more). */
export const isRule = (rule: Rule) => rule.name !== undefined || rule.pages !== undefined;
/** Threads named under a rule; the rest are counted. */
const NAMED = 12;
const say = (label: { en: string; zh: string }) => t(label.en, label.zh);
const lines = (text: string) => text.split('\n').map(line => line.trim()).filter(Boolean);
const L = {
    name: t('Name of the rule', '规则名称'),
    inherited: t('Made for all sites; change it there.', '对所有站点生效的规则，要改内容请在上面选“所有站点”。'),
    conditions: t('Conditions', '条件'),
    hideWhen: t('Hide a thread when', '满足下面条件就隐藏：'),
    match: { all: t('all of these are true', '全部满足'), any: t('any of these is true', '满足任意一个'), none: t('none of these is true', '一个都不满足') },
    field: t('What to look at', '看哪里'),
    op: t('How to compare', '怎么比较'),
    values: t('Words', '内容'),
    valuesHint: { text: t('words, one per line: any of them', '一行一个，出现任意一个就算'), pattern: t('regular expression, one per line', '正则表达式，一行一个'), number: t('number', '数字') },
    addTest: t('+ Condition', '+ 条件'),
    addGroup: t('+ Group', '+ 分组'),
    remove: t('Remove', '删除'),
    asText: t('As text', '文字写法'),
    textHint: t('The same rule. Join conditions with and, or, not and brackets: (title contains ["a", "b"] or post matches /c+/) and not replies > 100', '同一条规则的文字写法，用 and、or、not 和括号组合：(title contains ["甲", "乙"] or post matches /c+/) and not replies > 100'),
    fixText: t('Correct the text to use the conditions again.', '文字改对后才能继续用上面的条件。'),
    pages: t('Only on lists whose address contains', '只在网址包含这些的列表上'),
    pagesHint: t('One per line. Empty = every list.', '一行一个，留空 = 所有列表。'),
    onlyHere: t('Only this list', '只用于当前列表'),
    deleteRule: t('Delete this rule', '删除这条规则'),
    noList: t('Open Markify Settings on a list to see here what the rule would hide.', '在帖子列表页打开设置，这里会显示这条规则会隐藏哪些帖子。'),
    notHere: (address: string) => t(`Not used on the list behind this page (${address}).`, `当前列表（${address}）不在这条规则的范围内。`),
    would: (count: number, all: number) => t(`Hides ${count} of ${all} threads on the list behind this page`, `当前列表的 ${all} 个帖子里会隐藏 ${count} 个`),
    unread: (count: number) => t(`${count} more depend on their first post, which is read once the rule is saved.`, `还有 ${count} 个要看正文才知道，保存后会去读。`),
    notShown: (fields: string) => t(`Markify cannot tell here: ${fields}. A thread is not hidden for that; “${ruleFields.text.label.en}” may cover it.`, `在当前列表上分不出：${fields}，不会因此隐藏帖子。可以改用“${ruleFields.text.label.zh}”。`),
    kept: t('stays: you replied to it, or chose to always show it', '保留：你回复过，或选了一直显示'),
    more: (count: number) => t(`and ${count} more`, `还有 ${count} 个`),
};

/** A rule while it is worked on. `when` is what counts; `form` is another view of it. */
interface Draft { enabled: boolean; name: string; when: string; pages: string[]; form: FormGroup; error?: RuleSyntaxError }

function read(when: string): Pick<Draft, 'form' | 'error'> {
    if (!when.trim()) return { form: toForm() };
    try { return { form: toForm(parseRule(when)) }; } catch (error) {
        if (error instanceof RuleSyntaxError) return { form: toForm(), error };
        throw error;
    }
}
const reason = (error: RuleSyntaxError) => say(error.text) + (error.at === undefined ? '' : t(` (at character ${error.at + 1})`, `（第 ${error.at + 1} 个字符）`));

export class RuleEditor {
    private readonly drafts = new Map<string, Draft>();
    private readonly off = new Map<string, boolean>();

    constructor(private readonly options: RuleEditorOptions) {
        const { container, inherited, own } = options;
        for (const [id, rule] of Object.entries(inherited)) this.off.set(id, (own[id]?.enabled ?? rule.enabled) === false);
        for (const [id, rule] of Object.entries(own)) {
            if (inherited[id] || !isRule(rule)) continue;
            const when = rule.when ?? '';
            this.drafts.set(id, { enabled: rule.enabled !== false, name: rule.name ?? '', when, pages: rule.pages ?? [], ...read(when) });
        }
        container.innerHTML = [...Object.entries(inherited).map(([id, rule]) => this.inheritedCard(id, rule)), ...[...this.drafts].map(([id, draft]) => this.card(id, draft))].join('');
        for (const id of this.drafts.keys()) this.preview(id);
        container.addEventListener('click', event => {
            const button = (event.target as HTMLElement).closest<HTMLElement>('[data-rule-action]');
            // Page scripts can dispatch clicks into an open shadow root.
            if (button && event.isTrusted) this.press(button);
        });
        container.addEventListener('input', event => this.typed(event.target as HTMLInputElement));
        container.addEventListener('toggle', event => {
            const details = event.target as HTMLDetailsElement;
            const id = this.idOf(details);
            if (details.dataset.part === 'rule') options.open[details.open ? 'add' : 'delete'](id);
        }, true);
    }

    /** The rules as they stand, half-written ones included, on top of `own`, which may hold changes with nothing to show. */
    collect(): Record<string, Rule> {
        const { own, inherited } = this.options;
        const rules = { ...own };
        for (const [id, off] of this.off) {
            const { enabled: _, ...rest } = own[id] ?? {};
            const said = { ...rest, ...((inherited[id].enabled === false) === off ? {} : { enabled: !off }) };
            if (Object.keys(said).length) rules[id] = said; else delete rules[id];
        }
        for (const [id, { enabled, name, when, pages }] of this.drafts) rules[id] = { enabled, name: name.trim(), when: when.trim(), pages };
        return rules;
    }

    /** What keeps the rules from being saved. */
    problem(): string | undefined {
        for (const { name, error } of this.drafts.values()) if (error) return `${name || L.name}: ${reason(error)}`;
        return undefined;
    }

    focus(id: string): void { this.cardOf(id)?.querySelector<HTMLElement>('[data-rule-field="name"]')?.focus(); }

    private cardOf(id: string) { return this.options.container.querySelector<HTMLElement>(`[data-rule="${id}"]`); }
    private idOf(element: Element): string { return element.closest<HTMLElement>('[data-rule]')!.dataset.rule!; }

    private inheritedCard(id: string, rule: Rule): string {
        return `<div class="rule" data-rule="${escape(id)}"><label class="check"><input type="checkbox" data-rule-field="enabled" ${this.off.get(id) ? '' : 'checked'}> <span>${escape(rule.name ?? id)}</span></label>
            <p class="hint"><code>${escape(rule.when)}</code></p><p class="hint">${L.inherited}</p></div>`;
    }

    private card(id: string, draft: Draft): string {
        const { open, list } = this.options;
        return `<div class="rule" data-rule="${escape(id)}"><div class="rule-head"><input type="checkbox" data-rule-field="enabled" aria-label="${escape(draft.name || L.name)}" ${draft.enabled ? 'checked' : ''}>
                <input type="text" data-rule-field="name" value="${escape(draft.name)}" placeholder="${escape(L.name)}" aria-label="${escape(L.name)}"></div>
            <details data-part="rule" ${open.has(id) ? 'open' : ''}><summary>${L.conditions}</summary>
                <p class="hint">${L.hideWhen}</p>
                <div data-part="form">${this.groupHtml(draft.form, '')}</div>
                <details data-part="text" ${draft.error ? 'open' : ''}><summary>${L.asText}</summary>
                    <textarea data-rule-field="when" spellcheck="false" aria-label="${escape(L.asText)}">${escape(draft.when)}</textarea><p class="hint">${escape(L.textHint)}</p></details>
                <p class="error" role="status" data-part="error"></p>
                <label class="row"><span>${L.pages}</span><span><textarea class="short" data-rule-field="pages" spellcheck="false">${escape(draft.pages.join('\n'))}</textarea>
                    <span class="hint">${L.pagesHint}</span>${list ? ` <button type="button" class="small" data-rule-action="here">${L.onlyHere}</button>` : ''}</span></label>
                <div class="buttons"><button type="button" class="danger" data-rule-action="delete">${L.deleteRule}</button></div></details>
            <div class="found" data-part="preview"></div></div>`;
    }

    /** `path` names a part by its place: `1.0` is the first part of the second one. */
    private groupHtml(group: FormGroup, path: string): string {
        const inner = (index: number) => (path ? `${path}.${index}` : String(index));
        return `<div class="group" data-path="${path}"><div class="group-head"><select data-form="match" aria-label="${escape(L.conditions)}">${Object.entries(L.match).map(([value, label]) => `<option value="${value}" ${group.match === value ? 'selected' : ''}>${escape(label)}</option>`).join('')}</select>
                ${path ? `<button type="button" class="small" data-rule-action="remove" aria-label="${escape(L.remove)}" title="${escape(L.remove)}">✕</button>` : ''}</div>
            ${group.items.map((item, index) => (item.type === 'group' ? this.groupHtml(item, inner(index)) : this.testHtml(item, inner(index)))).join('')}
            <div class="buttons"><button type="button" class="small" data-rule-action="add-test">${L.addTest}</button><button type="button" class="small" data-rule-action="add-group">${L.addGroup}</button></div></div>`;
    }

    private testHtml(test: FormTest, path: string): string {
        const fields = ruleFieldNames.map(name => `<option value="${name}" ${test.field === name ? 'selected' : ''}>${escape(say(ruleFields[name].label))}</option>`).join('');
        const ops = operatorsFor(test.field).flatMap(name => {
            const operator = ruleOperators[name];
            const option = (value: string, text: string, selected: boolean) => `<option value="${escape(value)}" ${selected ? 'selected' : ''}>${escape(text)}</option>`;
            return [option(name, say(operator.label), test.op === name && !test.not), ...(operator.kind === 'text' ? [option(`not ${name}`, say(operator.not), test.op === name && test.not)] : [])];
        }).join('');
        const operator = ruleOperators[test.op];
        const hint = operator.kind === 'number' ? L.valuesHint.number : operator.pattern ? L.valuesHint.pattern : L.valuesHint.text;
        const rows = Math.min(8, Math.max(1, test.values.split('\n').length));
        return `<div class="test" data-path="${path}"><select data-form="field" aria-label="${escape(L.field)}">${fields}</select><select data-form="op" aria-label="${escape(L.op)}">${ops}</select>
            <textarea class="short" rows="${rows}" data-form="values" spellcheck="false" placeholder="${escape(hint)}" aria-label="${escape(L.values)}">${escape(test.values)}</textarea>
            <button type="button" class="small" data-rule-action="remove" aria-label="${escape(L.remove)}" title="${escape(L.remove)}">✕</button></div>`;
    }

    private press(button: HTMLElement): void {
        const id = this.idOf(button);
        const draft = this.drafts.get(id)!;
        const action = button.dataset.ruleAction;
        if (action === 'delete') { this.drafts.delete(id); delete this.options.own[id]; this.cardOf(id)!.remove(); return; }
        if (action === 'here') {
            draft.pages = [this.options.list!.address.split('?')[0]];
            this.cardOf(id)!.querySelector<HTMLTextAreaElement>('[data-rule-field="pages"]')!.value = draft.pages[0];
            this.preview(id);
            return;
        }
        const path = button.closest<HTMLElement>('[data-path]')!.dataset.path!;
        let focus: string;
        if (action === 'remove') {
            const [parent, index] = [path.split('.').slice(0, -1).join('.'), Number(path.split('.').at(-1))];
            const group = partAt(draft.form, parent) as FormGroup;
            group.items.splice(index, 1);
            if (!parent && !group.items.length) group.items.push(emptyTest());
            focus = `[data-path="${parent}"] > .buttons button`;
        } else {
            const group = partAt(draft.form, path) as FormGroup;
            group.items.push(action === 'add-group' ? emptyGroup() : emptyTest());
            focus = `[data-path="${path ? `${path}.` : ''}${group.items.length - 1}"] select`;
        }
        this.redraw(id, focus);
        this.fromForm(id);
    }

    private typed(input: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement): void {
        const id = this.idOf(input);
        const key = input.dataset.ruleField;
        const draft = this.drafts.get(id);
        if (!draft) { if (key === 'enabled') this.off.set(id, !(input as HTMLInputElement).checked); return; }
        if (key === 'enabled') draft.enabled = (input as HTMLInputElement).checked;
        else if (key === 'name') draft.name = input.value;
        else if (key === 'pages') draft.pages = lines(input.value);
        else if (key === 'when') { draft.when = input.value; Object.assign(draft, { error: undefined }, read(input.value)); if (!draft.error) this.redraw(id); }
        else { this.formChanged(id, draft, input); return; }
        this.preview(id);
    }

    private formChanged(id: string, draft: Draft, input: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement): void {
        const path = input.closest<HTMLElement>('[data-path]')!.dataset.path!;
        const part = partAt(draft.form, path);
        const key = input.dataset.form;
        if (part.type === 'group') part.match = input.value as FormGroup['match'];
        else if (key === 'values') part.values = input.value;
        else {
            if (key === 'field') {
                part.field = input.value as RuleField;
                const fitting = operatorsFor(part.field);
                if (!fitting.includes(part.op)) Object.assign(part, { op: fitting[0], not: false });
            } else Object.assign(part, { op: input.value.replace(/^not /, '') as RuleOperator, not: input.value.startsWith('not ') });
            this.redraw(id, `[data-path="${path}"] [data-form="${key}"]`);
        }
        this.fromForm(id);
    }

    /** Draws the conditions again, and gives the focus back to what matches `focus`. */
    private redraw(id: string, focus?: string): void {
        const place = this.cardOf(id)!.querySelector<HTMLElement>('[data-part="form"]')!;
        place.innerHTML = this.groupHtml(this.drafts.get(id)!.form, '');
        if (focus) place.querySelector<HTMLElement>(focus)?.focus();
    }

    /** After a change of the conditions: the text follows. */
    private fromForm(id: string): void {
        const draft = this.drafts.get(id)!;
        try {
            const node = fromForm(draft.form);
            draft.when = node ? formatRule(node) : '';
            draft.error = undefined;
            this.cardOf(id)!.querySelector<HTMLTextAreaElement>('[data-rule-field="when"]')!.value = draft.when;
        } catch (error) {
            if (!(error instanceof RuleSyntaxError)) throw error;
            draft.error = error;
        }
        this.preview(id, true);
    }

    /** What is wrong with the rule, or what it would hide. */
    private preview(id: string, fromForm = false): void {
        const card = this.cardOf(id)!, draft = this.drafts.get(id)!;
        const part = (name: string) => card.querySelector<HTMLElement>(`[data-part="${name}"]`)!;
        part('error').textContent = draft.error ? `${reason(draft.error)}${fromForm ? '' : ` ${L.fixText}`}` : '';
        part('form').inert = !!draft.error && !fromForm;
        part('preview').innerHTML = draft.error || !draft.when.trim() ? '' : this.found(parseRule(draft.when), draft);
    }

    private found(node: RuleNode, { when, pages }: Draft): string {
        const { list } = this.options;
        const hint = (text: string) => `<p class="hint">${escape(text)}</p>`;
        if (!list) return hint(L.noList);
        if (!usedOn(pages, list.address)) return hint(L.notHere(list.address));
        const only = { rule: { enabled: true, name: 'rule', when, pages } };
        const answers = list.rows.map(row => ({ ...row, ...matchHideRules(only, row.facts, list.address) }));
        const hits = answers.filter(row => row.hit);
        const hidden = hits.filter(row => !row.kept);
        const unread = answers.filter(row => row.needsPost && !row.kept && !row.asked).length;
        const missing = fieldsOf(node).filter(name => name !== 'post' && list.rows.length && list.rows.every(row => row.facts[name] === undefined));
        const named = hits.slice(0, NAMED).map(({ title, hit, kept }) => {
            const why = kept ? L.kept : hit!.text;
            return `<li><span>${escape(title)}</span>${why && why !== title ? `<small>${escape(why)}</small>` : ''}</li>`;
        }).join('');
        return `${hits.length ? `<details><summary>${L.would(hidden.length, list.rows.length)}</summary><ul class="threads">${named}</ul>${hits.length > NAMED ? hint(L.more(hits.length - NAMED)) : ''}</details>` : hint(L.would(0, list.rows.length))}
            ${unread ? hint(L.unread(unread)) : ''}${missing.length ? hint(L.notShown(missing.map(name => say(ruleFields[name].label)).join(t(', ', '、')))) : ''}`;
    }
}

function partAt(form: FormGroup, path: string): FormItem {
    return path ? path.split('.').reduce<FormItem>((part, index) => (part as FormGroup).items[Number(index)], form) : form;
}
