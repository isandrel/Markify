/**
 * A rule as text and as a tree: what the fields and operators of the registry mean in
 * it. Nothing is ever run as code.
 *
 *     (title contains ["guitar", "吉他"] or post matches /strings?/) and not replies > 100
 */
import { parseExpression, type Expression } from './parser';
import { problems, wrong } from './problems';
import { expression, ruleFields, ruleOperatorNames, ruleOperators, type RuleField, type RuleOperator } from './registry';

/** One comparison: met when any of the values is. */
export interface RuleTest { field: RuleField; op: RuleOperator; values: (string | number)[] }
export type RuleNode = { all: RuleNode[] } | { any: RuleNode[] } | { not: RuleNode } | RuleTest;

const KINDS = { and: 'all', or: 'any' } as const;
const isOperator = (word: string): word is RuleOperator => Object.hasOwn(ruleOperators, word);
const isField = (word: string): word is RuleField => Object.hasOwn(ruleFields, word);
const wordOf = (node: Expression): string => ('raw' in node ? node.raw : 'left' in node ? wordOf(node.left) : node.type === 'not' ? 'not' : '…');
/** The operators that go with a field. */
export const operatorsFor = (field: RuleField): RuleOperator[] => ruleOperatorNames.filter(name => ruleOperators[name].kind === ruleFields[field].kind);

/** Groups of the same kind inside each other are one; a group of one is what it holds. */
export function group(kind: 'all' | 'any', nodes: readonly RuleNode[]): RuleNode {
    const parts = nodes.flatMap(node => (kind in node ? (node as Record<typeof kind, RuleNode[]>)[kind] : [node]));
    return parts.length === 1 ? parts[0] : { [kind]: parts } as RuleNode;
}

/** A value for the operator; throws a RuleSyntaxError when it cannot be one. A pattern comes without its slashes. */
export function valueFor(op: RuleOperator, text: string): string | number {
    const operator = ruleOperators[op];
    if (operator.kind === 'number') return text.trim() && Number.isFinite(Number(text)) ? Number(text) : wrong(problems.number(op));
    if (!text.trim()) return wrong(problems.words(op));
    if (operator.pattern) try { expression(text); } catch (error) { return wrong(problems.pattern(error instanceof Error ? error.message : String(error))); }
    return text;
}
function readValue(op: RuleOperator, item: Expression): string | number {
    const operator = ruleOperators[op];
    if (!('value' in item) || (operator.kind === 'number' && item.type !== 'number')) return wrong(operator.kind === 'number' ? problems.number(op) : problems.words(op));
    if (operator.kind === 'text' && !!operator.pattern !== (item.type === 'pattern')) return wrong(operator.pattern ? problems.slashes(op) : problems.words(op));
    return valueFor(op, item.type === 'number' ? item.raw : item.value);
}

/** `right` compared with the field: a value, a list of them, or several joined by and, or, not. */
function compare(field: RuleField, op: RuleOperator, right: Expression): RuleNode {
    if (right.type === 'and' || right.type === 'or') return group(KINDS[right.type], [compare(field, op, right.left), compare(field, op, right.right)]);
    if (right.type === 'not') return { not: compare(field, op, right.of) };
    const values = (right.type === 'list' ? right.items : [right]).map(item => readValue(op, item));
    return values.length ? { field, op, values } : wrong(problems.after(op));
}

function read(node: Expression): RuleNode {
    switch (node.type) {
        case 'and': case 'or': return group(KINDS[node.type], [read(node.left), read(node.right)]);
        case 'not': return { not: read(node.of) };
        case 'compare': {
            const { op, left, right } = node;
            // "not" binds to the whole comparison.
            if (left.type === 'not') return { not: read({ ...node, left: left.of }) };
            if (left.type !== 'name' || !isOperator(op)) return wrong(problems.form());
            const field = left.value.toLowerCase();
            if (!isField(field)) return wrong(problems.field(left.value));
            const fitting = operatorsFor(field);
            return fitting.includes(op) ? compare(field, op, right) : wrong(problems.operator(field, op, fitting.join(', ')));
        }
        // Words alone are looked for in everything the list shows.
        case 'text': case 'number': case 'list': return compare('text', 'contains', node);
        case 'pattern': return compare('text', 'matches', node);
        case 'name': return isField(node.value) || isOperator(node.value) || /^(?:and|or|not)$/i.test(node.value) ? wrong(problems.after(node.value)) : compare('text', 'contains', node);
        case 'run': {
            const { parts } = node;
            if (!parts.length) return wrong(problems.empty());
            if (parts.some(part => part.type === 'not' && part.of.type === 'name' && isOperator(part.of.value))) return wrong(problems.not());
            const last = wordOf(parts.at(-1)!);
            const [first, second] = parts.map(wordOf);
            if (parts.length > 2 && isField(first) && !isOperator(second)) return wrong(problems.operator(first, second, operatorsFor(first).join(', ')));
            return wrong(isOperator(last) || /^(?:and|or)$/i.test(last) ? problems.after(last) : problems.between(second));
        }
        default: return wrong(problems.form());
    }
}

/** Throws a RuleSyntaxError. */
export const parseRule = (text: string): RuleNode => read(parseExpression(text));

const quoted = (text: string): string => `"${text.replace(/\s+/g, ' ').replace(/[\\"]/g, '\\$&')}"`;
/** The text of a rule; `parseRule` reads the same tree from it. */
export function formatRule(node: RuleNode): string {
    if ('all' in node) return node.all.map(part => ('any' in part ? `(${formatRule(part)})` : formatRule(part))).join(' and ');
    if ('any' in node) return node.any.map(formatRule).join(' or ');
    if ('not' in node) return 'all' in node.not || 'any' in node.not ? `not (${formatRule(node.not)})` : `not ${formatRule(node.not)}`;
    const { field, op, values } = node;
    const operator = ruleOperators[op];
    // RegExp writes a slash inside the pattern so that it does not end it.
    const written = values.map(value => (operator.kind === 'number' ? String(value) : operator.pattern ? `/${new RegExp(String(value), 'u').source}/` : quoted(String(value))));
    const list = written.length === 1 ? written[0] : `[${written.join(', ')}]`;
    return field === 'text' && op === 'contains' ? list : `${field} ${op} ${list}`;
}

/** Every field a rule looks at; of one made of others, those. */
export function fieldsOf(node: RuleNode): RuleField[] {
    if ('field' in node) return [...ruleFields[node.field].of ?? [node.field]];
    const parts = 'all' in node ? node.all : 'any' in node ? node.any : [node.not];
    return [...new Set(parts.flatMap(fieldsOf))];
}
