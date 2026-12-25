import { randomUUID } from 'node:crypto'
import { lstat, realpath } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path'
import { sessionWorkspaces } from './session-index.js'
import { collapse } from './text.js'
import { pendingSessionIds, recoverJournal, stageDeletion, withJournal } from './delete-journal.js'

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

// Group only real subagent edges. A missing parent makes an old orphan a
// cleanup target. Cycles have no root and cannot authorize a deletion.
function sessionFamilies(headers) {
  const ids = new Set(headers.map(header => header.id))
  requireState(ids.size === headers.length, 'changed')
  const children = new Map()
  const families = new Map()
  for (const header of headers) {
    if (header.origin === 'subagent' && ids.has(header.parentSession)) {
      if (!children.has(header.parentSession)) children.set(header.parentSession, [])
      children.get(header.parentSession).push(header)
    } else families.set(header.id, [header])
  }
  for (const family of families.values()) {
    const stack = [...(children.get(family[0].id) ?? [])].reverse()
    while (stack.length) {
      const row = stack.pop()
      family.push(row)
      const next = children.get(row.id)
      if (next) for (let i = next.length - 1; i >= 0; i--) stack.push(next[i])
    }
  }
  return families
}

function sameMember(header, row) {
  return header?.id === row.id && header.createdAt === row.createdAt && header.cwd === row.cwd && header.origin === row.origin
    && (row.origin !== 'subagent' || header.parentSession === row.parentSession)
}

async function lockFamily(ctx, family, versions, group) {
  const storage = ctx.sessionPersistence
  const entries = []
  // rc.5 also reports a running descendant as activity on its ancestors.
  // Check leaves first so the error identifies the actual busy child.
  for (const row of family.slice().reverse()) {
    const { id } = row
    group.member = row
    const version = versions.get(id)
    await checkIdle(ctx, id)
    const live = ctx.sessions.get(id)
    requireState(version?.revision != null, 'unsupported')
    requireState(live?.seq === version.seq, 'changed')
    if (live) await ctx.sessions.flush(live)
    const first = await storage.stat(id)
    requireState(first?.revision === version.revision && sameMember(first.header, row), 'changed')
    entries.push({ row, version, live, ...await verifiedDirectory(storage, first, row) })
  }
  entries.reverse()
  // Check cold writers first, and keep the resident parent until last.
  const order = entry => !entry.live ? 0 : entry.row === family[0] ? 2 : 1
  for (const entry of entries.slice().sort((a, b) => order(a) - order(b))) {
    const { row, version, live, lockDir, physicalDir } = entry
    group.member = row
    try { await releaseIdle(ctx, row.id, live, version.seq) }
    finally { if (live && ctx.sessions.get(row.id) !== live) group.detached.push(row.id) }
    group.leases.push(await storage.acquireLease(row.id, row.cwd, lockDir))
    if (process.platform === 'win32' && physicalDir.toLowerCase() !== lockDir.toLowerCase()) {
      group.leases.push(await storage.acquireLease(row.id, row.cwd, physicalDir))
    }
  }
  group.member = undefined
  return entries
}

async function removeLockedFamily(ctx, group, current, journal) {
  const { entries } = group
  // Never expand a confirmed selection with newly discovered descendants.
  const byId = new Map(current?.map(header => [header.id, header]))
  requireState(byId.size === entries.length && entries.every(({ row }) => sameMember(byId.get(row.id), row)), 'changed')
  for (const { row, version, lockDir, physicalDir } of entries) {
    group.member = row
    const snapshot = await ctx.sessionPersistence.stat(row.id)
    const verified = await verifiedDirectory(ctx.sessionPersistence, snapshot, row)
    requireState(verified.lockDir === lockDir && verified.physicalDir === physicalDir &&
      snapshot.revision === version.revision && sameMember(snapshot.header, row), 'changed')
    await checkIdle(ctx, row.id)
  }
  group.member = entries.find(({ row }) => ctx.sessions.get(row.id) || ctx.agents.get(row.id))?.row
  requireState(!group.member, 'occupied')
  return stageDeletion(journal, entries, row => { group.member = row })
}

function failureReason(error) {
  if (error?.name === 'SessionAlreadyOwnedError' || error?.code === 'EBUSY') return 'locked'
  return error?.message ?? String(error)
}

// Share one fresh corpus scan among a bounded set of locked groups. Every
// lease is released even when a group could only be locked in part.
async function deleteBatch(ctx, list, ids, journal) {
  const groups = []
  try {
    for (const id of ids) {
      const row = list.rows.get(id)
      const group = { id, leases: [], detached: [] }
      groups.push(group)
      try {
        group.entries = await lockFamily(ctx, [row, ...row.subagents], list.versions, group)
      } catch (error) { group.reason = failureReason(error) }
    }
    if (!groups.some(group => group.entries)) return groups
    const records = await ctx.sessionQuery.listSessions()
    const families = sessionFamilies(records.map(record => record.header))
    for (const group of groups) {
      if (!group.entries) continue
      try {
        group.finish = await removeLockedFamily(ctx, group, families.get(group.id), journal)
        group.deleted = true
      } catch (error) { group.reason = failureReason(error) }
    }
  } catch (error) {
    for (const group of groups) group.reason ??= error?.message ?? String(error)
  } finally {
    for (const group of groups) {
      for (const lease of group.leases.reverse()) {
        try { await lease.release() } catch { group.warning = true }
      }
    }
  }
  return groups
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

export async function recoverSessionDeletions(ctx, index, logger) {
  const report = (name, error) => logger?.warn?.('global-search: deletion recovery pending (%s): %s', name, String(error))
  try {
    await recoverJournal(ctx.sessionPersistence, async id => {
      requireState(!ctx.sessions.get(id) && !ctx.agents.get(id), 'occupied')
      if (await cleanReferences(ctx, index, id)) throw new Error('cleanup')
    }, report)
  } catch (error) { report('journal', error) }
}

function recoveryPending(row, pending) {
  return pending.has(row.id) || row.subagents.some(child => pending.has(child.id))
}

async function deleteSelection(ctx, index, lists, list, ids, result, journal) {
  const pending = await pendingSessionIds(ctx.sessionPersistence, journal)
  const eligible = []
  for (const id of ids) {
    const row = list.rows.get(id)
    if (row.recoveryPending || recoveryPending(row, pending)) {
      result.failed.push({ id, reason: 'recoveryPending' })
    } else eligible.push(id)
  }
  for (let i = 0; i < eligible.length; i += 32) {
    const batch = await deleteBatch(ctx, list, eligible.slice(i, i + 32), journal)
    for (const group of batch) {
      if (!group.deleted) {
        const failure = { id: group.id, reason: group.reason }
        if (group.reason !== 'rollbackFailed' && group.member && group.member.id !== group.id) {
          failure.child = group.member.title || group.member.id
          failure.size = list.rows.get(group.id).subagents.length + 1
        }
        result.failed.push(failure)
        result.detached.push(...group.detached)
        continue
      }
      let needsRetry = false
      for (const { row } of group.entries.reverse()) {
        result.removed.push(row.id)
        for (const pending of lists.values()) pending.rows.delete(row.id)
        try {
          if (await cleanReferences(ctx, index, row.id)) needsRetry = true
        } catch { needsRetry = true }
      }
      try { await group.finish(needsRetry) } catch { needsRetry = true }
      if (needsRetry || group.warning) result.warnings.push(group.id)
    }
  }
}

export function createSessionManager(ctx, index, invalidate) {
  // Bind mutations to a recent list from this host, never a client-supplied
  // path or a later "select all" query. One ticket can only be used once.
  const lists = new Map()
  let writing = false
  return async function manage({ action, sessionId, ticket, ids, confirmed, confirmedSubagents = 0, refreshTitles }) {
    const registry = ctx.workspaceRegistry
    if (action === 'list') {
      const records = await ctx.sessionQuery.listSessions()
      const archived = new Set(registry.archivedSessionIds)
      const { spaces: workspaces, resolveWorkspace } = sessionWorkspaces(sessionId === undefined ? registry : undefined)
      const all = records.map(record => record.header)
      const families = sessionFamilies(all)
      const headers = sessionId === undefined ? all : families.get(sessionId) ?? []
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
      const byId = new Map(rows.map(row => [row.id, row]))
      const roots = []
      // An in-progress transaction may disappear during listing. Only the
      // locked read above authorizes a deletion; keep other operations available.
      const pending = await pendingSessionIds(ctx.sessionPersistence).catch(() => undefined)
      const linked = new Set()
      for (const family of families.values()) {
        for (const member of family) linked.add(member.id)
      }
      for (const row of rows) {
        const family = families.get(row.id)
        if (!family && linked.has(row.id)) continue
        if (!family) row.anomaly = true
        row.subagents = family ? family.slice(1).map(header => byId.get(header.id)) : []
        if (pending && recoveryPending(row, pending)) row.recoveryPending = true
        roots.push(row)
      }
      lists.set(key, { expires: Date.now() + 600_000, versions, rows: new Map(roots.filter(row => !row.anomaly).map(row => [row.id, row])) })
      return { ok: true, rows: roots, workspaces, ticket: key }
    }

    const list = lists.get(ticket)
    requireState(!writing, 'busy')
    requireState(list && list.expires > Date.now(), 'expired')
    requireState(['archive', 'restore', 'delete'].includes(action) && Array.isArray(ids) && ids.length > 0
      && new Set(ids).size === ids.length && ids.every(id => list.rows.has(id))
      && (action !== 'delete' || (confirmed === ids.length &&
        confirmedSubagents === ids.reduce((n, id) => n + list.rows.get(id).subagents.length, 0))), 'invalid')
    writing = true
    lists.delete(ticket)
    const result = { ok: true, failed: [], removed: [], warnings: [], detached: [] }
    try {
      if (action === 'delete') {
        try {
          await withJournal(ctx.sessionPersistence, false, journal =>
            deleteSelection(ctx, index, lists, list, ids, result, journal))
        } catch (error) {
          // A failure releasing the journal lease must not lose the IDs of
          // groups already committed, or prompt a retry of the same deletion.
          const completed = new Set([...result.removed, ...result.failed.map(row => row.id)])
          if (result.removed.length) result.warnings.push(result.removed[0])
          for (const id of ids) {
            if (!completed.has(id)) result.failed.push({ id, reason: failureReason(error) })
          }
        }
      } else {
        for (const id of ids) {
          try {
            if (action === 'archive') await registry.archiveSession(id)
            else await registry.unarchiveSession(id)
          } catch (error) {
            result.failed.push({ id, reason: error?.message ?? String(error) })
          }
        }
      }
      return result
    } finally {
      invalidate()
      writing = false
    }
  }
}
