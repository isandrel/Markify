/** Rules as the first version stored them: lists of words, and one place to look. */
import type { RuleField } from './registry';
import { formatRule, group, type RuleNode } from './syntax';

const PLACES: Record<string, RuleField[]> = { title: ['title'], row: ['text'], post: ['text', 'post'] };

/** Turns such a rule into one with `when`; anything else is returned as it is, for the schema to judge. */
export function upgradeRule(rule: unknown): unknown {
    if (typeof rule !== 'object' || rule === null || !['any', 'none', 'look_in', 'name_zh'].some(key => key in rule)) return rule;
    const { any, none, look_in, name_zh: _, ...rest } = rule as Record<string, unknown>;
    const words = (value: unknown) => (Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === 'string' && !!entry.trim()) : []);
    if (!words(any).length) return rest;
    const met = (entries: readonly string[]): RuleNode => {
        const pattern = (entry: string) => /^\/(.+)\/$/.exec(entry)?.[1];
        const patterns = entries.flatMap(entry => pattern(entry) ?? []), plain = entries.filter(entry => !pattern(entry));
        return group('any', (PLACES[String(look_in)] ?? PLACES.row).flatMap((field): RuleNode[] => [
            ...(plain.length ? [{ field, op: 'contains', values: plain } as const] : []),
            ...(patterns.length ? [{ field, op: 'matches', values: patterns } as const] : []),
        ]));
    };
    try { return { ...rest, when: formatRule(group('all', [met(words(any)), ...(words(none).length ? [{ not: met(words(none)) }] : [])])) }; } catch { return rest; }
}
