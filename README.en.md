# dsh-global-search

**English** · [中文](README.md)

![version](https://img.shields.io/badge/version-0.2.0-blue)
![license](https://img.shields.io/badge/license-MIT-green)
![check](https://github.com/Zeroux789/dsh-global-search/actions/workflows/check.yml/badge.svg)
![platform](https://img.shields.io/badge/platform-DeepSeek%20Harness%20%C2%B7%20Web-lightgrey)

Global search for DeepSeek Harness. One sidebar entry, one search surface over **sessions, files, resources, and config items** — CJK literal substring matching with no model calls at search time.

Since 0.2.0, session search goes beyond finding the right session: ranked results are paged, and opening a session first shows a per-occurrence context page — every hit carries role, time and surrounding text, with 40 occurrences per page and selectable pages. Clicking a chat excerpt opens the conversation, smoothly scrolls to that exact repeat and highlights it; if the history is not loaded yet, the plugin calls DSH's `loadThrough(seq)` to page backwards automatically. An editable floating find bar cycles through occurrences in chronological order, and archived sessions stay read-only until you choose **Restore and jump**.

<!-- Screenshot: drop it in docs/images/ and uncomment
![UI](docs/images/overview.png)
-->

## Why

The shipped session index uses FTS5's `unicode61` tokenizer, which folds a whole run of CJK ideographs into **one token**. `全局搜索会话内容` is indexed as a single term, so a query for `会话` never matches.

Search builds a derived index from the official read APIs (`listSessions` / `readSession` / `readTitleSnapshots`) and matches literal substrings. The shipped `session-query-sqlite` row stays at `openAt: never`.

It also collects the things you know exist but cannot quite name — memories, skills, scheduled tasks, workspaces, plugins, config items — into the same surface.

## What it searches

| Group | Content | Source |
|---|---|---|
| Sessions | User messages, assistant replies, tool calls and tool results; **archived sessions included** | Official `ctx.sessionQuery` + a plugin-owned index |
| Files | Names and contents inside every registered workspace (≤ 384 KB per file; dependencies and build dirs skipped) | Direct workspace scan |
| Resources | Memories (frontmatter + body), skills, scheduled tasks, workspaces, **plugins** (name/description/README) | `DSH_HOME/memory/**` + `ctx.skills` / `ctx.schedule` / `ctx.workspaceRegistry` / `ctx.configEditor` |
| Config | Plugin config keys and current values; settings page titles, descriptions and option text (both languages) | `ctx.configEditor` + the `ctx.locale.register` dictionaries compiled into Client bundles |

A plugin row is split by *what matched*: its identity and docs belong to Resources, its config keys belong to Config.

## Features

- **Five groups**: All / Sessions / Files / Resources / Config, each with a hit count; search covers session titles, message bodies and settings-page copy.
- **Multi-term queries and ranking**: space-separated terms must all appear in one searchable field or file body; exact phrases rank first. Results are paged by relevance, time and workspace: up to 12 items per group, then up to 40 more per Load more. Refreshes keep already loaded results and the current selection.
- **Open a session to browse occurrences**: a session result opens a context page with 40 numbered occurrences per page and selectable pages. Each hit shows speaker, timestamp and nearby text, and counts non-overlapping whole-message occurrences — five repeats count five; titles are excluded. Chat and tools & other are counted separately.
- **Exact in-chat navigation**: selecting a chat excerpt opens the session, pages history through `ISession.loadThrough(seq)` until the matched event is loaded, highlights occurrences with the CSS Custom Highlight API and smooth-scrolls the selected one to the centre. With reduced motion it jumps directly.
- **Floating find bar**: shown only in the matching main conversation. The magnifier edits the keyword; Enter or clicking it again refreshes the search with the same filters and keeps the current occurrence where possible. A new query searches all chat messages in the session. The arrows cycle occurrences chronologically.
- **Folded and long-history fallback**: folded, unrendered or unreachable targets never stall the search; the bar shows a highlighted source excerpt instead, with bounded waits. Original messages recorded before compaction stay searchable, while model-only replacement copies are not counted twice.
- **Archived sessions are read-only previews**: previewing never changes their archive state. Long excerpts expand and collapse in place, and text is selectable. Every chat match has its own **Restore and jump** action; title-only hits offer **Restore and open**. Only those actions restore a session.
- **Tools & other are read-only previews**: tool calls, tool results, task lists and turn status are previewed and highlighted in the page with selectable text; they never open or restore a session.
- **Filters** (Sessions and files only): workspace, time (Today / 7 / 30 / 180 days or a calendar range; Today follows the local date), archived, hit location (mine / assistant / tools & other) and file type. The filter row sits right-aligned below the search field.
- **File details and related sessions**: copy a file's path or reveal it in the file manager. Related sessions list the total separately and show up to five; filename occurrences in chat and tools & other are counted separately, matched case-insensitively regardless of directory, with chat preferred for jumping. A tool-only reference opens the read-only preview and Back returns to the file details.
- **Resources are actionable**: a workspace switches to it, a scheduled task opens the task panel, a plugin opens its page; memories and skills open in-panel details.
- **UI**: lines, radii, button sizes and weights follow DSH's own controls. The Back button uses the official chevron icon and DSH theme colour. Clicking tabs or filter options with a pointer no longer pulls focus into the search field and lights it up. UI copy follows the DSH language setting (中文 / English).
- **No model calls**: a local derived index and literal substring matching; requests use only the plugin's own loopback HTTP routes.

## Install

The profile directory is `dsh-home/profiles/<profile>` (on Windows the default is `C:\Users\<you>\.dsh\profiles\desktop`).

### Local link (development)

```bash
git clone https://github.com/Zeroux789/dsh-global-search.git
cd <profile directory>
pnpm add link:<cloned path>
```

### Straight from GitHub

```bash
cd <profile directory>
pnpm add github:Zeroux789/dsh-global-search#v0.2.0
```

Either way, add the package name to that directory's `package.json`:

```json
"dsh": { "profile": { "bundles": ["dsh-global-search"] } }
```

Restart DSH. The icon shows up in the top-left icon rail, next to Plugins and Scheduled tasks.

## Usage

- Search includes session titles. Space-separated terms must appear together in one searchable field or file body. Exact phrases get priority.
- Each group starts with up to 12 items. Select a group and use Load more for up to 40 further matches at a time. After three minutes or a new search, loading more refreshes the results.
- Archived sessions open in a read-only preview. Common secret fields are masked in plugin configuration. File contents and chat messages may still contain sensitive text.

### Manage sessions

Open **Manage sessions** from the top right of Search or by right-clicking a workspace or session in the sidebar. All three entry points open the same list of sessions across all workspaces.

Groups follow the sidebar workspace order. Filter by archive state, workspace name, title, directory or ID. Each workspace checkbox selects every matching row in that group, including collapsed rows. The top checkbox selects all matches within the current scope. Collapsing a group keeps selections. Changing filters clears them.

Click the subagent count to see read-only details for all levels of descendants. You can’t open, select or manage individual children in Session Manager. Filtering by a child’s title or ID shows its parent. Archive filters follow the parent. Subagents whose parents are missing appear separately for cleanup. Global Search still indexes subagent content.

Untitled sessions use the first available user message as their label. Blank, untitled sessions are hidden and excluded from selection by default. Turn on **Show blank sessions** beside the archive filters to include them, or enter a full session ID to find one directly.

The sidebar's permanent deletion action opens a compact confirmation next to the menu. Click outside or press Esc to cancel. **Deletion includes all nested subagents and cannot be undone.** The confirmation shows both counts. For three selected sessions with five subagents, type only `3` and click **Delete permanently**.

The deletion adapter targets local DSH 0.3.0-rc.5 JSONL storage. Sessions changed since the list loaded are skipped. Refresh and review them again. Busy, locked or unverifiable sessions are also skipped. On Windows, a redirected DSH home requires write locks on both the configured and physical paths.

If the subagent list changes or any member fails verification, deletion skips the entire group. Deletion removes the session directories, associated caches and workspace references. Project files, unselected forks and side conversations are retained.

The plugin stages deletions outside session storage on the same volume. After an interruption, plugin startup restores uncommitted moves and finishes committed cleanup. If another directory occupies the original path, the plugin keeps both copies and logs a warning. Quick and batch deletion skip affected groups until recovery completes. Sessions with cyclic parent links remain visible as read-only entries.

Global Search and file references respect archived ancestors. Previewing a child leaves it archived. The restore button identifies when a parent or multiple linked sessions need restoring before the matching child opens. A partial restore keeps the preview open, reports progress and lets you retry just the remaining sessions.

Search and management use DSH's registered workspace membership first. Unassigned sessions fall back to the deepest containing workspace. Refresh in the manager rereads session titles.

| Action | Effect |
|---|---|
| Click the sidebar icon | Opens the search page in the main area |
| Type | Searches after a 220 ms debounce |
| `↑` `↓` | Move the selection |
| `Enter` | Open the selected result |
| `Tab` | Cycle through the five groups |
| `Esc` | Go back one level in details or clear the query and stay on the search page |

This plugin **binds no keyboard shortcut**; `Ctrl/Cmd + K` is the harness' own workspace search.

## Architecture

```
lib/index.js           Host: routes + orchestration (four searches in parallel)
lib/session-index.js   Derived session index (CJK-tolerant, archived included)
lib/session-find.js    Full event projection, multi-term matching, paged hits
lib/file-search.js     Workspace file scan (deadline + size caps)
lib/catalog.js         Plugin/config catalog (Loader rows + settings page text)
lib/client-settings.js Extracts settings dictionaries from Client bundles
lib/resources.js       Memories / skills / schedules / workspaces / plugins
lib/text.js            Pure helpers: parsing, scoring, snippets, ranges
lib/client.js          Client: search page, filters, detail pane, floating find bar and in-chat navigation
```

- Host and Client talk over the plugin's own HTTP routes (`/api/dsh-global-search/*`), loopback-only and gated by a marker header. typert `@Remote` is not used because a link-installed plugin cannot import official packages.
- The session index is cached under `DSH_HOME/cache/dsh-global-search/`. It is derived data — delete it and it rebuilds.

## Known limitations

- Index v5 caches full user and assistant text locally. Other records are limited to 4,000 per session and tool results to 900 characters in global search. The detail page counts complete records.
- Folded or unrendered hits that cannot be highlighted in the conversation fall back to a highlighted source excerpt in the find bar. Navigation waits at most about 6 seconds (about 4.5 seconds for history and rendering, plus up to 1.5 seconds for the excerpt).
- File search has a 1.6 s soft deadline and a directory depth cap; very large trees may be truncated (the UI says so).
- File search only covers **registered workspaces** — not the whole disk, and not the harness' own data directory.
- A config hit shows its detail inside the page; it does not navigate the Settings page for you, because the Client exposes no settings navigation API.

More detail: [`docs/DETAIL.en.md`](docs/DETAIL.en.md).

## License

[MIT](LICENSE)
