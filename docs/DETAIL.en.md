# Global search

**Global search for DeepSeek Harness · Find conversations and files fast**

A sidebar entry that opens the search page in the main area.

> `Ctrl/Cmd + K` is the harness' own workspace-search shortcut; this plugin does **not** bind it and ships no shortcut window.

## What it searches

| Group | Content | Source |
|---|---|---|
| Sessions | User and assistant text, thinking, tool calls and tool results from every session, **archived sessions included** | Official `ctx.sessionQuery` read APIs feeding a plugin-owned derived index |
| Files | File names and file contents in all directories of each workspace's default environment (files ≤ 384 KB; dependency and build directories skipped) | Direct workspace scan |
| Resources | Memories (frontmatter plus body), skills (name/description/source), scheduled tasks (title/prompt/schedule), workspaces (name/path), and **plugins** (name, description, README text) | `DSH_HOME/memory/**/*.md` + `ctx.skills` / `ctx.schedule` / `ctx.workspaceRegistry` / `ctx.configEditor` |
| Config | (1) Plugin config keys and their current values; (2) each Client settings page's title and description; (3) the option text inside those pages, with the English counterpart | `ctx.configEditor` plus the `ctx.locale.register` dictionaries compiled into Client bundles |

A plugin row is split by *what matched*: its identity and docs land in Resources, its config keys and values land in Config.

## Session search and file scans

The plugin builds a local index from DSH's `sessionQuery`. Searches run against chat, thinking and tool records in memory. Each time you open match details, the plugin checks the stored revision or the live session instance and sequence number. A verified index supplies chat excerpts and jump targets. Thinking and tool previews load original records on demand. A changed or unverifiable version triggers a full read. Responses and thinking count separately. Only recorded `reasoning` text is included, excluding redacted blocks, signatures and context replacement copies.

**All** returns sessions, resources and settings first and appends files when the scan finishes. Changing the query cancels the preceding scan. **Click to open** indicates page navigation. **Jump here** locates a specific chat occurrence.

## Find text in the sidebar

Select a content match in **Files** and choose **Open in sidebar**. When **Better Sidebar** is enabled, supported editors open the Find bar and highlight the current query. Use **Previous** and **Next** to navigate. Without Better Sidebar, Global search uses the built-in DSH viewer.

- A filename or path match may have no matching text. Image and PDF previews depend on the enabled viewers. Very long lines can limit a file to preview mode.
- Search again if the file has moved or changed. If a session is required, open one in the file’s workspace. Use **Show in file manager** when no sidebar preview is available.

## Where the settings page text comes from

Settings pages are rendered by Client plugins and have no Host-side enumeration API; the shipped Client packages also keep only manifest metadata in `locale/*.json`, while the real UI dictionary is compiled into `lib/client.js` and registered at runtime through `ctx.locale.register(NS, { zh, en, … })`.

The plugin therefore:

1. walks the local `node_modules` roots (the profile's and the installation's), finds packages declaring `dsh.client`, and keeps the bundles that register a `settings.*` slot;
2. slices the `zh` / `en` dictionary object literals out of the bundle and pairs them by key, using Chinese as the title and English as the counterpart.

Packages that contribute one row to the General page ship a dictionary dominated by notices, so only option-shaped labels (≤ 20 characters, no sentence punctuation) are kept; packages that own a whole settings page keep their full text.

This happens in the background right after the plugin loads (about 1–2 s) and is not cached.

**Limitation**: opening a config hit shows package / namespace / key / both languages inside the panel; it does not navigate to that page, because the Client exposes no settings navigation API.

## Using it

- Search includes session titles. Space-separated terms must appear together in one searchable field or file body. Exact phrases get priority.
- Each group starts with up to 12 items. Select a group and use Load more for up to 40 further matches at a time. After three minutes or a new search, loading more refreshes the results.
- Archived sessions open in a read-only preview. Common secret fields are masked in plugin configuration. File contents and chat messages may still contain sensitive text.
- Open **Manage sessions** from the Search header or the workspace or session context menu. Filter, select and manage sessions across workspaces. Archive and restore use DSH's workspace service.
- Requires DSH `0.4.0-rc.2` or later. Permanent deletion relies on internal host APIs and local JSONL storage. Both context-menu and bulk deletion show separate counts for selected sessions, subagents and side conversations. Deletion follows subagents and side conversations recursively. Ordinary forks and rewinds are kept. Expand linked sessions to inspect their details. Orphans appear separately.
- Permanent deletion cannot be undone. The plugin checks relationships, log revisions, directories and write locks. A busy or unverifiable member blocks the whole group. At startup the plugin rolls back uncommitted moves and finishes committed cleanup. Groups awaiting recovery are protected from deletion.

- **Top-left global icon list** (the row that holds Plugins and Scheduled tasks): the icon opens the search page in the main area. The **Back** button stays visible above the scrolling list, next to the result counts or detail title. Hover to see the destination. The `×` inside the search field only clears the keywords.
- Re-entering the page keeps the last keywords, tab, results, and scroll position.

> A sidebar global-icon button always runs `selectPanel(its id)`, so every icon **must** register a `main` panel or `selectPanel` throws. That part is a host rule.

### Opening a session

Open a result to see 40 numbered excerpts per page. Select a page or click a chat excerpt in an active session to jump to that exact occurrence.

Archived excerpts are selectable text. Use **Show more context** or **Show less** to read longer excerpts in place. Each chat match has its own **Restore and jump** button. Title-only matches offer **Restore and open**.

Thinking and Tools & other show read-only excerpts with the record type, time and highlighted text. Select text to copy it. Viewing a preview leaves the conversation closed and preserves its archive status. Related sessions in file details prefer chat matches. A thinking-only or tool-only reference opens a preview, with Back returning to file details.

### Resources

Four kinds of DSH-local object: the things you know exist but cannot quite name.

| Kind | Source | Opening it |
|---|---|---|
| Memory | `DSH_HOME/memory/<scope>/*.md`, frontmatter name/description/type plus the body | Detail inside the panel |
| Skill | `ctx.skills.list()`, across dsh / claude / codex providers | Detail inside the panel (source, provider, path) |
| Scheduled task | `ctx.schedule.catalog()`: title, prompt, schedule, status | Switches to the Scheduled tasks panel |
| Workspace | `ctx.workspaceRegistry.list()` | Calls `openWorkspace` and switches to it |
| Plugin | The plugin row's title, description, and README | Jumps to the plugin page when `pluginNavigation` exists, otherwise a detail view |

The resource catalog is built once at startup and **expires every 30 seconds**: memories are written by other Sessions while this plugin runs, so without a TTL new ones would never appear. `/sync` forces a rebuild immediately.

### Filters

Above the results: the group segments (**All / Sessions / Files / Resources / Config**, with counts). Below the search field, aligned to the right: the filter row.

| Control | Options | Effect |
|---|---|---|
| Workspace: (all / one) | All workspaces or one | Uses registered membership first, then the closest matching directory. Files span all directories of the default environment. |
| Time: (all / preset / range) | Any time / Today / 7 / 30 / 180 days, plus a month calendar for a range | Sessions filter by the matched event's time, files by modification time |
| Archived: (all / active / archived) | Three states | Filters by the workspace-scoped archive set; shown on the All and Sessions tabs |
| More filters | Hit location (any / mine / assistant / thinking / tool), file type (any / code / docs / config) | Event type and file extension buckets |

Button labels always read `Label: value`, e.g. `Workspace: All`, `Time: Today`, `Time: Nov 20 – Nov 25`. Picking a range takes **two clicks** (start, then end); while only the start is set, hovering previews the span. The start and end dates use white text on blue. A lighter tint marks the days in between.

Filters only narrow Sessions and files, therefore the filter row is hidden entirely on the Resources and Config tabs, and on All a single active filter leaves only the Sessions and files cards. On the Sessions tab the results are split into one card per workspace.

### Interaction

- Type to search (120 ms debounce); `↑` `↓` to move, `Enter` to open, `Tab` to cycle All / Sessions / Files / Resources / Config.
- In details, **Back** or `Esc` returns to the previous level. In results, both clear the query and focus the search field, just like **Clear**. The tab, filters and recent searches stay intact. **Back** disappears when the query is empty.
- The search page fills the main area on its own, so the sidebar and every other control stay usable.
- An empty query shows recent searches (12 entries in local storage, each removable, or clear all).
- Re-entering the page restores the last keywords, tab, results, and scroll position.

### After opening a session

Counts represent non-overlapping occurrences in message text. Repeats count separately. Titles are excluded. The find bar keeps the selected ordinal and filters from the context page.

- The bar appears only in the matching main chat view. The magnifier searches user and assistant text in the current conversation.
- Press Enter or click the magnifier again to search. Escape cancels editing. The arrows scroll smoothly unless reduced motion is enabled.
- The arrows cycle in chronological order. Missing history loads through `ISession.loadThrough(seq)`. The plugin highlights the matching message or shows an excerpt if it cannot locate rendered text.
- Title-only hits open without the bar. The bar keeps the full query. Each message counts and highlights the full phrase when present. Otherwise, a message must contain all terms and the first term determines the matches.
- Click the magnifier and press Enter without editing the query to refresh with the same filters and keep the selected occurrence when possible. A new query searches all chat messages in the session.
- Original messages remain searchable after compaction. Model-only replacement copies are excluded. Folded targets fall back to excerpts immediately. Navigation allows about 4.5 seconds for binding, history and rendering, plus up to 1.5 seconds for the excerpt.
- The context page reads a fresh session snapshot. Short messages include nearby text within the selected filters.

## Index and cache

The first launch builds the session index in the background (the panel footer shows progress) and writes it to `DSH_HOME/cache/dsh-pinpoint-search/`. Later launches read the cache and rebuild only changed sessions: persisted sessions are keyed by their `sessionPersistence` revision, live sessions refresh periodically.

The index is derived data: deleting the cache directory is safe and regenerates it.

## Known limitations

- The v6 index caches full user messages, replies and thinking locally. On upgrade, sessions previously delegated to DSH for thinking search are reindexed. Complete v6 caches remain usable. Other records are limited to 4,000 per session and tool results to 900 characters in global search. When the index is truncated, match details show a lower bound (≥) for tool hits or **Search tool records** if the indexed portion has no hits. Opening that category checks the full records and shows the exact count.
- File content search has a 1.6 s soft deadline and a depth cap; very large trees may be truncated (the panel says so).
- A config hit shows its detail inside the page; it does not navigate the Settings page for you.
- The HTTP routes accept loopback callers only and require the plugin's own marker header.
