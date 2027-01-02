# 更新日志 · Changelog

## [0.3.6](https://github.com/Zeroux789/dsh-pinpoint-search/compare/v0.3.5...v0.3.6) · 兼容 Better Sidebar / Better Sidebar integration

**兼容 Better Sidebar。** 在「文件」中搜索 `import`，点开正文命中的文件，再选「侧边栏打开」。Better Sidebar 会自动展开查找栏，填入 `import` 并高亮匹配内容。点「下一个」或「上一个」就能逐处查看。未安装 Better Sidebar 时，支持查找的 DSH 内置查看器也能使用此功能。

- 同一文件只显示一条结果，列出完整路径、首处命中的行号和正文匹配总数。不同目录下的同名文件仍分开显示。
- 修复工作区目录重叠、目录链接和硬链接可能导致的重复结果。
- 打开前检查文件是否已移动、删除或修改。侧栏不支持当前格式时，可直接用文件管理器定位。

**Better Sidebar integration.** Search for `import` in **Files**, select a content match and choose **Open in sidebar**. Better Sidebar opens its Find bar with `import` already entered and highlights matches. Use **Next** and **Previous** to move between them. Search also works with compatible built-in DSH viewers when Better Sidebar is absent.

- File results show the full path, first matching line and total content matches in one row per file. Separate files with the same name keep their own rows.
- Fixed duplicate results from overlapping workspace folders, directory aliases and hard links.
- The plugin checks for moved, deleted or modified files before opening them. The file manager remains available for formats without a sidebar preview.

## [0.3.5](https://github.com/Zeroux789/dsh-pinpoint-search/compare/v0.3.4...v0.3.5) · 界面名称 / Display name

搜索页、插件管理和详情页恢复原名「全局搜索」，版本信息与图标标签也恢复原样。项目名和包名仍为 `dsh-pinpoint-search`。

The search page, plugin manager and details page show **Global search** again. The footer and icon use their original labels. The package remains `dsh-pinpoint-search`.

## [0.3.4](https://github.com/Zeroux789/dsh-pinpoint-search/compare/v0.3.3...v0.3.4) · 侧栏入口 / Sidebar label

DSH 侧边栏恢复显示「全局搜索」。

The DSH sidebar once again shows **Global search**.

## [0.3.3](https://github.com/Zeroux789/dsh-pinpoint-search/compare/v0.3.2...v0.3.3) · dsh-pinpoint-search

**全局搜索 · 快速定位会话与文件**

插件和 GitHub 仓库统一更名为 `dsh-pinpoint-search`。

The plugin and repository are now named `dsh-pinpoint-search`.

## [0.3.2](https://github.com/Zeroux789/dsh-pinpoint-search/compare/v0.3.1...v0.3.2) · 文档与许可更新 / Documentation and licensing

- 项目采用 [Apache-2.0](LICENSE)。
- 中英文 README 新增脱敏界面图和官方侧栏搜索对比，介绍如何逐处定位正文、从文件找回讨论，以及跨工作区批量管理会话。

The project uses [Apache-2.0](LICENSE). Both READMEs include a redacted interface illustration and compare sidebar search with exact chat navigation, file references and bulk session management.

在当前 DSH profile 目录运行以下命令，然后重启 DSH。Run this command in the active DSH profile and restart DSH.

```bash
pnpm add github:Zeroux789/dsh-pinpoint-search#v0.3.2
```

## [0.3.1](https://github.com/Zeroux789/dsh-pinpoint-search/compare/v0.3.0...v0.3.1) · 思考内容搜索与会话详情提速

**升级前请确认 DSH 版本至少为 `0.4.0-rc.2`。** 此版本适配新版工作区和侧边对话接口。

### 搜索与定位

- **单独查思考内容。** 在「更多筛选」中选择「思考内容」。详情页将正文、已记录的思考和工具记录分开计数。正文可跳转，思考和工具片段可预览、复制。
- **先看正文。** 打开会话详情时核对索引版本，核验通过就直接显示正文匹配，按需读取预览原文。会话已更新或无法核验时会重新读取完整记录。
- **文件结果随后显示。** 「全部」先展示会话、资源和配置。文件扫描覆盖工作区默认环境的多个目录，完成后将结果追加到下方。
- **跳转目标更清楚。** 「点击跳转」打开对应页面，「跳到这里」定位到正文中的那一次匹配。分页器标明当前页和总页数。侧边对话可以回到来源会话。

### 会话管理

> [!WARNING]
> 永久删除父会话时，关联的子代理和侧边对话都会递归删除。确认窗口分别列出三类数量。普通分叉和回溯会话会保留。

保留忙碌会话保护和中断恢复。宿主版本或存储接口不满足要求时，永久删除会停用并提示原因。搜索空白页和会话管理窗口可以查看宿主及插件版本。

### English · Search recorded thinking and open chat matches faster

**Requires DSH `0.4.0-rc.2` or later.**

- Search recorded thinking separately. Chat matches support exact jumps. Thinking and tool excerpts support preview and copy.
- Open chat excerpts from a verified index. Previews load on demand. A changed or unverifiable session triggers a full read.
- See session, resource and config results while workspace files are scanned. Search multiple directories in the default environment.
- Distinguish page links from exact jumps, see current and total page numbers, and return from a side conversation to its source.
- **Deleting a parent permanently deletes linked subagents and side conversations recursively.** Confirm each count before proceeding. Ordinary forks and rewinds are preserved. Busy-session protection and interruption recovery remain enabled. Unsupported hosts disable permanent deletion.

### 安装与升级 · Install or upgrade

在当前 DSH profile 目录运行以下命令，然后重启 DSH。首次安装请参阅[安装说明](README.md#安装与升级)。

Run this command in the active DSH profile and restart DSH. For a new installation, see the [setup guide](README.en.md#install-or-upgrade).

```bash
pnpm add github:Zeroux789/dsh-pinpoint-search#v0.3.1
```

## 0.3.0 — workspace session management / 按工作区管理会话

- Manage sessions from the Search header or the sidebar's workspace and session context menus. Filter and select across workspaces, then archive, restore or permanently delete in bulk. The session context menu also offers single-session deletion. / 从搜索页右上角或侧栏工作区、会话的右键菜单打开「会话管理」，跨工作区筛选和选择，批量归档、恢复或永久删除。会话右键菜单也支持单独删除。
- Expand linked subagents as a read-only tree. A verified parent deletion includes all descendants. Deletion checks session revisions and write locks and skips the whole group when any member changes or cannot be verified. / 展开父会话可查看各级子代理的只读详情。永久删除父会话时会一并删除其下所有子代理。删除前核对会话版本和写入锁；任一成员发生变化或无法核验时跳过整组。
- Recover interrupted deletions at plugin startup. Affected groups stay protected until recovery finishes. Permanent deletion is for verified local JSONL sessions on DSH `0.3.0-rc.5`. / 插件在启动时尝试恢复中断的删除操作，恢复完成前会保护受影响的会话组。永久删除适用于 DSH `0.3.0-rc.5` 中通过核验的本地 JSONL 会话。
- Search and file references account for archived ancestors. Restoring a subagent match can restore multiple linked sessions, and retries only process sessions still archived. Search and management now prefer registered workspace membership. / 会话搜索和文件关联会识别归档的父会话。恢复子代理命中时可恢复多个关联会话，重试只处理仍处于归档状态的会话。搜索和管理优先使用登记的工作区归属。
- The Search header links to GitHub, and the copy-path button gives clearer feedback. / 搜索页标题栏新增 GitHub 入口，复制路径按钮的操作反馈更清晰。

Install or upgrade with `pnpm add github:Zeroux789/dsh-pinpoint-search#v0.3.0` in the active DSH profile, then restart DSH. / 在当前 DSH profile 下执行 `pnpm add github:Zeroux789/dsh-pinpoint-search#v0.3.0` 安装或升级，然后重启 DSH。

## 0.2.0 — per-occurrence search, in-chat navigation and DSH-aligned UI

Second public release. Session search grows from opening a session with a best-effort DOM highlight into full-session occurrence counts, exact per-occurrence navigation and an editable in-chat find bar; the search surface is restyled to DSH's own controls.

第二个公开发布版本。会话搜索从「打开会话后尽量高亮」升级为全量计数、逐处跳转与对话内可编辑查找；搜索界面也按 DSH 官方控件重新调整。

**Highlights / 主要新能力**

- Session results open a paginated context page: 40 numbered occurrences per page with selectable pages, speaker, time and nearby text. Counts are non-overlapping whole-message occurrences (five repeats count five); titles are excluded. / 点会话结果先进入分页的上下文页：每页 40 处并可选题页，显示角色、时间与相邻上下文；按整条消息不重叠计数（出现五次算五处），标题不计入。
- Clicking a chat excerpt jumps to that exact repeat: DSH `ISession.loadThrough(seq)` loads missing history by event seq, the CSS Custom Highlight API marks occurrences, and the selected one smooth-scrolls to the centre (instant with reduced motion). / 点正文片段跳到这一处重复命中：按事件序号调用 `ISession.loadThrough(seq)` 补齐历史，用 CSS Custom Highlight API 高亮并平滑滚动到视野中央（减少动态效果时直接定位）。
- A floating find bar appears only in the matching main conversation: edit the keyword with the magnifier, press Enter or click again to refresh with the same filters and keep the current position where possible, and cycle occurrences chronologically with the arrows. / 浮动查找条只在对应的主对话显示：放大镜可改关键词，Enter 或再次点击按相同筛选刷新并尽量保留当前位置，上下箭头按时间顺序循环。
- Folded, unrendered or unreachable targets fall back to a highlighted source excerpt with bounded waits (about 4.5 s for history and rendering, up to 1.5 s more for the excerpt). Original pre-compaction messages stay searchable; model-only replacement copies are not counted twice. / 折叠、未渲染或无法定位的目标会回退为带高亮的原文片段，等待有上限（历史与渲染约 4.5 秒，读取原文最多再 1.5 秒）。压缩前的原始消息仍可搜索，模型上下文的替换副本不重复计数。
- Archived sessions are preview-only by default. Long excerpts expand and collapse in place, text is selectable, each chat match has its own **Restore and jump** action, and title-only hits offer **Restore and open**. Only those actions change archive state. / 归档会话默认只读预览：长片段可原地展开 / 收起、文字可选中复制；每处正文命中都有独立的「取消归档并跳转」，仅标题命中提供「取消归档并打开」。只有这些按钮会改变归档状态。
- Tool calls, tool results, task lists and turn status are counted separately from chat and shown as read-only, copyable previews that never open or restore a session. / 工具调用、工具结果、任务清单与轮次状态和正文分开计数，只提供可选中复制的只读预览，不会打开或取消归档会话。

**Search, ranking and files / 搜索、排序与文件**

- Session titles and settings-page copy are searchable. Multi-term queries require every term in one searchable field or file body; literal phrases rank first, otherwise qualifying messages count and highlight the first term. / 会话标题与设置页文案可搜。空格分开的词需在同一搜索字段或同一文件正文中全部出现；完整短语优先，否则包含所有词的消息按首词计数和高亮。
- Each group starts with up to 12 items and Load more adds up to 40 at a time; snapshots expire after three minutes. Refreshes keep already loaded pages, results and the current selection instead of blanking the list. / 每组先展示最多 12 条，可继续加载，每次最多 40 条；结果快照三分钟过期。刷新时保留已加载的分页、结果与当前选择，不再把列表清空。
- Index v5 caches complete user and assistant text; other records are capped at 4,000 per session and tool results at 900 characters in global search, with exact counts on detail pages. / 索引 v5 缓存完整的用户与助手正文；全局检索每个会话最多收录 4000 条其他记录，工具结果仅收录前 900 字符，二级页显示准确次数。
- "Today" follows the local calendar day. The filter row is right-aligned directly below the search field. / 「今天」按本地日历日计算；筛选列位于搜索框正下方并靠右对齐。
- File details show the related-session total with the top five listed, count filename occurrences separately in chat and tools & other, match case-insensitively regardless of directory and prefer jumping to chat. Tool-only references open the read-only preview and Back returns to the file details. / 文件详情显示相关会话总数并最多列出前 5 个；正文与工具等记录里的文件名次数分开统计，匹配不区分大小写和目录，优先定位正文；只有工具等记录命中时进入只读预览，返回时回到文件详情。
- File and settings card accents swap: files now use amber and settings use teal; group glyphs and selection bars follow. / 文件与配置分组的强调色对调：文件改为琥珀色，配置改为青色；分组图标与选中竖条同步调整。

**UI and interaction / 界面与交互**

- The search page adopts DSH's visual system: 8 / 12 / 16 px radius scale, 0.5 px hairlines taken from DSH border tokens, flat outlined controls without drop shadows, 32 px standard / 28 px compact buttons, weight 500, a 36 px search field, 20 px / 28 px page title and the 960 px content column. / 搜索页对齐 DSH 官方视觉体系：8 / 12 / 16 px 圆角档、引用 DSH 边框 token 的 0.5 px 细线、无投影的扁平描边控件、32 px 标准 / 28 px 紧凑按钮、500 字重、36 px 搜索框、20 px / 28 px 页面标题与 960 px 内容列。
- The Back button now matches the size, outline and theme color of the DSH plugin page controls. / 返回按钮的尺寸、描边与主题色和 DSH 插件页保持一致。
- Pointer clicks on the top tabs or filter options no longer pull focus into the search box (so it stops lighting up); keyboard activation still hands focus back so arrows and Enter keep driving the results. / 鼠标点顶部标签或筛选选项不再把焦点拉回搜索框（搜索框不再因此点亮）；键盘激活仍交还焦点，方向键与回车可继续操作结果。
- Back / Esc step back through details, then clear the query while staying in search. History chips are smaller, Back stays pinned above results and filters, and superseded detail or find requests can no longer overwrite newer state. / 「返回」/ Esc 逐级退回详情，再清空关键词并留在搜索页；历史标签更紧凑，返回按钮固定在结果与筛选上方；过期的详情或查找请求不会再覆盖新状态。

**Upgrade notes / 升级说明**

- The first launch rebuilds the derived index as v5. The cache under `DSH_HOME/cache/dsh-global-search/` is safe to delete. / 首次启动会重建 v5 派生索引；`DSH_HOME/cache/dsh-global-search/` 下的缓存可随时删除。
- Install this version with `github:Zeroux789/dsh-pinpoint-search#v0.2.0` and restart DSH. / 使用 `github:Zeroux789/dsh-pinpoint-search#v0.2.0` 安装后重启 DSH。

## 0.1.1 — first public release

首个公开发布版本。

**Scope / 检索范围**

- Sessions (archived included), workspace files, resources (memories / skills / scheduled tasks / workspaces / plugins), and config items (plugin config rows + settings page text). / 会话（含归档）、工作区文件、资源（记忆 / 技能 / 定时任务 / 工作区 / 插件）、配置项（插件配置行 + 设置页文案）。
- CJK-tolerant substring index built on the official read APIs; the shipped FTS5 index is untouched. / 基于官方读取 API 的自建子串索引，官方 FTS5 索引不动。

**UI**

- Five-group segmented control with hit counts; card layout per group with a group-coloured glyph. / 五段分组控件带命中数；分组卡片 + 分组色图标。
- Filters: workspace, time (presets + month calendar range), archived, hit location, file type. Filters only narrow sessions and files. / 筛选：工作区、时间（预设 + 月历区间）、归档、命中位置、文件类型；只作用于会话与文件。
- Session hits jump to the conversation and highlight matches without touching the chat DOM. / 点会话结果直接跳转并用 CSS Custom Highlight API 标出命中处。
- Detail pane for files (preview, reveal in file manager, related sessions) and for resources/config. / 文件详情（预览、在文件管理器中打开、相关会话）与资源/配置详情。
- Bilingual UI (中文 / English). / 中英双语界面。

**Performance**

- Four search sources run concurrently; query string capped at 256 characters. / 四路检索并发；查询串上限 256 字符。
- File content scan slices the matching line by offsets and skips lowercasing for CJK-only queries (372 KB file: 1.335 ms → 0.004 ms). / 文件内容扫描按偏移切行，纯中文查询跳过小写复制（372 KB 文件：1.335 ms → 0.004 ms）。
- Resource catalog pre-lowercases its fields and expires every 30 s. / 资源目录预计算小写字段，30 秒过期重建。

**Fixes worth naming**

- Stale detail requests can no longer overwrite a newer one. / 详情请求乱序返回不会再覆盖新结果。
- The find bar's retry timer is cleared when a new find starts. / 新的查找开始时会清掉旧的重试定时器。
- The plugin binds no keyboard shortcut (`Ctrl/Cmd + K` belongs to the harness). / 插件不占用快捷键（`Ctrl/Cmd + K` 属于宿主）。
