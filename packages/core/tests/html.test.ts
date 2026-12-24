import { describe, expect, test } from 'bun:test';
import { matchesPattern } from '../src/adapters/base';
import { formatDate } from '../src/utils';
import { attributes, decodeEntities, findTag, innerHtml, plainText, rewriteHtml, scanHtml, textContent } from '../src/utils/html';

describe('HTML without a DOM', () => {
    test('text keeps its angle brackets; markup, scripts and comments go', () => {
        expect(textContent('a < b > c')).toBe('a < b > c');
        expect(textContent('vector&lt;int&gt; &amp;lt; &#60;x&#x3e; &unknown;')).toBe('vector<int> &lt; <x> &unknown;');
        expect(textContent('one<script>var a = "<b>x</b>";</script><STYLE>p > a {}</STYLE ><!-- <p>no</p> -->two')).toBe('onetwo');
        expect(textContent('<scr<b>ipt>x')).toBe('ipt>x');
        expect(textContent('cut <a href="x')).toBe('cut <a href="x');
        expect(plainText('<b>two</b>\n  <i>words</i>&nbsp;')).toBe('two words');
        expect(decodeEntities('&#0;&#99999999;&apos;')).toBe("&#0;&#99999999;'");
    });

    test('elements pair with their own end tag; an unclosed one runs to the next end tag of its name', () => {
        const page = scanHtml('<div id="a"><div class=x>1</div>2</div><td id=\'b\'>3<div>4</td>');
        const by = (id: string) => findTag(page, undefined, values => values.id === id);
        expect(innerHtml(page, by('a'))).toBe('<div class=x>1</div>2');
        expect(innerHtml(page, by('b'))).toBe('3<div>4');
        expect(innerHtml(page, findTag(page, 'div', undefined, { after: by('b') }))).toBeUndefined();
        const open = scanHtml('<div id="a">1<div>2</div>3');
        expect(innerHtml(open, open.tags[0])).toBe('1<div>2');
        expect(attributes(scanHtml('<a HREF="?a=1&amp;b=2" title=\'x y\' data-n=5 hidden href="other">').tags[0])).toEqual({ href: '?a=1&b=2', title: 'x y', 'data-n': '5', hidden: '' });
    });

    test('a rewrite touches only what it changes and never drops an unclosed element', () => {
        const drop = (html: string) => rewriteHtml(html, tag => (tag.name === 'i' ? { element: '' } : tag.name === 'u' ? { tag: '' } : undefined));
        expect(drop('a < b <I>gone <i>too</i></I> <p  class=x >&amp;</p><u>kept')).toBe('a < b  <p  class=x >&amp;</p>kept');
        expect(drop('one <i>two')).toBe('one <i>two');
    });

    test('time grows with the length only', () => {
        const started = performance.now();
        for (const unit of ['<div id="messagetext"', '<div>', '<!--', '<script>', '<a href="', '<li>', '</div>', '<span>查看:</span>', '&', '<']) {
            const source = unit.repeat(100_000);
            textContent(source);
            innerHtml(scanHtml(source), scanHtml(source).tags[0]);
        }
        expect(performance.now() - started).toBeLessThan(10_000);
    });
});

describe('URL patterns', () => {
    test('a wildcard in the host stays in the host', () => {
        const medium = 'https://*.medium.com/*';
        expect(matchesPattern('https://blog.medium.com/post?x=1#y', medium)).toBe(true);
        for (const url of ['https://medium.com/post', 'https://acme.example/x.medium.com/post', 'https://acme.example/?u=https://a.medium.com/', 'https://a.medium.com.acme.example/', 'http://a.medium.com/post', 'https://a.medium.com@acme.example/', 'not a url'])
            expect(matchesPattern(url, medium)).toBe(false);
        expect(matchesPattern('https://github.com/acme/tool', 'https://github.com/*/*')).toBe(true);
        expect(matchesPattern('https://github.com/acme', 'https://github.com/*/*')).toBe(false);
        expect(matchesPattern('https://en.wikipedia.org/wiki/HTML_(5)', 'https://*.wikipedia.org/wiki/*')).toBe(true);
        expect(matchesPattern('anything', '*')).toBe(true);
        expect(matchesPattern('https://acme.example/a', /acme/)).toBe(true);
    });
});

test('dates are the user\'s own, not UTC', () => {
    const zone = process.env.TZ;
    process.env.TZ = 'America/Los_Angeles';
    try { expect(formatDate(new Date('2026-12-24T01:30:00Z'))).toBe('2026-12-23'); } finally { if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone; }
});
