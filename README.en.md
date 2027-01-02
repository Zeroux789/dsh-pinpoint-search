# dsh-pinpoint-search

**Global search for DeepSeek Harness · Find conversations and files fast**

**English** · [中文](README.md) · [Install](#install-or-upgrade) · [Compare](#how-does-it-compare-with-built-in-search) · [Manage sessions](#manage-sessions-across-workspaces) · [Changelog](CHANGELOG.md) · [User guide](docs/DETAIL.en.md)

[![Stable](https://img.shields.io/badge/plugin-v0.3.6-blue)](https://github.com/Zeroux789/dsh-pinpoint-search/tree/v0.3.6)
![DSH](https://img.shields.io/badge/DSH-0.4.0--rc.2%2B-blue)
[![License](https://img.shields.io/badge/license-Apache--2.0-green)](LICENSE)
[![Checks](https://github.com/Zeroux789/dsh-pinpoint-search/actions/workflows/check.yml/badge.svg)](https://github.com/Zeroux789/dsh-pinpoint-search/actions/workflows/check.yml)

**Remember the phrase but forgot the conversation?** Search a few words, read the context around each occurrence, then choose **Jump here** to return to the exact passage.

The same search box covers workspace files, memories, skills, plugins and settings. Searches run locally without model calls.

![Global search in the DSH sidebar, with search categories, filters and the session manager](docs/images/overview-zh.png)

*Open Global search from the left sidebar. Manage sessions is at the top right. This illustration uses a redacted screenshot of the Chinese interface.*

## How does it compare with built-in search?

**Jump to the exact paragraph.** If a long conversation mentions “timeout” 20 times, you can read the context for all 20 occurrences. Select **Jump here** to scroll to the right paragraph and highlight that specific mention. Even repeats in the same reply have separate jump targets.

**Manage conversations across workspaces.** Finished work on several projects? Open [Manage sessions](#manage-sessions-across-workspaces), select just the conversations you want to put away and archive them together. You can filter and restore them in bulk later.

| Task | DSH sidebar search | Global Search |
| --- | --- | --- |
| **Locate a passage** | Opens the session from a highlighted excerpt, without a choice of individual occurrences | **Numbers every chat occurrence**. Preview the surrounding text, jump to the exact paragraph and move between matches in the conversation |
| **Organize sessions** | Archive or restore individual sessions, or archive an entire workspace's sessions from its menu | **Filter and select across workspaces** to archive, restore or permanently delete in bulk. Expand linked subagents and side conversations |
| Revisit archived work | Include archived sessions or search archives only. Restore before opening | Expand and copy chat excerpts in place. **Restore and jump** takes you to the selected occurrence |
| Find your own words | Matches CJK substrings in titles, messages, thinking and tool calls | Choose **Mine**, **Assistant**, **Thinking** or **Tool output**, then narrow by workspace, date and archive status |
| Look up a tool error | SQLite tool result indexing is optional and off by default | Indexes part of the output by default. Check full records on demand and read timestamped, highlighted excerpts |
| Trace a file back to a discussion | Search for a filename to find conversations that mention it | Search paths and file contents, then open a file to see related sessions and match counts |
| Find a plugin, memory or setting | Sidebar results are sessions | The same query also searches memory text, skills, scheduled tasks, workspaces, plugin READMEs and configuration |

*This comparison covers the [DSH sidebar](https://github.com/deepseek-ai/DeepSeek-Harness/releases/tag/dsh-v0.4.0-rc.2) and built-in SQLite session search.*

## Install or upgrade

Requires **DSH `0.4.0-rc.2` or later**. Run the command in the active profile directory, `DSH_HOME/profiles/<profile>`. The default Windows desktop profile is `%USERPROFILE%\.dsh\profiles\desktop`.

```bash
pnpm add github:Zeroux789/dsh-pinpoint-search#v0.3.6
```

For a new installation, add `dsh-pinpoint-search` to the `dsh.profile.bundles` array in that directory's `package.json`. Keep existing entries. Skip this step for upgrades.

Restart DSH and select **Global search** in the left sidebar. The index builds in the background on first launch.

## Three ways to find what you need

### 1. Jump to the paragraph containing a keyword

Search for `release`. If one reply mentions both the release checklist and a release to preview, each occurrence gets a number. Choose **Jump here** beside the preview instructions to highlight the second mention in that reply.

![Numbered chat matches with highlighted text and a Jump here action, using sample data](docs/images/matches-en.png)

**After the jump, the floating find bar shows `3/4`.** The orange highlight marks the third occurrence, the second one in this reply. The other three are yellow. Use the arrows to step through matches or select the magnifier to change the query.

![Floating find bar showing release at 3/4 with the current occurrence in orange and the others in yellow](docs/images/find-en.png)

*The plugin’s find bar and highlights in a simulated conversation with sample data.*

- **Long conversations.** Each page shows up to 40 matches with speaker, time and surrounding text. Folded or unavailable messages get a highlighted source excerpt.
- **Narrow the results.** To find a command you sent in the past week, select the last seven days and choose **Mine** under **More filters**. Chat, recorded thinking and tool records have separate counts. Thinking and tools support read-only preview and copy.
- **Return to the original discussion.** Side conversations open independently. Use **Open source session** to return to the parent. Archived matches open in preview first. For subagents, the preview lists sessions that need to be restored together.

### 2. Trace a file back to a conversation

**Continue searching in Better Sidebar.** Search for `import` and select **Files**. Each file appears once, with its full path and content match count. Select a file and choose **Open in sidebar**. The Find bar opens with `import` already entered and the matches highlighted. Use **Next** or **Previous** to navigate. Better Sidebar is optional. Built-in DSH viewers also support Find for some formats.

Suppose `release.yml` has changed several times and you want to know why someone added a particular step.

1. Search for `release.yml` and select **Files**. Check the workspace and path, then preview the file, copy its path or reveal it in the file manager.
2. The related sessions list shows a total and up to five entries. Each entry counts mentions in chat, thinking and tool records separately.
3. Select a session to jump to a chat match when available. Thinking-only and tool-only references open a read-only preview. Go back to keep inspecting the file.

References use the filename and ignore case and directory. Files with the same name in different directories may lead to the same discussions.

### 3. Search everywhere with one query

Search for `proxy` if you remember discussing a proxy but cannot recall which plugin controls it. **All** shows sessions, resources and settings first, then appends files when the scan finishes.

| Group | What you can find and do |
| --- | --- |
| Sessions | Search titles, chat, recorded thinking and tools across active and archived sessions, subagents and side conversations. Choose **Jump here** for a chat match. |
| Files | Search paths and contents in all directories of the workspace's default environment. Filter by modification date, code, docs or configuration files. |
| Resources | Read memory text, check skill sources and paths, or search plugin descriptions and READMEs. **Click to open** leads to a plugin page, workspace or scheduled tasks panel. |
| Config | Check plugin keys, current values, settings titles, descriptions and options in place. Common secret fields are masked. |

Space-separated terms must occur in the same field or file body. Exact phrases rank first. Workspace, date and other filters apply only to sessions and files.

![Sample results across all four categories](docs/images/search-en.png)

In the search field, use `↑` / `↓` to select, `Enter` to open, `Tab` to switch groups and `Esc` to go back or clear the query. Each group starts with up to 12 results by default. Open a group to load more.

## Manage sessions across workspaces

Open **Manage sessions** at the top right of Search or from the context menu of a workspace or session in the sidebar.

1. **Filter.** Choose a workspace or archive status, or enter a title, directory or session ID. Enable **Show blank sessions** to include empty entries.
2. **Select.** Pick individual sessions across workspaces, an entire workspace or all filtered results. Select-all includes collapsed and hidden rows. Changing filters clears the selection.
3. **Act.** Archive conversations you want to put away. Filter for archived sessions to restore them in bulk. Before permanent deletion, expand the linked counts to inspect nested subagents and side conversations.

> [!WARNING]
> **Permanent deletion cannot be undone.** Deleting a parent recursively removes linked subagents and side conversations. Ordinary forks, rewinds and project files stay intact. Expand the linked sessions and check all three counts first. For bulk deletion, enter only the number of selected sessions. For three selected sessions with five subagents and two side conversations, enter `3`.

![Session manager grouped by workspace with bulk actions and sample data](docs/images/manage-en.png)

You can also delete one session from its context menu. The plugin skips the whole group if any member is busy, locked, changed or unverifiable. After an interruption, startup recovery rolls back uncommitted moves or finishes committed cleanup. Permanent deletion is disabled when the host version or local JSONL deletion APIs do not meet requirements.

## Scope and privacy

- **Local index.** `DSH_HOME/cache/dsh-pinpoint-search/` contains chat text, recorded thinking and some tool records. Keep it private. You can delete the cache to rebuild it.
- **Tools.** The index covers up to 4,000 tool and other records per session and the first 900 characters of each tool result. `≥` marks a lower bound. Select **Tools & other** or **Search tool records** to check complete records.
- **Files.** Content scans cover registered workspaces, skip dependencies and build output, and read files up to 384 KiB. The interface flags incomplete scans.

## License

[Apache-2.0](LICENSE)
