# Markify

Convert web pages to Obsidian-formatted Markdown with YAML frontmatter using a Tampermonkey userscript.

## Features

- 📥 **Dual Action Buttons** - Separate Download and Copy buttons for convenience
- 🎯 **Draggable UI** - Move buttons anywhere on screen (position auto-saved)
- 📝 **Configurable Templates** - Customize markdown output with placeholders
- 🎨 **Site Adapters** - Smart content extraction for different websites
- ⚙️ **Settings page** - Per-site or all-site file names, timeout, templates, on/off, AI console token, settings backup (Tampermonkey menu → Settings)
- 📜 **Download history with update checks** - Each download keeps the thread's reply count and last activity. Thread pages, listings and the history page mark a downloaded thread as soon as it is saved (✓), and one that changed since (✓↻); check, re-download or remove them. Back the history up to a file and import it in another browser or on another computer (Tampermonkey menu → Download History). This backup is separate from the settings backup
- 💬 **Threads you replied to** - Lists mark the threads you answered, opened here before or not; hover or tap the mark to read your replies ([details](#threads-you-replied-to))
- 🙈 **Hide threads** - Take threads you don't want off every list, by hand or by rules you can change ([details](#hide-threads))
- 🔧 **Modular Config** - Organized TOML files in `config/` directory
- 🤖 **AI Console API** - Opt-in, token-gated `window.markify` so an AI agent driving your logged-in browser can export threads

## Installation

### Prerequisites

- [Bun](https://bun.sh/) - Fast JavaScript runtime
- [Tampermonkey](https://www.tampermonkey.net/) - Browser extension

### Build from Source

```bash
# Clone repository
git clone https://github.com/isandrel/Markify.git
cd Markify

# Install dependencies
bun install

# Validate, test, and build userscript
bun run validate

# Versioned output
open packages/userscript/dist/markify-v0.0.7.user.js

# Stage the stable update artifact at dist/markify.user.js
bun run stage:release -- 0.0.7
```

### Install in Tampermonkey

1. Copy contents of `packages/userscript/dist/markify-v0.0.7.user.js` (or the staged `dist/markify.user.js`)
2. Open Tampermonkey Dashboard → Create new script
3. Paste and save

## Usage

1. **Visit any webpage** matching your configured patterns
2. **Drag the buttons** to your preferred position (25% from top by default)
3. Click **📥 Download** to save as `.md` file
4. Click **📋 Copy** to copy to clipboard

### Without a login

Everything above works without a login too, for what the site shows to guests. What it keeps back is named, in the file and in the message after the download:

- **A thread that needs a login** is not saved; the message shows the site's own reason.
- **Parts of a thread**, such as 1Point3Acres' longer nested replies or text that needs more points, are listed after "Not included".
- **Parts Markify cannot convert**, such as a 1Point3Acres poll or video, are named under the text: `*Not included: poll (…).*`.
- **Posts that did not come**: for US Card Forum and LINUX DO, the export is compared with the site's own list of the topic's posts. If some are missing, the file starts with their number: `*Not included: posts ×2 (…).*`. Numbers skipped because posts were deleted do not count.
- **Pictures are links** to the site. Markify does not download them, so they show only as long as the site keeps them and lets you see them.
- **A saved note keeps what it has**: updating it with a guest's export (`markify file`) never removes replies or text the guest could not see.

A human check or rate limit stops the export. Markify does not get past either; open the site in your browser first.

### Threads you replied to

On 1Point3Acres, US Card Forum, LINUX DO and Reddit, every list Markify puts checkboxes on (boards, tags, search, favorites, bookmarks, feeds) also shows 💬 on the threads you have replied to, with the number of replies when there are several. It works for threads you never opened or downloaded in this browser, and for replies written on another device.

- **See your replies**: hover the mark, tap it, or move to it with Tab. The card shows your newest replies there (three, unless you change it), when you wrote them, and a link to each. A click or tap keeps it open; Escape or a click elsewhere closes it.
- **Where it comes from**: the site's own list of your replies, not the threads. Opening a list asks for it at most every 10 minutes: one request for who you are and one for your newest replies. The first time it reads up to five pages (three on Reddit), so very old replies may not be marked; raise the number of pages to reach further back.
- **What is kept**: the date, the link and the beginning of each reply (300 characters by default), in the userscript's storage on this device. Nothing is sent anywhere.
- **Settings**: **⚙️ Settings → Threads I replied to**, for all sites or for one. A site's own value wins; an empty field uses the default.

| Setting | Default | Range |
| --- | --- | --- |
| Mark them on lists (off also removes what was read) | on | |
| Mark: an emoji or a few letters | 💬 | up to 8 characters |
| Replies shown on the card | 3 | 1 to 50 |
| Read again after | 10 minutes | 5 to 1440 |
| Wait after a rate limit or human check | 120 minutes | 5 to 1440 |
| Pages read the first time | 5 (Reddit 3) | 1 to 50 |
| Characters kept per reply | 300 | 20 to 2000 |

Changing the pages or characters reads your replies again.

### Hide threads

On every list Markify puts checkboxes on, a thread can be taken away for good.

- **By hand**: click 🙈 beside a thread's checkbox. On the thread's own page, use **🙈 Hide this thread on lists, or show it again** in the Tampermonkey menu.
- **By rules of your own**: **⚙️ Settings → Hide threads → Rules → Add a rule**. Put a rule together from conditions and groups, or write it as text. While you do, the settings show which threads it would hide on the list you have open. Markify brings no rules; they are kept with your settings, for all sites or for one.
- **Nothing disappears unseen**: the panel at the bottom right counts what is hidden (`🙈 3 hidden`). Click there to see those threads in their place, each with the reason: hidden by you, or by which rule and the words it met. **Show again** or **Always show this one** brings a thread back, and no rule hides it after that.
- **Threads you replied to** are never hidden by a rule, only by hand.

**Rules as text.** The conditions and the text are two views of the same rule:

```text
(title contains ["guitar", "吉他"] or post matches /strings?/) and not (region is "上海" or replies > 100)
```

| Look at | What it is |
| --- | --- |
| `text` | everything the list shows of a thread, title included; `"guitar"` alone means the same as `text contains "guitar"` |
| `title`, `post` | the title; the first post |
| `anywhere` | `text` or `post` |
| `author`, `board`, `region`, `replies` | the same, where a list shows them and Markify can tell them apart ([sites](#sites-and-fields)) |

| Compare | Meaning |
| --- | --- |
| `contains "a"`, `contains ["a", "b"]` | has the word anywhere, or any of several; capitals do not matter |
| `is "a"` | is exactly that |
| `matches /…/` | fits the regular expression |
| `>`, `>=`, `<`, `<=`, `=` | for `replies` |

Join them with `and`, `or`, `not` and brackets; `and` binds before `or`. Chinese quotation marks and brackets work too. A condition about something the list does not show, or a post that cannot be read, leaves the answer open, and an open answer hides nothing.

**Only on some lists.** "Only on lists whose address contains" limits a rule, for example to `/home/forum/160`; **Only this list** fills in the one you have open.

**Copy rules** to another browser with **Copy or paste rules**, or write such a list yourself:

```json
{ "markify_rules": 1, "rules": [{ "name": "Guitars", "when": "title contains \"guitar\"", "pages": ["/home/forum/160"] }] }
```

<a id="sites-and-fields"></a>

| Site | `author` | `board` | `replies` | `post` |
| --- | --- | --- | --- | --- |
| US Card Forum, LINUX DO | ✓ | ✓ | ✓ | ✓ |
| Reddit, V2EX | ✓ | ✓ | ✓ | |
| Discuz! forums | ✓ | | ✓ | |
| 1Point3Acres | | | | ✓ |

On 1Point3Acres, `text` covers the author and the region.

**What a rule costs.** The title and everything else a list shows cost no request. A rule that looks at the first post needs one request per thread, and only for threads where the rest of the rule leaves the answer open. Posts are read one at a time with a pause of 1.5 to 3 seconds, while you look at the list, so such a thread goes away a little later. Each post is read once and kept for 30 days on this device (up to 4,000 characters). A rate limit or human check ends the reading. Rules go by words, not by meaning, so look at the hidden ones now and then.

| Setting | Default | Range |
| --- | --- | --- |
| Hide button and rules (off shows everything again and keeps your marks) | on | |
| Button: an emoji or a few letters | 🙈 | up to 8 characters |
| Posts read per visit to a list | 30 | 0 (never) to 100 |
| Wait after a rate limit or human check | 120 minutes | 5 to 1440 |

What you hid by hand is listed in the same place in the settings, and is part of the settings backup; importing a backup adds to what is already hidden.

## For AI agents: `window.markify`

Sites like 1Point3Acres hide content behind login and bot protection, which a local AI tool can't get past. An agent that drives **your own browser** can. Tools that do this include Chrome DevTools MCP (`evaluate_script`), Claude in Chrome, and Playwright attached to your profile. Markify then gives the agent Markdown directly, so it doesn't have to scrape the page.

It is **off by default**, and each site has its own **secret token**:

1. On the site, open the Tampermonkey menu and choose **🤖 AI Console API: copy token (turns it on for this site)**. The token goes to your clipboard and is never shown in the page.
2. Give the token to your agent. The agent runs:

```js
const m = await markify.connect('mfy_…');   // markify.help() lists the commands
await m.status();                            // site, page kind, thread id
await m.export();                            // the open thread → { ok, markdown, title, filename, metadata }
await m.export(1184303);                     // another thread on this site, by id or URL
const { items } = await m.list();            // rows of the open listing page, with `downloaded`, `replied` and, for threads you hid, `hidden`
await m.exportMany(items.slice(0, 50).map(i => i.id), { zip: true, markdown: false });
await m.history();
await m.replies();                           // your own replies on this site, as last read for the 💬 marks
```

Saving a long list, for example your 1Point3Acres favorites (`/home/favorite`; scroll down to load all of them) or US Card Forum bookmarks:

1. `list()` returns the rows, each with `downloaded`.
2. Call `exportMany` with up to 50 ids. Threads already in the download history are skipped without a request, so calling it again with the same ids resumes where it stopped. `{ refetch: true }` exports them again; `{ refetch: 'changed' }` asks for each saved thread's state (one light request) and exports only the ones with new activity.
3. Read each result's `report`: `complete`, the number of `posts` and `replies`, and `missing`, which names every part the site has but the file does not, with the reason.
4. If the answer has `stopped`, the site asked for a pause (`RATE_LIMITED`) or a human check (`CHALLENGE`). Nothing more was requested, and `remaining` lists the ids left. Wait, or let the user pass the check, before going on.

To keep the files in a folder of notes, run `markify file ~/Downloads/export --into <notes folder>`. A thread that already has a note there updates it: new replies are added, and posts or text the site no longer has are kept and marked. Threads are matched by their source address, so notes can be moved and renamed. It makes no request; `--dry-run` shows what would happen.

Limits:

- Exports return Markdown. A file is saved, and recorded in history, only with `{ download: true }` or `{ zip: true }`.
- It only reaches threads on the current site.
- Exports run one at a time, at most 50 per batch, with a pause between threads. Each site sets its own (`runtime.batch_min_ms` and `batch_max_ms` in its profile), and a 1Point3Acres thread that needs several requests also pauses between them (`api.page_delay`).
- Failures come back as `{ ok: false, error: { code, message } }`. A call without a valid token is rejected with `DISABLED`, `UNAUTHORIZED`, or `LOCKED`. Five wrong tokens lock the API until you copy the token from the menu again or reload the page.
- **🤖 AI Console API: turn off and revoke token** stops it at once, including for agents that already connected. Turning it on again issues a new token.

Page scripts (including ads) can see `window.markify` once it is on. They can't use it without the token, and they can't replace it. Only give the token to agents you trust, and only on sites you use them on. Where the browser supports [WebMCP](https://github.com/webmachinelearning/webmcp), the same commands are also registered as `markify_*` tools, and each one takes the token as an input.

### From Claude Desktop, Claude Code and other MCP clients

Markify's MCP server (`packages/mcp`) can use your Chrome the same way. Its `browser_*` tools connect to Chrome over the DevTools Protocol and call `window.markify` in a tab of the site. The tokens live in the server's settings, so the AI never sees them.

| Tool | What it does |
| --- | --- |
| `browser_status` | Open tabs on Markify sites, and whether the API answers there |
| `browser_export` | One thread (URL, or id plus `site`) as Markdown |
| `browser_list` | Threads on the open listing tab |
| `browser_export_many` | Up to 50 threads, optionally downloaded as a ZIP |

Setup:

1. **Let the server reach Chrome.** Either:
   - turn on remote debugging at `chrome://inspect/#remote-debugging`; Chrome asks you to approve each connection; or
   - start a separate Chrome profile with `--remote-debugging-port=9222 --user-data-dir=<folder>`, and log in to the sites there.

   While remote debugging is on, any program on your computer can control that browser. Turn it off when you're done.
2. **Copy each site's token** with **🤖 AI Console API: copy token** in the Tampermonkey menu.
3. **Add the server** to your client, with the tokens in its environment:

   ```json
   {
     "mcpServers": {
       "markify": {
         "command": "bun",
         "args": ["run", "/path/to/Markify/packages/mcp/src/index.ts"],
         "env": { "MARKIFY_TOKENS": "1point3acres=mfy_…,linuxdo=mfy_…,v2ex=mfy_…,reddit=mfy_…" }
       }
     }
   }
   ```

   For Claude Code: `claude mcp add markify --env MARKIFY_TOKENS=1point3acres=mfy_… -- bun run /path/to/Markify/packages/mcp/src/index.ts`.

The server finds Chrome by itself. To point it somewhere else, set `MARKIFY_BROWSER` to `http://127.0.0.1:<port>` or a `ws://` DevTools URL. Keep a tab of the site open; listings need a listing tab. When a tool fails, its message starts with a code (`NO_BROWSER`, `NO_TAB`, `NO_TOKEN`, `DISABLED`, `UNAUTHORIZED`) and says what to do.

## Watch mode: save threads before they move

On US Card Forum, hot and glitch threads can move to the members-only Lounge within hours. Watch mode saves them first. It is **off by default**: open the Tampermonkey menu there, choose **👁️ Watch**, and keep a tab of the site open.

Every 60 minutes it reads the topic list once and saves, at most five at a time, the topics a rule picks: a title or tag that mentions the Lounge or a glitch, or more than 100 posts within three days. A saved topic is saved again after 20 new replies; `markify file` then updates its note. Each round is one ZIP named after the site, `watch`, the number of topics and the date. Chrome may ask once whether the site may download several files.

It stops at the first rate limit or human check, says so, and stays off until you turn it on again. It cannot see what a title does not say, and a topic can still move between two rounds.

The interval, limits and rules are in the `[watch]` section of `config/adapters/uscardforum.toml`, and can be changed per user with **📥 Import Configuration** (`sites.uscardforum.watch`). `status()` of `window.markify` reports what the last round did.

## Configuration

All configuration is in the `config/` directory:

```
config/
├── package.toml      # Package metadata
├── userscript.toml   # Global GM permissions
├── templates.toml    # Markdown templates
├── ui.toml           # UI settings & conversion options
└── adapters/         # Validated site profiles: routes, layouts, APIs, templates
```

Site profiles are the extension point. A profile declares a stable site ID, activation origins, routes, ordered DOM layout variants, API engine, field mappings, timing limits, and filename templates. The shared lifecycle, batch manager, transport, and history services do not contain site selectors or hostnames. Run `bun run validate` after changing a profile; invalid routes, selectors, endpoints, aliases, and placeholders fail before a userscript is built.

The userscript menu includes configuration export/import and reset for the current site. Imported overrides are schema-validated and applied on the next page load; in-flight jobs keep their immutable configuration snapshot. The settings backup holds the settings and the threads you hid; the download history has its own backup file, on the Download History page. Each import refuses the other's file.

### Templates

Edit `config/templates.toml` or use **⚙️ Settings** menu:

```toml
[document]
enabled = true
template = """{frontmatter}

{content}
"""

[comment]
enabled = true
template = """
## Comment {index} - {author}
**Posted:** {date}

{content}
"""
```

**Available placeholders:**
- Document: `{frontmatter}`, `{content}`, `{title}`, `{url}`, `{date}`, `{author}`
- Comment: `{index}`, `{author}`, `{date}`, `{content}`

### URL Patterns

Edit `config/userscript.toml`:

```toml
match = [
    "https://www.uscardforum.com/t/*/*",
    "https://*.medium.com/*",
    "https://*.substack.com/*"
]
```

## Development

See [DEVELOPMENT.md](DEVELOPMENT.md) for:
- Auto-refresh development workflow
- Config file structure
- Creating custom adapters
- Build process

## Project Structure

```
.
├── config/           # Configuration files
│   ├── package.toml
│   ├── userscript.toml
│   ├── templates.toml
│   ├── ui.toml
│   └── sites.toml
├── src/
│   ├── adapters/     # Site-specific extractors
│   ├── main.ts       # Entry point
│   ├── settings.ts   # Settings UI
│   ├── templates.ts  # Template system
│   ├── ui.ts         # UI utilities
│   └── utils.ts      # Helper functions
├── dist/             # Built userscript
└── vite.config.ts    # Build configuration
```

## Built-in Site Adapters

- Medium
- Substack
- Wikipedia
- GitHub
- Dev.to
- US Card Forum and LINUX DO (Discourse):
  - every page of a topic;
  - author, date, topic tags, views and likes;
  - images and attachments with real links;
  - quotes, `[details]`, spoilers and polls converted to plain Markdown
- 1Point3Acres (thread API with nested replies)
- V2EX:
  - the topic, its supplements (附言) and every reply, numbered by floor (#1, #2, …);
  - author, node and topic tags;
  - batch downloads from node, recent, tag, member and home lists
- Discuz! X forums: 恩山无线论坛 (right.com.cn), 卡饭论坛 (kafan.cn), 全球主机交流论坛 (Hostloc):
  - every page of a thread, read from the thread's own pages; replies numbered by floor;
  - quotes, code blocks, lazy-loaded images and attachments as plain Markdown, without smilies or anti-copy filler;
  - author, board and thread tags, views and replies; times in the forum's time zone;
  - GBK forums decode correctly;
  - batch downloads from board lists and the guide (导读), sticky threads left out;
  - another Discuz! forum is one profile: copy `config/adapters/right.toml` and change the host, path and names
- Reddit (www.reddit.com and old.reddit.com):
  - the post (text, images, galleries, video and link posts, polls, crossposts) and its comments, with replies quoted one level deeper than their parent;
  - comments Reddit holds back ("load more comments", "continue this thread") are fetched too, up to 20 extra requests per post; anything left is noted where it belongs;
  - author, subreddit and flair as tags, score and comment count;
  - batch downloads from subreddit, user and home feeds, in both layouts
- Default fallback for other sites

## License

MIT License - see [LICENSE](LICENSE) file

## Contributing

Issues and pull requests welcome!
