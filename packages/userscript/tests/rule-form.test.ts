import { describe, expect, test } from 'bun:test';
import { formatRule, parseRule } from '@markify/core';
import { emptyGroup, fromForm, toForm, type FormTest } from '../src/rule-form';

const through = (rule: string) => formatRule(fromForm(toForm(parseRule(rule)))!);

describe('a rule put together from conditions', () => {
    test.each([
        'title contains "guitar"', '"guitar" and not region is "上海"', '(title contains ["a", "b"] or post matches /c+/) and not (replies > 100 or author is "mia")',
        'not ("a" and "b")', 'not replies > 3', '"a" or "b" and ("c" or "d")', 'title matches [/a\\/b/, /c|d/]',
    ])('%s goes in and comes out the same', rule => { expect(through(rule)).toBe(formatRule(parseRule(rule))); });

    test('"does not contain" is one condition; the outermost part is a group', () => {
        expect(toForm(parseRule('not title contains ["a", "b"]'))).toEqual({ type: 'group', match: 'all', items: [{ type: 'test', field: 'title', op: 'contains', not: true, values: 'a\nb' }] });
    });

    test('empty conditions and groups count for nothing', () => {
        const form = toForm(parseRule('guitar'));
        form.items.push(emptyGroup());
        expect(formatRule(fromForm(form)!)).toBe('"guitar"');
        expect(fromForm(emptyGroup())).toBeUndefined();
    });

    test('values are checked; slashes around a pattern are allowed', () => {
        const one = (test: Partial<FormTest>) => () => fromForm({ type: 'test', field: 'title', op: 'contains', not: false, values: '', ...test });
        expect(one({ op: 'matches', values: ' /a|b/ \nc/d' })()).toEqual({ field: 'title', op: 'matches', values: ['a|b', 'c/d'] });
        expect(one({ op: 'matches', values: '(' })).toThrow('This pattern does not work');
        expect(one({ field: 'replies', op: '>', values: 'many' })).toThrow('needs a number');
        expect(one({ field: 'replies', op: '=', values: '3\n4' })()).toEqual({ field: 'replies', op: '=', values: [3, 4] });
    });
});
