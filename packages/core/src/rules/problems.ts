/** What can be wrong with a rule's text, in both languages. */
import { ruleFieldNames, type Label } from './registry';

export class RuleSyntaxError extends Error {
    constructor(readonly text: Label, /** Where, counted from 0. */ readonly at?: number) {
        super(at === undefined ? text.en : `${text.en} (at character ${at + 1})`);
        this.name = 'RuleSyntaxError';
    }
}
const fieldList = ruleFieldNames.join(', ');
export const problems = {
    empty: () => ({ en: 'The rule is empty', zh: '规则是空的' }),
    quote: () => ({ en: 'A quotation mark is not closed', zh: '引号没有成对' }),
    bracket: () => ({ en: 'A bracket is not closed', zh: '括号没有成对' }),
    slash: () => ({ en: 'A pattern needs a slash at its end: /…/', zh: '正则表达式末尾缺少斜杠：/…/' }),
    pattern: (reason: string) => ({ en: `This pattern does not work: ${reason}`, zh: `正则表达式有误：${reason}` }),
    sign: (sign: string) => ({ en: `“${sign}” cannot stand here; put words with signs in quotation marks`, zh: `这里不能写“${sign}”；带符号的词要加引号` }),
    between: (word: string) => ({ en: `Before “${word}” there must be “and” or “or”; words with spaces need quotation marks`, zh: `“${word}”前面要写 and 或 or；带空格的词要加引号` }),
    after: (word: string) => ({ en: `Something is missing after “${word}”`, zh: `“${word}”后面缺少内容` }),
    not: () => ({ en: '“not” goes before the field: not title contains "word"', zh: 'not 要写在最前面：not title contains "词"' }),
    field: (word: string) => ({ en: `“${word}” is not something a rule can look at. Use one of: ${fieldList}`, zh: `不认识“${word}”。可以用：${fieldList}` }),
    operator: (field: string, op: string, use: string) => ({ en: `“${op}” does not go with ${field}. Use one of: ${use}`, zh: `${field} 不能用“${op}”。可以用：${use}` }),
    words: (op: string) => ({ en: `“${op}” needs words in quotation marks`, zh: `“${op}”后面要写带引号的词` }),
    slashes: (op: string) => ({ en: `“${op}” needs a pattern between slashes: /…/`, zh: `“${op}”后面要写斜杠之间的正则表达式：/…/` }),
    number: (op: string) => ({ en: `“${op}” needs a number`, zh: `“${op}”后面要写数字` }),
    form: () => ({ en: 'This is not a condition. Example: title contains "word"', zh: '这不是一个条件。例如：title contains "词"' }),
} satisfies Record<string, (...words: string[]) => Label>;
export const wrong = (text: Label, at?: number): never => { throw new RuleSyntaxError(text, at); };
