import { plain, ruleFieldNames, ruleFields, ruleOperators, type RuleField, type Span } from './registry';
import type { RuleNode, RuleTest } from './syntax';

/** What is known of a thread. A field left out is unknown: the site does not show it, or the post was not read yet. */
export type ThreadFacts = Partial<Record<RuleField, string | number | readonly string[]>>;
/** `met` is undefined while a missing field leaves the answer open. `text`: what the rule met, with some of what stands around it. */
export interface Verdict { met: boolean | undefined; text?: string }

/** A count as sites write it: 1,234, 1.2k, 3.4万. */
export function readCount(text: string): number | undefined {
    const match = /(\d[\d,]*(?:\.\d+)?)\s*([km万w])?/i.exec(plain(text));
    if (!match) return undefined;
    const scale = { k: 1e3, m: 1e6, w: 1e4, 万: 1e4 }[match[2]?.toLowerCase() as 'k'] ?? 1;
    return Math.round(Number(match[1].replaceAll(',', '')) * scale);
}

/** Characters shown on either side of the words a rule met. */
const AROUND = 30;
function around(text: string, [start, end]: Span): string {
    const [from, to] = [start - AROUND, end + AROUND];
    return `${from > 0 ? '…' : ''}${text.slice(Math.max(0, from), to).trim()}${to < text.length ? '…' : ''}`;
}

/** Texts in the form they are compared in. Once per thread, however many rules there are. */
export function comparable(facts: ThreadFacts): ThreadFacts {
    return Object.fromEntries(ruleFieldNames.filter(name => facts[name] !== undefined).map(name => {
        const value = facts[name]!;
        return [name, typeof value === 'number' ? value : (typeof value === 'string' ? [value] : value).map(plain)];
    }));
}

function compare({ field, op, values }: RuleTest, facts: ThreadFacts): Verdict {
    const { of } = ruleFields[field];
    if (of) return evaluateRule({ any: of.map(part => ({ field: part, op, values })) }, facts);
    const known = facts[field];
    const operator = ruleOperators[op];
    if (known === undefined) return { met: undefined };
    if (operator.kind === 'number') return typeof known === 'number' && values.some(value => operator.holds(known, Number(value))) ? { met: true, text: `${ruleFields[field].label.en.toLowerCase()}: ${known}` } : { met: false };
    for (const text of known as readonly string[]) for (const value of values) {
        const span = operator.find(text, String(value));
        if (span) return { met: true, text: around(text, span) };
    }
    return { met: false };
}

/** Whether a thread meets a rule. `facts` come from `comparable`. */
export function evaluateRule(node: RuleNode, facts: ThreadFacts): Verdict {
    if ('field' in node) return compare(node, facts);
    if ('not' in node) {
        const { met } = evaluateRule(node.not, facts);
        return { met: met === undefined ? undefined : !met };
    }
    // One part settles a group: a miss where all must be met, a hit where any will do.
    const [parts, settles] = 'all' in node ? [node.all, false] : [node.any, true];
    const verdicts = parts.map(part => evaluateRule(part, facts));
    const settled = verdicts.find(verdict => verdict.met === settles);
    if (settled) return settled;
    if (verdicts.some(verdict => verdict.met === undefined)) return { met: undefined };
    return { met: !settles, text: verdicts.find(verdict => verdict.text)?.text };
}
