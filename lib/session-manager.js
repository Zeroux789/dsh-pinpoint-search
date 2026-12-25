import { randomUUID } from 'node:crypto'
import { lstat, realpath, rm } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { sessionWorkspaces } from './session-index.js'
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

// Prefer the same title projection as the rc.5 sidebar. Avoid replaying an
// entire cold transcript on every refresh when its indexed revision matches.
function projectedTitle(ctx, header, entry, version) {
  try {
    const projections = service(ctx, 'sessionProjections')
    if (!projections) return
    const live = ctx.sessions.get(header.id)
    if (!live && (version.revision == null || entry?.revision !== String(version.revision))) return
    const snapshot = live ? projections.getProjections(live, ['title'])
      : projections.getProjectionsFromCache(header, ['title'])
    if (snapshot && !('error' in snapshot)) return snapshot.values.title
  } catch { /* Missing projections fall back to the title query. */ }
}

function requireState(condition, code) {
  if (!condition) throw new Error(code)
}

// DSH 0.3.0-rc.5 JSONL uses a project directory followed by an encoded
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
  // rc.5 names its Windows semaphore from the configured path, not realpath.
  return { lockDir: dir, physicalDir: physical(dir) }
}

// Keep revisions and live sequence numbers on the host. A missing version
// still permits listing and archiving but must never authorize deletion.
async function listVersions(ctx, rows) {
  const storage = ctx.sessionPersistence
  const versions = new Map(rows.map(row => [row.id, { seq: ctx.sessions?.get(row.id)?.seq }]))
  function remember(snapshot) {
    const version = versions.get(snapshot?.header?.id)
    if (version) version.revision = snapshot.revision
  }
  if (rows.length > 1 && storage?.list) {
    try {
      for (const snapshot of await storage.list()) remember(snapshot)
      return versions
    } catch { /* A damaged entry must not prevent unrelated sessions from listing. */ }
  }
  if (storage?.stat) {
    for (const row of rows) {
      try { remember(await storage.stat(row.id)) } catch { /* Unverified. */ }
    }
  }
  return versions
}

async function checkIdle(ctx, id) {
  const activity = await ctx.waterfall('workspace/session-activity', { sessionId: id }, async () => [])
  const agent = ctx.agents.get(id)
  requireState(Array.isArray(activity) && !activity.length &&
    (!agent || (agent.status === 'idle' && agent.phase?.kind === 'idle' && !agent.inbox?.hasPending)), 'busy')
}

// The rc.5 session store has no public remove command. Only detach the
// exact, idle pair we inspected. Never cancel a turn or force a writer lock.
async function releaseIdle(ctx, id, live, seq) {
  const sessions = ctx.sessions
  const agents = ctx.agents
  await checkIdle(ctx, id)
  requireState(sessions.get(id) === live && live?.seq === seq, 'changed')
  if (!live) return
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
  try { await live.data.close() }
  finally { if (agent) await agent.scope.dispose() }
}

async function removeTranscript(ctx, row, version) {
  const { id } = row
  const storage = ctx.sessionPersistence
  await checkIdle(ctx, id)
  const live = ctx.sessions.get(id)
  requireState(version?.revision != null, 'unsupported')
  requireState(live?.seq === version.seq, 'changed')
  if (live) await ctx.sessions.flush(live)
  const first = await storage.stat(id)
  requireState(first?.revision === version.revision, 'changed')
  const { lockDir, physicalDir } = await verifiedDirectory(storage, first, row)
  await releaseIdle(ctx, id, live, version.seq)
  const leases = []
  let releaseFailed = false
  try {
    leases.push(await storage.acquireLease(id, first.header.cwd, lockDir))
    // Another Windows instance can be configured directly at the junction
    // destination. Both path names must be free before removing the log.
    if (process.platform === 'win32' && physicalDir.toLowerCase() !== lockDir.toLowerCase()) {
      leases.push(await storage.acquireLease(id, first.header.cwd, physicalDir))
    }
    const current = await storage.stat(id)
    await checkIdle(ctx, id)
    const verified = await verifiedDirectory(storage, current, row)
    requireState(verified.lockDir === lockDir && verified.physicalDir === physicalDir &&
      current.revision === version.revision, 'changed')
    requireState(!ctx.sessions.get(id) && !ctx.agents.get(id), 'occupied')
    await rm(physicalDir, { recursive: true, force: false })
  } finally {
    for (const lease of leases.reverse()) {
      try { await lease.release() } catch { releaseFailed = true }
    }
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
  return async function manage({ action, sessionId, ticket, ids, confirmed, refreshTitles }) {
    const registry = ctx.workspaceRegistry
    if (action === 'list') {
      const records = await ctx.sessionQuery.listSessions()
      const archived = new Set(registry.archivedSessionIds)
      const { spaces: workspaces, resolveWorkspace } = sessionWorkspaces(sessionId === undefined ? registry : undefined)
      const headers = records.map(record => record.header).filter(header => sessionId === undefined || header.id === sessionId)
      const versions = await listVersions(ctx, headers)
      const unresolved = []
      const rows = headers.map(header => {
        const { id, createdAt, cwd, origin } = header
        const entry = index.sessions.get(id)
        const title = refreshTitles === true ? undefined : projectedTitle(ctx, header, entry, versions.get(id))
        const row = { id, createdAt, cwd, origin, archived: archived.has(id),
          parentSession: origin === 'subagent' ? header.parentSession : undefined,
          workspaceId: resolveWorkspace(id, cwd)?.id,
          title: sessionTitle(title === undefined ? entry?.title : title, id) }
        if (title === undefined) unresolved.push(row)
        return row
      })
      for (let i = 0; i < unresolved.length && ctx.sessionQuery.readTitleSnapshots; i += 200) {
        const batch = unresolved.slice(i, i + 200)
        let titles
        try { titles = await ctx.sessionQuery.readTitleSnapshots(batch.map(row => row.id)) }
        catch { continue }
        const byId = new Map(titles.filter(item => item.value).map(item => [item.sessionId, item.value.title?.title]))
        for (const row of batch) {
          if (byId.has(row.id)) row.title = sessionTitle(byId.get(row.id), row.id)
        }
      }
      const missing = rows.filter(row => !row.title)
      for (let i = 0; i < missing.length; i += 8) {
        await Promise.all(missing.slice(i, i + 8).map(async row => {
          const docs = index.sessions.get(row.id)?.docs ?? []
          const first = docs.find(doc => doc.chat && doc.type === 'user/message' && doc.text?.trim())
          row.title = sessionTitle(first?.text, row.id).slice(0, 48)
          if (!docs.length) row.blank = await isBlank(ctx, row.id)
        }))
      }
      const key = randomUUID()
      if (lists.size >= 8) lists.delete(lists.keys().next().value)
      lists.set(key, { expires: Date.now() + 600_000, versions, rows: new Map(rows.map(row => [row.id, row])) })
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
            const releaseFailed = await removeTranscript(ctx, row, list.versions.get(id))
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
