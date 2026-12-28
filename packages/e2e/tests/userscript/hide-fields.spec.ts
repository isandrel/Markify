/** What the lists of each site show beside a title, as hide rules see it (`[batch.layouts.fields]`). */
import { test, expect } from '../../support/harness';
import { LINUXDO, OLD_REDDIT, REDDIT, RIGHT, USCF, V2EX } from '../../fixtures';
import { row, setRules, toggle } from '../../support/hide-suite';

const lists: { site: string; name: string; url: string; rules: [when: string, hidden: string[]][] }[] = [
    { site: 'uscardforum', name: 'US Card Forum', url: `${USCF}/latest`, rules: [['author is "alice"', ['2001']], ['board is "会员专区"', ['2004']], ['replies >= 40', ['2001']]] },
    { site: 'linuxdo', name: 'LINUX DO', url: `${LINUXDO}/latest`, rules: [['author is "neo"', ['400001']], ['board is "搞七捻三"', ['400002', '400004']], ['replies < 40 and replies > 0', ['400002']]] },
    { site: 'v2ex', name: 'V2EX', url: `${V2EX}/recent`, rules: [['author is "livid"', ['900001']], ['board is "问与答"', ['900004']], ['replies = 1', ['900004']]] },
    { site: 'reddit', name: 'Reddit', url: `${REDDIT}/r/programming/`, rules: [['author is "carol"', ['abc002']], ['board is "r/programming" and replies > 3', ['abc001']]] },
    { site: 'reddit', name: 'old Reddit', url: `${OLD_REDDIT}/r/programming/`, rules: [['author is "carol"', ['abc002']], ['board is "programming" and replies > 3', ['abc001']]] },
    { site: 'right', name: 'a Discuz! forum', url: `${RIGHT}/forum/forum-49-1.html`, rules: [['author is "carol"', ['700002']], ['replies > 5', ['700001']]] },
];

for (const { site, name, url, rules } of lists) {
    test(`${name}: author, board and replies`, async ({ markify, page }) => {
        for (const [when, hidden] of rules) {
            setRules(markify, site, { 'user-a': { name: 'Mine', when } }, { replies: { enabled: false } });
            await markify.open(url);
            await expect(toggle(page), when).toHaveText(`🙈 ${hidden.length} hidden`);
            for (const id of hidden) await expect(row(page, id), when).toBeHidden();
        }
    });
}

test('a field the list does not show hides nothing, and the settings say so', async ({ markify, page }) => {
    setRules(markify, 'right', { 'user-a': { name: 'Mine', when: 'not board is "x" and not region is "x"' } });
    await markify.open(`${RIGHT}/forum/forum-49-1.html`);
    await expect(page.locator('.markify-batch-checkbox').first()).toBeVisible();
    await markify.runMenu('Settings');
    await expect(page.locator('#markify-settings [data-rule="user-a"] [data-part="preview"]')).toContainText('Markify cannot tell here: Board, Region');
    await expect(toggle(page)).toHaveCount(0);
});
