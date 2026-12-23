# AGENTS.md

Rules that are specific to Markify. How the workspace is built, configured, tested and released is in [DEVELOPMENT.md](DEVELOPMENT.md); the end-to-end harness is in [packages/e2e/README.md](packages/e2e/README.md).

## What Markify is for

Markify saves forum threads and web pages as Markdown, exactly as written. AI agents are its first users, through the `window.markify` console API, the CLI and the MCP server; on-page controls for people come second.

1Point3Acres, US Card Forum and Reddit matter most. The other supported sites must keep working but are not a priority.

## Map

| Path | Holds |
| --- | --- |
| `config/` | Every tunable value: site profiles in `adapters/`, texts, theme, templates, package identity |
| `packages/core` | Routes, profile schema, protocol engines, Markdown conversion; no browser-only code |
| `packages/userscript` | The Tampermonkey script: page UI, batch downloads, history, console API |
| `packages/cli`, `packages/mcp` | The same core for the terminal and for AI agents |
| `packages/e2e` | Playwright tests against offline fixture sites, plus opt-in checks of the real sites |

## Rules

- **A site is a profile.** Add or change a site in `config/adapters/<site>.toml`. Code changes only for a new protocol, as one engine registered in `packages/core/src/adapters/engines.ts`.
- **Verbatim output.** Never summarize, reword or silently drop content. What cannot be exported is noted in the file.
- **Be gentle with sites.** Keep requests few and use the profile's delays. Stop at a login wall or bot check and report it; never bypass it.
- **No private data in the repository.** It is public: fixtures, screenshots, test evidence, issues and pull requests hold invented or public content only, never pages from someone's signed-in browser.
- **Built files are outputs.** Do not edit `dist/` or `packages/userscript/dist/` by hand. `dist/markify.user.js` on `main` is what Greasy Fork publishes, so only the release workflow changes it.
- **The version** lives in `config/package.toml` and every `package.json`; `scripts/stage-release.ts` fails when they differ. Change it or push a `v*` tag only when a release is asked for.
- **`bun.lock` stays at `"lockfileVersion": 1`.** Dependabot cannot read a newer format.

## Verify

```bash
bun install --frozen-lockfile
bun run validate   # unit tests, typecheck, build
bun run test:e2e   # build, then the offline browser, CLI and MCP tests
```

Run both for any change to `packages/` or `config/`, and add or update the end-to-end test of what changed. The offline suite does not prove that a real site still works; say so unless the live checks ran.

For a change people can see, add test evidence to the pull request ([how](DEVELOPMENT.md#test-evidence-on-pull-requests)).
