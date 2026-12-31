# dsh-global-search

**English** · [中文](README.md) · [Changelog](CHANGELOG.md)

![DSH](https://img.shields.io/badge/DSH-0.4.0--rc.2%2B-blue)
![License](https://img.shields.io/badge/license-MIT-green)
![Checks](https://github.com/Zeroux789/dsh-global-search/actions/workflows/check.yml/badge.svg)

Global search for DeepSeek Harness (DSH). Find sessions, workspace files, resources and settings from one page, then jump to a specific match in a conversation. Archive, restore or permanently delete sessions across workspaces in bulk.

Search runs locally, supports literal CJK substrings and makes zero model calls.

![Global search showing session, file, resource and configuration results](docs/images/search-en.png)

*Global search with sample data.*

## Install or upgrade

**Requires DSH `0.4.0-rc.2` or later.** The published plugin tag `v0.3.0` predates this update. To test these changes, replace the example path below with the absolute path to a local checkout that includes them.

1. Run the command below in your active DSH profile directory. Profiles live under `DSH_HOME/profiles/<profile>`. The default Windows desktop profile is `%USERPROFILE%\.dsh\profiles\desktop`.

   ```bash
   pnpm add "link:/path/to/dsh-global-search"
   ```

2. In that directory's `package.json`, add `dsh-global-search` to the `dsh.profile.bundles` array alongside existing entries. Skip this step if the bundle is already configured.
3. Restart DSH and click the magnifier in the top-left icon rail to open **Global search**.

The empty search page and session manager show DSH and plugin versions. Local checkouts also show the Git branch loaded at startup. An unknown or older DSH version or missing local JSONL deletion APIs disable permanent deletion with an explanation.

## What you can find

| Group | Searchable content | What opens |
| --- | --- | --- |
| Sessions | Titles, user and assistant messages, thinking, tool calls and results, including archived sessions, subagents and side conversations | A list of occurrences, or the conversation itself for an active title-only match |
| Files | Paths and text in every directory of each workspace's default environment | An excerpt and related sessions, with actions to copy the path or reveal the file |
| Resources | Memories, skills, scheduled tasks, workspaces, and plugin names, descriptions and READMEs | Resource details, or the corresponding workspace, task panel or plugin page |
| Config | Plugin config keys and current values, plus settings page titles, descriptions and options | In-page details with common secret fields masked |

Enter a keyword to search. For example, `release` matches `release checklist`. Space-separated terms must appear in the same searchable field or file body. Exact phrases rank first. Use workspace, date, archive state, match source and file type filters to narrow session or file results. Each group starts with up to 12 results. Open a group to load more.

**All** shows sessions, resources and settings first. Workspace files appear below them as soon as the scan finishes. **Click to open** takes you to a page such as a plugin page. **Jump here** locates the exact occurrence in the conversation.

## Find an exact match in a conversation

1. Select a session result to see up to 40 occurrences per page. Each row shows the speaker, time and surrounding text. Repeated hits within one message get separate rows.
2. Select a chat match to open the conversation at that occurrence. The plugin loads older messages as needed and highlights the matched text. Use the floating find bar to jump between matches or change the query for the current conversation. For folded or unavailable messages, the bar shows a highlighted source excerpt.
3. Preview archived conversations in place. To return to the conversation, choose **Restore and jump** for a chat match or **Restore and open** for a title-only match. For subagent results, the preview identifies linked sessions that must be restored.

Use **More filters** and select **Thinking** to find an idea the model considered in its recorded thinking. Chat, thinking and tool records have separate counts. Thinking and tool excerpts are highlighted, selectable and read-only. Previewing them keeps archived sessions archived.

Side conversations have their own badge. Choose a chat excerpt to open the side conversation at that occurrence in the main window. **Open source session** returns to its parent. Archived parents open in preview first.

![Session match details with numbered highlighted snippets, separate chat and tool counts, and a jump action](docs/images/matches-en.png)

*Match details with sample data.*

### Find conversations about a file

Open a file result to see the total number of related sessions and up to five entries. References match by filename, ignoring case and directory. Chat, thinking and tool occurrences have separate counts. Selecting a related session jumps to chat when available. References found only in thinking or tool records open a read-only preview. **Back** returns to the file details.

## Manage sessions by workspace

Select **Manage sessions** at the top right of Search, or right-click a workspace or session in the sidebar and choose **Manage sessions**. All three entry points open the cross-workspace list.

1. Filter by archive state, workspace, title, directory or session ID. Enable **Show blank sessions** to include blank entries.
2. Select individual sessions, a whole workspace or all filtered results. Select-all includes collapsed rows and rows beyond the visible list. Changing filters clears the selection. Expand the counts to inspect subagents and side conversations in read-only mode.
3. Choose **Archive** or **Restore**. The session context menu also offers **Permanently delete session** for one session. The confirmation shows separate counts for selected sessions, subagents and side conversations. For bulk deletion, enter only the selected session count. For example, enter `3` for three selected sessions with five subagents and two side conversations.

**Permanent deletion cannot be undone.** Deleting a parent recursively removes its subagents and side conversations. Ordinary forks and rewinds are kept. It removes session logs, dedicated directories and associated records. Project files are kept. The plugin skips the entire group if a member is busy, locked, changed or unverifiable. After an interruption, the plugin rolls back uncommitted moves or finishes committed cleanup at startup.

![Session manager showing workspace groups, an expanded subagent list and bulk action buttons](docs/images/manage-en.png)

*Session manager with sample data.*

## Search scope and limits

- File content scanning covers registered workspaces, skips dependency and build directories, and reads files up to 384 KiB. The UI flags incomplete scans of large workspaces.
- Global search indexes up to 4,000 tool and other records per session and the first 900 characters of each tool result. Match details use the verified index for chat. Select **Tools & other** or **Search tool records** to check the full records.
- The session index lives in `DSH_HOME/cache/dsh-global-search/` and can be rebuilt by clearing that cache. The local cache holds chat, thinking and some tool text. The first launch after upgrading fills in thinking for sessions previously delegated to DSH search. Keep the cache private.
- In the search field, use `↑` / `↓` to select, `Enter` to open, `Tab` to switch groups and `Esc` to go back or clear the query.

[Implementation and usage details](docs/DETAIL.en.md) · [MIT license](LICENSE)
