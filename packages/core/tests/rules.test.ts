import { describe, expect, test } from 'bun:test';
import { RuleSyntaxError, comparable, evaluateRule, fieldsOf, formatRule, group, parseRule, readCount, upgradeRule, type RuleNode, type ThreadFacts } from '../src/rules';

const facts: ThreadFacts = {
    title: 'Strings for a Ｂass  Guitar', text: ['Strings for a Bass Guitar', 'Music shop 上海 吉他'], region: '上海', author: 'mia', board: 'Music shop', replies: 120,
};
const verdict = (rule: string, thread: ThreadFacts = facts) => evaluateRule(parseRule(rule), comparable(thread));
const meets = (rule: string, thread?: ThreadFacts) => verdict(rule, thread).met;
const problem = (rule: string): RuleSyntaxError => {
    try { parseRule(rule); } catch (error) { if (error instanceof RuleSyntaxError) return error; throw error; }
    throw new Error(`No problem found in: ${rule}`);
};

describe('what a rule means', () => {
    test.each([
        ['title contains "guitar"', true], ['title contains "GUITAR"', true], ['title contains "bass guitar"', true], ['title contains "piano"', false],
        ['title is "strings"', false], ['region is "上海"', true], ['region is "上"', false], ['author is mia', true],
        ['title matches /strings?\\b.*guitar$/', true], ['title matches /^guitar/', false], ['title contains "s.*g"', false],
        ['replies > 119', true], ['replies > 120', false], ['replies >= 120', true], ['replies < 120', false], ['replies <= 120', true], ['replies = [7, 120]', true],
        // Words alone look at everything the list shows.
        ['"吉他"', true], ['吉他', true], ['["piano", "吉他"]', true], ['/bass|drum/', true], ['piano', false],
        // Joined
        ['title contains ["piano", "guitar"] and region contains "上海"', true],
        ['title contains "guitar" and not region contains "上海"', false],
        ['title contains "piano" or replies > 100', true],
        ['not title contains "piano"', true], ['not (title contains "piano" or replies > 100)', false], ['not not title contains "guitar"', true],
        ['title contains ("piano" or "guitar")', true], ['title contains ("bass" and not "guitar")', false], ['NOT piano AND guitar OR drum', true],
    ])('%s → %p', (rule, met) => { expect(meets(rule)).toBe(met); });

    test('"and" binds before "or", brackets before both', () => {
        expect(meets('guitar or piano and drum')).toBe(true);
        expect(meets('(guitar or piano) and drum')).toBe(false);
        expect(parseRule('a or b and c')).toEqual({ any: [{ field: 'text', op: 'contains', values: ['a'] }, { all: [{ field: 'text', op: 'contains', values: ['b'] }, { field: 'text', op: 'contains', values: ['c'] }] }] });
    });

    test('a field that is not known leaves the answer open, unless the rest settles it', () => {
        expect(meets('post contains "x"')).toBeUndefined();
        expect(meets('not post contains "x"')).toBeUndefined();
        expect(meets('guitar or post contains "x"')).toBe(true);
        expect(meets('piano and post contains "x"')).toBe(false);
        expect(meets('guitar and post contains "x"')).toBeUndefined();
        expect(meets('piano or post contains "x"')).toBeUndefined();
        expect(meets('guitar and post contains "x"', { ...facts, post: 'an x here' })).toBe(true);
        expect(meets('anywhere contains "guitar"')).toBe(true);
        expect(meets('anywhere contains "x"')).toBeUndefined();
        expect(meets('anywhere contains "x"', { ...facts, post: 'an x here' })).toBe(true);
        expect(meets('anywhere contains "x"', { ...facts, post: 'nothing' })).toBe(false);
    });

    test('says what it met and what stands around it', () => {
        expect(verdict('title contains "guitar"').text).toBe('Strings for a Bass Guitar');
        expect(verdict('replies > 100 and region is "上海"').text).toBe('replies: 120');
        expect(verdict('not piano and guitar').text).toBe('Strings for a Bass Guitar');
        expect(verdict('not piano').text).toBeUndefined();
        expect(verdict('needle', { text: `${'a'.repeat(100)} needle ${'b'.repeat(100)}` }).text).toBe(`…${'a'.repeat(29)} needle ${'b'.repeat(29)}…`);
    });

    test.each([['1,234', 1234], ['1.2k', 1200], ['3.4万', 34000], ['12 comments', 12], ['0', 0], ['none', undefined]])('the count %s is %p', (text, count) => { expect(readCount(text)).toBe(count); });
});

describe('the text of a rule', () => {
    test('Chinese quotation marks, brackets and commas are fine; inside quotation marks nothing changes', () => {
        expect(parseRule('title contains 【“吉他”，“钢琴”】 and （region is “上海”）')).toEqual(parseRule('title contains ["吉他", "钢琴"] and (region is "上海")'));
        expect(parseRule('title contains “say "hi"、a\\b” and post matches /[/（]、\\/“/')).toEqual({ all: [{ field: 'title', op: 'contains', values: ['say "hi"、a\\b'] }, { field: 'post', op: 'matches', values: ['[/（]、\\/“'] }] });
        expect(parseRule('"（二手）"')).toEqual({ field: 'text', op: 'contains', values: ['（二手）'] });
    });

    test.each([
        ['', 'The rule is empty'], ['title contains "a', 'quotation mark is not closed'], ['title contains “a', 'quotation mark is not closed'], ['(title contains "a"', 'bracket is not closed'], ['title contains ["a", "b"', 'bracket is not closed'],
        ['title matches /a', 'needs a slash at its end'], ['title matches /(/', 'This pattern does not work'], ['title matches "a"', 'needs a pattern between slashes'],
        ['title contains', 'missing after “contains”'], ['title contains "a" and', 'missing after “and”'], ['title', 'missing after “title”'], ['not', 'missing after “not”'],
        ['titel contains "a"', '“titel” is not something a rule can look at'], ['title contians "a"', '“contians” does not go with title'],
        ['title > 3', '“>” does not go with title'], ['replies contains "a"', '“contains” does not go with replies'], ['replies > "many"', 'needs a number'],
        ['title contains bass guitar', 'Before “guitar”'], ['"a" "b"', 'must be “and” or “or”'], ['title not contains "a"', '“not” goes before the field'],
        ['c++', 'put words with signs in quotation marks'], ['a && b', '“&” cannot stand here'], ['title contains ""', 'needs words'], ['title.length > 3', 'not a condition'], ['alert(1)', 'not a condition'],
    ])('%p is explained: %s', (rule, words) => {
        const { message, text } = problem(rule);
        expect(message).toContain(words);
        expect(text.zh).toMatch(/[一-鿿]/);
    });
    test('and says where', () => {
        expect(problem('guitar and (piano').at).toBe(17);
        expect(problem('guitar & piano').message).toContain('(at character 8)');
    });

    test('is written so that it reads back the same', () => {
        const leaf = (seed: number): RuleNode => [
            { field: 'title', op: 'contains', values: ['say "hi" \\ there'] }, { field: 'text', op: 'contains', values: ['吉他', "it's"] }, { field: 'post', op: 'matches', values: ['a\\/b|\\bc\\d+'] },
            { field: 'replies', op: '>=', values: [3] }, { field: 'text', op: 'contains', values: ['and'] }, { field: 'region', op: 'is', values: ['（x）'] },
        ][seed % 6] as RuleNode;
        const grow = (seed: number, depth: number): RuleNode => {
            if (!depth) return leaf(seed);
            const parts = [grow(seed * 7 + 1, depth - 1), grow(seed * 5 + 3, depth - 1), leaf(seed + 2)];
            return seed % 3 === 0 ? { not: parts[0] } : group(seed % 3 === 1 ? 'all' : 'any', parts);
        };
        for (let seed = 0; seed < 60; seed++) for (let depth = 0; depth < 4; depth++) {
            const rule = grow(seed, depth);
            expect(parseRule(formatRule(rule))).toEqual(rule);
        }
    });
    test('names its fields', () => expect(fieldsOf(parseRule('guitar and not (anywhere contains "a" or replies > 3 or guitar)')).sort()).toEqual(['post', 'replies', 'text']));
});

describe('rules of the first version', () => {
    test('are read as what they said', () => {
        const old = { enabled: true, name: 'Music', any: ['guitar', '/pianos?|a/b/'], none: ['bass'], pages: ['/forum/9'] };
        expect(upgradeRule(old)).toEqual({ enabled: true, name: 'Music', pages: ['/forum/9'], when: '("guitar" or text matches /pianos?|a\\/b/) and not "bass"' });
        expect(upgradeRule({ ...old, look_in: 'title', none: [] })).toMatchObject({ when: 'title contains "guitar" or title matches /pianos?|a\\/b/' });
        expect(upgradeRule({ name: 'x', any: ['guitar'], look_in: 'post' })).toEqual({ name: 'x', when: 'anywhere contains "guitar"' });
    });
    test('others stay as they are', () => {
        const rule = { name: 'x', when: '"a"' };
        expect(upgradeRule(rule)).toBe(rule);
        expect(upgradeRule('x')).toBe('x');
        expect(upgradeRule({ look_in: 'post' })).toEqual({});
    });
});
