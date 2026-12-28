import { plainText } from './html';

export type TextFormat = 'text' | 'html' | 'bbcode';

/** Codes within a line; any other one stands between two pieces of text. */
const INLINE = new Set(['b', 'i', 'u', 's', 'strike', 'sub', 'sup', 'color', 'backcolor', 'size', 'font', 'url', 'email']);

/** Forum code as a reader sees it, without pictures and files, and without what was quoted unless it is wanted. */
function bbcodeText(value: string, tags: readonly string[], quotes: boolean): string {
    const names = tags.map(tag => tag.replace(/[^\w]/g, '\\$&')).join('|');
    const dropped = ['img', 'attach', 'attachimg', ...(quotes ? [] : ['quote'])].join('|');
    return value.replace(new RegExp(`\\[(${dropped})\\b[^\\]]*\\][\\s\\S]*?\\[/\\1\\]`, 'gi'), ' ')
        .replace(new RegExp(`\\[/?(${names})(?:=[^\\]]*)?\\]`, 'gi'), (_, name: string) => (INLINE.has(name.toLowerCase()) ? '' : ' '));
}

/** What a site sends as text, HTML or forum code, on one line; nothing for anything else. `tags` are the forum's own codes. */
export function readableText(value: unknown, format: TextFormat, tags: readonly string[], options: { quotes: boolean }): string {
    if (typeof value !== 'string') return '';
    const text = format === 'html' ? plainText(value) : format === 'bbcode' ? bbcodeText(value, tags, options.quotes) : value;
    return text.replace(/\s+/g, ' ').trim();
}
