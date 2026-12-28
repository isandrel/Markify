/**
 * Reads a rule's text into a plain tree. The only file that knows the parsing library;
 * what the words mean is said in `syntax.ts`.
 */
import jsep from 'jsep';
import regex from '@jsep-plugin/regex';
import { problems, wrong } from './problems';
import { ruleOperatorNames } from './registry';

export type Expression =
    | { type: 'and' | 'or'; left: Expression; right: Expression }
    | { type: 'not'; of: Expression }
    | { type: 'compare'; op: string; left: Expression; right: Expression }
    | { type: 'list'; items: Expression[] }
    /** `raw`: as it stands in the text. A `name` is a word without quotation marks. */
    | { type: 'name' | 'text' | 'pattern' | 'number'; value: string; raw: string }
    /** Expressions with nothing to join them. */
    | { type: 'run'; parts: Expression[] }
    | { type: 'other' };

const OR = 1, AND = 2, COMPARE = 6;
jsep.plugins.register(regex);
jsep.removeAllBinaryOps();
jsep.removeAllUnaryOps();
jsep.removeAllLiterals();
for (const [words, strength] of [[['or', 'OR'], OR], [['and', 'AND'], AND], [ruleOperatorNames, COMPARE]] as const) for (const word of words) jsep.addBinaryOp(word, strength);
for (const word of ['not', 'NOT']) jsep.addUnaryOp(word);

/** Signs as Chinese keyboards write them. */
const SIGNS: Record<string, string> = { '（': '(', '）': ')', '【': '[', '】': ']', '，': ',', '、': ',', '＞': '>', '＜': '<', '＝': '=', '　': ' ', '“': '"', '”': '"' };
/** Changes those signs outside quoted words and patterns; every other character keeps its place. */
function withPlainSigns(text: string): string {
    let plain = '';
    /** The sign that ends the quoted words or the pattern, and whether a [set] of the pattern is open. */
    let end = '', inSet = false;
    for (let index = 0; index < text.length; index++) {
        const sign = text[index];
        if (!end) {
            if ('"\'/“'.includes(sign)) end = sign === '“' ? '”' : sign;
            plain += SIGNS[sign] ?? sign;
        } else if (sign === '\\' && end !== '”') {
            plain += text.slice(index, ++index + 1);
        } else if (sign === end && !inSet) {
            plain += SIGNS[sign] ?? sign;
            end = '';
        } else {
            if (end === '/') inSet = sign === '[' || (inSet && sign !== ']');
            // Between Chinese quotation marks these two are ordinary characters.
            plain += end === '”' && (sign === '"' || sign === '\\') ? `\\${sign}` : sign;
        }
    }
    return plain;
}

function own(node: jsep.Expression | null): Expression {
    const expression = node as jsep.CoreExpression | null;
    switch (expression?.type) {
        case 'BinaryExpression': {
            const [op, left, right] = [expression.operator, own(expression.left), own(expression.right)];
            return /^(?:and|or)$/i.test(op) ? { type: op.toLowerCase() as 'and' | 'or', left, right } : { type: 'compare', op, left, right };
        }
        case 'UnaryExpression': return { type: 'not', of: own(expression.argument) };
        case 'ArrayExpression': return { type: 'list', items: expression.elements.map(own) };
        case 'Identifier': return { type: 'name', value: expression.name, raw: expression.name };
        case 'Literal': {
            const { value, raw } = expression;
            if (value instanceof RegExp) return { type: 'pattern', value: value.source, raw };
            return { type: typeof value === 'number' ? 'number' : 'text', value: String(value), raw };
        }
        case 'Compound': return { type: 'run', parts: expression.body.map(own) };
        default: return { type: 'other' };
    }
}

/** What jsep says when it cannot read on, in our words. */
function explain({ message, index }: { message: string; index?: number }): never {
    const said = message.replace(/ at character \d+$/, '');
    if (/^Unclosed quote/.test(said)) return wrong(problems.quote(), index);
    if (/^Unclosed Regex/.test(said)) return wrong(problems.slash(), index);
    if (/^(?:Unclosed|Expected [\])])/.test(said)) return wrong(problems.bracket(), index);
    if (/regular expression/.test(said)) return wrong(problems.pattern(said));
    const missing = /^(?:Expected expression after |Missing unaryOp argument)(.*)$/.exec(said);
    if (missing) return wrong(problems.after(missing[1] || 'not'), index);
    const sign = /^Unexpected "?(.+?)"?$/.exec(said) ?? /^Variable names cannot start with a number \((.+?)\)?$/.exec(said);
    return wrong(sign ? problems.sign(sign[1]) : problems.form(), index);
}

/** Throws a RuleSyntaxError. */
export function parseExpression(text: string): Expression {
    let tree: jsep.Expression;
    try { tree = jsep(withPlainSigns(text)); } catch (error) { return explain(error as Error); }
    return own(tree);
}
