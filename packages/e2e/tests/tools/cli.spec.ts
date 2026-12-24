import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect } from '@playwright/test';
import { blogArticle, BLOG, JINA, LINUXDO, P3A, P3A_API, P3A_INSTANT, USCF, V2EX } from '../../fixtures';
import { runCli, serve, tempDir } from '../../support/processes';
import { version } from '../../support/harness';

const UA = `Markify/${version} (+https://github.com/isandrel/Markify)`;

test.describe('markify CLI', () => {
    test('version, help and unknown commands', async () => {
        expect((await runCli(['--version'])).stdout.trim()).toBe(`markify v${version}`);
        const help = await runCli(['--help']);
        expect(help.status).toBe(0);
        for (const command of ['convert', 'batch', 'file', 'adapters', 'config']) expect(help.stdout).toContain(command);
        for (const command of ['convert', 'batch', 'file', 'adapters', 'config']) {
            const sub = await runCli([command, '--help']);
            expect(sub.status).toBe(0);
            expect(sub.stdout).toContain(`markify ${command}`);
        }
        const unknown = await runCli(['frobnicate']);
        expect(unknown.status).toBe(1);
        expect(unknown.stderr).toContain('Unknown command: frobnicate');
    });

    test('adapters and config are listed from the profile registry', async () => {
        const adapters = JSON.parse((await runCli(['adapters', '--json'])).stdout) as { name: string; hasApi: boolean; patterns: string[] }[];
        expect(adapters.filter(a => a.hasApi).map(a => a.name)).toEqual(['1Point3Acres', '全球主机交流论坛', '卡饭论坛', 'LINUX DO', 'Reddit', '恩山无线论坛', 'US Card Forum', 'V2EX']);
        expect(adapters.map(a => a.name)).toEqual(expect.arrayContaining(['Medium', 'Substack', 'Wikipedia', 'GitHub', 'Reddit', 'Dev.to']));
        expect(adapters.map(a => a.name)).not.toContain('Default');

        const profiles = JSON.parse((await runCli(['config', '--adapters', '--json'])).stdout);
        expect(Object.keys(profiles).sort()).toEqual(['1point3acres', 'hostloc', 'kafan', 'linuxdo', 'reddit', 'right', 'uscardforum', 'v2ex']);
        const config = JSON.parse((await runCli(['config', '--json'])).stdout);
        expect(Object.keys(config)).toEqual(expect.arrayContaining(['adapters', 'package', 'templates', 'ui', 'notifications']));
        expect((await runCli(['config'])).stdout).toContain('Adapters loaded: 8');
    });

    test('config is found when run from outside the repository', async () => {
        const result = await runCli(['config', '--adapters', '--json'], { cwd: tempDir() });
        expect(result.status).toBe(0);
        expect(Object.keys(JSON.parse(result.stdout))).toHaveLength(8);
    });

    test('convert: 1Point3Acres thread through the forum JSON API', async () => {
        const result = await runCli(['convert', `${P3A}/home/thread/1001`]);
        expect(result.status).toBe(0);
        expect(result.stderr).toContain('Site-specific API detected');
        expect(result.stderr).toContain('Adapter:    1Point3Acres');
        expect(result.stderr).toContain('Filename:   Offer 比较- Google vs Meta.md');
        expect(result.stdout).toContain('title: "Offer 比较: Google vs Meta"');
        expect(result.stdout).toContain('## Comments (30)');
        expect(result.stdout).toContain('Reply number 25 with **emphasis 25**');
        const api = result.requests.filter(r => r.url.startsWith(P3A_API));
        // Thread, two comment pages, and the nested replies of one post.
        expect(api).toHaveLength(4);
        // The page and the API alike: the CLI says what it is.
        expect(result.requests.every(r => r.headers['user-agent'] === UA)).toBe(true);
        expect(result.requests.some(r => r.url.startsWith(JINA))).toBe(false);
    });

    for (const url of [`${P3A}/bbs/thread-1001-1-1.html`, `${P3A}/home/pins/1001`, `${P3A_INSTANT}/thread/1001`]) {
        test(`convert: 1Point3Acres legacy/alternate route ${new URL(url).host}${new URL(url).pathname}`, async () => {
            const result = await runCli(['convert', url]);
            expect(result.status).toBe(0);
            expect(result.stderr).toContain('Filename:   Offer 比较- Google vs Meta.md');
            expect(result.stdout).toContain('```\ndef solve(nums):\n    return sorted(nums)\n```');
            expect(result.requests.filter(r => r.url.startsWith(P3A_API)).map(r => r.url)[0]).toBe(`${P3A_API}/api/v3/home-threads/1001`);
        });
    }

    test('convert: 1Point3Acres API failure exits non-zero with the reason', async () => {
        const result = await runCli(['convert', `${P3A}/home/thread/1003`]);
        expect(result.status).toBe(1);
        expect(result.stderr).toContain('HTTP 403 during thread');
        expect(result.stdout).toBe('');
    });

    test('convert: US Card Forum topic gets page title, tags and every raw page', async () => {
        const result = await runCli(['convert', `${USCF}/t/amex-platinum-offer/2001`]);
        expect(result.status).toBe(0);
        expect(result.stderr).toContain('Filename:   Amex Platinum offer.md');
        expect(result.stdout).toMatch(/^---\ntitle: "Amex Platinum offer"\n/);
        expect(result.stdout).toContain('  - credit-cards');
        expect(result.stdout).toContain('Second page reply.');
        const raw = result.requests.filter(r => r.url.startsWith(`${USCF}/raw/`));
        expect(raw.map(r => r.url)).toEqual([1, 2, 3].map(n => `${USCF}/raw/2001?page=${n}`));
        expect(raw.every(r => r.headers.accept === 'text/plain')).toBe(true);
    });

    test('convert: LINUX DO topic through Discourse /raw/ with the clean title', async () => {
        const result = await runCli(['convert', `${LINUXDO}/t/topic/400001`]);
        expect(result.status).toBe(0);
        expect(result.stderr).toContain('Adapter:    LINUX DO');
        expect(result.stderr).toContain('Filename:   [开源] 把网页转成 Markdown 的油猴脚本.md');
        expect(result.stdout).toMatch(/^---\ntitle: "\[开源\] 把网页转成 Markdown 的油猴脚本"\n/);
        expect(result.stdout).toContain('  - linuxdo');
        expect(result.stdout).toContain('第二页：感谢分享');
        expect(result.requests.filter(r => r.url.startsWith(`${LINUXDO}/raw/`)).map(r => r.url)).toEqual([1, 2, 3].map(n => `${LINUXDO}/raw/400001?page=${n}`));
    });

    test('convert: V2EX topic through the public API, with supplements and replies', async () => {
        const result = await runCli(['convert', `${V2EX}/t/900001`]);
        expect(result.status).toBe(0);
        expect(result.stderr).toContain('Adapter:    V2EX');
        expect(result.stdout).toMatch(/^---\ntitle: "分享一个把网页转成 Markdown 的油猴脚本 \[开源\]"\n/);
        expect(result.stdout).toContain('  - 分享创造\n  - 油猴\n');
        expect(result.stdout).toContain('### Supplement 1');
        expect(result.stdout).toContain('**#3 livid**');
        // The CLI loads the page itself first, as for every site.
        expect(result.requests.filter(r => r.url.startsWith(V2EX)).map(r => r.url)).toEqual([
            `${V2EX}/t/900001`, `${V2EX}/api/topics/show.json?id=900001`, `${V2EX}/t/900001?p=1`,
        ]);
    });

    test('convert: generic page via Jina Reader, honouring --jina-token', async () => {
        const result = await runCli(['convert', `${BLOG}/post`, '--jina-token', 'secret-token']);
        expect(result.status).toBe(0);
        expect(result.stdout).toContain('title: "Reader Title"');
        expect(result.stdout).toContain('description: "Reader description"');
        expect(result.stdout).toContain(`Reader rendered **markdown** for ${BLOG}/post`);
        const jina = result.requests.find(r => r.url === `${JINA}/${BLOG}/post`)!;
        expect(jina.headers.authorization).toBe('Bearer secret-token');
        expect(jina.headers['x-target-selector']).toContain('article');
    });

    test('convert: falls back to DOM parsing when Jina Reader fails', async () => {
        const result = await runCli(['convert', `${BLOG}/jina-fails`]);
        expect(result.status).toBe(0);
        expect(result.stderr).toContain('falling back to DOM parsing');
        expect(result.stdout).toContain('title: "A Field Guide to Markdown"');
        expect(result.stdout).toContain('author: "Grace Hopper"');
        expect(result.stdout).toContain('Markdown is **plain text** with *light* syntax and ~~no~~ fuss.');
    });

    test('convert --strategy api-only fails instead of falling back', async () => {
        const result = await runCli(['convert', `${BLOG}/jina-fails`, '--strategy', 'api-only']);
        expect(result.status).toBe(1);
        expect(result.stderr).toContain('No API available');
    });

    test('convert --strategy dom-only over real HTTP, -o file, --no-frontmatter', async () => {
        const server = await serve({ '/article': blogArticle });
        try {
            const out = join(tempDir(), 'note.md');
            const result = await runCli(['convert', `${server.url}/article`, '-s', 'dom-only', '-o', out, '--no-frontmatter']);
            expect(result.status).toBe(0);
            expect(result.stdout).toBe('');
            expect(result.stderr).toContain(`Written to: ${out}`);
            const markdown = readFileSync(out, 'utf8');
            expect(markdown.startsWith('# A Field Guide to Markdown')).toBe(true);
            expect(markdown).toContain('```\nconst answer = 42;\n```');
            expect(markdown).toContain('*   First item');
            expect(markdown).toContain('[the spec](https://example.org/spec)');
            for (const removed of ['Site navigation', 'Footer links', 'script content']) expect(markdown).not.toContain(removed);
            expect(result.requests.some(r => r.url.startsWith(JINA))).toBe(false);
        } finally {
            await server.close();
        }
    });

    test('a page the site does not give is reported, never converted', async () => {
        const server = await serve({});
        try {
            const result = await runCli(['convert', `${server.url}/refused`, '-s', 'dom-only']);
            expect(result.status).toBe(1);
            expect(result.stderr).toContain(`HTTP 404: the site did not give this page to ${UA}`);
            expect(result.stdout).toBe('');
        } finally {
            await server.close();
        }
    });

    test('implicit convert when the first argument is a URL', async () => {
        const result = await runCli([`${P3A}/home/thread/1002`]);
        expect(result.status).toBe(0);
        expect(result.stdout).toContain('# Visa timeline 2026');
    });

    test('file: a new thread is added; the same thread later updates its note and keeps what is gone', async () => {
        const [exports, vault] = [join(tempDir(), 'exports'), join(tempDir(), 'vault')];
        expect((await runCli(['batch', `${P3A}/home/thread/1001`, `${P3A}/home/thread/1002`, '-d', exports])).status).toBe(0);
        const file = async (...flags: string[]) => JSON.parse((await runCli(['file', exports, '--into', vault, '--json', ...flags])).stdout) as { status: string; note: string; changes?: Record<string, unknown> }[];

        expect((await file('--dry-run')).map(entry => entry.status)).toEqual(['new', 'new']);
        const [first] = await file();
        expect(readdirSync(vault).sort()).toEqual(['Offer 比较- Google vs Meta.md', 'Visa timeline 2026.md']);
        expect((await file()).map(entry => entry.status)).toEqual(['unchanged', 'unchanged']);

        // The note moved, was renamed, and holds a reply the site has removed since.
        const moved = join(vault, 'Offers', 'Google or Meta.md');
        mkdirSync(join(vault, 'Offers'));
        const text = readFileSync(first.note, 'utf8');
        const marker = text.match(/^<!-- post:(\d+) -->$/m)![0];
        writeFileSync(moved, text.replace(marker, `<!-- post:7 -->\n**gone** - *2026-01-01T00:00:00.000Z*\n\nRemoved advice.\n\n---\n\n${marker}`));
        writeFileSync(first.note, 'A note of my own.');
        const again = (await file()).find(entry => entry.note === moved)!;
        expect(again).toMatchObject({ status: 'updated', changes: { added: [], edited: [], removed: ['7'] } });
        const updated = readFileSync(moved, 'utf8');
        expect(updated).toContain('No longer on the site');
        expect(updated).toContain('Removed advice.');
        expect(readFileSync(first.note, 'utf8')).toBe('A note of my own.');
    });

    test('logged out: what needs a login is named, and a saved note keeps the replies it already has', async () => {
        const [exports, vault] = [join(tempDir(), 'exports'), join(tempDir(), 'vault')];
        const url = `${P3A}/home/thread/1001`;
        const file = async () => JSON.parse((await runCli(['file', exports, '--into', vault, '--json'])).stdout) as { status: string; note: string; changes?: Record<string, unknown> }[];
        expect((await runCli(['batch', url, '-d', exports])).stderr).not.toContain('login required');
        const [{ note }] = await file();

        const env = { MARKIFY_E2E_LOGGED_OUT: '1' };
        const result = await runCli(['batch', url, `${P3A}/home/thread/1014`, '-d', exports], { env });
        expect(result.stderr).toContain('! Not included: nested replies ×2 (login required)');
        expect(result.stderr).toContain('Failed: HTTP 401 during thread: 请先登录');
        expect((await file())[0].changes).toMatchObject({ added: [], edited: [], removed: [], unconfirmed: ['10010023', '10010024'] });
        expect(readFileSync(note, 'utf8')).toContain('> Nested reply 4 to 1001002');
        expect(readFileSync(note, 'utf8')).not.toContain('No longer on the site');
    });

    test('batch asks a site that wants a pause for nothing more, and goes on with other sites', async () => {
        const dir = join(tempDir(), 'out');
        const result = await runCli(['batch', `${P3A}/home/thread/1024`, `${P3A}/home/thread/1002`, `${USCF}/t/slug/2002`, '-d', dir]);
        expect(readdirSync(dir)).toEqual(['Chase 5-24 rule.md']);
        expect(result.stderr).toContain('Not asked for: www.1point3acres.com asked to stop earlier in this run');
        expect(result.requests.some(r => r.url.includes('1002'))).toBe(false);
    });

    test('batch writes one file per URL and reports failures', async () => {
        const dir = join(tempDir(), 'out');
        const result = await runCli(['batch', `${P3A}/home/thread/1002`, `${USCF}/t/slug/2002`, `${LINUXDO}/t/topic/400002`, `${P3A}/home/thread/1003`, '-d', dir]);
        expect(result.status).toBe(0);
        expect(readdirSync(dir).sort()).toEqual(['Chase 5-24 rule.md', 'Visa timeline 2026.md', '求助：Docker 容器无法访问外网 - DNS 问题.md']);
        expect(readFileSync(join(dir, 'Chase 5-24 rule.md'), 'utf8')).toContain('Single page topic.');
        expect(result.stderr).toContain('Done: 3 succeeded, 1 failed');
        expect(result.stderr).toContain('HTTP 403 during thread');
    });
});
