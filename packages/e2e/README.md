# Markify end-to-end tests

Playwright tests for the shipped artifacts, run fully offline:

- **userscript**: the built `packages/userscript/dist/markify-v<version>.user.js` runs in Chromium. `support/harness.ts` acts as the userscript manager. Its `@match` decides where the script runs, its `@require` list loads first, and the test process backs `GM.*` (storage, `xmlHttpRequest`, notifications, clipboard, menu commands).
- **tools**: the CLI and MCP server run as real `bun` subprocesses. `support/offline-fetch.ts` is preloaded so `fetch` hits the fixtures.

Every remote host is replaced by a fixture module in `fixtures/sites/`. Requests to any other host fail the test.

```bash
bun run test:e2e        # from the repo root: build, then every project
bun run test:e2e:1p3a   # build, then only the 1Point3Acres project
cd packages/e2e && ./node_modules/.bin/playwright test --project=1point3acres -g "batch"
```

Use the local `./node_modules/.bin/playwright`, not a global `npx playwright`. Two Playwright copies break `test.describe`.

## Projects

| Project | Folder | Covers |
| --- | --- | --- |
| `1point3acres` | `tests/1point3acres/` | Thread export on every route, BBCode, nested replies, parts left out named in the file, comment pagination, API failure modes, cancellation, discover/forum/tag listings, batch ZIPs, SPA navigation, history |
| `uscardforum` | `tests/uscardforum/` | The shared Discourse suite (`support/discourse-suite.ts`) for US Card Forum |
| `linuxdo` | `tests/linuxdo/` | The same Discourse suite for LINUX DO |
| `v2ex` | `tests/v2ex/` | V2EX: topic from the API, supplements, tags and every reply from the topic pages (several pages, a lagging replies API), www and bare host, node/recent/tag/member/home batches, history markers |
| `reddit` | `tests/reddit/` | Reddit: post and comment tree from the JSON API, "load more comments" and "continue this thread", galleries and link posts, private communities, www and old Reddit, feeds in both layouts, update checks from the comment count |
| `discuz` | `tests/discuz/` | Discuz! forums (恩山 under `/forum`, 卡饭 at the root): every page of a thread, both URL styles, quotes/code/lazy images/attachments, anti-copy filler and smilies removed, the forum's refusal notice, board and guide lists without sticky threads, last-reply times in the forum's time zone |
| `userscript` | `tests/userscript/` | Site-independent behaviour: metadata, toolbar, drag, menus, settings, config import/export/migration, and the token-gated `window.markify` console API |
| `tools` | `tests/tools/` | CLI subcommands and MCP tools |
| `live-dryrun` | `tests/live/` | The real-site specs run against the fixtures, which keeps them correct in every run |
| `live` | `tests/live/` | The same specs against the real sites, logged out (only when `MARKIFY_E2E_LIVE=1`) |

The Discourse suite covers raw-page joining, Discourse-only syntax (uploads, quotes, `[details]`) and topic JSON metadata, the clean topic title (Discourse page titles are "Topic - Category - Site"), slugless and post-number URLs, Copy, posts the site lists but does not send, 403/404/429/500 failures, category/latest/tag/search batches, infinite-scroll rows, and history markers.

`support/replies-suite.ts` covers the marks of threads the reader has answered, for every site with a `[replies]` section: hover, click, touch and keyboard, the links, how often the site is asked, signed out, a rate limit, turning it off, and a screenshot at phone, tablet and desktop size.

`support/hide-suite.ts` covers hiding threads for a site: by hand on a row and from the thread's page, a rule made in the settings, a rule that reads the first post, backup and restore, and screenshots at the three sizes. `tests/1point3acres/hide.spec.ts` adds the rule editor (groups, text, preview, copying rules), `tests/userscript/hide-fields.spec.ts` what each site's list shows beside the title.

## Real-site checks

`.github/workflows/live-e2e.yml` runs the `live` project every Monday and when started by hand (**site** limits it to one site, for fewer requests). It uses public content only.

- **1Point3Acres:**
  - the thread and comments API against the profile's field mapping;
  - real threads converted end to end by the CLI, where every reply must be either exported or noted as missing (nested replies behind login);
  - in the browser: discover feed, single and batch export, the legacy BBS URL and pagination.
- **US Card Forum, LINUX DO:** every userscript feature in the browser, finding topics on the real `/latest` page and reading data from inside the page, the way the userscript does:
  - checks that need only the page: list checkboxes, "updated since download" markers from the list's activity times, list → topic navigation, the console API's `status`/`list`, settings;
  - checks that need data (`/raw/`, `*.json`): batch ZIP with frontmatter, topic export (title, author, tags, every raw page, portable Markdown, upload links), Copy, thread-page update check, history-page checks, console API export, the CLI.
- **Discuz! (恩山, 卡饭):** threads found on the guide page; the CLI exports one, and in the browser a thread page and the guide list. 卡饭 rate-limits guests now and then; its notice or HTTP 403 makes the checks skip.
- **Reddit:** posts found through the subreddit's JSON; the CLI exports one, and in the browser a post page and a subreddit feed. Reddit blocks many data-centre IPs outright (HTTP 403, "blocked by network security"), so from GitHub-hosted runners these skip.
- **V2EX:** topics found through the public API; the CLI exports one end to end. In the browser: `/recent` checkboxes and "updated" markers, topic export (every reply from its pages, supplements, tags) and Copy, a node-page ZIP, the thread-page update check. V2EX challenges the headless browser from data-centre IPs, so those checks skip there.

Data-centre IPs (GitHub-hosted runners, cloud sandboxes) get bot-protection pages ("请稍候…" / "Just a moment…", HTTP 403) from www.1point3acres.com and LINUX DO. US Card Forum often lets the browser load pages but challenges its data requests, and sometimes the pages too: page-only checks then still run, and data checks skip with that reason. 1Point3Acres' API still answers, so its API checks run. Everything that's challenged is **skipped** with that reason, never bypassed: the test browser keeps its own user agent, which says HeadlessChrome.

A home network does not lift this for the browser checks. Run once on a home Mac (2026-12-25, logged out, Playwright's own browser):

| Site | Without a browser (API, CLI) | In the browser |
|---|---|---|
| 1Point3Acres | passed | refused (HTTP 403) |
| US Card Forum | passed | refused (HTTP 403) |
| Reddit | refused (HTTP 403) | refused (HTTP 403) |

So a run by hand on your own computer (command below) adds the CLI check for US Card Forum. The userscript's buttons on these three sites are covered by the fixtures only; to see them on the real pages, install the userscript in the browser you normally use and try them there.

Do not register your computer as a runner of this repository: GitHub says self-hosted runners [should almost never be used for public repositories](https://docs.github.com/en/actions/reference/security/secure-use), because anyone can open a pull request that runs code on them.

Repository variables, for a private copy with its own runner:

- `LIVE_RUNNER`: the runner label, for example `self-hosted`. On such a runner a blocked page fails instead of skipping.
- `LIVE_THREAD_IDS` (optional): comma-separated public 1Point3Acres thread ids, used when the group listing API is unavailable. The default is `1184303`.

Results:

- A failing run opens a `live-e2e` issue, which is commented on only when the failures change. The next passing run closes it.
- The run summary and the log of its last step list skipped checks and notes: replies behind login, the site's own words for a thread that needs one, requests per export.
- The `live-e2e-report` artifact holds traces plus page, API and export samples, so a site change can be turned into an updated profile and fixture.
- To run locally (needs internet): `bun run --filter @markify/e2e test:e2e:live`. Add `MARKIFY_E2E_BLOCKED=fail` to treat blocked pages as failures.

## Adding a site

**Another Discourse forum** needs no new test code:

1. Add `config/adapters/<site>.toml`, copied from `linuxdo.toml`, with the new origin, title cleanup and tags.
2. Add `fixtures/sites/<site>.ts` with one `discourseSite({...})` call describing a few topics, a category, a tag, the latest list and a search, and register it in `fixtures/index.ts`.
3. Add `tests/<site>/<site>.spec.ts` with one line: `discourseSuite({ id, spec, tags })`. Then add a project in `playwright.config.ts` and an entry in `tests/live/discourse.spec.ts`.

**A site on another protocol** (`forum-json`, `v2ex-api`, `reddit-json`, `discuz-html`, or a new engine) also needs no harness changes:

1. Add the profile in `config/adapters/<site>.toml`, as described in `DEVELOPMENT.md`.
2. Add `fixtures/sites/<site>.ts`. It exports a `FakeSite` (`origins` plus `respond(url)`) serving the pages, listings and API responses the profile uses. `1point3acres.ts` is the example for SPA navigation and failure modes.
3. Register it in `fixtures/index.ts` (`sites` array) and re-export its constants.
4. Add `tests/<site>/*.spec.ts` using `test`/`expect` from `support/harness`, and a project entry in `playwright.config.ts`.

Harness helpers available to every site:

- `markify.open(url)` opens a page and waits for the userscript to start.
- `markify.download(fn)` returns the file name and text. `markify.downloadZip(fn)` returns the archive name and unzipped files.
- `markify.store` holds GM storage (seed it before `open`). `markify.notifications` and `markify.clipboard` record GM output. `markify.requests` and `markify.apiRequests(prefix)` record traffic, including `via: 'gm'` and `anonymous`.
- `markify.loggedOut = true` makes the fixture sites answer as they do without a login (`loggedOut` in the site's `FakeSite`); for the CLI and MCP server set `MARKIFY_E2E_LOGGED_OUT=1`.
- `markify.intercept(url, handler)` replaces a response for one test, and `'hang'` never answers. `markify.hold(url)` pauses a request until `release()`. `markify.abortedRequests` lists cancelled GM requests.
- `markify.runMenu(label)` invokes a registered menu command.
- In live specs, `markify.get(url)` fetches as the CLI does, as a plain client that names Markify (offline it reads the fixtures). `isChallenge()` and `skipBlocked()` apply the shared bot-protection policy.
