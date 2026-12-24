import { randomUUID } from 'node:crypto'
import { lstat, realpath, rm } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { workspaceOf } from './session-index.js'
import { collapse } from './text.js'

function sessionTitle(value, id) {
  const title = collapse(value)
  return title === id ? '' : title
}

// An empty text index can also mean an image-only conversation. Follow
// DSH's sessionListMetadata rule (first turn/start) and keep unknowns visible.
async function isBlank(ctx, id) {
  try {
    const live = ctx.sessions.get(id)
    const metadata = live && ctx.sessionQuery.getListMetadata?.(live)
    if (typeof metadata?.blank === 'boolean') return metadata.blank
    const events = await ctx.sessionQuery.listEvents(id)
    return !events.some(event => ['turn/start', 'user/message', 'assistant/message'].includes(event.type))
  } catch {
    return false
  }
}

function service(ctx, key) {
  return ctx.get?.(key) ?? ctx[key]
}

function requireState(condition, code) {
  if (!condition) throw new Error(code)
}

// DSH 0.3.0-rc.4 JSONL uses a project directory followed by an encoded
// session id. Never accept a path from the browser, or a database artifact.
async function verifiedDirectory(storage, snapshot, row) {
  const { header, location } = snapshot ?? {}
  requireState(header?.id === row.id && header.createdAt === row.createdAt, 'changed')
  requireState(location?.kind === 'jsonl' && typeof location.path === 'string' && isAbsolute(location.path)
    && typeof storage.root === 'string' && isAbsolute(storage.root)
    && typeof storage.locate === 'function' && typeof storage.acquireLease === 'function', 'unsupported')
  const root = resolve(storage.root)
  const file = resolve(location.path)
  const dir = dirname(file)
  const encoded = row.id.replace(/[^A-Za-z0-9._-]/g, c => '~' + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0'))
  requireState(dirname(dirname(dir)) === root && basename(dir) === encoded
    && /^(?:_no-cwd|--.+--)$/.test(basename(dirname(dir)))
    && /^session(?:\.v[1-9]\d*)?\.jsonl(?:\.zstd)?$/.test(basename(file))
    && dirname(storage.locate(header).path) === dir, 'unsafe')
  // The DSH home above sessions/ may be a Windows junction. Pin the
  // physical storage root, and reject redirection at or below sessions/.
  const physicalRoot = await realpath(root)
  const physical = path => join(physicalRoot, relative(root, path))
  for (const path of [root, dirname(dir), dir, file]) {
    const info = await lstat(path)
    requireState(!info.isSymbolicLink() && (path === file ? info.isFile() : info.isDirectory())
      && await realpath(path) === physical(path), 'unsafe')
  }
  return physical(dir)
}

async function checkIdle(ctx, id) {
  const activity = await ctx.waterfall('workspace/session-activity', { sessionId: id }, async () => [])
  const agent = ctx.agents.get(id)
  requireState(Array.isArray(activity) && !activity.length &&
    (!agent || (agent.status === 'idle' && agent.phase?.kind === 'idle' && !agent.inbox?.hasPending)), 'busy')
}

// The rc.4 session store has no public remove command. Only detach the
// exact, idle pair we inspected. Never cancel a turn or force a writer lock.
async function releaseIdle(ctx, id) {
  const sessions = ctx.sessions
  const agents = ctx.agents
  const live = sessions.get(id)
  if (!live) return
  await checkIdle(ctx, id)
  const agent = agents.get(id)
  const entry = sessions.liveEntryFor(live)
  requireState(entry.session === live && !entry.appending && entry.announcement === 'complete'
    && typeof sessions.detachEntered === 'function' && typeof live.data?.close === 'function', 'occupied')
  if (agent) {
    const owner = agents.store?.get(id)
    requireState(owner?.agent === agent && agent.session === live && !owner.announcing
      && typeof agents.detachEntered === 'function' && typeof agent.scope?.dispose === 'function', 'occupied')
    agents.detachEntered(owner)
  }
  sessions.detachEntered(entry)
  await live.data.close()
  if (agent) await agent.scope.dispose()
}

async function removeTranscript(ctx, row) {
  const { id } = row
  const storage = ctx.sessionPersistence
  await checkIdle(ctx, id)
  const live = ctx.sessions.get(id)
  if (live) await ctx.sessions.flush(live)
  const first = await storage.stat(id)
  const dir = await verifiedDirectory(storage, first, row)
  await releaseIdle(ctx, id)
  const lease = await storage.acquireLease(id, first.header.cwd, dir)
  let releaseFailed = false
  try {
    const current = await storage.stat(id)
    await checkIdle(ctx, id)
    requireState(await verifiedDirectory(storage, current, row) === dir && current.revision === first.revision, 'changed')
    requireState(!ctx.sessions.get(id) && !ctx.agents.get(id), 'occupied')
    await rm(dir, { recursive: true, force: false })
  } finally {
    try { await lease.release() } catch { releaseFailed = true }
  }
  return releaseFailed
}

async function cleanReferences(ctx, index, id) {
  const registry = ctx.workspaceRegistry
  const jobs = [
    () => index.forget(id),
    () => registry.unpinSession(id),
    () => registry.unarchiveSession(id),
    () => service(ctx, 'sessionProjectionCache')?.requireTable().delete(id),
    () => ctx.emit('api-session/removed', id),
    async () => {
      for (const map of ['headers', 'sessionPaths', 'invalidSessionPaths', 'missingSessionPaths']) {
        registry[map]?.delete?.(id)
      }
      const spaces = registry.list().filter(space => space.sessionIds?.includes(id))
      await Promise.all(spaces.map(space => space.detachSession(id)))
    },
  ]
  const results = await Promise.allSettled(jobs.map(async job => job()))
  return results.some(result => result.status === 'rejected')
}

export function createSessionManager(ctx, index, invalidate) {
  // Bind mutations to a recent list from this host, never a client-supplied
  // path or a later "select all" query. One ticket can only be used once.
  const lists = new Map()
  let writing = false
  return async function manage({ action, sessionId, workspaceId, ticket, ids, confirmed }) {
    const registry = ctx.workspaceRegistry
    if (action === 'list') {
      const records = await ctx.sessionQuery.listSessions()
      const archived = new Set(registry.archivedSessionIds)
      // Preserve sidebar order. Explicit membership wins over nested cwd matches.
      const owners = new Map()
      const spaces = sessionId !== undefined ? [] : registry.list().map(space => {
        for (const id of space.sessionIds ?? []) {
          if (!owners.has(id)) owners.set(id, space.id)
        }
        return { id: space.id, title: space.title, path: space.path }
      })
      // Resolve ownership across all nested workspaces before narrowing the
      // list and its action ticket to the workspace that opened the dialog.
      const workspaces = spaces.filter(space => workspaceId === undefined || space.id === workspaceId)
      const rows = records.filter(({ header }) => sessionId === undefined || header.id === sessionId)
        .map(({ header }) => {
          const { id, createdAt, cwd, origin } = header
          return { id, createdAt, cwd, origin, archived: archived.has(id),
            workspaceId: owners.get(id) ?? workspaceOf(cwd, spaces)?.id,
            title: sessionTitle(index.sessions.get(id)?.title, id) }
        }).filter(row => workspaceId === undefined || row.workspaceId === workspaceId)
      const missing = rows.filter(row => !row.title)
      for (let i = 0; i < missing.length && ctx.sessionQuery.readTitleSnapshots; i += 200) {
        const batch = missing.slice(i, i + 200)
        let titles
        try { titles = await ctx.sessionQuery.readTitleSnapshots(batch.map(row => row.id)) }
        catch { continue }
        const byId = new Map(titles.map(item => [item.sessionId, item.value?.title?.title]))
        for (const row of batch) row.title = sessionTitle(byId.get(row.id), row.id)
      }
      for (let i = 0; i < missing.length; i += 8) {
        await Promise.all(missing.slice(i, i + 8).map(async row => {
          if (row.title) return
          const docs = index.sessions.get(row.id)?.docs ?? []
          const first = docs.find(doc => doc.chat && doc.type === 'user/message' && doc.text?.trim())
          row.title = sessionTitle(first?.text, row.id).slice(0, 48)
          if (!docs.length) row.blank = await isBlank(ctx, row.id)
        }))
      }
      const key = randomUUID()
      if (lists.size >= 8) lists.delete(lists.keys().next().value)
      lists.set(key, { expires: Date.now() + 600_000, rows: new Map(rows.map(row => [row.id, row])) })
      return { ok: true, rows, workspaces, ticket: key }
    }

    const list = lists.get(ticket)
    requireState(!writing, 'busy')
    requireState(list && list.expires > Date.now(), 'expired')
    requireState(['archive', 'restore', 'delete'].includes(action) && Array.isArray(ids) && ids.length > 0
      && new Set(ids).size === ids.length && ids.every(id => list.rows.has(id))
      && (action !== 'delete' || confirmed === ids.length), 'invalid')
    writing = true
    lists.delete(ticket)
    const failed = []
    const removed = []
    const warnings = []
    try {
      for (const id of ids) {
        try {
          const row = list.rows.get(id)
          if (action === 'archive') await registry.archiveSession(id)
          else if (action === 'restore') await registry.unarchiveSession(id)
          else {
            const releaseFailed = await removeTranscript(ctx, row)
            removed.push(id)
            for (const pending of lists.values()) pending.rows.delete(id)
            try {
              if (await cleanReferences(ctx, index, id) || releaseFailed) warnings.push(id)
            } catch { warnings.push(id) }
          }
        } catch (error) {
          failed.push({ id, reason: error?.message ?? String(error) })
        }
      }
      return { ok: true, failed, removed, warnings }
    } finally {
      invalidate()
      writing = false
    }
  }
}
