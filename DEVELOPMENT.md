# Markify development

Markify is a Bun/Nx workspace. The browser package is a Tampermonkey userscript; core contains the platform-independent route, profile, protocol, and Markdown code.

## Local workflow

```bash
bun install
bun run test
bun run typecheck
bun run build
```

The installable versioned file is written to `packages/userscript/dist/markify-v<version>.user.js`. The release staging command validates the version and copies it to `dist/markify.user.js` for the stable update URL:

```bash
bun run stage:release -- 0.0.7
```

For a local Tampermonkey development script, enable **Allow access to file URLs** and use a stub whose `@require` points to the absolute versioned file (write your home folder out in place of `$HOME`; Tampermonkey does not expand it), for example:

```text
file://$HOME/Documents/Git/Markify/packages/userscript/dist/markify-v0.0.7.user.js
```

Rebuild after source or profile changes, then reload the target page. The `@match` and `@connect` metadata are generated from validated profiles during the userscript build.

## Configuration and extension

Each `config/adapters/*.toml` file is a validated profile. It declares:

- stable identity and aliases used by history;
- HTTPS origins, activation matches, and route patterns (a route can also require query parameters and take its id from one, e.g. `forum.php?mod=viewthread&tid=…`);
- named listing layouts with feed roots, row/link/title selectors, and exclusions;
- a typed protocol engine (`forum-json`, `discourse-raw`, `v2ex-api`, `reddit-json` or `discuz-html`);
- endpoint templates, field paths, response checks, pagination, and delays;
- runtime polling/debounce/timeout values, the pause between two threads of a batch, and export filename templates;
- the User-Agent of the CLI and MCP server (`[http] user_agent` in `config/notifications.toml`). It names Markify; keep it honest, and let a site that refuses it be reported as such;
- `api.response.message_field`, where the site says in its own words why it refuses (请先登录). Failures show it to the user; without it they say that a login may be needed;
- `http.challenge_markers`, texts of the site's human-check page. Meeting one, or HTTP 429, ends the export with `CHALLENGE` or `RATE_LIMITED`, and `stopsBatch()` ends any batch.

A `forum-json` profile can also map, all optional:

- `api.bbcode_tags`: the forum's own tags. Any other `[bracketed]` text is kept as the author wrote it.
- `api.fields.extra` (thread values for the frontmatter), `post_extra` (counts after a post's date), `ratings` and `rating`, `post.reply_to` and `post.reply_to_id`. A path can go through a list: `tags.displayname`.
- `api.options_endpoint` with `fields.has_options`, `fields.options` and `[[options]]`: the thread's form. The API sends ids and codes, `[[options]]` names them. Add an entry when a report says `option names`; the filters above a 1Point3Acres board list the codes and names of most of them, and the form for a new thread lists the rest. Set `locked = true` on an entry the site shows only after unlocking it, so that an export says so instead of carrying the answer.
- `api.hidden_pattern`: the line the site shows in place of content that needs a login or more points. The report counts it as missing.
- `api.fields.unsupported`: parts Markify cannot convert, so the report and the file name them.

`[watch]` in a profile gives a site watch mode: the JSON list to read, where its fields are, and the rules that pick a thread (`packages/core/src/adapters/watch.ts` finds them, `packages/userscript/src/watch.ts` runs the rounds). A site without the section has no watch mode.

`[replies]` in a profile marks the threads the reader has answered: the site's own list of their replies, how to ask for it (`account_endpoint` first where it goes by name or number; `{offset}`, `{page}` or `{cursor}` for the next page), and where its fields are. `packages/core/src/adapters/replies.ts` reads it, `packages/userscript/src/replies.ts` decides when and keeps the result, `reply-marks.ts` draws the mark and its card. What a user may change (`repliesOverrideSchema`) has its defaults and bounds in the schema, once; the settings page builds its fields from the same bounds. The card's width and delays are in `[ui.replies]` of `config/ui.toml`. A site without the section has no marks. Its end-to-end test is one `repliesSuite({...})` call.

`[hide]` is what a reader does not want on lists. Marking by hand works on every site with listing layouts. Rules are the user's configuration: profiles, docs and tests hold none of real use, only made-up examples. They are stored by id (`user-…`) with a name, the lists they are for, and `when`, the rule as text; a site can change parts of one made for all sites (`mergeHideRules`). `[batch.layouts.fields]` says where a row shows what a rule can look at. `[hide.post]` says how to read a thread's first post alone; a site without it gives rules only what the list shows. `packages/core/src/adapters/hide.ts` decides about a thread and reads a post, `packages/userscript/src/hide.ts` keeps the marks (`markify_hidden_v1`) and posts (`markify_posts_v1`) and decides, `row-hiding.ts` draws it. The end-to-end test of a site is one `hideSuite({...})` call.

The rule language is in `packages/core/src/rules/`. `registry.ts` holds the fields and operators: a new one is one entry there, and the parser, the matcher and the settings page follow; a field that stands on the row also needs its selector in the profiles. `parser.ts` is the only file that knows the parsing library, [jsep](https://github.com/EricSmekens/jsep); `syntax.ts` gives its tree a meaning and writes rules back as text; `problems.ts` says what is wrong, in both languages; `match.ts` compares, with "not known" as a third answer; `upgrade.ts` reads rules as the first version stored them. In the userscript, `rule-form.ts` turns a rule into conditions and back, and `rule-editor.ts` draws them.

`[snapshot]` in a profile lets `markify file` update a saved thread (`packages/core/src/snapshot.ts`): `post_pattern` finds where a post starts and its id, `volatile` lists lines whose counts are not an edit, `gap_pattern` is the note an incomplete export leaves. Change them together with the templates they match. The texts it adds are in `config/templates.toml`.

An engine that sends several requests for one thread wraps the transport once with `pacedFetcher` (`packages/core/src/adapters/protocol.ts`), so `api.page_delay` lies between every two of them, whatever they ask for.

A thread's route key is its site and id, not its address: Discourse changes the address while the reader scrolls, and that must not restart anything. `ThreadMark` (`packages/userscript/src/thread-mark.ts`) keeps the ✓ on the title when a page draws the title again.

Dates in file names and frontmatter are the user's local date (`formatDate`).

Every `forum-json` export reports what it holds (`ExportReport` in `packages/core/src/types.ts`): add to `missing` whenever a part of the thread is left out. The file has to say so too. Something missing in its place leaves a trace there (`[replies_gap]`, the name of an attachment) and gets a `count`; a part left out whole has none, and is then named under the body with the profile's `not_included` template.

A `discourse-raw` export has a report when the topic JSON lists the topic's posts (`post_stream.stream`, the ids of all posts the reader can see). Fewer posts in the raw pages than in that list are reported and noted at the top of the file. Do not go by post numbers, which skip deleted posts, nor by `posts_count`, which leaves out notices such as "closed the topic".

The profile schema is implemented in `packages/core/src/config/schema.ts`. Disk loading is explicit through `packages/core/src/config/disk.ts`; browser builds receive the validated registry through Vite. Do not add site-specific branches to the batch manager, navigation controller, transport, or history module.

To add a site using an existing protocol, add one profile and sanitized route/layout/API fixtures. To add a new protocol, add a typed engine to `packages/core/src/adapters/engines.ts` and register it once. A synthetic third-site profile is covered by the core extension test.

User overrides are limited to schema-approved enablement, runtime bounds, reply marks, hide rules, and templates. Their precedence is bundled defaults, site profile, global override, site override, then invocation override. Legacy template state is migrated once to `markify_overrides_v1` with a backup at `markify_templates_backup_v1`; a fresh install does not invent a legacy override.

## Tests and browser smoke checks

Core tests cover profile validation/migration, route ambiguity, synthetic profile conversion, API failures, comment pagination, Markdown conversion, and filename rendering. Userscript tests cover GM transport cancellation, route lifecycle, exact current-layout extraction, selection cleanup, partial batches, cancellation, and history aliases.

End-to-end tests (`packages/e2e`, Playwright) exercise the shipped artifacts offline against fixture sites, one Playwright project per site. 1Point3Acres has the deepest coverage: every thread route, BBCode, comment pagination, API failure modes, cancellation, listings, batch ZIPs and SPA navigation. The CLI and MCP server run as real subprocesses. See `packages/e2e/README.md` for the harness and how to add a site.

```bash
bun run test:e2e        # build, then all projects
bun run test:e2e:1p3a   # build, then only 1Point3Acres
```

A scheduled workflow also runs the 1Point3Acres checks against the real site, logged out, and tracks failures in a `live-e2e` issue. See `packages/e2e/README.md`.

For live checks, use a logged-in browser and verify:

1. `/home/discover/38` gets one panel and one checkbox per rendered feed row, with sidebar links excluded.
2. Pagination replaces rows, resets selection, and keeps one panel.
3. `/home/thread/<id>` shows the single toolbar and Copy/Download produce readable Markdown.
4. A selected batch produces an observed ZIP containing only successful files; failures remain retryable and are absent from history.

The live API may expose nested replies differently from the advertised reply count. The JSON engine stops only at a verified terminal page and fails on repeated pages or page-limit exhaustion; do not claim complete comment coverage without checking the captured page count.

### Test evidence on pull requests

Put before and after screenshots and the output of hands-on checks in the pull request's **Artifacts** tab ([documentation](https://docs.github.com/en/pull-requests/reference/pull-request-artifacts), public preview).

- The repository is public: capture only the offline fixture sites in Playwright's own browser profile, never anyone's own browser or signed-in pages, and look at every image before publishing it.
- Publish Markdown with `gh pr-artifact publish <number> --name <topic> --body-file <report.md> --attach <image>` (`gh extension install github/gh-pr-artifact`). Where the extension cannot be used, as in cloud sessions, use the REST API:

```bash
jq -n --rawfile body report.md --arg sha <head-sha> '{body: $body, commit_oid: $sha}' |
  gh api -X PUT 'repos/{owner}/{repo}/pulls/<number>/artifacts/<topic>' --input -
```

- An artifact belongs to one commit, so publish again after the last push; the same name replaces it. Only signed-in people who turned the preview on see the tab, so state the result in the description too.

## Dependency updates

Dependabot opens grouped updates every Monday (`.github/dependabot.yml`). When the `Tests` workflow passes, its `dependabot-merge` job merges minor and patch updates; major updates wait for a person. To make another check gate those merges, add its job to that job's `needs`. Keep `bun.lock` at `"lockfileVersion": 1`, the newest format Dependabot reads.

The `dependency-review` job blocks a pull request that adds a dependency with a high-severity vulnerability or a license outside `.github/dependency-review.yml`. CodeQL (`.github/codeql.yml`) scans the source and the workflows on every pull request and weekly; its findings are under the repository's Security tab.

`.github/workflows/actions.lock` pins every GitHub Action to one commit, and GitHub runs only those commits. After changing any `uses:` line or adding a workflow, run `gh actions-lock` (`gh extension install github/gh-actions-lock`) and commit both files; do not edit the lockfile by hand. Write exact versions (`@v7.0.1`), and refer to the repository's own actions as `$/.github/actions/<name>`. A workflow that is out of step with the lockfile does not start at all, so `Tests` checks it. Dependabot updates the lockfile together with each action.

Every `Tests` run on `main` keeps the userscript it tested as the `markify-userscript` artifact for a week. Where artifacts cannot be downloaded, start `Tests` by hand on `main` with **preview** set to `publish`: once the tests pass, the script is on the throwaway branch `preview/userscript` and its SHA-256 is in the run summary. Start it again with `remove` to delete that branch.

## Release

The tag workflow runs the full validation/build chain, checks every package version against `config/package.toml`, stages the versioned and stable artifacts, and publishes the versioned userscript. Publishing, tagging, and pushing are separate release actions; local development only builds and stages files.

Each released userscript carries a signed build attestation. To check that a downloaded file came from this repository's release workflow:

```bash
gh attestation verify markify-v<version>.user.js --repo isandrel/Markify
```
