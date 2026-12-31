# Global Search for DeepSeek Harness

**English** · [中文](README.md) · [Install](#install-or-upgrade) · [Changelog](CHANGELOG.md) · [User guide](docs/DETAIL.en.md)

[![Stable](https://img.shields.io/badge/plugin-v0.3.2-blue)](https://github.com/Zeroux789/dsh-global-search/tree/v0.3.2)
![DSH](https://img.shields.io/badge/DSH-0.4.0--rc.2%2B-blue)
[![License](https://img.shields.io/badge/license-Apache--2.0-green)](LICENSE)
[![Checks](https://github.com/Zeroux789/dsh-global-search/actions/workflows/check.yml/badge.svg)](https://github.com/Zeroux789/dsh-global-search/actions/workflows/check.yml)

**Remember the phrase but forgot the conversation?** Search a few words, read the context around each occurrence, then choose **Jump here** to return to the exact passage.

The same search box covers workspace files, memories, skills, plugins and settings. Searches run locally without model calls.

![Global Search in the DSH sidebar, with search categories, filters and the session manager](docs/images/overview-zh.png)

*Open Global Search from the left sidebar. Manage sessions is at the top right. This illustration uses a redacted screenshot of the Chinese interface.*

## How does it compare with built-in search?

The sidebar is handy for reopening a conversation. Use Global Search when you need a specific command buried in a long thread or want to trace a file back to the conversation that mentioned it.

| Task | DSH sidebar search | Global Search |
| --- | --- | --- |
| Find a conversation | Matches CJK substrings in titles, messages, thinking and tool calls | Covers those fields with filters for workspace, date, archive status and message source |
| Find the second mention in a reply | Shows a highlighted excerpt for each matching session and opens the session | Numbers each occurrence and jumps to the selected chat match, with next and previous controls |
| Revisit archived work | Can search archived sessions. Restore before opening | Preview matches in place, then **Restore and jump** when ready |
| Check tool output | SQLite tool result indexing is optional and off by default | Indexes part of the output by default and checks full records on demand. Thinking and tools are read-only previews |
| Search across sources | Returns sessions | Searches sessions, files, resources and settings together and links files to related conversations |

This comparison covers the sidebar and built-in SQLite search in [DSH 0.4.0-rc.2](https://github.com/deepseek-ai/DeepSeek-Harness/releases/tag/dsh-v0.4.0-rc.2). Other versions and custom providers may differ.

## Install or upgrade

Requires **DSH `0.4.0-rc.2` or later**. Run the command in the active profile directory, `DSH_HOME/profiles/<profile>`. The default Windows desktop profile is `%USERPROFILE%\.dsh\profiles\desktop`.

```bash
pnpm add github:Zeroux789/dsh-global-search#v0.3.2
```

For a new installation, add `dsh-global-search` to the `dsh.profile.bundles` array in that directory's `package.json`. Keep existing entries. Skip this step for upgrades.

Restart DSH and select **Global search** in the left sidebar. The index builds in the background on first launch. Check the DSH and plugin versions at the bottom of the empty search page or at the top of **Manage sessions**.

## Three ways to find what you need

### 1. Jump to the right sentence

Search for `release`. If the same reply mentions a release checklist and a release to staging, you get two numbered excerpts. Choose **Jump here** next to the second one to go straight to the staging instructions.

![Numbered chat matches with highlighted text and a Jump here action, using sample data](docs/images/matches-en.png)

- **Chat** shows up to 40 occurrences per page. Use the floating find bar to move between matches or change the query. Folded or unavailable messages get a highlighted source excerpt.
- **Thinking and tools** support preview and copy. To search recorded thinking alone, select **Thinking** under **More filters**.
- **Side conversations** open independently. Use **Open source session** to return to the parent. Archived matches open in preview first. For subagents, the preview lists sessions that need to be restored together.

### 2. Trace a file back to a conversation

Open a file result to preview the text, copy its path or reveal it in the file manager. The related sessions list shows a total and up to five entries, prioritizing chat matches. References use the filename, so files with the same name in different directories can share results.

### 3. Search everywhere with one query

**All** shows sessions, resources and settings first. File results appear below them when scanning finishes. Space-separated words must occur in the same field or file body. Exact phrases rank first.

| Group | Searchable content | What opens |
| --- | --- | --- |
| Sessions | Titles, chat, thinking and tools, including archives, subagents and side conversations | Numbered excerpts and jumps to chat matches |
| Files | Paths and text in the directories of each workspace's default environment | Excerpts and related sessions |
| Resources | Memories, skills, scheduled tasks, workspaces, plugin names, descriptions and READMEs | Details or the destination page for results marked **Click to open** |
| Config | Plugin keys, current values, settings page titles, descriptions and options | In-page details with common secret fields masked |

<details>
<summary>See all four result groups and keyboard shortcuts</summary>

![Sample results across all four categories](docs/images/search-en.png)

In the search field, use `↑` / `↓` to select, `Enter` to open, `Tab` to switch groups and `Esc` to go back or clear the query. Each group starts with up to 12 results by default. Open a group to load more.

</details>

## Manage sessions across workspaces

Select **Manage sessions** at the top right or right-click a workspace or session in the sidebar. Filter by workspace, archive status, title, directory or session ID. Select individual sessions, an entire workspace or all filtered results to archive, restore or permanently delete. Select-all includes collapsed and hidden rows. Changing filters clears the selection.

> [!WARNING]
> **Permanent deletion cannot be undone.** Deleting a parent recursively removes linked subagents and side conversations. Ordinary forks, rewinds and project files stay intact. Expand the linked sessions and check all three counts first. For bulk deletion, enter only the number of selected sessions. For three selected sessions with five subagents and two side conversations, enter `3`.

<details>
<summary>See the manager and deletion safeguards</summary>

![Session manager grouped by workspace with bulk actions and sample data](docs/images/manage-en.png)

You can also delete one session from its context menu. The plugin skips the whole group if any member is busy, locked, changed or unverifiable. After an interruption, startup recovery rolls back uncommitted moves or finishes committed cleanup. Permanent deletion is disabled when the host version or local JSONL deletion APIs do not meet requirements.

</details>

## Scope and privacy

- **Local index.** `DSH_HOME/cache/dsh-global-search/` contains chat text, recorded thinking and some tool records. Keep it private. You can delete the cache to rebuild it.
- **Tools.** The index covers up to 4,000 tool and other records per session and the first 900 characters of each tool result. `≥` marks a lower bound. Select **Tools & other** or **Search tool records** to check complete records.
- **Files.** Content scans cover registered workspaces, skip dependencies and build output, and read files up to 384 KiB. The interface flags incomplete scans.

## License

Starting with `v0.3.2`, this project uses [Apache-2.0](LICENSE). The published [v0.3.1](https://github.com/Zeroux789/dsh-global-search/blob/v0.3.1/LICENSE) tag retains its MIT license. The inlined DeepSeek back icon retains its [MIT license](NOTICE).
