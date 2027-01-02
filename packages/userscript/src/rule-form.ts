/** A rule as the settings page lets it be put together: groups of conditions, each with its values one per line. */
import { group, ruleOperators, valueFor } from '@markify/core';
import type { RuleField, RuleNode, RuleOperator } from '@markify/core';

export interface FormTest { type: 'test'; field: RuleField; op: RuleOperator; not: boolean; values: string }
export interface FormGroup { type: 'group'; match: 'all' | 'any' | 'none'; items: FormItem[] }
export type FormItem = FormTest | FormGroup;

export const emptyTest = (): FormTest => ({ type: 'test', field: 'text', op: 'contains', not: false, values: '' });
export const emptyGroup = (): FormGroup => ({ type: 'group', match: 'any', items: [emptyTest()] });

function itemOf(node: RuleNode): FormItem {
    if ('field' in node) return { type: 'test', field: node.field, op: node.op, not: false, values: node.values.join('\n') };
    if ('all' in node) return { type: 'group', match: 'all', items: node.all.map(itemOf) };
    if ('any' in node) return { type: 'group', match: 'any', items: node.any.map(itemOf) };
    const inner = node.not;
    if ('field' in inner && ruleOperators[inner.op].kind === 'text') return { ...itemOf(inner) as FormTest, not: true };
    return { type: 'group', match: 'none', items: 'any' in inner ? inner.any.map(itemOf) : [itemOf(inner)] };
}
/** The outermost part is always a group, so that a condition can be added to it. */
export function toForm(node?: RuleNode): FormGroup {
    const item = node ? itemOf(node) : emptyTest();
    return item.type === 'group' ? item : { type: 'group', match: 'all', items: [item] };
}

/** Conditions without a value are left out. Throws a RuleSyntaxError when a value cannot be used. */
export function fromForm(item: FormItem): RuleNode | undefined {
    if (item.type === 'group') {
        const nodes = item.items.map(fromForm).filter(node => node !== undefined);
        if (!nodes.length) return undefined;
        return item.match === 'none' ? { not: group('any', nodes) } : group(item.match, nodes);
    }
    const { field, op, not } = item;
    const operator = ruleOperators[op];
    const lines = item.values.split('\n').map(line => line.trim()).filter(Boolean)
        // Slashes around a pattern are allowed here and belong to the text form.
        .map(line => (operator.kind === 'text' && operator.pattern ? /^\/(.+)\/$/.exec(line)?.[1] ?? line : line));
    if (!lines.length) return undefined;
    const test: RuleNode = { field, op, values: lines.map(line => valueFor(op, line)) };
    return not ? { not: test } : test;
}
