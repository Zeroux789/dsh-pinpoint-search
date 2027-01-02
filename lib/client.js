window.__ModuleLoader__.load({
  id: 'dsh-pinpoint-search',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } = React

    const ROUTE = '/api/dsh-pinpoint-search'
    const HEADERS = { 'content-type': 'application/json', 'x-dsh-pinpoint-search': '1' }
    const PANEL_ID = 'pinpoint-search'
    const HISTORY_KEY = 'dsh-pinpoint-search:history'
    const DEBOUNCE_MS = 120
    const REFRESH_AFTER_MS = 60_000
    const HISTORY_MAX = 12
    const TABS = ['all', 'sessions', 'files', 'resources', 'settings']
    const EMPTY_FILTERS = { workspaceId: undefined, time: 'all', from: undefined, to: undefined, archived: 'all', hit: 'all', kind: 'all' }

    /** Filters only narrow Sessions and files, so other groups ignore them. */
    function filtersActive(filters) {
      return filters.workspaceId !== undefined
        || filters.time !== 'all'
        || filters.from !== undefined
        || filters.archived !== 'all'
        || filters.hit !== 'all'
        || filters.kind !== 'all'
    }
    /** Where floating surfaces sit before the conversation header is measured. */
    const ANCHOR_FALLBACK = { top: 128, right: 20 }
    /**
     * Distance from the header utilities' bottom edge down to the top of the
     * message column (the View tab row sits in between). The harness chrome is
     * a fixed stack, so a constant keeps the bar inside the content area
     * instead of over the tab row.
     */
    const CONTENT_TOP_GAP = 100

    const COPY = {
      zh: {
        lang: 'zh',
        title: '全局搜索',
        github: '在 GitHub 上查看插件仓库',
        panelLabel: '全局搜索',
        placeholder: '搜索会话、文件、资源与配置…',
        tabs: { all: '全部', sessions: '会话', files: '文件', resources: '资源', settings: '配置' },
        groupSessions: '会话',
        groupFiles: '文件',
        groupResources: '资源',
        groupSettings: '配置',
        groupPlugins: '插件文档',
        resourceKind: { memory: '记忆', skill: '技能', schedule: '定时任务', workspace: '工作区', plugin: '插件' },
        openWorkspace: '切换到此工作区',
        openSchedulePanel: '打开任务面板',
        scheduleEvery: (seconds) => `每 ${seconds} 秒`,
        scheduleAt: (iso) => `于 ${iso}`,
        scheduleAfter: (seconds) => `延后 ${seconds} 秒`,
        resourceSource: '来源',
        resourceStatus: '状态',
        resourcePath: '路径',
        resourceBody: '内容',
        typeLabel: '类型',
        emptyPrompt: '输入关键词开始搜索',
        emptyHint: '会话（含归档）· 工作区文件 · 记忆/技能/任务/工作区/插件 · 配置项',
        noResults: '没有找到匹配结果',
        noResultsHint: '试试更短的关键词，或只保留一个词',
        searching: '搜索中…',
        indexing: '正在建立会话索引',
        indexReady: (count) => `已索引 ${count} 个会话`,
        indexHint: (done, total) => `索引中 ${done}/${total}`,
        archived: '已归档',
        archivedHint: '点击预览，保留归档状态',
        restore: '取消归档并打开',
        preview: '归档预览',
        titleMatch: '会话标题匹配',
        chatHits: n => `正文 ${n} 处`,
        thinkingHits: n => '思考 ' + n + ' 处',
        side: '侧边对话', source: '打开来源会话', archivedSource: '预览已归档的来源会话',
        otherHits: n => n == null ? '工具等' : `工具等 ${n} 处`,
        jump: '跳到这里',
        pageJump: '点击跳转',
        pageJumpHint: '打开对应页面，不定位到匹配文字',
        scanningFiles: '正在搜索工作区文件…',
        toolPreview: '仅预览',
        checkTools: '查找工具记录',
        checkToolsHint: '索引只包含部分工具记录，点击搜索完整记录',
        noToolHits: '完整工具记录中没有匹配',
        toolKinds: { 'assistant/thinking': '思考内容', 'tool/call': '工具调用', 'tool/result': '工具结果', 'todo/write': '任务清单', 'turn/end': '轮次状态', 'user/message': '上下文' },
        otherRecord: '其他记录',
        previewHint: '可选中并复制预览文字',
        detailKeys: 'Esc 返回',
        prevPage: '上一页', nextPage: '下一页', prevMonth: '上个月', nextMonth: '下个月',
        restoreJump: '取消归档并跳转',
        contextPage: '匹配页码',
        pageLabel: (page, total) => `第 ${page} 页，共 ${total} 页`,
        moreRows: (shown, total) => `加载更多（已显示 ${shown} / ${total}）`,
        showGroup: (name, total) => `查看全部${name}（${total}）`,
        fileHint: '输入至少两个字符以搜索文件',
        back: '返回',
        backSearch: '清空关键词，返回搜索首页', backResults: '返回搜索结果', backFile: '返回文件详情',
        expandContext: '展开上下文', collapseContext: '收起上下文', restoring: '正在取消归档…',
        close: '关闭',
        clear: '清空',
        copy: '复制路径', copied: '路径已复制 ✓', copyFailed: '复制失败，请手动复制上方路径。',
        restoreFamily: n => n === 1 ? '恢复父会话并打开' : '恢复关联的 ' + n + ' 个会话并打开',
        lines: (line) => `第 ${line} 行`,
        configFields: '配置项',
        configCount: (count) => `${count} 项配置`,
        settingLabel: '设置页文案',
        englishLabel: '英文文案',
        noFields: '该插件没有可配置字段',
        pluginDocs: '插件说明',
        truncated: '仅显示部分文件结果，请缩小工作区或文件类型范围',
        keyboardHint: '↑↓ 选择 · ↵ 打开 · Tab 切换 · Esc 清空搜索',
        idleKeys: 'Tab 切换分组',
        loading: '读取中…',
        recent: '最近搜索',
        clearHistory: '清空历史',
        noHistory: '还没有搜索历史',
        removeHistory: '移除此条',
        findPrev: '上一个',
        findNext: '下一个',
        findClose: '关闭查找',
        findNone: '会话中没有匹配',
        findError: '读取失败，请重新搜索',
        findExcerpt: '未能在聊天中定位，显示原文',
        findEdit: '在当前对话中查找',
        findSubmit: '查找（Enter）',
        findCancel: '取消编辑（Esc）',
        findLoading: '定位中…',
        openFailed: '无法打开该会话',
        restoreFailed: '取消归档失败',
        restorePartial: (done, skipped) => '已恢复 ' + done + ' 个会话，1 个失败' +
          (skipped ? '，' + skipped + ' 个尚未尝试' : '') + '。可重试剩余会话。',
        restoredButClosed: '已取消归档，未能打开会话',
        fileHits: n => '匹配 ' + n + ' 处',
        openSidebar: '侧边栏打开',
        sidebarFailed: '无法在侧边栏打开此文件，请使用文件管理器。',
        sidebarUnsupported: '当前侧边栏不支持此格式，请用文件管理器打开。',
        sidebarNoFind: '此预览无法自动查找关键词。',
        sidebarMissing: '文件已移动、删除或不可访问，请重新搜索。',
        sidebarChanged: '文件已更改，请重新搜索以更新位置。',
        sidebarChecking: '正在检查文件…',
        binaryPreview: '此处不提供二进制文件预览。',
        sidebarUnavailable: '无法打开文件侧边栏，请先打开该工作区的会话',
        reveal: '在文件管理器中打开',
        revealFailed: '无法打开文件管理器',
        relatedSessions: '提到该文件的会话',
        relatedCount: (shown, total) => total > shown ? `共 ${total} 个 · 显示前 ${shown} 个` : `共 ${total} 个`,
        relatedHint: name => `按文件名“${name}”在正文、思考和工具等记录中的出现次数统计，不区分目录。`,
        noRelated: '没有找到提到该文件的会话',
        openPluginPage: '打开插件页',
        settingsNoJump: '设置页没有开放的跳转接口，这里只展示文案',
        filters: {
          workspace: '工作区',
          valueAll: '全部',
          colon: '：',
          time: '时间',
          archived: '归档',
          hit: '命中',
          kind: '类型',
          clear: '清除筛选',
          allWorkspaces: '全部工作区',
          timeAll: '全部时间',
          timeToday: '今天',
          timeWeek: '近 7 天',
          timeMonth: '近 30 天',
          timeHalf: '近 180 天',
          calendarWeek: ['一', '二', '三', '四', '五', '六', '日'],
          calendarTitle: (year, month) => `${year}年${month}月`,
          calendarDay: (date) => `${date.getMonth() + 1}月${date.getDate()}日`,
          archivedAll: '全部',
          archivedNo: '未归档',
          archivedYes: '已归档',
          hitAll: '全部',
          hitUser: '我发的',
          hitAssistant: '助手回复',
          hitThinking: '思考内容',
          hitTool: '工具输出',
          kindAll: '全部',
          kindCode: '代码',
          kindDoc: '文档',
          kindConfig: '配置',
          more: '更多筛选',
          statusIdle: '输入关键词开始搜索',
          statusHits: (sessions, files, resources, settings) => `会话 ${sessions} · 文件 ${files} · 资源 ${resources} · 配置 ${settings}`,
          indexed: (count) => `已索引 ${count} 个会话`,
        },
      },
      en: {
        lang: 'en',
        title: 'Global search',
        github: 'View plugin repository on GitHub',
        panelLabel: 'Global search',
        placeholder: 'Search sessions, files, resources, config…',
        tabs: { all: 'All', sessions: 'Sessions', files: 'Files', resources: 'Resources', settings: 'Config' },
        groupSessions: 'Sessions',
        groupFiles: 'Files',
        groupResources: 'Resources',
        groupSettings: 'Config',
        groupPlugins: 'Plugin docs',
        resourceKind: { memory: 'Memory', skill: 'Skill', schedule: 'Schedule', workspace: 'Workspace', plugin: 'Plugin' },
        openWorkspace: 'Switch to this workspace',
        openSchedulePanel: 'Open schedules',
        scheduleEvery: (seconds) => `every ${seconds}s`,
        scheduleAt: (iso) => `at ${iso}`,
        scheduleAfter: (seconds) => `in ${seconds}s`,
        resourceSource: 'Source',
        resourceStatus: 'Status',
        resourcePath: 'Path',
        resourceBody: 'Content',
        typeLabel: 'Type',
        emptyPrompt: 'Type to search',
        emptyHint: 'Sessions (archived included) · workspace files · memories/skills/tasks/workspaces/plugins · config',
        noResults: 'No matches',
        noResultsHint: 'Try a shorter or single keyword',
        searching: 'Searching…',
        indexing: 'Building the session index',
        indexReady: (count) => `${count} sessions indexed`,
        indexHint: (done, total) => `Indexing ${done}/${total}`,
        archived: 'Archived',
        archivedHint: 'Preview without restoring',
        restore: 'Restore and open',
        preview: 'Archive preview',
        titleMatch: 'Session title match',
        chatHits: n => `Chat · ${n}`,
        thinkingHits: n => 'Thinking · ' + n,
        side: 'Side conversation', source: 'Open source session', archivedSource: 'Preview archived source',
        otherHits: n => n == null ? 'Tools & other' : `Tools & other · ${n}`,
        jump: 'Jump here',
        pageJump: 'Click to open',
        pageJumpHint: 'Opens the page without locating the matched text',
        scanningFiles: 'Searching workspace files…',
        toolPreview: 'Preview only',
        checkTools: 'Search tool records',
        checkToolsHint: 'Only some tool records are indexed. Click to search the full records.',
        noToolHits: 'No matches in the full tool records',
        toolKinds: { 'assistant/thinking': 'Thinking', 'tool/call': 'Tool call', 'tool/result': 'Tool result', 'todo/write': 'Tasks', 'turn/end': 'Turn status', 'user/message': 'Context' },
        otherRecord: 'Other event',
        previewHint: 'Select preview text to copy it',
        detailKeys: 'Esc to go back',
        prevPage: 'Previous page', nextPage: 'Next page', prevMonth: 'Previous month', nextMonth: 'Next month',
        restoreJump: 'Restore and jump',
        contextPage: 'Match page',
        pageLabel: (page, total) => `Page ${page} of ${total}`,
        moreRows: (shown, total) => `Load more (${shown} of ${total})`,
        showGroup: (name, total) => `View all · ${name} (${total})`,
        fileHint: 'Type at least two characters to search files',
        back: 'Back',
        backSearch: 'Clear the search and show recent searches', backResults: 'Back to results', backFile: 'Back to file details',
        expandContext: 'Show more context', collapseContext: 'Show less', restoring: 'Restoring…',
        close: 'Close',
        clear: 'Clear',
        copy: 'Copy path', copied: 'Path copied ✓', copyFailed: 'Copy failed. Select and copy the path above.',
        restoreFamily: n => n === 1 ? 'Restore parent and open' : 'Restore ' + n + ' linked sessions and open',
        lines: (line) => `line ${line}`,
        configFields: 'Config',
        configCount: (count) => `${count} fields`,
        settingLabel: 'Settings page text',
        englishLabel: 'English text',
        noFields: 'No configurable fields',
        pluginDocs: 'Plugin docs',
        truncated: 'Partial file results. Narrow the workspace or file type.',
        keyboardHint: '↑↓ select · ↵ open · Tab switch · Esc clear search',
        idleKeys: 'Tab to switch groups',
        loading: 'Loading…',
        recent: 'Recent searches',
        clearHistory: 'Clear history',
        noHistory: 'No search history yet',
        removeHistory: 'Remove this entry',
        findPrev: 'Previous',
        findNext: 'Next',
        findClose: 'Close find',
        findNone: 'No matches in this session',
        findError: 'Could not load. Search again.',
        findExcerpt: 'Showing source excerpt',
        findEdit: 'Find in this conversation',
        findSubmit: 'Find (Enter)',
        findCancel: 'Cancel editing (Esc)',
        findLoading: 'Locating…',
        openFailed: 'Could not open the session',
        restoreFailed: 'Could not restore the session',
        restorePartial: (done, skipped) => 'Restored ' + done + ', 1 failed' +
          (skipped ? ', ' + skipped + ' not attempted' : '') + '. Retry the remaining sessions.',
        restoredButClosed: 'Session restored but could not be opened',
        fileHits: n => n === 1 ? '1 match' : n + ' matches',
        openSidebar: 'Open in sidebar',
        sidebarFailed: 'Could not open this file in the sidebar. Use the file manager instead.',
        sidebarUnsupported: 'No sidebar preview for this format. Use the file manager instead.',
        sidebarNoFind: 'Automatic Find is unavailable in this preview.',
        sidebarMissing: 'This file was moved, deleted or is inaccessible. Search again.',
        sidebarChanged: 'This file changed. Search again to update the match locations.',
        sidebarChecking: 'Checking file…',
        binaryPreview: 'Binary files cannot be previewed here.',
        sidebarUnavailable: 'Cannot open the file sidebar. Open a session in this workspace first.',
        reveal: 'Show in file manager',
        revealFailed: 'Could not open the file manager',
        relatedSessions: 'Sessions that mention this file',
        relatedCount: (shown, total) => total > shown ? `Showing top ${shown} of ${total}` : `${total} total`,
        relatedHint: name => `Counts occurrences of “${name}” in chat, thinking and tool records across directories.`,
        noRelated: 'No session mentions this file',
        openPluginPage: 'Open plugin page',
        settingsNoJump: 'Settings pages expose no navigation API; the text is shown here only',
        filters: {
          workspace: 'Workspace',
          valueAll: 'Any',
          colon: ': ',
          time: 'Time',
          archived: 'Archive',
          hit: 'Match',
          kind: 'Kind',
          clear: 'Clear filters',
          allWorkspaces: 'All workspaces',
          timeAll: 'Any time',
          timeToday: 'Today',
          timeWeek: 'Last 7 days',
          timeMonth: 'Last 30 days',
          timeHalf: 'Last 180 days',
          calendarWeek: ['M', 'T', 'W', 'T', 'F', 'S', 'S'],
          calendarTitle: (year, month) => `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][month - 1]} ${year}`,
          calendarDay: (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`,
          archivedAll: 'Any',
          archivedNo: 'Active',
          archivedYes: 'Archived',
          hitAll: 'Any',
          hitUser: 'Mine',
          hitAssistant: 'Assistant',
          hitThinking: 'Thinking',
          hitTool: 'Tool output',
          kindAll: 'Any',
          kindCode: 'Code',
          kindDoc: 'Docs',
          kindConfig: 'Config',
          more: 'More filters',
          statusIdle: 'Type to search',
          statusHits: (sessions, files, resources, settings) => `Sessions ${sessions} · Files ${files} · Resources ${resources} · Config ${settings}`,
          indexed: (count) => `${count} sessions indexed`,
        },
      },
    }

    /** Resolve the active locale without assuming the service is injected. */
    function resolveLocaleId(ctx) {
      for (const read of [
        () => ctx.get?.('locale')?.getSnapshot?.()?.active,
        () => ctx.get?.('locale')?.getLocale?.()?.active,
        () => ctx.locale?.getSnapshot?.()?.active,
        () => ctx.locale?.getLocale?.()?.active,
      ]) {
        try {
          const id = read()
          if (typeof id === 'string' && id.length > 0) return id
        } catch {
          // Try the next source.
        }
      }
      try {
        const lang = document.documentElement?.lang
        if (typeof lang === 'string' && lang.length > 0) return lang
      } catch {
        // No document language.
      }
      try {
        const nav = globalThis.navigator?.language
        if (typeof nav === 'string' && nav.length > 0) return nav
      } catch {
        // No navigator.
      }
      return 'en'
    }

    function copyOf(ctx) {
      const active = String(resolveLocaleId(ctx)).toLowerCase()
      return active.startsWith('zh') ? COPY.zh : COPY.en
    }

    function readJSON(key, fallback) {
      try {
        const raw = globalThis.localStorage?.getItem(key)
        if (typeof raw !== 'string' || raw.length === 0) return fallback
        const parsed = JSON.parse(raw)
        return parsed ?? fallback
      } catch {
        return fallback
      }
    }

    function writeJSON(key, value) {
      try {
        globalThis.localStorage?.setItem(key, JSON.stringify(value))
      } catch {
        // Private mode or a full quota: history is a convenience, not state.
      }
    }

    function loadHistory() {
      let value = readJSON(HISTORY_KEY, null)
      if (value === null) {
        const oldKey = 'dsh-global-search:history'
        value = readJSON(oldKey, [])
        if (Array.isArray(value) && value.length) {
          try {
            globalThis.localStorage.setItem(HISTORY_KEY, JSON.stringify(value))
            globalThis.localStorage.removeItem(oldKey)
          } catch { /* Keep the original if storage is unavailable. */ }
        }
      }
      if (!Array.isArray(value)) return []
      return value.filter(entry => typeof entry === 'string' && entry.trim().length > 0).slice(0, HISTORY_MAX)
    }

    // ---------- shared state ----------

    function createStore(initial) {
      let state = initial
      const listeners = new Set()
      const emit = () => {
        for (const listener of listeners) listener()
      }
      return {
        get: () => state,
        subscribe: (listener) => {
          listeners.add(listener)
          return () => listeners.delete(listener)
        },
        set: (patch) => {
          state = { ...state, ...patch }
          emit()
        },
        patch: (fn) => {
          state = { ...state, ...fn(state) }
          emit()
        },
      }
    }

    const store = createStore({
      surface: 'closed',
      query: '',
      tab: 'all',
      payload: undefined,
      payloadAt: 0,
      pending: false,
      error: undefined,
      cursor: 0,
      detail: undefined,
      notice: undefined,
      anchor: ANCHOR_FALLBACK,
      filters: { workspaceId: undefined, time: 'all', from: undefined, to: undefined, archived: 'all', hit: 'all', kind: 'all' },
      history: loadHistory(),
      find: { active: false, query: '', index: 0, total: 0, note: '' },
    })

    function useStore() {
      const [snapshot, setSnapshot] = useState(store.get())
      useLayoutEffect(() => {
        const unsubscribe = store.subscribe(() => setSnapshot(store.get()))
        setSnapshot(store.get())
        return unsubscribe
      }, [])
      return snapshot
    }

    // ---------- services ----------

    /** Services may be missing from `ctx` without injection; read both ways. */
    function serviceOf(ctx, name) {
      try {
        const direct = ctx?.get?.(name)
        if (direct !== undefined && direct !== null) return direct
      } catch {
        // Fall through to the property.
      }
      try {
        return ctx?.[name]
      } catch {
        return undefined
      }
    }

    function runtimeLabel(runtime) {
      if (!runtime) return ''
      return ['DSH ' + (runtime.hostVersion ?? '?'), 'Global Search ' + (runtime.pluginVersion ?? '?'), runtime.checkout]
        .filter(Boolean).join(' · ')
    }

    function layoutService(ctx) {
      return serviceOf(ctx, 'layout')
    }

    function workspaceService(ctx) {
      return serviceOf(ctx, 'uiWorkspace')
    }

    // ---------- search engine (one owner for both surfaces) ----------

    const engine = { timer: undefined, requestId: 0, detailId: 0 }
    const TIME_WINDOWS = { week: 7 * 86_400_000, month: 30 * 86_400_000, half: 180 * 86_400_000 }

    /** Translate the client filter row into the Host request shape. */
    function hostFilters(filters) {
      const out = {}
      if (filters.workspaceId !== undefined && filters.workspaceId !== null) out.workspaceId = filters.workspaceId
      if (filters.from !== undefined || filters.time === 'today') {
        // A calendar range narrows Sessions and files to those days inclusive.
        const start = new Date(filters.from ?? Date.now())
        out.sinceMs = new Date(start.getFullYear(), start.getMonth(), start.getDate()).getTime()
        if (filters.to !== undefined || filters.from === undefined) {
          const end = filters.from === undefined ? start : new Date(filters.to)
          out.untilMs = new Date(end.getFullYear(), end.getMonth(), end.getDate() + 1).getTime() - 1
        }
      } else if (filters.time !== 'all' && TIME_WINDOWS[filters.time] !== undefined) {
        out.sinceMs = Date.now() - TIME_WINDOWS[filters.time]
      }
      if (filters.archived !== 'all') out.archived = filters.archived
      if (filters.hit !== 'all') out.eventTypes = [filters.hit]
      if (filters.kind !== 'all') out.fileKinds = [filters.kind]
      return out
    }

    function pushHistory(query) {
      const text = query.trim()
      if (text.length === 0) return
      const history = store.get().history
      const last = history[0]
      let next
      if (last !== undefined && (text.startsWith(last) || last.startsWith(text))) {
        // Typing forward or deleting back replaces one entry instead of
        // recording every intermediate prefix.
        const winner = text.length >= last.length ? text : last
        next = [winner, ...history.slice(1)].slice(0, HISTORY_MAX)
      } else {
        next = [text, ...history.filter(entry => entry !== text)].slice(0, HISTORY_MAX)
      }
      writeJSON(HISTORY_KEY, next)
      store.set({ history: next })
    }

    function removeHistory(query) {
      const next = store.get().history.filter(entry => entry !== query)
      writeJSON(HISTORY_KEY, next)
      store.set({ history: next })
    }

    function clearHistory() {
      writeJSON(HISTORY_KEY, [])
      store.set({ history: [] })
    }

    function cancelSearch() {
      clearTimeout(engine.timer)
      clearTimeout(engine.refresh)
      engine.controller?.abort()
      engine.updating = undefined
      engine.requestId++
    }

    function leaveDetail() {
      engine.detailId++
      store.set({ detail: store.get().detail?.parent })
      void refreshIfReady()
    }

    function switchTab(tab) {
      const { payload, query } = store.get()
      engine.detailId++
      store.set({ tab, cursor: 0, detail: undefined })
      if (query.trim() && payload?.scope !== 'all' && payload?.scope !== tab) void runSearch(query)
      else void refreshIfReady()
    }

    // Keep a single snapshot owner. A page request must use the snapshot
    // published by an in-flight refresh, not its superseded predecessor.
    async function refreshResults(query, more) {
      if (engine.updating) return engine.updating
      const task = runSearch(query, { refresh: true, more })
      engine.updating = task
      try {
        await task
      } finally {
        if (engine.updating === task) engine.updating = undefined
      }
    }

    function refreshIfReady() {
      const { surface, query, payload, detail, tab, index, paging } = store.get()
      if (surface === 'closed' || detail || paging || !query.trim()) return
      if (index?.phase === 'ready' && ['sessions', 'all'].includes(tab)
        && ['loading', 'syncing'].includes(payload?.status?.phase)) return refreshResults(query)
    }

    function resultKey(item) {
      if (item.kind === 'session') return item.sessionId
      if (item.kind === 'file') return item.path
      return item.id
    }

    function restoredCursor(state, payload) {
      const { tab, filters, cursor } = state
      const rows = data => flatten(groupItems(data, tab, filtersActive(filters)))
      const selected = rows(state.payload)[cursor]?.item
      const next = rows(payload)
      const key = selected && resultKey(selected)
      if (key !== undefined) {
        // A vanished row leaves no selection. Enter must never open its replacement.
        return next.findIndex(({ item }) => item.kind === selected.kind && resultKey(item) === key)
      }
      return Math.min(cursor, Math.max(0, next.length - 1))
    }

    async function loadMore(group) {
      const id = engine.requestId
      if (engine.updating) await engine.updating
      if (id !== engine.requestId) return
      const { payload, query, paging } = store.get()
      if (!payload?.snapshot || paging) return
      const offset = payload[group].length
      if (offset >= payload.totals?.[group]) return
      store.set({ paging: true })
      try {
        const response = await fetch(`${ROUTE}/query`, {
          method: 'POST', headers: HEADERS,
          body: JSON.stringify({ snapshot: payload.snapshot, group, offset }),
        })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        const result = await response.json()
        const current = store.get()
        if (engine.requestId !== id || current.payload?.snapshot !== payload.snapshot) return
        if (result.expired) return await refreshResults(query, group)
        const next = { ...current.payload, [group]: [...current.payload[group], ...result.rows] }
        store.set({ payload: next, cursor: restoredCursor(current, next) })
      } catch (error) {
        if (engine.requestId === id) store.set({ notice: String(error.message ?? error) })
      } finally {
        if (engine.requestId === id) {
          store.set({ paging: false })
          await refreshIfReady()
        }
      }
    }

    async function loadFiles(snapshot, id, signal) {
      let result
      try {
        const response = await fetch(ROUTE + '/query', {
          method: 'POST', signal, headers: HEADERS,
          body: JSON.stringify({ snapshot, group: 'files', scanFiles: true }),
        })
        if (!response.ok) throw new Error('HTTP ' + response.status)
        result = await response.json()
      } catch {
        if (signal.aborted) return
      }
      const current = store.get()
      if (engine.requestId !== id || current.payload?.snapshot !== snapshot) return
      const files = result?.files ?? []
      const payload = { ...current.payload, files, filesPending: false,
        filesTruncated: result?.filesTruncated ?? !result?.files, scanned: result?.scanned ?? 0,
        totals: { ...current.payload.totals, files: result?.total ?? files.length } }
      store.set({ payload, cursor: restoredCursor(current, payload) })
    }

    async function runSearch(query, { refresh = false, more, preserveNotice = false } = {}) {
      cancelSearch()
      const state = store.get()
      // Re-query the same snapshot in the background when indexing finishes.
      // The visible rows and keyboard selection stay live until the replacement arrives.
      const previous = refresh && state.query === query ? state.payload : undefined
      const scope = previous?.scope ?? state.tab
      const text = query.trim()
      if (text.length === 0) {
        store.set({ payload: undefined, payloadAt: 0, pending: false, error: undefined })
        return
      }
      engine.controller = new AbortController()
      const id = engine.requestId
      const filters = previous?.filters ?? hostFilters(state.filters)
      if (!previous) store.set({ pending: true, payload: undefined, cursor: 0, paging: false, error: undefined })
      try {
        const response = await fetch(`${ROUTE}/query`, {
          method: 'POST',
          signal: engine.controller.signal,
          headers: HEADERS,
          body: JSON.stringify({
            query: text,
            kinds: scope === 'all' ? undefined : [scope],
            deferFiles: scope === 'all' && !previous,
            limit: 12,
            visible: previous && Object.fromEntries(TABS.slice(1).map(group => [group, previous[group]?.length ?? 0])),
            more,
            filters,
          }),
        })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        const payload = await response.json()
        if (engine.requestId !== id) return
        const current = store.get()
        // A successful unarchive invalidates the search even if the request
        // ID stayed the same. Detail count updates keep the same snapshot.
        if (previous && (!current.payload || current.payload.snapshot !== previous.snapshot)) return
        payload.scope = scope
        payload.filters = filters
        const cursor = previous ? restoredCursor(current, payload) : 0
        store.set({ payload, cursor, index: payload.status, workspaces: payload.workspaces,
          payloadAt: Date.now(), pending: false, error: undefined })
        if (['loading', 'syncing'].includes(payload.status?.phase)) {
          engine.refresh = setTimeout(() => refreshIndex(id), 900)
        }
        if (!previous) pushHistory(text)
        if (payload.filesPending) void loadFiles(payload.snapshot, id, engine.controller.signal)
      } catch (failure) {
        if (engine.requestId !== id) return
        if (previous) {
          // Starting a refresh cancelled the preceding file pass.
          if (previous.filesPending && store.get().payload?.snapshot === previous.snapshot) {
            store.patch(state => ({ payload: { ...state.payload, filesPending: false, filesTruncated: true } }))
          }
          if (!preserveNotice || !store.get().notice) store.set({ notice: String(failure?.message ?? failure) })
          return
        }
        store.set({ pending: false, error: String(failure?.message ?? failure) })
      } finally {
        if (more && engine.requestId === id) store.set({ paging: false })
      }
    }

    function scheduleSearch(query) {
      if (engine.timer !== undefined) clearTimeout(engine.timer)
      engine.timer = setTimeout(() => {
        engine.timer = undefined
        void runSearch(query)
      }, DEBOUNCE_MS)
    }

    function setQuery(query) {
      // A new query always leaves the detail view: the results are the point.
      cancelSearch()
      engine.detailId++
      store.set({ query, detail: undefined, payload: undefined, cursor: 0, notice: undefined,
        error: undefined, pending: Boolean(query.trim()), paging: false })
      if (query.trim() && !engine.composing) scheduleSearch(query)
      if (!query.trim()) void refreshIndex(engine.requestId)
    }

    async function refreshIndex(id) {
      if (id !== engine.requestId || store.get().surface === 'closed') return
      try {
        const response = await fetch(`${ROUTE}/status`, { headers: HEADERS })
        if (!response.ok) return
        const { index, workspaces } = await response.json()
        if (id !== engine.requestId || !index) return
        // A ready index and a still-syncing payload record deferred work.
        // Back, tab changes and the end of pagination all recheck it.
        store.set({ index, workspaces })
        if (index.phase === 'ready') return await refreshIfReady()
        if (['loading', 'syncing'].includes(index.phase)) {
          engine.refresh = setTimeout(() => refreshIndex(id), 900)
        }
      } catch { /* The next query will retry. */ }
    }

    function openSearch(surface) {
      sidebarRequest++
      stopFind()
      engine.composing = false
      store.set({ surface, sidebarNotice: undefined })
      const state = store.get()
      if (!state.query.trim()) void refreshIndex(engine.requestId)
      const stale = ['loading', 'syncing'].includes(state.payload?.status?.phase)
        || (state.payloadAt > 0 && Date.now() - state.payloadAt > REFRESH_AFTER_MS)
      if (state.query.trim().length > 0 && !state.paging && (state.payload === undefined || stale)) {
        void refreshResults(state.query)
      }
    }

    async function loadMatches(item, scope, page = 0, token) {
      const requestId = ++engine.detailId
      const { payload, query, detail } = store.get()
      const parent = item.previewOnly ? (detail?.parent ?? detail) : undefined
      const findText = (item.previewOnly ? item.findText : query.trim()).slice(0, 256)
      const findFilters = item.previewOnly ? { eventTypes: ['thinking', 'tool'], literal: true } : payload?.filters
      store.set({ detail: { loading: true, item, parent }, notice: undefined })
      try {
        const response = await fetch(`${ROUTE}/detail`, {
          method: 'POST', headers: HEADERS,
          body: JSON.stringify({ kind: 'session-matches', sessionId: item.sessionId,
            query: findText, filters: findFilters,
            includeContext: item.archived === true && !item.previewOnly,
            scope, page, token }),
        })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        const result = await response.json()
        if (engine.detailId !== requestId) return
        if (!result.ok) throw new Error(result.error)
        const updated = { ...item, matches: result.totals.chat, thinkingMatches: result.totals.thinking,
          otherMatches: result.totals.other, partialOther: result.partialOther === true }
        store.patch(state => ({
          detail: { item: { ...updated, findText, findFilters }, result, parent },
          payload: parent ? state.payload : state.payload && { ...state.payload, sessions: state.payload.sessions.map(row =>
            row.sessionId === item.sessionId ? updated : row) },
        }))
      } catch (error) {
        if (engine.detailId === requestId) store.set({ detail: { item, parent, error: String(error.message ?? error) } })
      }
    }

    async function loadDetail(item) {
      // Clicking two results quickly can resolve out of order; only the newest
      // detail request may write the pane.
      engine.detailId += 1
      const requestId = engine.detailId
      const parent = item.kind === 'session' && store.get().detail?.item.kind === 'file'
        ? store.get().detail : undefined
      store.set({ detail: { loading: true, item, parent }, notice: undefined })
      try {
        const body = item.kind === 'file'
          ? { kind: 'file', path: item.path }
          : item.kind === 'session'
            ? { kind: 'session', sessionId: item.sessionId, seq: item.seq }
            : { kind: item.kind, id: item.id }
        const response = await fetch(`${ROUTE}/detail`, {
          method: 'POST',
          headers: HEADERS,
          body: JSON.stringify(body),
        })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        const result = await response.json()
        if (engine.detailId !== requestId) return
        store.set({ detail: { loading: false, item, parent, result } })
      } catch (failure) {
        if (engine.detailId !== requestId) return
        store.set({ detail: { loading: false, item, parent, error: String(failure?.message ?? failure) } })
      }
    }

    // The full-session index determines positions. DOM ranges are disposable
    // projections of a single position, never the source of the total.
    let finder
    let mountedSession
    const wait = ms => new Promise(resolve => setTimeout(resolve, ms))
    // Binding, history and rendering share one deadline. Reserve a separate
    // short window for the source excerpt when no reliable DOM target exists.
    const LOCATE_MS = 4500
    const EXCERPT_MS = 1500

    // DSH owns loadThrough and may finish it after a timeout or navigation.
    // Stop waiting without cancelling the session's shared history operation.
    async function waitForHistory(operation, deadline, signal) {
      let timer, cancel
      const interrupted = new Promise(resolve => {
        cancel = () => resolve(false)
        timer = setTimeout(cancel, Math.max(0, deadline - Date.now()))
        signal?.addEventListener('abort', cancel, { once: true })
      })
      try {
        return await Promise.race([Promise.resolve(operation).then(() => true), interrupted])
      } finally {
        clearTimeout(timer)
        signal?.removeEventListener('abort', cancel)
      }
    }

    async function readFind(f, kind, extra = {}) {
      const response = await fetch(ROUTE + '/detail', {
        method: 'POST', headers: HEADERS, signal: f.controller.signal,
        body: JSON.stringify({ kind, sessionId: f.id, query: f.query, ...extra }),
      })
      if (!response.ok) throw new Error('HTTP ' + response.status)
      const result = await response.json()
      if (!result.ok) throw new Error(result.error)
      return result
    }

    function paintFind(ranges = [], current) {
      const registry = globalThis.CSS?.highlights
      if (!registry) return
      registry.delete('dgs-find')
      registry.delete('dgs-find-current')
      if (!current || !globalThis.Highlight) return
      const all = new globalThis.Highlight()
      for (const range of ranges) all.add(range)
      registry.set('dgs-find', all)
      const selected = new globalThis.Highlight(current)
      selected.priority = 1
      registry.set('dgs-find-current', selected)
    }

    function syncFindBar(f, note = '', excerpt) {
      if (finder !== f) return
      store.set({ find: {
        active: true, sessionId: f.id, query: f.query, note, excerpt,
        index: f.total ? f.index + 1 : 0, total: f.total,
      } })
    }

    function stopFind() {
      if (!finder) return
      finder.controller.abort()
      finder = undefined
      paintFind()
      store.set({ find: { active: false } })
    }

    function setPositions(f, rows, preferredSeq, occurrence = 0) {
      f.rows = rows.map(row => ({ ...row }))
      f.index = 0
      f.total = 0
      for (const row of f.rows) {
        row.start = f.total
        if (row.seq === preferredSeq) f.index = row.start + Math.max(0, Math.min(row.count - 1, occurrence))
        f.total += row.count
      }
      void locate(f)
    }

    async function startFind(ctx, item, query) {
      stopFind()
      query = query?.trim().replace(/\s+/g, ' ')
      if (!query) return
      const f = {
        ctx, id: item.sessionId, query, filters: item.findFilters, controller: new AbortController(),
        total: 0, index: 0, request: 0, t: copyOf(ctx),
      }
      finder = f
      syncFindBar(f, f.t.findLoading)
      try {
        if (item.positions) {
          setPositions(f, item.positions, item.seq, item.occurrence)
          return
        }
        const { chat } = await readFind(f, 'session-find', { filters: f.filters })
        if (finder !== f) return
        setPositions(f, chat, item.seq, item.occurrence)
      } catch {
        syncFindBar(f, f.t.findError)
      }
    }

    function stepFind(delta) {
      const f = finder
      if (!f?.total) return
      f.index = (f.index + delta + f.total) % f.total
      void locate(f)
    }

    function searchCurrentSession(sessionId, value) {
      const query = value.trim().replace(/\s+/g, ' ')
      if (!query || !finder || finder.id !== sessionId || mountedSession !== sessionId || !mainFlow()) return false
      // Refreshing preserves the filtered scope and occurrence. An edited
      // query starts a new search across this conversation's chat messages.
      const item = { sessionId }
      if (query.toLowerCase() === finder.query.toLowerCase()) {
        item.findFilters = finder.filters
        const row = finder.rows?.findLast(r => r.start <= finder.index)
        if (row) {
          item.seq = row.seq
          item.occurrence = finder.index - row.start
        }
      }
      void startFind(finder.ctx, item, query)
      return true
    }

    // A pending single-page load may make loadThrough
    // return immediately. Wait for that owner, then verify actual coverage.
    async function ensureLoaded(binding, seq, active, deadline = Date.now() + LOCATE_MS, signal) {
      const session = binding.session
      const base = () => binding.eventSource?.getSnapshot()?.entries?.[0]?.event?.seq
      const pending = () => active() && Date.now() < deadline
      for (let attempt = 0; attempt < 3 && pending(); attempt++) {
        const state = session.getSnapshot()
        if (state.openState !== 'open') return false
        if (base() <= seq || !state.hasMore) return true
        if (state.historyLoadStatus === 'pendingConsumption') {
          session.consumeOlder?.()
          if (base() <= seq || !session.getSnapshot().hasMore) return true
        }
        if (session.getSnapshot().loadingOlder) {
          while (pending() && session.getSnapshot().loadingOlder) {
            if (base() <= seq) return true
            await wait(Math.min(60, Math.max(0, deadline - Date.now())))
          }
          continue
        }
        if (!pending()) return false
        const before = base()
        if (!await waitForHistory(session.loadThrough(seq), deadline, signal) || !pending()) return false
        const after = session.getSnapshot()
        if (base() <= seq || !after.hasMore) return true
        if (after.historyLoadStatus === 'error' || (!after.loadingOlder && base() === before)) return false
      }
      return false
    }

    function mainFlow() {
      const selector = '[data-slot="main.conversation"] [data-slot="conversation.view"] [data-chat-flow]'
      return [...document.querySelectorAll(selector)].find(el =>
        !el.closest('[data-sidebar-right-session],[data-step-process-body],[hidden],[inert],[aria-hidden="true"]')
        && el.getClientRects().length && el.checkVisibility?.({ visibilityProperty: true }) !== false)
    }

    // A settled assistant can keep its streaming anchor. Prefer the final
    // message sequence and skip tool wrappers entirely.
    function targetsFor(chat, rows) {
      const bySeq = new Map(rows.map(row => [row.seq, row]))
      const keys = new Map()
      for (const node of chat.nodes.values()) {
        if (node.kind === 'tool-call') continue
        const data = node.data
        const message = data?.finalNode?.seq ?? data?.seq ?? node.anchorSeq
        const hit = bySeq.get(message)
        if (hit) keys.set(String(node.key), [hit])
      }
      return keys
    }

    function rangesIn(element, query, filePreview = false) {
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT)
      const parts = []
      let text = ''
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const parent = node.parentElement
        if (!node.nodeValue || parent?.closest('style,script,textarea,button,select,[hidden],[aria-hidden="true"],[data-turn-process-hidden]')) continue
        if (!filePreview && parent?.closest('[data-chat-node-key]') !== element) continue
        parts.push({ node, start: text.length })
        text += node.nodeValue
      }
      const ranges = []
      if (!text) return ranges
      // Match across inline markdown spans, preserving UTF-16 DOM offsets.
      const pattern = query.trim().split(/\s+/).map(term => term.replace(/[.*+?^\$\{\}()|[\]\\]/g, '\\$&')).join('\\s+')
      let i = 0
      for (const match of text.matchAll(new RegExp(pattern, 'giu'))) {
        const end = match.index + match[0].length
        while (parts[i + 1]?.start <= match.index) i++
        const range = document.createRange()
        range.setStart(parts[i].node, match.index - parts[i].start)
        while (parts[i + 1]?.start < end) i++
        range.setEnd(parts[i].node, end - parts[i].start)
        ranges.push(range)
        if (filePreview) break
      }
      return ranges
    }

    function matchScrollTop(scroller, range) {
      const rect = range.getBoundingClientRect()
      const view = scroller.getBoundingClientRect()
      const top = scroller.scrollTop + rect.top + rect.height / 2 - view.top - scroller.clientHeight / 2
      return Math.max(0, Math.min(scroller.scrollHeight - scroller.clientHeight, top))
    }

    function centerMatch(root, range) {
      // A single smooth scroll to the range avoids an instant jump to its
      // enclosing block followed by a second correction on tall messages.
      const behavior = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
      for (let p = root.parentElement; p; p = p.parentElement) {
        if (p.scrollHeight <= p.clientHeight || !/auto|scroll/.test(getComputedStyle(p).overflowY)) continue
        p.scrollTo({ top: matchScrollTop(p, range), behavior })
        return p
      }
      range.startContainer.parentElement.scrollIntoView({ block: 'center', inline: 'nearest', behavior })
    }

    // A native prepend or a late layout pass can move the viewport after
    // scrollTo. Wait for motion to settle, then correct at most once. Never
    // compete with the reader's own scrolling or a newer find request.
    function verifyLanding(f, scroller, range, active) {
      if (!scroller || !document.addEventListener) return
      const signal = f.controller.signal
      const inputs = ['wheel', 'touchstart', 'pointerdown', 'keydown']
      let timer, previousTop, previousTarget
      let checks = 0
      const stop = () => {
        clearTimeout(timer)
        signal.removeEventListener('abort', stop)
        for (const type of inputs) document.removeEventListener(type, stop, true)
      }
      const check = () => {
        if (!active() || mountedSession !== f.id || !mainFlow()) return stop()
        if (!scroller.isConnected || !range.startContainer.isConnected || !range.getClientRects().length) {
          stop()
          void locate(f, true)
          return
        }
        const top = scroller.scrollTop
        const target = matchScrollTop(scroller, range)
        const settled = Math.abs(previousTop - top) < 2 && Math.abs(previousTarget - target) < 2
        if (settled && Math.abs(top - target) > Math.min(48, scroller.clientHeight / 8)) {
          stop()
          scroller.scrollTo({ top: target, behavior: 'instant' })
          return
        }
        if (++checks >= 8) return stop()
        previousTop = top
        previousTarget = target
        timer = setTimeout(check, 140)
      }
      signal.addEventListener('abort', stop, { once: true })
      for (const type of inputs) document.addEventListener(type, stop, { capture: true, passive: true })
      timer = setTimeout(check, 220)
    }

    async function locate(f, retry = false) {
      const request = ++f.request
      if (request > 1) {
        f.controller.abort()
        f.controller = new AbortController()
      }
      const controller = f.controller
      const deadline = Date.now() + LOCATE_MS
      const active = () => finder === f && request === f.request
      if (!retry) paintFind()
      if (!f.total) return syncFindBar(f, f.t.findNone)
      const row = f.rows.findLast(r => r.start <= f.index)
      const occurrence = f.index - row.start
      const needle = row.needle ?? f.query
      if (!retry) syncFindBar(f, f.t.findLoading)
      try {
        const sessions = serviceOf(f.ctx, 'sessions')
        const conversation = serviceOf(f.ctx, 'uiConversation')
        let binding
        for (let i = 0; i < 40 && active() && Date.now() < deadline; i++) {
          const candidate = sessions?.binding?.(f.id)
          const state = candidate?.session?.getSnapshot()
          if (state?.openState === 'error') break
          if (state?.openState === 'open' && mountedSession === f.id) {
            binding = candidate
            break
          }
          await wait(60)
        }
        if (!active()) return
        const before = binding?.eventSource?.getSnapshot()?.entries?.[0]?.event?.seq
        if (binding && await ensureLoaded(binding, row.seq, active, deadline, controller.signal) && active()) {
          const target = conversation.binding(binding).target('chat')
          // Publication, layout and the native scroll restoration run separately.
          for (let pass = 0; pass < 9 && active() && Date.now() < deadline; pass++) {
            const delay = pass ? 90 : (before > row.seq || request === 1) ? 120 : 0
            if (delay) await wait(Math.min(delay, Math.max(0, deadline - Date.now())))
            if (!active()) return
            if (mountedSession !== f.id || Date.now() >= deadline) break
            const chat = target.getSnapshot()
            const root = mainFlow()
            if (!root || !chat) continue
            const keys = targetsFor(chat, f.rows)
            if (!keys.size) continue
            const ownsTarget = el => keys.get(el.dataset.chatNodeKey).includes(row)
            const mounted = [...root.querySelectorAll('[data-chat-node-key]')].filter(el => keys.has(el.dataset.chatNodeKey))
            const elements = mounted.filter(el =>
              !el.closest('[hidden],[data-turn-process-hidden],[data-chat-group-part="reasoning"]')
                && !el.closest('[data-step-process-body]')?.parentElement?.querySelector('button[data-process-activity][aria-expanded="false"]'))
            const targets = elements.filter(ownsTarget)
            // A folded target is known to be unavailable. A missing node
            // may still be publishing after a prepend, so give it time.
            if (!targets.length && mounted.some(ownsTarget)) break
            const ranges = targets.flatMap(el => rangesIn(el, needle))
            if (ranges.length && ranges.length !== row.count) {
              if (pass < 2) continue
              break
            }
            const current = ranges[occurrence]
            if (!current) continue
            if (!current.startContainer.isConnected || !current.getClientRects().length) continue
            // Secondary highlights are optional. Never cap the count or
            // navigation when a very long conversation is already mounted.
            const painted = ranges.slice(0, 4000)
            for (const el of elements) {
              if (painted.length >= 4000) break
              if (ownsTarget(el)) continue
              const [other] = keys.get(el.dataset.chatNodeKey)
              painted.push(...rangesIn(el, other.needle ?? f.query).slice(0, 4000 - painted.length))
            }
            paintFind(painted, current)
            const scroller = centerMatch(root, current)
            if (!retry) verifyLanding(f, scroller, current, active)
            syncFindBar(f)
            return
          }
        }
      } catch { /* Missing renderer or soft load failure: show source. */ }
      if (!active()) return
      const timeout = setTimeout(() => controller.abort(), EXCERPT_MS)
      try {
        const { excerpt } = await readFind(f, 'session-excerpt', { seq: row.seq, occurrence })
        if (active()) syncFindBar(f, excerpt ? f.t.findExcerpt : f.t.findError, excerpt)
      } catch {
        if (active()) syncFindBar(f, f.t.findError)
      } finally {
        clearTimeout(timeout)
      }
    }



    // ---------- rendering ----------

    const STYLE = `
/* DSH supplies the neutral surfaces. Blue denotes actions and selection,
   amber marks literal text, and teal identifies read-only tool records. */
.dgs-page, .dgs-find {
  --ink: var(--dsw-alias-label-primary, #192237);
  --paper: var(--dsw-alias-bg-layer-1, #fff);
  --base: var(--dsw-alias-bg-base, #fff);
  --muted: color-mix(in srgb, var(--ink) 70%, var(--paper));
  --line: var(--dsw-alias-border-l3, color-mix(in srgb, var(--ink) 12%, var(--paper)));
  --edge: var(--dsw-alias-border-l4, color-mix(in srgb, var(--ink) 19%, var(--paper)));
  --soft: color-mix(in srgb, var(--ink) 4%, var(--paper));
  --hover: color-mix(in srgb, var(--ink) 7%, var(--paper));
  --blue: #2357c5;
  --teal: #087267;
  --danger: #b52e42;
  --selected: color-mix(in srgb, var(--blue) 9%, var(--paper));
  --selected-edge: color-mix(in srgb, var(--blue) 35%, var(--paper));
  --focus: color-mix(in srgb, var(--blue) 17%, transparent);
  --floating: 0 2px 6px #101c3310, 0 12px 32px #101c331a;
  color: var(--ink); font-size: 14px; line-height: 1.5;
}
body[data-ds-dark-theme] :is(.dgs-page,.dgs-find) {
  --blue: #9ebeff; --teal: #72d6bc; --danger: #ff9aab;
  --selected: color-mix(in srgb, #679cff 18%, var(--paper));
  --floating: 0 8px 26px #0006; color-scheme: dark;
}
:is(.dgs-page,.dgs-find), :is(.dgs-page,.dgs-find) * { box-sizing: border-box; }
.dgs-page, .dgs-find, .dgs-excerpt .dgs-find-note { -webkit-user-select: none; user-select: none; }
:is(.dgs-page,.dgs-find) :is(input, textarea, .dgs-copyable, .dgs-kv, .dgs-excerpt, [role=alert]),
.dgs-detail > .dgs-row-sub, .dgs-archive-row :is(.dgs-match-text,.dgs-neighbor),
.dgs-subagents .dgs-manage-text, .dgs-notice > span, .dgs-manager span.dgs-danger[role=status] {
  -webkit-user-select: text; user-select: text;
}
:is(.dgs-page,.dgs-find) :where(button,select,a.dgs-btn) {
  appearance: none; font: inherit; font-weight: 500; font-size: 13px; line-height: 20px;
  border: 0.5px solid transparent; border-radius: var(--dsw-radius-md, 12px); padding: 0; color: inherit;
  background: transparent; cursor: pointer; min-width: 0;
  transition: background-color .14s, color .14s, border-color .14s, box-shadow .14s;
}
:is(.dgs-page,.dgs-find) :where(button,select,a.dgs-btn):focus-visible {
  outline: 2px solid var(--blue); outline-offset: 2px;
}
:is(.dgs-page,.dgs-find) button:disabled { opacity: .4; cursor: default; box-shadow: none; }
:is(.dgs-page,.dgs-find) :is(button:enabled,a.dgs-btn):active { background-color: var(--hover); }
:is(.dgs-page,.dgs-find) svg { flex: none; }
.dgs-btn, .dgs-filter, .dgs-seg-btn, .dgs-icon-btn, .dgs-link, .dgs-cal-nav, .dgs-chip-x {
  display: inline-flex; align-items: center; justify-content: center; gap: 4px; white-space: nowrap;
}
.dgs-btn, .dgs-filter, .dgs-pages select {
  height: 32px; padding: 0 12px; border-color: var(--line);
  background: var(--paper);
}
.dgs-btn:enabled:hover, a.dgs-btn:hover, .dgs-filter:hover, .dgs-pages select:hover {
  background: var(--soft);
}
.dgs-btn-sm, .dgs-filter, .dgs-pages select { height: 28px; font-size: 12px; padding: 0 10px; border-radius: var(--dsw-radius-sm, 8px); }
.dgs-btn.dgs-primary, .dgs-cal-cell[data-edge=true] {
  background: #285cd1; color: white; border-color: #2354c3; font-weight: 500;
}
.dgs-btn.dgs-primary:enabled:hover, .dgs-cal-cell[data-edge=true]:hover { background: #214eb7; border-color: #1e48a8; }
.dgs-page button.dgs-cal-cell[data-edge=true]:active, .dgs-page button.dgs-primary:enabled:active { background: #1d419b; }
.dgs-icon-btn, .dgs-cal-nav { flex: none; width: 28px; height: 28px; border-radius: var(--dsw-radius-sm, 8px); color: var(--muted); }
.dgs-icon-btn:enabled:hover, .dgs-cal-nav:hover, .dgs-chip-x:hover { background: var(--hover); color: var(--ink); }
.dgs-link { padding: 0 8px; min-height: 28px; color: var(--blue); font-size: 12px; border-radius: var(--dsw-radius-sm, 8px); }
.dgs-link:hover { background: var(--selected); }
.dgs-link.dgs-return {
  --return-theme: var(--dsw-alias-state-business-primary, #4176e6);
  align-self: flex-start; margin-top: 2px;
  flex: none; height: 28px; min-height: 28px; padding: 0 10px 0 5px; gap: 2px;
  margin-right: 6px; border: 0.5px solid color-mix(in srgb, var(--return-theme) 30%, var(--paper));
  border-radius: var(--dsw-radius-sm, 8px);
  background: color-mix(in srgb, var(--return-theme) 7%, var(--paper));
  color: var(--return-theme); font-size: 12px; line-height: 18px; font-weight: 500;
}
.dgs-link.dgs-return:hover {
  background: color-mix(in srgb, var(--return-theme) 13%, var(--paper));
  border-color: color-mix(in srgb, var(--return-theme) 45%, var(--paper));
}
.dgs-clear-history { color: var(--muted); }
.dgs-clear-history:hover, .dgs-chip-x:hover, .dgs-clear-btn:enabled:hover { color: var(--danger); background: color-mix(in srgb, var(--danger) 9%, transparent); }

/* Page, tabs and query */
.dgs-page { height: 100%; min-height: 70vh; display: flex; flex-direction: column; background: var(--base); container-type: inline-size; }
.dgs-page-inner { width: 100%; max-width: calc(960px + 2 * clamp(24px, 4vw, 48px)); margin: 0 auto; padding: 28px clamp(24px, 4vw, 48px) 0; display: flex; flex-direction: column; min-height: 0; flex: 1; }
.dgs-status, .dgs-footer, .dgs-section-head, .dgs-notice, .dgs-cal-head {
  display: flex; align-items: center; justify-content: space-between; gap: 12px; flex: none;
}
.dgs-page-head { flex: none; margin-bottom: 12px; padding-right: 3px; display: flex; align-items: center; justify-content: space-between; }
.dgs-page-head .dgs-github {
  flex: none; width: 28px; padding: 0; margin: 0 auto 0 8px; text-decoration: none;
  color: var(--ink); border: 0; background: transparent;
}
.dgs-page-head .dgs-github:hover { background: var(--soft); }
.dgs-manager { width: min(680px, 94vw); max-height: 88vh; padding: 0; border: none; border-radius: 16px; background: transparent; box-shadow: 0 16px 50px #0003; margin: auto; }
.dgs-manager::backdrop { background: #10182655; }
.dgs-manager.dgs-quick { position: fixed; inset: auto; margin: 0; width: min(288px, calc(100vw - 20px)); max-width: none; max-height: calc(100vh - 20px); border-radius: 12px; pointer-events: auto; }
.dgs-quick::backdrop { background: transparent; }
.dgs-quick .dgs-page { height: auto; min-height: 0; padding: 14px 16px; gap: 8px; background: var(--paper); border: 1px solid var(--line); border-radius: inherit; overflow-wrap: anywhere; }
.dgs-quick-title { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.dgs-quick-note { font-size: 13px; line-height: 1.5; color: var(--muted); }
.dgs-quick .dgs-manage-actions { margin-top: 6px; }
.dgs-quick button.dgs-btn.dgs-danger { background: #bc3442; color: white; }
.dgs-quick button.dgs-btn.dgs-danger:enabled:hover { background: #a62835; }
.dgs-page.dgs-manage-content { height: auto; min-height: 0; max-height: 88vh; padding: 20px; gap: 12px; background: var(--paper); }
.dgs-manager .dgs-search { margin: 0; }
.dgs-manager .dgs-status { flex: none; color: var(--ink); }
.dgs-manager .dgs-status .dgs-page-title { flex: 1; min-width: 0; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.dgs-manager .dgs-btn[aria-pressed=true] { background: var(--selected); border-color: var(--selected-edge); color: var(--blue); }
.dgs-manage-bar, .dgs-manage-row { display: flex; gap: 8px; align-items: center; }
.dgs-manage-bar { flex-wrap: wrap; font-size: 13px; }
.dgs-manage-bar .dgs-row-sub { margin-left: auto; }
.dgs-blank-switch {
  display: inline-flex; flex: none; align-items: center; gap: 8px; margin-left: auto; min-height: 28px;
  padding: 0 3px 0 10px; white-space: nowrap; color: var(--muted); font-weight: 400;
}
.dgs-blank-switch:enabled:hover, .dgs-blank-switch[aria-checked=true] { color: var(--ink); }
.dgs-switch-track rect { fill: color-mix(in srgb, var(--ink) 35%, var(--paper)); transition: fill .15s; }
.dgs-switch-track circle { fill: white; filter: drop-shadow(0 1px 1px #0002); transition: transform .15s; }
.dgs-blank-switch[aria-checked=true] .dgs-switch-track rect { fill: var(--dsw-alias-state-business-primary, #4176e6); }
.dgs-blank-switch[aria-checked=true] .dgs-switch-track circle { transform: translateX(16px); }
@media (prefers-reduced-motion: reduce) {
  .dgs-switch-track rect, .dgs-switch-track circle { transition: none; }
}
.dgs-manage-list { overflow: auto; overscroll-behavior: contain; min-height: 0; }
.dgs-workspace + .dgs-workspace { margin-top: 10px; }
.dgs-workspace-head { position: sticky; top: 0; z-index: 1; padding: 0 8px; gap: 9px; display: flex; align-items: center; border-radius: 9px; background: color-mix(in srgb, var(--ink) 5%, var(--paper)); }
.dgs-workspace-head button { display: flex; align-items: center; gap: 7px; flex: 1; text-align: left; padding: 8px 0; }
.dgs-workspace-head button:hover { color: var(--blue); }
.dgs-workspace-head button[aria-expanded=false] > svg:first-child { transform: rotate(-90deg); }
.dgs-workspace-head .dgs-row-sub { flex: none; margin-left: auto; }
.dgs-workspace .dgs-manage-row { padding-left: 23px; }
.dgs-workspace > .dgs-link { margin: 4px 0 0 19px; }
.dgs-manage-line { display: flex; align-items: center; border-bottom: .5px solid var(--line); }
.dgs-manage-row { flex: 1; min-width: 0; padding: 9px 6px; }
.dgs-subagents { margin-left: 30px; border-left: 1px solid var(--line); }
.dgs-subagents .dgs-manage-row { padding-block: 6px; font-size: 12px; color: var(--muted); }
.dgs-manager .dgs-subagent-toggle {
  flex: none; display: inline-flex; align-items: center; gap: 5px; margin-right: 6px; padding: 3px 8px;
  font-size: 12px; color: var(--muted); background: var(--soft); border-radius: var(--dsw-radius-sm, 8px);
}
.dgs-subagent-toggle:hover { color: var(--blue); background: var(--selected); }
.dgs-subagent-toggle[aria-expanded=false] svg { transform: rotate(-90deg); }
.dgs-manager input[type=checkbox] { appearance: auto; accent-color: var(--blue); width: 15px; height: 15px; flex: none; margin: 0; }
.dgs-manage-row:has(input) { cursor: pointer; }
.dgs-manage-line:has(input):hover { background: var(--soft); }
.dgs-manage-line:has(input:checked) { background: var(--selected); }
.dgs-manage-line:has(input:checked) .dgs-subagent-toggle {
  color: var(--blue); background: color-mix(in srgb, var(--blue) 8%, transparent);
}
.dgs-manage-line:has(input:checked) .dgs-subagent-toggle:hover {
  background: color-mix(in srgb, var(--blue) 15%, transparent);
}
.dgs-manage-text { display: grid; min-width: 0; flex: 1; overflow-wrap: anywhere; }
.dgs-manage-text strong { font-weight: 500; }
.dgs-manage-row:has(input) strong { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dgs-manage-actions { justify-content: flex-end; }
.dgs-manager .dgs-danger { color: var(--danger); }
.dgs-manager button.dgs-danger { border-color: color-mix(in srgb, var(--danger) 35%, var(--paper)); }
.dgs-manager button.dgs-danger:enabled:hover { background: color-mix(in srgb, var(--danger) 9%, var(--paper)); }
.dgs-page-nav { flex: none; min-height: 32px; display: flex; align-items: center; gap: 12px; margin-bottom: 8px; }
.dgs-page-nav .dgs-detail-head { min-width: 0; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.dgs-page-title { font-size: 20px; line-height: 28px; font-weight: 500; letter-spacing: normal; margin: 0; }
.dgs-seg { display: flex; gap: 4px; padding: 4px; margin-bottom: 14px; border-radius: var(--dsw-radius-lg, 16px); background: var(--soft); border: 0; flex: none; }
.dgs-seg-btn { flex: 1 1 0; height: 34px; min-height: 0; gap: 7px; font-size: 14px; color: var(--muted); }
.dgs-seg-btn:hover { background: transparent; color: var(--ink); }
.dgs-seg-btn[data-active=true] { background: var(--paper); color: var(--blue); border-color: var(--selected-edge); box-shadow: none; font-weight: 500; }
.dgs-seg-count, .dgs-card-count, .dgs-find-count {
  padding: 1px 8px; background: var(--hover); color: var(--muted); font-size: 11px; line-height: 17px;
  font-variant-numeric: tabular-nums; border-radius: 999px; white-space: nowrap; font-weight: 500;
}
.dgs-seg-btn[data-active=true] .dgs-seg-count, .dgs-find-count { color: var(--blue); background: var(--selected); }
.dgs-search { display: flex; align-items: center; gap: 8px; height: 36px; margin-bottom: 16px; padding: 0 4px 0 10px; border: 0.5px solid var(--line); background: var(--paper); border-radius: var(--dsw-radius-md, 12px); flex: none; transition: border-color .15s; }
.dgs-search > svg { color: var(--muted); }
.dgs-search:focus-within > svg { color: var(--blue); }
.dgs-search:focus-within, .dgs-find-input:focus { border-color: var(--blue); box-shadow: none; }
.dgs-input, .dgs-find-input { flex: 1; min-width: 0; border: 0; outline: none; background: transparent; color: var(--ink); font: inherit; caret-color: var(--blue); }
.dgs-input::placeholder { color: var(--muted); }
.dgs-status, .dgs-footer, .dgs-section-head { color: var(--muted); font-size: 12px; }
.dgs-status { flex: 1; min-width: 0; flex-wrap: wrap; gap: 3px 10px; }
.dgs-status-right { font-variant-numeric: tabular-nums; }
.dgs-footer { padding: 10px 0; border-top: 0.5px solid var(--line); font-size: 12px; }
.dgs-body { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; padding: 4px 0 20px; }
.dgs-notice { padding: 8px 12px; font-size: 12px; border-radius: var(--dsw-radius-md, 12px); background: var(--soft); color: var(--ink); }
.dgs-state { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 48px 20px; text-align: center; font-size: 13px; color: var(--muted); }
.dgs-state > svg { color: var(--blue); background: var(--selected); padding: 10px; width: 44px; height: 44px; border-radius: var(--dsw-radius-md, 12px); margin-bottom: 4px; }
.dgs-state strong { color: var(--ink); font-size: 14px; font-weight: 500; }
.dgs-history, .dgs-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.dgs-history { gap: 6px; padding: 2px 0 12px; }
.dgs-section-head { padding: 4px 0 8px; font-weight: 500; }
.dgs-chip { display: inline-flex; max-width: 100%; align-items: center; border: 0.5px solid var(--line); border-radius: var(--dsw-radius-sm, 8px); background: var(--soft); padding-right: 1px; }
.dgs-chip:hover { background: var(--selected); border-color: var(--selected-edge); }
.dgs-chip .dgs-chip-text { max-width: 200px; padding: 2px 4px 2px 8px; border: 0; border-radius: var(--dsw-radius-sm, 8px); font-size: 12px; line-height: 18px; font-weight: 400; }
.dgs-chip-x { position: relative; width: 20px; height: 20px; color: var(--muted); flex: none; border-radius: var(--dsw-radius-xs, 4px); }
.dgs-chip-x::after { content: ''; position: absolute; inset: -3px -3px -3px -1px; }
.dgs-chip-text, .dgs-row-title-text, .dgs-row-sub, .dgs-filter-text, .dgs-menu-item-text,
.dgs-find-query, .dgs-find-note, .dgs-tool-name { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

/* Results and detail */
.dgs-card { --accent: var(--blue); border: 0.5px solid var(--line); background: var(--paper); border-radius: var(--dsw-radius-lg, 16px); overflow: hidden; margin: 0 0 16px; }
.dgs-card[data-kind=files] { --accent: #d78a22; }
.dgs-card[data-kind=resources] { --accent: #9061df; }
.dgs-card[data-kind=settings] { --accent: var(--teal); }
.dgs-card-head {
  display: flex; align-items: center; gap: 8px; padding: 0 16px; min-height: 44px;
  font-size: 13px; font-weight: 500; color: var(--ink);
  background: color-mix(in srgb, var(--accent) 4%, var(--paper));
  border-bottom: 0.5px solid var(--line);
}
.dgs-card-head > svg { width: 16px; height: 16px; color: var(--accent); }
.dgs-card-count, .dgs-card-head .dgs-link { margin-left: auto; }
.dgs-load-more { display: flex; margin: 14px auto; }
.dgs-row { display: flex; flex-direction: column; gap: 4px; padding: 12px 16px; cursor: pointer; transition: background-color .14s; }
.dgs-row + .dgs-row { border-top: 0.5px solid var(--line); }
.dgs-row:hover, .dgs-related-row:hover { background: var(--soft); }
.dgs-row[data-active=true] { background: color-mix(in srgb, var(--accent) 8%, var(--paper)); box-shadow: inset 3px 0 var(--accent); }
.dgs-row-title, .dgs-row-meta { display: flex; align-items: center; gap: 8px; }
.dgs-row-title { font-weight: 500; font-size: 14px; line-height: 23px; }
.dgs-file-path { overflow-wrap: anywhere; white-space: pre-wrap; user-select: text; }
.dgs-row-meta, .dgs-row-sub, .dgs-file-path { font-size: 13px; line-height: 21px; color: var(--muted); font-variant-numeric: tabular-nums; }
.dgs-row-meta { flex-wrap: wrap; gap: 4px 8px; overflow-wrap: anywhere; }
.dgs-snippet { font-size: 13px; color: color-mix(in srgb, var(--ink) 83%, var(--paper)); overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; line-height: 22px; overflow-wrap: anywhere; }
.dgs-badge, .dgs-tool-kind, .dgs-readonly { flex: none; font-size: 11px; line-height: 17px; font-weight: 500; padding: 1px 8px; border-radius: 999px; color: var(--muted); background: var(--hover); white-space: nowrap; }
.dgs-badge-kind { background: color-mix(in srgb, var(--accent) 10%, var(--paper)); color: color-mix(in srgb, var(--accent) 45%, var(--ink)); }
.dgs-badge-archived { background: #eaa03622; color: #885000; }
body[data-ds-dark-theme] .dgs-badge-archived { color: #ffca7c; }
.dgs-hit { background: #ffbd364d; color: var(--ink); border-radius: var(--dsw-radius-xs, 4px); padding: 0 1px; font-weight: 600; }
.dgs-counts { flex: none; max-width: 100%; margin-left: auto; display: inline-flex; gap: 5px; align-items: center; color: var(--blue); font-weight: 500; }
.dgs-detail { padding: 8px 0 20px; display: flex; flex-direction: column; gap: 16px; overflow-wrap: anywhere; min-width: 0; }
.dgs-detail-head { font-size: 16px; font-weight: 500; line-height: 1.5; margin: 0; overflow-wrap: anywhere; }
.dgs-related { display: flex; flex-direction: column; gap: 8px; }
.dgs-related-row { display: flex; align-items: center; gap: 8px; border: 0.5px solid var(--line); border-radius: var(--dsw-radius-md, 12px); padding: 9px 12px; text-align: left; }
.dgs-related-row .dgs-row-sub { margin-left: auto; flex: none; }
.dgs-match-list { gap: 0; padding-top: 0; }
.dgs-match-head { position: sticky; top: -4px; z-index: 1; background: var(--base); border-bottom: 0.5px solid var(--line); padding: 4px 0 12px; }
.dgs-scope-count { font-size: 13px; font-weight: 500; font-variant-numeric: tabular-nums; }
.dgs-pages { margin-left: auto; display: flex; align-items: center; gap: 5px; }
.dgs-pages select { appearance: auto; font-size: 12px; font-variant-numeric: tabular-nums; }
.dgs-pages .dgs-icon-btn { border-color: var(--line); }
.dgs-match-item { padding: 6px 0; border-bottom: 0.5px solid var(--line); }
.dgs-match-row { text-align: left; width: 100%; display: grid; grid-template-columns: minmax(0,1fr); gap: 6px; padding: 12px; scroll-margin-top: 130px; font-weight: 400; }
button.dgs-match-row:hover, button.dgs-match-row:focus-visible { background: var(--selected); }
.dgs-match-index { font-weight: 600; min-width: 32px; font-variant-numeric: tabular-nums; }
.dgs-match-row strong { color: var(--ink); }
.dgs-match-row[data-role=user] strong, .dgs-match-action { color: var(--blue); }
.dgs-page-jump { flex: none; font-size: 13px; white-space: nowrap; }
.dgs-match-action { display: inline-flex; align-items: center; gap: 3px; font-weight: 500; margin-left: auto; }
.dgs-match-text, .dgs-neighbor { overflow-wrap: anywhere; font-size: 13.5px; line-height: 1.7; }
.dgs-neighbor { color: var(--muted); font-size: 12.5px; }
.dgs-archive-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-left: auto; }
.dgs-archive-actions .dgs-btn { font-size: 12px; }
.dgs-archive-actions .dgs-btn:enabled:hover { color: var(--blue); border-color: var(--selected-edge); background: var(--selected); }
.dgs-archive-actions .dgs-link { padding-inline: 5px; }
.dgs-archive-row .dgs-match-text { cursor: text; }
.dgs-tool-preview { margin-top: 12px; padding: 14px 16px; border: 0.5px solid var(--line); border-radius: var(--dsw-radius-lg, 16px); background: var(--soft); }
.dgs-tool-kind, .dgs-readonly { color: var(--teal); background: color-mix(in srgb, var(--teal) 10%, var(--paper)); }
.dgs-tool-name { color: var(--ink); max-width: 50%; }
.dgs-tool-time { margin-left: auto; }
.dgs-pre, .dgs-tool-text { margin: 0; font: 12.5px/1.7 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; white-space: pre-wrap; overflow-wrap: anywhere; user-select: text; -webkit-user-select: text; }
.dgs-tool-text { margin-top: 10px; color: var(--ink); cursor: text; }
.dgs-pre { padding: 12px 14px; border: 0.5px solid var(--line); border-radius: var(--dsw-radius-md, 12px); background: var(--soft); max-height: 46vh; overflow: auto; }
.dgs-kv { display: grid; grid-template-columns: minmax(105px, 30%) minmax(0,1fr); gap: 6px 12px; padding: 12px 14px; border-radius: var(--dsw-radius-md, 12px); background: var(--soft); font-size: 12.5px; margin: 0; }
.dgs-kv dt { color: var(--muted); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }
.dgs-kv dd { margin: 0; overflow-wrap: anywhere; }
.dgs-progress { height: 3px; background: var(--line); border-radius: 999px; overflow: hidden; width: 120px; }
.dgs-progress > div { height: 100%; background: var(--blue); transition: width .3s ease; }


/* Filters and date picker */
.dgs-page-nav:has(.dgs-filters) { position: relative; }
.dgs-page-nav:has(.dgs-filters) .dgs-status { justify-content: flex-start; flex-basis: 230px; }
.dgs-filters { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 8px; margin-left: auto; min-width: 0; }
.dgs-filter-wrap { position: relative; display: inline-flex; min-width: 0; max-width: 100%; }
.dgs-filter { max-width: 220px; color: var(--muted); }
.dgs-filter[data-active=true], .dgs-filter[data-open=true], .dgs-match-head .dgs-btn[aria-pressed=true] {
  color: var(--blue); background: var(--selected); border-color: var(--selected-edge); font-weight: 500;
}
.dgs-filter[data-open=true] { border-color: var(--blue); box-shadow: none; }
.dgs-filter-menu, .dgs-find, .dgs-excerpt {
  background: var(--paper); border: 0.5px solid var(--edge); border-radius: var(--dsw-radius-lg, 16px); box-shadow: var(--floating);
}
.dgs-filter-menu { position: absolute; top: calc(100% + 6px); left: 0; z-index: 6; min-width: 190px; max-width: 320px; max-height: 46vh; overflow: auto; overscroll-behavior: contain; padding: 6px; }
.dgs-filter-wrap:not(:first-child) .dgs-filter-menu { left: auto; right: 0; }
.dgs-filter-menu-wide { min-width: 344px; max-width: 100%; }
.dgs-menu-label { padding: 8px 10px 4px; font-size: 12px; font-weight: 500; color: var(--muted); }
.dgs-menu-item { display: flex; align-items: center; justify-content: space-between; gap: 10px; width: 100%; text-align: left; padding: 7px 10px; font-size: 13px; border-radius: var(--dsw-radius-sm, 8px); }
.dgs-menu-item:hover, button.dgs-cal-cell:hover, .dgs-related-row:hover { background: var(--hover); }
.dgs-menu-item[data-active=true] { color: var(--blue); background: var(--selected); font-weight: 500; }
.dgs-menu-check { flex: none; }
.dgs-menu-sep { height: 0.5px; margin: 6px 4px; background: var(--line); }
.dgs-time-menu { display: flex; gap: 8px; }
.dgs-time-presets { display: flex; flex-direction: column; width: 104px; flex: none; }
.dgs-cal { width: 216px; flex: none; }
.dgs-cal-head { padding: 2px 0 6px; }
.dgs-cal-title { font-size: 13px; font-weight: 500; }
.dgs-cal-week, .dgs-cal-grid { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; }
.dgs-cal-week { padding-bottom: 4px; font-size: 11px; color: var(--muted); text-align: center; }
.dgs-cal-cell { height: 28px; font-size: 12px; border-radius: var(--dsw-radius-sm, 8px); font-variant-numeric: tabular-nums; }
.dgs-cal-cell[data-range=true]:not([data-edge=true]) { color: var(--blue); background: var(--selected); border-radius: var(--dsw-radius-xs, 4px); }
.dgs-cal-cell[data-pending=true] { border-color: var(--blue); }

/* In-session search */
.dgs-find { position: fixed; z-index: 80; pointer-events: auto; display: flex; align-items: center; gap: 4px; padding: 6px 8px; width: max-content; max-width: min(520px, calc(100vw - 32px)); font-size: 12.5px; }
.dgs-find > .dgs-icon-btn:first-child { color: var(--blue); }
.dgs-find > .dgs-icon-btn:first-child:enabled:hover { background: var(--selected); }
.dgs-find-input { flex: 1 1 auto; width: min(215px, 30vw); min-width: 44px; height: 28px; padding: 0 8px; border: 0.5px solid var(--line); border-radius: var(--dsw-radius-sm, 8px); font-size: 13px; }
.dgs-find-query { font-weight: 500; max-width: 200px; }
.dgs-find-count { margin: 0 3px; }
.dgs-find-note { color: var(--muted); font-size: 12px; max-width: 220px; }
.dgs-excerpt { position: absolute; top: calc(100% + 6px); right: 0; width: min(390px, 70vw); overflow-wrap: anywhere; padding: 12px; line-height: 1.6; }
.dgs-excerpt .dgs-find-note { white-space: normal; max-width: none; }
::highlight(dgs-find) { background-color: rgba(255, 196, 0, 0.42); }
::highlight(dgs-find-current) { background-color: #ffb020; color: #14161a; }

@container (max-width: 900px) {
  .dgs-page-nav:has(.dgs-filters) { flex-wrap: wrap; row-gap: 4px; }
  .dgs-page-nav:has(.dgs-filters) .dgs-status { order: 1; flex-basis: 100%; justify-content: space-between; }
  /* Keep the back button's space clear even immediately after clearing a search. */
  .dgs-filters { max-width: calc(100% - 88px); }
}
@container (max-width: 760px) {
  .dgs-page-inner { padding: 20px 20px 0; }
  .dgs-seg { overflow-x: auto; scrollbar-width: none; }
  .dgs-seg-btn { flex: 1 0 auto; padding: 0 12px; }
  .dgs-filter-wrap { position: static; }
  .dgs-filter-menu { left: auto; right: 0; max-width: 100%; }
  .dgs-page-head { margin-bottom: 12px; }
  .dgs-footer, .dgs-notice { flex-wrap: wrap; gap: 4px; }
}
@container (max-width: 600px) {
  .dgs-filters { gap: 6px; }
  .dgs-filter-wrap { max-width: calc(50% - 3px); }
}
@container (max-width: 490px) {
  .dgs-row-title, .dgs-related-row { flex-wrap: wrap; }
  .dgs-row-title-text { max-width: 100%; }
  .dgs-pages { margin-left: 0; }
  .dgs-tool-preview, .dgs-match-row { padding: 10px; }
  .dgs-kv { grid-template-columns: 1fr; }
  .dgs-kv dd { margin-bottom: 5px; }
}
@container (max-width: 385px) {
  .dgs-page-head .dgs-github { margin-left: 6px; }
  .dgs-subagents { margin-left: 14px; }
  .dgs-filter-menu-wide { min-width: min(236px, 100%); }
  .dgs-time-menu { flex-direction: column; }
  .dgs-time-presets { width: 100%; display: grid; grid-template-columns: repeat(2, 1fr); }
  .dgs-cal { max-width: 100%; }
}
@media (prefers-reduced-motion: reduce) {
  :is(.dgs-page,.dgs-find) * { transition: none; }
}

`

    function SearchIcon({ size = 16, width = 2 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
        h('circle', { cx: 11, cy: 11, r: 7, stroke: 'currentColor', strokeWidth: width }),
        h('path', { d: 'M16.2 16.2 21 21', stroke: 'currentColor', strokeWidth: width, strokeLinecap: 'round' }))
    }

    function GitHubIcon() {
      return h('svg', { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'currentColor', 'aria-hidden': true },
        h('path', { d: 'M12 .5a11.8 11.8 0 0 0-3.73 23c.59.11.8-.26.8-.57v-2.2c-3.29.72-3.98-1.39-3.98-1.39-.54-1.36-1.31-1.72-1.31-1.72-1.07-.74.08-.72.08-.72 1.18.08 1.81 1.21 1.81 1.21 1.05 1.81 2.77 1.29 3.45.99.11-.76.41-1.29.75-1.58-2.62-.3-5.38-1.31-5.38-5.83 0-1.29.46-2.34 1.21-3.17-.12-.3-.52-1.5.12-3.12 0 0 .99-.32 3.25 1.21a11.3 11.3 0 0 1 5.92 0C17.25 5.08 18.24 5.4 18.24 5.4c.64 1.62.24 2.82.12 3.12.76.83 1.21 1.88 1.21 3.17 0 4.53-2.76 5.53-5.39 5.82.42.37.8 1.09.8 2.2v3.22c0 .31.21.68.81.57A11.8 11.8 0 0 0 12 .5Z' }))
    }

    function CloseIcon({ size = 14 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M5 5 19 19M19 5 5 19', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' }))
    }

    function Chevron({ next = false }) {
      return h('svg', { width: 15, height: 15, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
        h('path', { d: next ? 'M9 5l7 7-7 7' : 'M15 5l-7 7 7 7', stroke: 'currentColor',
          strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }))
    }

    function CaretIcon({ up = false, size = 14 }) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
        h('path', { d: up ? 'M6 14 12 8l6 6' : 'M6 10l6 6 6-6', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }))
    }

    function Highlight({ text, ranges }) {
      if (!ranges || ranges.length === 0) return h(React.Fragment, null, text)
      const parts = []
      let at = 0
      for (let index = 0; index < ranges.length; index += 1) {
        const [start, end] = ranges[index]
        if (end <= at) continue
        if (start > at) parts.push(text.slice(at, start))
        parts.push(h('mark', { key: `hit-${index}`, className: 'dgs-hit' }, text.slice(Math.max(at, start), end)))
        at = end
      }
      if (at < text.length) parts.push(text.slice(at))
      return h(React.Fragment, null, parts)
    }

    // Display the original spelling. Compare Windows drive, UNC and extended
    // paths consistently across the host, the result list and the editor.
    function fileKey(path) {
      if (!/^(?:[a-z]:[\\/]|[\\/]{2})/i.test(path)) return path
      const normalized = path.replace(/\\/g, '/').toLowerCase()
        .replace(/^\/\/\?\/unc\//, '//').replace(/^\/\/\?\//, '')
      const parts = []
      for (const part of normalized.split('/')) {
        if (!part || part === '.') continue
        if (part === '..') parts.pop()
        else parts.push(part)
      }
      return (normalized.startsWith('//') ? '//' : '') + parts.join('/')
    }

    // Older host snapshots can still include the same file more than once.
    function uniqueFiles(rows) {
      const byPath = new Map()
      for (const row of rows) {
        if (!row?.path) continue
        const key = fileKey(row.path)
        const previous = byPath.get(key)
        if (!previous || (previous.matchIn === 'path' && row.matchIn === 'content')) byPath.set(key, row)
      }
      return [...byPath.values()]
    }

    function groupItems(payload, tab, narrowed, files = uniqueFiles(payload?.files ?? [])) {
      const groups = []
      const sessions = payload?.sessions ?? []
      const resources = payload?.resources ?? []
      const settings = payload?.settings ?? []
      const settingsItems = settings
      if ((tab === 'all' || tab === 'sessions') && sessions.length > 0) {
        if (tab === 'sessions') {
          // On the Sessions tab, one card per workspace so the list reads as
          // grouped projects instead of one long ranked list.
          const byWorkspace = new Map()
          for (const item of sessions) {
            const key = item.workspace?.id ?? 'none'
            if (!byWorkspace.has(key)) {
              byWorkspace.set(key, {
                key: `sessions:${key}`,
                label: item.workspace?.title || undefined,
                group: 'sessions',
                items: [],
              })
            }
            byWorkspace.get(key).items.push(item)
          }
          groups.push(...byWorkspace.values())
        } else {
          groups.push({ key: 'sessions', group: 'sessions', items: sessions })
        }
      }
      // A filter narrows Sessions and files only; showing untouched groups
      // beside narrowed ones would misread as "these matched the filter".
      const showOthers = !(tab === 'all' && narrowed)
      if (showOthers && (tab === 'all' || tab === 'resources') && resources.length > 0) {
        groups.push({ key: 'resources', group: 'resources', items: resources })
      }
      if (showOthers && (tab === 'all' || tab === 'settings') && settingsItems.length > 0) {
        groups.push({ key: 'settings', group: 'settings', items: settingsItems })
      }
      // File scans finish later. Append below the rows already under the pointer.
      if ((tab === 'all' || tab === 'files') && files.length > 0) groups.push({ key: 'files', group: 'files', items: files })
      return groups
    }

    function flatten(groups) {
      const rows = []
      for (const group of groups) for (const item of group.items) rows.push({ group: group.key, item })
      return rows
    }

    function groupLabel(t, key) {
      if (key === 'sessions') return t.groupSessions
      if (key === 'files') return t.groupFiles
      if (key === 'resources') return t.groupResources
      if (key === 'settings') return t.groupSettings
      return t.groupPlugins
    }

    /** `2026年11月25日 00:55` (zh) or `2026-11-25 00:55` (en). */
    function formatStamp(ms, lang) {
      if (typeof ms !== 'number' || !Number.isFinite(ms)) return ''
      const date = new Date(ms)
      const pad = (value) => String(value).padStart(2, '0')
      const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`
      return lang === 'zh'
        ? `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日 ${time}`
        : `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${time}`
    }

    function pageJump(t) {
      return h('span', { className: 'dgs-match-action dgs-page-jump', title: t.pageJumpHint },
        t.pageJump, h(Chevron, { next: true }))
    }

    // DSH reads a file in the addressed session's scope, even when its tab
    // is displayed in another session. Never use a basename as the identity.
    function fileAddress(sessionId, path) {
      const encode = part => encodeURIComponent(part).replace(/%3A/gi, ':')
      return 'dsh-resource://file/session/' + encode(sessionId) + '/' +
        path.replace(/\\/g, '/').split('/').map(encode).join('/')
    }

    function fileSession(ctx, item, current) {
      const registry = serviceOf(ctx, 'workspaces')?.list?.getSnapshot?.()
      const space = registry?.items?.find(row => row.workspaceId === item.workspaceId)
      const archived = new Set(registry?.archivedSessionIds)
      if (!Array.isArray(space?.sessionIds)) return archived.has(current) ? undefined : current
      if (space.sessionIds.includes(current) && !archived.has(current)) return current
      return space.sessionIds.find(id => !archived.has(id))
    }

    // A generic file tab can claim a ZIP or executable even when it only
    // displays an unsupported-format message. Check the actual renderers.
    function canPreviewFile(ctx, file) {
      if (!file.binary) return true
      const name = file.path.toLowerCase()
      try {
        const definitions = serviceOf(ctx, 'documentPreviews')?.getSnapshot?.()
        if (definitions?.some(view => (view.binaryExtensions ?? view.extensions ?? [])
          .some(ext => name.endsWith('.' + ext.toLowerCase())))) return true
        const viewer = serviceOf(ctx, 'betterSidebar')?.matchFileViewer?.(file.path)
        if (viewer && !['code', 'markdown', 'html', 'jsonl'].includes(viewer.id)) return true
        // Older DSH builds may not expose their document preview registry.
        return !definitions && /\.(png|jpe?g|gif|webp|bmp|ico|pdf|docx?|xlsx?|pptx?)$/.test(name)
      } catch {
        return false
      }
    }

    // Plain text, Markdown and rich previews don't expose Find. For those
    // results only, request a code.viewer tab by kind. No patterns are
    // registered, so opening a file elsewhere still uses DSH's default viewer.
    const SEARCH_FILE_KIND = 'pinpoint-search.file'
    function useSourceViewer(ctx, item, preview = '', address) {
      const tabs = serviceOf(ctx, 'sidebarRightTabs')
      if (!item.line || item.longLine || !tabs?.get?.(SEARCH_FILE_KIND)) return false
      // Better Sidebar provides its own searchable editor, including for
      // Markdown. Let DSH route the file there instead of forcing a preview.
      if (address && tabs.candidates?.(address)?.[0]?.kind === 'editor') return false
      // DSH Find only scans loaded pages. Its default page holds 5,000
      // lines. A clipped detail preview can't rule out a later page.
      if (preview.endsWith('\n…') || preview.split('\n', 5001).length > 5000) return true
      const defs = serviceOf(ctx, 'documentPreviews')?.getSnapshot?.() ?? []
      const name = item.path.toLowerCase()
      const candidates = defs.filter(def => def.extensions?.some(ext => name.endsWith('.' + ext.toLowerCase())))
      return candidates.length !== 1 || !candidates[0].id?.endsWith('/code')
    }

    function SidebarSource({ useTabInfo, renderFactorySlot, t }) {
      const { tab } = useTabInfo()
      const { contentId, navigation } = tab
      const { line } = navigation?.params ?? {}
      const [file, setFile] = useState(null)
      const [failed, setFailed] = useState(false)
      const path = decodeURIComponent(contentId.split('/').slice(5).join('/'))
      const bind = useCallback((_, viewer) => {
        if (line) viewer?.revealLine(line)
      }, [line, navigation?.revision])
      useEffect(() => {
        const controller = new AbortController()
        const { signal } = controller
        setFailed(false)
        setFile(null)
        async function load() {
          try {
            const response = await fetch(ROUTE + '/detail', {
              method: 'POST', headers: HEADERS, signal,
              body: JSON.stringify({ kind: 'file-source', path }),
            })
            const result = await response.json()
            if (!response.ok || !result.ok) throw new Error()
            if (!signal.aborted) setFile(result.file)
          } catch {
            if (!signal.aborted) setFailed(true)
          }
        }
        void load()
        return () => controller.abort()
      }, [path, navigation?.revision])
      const fallback = h('pre', { style: { whiteSpace: 'pre-wrap' },
        'data-textpreview-failed': file ? undefined : 'unavailable',
        'data-find-unavailable': file ? '' : undefined }, file?.text ?? t.sidebarMissing)
      return h('div', { 'data-textpreview-url': contentId, style: { height: '100%' } },
        h('div', { 'data-textpreview-body': '', style: { height: '100%', overflow: 'auto' } },
          failed ? fallback : !file ? t.loading : renderFactorySlot('code.viewer', {
            code: file.text, path, wrap: true, scrollportRef: bind, onLoadFailure: () => setFailed(true),
          }, { fallback })))
    }

    function registerSourceViewer(ctx) {
      const tabs = serviceOf(ctx, 'sidebarRightTabs')
      if (!tabs?.register) return
      ctx.effect(() => tabs.register({
        id: SEARCH_FILE_KIND, kind: SEARCH_FILE_KIND,
        canOpen: address => address.startsWith('dsh-resource://file/session/'),
        title: address => decodeURIComponent(address.slice(address.lastIndexOf('/') + 1)),
      }))
      ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
        name: 'sidebar.right.pane.tab', key: SEARCH_FILE_KIND,
      }, props => h(SidebarSource, { ...props, t: copyOf(ctx) })))
    }

    // rc.2 accepts a line in openResource, but not a Find query. Use the
    // mounted file's own viewer controls, never the global Ctrl+F shortcut.
    let sidebarRequest = 0
    function fillSidebarFind(viewer, field, query, separateTerms) {
      // DSH's viewer uses toggle buttons, Better Sidebar uses CodeMirror's
      // standard checkboxes. Reset only the find options, never Replace.
      for (const option of viewer.querySelectorAll('.cm-search button[aria-pressed="true"]')) option.click()
      const checkboxes = viewer.querySelectorAll('.cm-search input[type="checkbox"]')
      for (const option of checkboxes) {
        option.checked = option.name === 're' && Boolean(separateTerms)
      }
      field.value = separateTerms
        ? query.split(' ').map(term => term.replace(/[.*+?^${}|[\]\\]/g, '\\$&')).join('|') : query
      if (separateTerms) viewer.querySelector('.cm-search button[name="re"]')?.click()
      // CodeMirror commits on change/keyup; the DSH viewer commits on input.
      field.dispatchEvent(new Event(checkboxes.length ? 'change' : 'input', { bubbles: true }))
      const next = viewer.querySelector('.cm-search button[name="next"]')
      const count = viewer.querySelector('[data-search-count]')?.textContent
      if (next && !next.disabled && (count ? count.includes('?') : !viewer.querySelector('.cm-searchMatch-selected'))) {
        next.click()
      }
      field.focus?.({ preventScroll: true })
      field.select?.()
    }

    function visibleSidebarTarget(node) {
      return node.getClientRects().length && !node.closest('[hidden],[inert],[aria-hidden="true"]')
    }

    async function findInSidebar(address, { path, line, separateTerms, longLine }, query, active, session, binary) {
      const doc = globalThis.document
      if (!doc || !query) return
      let toggled
      const key = fileKey(path)
      for (let tries = 0; tries < 100 && active(); tries++) {
        // Better Sidebar keeps hidden tabs mounted. Its header input's title
        // holds the absolute path, while its value can be workspace-relative.
        const editors = doc.querySelectorAll('[data-sidebar-right-session] [data-sidebar-surface="editor"]')
        for (const editor of editors) {
          if (!visibleSidebarTarget(editor) ||
              editor.closest('[data-sidebar-right-session]')?.getAttribute('data-sidebar-right-session') !== session ||
              fileKey(editor.querySelector('input[title]')?.title ?? '') !== key) continue
          if (editor.querySelector('[role="alert"]')) return 'failed'
          if (longLine) return 'unavailable'
          if (binary) {
            if (editor.querySelector('img,video,audio,canvas')) return
            continue
          }
          const cm = editor.querySelector('[data-editor-mode] .cm-editor')
          if (!cm) continue
          const field = cm.querySelector('.cm-search input[name="search"]')
          if (field && visibleSidebarTarget(field)) return fillSidebarFind(cm, field, query, separateTerms)
          const button = editor.querySelector('button[title$="(Ctrl/Cmd+F)"]')
          if (button && !button.disabled && toggled !== cm) {
            toggled = cm
            button.click()
          }
        }
        const preview = [...doc.querySelectorAll('[data-sidebar-right-session] [data-textpreview-url]')]
          .find(node => node.getAttribute('data-textpreview-url') === address &&
            visibleSidebarTarget(node))
        if (preview) {
          if (preview.querySelector('[data-textpreview-failed],[data-textpreview-unsupported]')) return 'failed'
          if (longLine || preview.querySelector('[data-find-unavailable]')) return 'unavailable'
          if (binary) {
            if (preview.querySelector('img,video,audio,canvas')) return
            await wait(60)
            continue
          }
          const viewer = preview.querySelector('[data-textpreview-body] [data-code-viewer]')
          if (viewer?.querySelector('.cm-editor')) {
            const field = viewer.querySelector('.cm-search input[name="search"]')
            if (field) return fillSidebarFind(viewer, field, query, separateTerms)
            const button = viewer.querySelector('button[aria-keyshortcuts$="+F"]') ??
              viewer.querySelector('svg[data-icon="dsw-icon-search-outline-regular"]')?.closest('button')
            if (button && toggled !== viewer) {
              toggled = viewer
              button.click()
            }
          } else if (!viewer && line) {
            // Plain text and rendered Markdown have no Find field in rc.2.
            const row = preview.querySelector('[data-textpreview-line="' + line + '"]')
            const target = row ?? preview.querySelector('[data-document-markdown]')
            if (target) {
              const [range] = rangesIn(target, query, true)
              if (range) {
                const selection = doc.getSelection()
                selection?.removeAllRanges()
                selection?.addRange(range)
                range.startContainer.parentElement?.scrollIntoView?.({ block: 'center' })
              }
              return 'unavailable'
            }
          }
        }
        await wait(60)
      }
      if (line && active()) return 'unavailable'
    }

    async function openSidebarFile(ctx, item, t, file) {
      const query = store.get().query.trim().slice(0, 256).trim().replace(/\s+/g, ' ')
      const request = ++sidebarRequest
      const detailId = engine.detailId
      const live = () => request === sidebarRequest && engine.detailId === detailId
      const sidebar = serviceOf(ctx, 'sidebarRight')
      const layout = layoutService(ctx)
      const workspace = workspaceService(ctx)
      const mounted = () => sidebar?.mounted?.getSnapshot?.()
      const panel = () => layout?.panelInfo?.getSnapshot?.()?.activePanelId
      const initialPanel = panel()
      let session, address
      let failure = t.sidebarFailed
      let leftPage = false
      try {
        const current = mounted() ?? workspace?.mainReference?.sessionId ?? mountedSession
        const owner = fileSession(ctx, item, current)
        if (!owner || !sidebar?.openResource || (!current && !workspace?.openSession)) {
          return store.set({ notice: t.sidebarUnavailable })
        }
        session = current ?? owner
        address = fileAddress(owner, item.path)
        const options = { destination: 'sidebar' }
        if (query && useSourceViewer(ctx, item, file.text, address)) options.kind = SEARCH_FILE_KIND
        if (!options.kind && serviceOf(ctx, 'sidebarRightTabs')?.candidates?.(address)?.length === 0) {
          return store.set({ notice: t.sidebarUnsupported })
        }
        if (item.line) options.params = { line: item.line }
        // A detail can stay open after the file has moved or been replaced.
        // Validate before unmounting search, without requesting its contents.
        if (file.modified !== undefined) {
          store.set({ notice: t.sidebarChecking })
          const response = await fetch(ROUTE + '/detail', {
            method: 'POST', headers: HEADERS, signal: globalThis.AbortSignal?.timeout?.(5000),
            body: JSON.stringify({ kind: 'file-check', path: item.path }),
          })
          const check = await response.json()
          if (!live()) return
          if (!response.ok || !check.ok) return store.set({ notice: check.error === 'file-not-found' ? t.sidebarMissing : failure })
          if (check.modified !== file.modified || check.bytes !== file.bytes) return store.set({ notice: t.sidebarChanged })
          if (panel() !== initialPanel || (mounted() && mounted() !== session)) return
        }
        // DSH hides the session's right column while a main panel is selected.
        leftPage = true
        failure = t.sidebarUnavailable
        if (!current) await workspace.openSession(owner)
        if (!live()) return
        layout?.selectPanel?.(null)
        for (let i = 0; i < 60 && !mounted() && live(); i++) await wait(40)
        if (!live() || (mounted() && mounted() !== session)) return
        if (!mounted()) throw new Error(failure)
        failure = t.sidebarFailed
        const previousTab = sidebar.active?.()?.contentId
        try {
          await sidebar.openResource(address, options)
        } catch (error) {
          // The optional source viewer may have unloaded during navigation.
          if (!options.kind || !live() || mounted() !== session) throw error
          delete options.kind
          await sidebar.openResource(address, options)
        }
        if (!live() || mounted() !== session) return
        // A resolved request is not proof that a tab opened. Allow a
        // deferred store update, but never take over a newly selected tab.
        if (typeof sidebar.active === 'function') {
          for (let i = 0; ; i++) {
            if (!live() || mounted() !== session || panel() != null) return
            const selected = sidebar.active()?.contentId
            if (selected === address) break
            if (selected && selected !== previousTab) return
            if (i >= 12) throw new Error(failure)
            await wait(40)
          }
        }
        store.set({ surface: 'closed', notice: undefined })
      } catch {
        if (!live()) return
        store.set({ notice: failure })
        if (leftPage && panel() == null && (!mounted() || mounted() === session)) layout?.selectPanel?.(PANEL_ID)
        return
      } finally {
        if (request === sidebarRequest && store.get().notice === t.sidebarChecking) store.set({ notice: undefined })
      }
      const active = () => live() && mounted() === session && panel() == null &&
        (typeof sidebar.active !== 'function' || sidebar.active()?.contentId === address)
      const status = await findInSidebar(address, item, query, active, session, file.binary)
        .catch(() => 'unavailable')
      if (status && active()) {
        store.set({ sidebarNotice: status === 'failed' ? t.sidebarFailed : t.sidebarNoFind })
      }
    }

    function ResultRow({ item, active, onEnter, onActivate, t, ctx }) {
      if (item.kind === 'resource') return h(ResourceRow, { item, active, onEnter, onActivate, t, ctx })
      if (item.kind === 'session') {
        return h('div', {
          className: 'dgs-row',
          'data-active': String(active),
          role: 'option',
          'aria-selected': active,
          onMouseEnter: onEnter,
          onClick: () => onActivate(item),
        },
        h('div', { className: 'dgs-row-title' },
          h('span', { className: 'dgs-row-title-text' }, h(Highlight, { text: item.title || item.sessionId, ranges: item.titleRanges })),
          item.archived === true ? h('span', { className: 'dgs-badge dgs-badge-archived', title: t.archivedHint }, t.archived) : null,
          !item.titleOnly ? h('span', { className: 'dgs-row-sub dgs-counts' },
            [item.matches ? t.chatHits(item.matches) : '',
              item.thinkingMatches ? t.thinkingHits(item.thinkingMatches) : '',
              item.otherMatches ? t.otherHits(item.partialOther ? null : item.otherMatches) : ''].filter(Boolean).join(' · '),
            h(Chevron, { next: true }))
            : !item.archived && typeof workspaceService(ctx)?.openSession === 'function' ? pageJump(t) : null),
        h('div', { className: 'dgs-row-meta' },
          h('span', null, formatStamp(item.time ?? item.createdAt, t.lang)),
          item.workspace?.title ? h('span', null, '·') : null,
          item.workspace?.title ? h('span', null, item.workspace.title) : null,
          item.origin === 'side' ? h('span', { className: 'dgs-badge' }, t.side) : null),
        h('div', { className: 'dgs-snippet' }, item.titleOnly ? t.titleMatch : h(Highlight, { text: item.snippet ?? '', ranges: item.ranges ?? [] })))
      }
      if (item.kind === 'file') {
        const pathOnly = item.matchIn === 'path'
        const offset = (item.path ?? '').length - (item.relPath ?? item.snippet ?? '').length
        const pathRanges = pathOnly ? item.ranges?.map(([a, b]) => [a + offset, b + offset]) : undefined
        return h('div', {
          className: 'dgs-row',
          'data-active': String(active),
          role: 'option',
          'aria-selected': active,
          onMouseEnter: onEnter,
          onClick: () => onActivate(item),
        },
        h('div', { className: 'dgs-row-title' },
          h('span', { className: 'dgs-row-title-text' }, item.name),
          item.matchIn === 'path' ? h('span', { className: 'dgs-badge dgs-badge-kind' }, t.tabs.files)
            : h('span', { className: 'dgs-row-sub', style: { marginLeft: 'auto', flex: 'none' } }, t.fileHits(item.matches))),
        h('div', { className: 'dgs-row-meta' },
          h('span', null, item.workspace),
          item.line ? h('span', null, '·') : null,
          item.line ? h('span', null, t.lines(item.line)) : null),
        h('div', { className: 'dgs-file-path', title: item.path },
          h(Highlight, { text: item.path, ranges: pathRanges })),
        pathOnly ? null : h('div', { className: 'dgs-snippet' },
          h(Highlight, { text: item.snippet ?? '', ranges: item.ranges ?? [] })))
      }
      return h('div', {
        className: 'dgs-row',
        'data-active': String(active),
        role: 'option',
        'aria-selected': active,
        onMouseEnter: onEnter,
        onClick: () => onActivate(item),
      },
      h('div', { className: 'dgs-row-title' },
        h('span', { className: 'dgs-row-title-text' }, item.title || item.plugin),
        h('span', { className: 'dgs-badge dgs-badge-kind' },
          item.kind === 'plugin' ? t.groupPlugins : item.kind === 'setting-ui' ? t.settingLabel : t.configFields)),
      h('div', { className: 'dgs-row-meta' },
        h('span', { className: 'dgs-row-sub' },
          [item.plugin, item.fieldCount ? t.configCount(item.fieldCount) : ''].filter(Boolean).join(' · '))),
      h('div', { className: 'dgs-snippet' }, h(Highlight, { text: item.snippet || item.description || '', ranges: item.ranges ?? [] })))
    }

    /** The line under a resource title: source, schedule, or path. */
    /** Schedule rows carry structured fields so each language renders its own text. */
    function scheduleLabel(meta, t) {
      if (meta === undefined || meta === null) return ''
      if (meta.kind === 'every') return t.scheduleEvery(meta.everySeconds ?? '?')
      if (meta.kind === 'at') return t.scheduleAt(String(meta.scheduledAt ?? ''))
      if (meta.kind === 'after') return t.scheduleAfter(meta.afterSeconds ?? '?')
      return meta.schedule ?? ''
    }

    function resourceMeta(item, t) {
      if (item.subtype === 'workspace') return item.meta?.path ?? item.subtitle
      if (item.subtype === 'schedule') return [scheduleLabel(item.meta, t), item.meta?.status].filter(Boolean).join(' · ')
      if (item.subtype === 'skill') return [item.meta?.source, item.subtitle].filter(Boolean).join(' · ')
      if (item.subtype === 'plugin') return item.meta?.plugin ?? item.subtitle
      return item.subtitle
    }

    // Use one availability check for both the hint and the click. An
    // unavailable host service leaves the normal detail preview accessible.
    function resourceAction(link, ctx, t) {
      if (typeof link?.value !== 'string' || !link.value) return
      if (link.type === 'plugin') {
        const nav = serviceOf(ctx, 'pluginNavigation')
        if (typeof nav?.openBundle === 'function') return { label: t.openPluginPage, open: () => nav.openBundle(link.value) }
      } else if (link.type === 'workspace') {
        const workspace = workspaceService(ctx)
        if (typeof workspace?.openWorkspace === 'function') return { label: t.openWorkspace, open: () => workspace.openWorkspace(link.value) }
      } else if (link.type === 'panel') {
        const layout = layoutService(ctx)
        if (typeof layout?.selectPanel === 'function') return { label: t.openSchedulePanel, open: () => layout.selectPanel(link.value) }
      }
    }

    function ResourceRow({ item, active, onEnter, onActivate, t, ctx }) {
      return h('div', {
        className: 'dgs-row',
        'data-active': String(active),
        role: 'option',
        'aria-selected': active,
        onMouseEnter: onEnter,
        onClick: () => onActivate(item),
      },
      h('div', { className: 'dgs-row-title' },
        h('span', { className: 'dgs-row-title-text' }, item.title),
        h('span', { className: 'dgs-badge dgs-badge-kind' }, t.resourceKind[item.subtype] ?? item.subtype),
        resourceAction(item.link, ctx, t) ? pageJump(t) : null),
      h('div', { className: 'dgs-row-meta' }, h('span', { className: 'dgs-row-sub' }, resourceMeta(item, t))),
      h('div', { className: 'dgs-snippet' },
        h(Highlight, { text: item.snippet || item.description || '', ranges: item.ranges ?? [] })))
    }

    function ToolPreview({ hit, t }) {
      return h('article', { className: 'dgs-tool-preview' },
        h('div', { className: 'dgs-row-meta' },
          h('span', { className: 'dgs-match-index' }, '#' + hit.number),
          h('span', { className: 'dgs-tool-kind' }, t.toolKinds[hit.type] ?? t.otherRecord),
          hit.toolName ? h('code', { className: 'dgs-tool-name' }, hit.toolName) : null,
          h('span', { className: 'dgs-tool-time' }, formatStamp(hit.time, t.lang))),
        h('pre', { className: 'dgs-tool-text' }, h(Highlight, { text: hit.text, ranges: hit.ranges })))
    }

    function MatchList({ detail, t, ctx }) {
      const { result, item } = detail
      const { scope, totals, items, page, pages, token, positions } = result
      const [expanded, setExpanded] = useState(null)
      const previewOnly = scope !== 'chat'
      const roleName = { user: t.filters.hitUser, assistant: t.filters.hitAssistant }
      const groups = ['chat', 'thinking', 'other'].filter(key => totals[key] > 0 ||
        (key === 'other' && (result.partialOther || scope === 'other')))
      const change = (group, index) => loadMatches(item, group, index, token)
      const target = hit => ({
        ...item, seq: hit.seq, occurrence: hit.occurrence, positions,
      })
      const pager = pages > 1 ? h('div', { className: 'dgs-pages' },
        h('button', { type: 'button', className: 'dgs-icon-btn', disabled: page === 0,
          'aria-label': t.prevPage, onClick: () => change(scope, page - 1) }, h(Chevron)),
        h('select', { value: page, 'aria-label': t.contextPage,
          onChange: event => change(scope, Number(event.target.value)) },
          Array.from({ length: pages }, (_, i) =>
            h('option', { key: i, value: i }, t.pageLabel(i + 1, pages)))),
        h('button', { type: 'button', className: 'dgs-icon-btn', disabled: page + 1 === pages,
          'aria-label': t.nextPage, onClick: () => change(scope, page + 1) }, h(Chevron, { next: true }))) : null
      return h('div', { className: 'dgs-detail dgs-match-list' },
        h('div', { className: 'dgs-match-head' },
          h('div', { className: 'dgs-actions' },
            groups.map(key => {
              const label = key === 'chat' ? t.chatHits(totals.chat)
                : key === 'thinking' ? t.thinkingHits(totals.thinking)
                : !result.partialOther ? t.otherHits(totals.other)
                : totals.other ? t.otherHits('≥' + totals.other) : t.checkTools
              if (groups.length === 1) return h('span', { key, className: 'dgs-scope-count' }, label)
              return h('button', {
                key, type: 'button', className: 'dgs-btn dgs-btn-sm',
                title: key === 'other' && result.partialOther ? t.checkToolsHint : undefined,
                'aria-pressed': key === scope, onClick: () => { if (key !== scope) void change(key, 0) },
              }, label)
            }),
            previewOnly ? h('span', { className: 'dgs-readonly' }, t.toolPreview)
              : item.archived ? h('span', { className: 'dgs-badge dgs-badge-archived' }, t.preview) : null,
            pager)),
        sideNavigation(item, ctx, t),
        items.length === 0 ? h('div', { className: 'dgs-state' }, scope === 'other' ? t.noToolHits : t.findNone) : null,
        items.map(hit => {
          if (previewOnly || hit.role === 'tool') return h(ToolPreview, { key: hit.number, hit, t })
          const archived = item.archived === true
          const showContext = Boolean(hit.context && expanded === hit)
          const excerpt = showContext ? hit.context : hit
          const action = archived
            ? h('span', { className: 'dgs-archive-actions' },
              hit.context ? h('button', {
                type: 'button', className: 'dgs-link', 'aria-expanded': showContext,
                onClick: () => setExpanded(showContext ? null : hit),
              }, showContext ? t.collapseContext : t.expandContext, h(CaretIcon, { up: showContext })) : null,
              restoreButton(target(hit), ctx, t, hit.number))
            : h('span', { className: 'dgs-match-action' }, t.jump, h(Chevron, { next: true }))
          // Archived text is selectable. Only the explicit restore control
          // changes the session, even when clicking a highlighted word.
          const row = archived
            ? { className: 'dgs-match-row dgs-archive-row' }
            : { type: 'button', className: 'dgs-match-row', title: t.jump,
                onClick: () => activateItem(target(hit), ctx, t) }
          return h('div', { key: hit.number, className: 'dgs-match-item' },
            h(archived ? 'article' : 'button', { ...row, 'data-role': hit.role },
              h('span', { className: 'dgs-row-meta' },
                h('span', { className: 'dgs-match-index' }, '#' + hit.number),
                h('strong', null, roleName[hit.role]),
                h('span', null, formatStamp(hit.time, t.lang)), action),
              hit.before ? h('span', { className: 'dgs-neighbor' }, hit.before) : null,
              h('span', { className: 'dgs-match-text' }, h(Highlight, { text: excerpt.text, ranges: excerpt.ranges })),
              hit.after ? h('span', { className: 'dgs-neighbor' }, hit.after) : null))
        }))
    }

    function sideNavigation(item, ctx, t) {
      if (item.origin !== 'side') return null
      const source = item.sourceSession
      return h('div', { className: 'dgs-actions' },
        h('span', { className: 'dgs-badge' }, t.side),
        source ? h('button', { type: 'button', className: 'dgs-link', title: source.title,
          onClick: () => activateItem({ ...source, kind: 'session', titleOnly: true }, ctx, t),
        }, source.archived ? t.archivedSource : t.source) : null)
    }

    function restoreButton(item, ctx, t, number) {
      const pending = store.get().restoring
      const busy = pending?.sessionId === item.sessionId && pending?.number === number
      const label = busy ? t.restoring : item.archiveOwners?.length
        ? t.restoreFamily(item.archiveOwners.length) : item.titleOnly ? t.restore : t.restoreJump
      return h('button', {
        type: 'button', className: number == null ? 'dgs-btn dgs-primary' : 'dgs-btn dgs-btn-sm',
        disabled: Boolean(pending), 'aria-label': number == null ? label : label + ' #' + number,
        onClick: () => restoreAndOpen(item, ctx, t, number),
      }, label)
    }

    function CopyPathButton({ path, t }) {
      const [copied, setCopied] = useState(false)
      const state = useRef({ request: 0 })
      useEffect(() => () => {
        state.current.request++
        clearTimeout(state.current.timer)
      }, [])
      const copy = async () => {
        const request = ++state.current.request
        clearTimeout(state.current.timer)
        try {
          await navigator.clipboard.writeText(path)
          if (request !== state.current.request) return
          if (store.get().notice === t.copyFailed) store.set({ notice: undefined })
          setCopied(true)
          state.current.timer = setTimeout(() => setCopied(false), 1500)
        } catch {
          if (request !== state.current.request) return
          setCopied(false)
          store.set({ notice: t.copyFailed })
        }
      }
      return h('button', { className: 'dgs-btn', type: 'button', onClick: copy, 'aria-live': 'polite' },
        copied ? t.copied : t.copy)
    }

    function DetailPane({ detail, t, ctx }) {
      if (detail.loading === true) return h('div', { className: 'dgs-state' }, h('strong', null, t.loading))
      const result = detail.result
      if (result?.ok !== true) {
        return h('div', { className: 'dgs-detail' },
          h('div', { className: 'dgs-state' }, h('strong', { role: 'alert' }, result?.error ?? detail.error ?? 'error')))
      }
      if (result.kind === 'session-matches') return h(MatchList, { detail, ctx, t })
      if (result.kind === 'session') {
        return h('div', { className: 'dgs-detail' },
          h('div', { className: 'dgs-actions' },
            h('span', { className: 'dgs-badge dgs-badge-archived' }, t.preview),
            restoreButton(detail.item, ctx, t)),
          sideNavigation(detail.item, ctx, t),
          result.event.around.map((row, i) => h('div', { key: i },
            h('div', { className: 'dgs-row-meta' }, row.type, ' · ', formatStamp(row.time, t.lang)),
            h('pre', { className: 'dgs-pre', style: row.seq === detail.item.seq ? { borderLeft: '3px solid var(--blue)' } : {} }, row.text))))
      }
      if (result.kind === 'file') {
        const sidebarAvailable = typeof serviceOf(ctx, 'sidebarRight')?.openResource === 'function'
        const previewable = canPreviewFile(ctx, result.file)
        const reveal = async () => {
          try {
            const response = await fetch(`${ROUTE}/reveal`, {
              method: 'POST',
              headers: HEADERS,
              body: JSON.stringify({ path: result.file.path }),
            })
            const payload = await response.json()
            if (payload?.ok !== true) {
              store.set({ notice: payload?.error === 'file-not-found' ? t.sidebarMissing : t.revealFailed })
            }
          } catch (error) {
            store.set({ notice: `${t.revealFailed}: ${String(error?.message ?? error)}` })
          }
        }
        const sessions = Array.isArray(result.sessions) ? result.sessions : []
        return h('div', { className: 'dgs-detail' },
          h('div', { className: 'dgs-row-sub' },
            `${result.file.path}${result.file.bytes ? ` · ${Math.round(result.file.bytes / 1024)} KB` : ''}`),
          h('div', { className: 'dgs-actions' },
            h(CopyPathButton, { key: result.file.path, path: result.file.path, t }),
            h('button', { className: sidebarAvailable && previewable ? 'dgs-btn' : 'dgs-btn dgs-primary',
              type: 'button', onClick: reveal }, t.reveal),
            sidebarAvailable && previewable
              ? h('button', { className: 'dgs-btn dgs-primary', type: 'button',
                onClick: () => openSidebarFile(ctx, detail.item, t, result.file) }, t.openSidebar) : null),
          sessions.length > 0
            ? h('div', { className: 'dgs-related' },
              h('div', { className: 'dgs-row-title', title: t.relatedHint(detail.item.name) },
                h('span', { style: { fontWeight: 600 } }, t.relatedSessions),
                h('span', { className: 'dgs-row-sub' }, t.relatedCount(sessions.length, result.relatedSessionTotal ?? sessions.length))),
              sessions.map(session => h('button', {
                key: session.sessionId,
                className: 'dgs-related-row',
                title: session.previewOnly ? t.toolPreview : session.title,
                type: 'button',
                onClick: () => activateItem({
                  kind: 'session', sessionId: session.sessionId, seq: session.seq, title: session.title,
                  origin: session.origin, sourceSession: session.sourceSession, thinkingMatches: session.thinkingMatches,
                  previewOnly: session.previewOnly, findText: detail.item.name, findFilters: { literal: true },
                  archived: session.archived === true, archiveOwners: session.archiveOwners,
                }, ctx, t),
              },
              h('span', { className: 'dgs-row-title-text' }, session.title),
              session.archived === true ? h('span', { className: 'dgs-badge dgs-badge-archived' }, t.archived) : null,
              h('span', { className: 'dgs-row-sub' }, [
                session.matches ? t.chatHits(session.matches) : '',
                session.thinkingMatches ? t.thinkingHits(session.thinkingMatches) : '',
                session.otherMatches ? t.otherHits(session.partialOther ? `≥${session.otherMatches}` : session.otherMatches) : '',
                session.previewOnly ? t.toolPreview : '',
              ].filter(Boolean).join(' · ')))))
            : h('div', { className: 'dgs-row-sub' }, t.noRelated),
          result.file.binary === true
            ? h('div', { className: 'dgs-state' }, previewable ? t.binaryPreview : t.sidebarUnsupported)
            : h('pre', { className: 'dgs-pre' }, result.file.text))
      }
      if (result.kind === 'resource') {
        const resource = result.resource
        const rows = [[t.typeLabel, t.resourceKind[resource.subtype] ?? resource.subtype]]
        if (resource.subtype === 'skill') {
          const source = [resource.meta.source, resource.meta.provider].filter(Boolean).join(' / ')
          if (source.length > 0) rows.push([t.resourceSource, source])
          if (resource.meta.path) rows.push([t.resourcePath, resource.meta.path])
        }
        if (resource.subtype === 'memory') {
          if (resource.meta.type) rows.push([t.resourceStatus, resource.meta.type])
          if (resource.meta.path) rows.push([t.resourcePath, resource.meta.path])
        }
        if (resource.subtype === 'schedule') {
          rows.push([t.resourceStatus, [scheduleLabel(resource.meta, t), resource.meta.status].filter(Boolean).join(' · ')])
        }
        if (resource.subtype === 'workspace') rows.push([t.resourcePath, resource.meta.path])
        if (resource.subtype === 'plugin' && resource.meta.path) rows.push([t.resourcePath, resource.meta.path])
        const action = resourceAction(resource.link, ctx, t)
        return h('div', { className: 'dgs-detail' },
          h('div', { className: 'dgs-row-sub' }, resource.subtitle),
          resource.description ? h('div', { className: 'dgs-copyable', style: { fontSize: 13 } }, resource.description) : null,
          h('dl', { className: 'dgs-kv' }, rows.map(([label, value], index) => [
            h('dt', { key: `k${index}` }, label),
            h('dd', { key: `v${index}` }, value || '—'),
          ])),
          action
            ? h('div', { className: 'dgs-actions' },
              h('button', {
                className: 'dgs-btn dgs-primary',
                type: 'button',
                onClick: () => activateItem({ kind: 'resource', ...resource }, ctx, t),
              }, action.label))
            : null,
          resource.body ? h('pre', { className: 'dgs-pre' }, resource.body) : null)
      }
      const setting = result.setting
      const isUi = setting.kind === 'setting-ui'
      const openPluginPage = () => {
        const navigation = serviceOf(ctx, 'pluginNavigation')
        if (navigation !== undefined && typeof navigation.openBundle === 'function') {
          try {
            navigation.openBundle(setting.plugin)
            return
          } catch {
            // Fall through to the panel switch.
          }
        }
        try {
          layoutService(ctx)?.selectPanel?.('plugins')
        } catch {
          store.set({ notice: t.settingsNoJump })
        }
      }
      return h('div', { className: 'dgs-detail' },
        h('div', { className: 'dgs-row-sub' },
          [setting.plugin, setting.entryId, setting.namespace ? `${setting.namespace}.${setting.key}` : undefined]
            .filter(Boolean).join(' · ')),
        setting.description && !isUi ? h('div', { className: 'dgs-copyable', style: { fontSize: 13 } }, setting.description) : null,
        isUi && setting.english
          ? h('div', { className: 'dgs-copyable', style: { fontSize: 13 } },
            h('span', { className: 'dgs-row-sub' }, `${t.englishLabel}: `), setting.english)
          : null,
        isUi
          ? h('div', { className: 'dgs-row-sub' }, t.settingsNoJump)
          : h('div', { className: 'dgs-actions' },
            h('button', { className: 'dgs-btn dgs-primary', type: 'button', onClick: openPluginPage }, t.openPluginPage)),
        h('div', { style: { fontWeight: 600, marginTop: 4 } }, isUi ? t.settingLabel : t.configFields),
        setting.fields.length === 0
          ? h('div', { className: 'dgs-row-sub' }, t.noFields)
          : h('dl', { className: 'dgs-kv' }, setting.fields.flatMap((field, index) => [
            h('dt', { key: `k${index}` }, field.key),
            h('dd', { key: `v${index}` }, field.value || '—'),
          ])),
        setting.readme
          ? h(React.Fragment, null,
            h('div', { style: { fontWeight: 600, marginTop: 4 } }, t.pluginDocs),
            h('pre', { className: 'dgs-pre' }, setting.readme.slice(0, 4000)))
          : null)
    }

    function HistoryStrip({ history, t, onPick, onRemove, onClear }) {
      return h('div', null,
        h('div', { className: 'dgs-section-head' },
          h('span', null, t.recent),
          history.length > 0
            ? h('button', { className: 'dgs-link dgs-clear-history', type: 'button', onClick: onClear }, t.clearHistory)
            : null),
        history.length === 0
          ? h('div', { className: 'dgs-row-sub', style: { padding: '0 12px 12px' } }, t.noHistory)
          : h('div', { className: 'dgs-history' }, history.map((entry, index) => h('span', {
            key: `${entry}-${index}`,
            className: 'dgs-chip',
          },
          h('button', { className: 'dgs-chip-text', type: 'button', title: entry, onClick: () => onPick(entry) }, entry),
          h('button', {
            className: 'dgs-chip-x',
            type: 'button',
            title: t.removeHistory,
            'aria-label': t.removeHistory,
            onClick: (event) => {
              event.stopPropagation()
              onRemove(entry)
            },
          }, h(CloseIcon, { size: 10 }))))))
    }

    function SearchBody({ state, t, ctx, groups, counts }) {
      const { payload, detail, query, tab } = state
      const status = state.index ?? payload?.status
      const progress = status?.progress
      const indexing = status?.phase === 'syncing' || status?.phase === 'loading'
      const ratio = progress && progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0

      if (detail !== undefined) {
        return h(DetailPane, {
          detail,
          t,
          ctx,
        })
      }
      if (query.trim().length === 0) {
        return h(React.Fragment, null,
          h(HistoryStrip, {
            history: state.history,
            t,
            onPick: (entry) => setQuery(entry),
            onRemove: removeHistory,
            onClear: clearHistory,
          }),
          h('div', { className: 'dgs-state' },
            h(SearchIcon, { size: 24 }),
            h('strong', null, t.emptyPrompt),
            h('div', null, t.emptyHint)))
      }
      if (state.error) return h('div', { className: 'dgs-state', role: 'alert' }, state.error)
      // The status line already reports an in-flight query.
      if (state.pending && payload === undefined) return null
      if (groups.length === 0) {
        if (payload?.filesPending && (tab === 'all' || tab === 'files')) {
          return h('div', { className: 'dgs-state', role: 'status' }, t.scanningFiles)
        }
        const waiting = indexing && (tab === 'all' || tab === 'sessions')
        return h('div', { className: 'dgs-state' },
          h('strong', null, waiting ? t.searching : t.noResults),
          waiting ? null : h('div', null, tab === 'files' && query.trim().length < 2 ? t.fileHint
            : payload?.filesTruncated && (tab === 'all' || tab === 'files') ? t.truncated : t.noResultsHint),
          waiting
            ? h(React.Fragment, null,
              h('div', { style: { marginTop: 6 } }, `${t.indexing} ${progress?.done ?? 0}/${progress?.total ?? 0}`),
              h('div', { className: 'dgs-progress' }, h('div', { style: { width: `${ratio}%` } })))
            : null)
      }
      let running = -1
      return h(React.Fragment, null,
        groups.map((group) => h('div', {
          key: group.key,
          className: 'dgs-card',
          'data-kind': group.group ?? group.key,
        },
          h('div', { className: 'dgs-card-head' },
            groupIcon(group),
            h('span', null, group.label ?? groupLabel(t, group.group ?? group.key)),
            tab === 'all' && counts[group.key] > group.items.length
              ? h('button', { className: 'dgs-link', type: 'button',
                onClick: () => switchTab(group.key) }, t.showGroup(groupLabel(t, group.key), counts[group.key]))
              : h('span', { className: 'dgs-card-count' }, String(group.items.length))),
          group.items.map((item) => {
            running += 1
            const index = running
            return h(ResultRow, {
              key: `${group.key}-${index}`,
              item,
              index,
              active: index === state.cursor,
              t, ctx,
              onEnter: () => store.set({ cursor: index }),
              onActivate: (target) => activateItem(target, ctx, t),
            })
          }))),
        tab !== 'all' && payload?.totals?.[tab] > payload[tab].length
          ? h('button', { type: 'button', className: 'dgs-btn dgs-load-more', disabled: state.paging, onClick: () => loadMore(tab) },
            state.paging ? t.loading : t.moreRows(tab === 'files' ? groups[0].items.length : payload[tab].length, counts[tab]))
          : null,
        (tab === 'all' || tab === 'files') && payload?.filesPending
          ? h('div', { className: 'dgs-row-sub', role: 'status', style: { padding: '8px 12px' } }, t.scanningFiles) : null,
        (tab === 'all' || tab === 'files') && payload?.filesTruncated === true
          ? h('div', { className: 'dgs-row-sub', style: { padding: '8px 12px' } }, t.truncated)
          : null)
    }

    function groupIcon(group) {
      const key = group.group ?? group.key
      if (key === 'files') return h(IconFolder)
      if (key === 'settings' || key === 'plugins') return h(IconSliders)
      if (key === 'resources') return h(IconLayers)
      if (typeof group.key === 'string' && group.key.startsWith('sessions:')) return h(IconFolder)
      return h(SearchIcon, { size: 13, width: 1.8 })
    }

    /** Open one session and return to the Conversation, or an error string. */
    function openSessionInApp(ctx, sessionId) {
      const workspace = workspaceService(ctx)
      if (workspace === undefined || typeof workspace.openSession !== 'function') {
        return 'uiWorkspace service unavailable'
      }
      try {
        workspace.openSession(sessionId)
      } catch (error) {
        return String(error?.message ?? error)
      }
      try {
        layoutService(ctx)?.selectPanel?.(null)
      } catch {
        // openSession already asked for the Conversation; this is a belt.
      }
      return undefined
    }

    function openChat(item, ctx, t) {
      const failure = openSessionInApp(ctx, item.sessionId)
      if (failure !== undefined) {
        store.set({ notice: (item.archived ? t.restoredButClosed : t.openFailed) + ' · ' + failure })
        if (item.archived) void runSearch(store.get().query)
        return
      }
      const query = item.titleOnly ? '' : item.findText || store.get().query
      store.set({ surface: 'closed', notice: undefined })
      void startFind(ctx, item, query)
    }

    // Keep the preview, its file references and any visible result cards in
    // agreement while the server rebuilds the filtered search snapshot.
    function reconcileRestores(restored) {
      const update = row => {
        if (!row?.archived) return row
        const owners = row.archiveOwners ?? [row.sessionId]
        const remaining = owners.filter(id => !restored.has(id))
        if (owners.length === remaining.length) return row
        return { ...row, archived: remaining.length > 0,
          archiveOwners: remaining.some(id => id !== row.sessionId) ? remaining : undefined }
      }
      const updateRows = data => data?.sessions ? { ...data, sessions: data.sessions.map(update) } : data
      const updateDetail = detail => detail && ({ ...detail, item: update(detail.item),
        result: updateRows(detail.result), parent: updateDetail(detail.parent) })
      store.patch(state => ({ payload: updateRows(state.payload), detail: updateDetail(state.detail), paging: false }))
    }

    async function restoreAndOpen(item, ctx, t, number) {
      if (!item.archived || item.previewOnly || store.get().restoring) return
      const workspace = workspaceService(ctx)
      const owner = workspace?.unarchiveSession ? workspace : serviceOf(ctx, 'workspaces')
      if (typeof owner?.unarchiveSession !== 'function' || typeof workspace?.openSession !== 'function') {
        store.set({ notice: t.restoreFailed })
        return
      }
      const requestId = engine.detailId
      const payload = store.get().payload
      const owners = item.archiveOwners ?? [item.sessionId]
      const restored = new Set()
      store.set({ restoring: { sessionId: item.sessionId, number }, notice: undefined })
      try {
        for (const id of owners) {
          await owner.unarchiveSession(id)
          restored.add(id)
        }
        if (engine.detailId !== requestId) {
          // Back during restoration must not pull the user into the chat.
          if (payload && store.get().payload === payload) void runSearch(store.get().query)
          return
        }
        store.set({ detail: undefined, payload: undefined })
        openChat(item, ctx, t)
      } catch (error) {
        const samePreview = engine.detailId === requestId
        if (restored.size && (samePreview || (payload && store.get().payload === payload))) {
          reconcileRestores(restored)
          const current = store.get()
          if (current.payload && current.query.trim()) void runSearch(current.query, { refresh: true, preserveNotice: true })
        }
        if (samePreview) {
          const summary = restored.size ? t.restorePartial(restored.size, owners.length - restored.size - 1) : t.restoreFailed
          store.set({ notice: summary + ' · ' + (error?.message ?? error) })
        }
      } finally {
        store.set({ restoring: undefined })
      }
    }

    function activateItem(item, ctx, t) {
      if (item.kind === 'session') {
        if (item.previewOnly) return void loadMatches(item, item.thinkingMatches ? 'thinking' : 'other')
        if (!item.titleOnly && !item.positions && item.otherMatches !== undefined) {
          const toolsOnly = !item.matches && !item.thinkingMatches && item.otherMatches > 0
          return void loadMatches(item, toolsOnly ? 'other' : undefined)
        }
        if (item.archived) return void loadDetail(item)
        openChat(item, ctx, t)
        return
      }
      if (item.kind === 'resource') {
        const action = resourceAction(item.link, ctx, t)
        if (action) {
          try {
            const opened = action.open()
            store.set({ surface: 'closed', notice: undefined })
            Promise.resolve(opened).catch(error => store.set({ notice: String(error?.message ?? error) }))
            return
          } catch { /* The target may have been unloaded. Show details. */ }
        }
      }
      void loadDetail(item)
    }

    function IconFolder() {
      return h('svg', { width: 13, height: 13, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M3 7.5A2.5 2.5 0 0 1 5.5 5h3.2l1.8 2h8A2.5 2.5 0 0 1 21 9.5v7A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5v-9Z', stroke: 'currentColor', strokeWidth: 1.6, strokeLinejoin: 'round' }))
    }

    function IconCalendar() {
      return h('svg', { width: 13, height: 13, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
        h('rect', { x: 3.5, y: 5.5, width: 17, height: 15, rx: 2.5, stroke: 'currentColor', strokeWidth: 1.6 }),
        h('path', { d: 'M8 3.5v4M16 3.5v4M3.5 10.5h17', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' }))
    }

    function IconSliders() {
      return h('svg', { width: 13, height: 13, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M4 7h10M18 7h2M4 17h4M12 17h8', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' }),
        h('circle', { cx: 16, cy: 7, r: 2.2, stroke: 'currentColor', strokeWidth: 1.6 }),
        h('circle', { cx: 10, cy: 17, r: 2.2, stroke: 'currentColor', strokeWidth: 1.6 }))
    }

    function IconLayers({ size = 13 } = {}) {
      return h('svg', { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
        h('path', { d: 'M12 3.5 21 8l-9 4.5L3 8l9-4.5Z', stroke: 'currentColor', strokeWidth: 1.6, strokeLinejoin: 'round' }),
        h('path', { d: 'M4 12.5 12 16.5l8-4', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' }),
        h('path', { d: 'M4 16.5 12 20.5l8-4', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' }))
    }

    function ManageIcon() {
      return h(IconLayers, { size: 16 })
    }

    function IconArchive() {
      return h('svg', { width: 13, height: 13, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true },
        h('rect', { x: 3.5, y: 4.5, width: 17, height: 4.5, rx: 1.5, stroke: 'currentColor', strokeWidth: 1.6 }),
        h('path', { d: 'M5.5 9v9.5A2 2 0 0 0 7.5 20.5h9a2 2 0 0 0 2-2V9', stroke: 'currentColor', strokeWidth: 1.6, strokeLinejoin: 'round' }),
        h('path', { d: 'M10 13h4', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round' }))
    }

    function IconBack({ size = 14 }) {
      // Inlined DSH IconChevronLeftOutline (medium) artwork: the SVG path is
      // copied verbatim from @deepseek-ai/dsh-client-ui-primitives (MIT,
      // Copyright (c) 2026 DeepSeek), src/client/icons/artwork.ts
      // `chevron-left-outline`; 1.3px non-scaling stroke is the medium weight,
      // matching the plugin page's back button. Kept inline so installed copies
      // never resolve an icon from the local DSH installation path.
      return h('svg', { width: size, height: size, viewBox: '1 1 14 14', fill: 'none', 'aria-hidden': true },
        h('path', {
          vectorEffect: 'non-scaling-stroke',
          d: 'M10 4L6.70711 7.29289C6.31658 7.68342 6.31658 8.31658 6.70711 8.70711L10 12',
          stroke: 'currentColor', strokeWidth: 1.3,
        }))
    }

    function MenuGroup({ title, items, value, onPick }) {
      return h('div', null,
        title !== undefined ? h('div', { className: 'dgs-menu-label' }, title) : null,
        items.map(entry => h('button', {
          key: String(entry.value ?? 'all'),
          type: 'button',
          className: 'dgs-menu-item',
          'data-active': String(entry.value === value),
          'aria-pressed': entry.value === value,
          onClick: () => onPick(entry.value),
        },
        h('span', { className: 'dgs-menu-item-text' }, entry.label),
        entry.value === value ? h('span', { className: 'dgs-menu-check' }, '✓') : null)))
    }

    function Calendar({ t, from, to, onSelect }) {
      const base = new Date(from === undefined ? Date.now() : from)
      const [cursor, setCursor] = useState({ year: base.getFullYear(), month: base.getMonth() })
      // First click marks the range start; the second closes it. While only the
      // start exists, hovering paints the tentative range.
      const [pending, setPending] = useState(undefined)
      const [hover, setHover] = useState(undefined)
      const first = new Date(cursor.year, cursor.month, 1)
      const lead = (first.getDay() + 6) % 7
      const total = new Date(cursor.year, cursor.month + 1, 0).getDate()
      const cells = []
      for (let index = 0; index < lead; index += 1) cells.push({ key: `lead-${index}`, empty: true })
      for (let day = 1; day <= total; day += 1) cells.push({ key: `day-${day}`, day })
      while (cells.length % 7 !== 0) cells.push({ key: `tail-${cells.length}`, empty: true })
      const shift = (delta) => {
        const next = new Date(cursor.year, cursor.month + delta, 1)
        setCursor({ year: next.getFullYear(), month: next.getMonth() })
      }
      const committed = from !== undefined ? { start: from, end: to ?? from } : undefined
      const preview = pending === undefined
        ? committed
        : { start: Math.min(pending, hover ?? pending), end: Math.max(pending, hover ?? pending) }
      const dayOf = (year, month, day) => new Date(year, month, day).getTime()
      const edge = (stamp) => preview !== undefined && (stamp === preview.start || stamp === preview.end)
      const inside = (stamp) => preview !== undefined && stamp >= preview.start && stamp <= preview.end
      const act = (stamp) => {
        if (pending === undefined) {
          setPending(stamp)
          return
        }
        const start = Math.min(pending, stamp)
        const end = Math.max(pending, stamp)
        setPending(undefined)
        setHover(undefined)
        onSelect(start, end)
      }
      return h('div', { className: 'dgs-cal' },
        h('div', { className: 'dgs-cal-head' },
          h('button', { type: 'button', className: 'dgs-cal-nav', onClick: () => shift(-1), 'aria-label': t.prevMonth }, h(Chevron)),
          h('span', { className: 'dgs-cal-title' }, t.filters.calendarTitle(cursor.year, cursor.month + 1)),
          h('button', { type: 'button', className: 'dgs-cal-nav', onClick: () => shift(1), 'aria-label': t.nextMonth }, h(Chevron, { next: true }))),
        h('div', { className: 'dgs-cal-week' },
          t.filters.calendarWeek.map((label, index) => h('span', { key: `week-${index}` }, label))),
        h('div', { className: 'dgs-cal-grid' }, cells.map((cell) => {
          if (cell.empty === true) return h('span', { key: cell.key, className: 'dgs-cal-cell dgs-cal-empty' })
          const stamp = dayOf(cursor.year, cursor.month, cell.day)
          return h('button', {
            key: cell.key,
            type: 'button',
            className: 'dgs-cal-cell',
            'aria-pressed': edge(stamp) || inside(stamp),
            'data-edge': String(edge(stamp)),
            'data-range': String(inside(stamp) && !edge(stamp)),
            'data-pending': String(pending !== undefined && stamp === pending),
            onClick: () => act(stamp),
            onMouseEnter: () => {
              if (pending !== undefined) setHover(stamp)
            },
          }, String(cell.day))
        })))
    }

    function FilterRow({ state, t, onChange, onReset }) {
      const [open, setOpen] = useState(null)
      const filters = state.filters
      const workspaces = state.workspaces ?? state.payload?.workspaces ?? []
      const workspace = workspaces.find(space => space.id === filters.workspaceId)
      const timeLabels = {
        all: t.filters.timeAll,
        today: t.filters.timeToday,
        week: t.filters.timeWeek,
        month: t.filters.timeMonth,
        half: t.filters.timeHalf,
      }
      const archivedLabels = { all: t.filters.archivedAll, no: t.filters.archivedNo, yes: t.filters.archivedYes }
      const hitLabels = {
        all: t.filters.hitAll,
        user: t.filters.hitUser,
        assistant: t.filters.hitAssistant,
        thinking: t.filters.hitThinking,
        tool: t.filters.hitTool,
      }
      const kindLabels = {
        all: t.filters.kindAll,
        code: t.filters.kindCode,
        doc: t.filters.kindDoc,
        config: t.filters.kindConfig,
      }

      useEffect(() => {
        if (open === null) return undefined
        const onDown = (event) => {
          const target = event.target
          if (target !== null && typeof target.closest === 'function' && target.closest('[data-dgs-menu]') !== null) return
          setOpen(null)
        }
        const onKey = (event) => {
          if (event.key === 'Escape' && !event.isComposing) {
            event.preventDefault()
            setOpen(null)
          }
        }
        document.addEventListener('mousedown', onDown, true)
        document.addEventListener('keydown', onKey, true)
        return () => {
          document.removeEventListener('mousedown', onDown, true)
          document.removeEventListener('keydown', onKey, true)
        }
      }, [open])

      const pick = (patch) => {
        setOpen(null)
        onChange({ ...filters, ...patch })
      }
      const toggle = (key) => setOpen(current => (current === key ? null : key))

      const moreActive = filters.hit !== 'all' || filters.kind !== 'all'
      const timeActive = filters.time !== 'all' || filters.from !== undefined
      const timeValue = filters.from !== undefined && filters.to !== undefined
        ? (new Date(filters.from).toDateString() === new Date(filters.to).toDateString()
          ? t.filters.calendarDay(new Date(filters.from))
          : `${t.filters.calendarDay(new Date(filters.from))} – ${t.filters.calendarDay(new Date(filters.to))}`)
        : filters.time === 'all'
          ? t.filters.valueAll
          : timeLabels[filters.time]
      const valueLabel = (label, value) => `${label}${t.filters.colon}${value}`

      const resetItem = () => h('button', {
        type: 'button',
        className: 'dgs-menu-item',
        onClick: () => {
          setOpen(null)
          onReset()
        },
      }, h('span', { className: 'dgs-menu-item-text' }, t.filters.clear))

      const menuOf = (key) => {
        if (key === 'scope') {
          return h(MenuGroup, {
            items: [{ value: undefined, label: t.filters.allWorkspaces },
              ...workspaces.map(space => ({ value: space.id, label: space.title }))],
            value: filters.workspaceId,
            onPick: (value) => pick({ workspaceId: value }),
          })
        }
        if (key === 'time') {
          return h('div', { className: 'dgs-time-menu' },
            h('div', { className: 'dgs-time-presets' },
              ['all', 'today', 'week', 'month', 'half'].map(value => h('button', {
                key: value,
                type: 'button',
                className: 'dgs-menu-item',
                'data-active': String(filters.time === value && filters.from === undefined),
                onClick: () => pick({ time: value, from: undefined, to: undefined }),
              }, h('span', { className: 'dgs-menu-item-text' }, timeLabels[value])))),
            h(Calendar, {
              t,
              from: filters.from,
              to: filters.to,
              onSelect: (start, end) => pick({ time: 'all', from: start, to: end + 86_400_000 - 1 }),
            }))
        }
        if (key === 'archived') {
          return h(React.Fragment, null,
            h(MenuGroup, {
              items: ['all', 'no', 'yes'].map(value => ({ value, label: archivedLabels[value] })),
              value: filters.archived,
              onPick: (value) => pick({ archived: value }),
            }))
        }
        return h(React.Fragment, null,
          h(MenuGroup, {
            title: t.filters.hit,
            items: ['all', 'user', 'assistant', 'thinking', 'tool'].map(value => ({ value, label: hitLabels[value] })),
            value: filters.hit,
            onPick: (value) => pick({ hit: value }),
          }),
          h('div', { className: 'dgs-menu-sep' }),
          h(MenuGroup, {
            title: t.filters.kind,
            items: ['all', 'code', 'doc', 'config'].map(value => ({ value, label: kindLabels[value] })),
            value: filters.kind,
            onPick: (value) => pick({ kind: value }),
          }),
          h('div', { className: 'dgs-menu-sep' }),
          resetItem())
      }

      const button = (key, icon, label, active, wide) => h('div', { className: 'dgs-filter-wrap', 'data-dgs-menu': 'true' },
        h('button', {
          type: 'button',
          className: 'dgs-filter',
          'data-active': String(active),
          'data-open': String(open === key),
          'aria-expanded': open === key,
          onClick: () => toggle(key),
        },
        icon,
        h('span', { className: 'dgs-filter-text' }, label),
        h(CaretIcon, { up: open === key, size: 12 })),
        open === key
          ? h('div', {
            className: wide === true ? 'dgs-filter-menu dgs-filter-menu-wide' : 'dgs-filter-menu',
          }, menuOf(key))
          : null)

      return h('div', { className: 'dgs-filters' },
        button('scope', h(IconFolder), valueLabel(t.filters.workspace, workspace?.title ?? t.filters.valueAll), filters.workspaceId !== undefined),
        button('time', h(IconCalendar), valueLabel(t.filters.time, timeValue), timeActive, true),
        // Archiving only applies to Sessions, so the control rides along on the
        // tabs that can show them.
        state.tab === 'sessions' || state.tab === 'all'
          ? button('archived', h(IconArchive), valueLabel(t.filters.archived, archivedLabels[filters.archived]), filters.archived !== 'all')
          : null,
        button('more', h(IconSliders), t.filters.more, moreActive))
    }

    function SearchChrome({ state, t, ctx }) {
      const inputRef = useRef(null)
      const listRef = useRef(null)
      const keyboardMove = useRef(false)
      const resultScroll = useRef(0)
      const keyboardInput = useRef(true)
      const { query, tab, payload, cursor, detail } = state
      const narrowed = filtersActive(state.filters)
      // Display deduplicated counts everywhere, but keep the raw rows for page offsets.
      const visibleFiles = useMemo(() => uniqueFiles(payload?.files ?? []), [payload?.files])
      const groups = useMemo(
        () => groupItems(payload, tab, narrowed, visibleFiles),
        [payload, tab, narrowed, visibleFiles],
      )
      const rows = useMemo(() => flatten(groups), [groups])
      const counts = useMemo(() => {
        const totals = payload?.totals ?? {}
        const sessions = totals.sessions ?? payload?.sessionTotal ?? 0
        const loaded = payload?.files ?? []
        const files = Math.max(0, (totals.files ?? 0) - loaded.length) + visibleFiles.length
        const resources = totals.resources ?? payload?.resources?.length ?? 0
        const settings = totals.settings ?? payload?.settings?.length ?? 0
        return { sessions, files, resources, settings,
          all: payload?.scope === 'all' ? sessions + files + (narrowed ? 0 : resources + settings) : 0 }
      }, [payload, narrowed, visibleFiles])

      useLayoutEffect(() => {
        resultScroll.current = 0
        if (listRef.current) listRef.current.scrollTop = 0
      }, [query, tab, state.filters])

      useLayoutEffect(() => {
        if (listRef.current) listRef.current.scrollTop = detail ? 0 : resultScroll.current
      }, [detail])

      useEffect(() => {
        if (inputRef.current) inputRef.current.focus()
      }, [])

      useEffect(() => {
        if (!keyboardMove.current) return
        keyboardMove.current = false
        const node = listRef.current
        if (!node) return
        const active = node.querySelector('[data-active="true"]')
        if (active && typeof active.scrollIntoView === 'function') active.scrollIntoView({ block: 'nearest' })
      }, [cursor])

      // Returning from a detail view must give the keys back to the input.
      useEffect(() => {
        if (detail === undefined) inputRef.current?.focus()
      }, [detail])

      const activate = useCallback((row) => {
        if (row === undefined) return
        activateItem(row.item, ctx, t)
      }, [ctx, t])

      const rerun = useCallback((nextFilters) => {
        engine.detailId++
        store.set({ filters: nextFilters, cursor: 0, detail: undefined })
        const text = store.get().query
        if (text.trim().length > 0) void runSearch(text)
        // The filter menu closes after a pick; without this the focused menu
        // button eats the arrow keys. Pointer picks leave focus where the
        // user clicked instead of lighting the search field.
        if (keyboardInput.current) inputRef.current?.focus()
      }, [])

      const clearFilters = useCallback(() => rerun({ ...EMPTY_FILTERS }), [rerun])
      const applyFilters = useCallback((next) => rerun(next), [rerun])

      const clearQuery = useCallback(() => {
        setQuery('')
        inputRef.current?.focus()
      }, [])

      const goBack = useCallback(() => {
        const current = store.get()
        if (current.detail) leaveDetail()
        else if (current.query) clearQuery()
      }, [clearQuery])

      // A click on a result may leave focus on the document body. Listen only
      // while this page is mounted and let an open filter handle Escape first.
      useEffect(() => {
        const onEscape = event => {
          if (!event.metaKey && !event.ctrlKey && !event.altKey) keyboardInput.current = true
          if (event.key !== 'Escape' || event.defaultPrevented || engine.composing ||
              event.isComposing || event.keyCode === 229 || event.repeat) return
          const page = inputRef.current?.closest('.dgs-page')
          if (!page?.getClientRects().length || store.get().surface !== 'page') return
          if (event.target !== document.body && !page.contains(event.target)) return
          event.preventDefault()
          goBack()
        }
        const onPointer = () => { keyboardInput.current = false }
        document.addEventListener('keydown', onEscape)
        document.addEventListener('pointerdown', onPointer, true)
        return () => {
          document.removeEventListener('keydown', onEscape)
          document.removeEventListener('pointerdown', onPointer, true)
        }
      }, [goBack])

      const onKeyDown = useCallback((event) => {
        if (engine.composing || event.nativeEvent?.isComposing || event.keyCode === 229) return
        if (detail || event.target.closest?.('button')) return
        if (event.defaultPrevented) return
        if (event.key === 'ArrowDown') {
          event.preventDefault()
          keyboardMove.current = cursor < rows.length - 1
          store.patch(current => ({ cursor: Math.min(Math.max(0, rows.length - 1), current.cursor + 1) }))
          return
        }
        if (event.key === 'ArrowUp') {
          event.preventDefault()
          keyboardMove.current = cursor > 0
          store.patch(current => ({ cursor: Math.max(0, current.cursor - 1) }))
          return
        }
        if (event.key === 'Enter') {
          event.preventDefault()
          if (detail !== undefined) return
          activate(rows[cursor])
          return
        }
        if (event.key === 'Tab') {
          event.preventDefault()
          const at = TABS.indexOf(tab)
          const step = event.shiftKey ? -1 : 1
          switchTab(TABS[(at + step + TABS.length) % TABS.length])
          return
        }
      }, [activate, cursor, detail, rows, tab])

      const status = state.index ?? payload?.status
      const progress = status?.progress
      const indexing = status?.phase === 'syncing' || status?.phase === 'loading'

      const backLabel = detail?.parent ? t.backFile : detail ? t.backResults : t.backSearch
      const detailTitle = detail && (detail.item.relPath || detail.item.title || detail.item.plugin || detail.item.sessionId)
      return h(React.Fragment, null,
        h('div', { className: 'dgs-page-head' },
          h('h1', { className: 'dgs-page-title' }, t.title),
          h('a', { className: 'dgs-btn dgs-btn-sm dgs-github', href: 'https://github.com/Zeroux789/dsh-pinpoint-search',
            target: '_blank', rel: 'noopener noreferrer', title: t.github, 'aria-label': t.github },
            h(GitHubIcon)),
          h('button', { className: 'dgs-btn dgs-btn-sm', type: 'button', onClick: () => showManager() },
            h(ManageIcon), manageCopy(t).title)),
        h('div', { className: 'dgs-seg' },
          TABS.map((key) => h('button', {
            key,
            type: 'button',
            className: 'dgs-seg-btn',
            'data-active': String(tab === key),
            'aria-pressed': tab === key,
            onClick: () => {
              switchTab(key)
              // Keyboard activation hands focus back so arrows/Enter keep
              // driving the results; a pointer click leaves the search field
              // unfocused so it does not light up.
              if (keyboardInput.current) inputRef.current?.focus()
            },
          },
          h('span', null, t.tabs[key]),
          counts[key] > 0 ? h('span', { className: 'dgs-seg-count' }, String(counts[key])) : null))),
        h('div', { className: 'dgs-search' },
          h(SearchIcon, { size: 16 }),
          h('input', {
            ref: inputRef,
            className: 'dgs-input',
            value: query,
            placeholder: t.placeholder,
            onCompositionStart: () => { engine.composing = true },
            onCompositionEnd: event => { engine.composing = false; setQuery(event.target.value) },
            onChange: (event) => setQuery(event.target.value),
            onKeyDown,
            spellCheck: false,
            autoComplete: 'off',
            'aria-label': t.title,
          }),
          query.length > 0
            ? h('button', {
              className: 'dgs-icon-btn dgs-clear-btn',
              'aria-label': t.clear,
              type: 'button',
              title: t.clear,
              onClick: clearQuery,
            }, h(CloseIcon, { size: 15 }))
            : null),
        h('div', { className: 'dgs-page-nav' },
          detail || query.length > 0 ? h('button', {
            className: 'dgs-link dgs-return', type: 'button',
            title: backLabel + ' (Esc)', 'aria-label': backLabel, onClick: goBack,
          }, h(IconBack, { size: 14 }), t.back) : null,
          detail !== undefined
            ? h('h2', { className: 'dgs-detail-head', title: detailTitle,
                style: ['setting', 'setting-ui', 'plugin', 'resource'].includes(detail.item?.kind) ? { userSelect: 'text' } : undefined }, detailTitle)
            : h('div', { className: 'dgs-status' },
              h('span', null, query.trim().length === 0
                ? t.filters.statusIdle
                : state.pending ? t.searching
                : payload?.scope === 'all' && narrowed ? `${t.tabs.sessions} ${counts.sessions} · ${t.tabs.files} ${counts.files}`
                : payload?.scope && payload.scope !== 'all'
                  ? `${t.tabs[tab]} ${counts[tab]}`
                  : t.filters.statusHits(counts.sessions, counts.files, counts.resources, counts.settings)),
              h('span', { className: 'dgs-status-right' }, indexing
                ? t.indexHint(progress?.done ?? 0, progress?.total ?? 0)
                : status ? t.filters.indexed(status.indexed) : '')),
          detail !== undefined || tab === 'resources' || tab === 'settings'
            ? null
            : h(FilterRow, { state, t, onChange: applyFilters, onReset: clearFilters })),
        h('div', {
          className: 'dgs-body',
          ref: listRef,
          role: detail ? 'region' : 'listbox',
          onScroll: event => { if (!detail) resultScroll.current = event.currentTarget.scrollTop },
          onKeyDown,
        }, h(SearchBody, { state, t, ctx, groups, counts })),
        state.notice
          ? h('div', { className: 'dgs-notice' },
            h('span', null, state.notice),
            h('button', { className: 'dgs-link', type: 'button', onClick: () => store.set({ notice: undefined }) }, t.close))
          : null,
        h('div', { className: 'dgs-footer' },
          h('span', null, detail ? t.detailKeys : query ? t.keyboardHint : t.idleKeys),
          ['thinking', 'other'].includes(detail?.result?.scope) ? h('span', null, t.previewHint)
            : !detail && !query && status?.runtime ? h('span', null, runtimeLabel(status.runtime)) : null))
    }

    /**
     * Sits in a Session-scoped header seat and does two jobs:
     *  - reports its own measured position, so floating surfaces land inside
     *    the conversation area instead of over the window title bar;
     *  - its unmount means the Session or the panel changed, which closes the
     *    floating window and drops stale find highlights.
     */
    function SessionWatcher({ sessionId }) {
      const ref = useRef(null)
      useLayoutEffect(() => {
        mountedSession = sessionId
        const measure = () => {
          const node = ref.current
          if (!node) return
          try {
            const rect = node.getBoundingClientRect()
            if (rect.bottom <= 0) return
            // The utilities seat sits left of the header's own action buttons;
            // step right by that gap so the bar hugs the content edge.
            const baseRight = rect.right > window.innerWidth * 0.5
              ? Math.round(window.innerWidth - rect.right)
              : ANCHOR_FALLBACK.right
            const right = Math.max(20, baseRight - 50)
            const top = Math.round(rect.bottom + CONTENT_TOP_GAP)
            const current = store.get().anchor
            if (current.top !== top || current.right !== right) store.set({ anchor: { top, right } })
          } catch {
            // A detached node keeps the last measured anchor.
          }
        }
        measure()
        window.addEventListener('resize', measure)
        const timer = setInterval(measure, 700)
        return () => {
          window.removeEventListener('resize', measure)
          clearInterval(timer)
          if (mountedSession === sessionId) mountedSession = undefined
          const old = finder
          if (old?.id === sessionId) setTimeout(() => {
            if (finder === old && mountedSession !== sessionId) stopFind()
          }, 0)
        }
      }, [sessionId])
      return h('span', {
        ref,
        'data-dgs-ui': 'anchor',
        'aria-hidden': true,
        style: { display: 'inline-block', width: 1, height: 1, opacity: 0, pointerEvents: 'none' },
      })
    }

    function SearchPage({ ctx }) {
      const state = useStore()
      const t = copyOf(ctx)
      useLayoutEffect(() => {
        // Entering the page also refreshes a stale result set.
        openSearch('page')
      }, [])
      return h(React.Fragment, null,
        h('style', { key: 'dgs-style' }, STYLE),
        h('div', { className: 'dgs-page', 'data-dgs-ui': 'page' },
          h('div', { className: 'dgs-page-inner' },
            h(SearchChrome, { state, t, ctx }))))
    }

    // The header can stay mounted when another session view is selected.
    // Only expose the overlay while its own main transcript is visible.
    function FindBar({ ctx }) {
      const state = useStore()
      const sessionId = state.find.sessionId
      const [visible, setVisible] = useState(false)
      useLayoutEffect(() => {
        if (!sessionId) return
        let frame
        const check = () => {
          frame = undefined
          setVisible(mountedSession === sessionId && Boolean(mainFlow()))
        }
        const schedule = () => {
          if (frame === undefined) frame = requestAnimationFrame(check)
        }
        const observer = new MutationObserver(schedule)
        observer.observe(document.body, { childList: true, subtree: true, attributes: true,
          attributeFilter: ['hidden', 'inert', 'aria-hidden', 'data-active', 'aria-selected'] })
        check()
        schedule()
        window.addEventListener('resize', schedule)
        return () => {
          observer.disconnect()
          window.removeEventListener('resize', schedule)
          if (frame !== undefined) cancelAnimationFrame(frame)
        }
      }, [sessionId])
      useEffect(() => {
        if (!state.sidebarNotice) return
        const timer = setTimeout(() => store.set({ sidebarNotice: undefined }), 6500)
        return () => clearTimeout(timer)
      }, [state.sidebarNotice])
      if (state.sidebarNotice) {
        const t = copyOf(ctx)
        return h(React.Fragment, null, h('style', null, STYLE),
          h('div', { className: 'dgs-find dgs-notice', role: 'status',
            style: { bottom: 24, left: '50%', transform: 'translateX(-50%)', boxShadow: 'var(--floating)' } },
          h('span', null, state.sidebarNotice),
          h('button', { type: 'button', className: 'dgs-link',
            onClick: () => layoutService(ctx)?.selectPanel?.(PANEL_ID) }, t.back),
          h('button', { type: 'button', className: 'dgs-link',
            onClick: () => store.set({ sidebarNotice: undefined }) }, t.close)))
      }
      if (!visible || !sessionId || mountedSession !== sessionId) return null
      return h(FindControls, { key: sessionId, state, t: copyOf(ctx) })
    }

    function FindControls({ state, t }) {
      const [draft, setDraft] = useState(null)
      const editing = draft !== null
      const input = useRef(null)
      const magnifier = useRef(null)
      useLayoutEffect(() => {
        if (editing) {
          input.current?.focus()
          input.current?.select()
        }
      }, [editing])

      const finish = () => {
        setDraft(null)
        magnifier.current?.focus()
      }
      const submit = () => {
        if (!editing) setDraft(state.find.query)
        else if (searchCurrentSession(state.find.sessionId, draft)) finish()
        else input.current?.focus()
      }
      return h(React.Fragment, null,
        h('style', { key: 'dgs-style' }, STYLE),
        h('div', {
          className: 'dgs-find',
          'data-dgs-ui': 'find',
          role: 'search',
          style: { top: String(state.anchor.top) + 'px', right: String(state.anchor.right + 48) + 'px' },
        },
          h('button', { type: 'button', className: 'dgs-icon-btn', ref: magnifier,
            title: editing ? t.findSubmit : t.findEdit, 'aria-label': editing ? t.findSubmit : t.findEdit,
            onClick: submit }, h(SearchIcon, { size: 14 })),
          editing ? h('input', {
            ref: input, className: 'dgs-find-input', value: draft,
            'aria-label': t.findEdit, placeholder: t.findEdit, maxLength: 256,
            spellCheck: false, autoComplete: 'off',
            onChange: event => setDraft(event.target.value),
            onKeyDown: event => {
              event.stopPropagation()
              if (event.nativeEvent?.isComposing || event.keyCode === 229) return
              if (event.key === 'Enter' || event.key === 'Escape') {
                event.preventDefault()
                if (event.key === 'Escape') finish()
                else submit()
              }
            },
          }) : h('span', { className: 'dgs-find-query', title: state.find.query }, state.find.query),
          !editing && h('span', { className: 'dgs-find-count', 'aria-live': 'polite' },
            state.find.total > 0 ? `${state.find.index}/${state.find.total}` : state.find.note === t.findNone ? '0/0' : '…'),
          !editing && state.find.note && !state.find.excerpt ? h('span', { className: 'dgs-find-note' }, state.find.note) : null,
          !editing && state.find.excerpt ? h('div', { className: 'dgs-excerpt', role: 'status' },
            h('div', { className: 'dgs-find-note' }, state.find.note),
            h(Highlight, state.find.excerpt)) : null,
          !editing && h('button', {
            className: 'dgs-icon-btn',
            type: 'button',
            disabled: !state.find.total,
            title: t.findPrev,
            'aria-label': t.findPrev,
            onClick: () => stepFind(-1),
          }, h(CaretIcon, { up: true })),
          !editing && h('button', {
            className: 'dgs-icon-btn',
            type: 'button',
            disabled: !state.find.total,
            title: t.findNext,
            'aria-label': t.findNext,
            onClick: () => stepFind(1),
          }, h(CaretIcon, {})),
          h('button', {
            className: 'dgs-icon-btn',
            type: 'button',
            title: editing ? t.findCancel : t.findClose,
            'aria-label': editing ? t.findCancel : t.findClose,
            onClick: editing ? finish : stopFind,
          }, h(CloseIcon, { size: 13 }))))
    }

    const MANAGEMENT = {
      zh: {
        title: '会话管理', deleteSession: '永久删除会话', delete: '永久删除', archive: '归档', restore: '恢复',
        all: '全部', active: '未归档', archived: '已归档', filter: '搜索工作区、标题、目录或会话 ID',
        unassigned: '未关联工作区', selectGroup: name => '全选 ' + name, singleConfirm: '永久删除会话？',
        blank: '空白会话', untitled: '未命名会话', showBlank: n => '显示空白会话（' + n + '）',
        deleteScope: '将删除会话的全部消息、日志和专属目录内的文件。项目文件不受影响。',
        irreversible: '删除后无法恢复。',
        subagent: '子代理', side: '侧边对话', orphan: '父会话已缺失',
        deleteCounts: (n, agents, sides) => '将永久删除 ' + n + ' 个会话、' + agents + ' 个子代理和 ' + sides + ' 个侧边对话。',
        anomaly: '关联异常 · 只读', locked: '会话写锁被占用',
        childFailure: (name, reason, size) => '关联会话「' + name + '」处理失败（' + reason + '），本组 ' + size + ' 个会话均未删除。',
        rollbackFailed: '部分目录未能还原，请重启 DSH 重试恢复并检查插件日志。',
        recoveryPending: '本组会话尚未恢复完整，暂不能永久删除。请重启 DSH 重试恢复。',
        refreshFailed: '侧栏同步失败，请重新加载会话列表。',
        select: '全选筛选结果', cancel: '取消', reload: '刷新', empty: '没有符合条件的会话',
        count: (picked, total) => '已选 ' + picked + ' / ' + total,
        confirm: n => '永久删除这 ' + n + ' 个会话？',
        warning: '将删除所选会话的本地日志和专属目录，无法撤销。项目文件不受影响。',
        type: n => '请只输入数字 ' + n + '，再点击「永久删除」', done: (ok, fail) => '已完成 ' + ok + ' 个，失败 ' + fail + ' 个',
        partial: '会话已移除，但临时目录、缓存或工作区记录可能未清理完毕。', busy: '会话正在运行或等待交互',
        expired: '列表已过期，请刷新后重试。', changed: '会话已变更，请刷新后重试。',
        occupied: '会话仍被占用，请稍后重试。', unsafe: '无法确认会话目录归属，已跳过。',
        hostVersion: '无法确认宿主版本或版本过低，永久删除已停用。最低要求为 DSH 0.4.0-rc.2。',
        unsupported: '需要 DSH 0.4.0-rc.2 或更高版本及受支持的本地 JSONL 存储。', invalid: '所选会话已失效，请刷新后重试。',
      },
      en: {
        title: 'Manage sessions', deleteSession: 'Permanently delete session', delete: 'Delete permanently',
        archive: 'Archive', restore: 'Restore', all: 'All', active: 'Unarchived', archived: 'Archived',
        filter: 'Filter by workspace, title, directory or session ID', select: 'Select all filtered',
        unassigned: 'No workspace', selectGroup: name => 'Select all in ' + name, singleConfirm: 'Delete session?',
        blank: 'Blank session', untitled: 'Untitled session', showBlank: n => 'Show blank sessions (' + n + ')',
        deleteScope: 'This removes the messages, logs and files in each session directory. Project files are kept.',
        irreversible: 'This cannot be undone.',
        subagent: 'Subagent', side: 'Side conversation', orphan: 'Parent missing',
        deleteCounts: (n, agents, sides) => 'Permanently deleting ' + n + (n === 1 ? ' session, ' : ' sessions, ') +
          agents + (agents === 1 ? ' subagent and ' : ' subagents and ') +
          sides + (sides === 1 ? ' side conversation.' : ' side conversations.'),
        anomaly: 'Invalid relationship · Read-only', locked: 'Session write lock in use',
        childFailure: (name, reason, size) => 'Linked session “' + name + '” failed (' + reason + '). All ' + size + ' sessions were kept.',
        rollbackFailed: 'Could not restore all directories. Restart DSH to retry recovery and check the plugin log.',
        recoveryPending: 'Recovery is incomplete for this group. Restart DSH to retry before deleting it.',
        refreshFailed: 'Could not refresh the sidebar. Reload the session list.',
        cancel: 'Cancel', reload: 'Refresh', empty: 'No matching sessions', count: (n, total) => n + ' / ' + total + ' selected',
        confirm: n => 'Permanently delete ' + n + (n === 1 ? ' session?' : ' sessions?'),
        warning: 'This permanently removes the selected local logs and session directories. Project files are unaffected.',
        type: n => 'Enter only the number ' + n + ', then click “Delete permanently”', done: (ok, fail) => ok + ' completed, ' + fail + ' failed',
        partial: 'Sessions were removed but temporary folder, cache or workspace cleanup may be incomplete.',
        busy: 'Session is running or waiting for input.', expired: 'List expired. Refresh and retry.',
        changed: 'Session changed. Refresh and retry.', occupied: 'Session still in use. Try again later.',
        hostVersion: 'Permanent deletion disabled. DSH version unknown or older than 0.4.0-rc.2.',
        unsafe: 'Could not verify the session directory.', unsupported: 'Requires DSH 0.4.0-rc.2 or later and supported local JSONL storage.',
        invalid: 'Selection is stale. Refresh and retry.',
      },
    }

    function manageCopy(t) {
      return MANAGEMENT[t.lang] ?? MANAGEMENT.en
    }

    function showManager(target = {}) {
      if (!store.get().manager) store.set({ manager: target })
    }

    async function manageRequest(body) {
      const response = await fetch(ROUTE + '/manage', { method: 'POST', headers: HEADERS, body: JSON.stringify(body) })
      if (!response.ok) throw new Error('HTTP ' + response.status)
      const data = await response.json()
      if (!data.ok) throw new Error(data.error)
      return data
    }

    function managementGroups({ rows, workspaces = [] }, scope, query, showBlank, m) {
      const needle = query.trim().toLowerCase()
      const groups = new Map(workspaces.map(space => [space.id, { ...space, rows: [] }]))
      const unassigned = { rows: [] }
      let blankCount = 0
      const matches = text => text?.toLowerCase().includes(needle)
      for (const row of rows) {
        if (scope !== 'all' && row.archived !== (scope === 'archived')) continue
        const group = groups.get(row.workspaceId) ?? unassigned
        const descendants = row.descendants ?? []
        const blank = row.blank && !descendants.length && !row.anomaly && !row.recoveryPending
        const title = row.title || (blank ? m.blank : m.untitled)
        if (needle && ![group.title, group.path, ...(group.directories ?? []), title, row.cwd, row.id].some(matches)
          && !descendants.some(child => [child.title, child.cwd, child.id].some(matches))) continue
        // A parent with child records is never an empty conversation.
        if (blank && needle !== row.id.toLowerCase()) {
          blankCount++
          if (!showBlank) continue
        }
        group.rows.push({ ...row, title, descendants })
      }
      return { groups: [...groups.values(), unassigned].filter(group => group.rows.length), blankCount }
    }

    // DSH calls run() without a DOM event, while the native menu is exiting.
    function deleteAnchor(label, opener) {
      const doc = globalThis.document
      const items = doc?.querySelectorAll?.('[data-context-menu] [role="menuitem"]') ?? []
      const item = [...items].find(node => node.textContent.trim() === label && node.getClientRects().length)
      const event = globalThis.window?.event
      if (!item && event?.clientX && event.clientY) {
        return { left: event.clientX, top: event.clientY, bottom: event.clientY }
      }
      const rect = (item ?? opener)?.getBoundingClientRect?.()
      if (rect?.width && rect.height) {
        return { left: rect.left, top: rect.top, bottom: rect.bottom }
      }
      return { left: 16, top: 48, bottom: 48 }
    }

    function placeConfirmation(dialog, anchor, width, height) {
      const gap = 6
      const clamp = (value, max) => Math.max(10, Math.min(value, max - 10))
      const below = anchor.bottom + gap
      const top = below + dialog.offsetHeight + 10 <= height ? below : anchor.top - dialog.offsetHeight - gap
      dialog.style.left = clamp(anchor.left, width - dialog.offsetWidth) + 'px'
      dialog.style.top = clamp(top, height - dialog.offsetHeight) + 'px'
    }

    function toggleMembers(previous, ids, include) {
      const next = new Set(previous)
      for (const id of ids) {
        if (include) next.add(id)
        else next.delete(id)
      }
      return next
    }

    function invalidateSearch(removed) {
      if (finder && removed.includes(finder.id)) stopFind()
      const { query, surface } = store.get()
      cancelSearch()
      engine.detailId++
      store.set({ detail: undefined, payload: undefined, paging: false, pending: false })
      if (surface === 'page' && query.trim()) void runSearch(query)
    }

    // DSH keeps durable child summaries after api-session/removed. Reconcile
    // the retained child views and pull one fresh baseline after the entire batch.
    async function syncDeletion(ctx, result, previous) {
      const sessions = ctx?.sessions
      if (!sessions?.refresh) return
      const removed = new Set(result?.removed ?? [])
      const workspace = workspaceService(ctx)
      const layout = layoutService(ctx)
      const activePanel = () => layout?.panelInfo?.getSnapshot?.()?.activePanelId
      let failed = false
      for (const id of removed) {
        try { sessions.binding?.(id)?.session?.handleRemoved?.(true) }
        catch { failed = true }
      }
      if (removed.has(workspace?.mainReference?.sessionId) && workspace.clearMain) {
        try {
          // clearMain also selects the conversation panel. Preserve
          // the visible search/settings page while dropping a hidden reference.
          const panel = activePanel()
          workspace.clearMain()
          if (panel != null) layout.selectPanel(panel)
        } catch { failed = true }
      }
      if (sessions.list?.getSnapshot()?.state === 'loading') await sessions.refresh()
      await sessions.refresh()
      const snapshot = sessions.list?.getSnapshot()
      if (failed || snapshot?.state === 'error') throw new Error('refreshFailed')
      if (!previous || activePanel() != null || !result?.detached?.includes(previous) || !snapshot?.byId?.[previous]) return
      const current = workspace?.mainReference?.sessionId ?? mountedSession
      // A user-initiated switch during the request always wins.
      if (!current || current === previous) workspace?.openSession?.(previous)
    }

    function ManagerOverlay({ ctx }) {
      const { manager } = useStore()
      return manager ? h(ManagerDialog, { ctx, target: manager, t: copyOf(ctx) }) : null
    }

    function ManagerDialog({ ctx, target, t }) {
      const m = manageCopy(t)
      const single = Boolean(target.sessionId)
      const ref = useRef(null)
      const [list, setList] = useState({ rows: [] })
      const [query, setQueryText] = useState('')
      const [scope, setScope] = useState('all')
      const [showBlank, setShowBlank] = useState(single)
      const [limits, setLimits] = useState(new Map())
      const [collapsed, setCollapsed] = useState(new Set())
      const [branches, setBranches] = useState(new Map())
      const [selected, setSelected] = useState(new Set())
      const [confirming, setConfirming] = useState(single)
      const [typed, setTyped] = useState('')
      const [busy, setBusy] = useState(false)
      const [notice, setNotice] = useState('')
      const [errors, setErrors] = useState(new Map())
      const { groups, blankCount } = useMemo(() => managementGroups(list, scope, query, showBlank, m),
        [list, scope, query, showBlank, m])
      const visibleRows = groups.flatMap(group => group.rows)
      const rows = visibleRows.filter(row => !row.anomaly)
      const chosenForAction = row => selected.has(row.id) && (!confirming || !row.recoveryPending)
      const picked = rows.filter(chosenForAction)
      const children = confirming ? picked.flatMap(row => row.descendants) : []
      const sideCount = children.filter(child => child.origin === 'side').length
      const subagentCount = children.length - sideCount
      const all = rows.length > 0 && rows.length === picked.length
      const canDelete = !list.deletionIssue && (picked.length === 1 || (picked.length > 1 && typed.trim() === String(picked.length)))
      const message = code => Object.hasOwn(m, code) && typeof m[code] === 'string' ? m[code] : code
      const close = () => store.set({ manager: undefined })
      const reset = () => {
        setSelected(new Set()); setLimits(new Map()); setCollapsed(new Set()); setBranches(new Map()); setTyped('')
      }
      const locked = busy && (!single || Boolean(list.ticket))
      const cancel = () => {
        if (locked) return
        if (single || !confirming) close()
        else { setConfirming(false); setTyped('') }
      }

      async function reload(failed = [], note = '', refreshTitles) {
        setBusy(true)
        setNotice(note)
        try {
          const next = await manageRequest({ action: 'list', sessionId: target.sessionId, refreshTitles })
          setList(next)
          if (failed.length) { setCollapsed(new Set()); setLimits(new Map()); setBranches(new Map()) }
          setSelected(new Set(single ? [target.sessionId] : failed.filter(row => row.reason !== 'changed').map(row => row.id)))
          setErrors(new Map(failed.map(row => [row.id, row.child
            ? m.childFailure(row.child, message(row.reason), row.size) : message(row.reason)])))
          setTyped('')
          setConfirming(single)
        } catch (error) {
          setList({ rows: [] })
          setNotice([note, message(error.message)].filter(Boolean).join(' · '))
        } finally { setBusy(false) }
      }

      useLayoutEffect(() => {
        const dialog = ref.current
        dialog.showModal()
        if (!single) return () => dialog.close()
        const position = () => placeConfirmation(dialog, target.anchor, window.innerWidth, window.innerHeight)
        position()
        const observer = new ResizeObserver(position)
        observer.observe(dialog)
        window.addEventListener('resize', position)
        return () => {
          observer.disconnect()
          window.removeEventListener('resize', position)
          dialog.close()
        }
      }, [])
      useEffect(() => { void reload() }, [])

      async function recoverList(action, result, note, previous) {
        let synced = true
        if (action === 'delete') {
          try { await syncDeletion(ctx, result, previous) }
          catch { synced = false; note += ' · ' + m.refreshFailed }
        }
        if (single && synced && result && !result.failed.length && !result.warnings.length) return close()
        await reload(result?.failed ?? [], note)
      }

      async function applyAction(action) {
        if (busy || (action === 'delete' && (!confirming || !canDelete))) return
        const ids = picked.filter(row => action === 'delete' || row.archived === (action === 'restore')).map(row => row.id)
        if (!ids.length) return
        const previous = ctx && (workspaceService(ctx)?.mainReference?.sessionId ?? mountedSession)
        setBusy(true)
        try {
          const result = await manageRequest({ action, ticket: list.ticket, ids,
            confirmed: action === 'delete' ? ids.length : undefined,
            confirmedSubagents: action === 'delete' ? subagentCount : undefined,
            confirmedSides: action === 'delete' ? sideCount : undefined })
          invalidateSearch(result.removed)
          const summary = m.done(ids.length - result.failed.length, result.failed.length)
          await recoverList(action, result, summary + (result.warnings.length ? ' · ' + m.partial : ''), previous)
        } catch (error) {
          await recoverList(action, undefined, message(error.message), previous)
        } finally { setBusy(false) }
      }

      const button = (label, onClick, disabled = false, style = '') => h('button', {
        type: 'button', className: 'dgs-btn ' + style, onClick, disabled: busy || disabled,
      }, label)
      if (single) {
        const row = rows.find(row => row.id === target.sessionId)
        const name = row?.title || (target.displayTitle !== target.sessionId && target.displayTitle) || m.untitled
        const error = [list.deletionIssue && message(list.deletionIssue), row?.recoveryPending ? m.recoveryPending : errors.get(target.sessionId), notice].filter(Boolean).join(' · ') ||
          (!busy && list.ticket && !row ? m.changed : '')
        return h(React.Fragment, null, h('style', null, STYLE),
          h('dialog', { ref, className: 'dgs-manager dgs-quick', 'aria-label': m.deleteSession,
            onCancel: event => { event.preventDefault(); cancel() },
            onClick: event => { if (event.target === event.currentTarget) cancel() },
            onKeyDown: event => event.stopPropagation() },
            h('div', { className: 'dgs-page' },
              h('strong', null, m.singleConfirm),
              h('span', { className: 'dgs-quick-title', title: name + '\n' + target.sessionId }, name),
              h('span', { className: 'dgs-quick-note' }, m.deleteScope),
              h('span', { className: 'dgs-danger' }, m.deleteCounts(1, subagentCount, sideCount)),
              h('span', { className: 'dgs-danger' }, m.irreversible),
              error ? h('span', { className: 'dgs-danger', role: 'status' }, error) : null,
              h('div', { className: 'dgs-manage-bar dgs-manage-actions' },
                h('button', { type: 'button', className: 'dgs-btn dgs-btn-sm', onClick: cancel, disabled: locked }, m.cancel),
                button(m.delete, event => { if (event.detail <= 1) void applyAction('delete') },
                  !canDelete, 'dgs-btn-sm dgs-danger')))))
      }

      function renderRow(row, group, depth = 0) {
        const child = depth > 0
        const total = row.descendants?.length ?? 0
        const sides = row.descendants?.filter(member => member.origin === 'side').length ?? 0
        const summary = [total > sides && m.subagent + ' ' + (total - sides), sides && m.side + ' ' + sides].filter(Boolean).join(' · ')
        const kind = row.origin === 'side' ? m.side : row.origin === 'subagent' ? m.subagent : undefined
        const open = confirming || (branches.get(row.id) ?? Boolean(query.trim() || errors.size))
        const meta = [formatStamp(row.createdAt, t.lang),
          row.anomaly ? m.anomaly : child ? kind : kind && kind + ' · ' + m.orphan,
          row.cwd !== group.path && row.cwd].filter(Boolean)
        const readonly = child || confirming || row.anomaly
        const problem = row.recoveryPending ? m.recoveryPending : errors.get(row.id)
        const label = h(readonly ? 'div' : 'label', {
          className: 'dgs-manage-row', key: row.id,
          style: depth > 1 ? { marginLeft: Math.min(depth - 1, 5) * 14 } : undefined,
        },
          readonly ? null : h('input', { type: 'checkbox', checked: selected.has(row.id), disabled: busy,
            onChange: () => setSelected(prev => toggleMembers(prev, [row.id], !prev.has(row.id))) }),
          h('span', { className: 'dgs-manage-text' },
            h('strong', { title: row.id }, row.title || m.untitled),
            h('span', { className: 'dgs-row-sub', title: row.cwd }, meta.join(' · ')),
            problem ? h('span', { className: 'dgs-danger', role: 'alert' }, problem) : null),
          !child && row.archived ? h('span', { className: 'dgs-badge dgs-badge-archived' }, m.archived) : null)
        if (child) return label
        const toggle = total && !confirming ? h('button', {
          type: 'button', className: 'dgs-subagent-toggle', 'aria-expanded': open,
          'aria-label': row.title + ' · ' + summary,
          onClick: () => setBranches(prev => new Map(prev).set(row.id, !open)),
        }, h(CaretIcon, { size: 12 }), summary) : null
        const depths = new Map()
        return h('div', { key: row.id },
          h('div', { className: 'dgs-manage-line' }, label, toggle),
          open && total ? h('div', { className: 'dgs-subagents' }, row.descendants.map(member => {
            const level = (depths.get(member.parentSession) ?? 0) + 1
            depths.set(member.id, level)
            return renderRow(member, group, level)
          })) : null)
      }

      function renderGroup(group) {
        const selectable = group.rows.filter(row => !row.anomaly)
        const chosen = selectable.filter(chosenForAction)
        const members = confirming ? chosen : group.rows
        if (!members.length) return null
        const name = group.title || group.path || m.unassigned
        const checked = selectable.length > 0 && chosen.length === selectable.length
        const open = !collapsed.has(group.id)
        const limit = limits.get(group.id) ?? 20
        return h('section', { key: group.id ?? 'no-workspace', className: 'dgs-workspace' },
          h('div', { className: 'dgs-workspace-head' },
            confirming ? null : h('input', { type: 'checkbox', checked, disabled: busy || !selectable.length,
              'aria-label': m.selectGroup(name),
              ref: node => { if (node) node.indeterminate = !checked && chosen.length > 0 },
              onChange: () => setSelected(prev => toggleMembers(prev, selectable.map(row => row.id), !checked)) }),
            h('button', { type: 'button', 'aria-expanded': open, title: group.path || name,
              onClick: () => setCollapsed(prev => toggleMembers(prev, [group.id], open)) },
              h(CaretIcon, { size: 12 }), h(IconFolder),
              h('span', { className: 'dgs-row-title-text' }, name),
              h('span', { className: 'dgs-row-sub' },
                confirming || !chosen.length ? String(members.length) : m.count(chosen.length, selectable.length)))),
          open ? members.slice(0, limit).map(row => renderRow(row, group)) : null,
          open && members.length > limit ? button(t.moreRows(limit, members.length),
            () => setLimits(prev => new Map(prev).set(group.id, limit + 40)), false, 'dgs-link') : null)
      }

      const visible = confirming ? picked : visibleRows
      const title = confirming && picked.length ? m.confirm(picked.length) : m.title
      return h(React.Fragment, null, h('style', null, STYLE),
        h('dialog', { ref, className: 'dgs-manager', 'aria-label': title,
          onCancel: event => { event.preventDefault(); cancel() },
          onKeyDown: event => event.stopPropagation() },
          h('div', { className: 'dgs-page dgs-manage-content' },
            h('div', { className: 'dgs-status' },
              h('h2', { className: 'dgs-page-title', title }, title),
              list.runtime ? h('span', { className: 'dgs-row-sub' }, runtimeLabel(list.runtime)) : null,
              h('button', { type: 'button', className: 'dgs-icon-btn', 'aria-label': t.close, disabled: busy, onClick: close }, h(CloseIcon))),
            !confirming ? h(React.Fragment, null,
              h('div', { className: 'dgs-search' }, h(SearchIcon, {}),
                h('input', { className: 'dgs-input', value: query, placeholder: m.filter, 'aria-label': m.filter,
                  disabled: busy, onChange: e => { setQueryText(e.target.value); reset() } })),
              h('div', { className: 'dgs-manage-bar' },
                ['all', 'active', 'archived'].map(key => h('button', { key, type: 'button', className: 'dgs-btn dgs-btn-sm',
                  'aria-pressed': scope === key, disabled: busy, onClick: () => { setScope(key); reset() } }, m[key])),
                blankCount ? h('button', { type: 'button', role: 'switch', className: 'dgs-blank-switch',
                  'aria-checked': showBlank, disabled: busy, onClick: () => { setShowBlank(!showBlank); reset() } },
                  m.showBlank(blankCount),
                  h('svg', { className: 'dgs-switch-track', width: 29, height: 16, viewBox: '0 0 36 20', 'aria-hidden': true },
                    h('rect', { width: 36, height: 20, rx: 10 }),
                    h('circle', { cx: 10, cy: 10, r: 8 }))) : null),
              // Select all applies to every filtered row, including those beyond the visible prefix.
              h('div', { className: 'dgs-manage-bar' },
                h('label', { className: 'dgs-manage-bar' },
                  h('input', { type: 'checkbox', checked: all, disabled: busy || !rows.length,
                    ref: node => { if (node) node.indeterminate = !all && !!picked.length },
                    onChange: () => setSelected(new Set(all ? [] : rows.map(row => row.id))) }), m.select),
                h('span', { className: 'dgs-row-sub' }, m.count(picked.length, rows.length)),
                button([
                  h('svg', { key: 'icon', width: 13, height: 13, 'data-icon': 'dsw-icon-refresh-outline-regular', 'aria-hidden': true },
                    h('use', { href: '#dsw-icon-refresh-outline-regular' })),
                  m.reload,
                ], () => reload([], '', true), false, 'dgs-btn-sm')))
              : picked.length > 0 ? h('div', { className: 'dgs-danger' }, m.warning) : null,
            list.deletionIssue ? h('div', { className: 'dgs-danger', role: 'status' }, message(list.deletionIssue))
              : confirming ? h('div', { className: 'dgs-danger' }, m.deleteCounts(picked.length, subagentCount, sideCount)) : null,
            busy || notice ? h('div', { role: 'status', className: busy ? undefined : 'dgs-copyable' }, busy ? t.loading : notice) : null,
            h('div', { className: 'dgs-manage-list', key: scope + query + confirming },
              !busy && !visible.length && !notice ? m.empty : null,
              groups.map(renderGroup)),
            confirming && picked.length > 1 ? h('div', { className: 'dgs-search' },
              h('input', { className: 'dgs-input', inputMode: 'numeric', value: typed, disabled: busy,
                placeholder: m.type(picked.length), 'aria-label': m.type(picked.length), onChange: e => setTyped(e.target.value) })) : null,
            h('div', { className: 'dgs-manage-bar dgs-manage-actions' },
              confirming ? button(m.cancel, cancel) : h(React.Fragment, null,
                button(m.archive, () => applyAction('archive'), !picked.some(row => !row.archived)),
                button(m.restore, () => applyAction('restore'), !picked.some(row => row.archived))),
              button(m.delete, event => {
                if (!confirming) { setCollapsed(new Set()); setConfirming(true) }
                else if (event.detail <= 1) void applyAction('delete')
              },
                confirming ? !canDelete : Boolean(list.deletionIssue) || !picked.some(row => !row.recoveryPending), 'dgs-danger')))))
    }

    function SidebarGlyph({ size }) {
      // Return the SVG itself, like the shipped panel icons do: a wrapper with
      // percentage sizing followed the host container and drifted out of line.
      // The host owns the active colour, so the glyph inherits `currentColor`.
      const edge = typeof size === 'number' && size > 0 ? size : 16
      return h('svg', {
        width: edge,
        height: edge,
        viewBox: '0 0 24 24',
        fill: 'none',
        'aria-hidden': true,
        style: { display: 'block' },
      },
        h('circle', { cx: 11, cy: 11, r: 6.8, stroke: 'currentColor', strokeWidth: 1.9 }),
        h('path', { d: 'M16 16 20.6 20.6', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round' }))
    }

    return {
      inject: ['slots', 'locale', 'sessions', 'uiConversation', 'contextMenus'],
      apply(ctx) {
        store.set({ copy: copyOf(ctx) })
        if (typeof ctx.inject === 'function') ctx.inject(['sidebarRightTabs'], registerSourceViewer)
        else registerSourceViewer(ctx)
        let disposeLocale
        try {
          disposeLocale = ctx.locale?.subscribe?.(() => store.set({ copy: copyOf(ctx) }))
        } catch {
          disposeLocale = undefined
        }

        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
        }, props => h(SearchPage, { ...props, ctx })))

        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 60,
          label: () => copyOf(ctx).panelLabel,
        }, props => h(SidebarGlyph, props)))

        ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
          name: 'conversation.session.header.utilities',
          id: 'pinpoint-search.session-watch',
          order: 90,
        }, props => h(SessionWatcher, { sessionId: props.sessionId })))

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay',
          id: 'pinpoint-search.find',
          order: 60,
        }, () => h(FindBar, { ctx })))

        ctx.slots.inject('shell.overlay', () => ctx.slots.register({
          name: 'shell.overlay', id: 'pinpoint-search.manage', order: 61,
        }, () => h(ManagerOverlay, { ctx })))

        const manageIcon = 'pinpoint-search.manage-sessions'
        ctx.slots.inject('contextMenu.icon', () => ctx.slots.register({
          name: 'contextMenu.icon', key: manageIcon,
        }, ManageIcon))

        const manageAction = () => ({
          id: 'manage-sessions', label: manageCopy(copyOf(ctx)).title,
          icon: { key: manageIcon }, run: () => showManager(),
        })
        ctx.effect(() => ctx.contextMenus.register({
          id: 'pinpoint-search.manage-workspace', target: 'workspace', order: 240,
          resolve: () => [manageAction()],
        }))

        ctx.effect(() => ctx.contextMenus.register({
          id: 'pinpoint-search.delete-session', target: 'session', order: 650,
          resolve: ({ sessionId, displayTitle }) => {
            const label = manageCopy(copyOf(ctx)).deleteSession
            const opener = globalThis.document?.activeElement?.closest?.('[role="treeitem"],button')
            return [manageAction(), {
              id: 'delete-session', label, danger: true,
              icon: { key: 'workspace.delete' }, afterContent: true,
              run: () => showManager({ sessionId, displayTitle, anchor: deleteAnchor(label, opener) }),
            }]
          },
        }))

        if (typeof ctx.effect === 'function') {
          ctx.effect(() => () => {
            sidebarRequest++
            cancelSearch()
            stopFind()
            store.set({ manager: undefined })
            if (typeof disposeLocale === 'function') disposeLocale()
          })
        }
      },
    }
  },
})
