/**
 * What a rule can look at and how it can compare. A new field or operator is one entry
 * here: the parser, the matcher, the schema and the settings page all read these tables.
 */
export interface Label { en: string; zh: string }
export type FieldKind = 'text' | 'number';

interface Field {
    kind: FieldKind;
    /** `row`: read where a layout says how (`[batch.layouts.fields]`). `fields`: whatever stands in one of those in `of`. */
    from: 'list' | 'row' | 'post' | 'fields';
    of?: readonly string[];
    label: Label;
}
const fields = {
    text: { kind: 'text', from: 'list', label: { en: 'Anything on the list', zh: '列表上的任何内容' } },
    anywhere: { kind: 'text', from: 'fields', of: ['text', 'post'], label: { en: 'The list or the first post', zh: '列表或正文' } },
    title: { kind: 'text', from: 'list', label: { en: 'Title', zh: '标题' } },
    post: { kind: 'text', from: 'post', label: { en: 'First post', zh: '正文' } },
    region: { kind: 'text', from: 'row', label: { en: 'Region', zh: '地区' } },
    author: { kind: 'text', from: 'row', label: { en: 'Author', zh: '作者' } },
    board: { kind: 'text', from: 'row', label: { en: 'Board', zh: '板块' } },
    replies: { kind: 'number', from: 'row', label: { en: 'Replies', zh: '回复数' } },
} as const satisfies Record<string, Field>;
export type RuleField = keyof typeof fields;
export const ruleFields: Record<RuleField, Omit<Field, 'of'> & { of?: readonly RuleField[] }> = fields;
export const ruleFieldNames = Object.keys(fields) as RuleField[];
export type RowField = { [K in RuleField]: (typeof fields)[K]['from'] extends 'row' ? K : never }[RuleField];
export const rowFieldNames = ruleFieldNames.filter((name): name is RowField => fields[name].from === 'row');

/** Full-width letters and line breaks do not keep words from being found. */
export const plain = (text: string): string => text.normalize('NFKC').replace(/\s+/g, ' ').trim();
const expressions = new Map<string, RegExp>();
/** Ignores case; the same pattern is compiled once. */
export function expression(source: string): RegExp {
    let known = expressions.get(source);
    if (!known) expressions.set(source, known = new RegExp(source, 'iu'));
    return known;
}
const literal = (text: string): string => text.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&');

/** Where in a text a value was found. */
export type Span = readonly [start: number, end: number];
export type Operator = { label: Label } & (
    /** `not`: how the opposite reads. `pattern`: its values are written between slashes. */
    | { kind: 'text'; not: Label; pattern?: boolean; find(text: string, value: string): Span | undefined }
    | { kind: 'number'; holds(number: number, value: number): boolean }
);
const search = (text: string, source: string): Span | undefined => {
    const match = expression(source).exec(text);
    return match ? [match.index, match.index + match[0].length] : undefined;
};
const operators = {
    contains: { kind: 'text', label: { en: 'contains', zh: '包含' }, not: { en: 'does not contain', zh: '不包含' }, find: (text, value) => search(text, literal(plain(value))) },
    is: { kind: 'text', label: { en: 'is exactly', zh: '等于' }, not: { en: 'is not', zh: '不等于' }, find: (text, value) => search(text, `^${literal(plain(value))}$`) },
    matches: { kind: 'text', pattern: true, label: { en: 'matches the pattern', zh: '符合正则' }, not: { en: 'does not match the pattern', zh: '不符合正则' }, find: search },
    '>': { kind: 'number', label: { en: 'more than', zh: '多于' }, holds: (number, value) => number > value },
    '>=': { kind: 'number', label: { en: 'at least', zh: '至少' }, holds: (number, value) => number >= value },
    '<': { kind: 'number', label: { en: 'fewer than', zh: '少于' }, holds: (number, value) => number < value },
    '<=': { kind: 'number', label: { en: 'at most', zh: '至多' }, holds: (number, value) => number <= value },
    '=': { kind: 'number', label: { en: 'exactly', zh: '正好' }, holds: (number, value) => number === value },
} as const satisfies Record<string, Operator>;
export type RuleOperator = keyof typeof operators;
export const ruleOperators: Record<RuleOperator, Operator> = operators;
export const ruleOperatorNames = Object.keys(operators) as RuleOperator[];
