import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm, readFile, lstat, realpath, symlink, rename, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { createSessionManager, recoverSessionDeletions, supportsHost } from '../lib/session-manager.js'
import { stageDeletion, withJournal } from '../lib/delete-journal.js'
import { SessionIndex } from '../lib/session-index.js'

async function fixture(t) {
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'dgs-manager-')))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const root = join(dir, 'sessions')
  const cacheDir = join(dir, 'cache')
  const folder = id => join(root, '--demo--', id)
  const log = id => join(folder(id), 'session.v4.jsonl.zstd')
  const headers = new Map()
  const archived = new Set(['old'])
  const pinned = new Set(['live'])
  const busy = new Set()
  const locks = new Set()
  const removed = []
  const flushed = []
  const announced = []
  const cached = new Set()
  const index = new SessionIndex({ cacheDir, runtime: { hostVersion: '0.4.0-rc.2' } })
  await index.loadCache()
  const workspace = {
    sessionIds: [],
    async detachSession(id) { this.sessionIds = this.sessionIds.filter(key => key !== id) },
  }
  const ctx = {
    sessionQuery: { listSessions: async () => [...headers.values()].map(header => ({ header })) },
    workspaceRegistry: {
      get archivedSessionIds() { return [...archived] },
      list: () => [workspace],
      archiveSession(id) {
        if (busy.has(id)) throw new Error('busy')
        archived.add(id)
      },
      unarchiveSession: id => archived.delete(id),
      environments: {
        get: path => ({ resources: [{ kind: 'dir', path }] }),
        mainDirectory: path => path,
      },
      enqueueOperation: operation => operation(),
      async forgetDeletedSessions(ids) {
        for (const id of ids) {
          await workspace.detachSession(id)
          pinned.delete(id)
          archived.delete(id)
        }
        return { gone: ids, remaining: [] }
      },
      announceDeletion(ids) { announced.push(ids) },
    },
    sessionPersistence: {
      root, locate: header => ({ kind: 'jsonl', path: log(header.id) }),
      capabilities: () => ({ delete: true }),
      deletionOwner: { forgetDeleted(id, path) { flushed.push([id, path]) } },
      async reserveDeletion(id) {
        const dir = dirname(this.locate({ id }).path)
        const lease = await this.acquireLease(id, undefined, dir)
        return { dir, release: () => lease.release() }
      },
      async stat(id) {
        const header = headers.get(id)
        if (header && await lstat(log(id)).catch(() => false)) {
          return { header, revision: 'abc', location: this.locate(header) }
        }
      },
      async acquireLease(id, cwd, path) {
        if (id === 'dgs-delete-journal') return { release() {} }
        assert.equal(folder(id), path)
        if (locks.has(id)) throw new Error('locked')
        locks.add(id)
        return { release: () => locks.delete(id) }
      },
    },
    sessionProjectionCache: { requireTable: () => ({ delete: id => cached.delete(id) }) },
    sessions: new Map(), agents: new Map(),
    waterfall: async (_, { sessionId }) => busy.has(sessionId) ? ['turn'] : [],
    emit(name, id) {
      assert.equal(name, 'api-session/removed')
      removed.push(id)
      headers.delete(id)
    },
  }
  for (const id of ['one', 'old', 'live', 'child']) {
    const header = { id, createdAt: 100, cwd: dir, ...(id === 'child' ? { parentSession: 'one', origin: 'subagent' } : {}) }
    headers.set(id, header)
    workspace.sessionIds.push(id)
    cached.add(id)
    await mkdir(folder(id), { recursive: true })
    await writeFile(log(id), 'test')
    await writeFile(join(cacheDir, id + '.json'), 'test')
    index.sessions.set(id, { title: 'test ' + id })
  }
  const manage = createSessionManager(ctx, index, () => {})
  const request = async (action, ids) => {
    const { ticket, rows } = await manage({ action: 'list' })
    const children = rows.filter(row => ids.includes(row.id)).flatMap(row => row.descendants)
    return manage({ action, ids, ticket, confirmed: ids.length,
      confirmedSubagents: children.filter(row => row.origin === 'subagent').length,
      confirmedSides: children.filter(row => row.origin === 'side').length })
  }
  return { dir, root, folder, log, headers, archived, pinned, busy, locks, removed, cached, flushed, announced,
    index, ctx, workspace, manage, request }
}

test('manager lists both states and partial archive / restore affects only the selection', async t => {
  const { manage, request, busy, archived } = await fixture(t)
  const { rows } = await manage({ action: 'list' })
  assert.equal(rows.length, 3)
  assert.equal(rows[0].descendants[0].parentSession, 'one')
  for (const action of ['archive', 'restore', 'delete']) await assert.rejects(request(action, ['child']), /invalid/)
  assert.deepEqual(rows.filter(row => row.archived).map(row => row.id), ['old'])
  busy.add('live')
  const result = await request('archive', ['live', 'one'])
  assert.deepEqual(result.failed, [{ id: 'live', reason: 'busy' }])
  assert.deepEqual([...archived], ['old', 'one'])
  await request('restore', ['old', 'one'])
  assert.equal(archived.size, 0)
})

test('management titles use real snapshots or a human prompt, never the session id', async t => {
  const { ctx, index, manage } = await fixture(t)
  index.sessions.set('one', { title: ' one ', docs: [
    { type: 'user/message', chat: false, text: 'internal' },
    { type: 'user/message', chat: true, text: '  First\n question ' },
  ] })
  index.sessions.set('old', { title: '', docs: [] })
  ctx.sessionQuery.readTitleSnapshots = async ids => ids.filter(id => id === 'one' || id === 'old').map(sessionId => ({
    sessionId, value: { title: { title: sessionId === 'old' ? 'Recovered' : sessionId } },
  }))
  const { rows } = await manage({ action: 'list' })
  assert.deepEqual(rows.map(row => row.title), ['First question', 'Recovered', 'test live'])
  assert.equal(rows[0].descendants[0].title, 'test child')
})

test('refresh reads renamed and cleared titles, keeping cache only on a failed observation', async t => {
  const { ctx, index, manage } = await fixture(t)
  let title = 'First'
  index.sessions.get('old').docs = [{ type: 'user/message', chat: true, text: 'Original prompt' }]
  ctx.sessionQuery.readTitleSnapshots = async () => [
    { sessionId: 'one', status: 'fulfilled', value: { title: { title } } },
    { sessionId: 'old', status: 'fulfilled', value: {} },
    { sessionId: 'live', status: 'rejected' },
  ]
  const list = async () => (await manage({ action: 'list' })).rows.map(row => row.title)
  assert.equal((await list())[0], 'First')
  title = 'Renamed'
  assert.deepEqual(await list(), ['Renamed', 'Original prompt', 'test live'])
})

test('DSH title projections update the manager without reading unchanged logs again', async t => {
  const { ctx, index, manage } = await fixture(t)
  ctx.sessions.set('live', { id: 'live', seq: 10 })
  index.sessions.get('one').revision = 'abc'
  ctx.sessionProjections = {
    getProjections: session => ({ values: { title: 'Live ' + session.id } }),
    getProjectionsFromCache: header => ({ values: { title: 'Cached ' + header.id } }),
  }
  const reads = []
  ctx.sessionQuery.readTitleSnapshots = ids => { reads.push(...ids); return [] }
  const { rows } = await manage({ action: 'list' })
  assert.deepEqual(reads, ['old', 'child'])
  assert.deepEqual(rows.map(row => row.title), ['Cached one', 'test old', 'Live live'])
  ctx.sessionQuery.readTitleSnapshots = () => [{ sessionId: 'one', value: { title: { title: 'After rename' } } }]
  const refreshed = await manage({ action: 'list', refreshTitles: true })
  assert.equal(refreshed.rows[0].title, 'After rename')
})

test('blank classification checks live metadata or turns and preserves unreadable and textless conversations', async t => {
  const { ctx, index, manage } = await fixture(t)
  for (const id of index.sessions.keys()) index.sessions.set(id, { title: '', docs: [] })
  ctx.sessions.set('live', { blank: true })
  ctx.sessionQuery.getListMetadata = session => session
  ctx.sessionQuery.readTitleSnapshots = () => { throw new Error('unavailable') }
  const reads = []
  ctx.sessionQuery.listEvents = async id => {
    reads.push(id)
    if (id === 'child') throw new Error('unavailable')
    return id === 'old' ? [{ type: 'turn/start' }] : []
  }
  const { rows } = await manage({ action: 'list' })
  assert.deepEqual(reads, ['one', 'old', 'child'])
  assert.deepEqual(rows.filter(row => row.blank).map(row => row.id), ['one', 'live'])
  assert.ok(rows.every(row => row.title === ''))
  const single = await manage({ action: 'list', sessionId: 'live' })
  assert.equal(single.rows[0].blank, true)
})

test('manager uses registered workspace membership before the closest path and keeps unassigned rows', async t => {
  const { ctx, manage, headers } = await fixture(t)
  ctx.workspaceRegistry.list = () => [
    { id: 'root', title: 'Project', defaultEnvironmentId: '/work', sessionIds: ['one'] },
    { id: 'sub', title: 'Nested', defaultEnvironmentId: '/work/src', sessionIds: [] },
  ]
  headers.get('one').cwd = '/work/src'
  headers.get('old').cwd = '/work/src/lib'
  headers.get('live').cwd = '/workshop'
  headers.get('child').cwd = undefined
  const list = await manage({ action: 'list' })
  assert.deepEqual(list.workspaces.map(s => s.id), ['root', 'sub'])
  assert.deepEqual(list.rows.map(row => row.workspaceId), ['root', 'sub', undefined])
})

test('all workspaces appear together while quick deletion stays limited to the clicked session', async t => {
  const { ctx, manage, headers } = await fixture(t)
  ctx.workspaceRegistry.list = () => [
    { id: 'root', title: 'Demo', defaultEnvironmentId: '/work', sessionIds: ['one'] },
    { id: 'sub', title: 'Demo', defaultEnvironmentId: '/work/src', sessionIds: ['old'] },
  ]
  headers.get('one').cwd = '/work/src'
  headers.get('live').cwd = '/work/src/lib'
  const list = await manage({ action: 'list' })
  assert.deepEqual(list.rows.map(row => row.id), ['one', 'old', 'live'])
  assert.deepEqual((await manage({ action: 'list', sessionId: 'child' })).rows, [])
  assert.deepEqual(list.workspaces.map(space => space.id), ['root', 'sub'])
  const single = await manage({ action: 'list', sessionId: 'old' })
  assert.deepEqual(single.rows.map(row => row.id), ['old'])
  await assert.rejects(manage({ action: 'delete', ids: ['one'], confirmed: 1, ticket: single.ticket }), /invalid/)
})

test('a blank session that gained messages since listing survives, without blocking unchanged siblings', async t => {
  const f = await fixture(t)
  f.index.sessions.set('one', { title: '', docs: [] })
  f.ctx.sessionQuery.listEvents = async () => []
  const storage = f.ctx.sessionPersistence
  const stat = storage.stat.bind(storage)
  storage.list = () => Promise.all([...f.headers.keys()].map(stat))
  const { rows, ticket } = await f.manage({ action: 'list' })
  assert.ok(rows[0].blank)
  assert.equal('revision' in rows[0], false)
  storage.stat = async id => id === 'one' ? { ...await stat(id), revision: 'new' } : stat(id)
  const result = await f.manage({ action: 'delete', ids: ['one', 'old'], confirmed: 2, confirmedSubagents: 1, ticket })
  assert.deepEqual(result.failed, [{ id: 'one', reason: 'changed' }])
  assert.deepEqual(result.removed, ['old'])
  assert.equal(await readFile(f.log('one'), 'utf8'), 'test')
})

test('a buffered turn blocks deletion even before the file revision changes', async t => {
  const f = await fixture(t)
  const live = { seq: 1 }
  f.ctx.sessions.set('live', live)
  const { ticket } = await f.manage({ action: 'list', sessionId: 'live' })
  live.seq++
  const result = await f.manage({ action: 'delete', ids: ['live'], confirmed: 1, ticket })
  assert.deepEqual(result.failed, [{ id: 'live', reason: 'changed' }])
  assert.equal(f.ctx.sessions.get('live'), live)
})

test('a missing list revision cannot be filled in by the delete request', async t => {
  const f = await fixture(t)
  f.ctx.sessionPersistence.list = () => []
  const { ticket } = await f.manage({ action: 'list' })
  const result = await f.manage({ action: 'delete', ids: ['one'], confirmed: 1, confirmedSubagents: 1, revision: 'abc', ticket })
  assert.deepEqual(result.failed, [{ id: 'one', reason: 'unsupported', child: 'test child', size: 2 }])
  assert.equal(await readFile(f.log('one'), 'utf8'), 'test')
})

test('a changed revision under the lock aborts and releases the writer lease', async t => {
  const f = await fixture(t)
  const storage = f.ctx.sessionPersistence
  const stat = storage.stat.bind(storage)
  storage.stat = async id => f.locks.has(id) ? { ...await stat(id), revision: 'new' } : stat(id)
  assert.deepEqual((await f.request('delete', ['one'])).failed, [{ id: 'one', reason: 'changed' }])
  assert.equal(f.locks.size, 0)
  assert.equal(await readFile(f.log('one'), 'utf8'), 'test')
})

test('delete requires the exact list, a matching confirmation count and an unused ticket', async t => {
  const { manage, log } = await fixture(t)
  const { ticket } = await manage({ action: 'list', sessionId: 'one' })
  const command = { ticket, action: 'delete', ids: ['one'], confirmed: 1, confirmedSubagents: 1 }
  await assert.rejects(manage({ ...command, confirmedSubagents: 0 }), /invalid/)
  await assert.rejects(manage({ ...command, ids: ['child'] }), /invalid/)
  await assert.rejects(manage({ ...command, confirmed: 0 }), /invalid/)
  await assert.rejects(manage({ ...command, ids: ['one', 'one'], confirmed: 2 }), /invalid/)
  await assert.rejects(manage({ ...command, ids: ['../one'] }), /invalid/)
  assert.equal(await readFile(log('one'), 'utf8'), 'test')
  const result = await manage(command)
  assert.deepEqual(result.removed, ['child', 'one'])
  await assert.rejects(manage(command), /expired/)
})

test('only confirmed JSONL session directories and caches are removed, including descendants but never projects', async t => {
  const f = await fixture(t)
  const project = join(f.dir, 'project.txt')
  await writeFile(project, 'keep')
  f.busy.add('live')
  const result = await f.request('delete', ['one', 'live', 'old'])
  assert.deepEqual(result.removed, ['child', 'one', 'old'])
  assert.deepEqual(result.failed, [{ id: 'live', reason: 'busy' }])
  assert.deepEqual(result.warnings, [])
  assert.deepEqual(f.removed, ['child', 'one', 'old'])
  assert.deepEqual(f.workspace.sessionIds, ['live'])
  assert.deepEqual([...f.cached], ['live'])
  assert.equal(f.archived.size, 0)
  assert.equal(f.locks.size, 0)
  for (const id of result.removed) {
    assert.equal(f.index.sessions.has(id), false)
    await assert.rejects(lstat(f.folder(id)), { code: 'ENOENT' })
    await assert.rejects(lstat(join(f.index.cacheDir, id + '.json')), { code: 'ENOENT' })
  }
  assert.equal(await readFile(f.log('live'), 'utf8'), 'test')
  assert.equal(await readFile(project, 'utf8'), 'keep')
})

test('deletion follows nested sides and subagents only after both counts match', async t => {
  const f = await fixture(t)
  Object.assign(f.headers.get('live'), { origin: 'side', parentSession: 'child' })
  Object.assign(f.headers.get('old'), { origin: 'subagent', parentSession: 'live' })
  const { rows, ticket } = await f.manage({ action: 'list', sessionId: 'one' })
  assert.equal(rows.length, 1)
  assert.deepEqual(rows[0].descendants.map(row => row.id), ['child', 'live', 'old'])
  const command = { action: 'delete', ids: ['one'], confirmed: 1, confirmedSubagents: 2, ticket }
  await assert.rejects(f.manage(command), /invalid/)
  await assert.rejects(f.manage({ ...command, confirmedSubagents: 1, confirmedSides: 2 }), /invalid/)
  const result = await f.manage({ ...command, confirmedSides: 1 })
  assert.deepEqual(result.removed, ['old', 'live', 'child', 'one'])
  assert.deepEqual(f.announced, [result.removed])
  assert.deepEqual(f.flushed, result.removed.map(id => [id, f.folder(id)]))
  assert.equal(f.locks.size, 0)
})

test('quick deletion of a side keeps its parent, siblings and rewind forks', async t => {
  const f = await fixture(t)
  Object.assign(f.headers.get('live'), { origin: 'side', parentSession: 'one' })
  Object.assign(f.headers.get('old'), { origin: 'rewind', parentSession: 'live' })
  const { rows, ticket } = await f.manage({ action: 'list', sessionId: 'live' })
  assert.deepEqual(rows.map(row => row.id), ['live'])
  const result = await f.manage({ action: 'delete', ids: ['live'], confirmed: 1, ticket })
  assert.deepEqual(result.removed, ['live'])
  assert.deepEqual([...f.headers.keys()], ['one', 'old', 'child'])
})

test('a busy or newly linked side blocks the whole family, without affecting archive scope', async t => {
  const f = await fixture(t)
  const { ticket } = await f.manage({ action: 'list' })
  Object.assign(f.headers.get('live'), { origin: 'side', parentSession: 'one' })
  const result = await f.manage({ action: 'delete', ticket, ids: ['one'], confirmed: 1, confirmedSubagents: 1 })
  assert.equal(result.failed[0].reason, 'changed')
  f.busy.add('live')
  assert.equal((await f.request('delete', ['one'])).failed[0].reason, 'busy')
  assert.equal(f.locks.size, 0)
  assert.deepEqual(f.flushed, [])
  await f.request('archive', ['one'])
  assert.deepEqual([...f.archived], ['old', 'one'])
})

test('an unsupported host cannot detach or delete sessions', async t => {
  const f = await fixture(t)
  delete f.ctx.sessionPersistence.reserveDeletion
  f.ctx.sessions.set('one', { seq: 0 })
  assert.deepEqual((await f.request('delete', ['one'])).failed, [{ id: 'one', reason: 'unsupported' }])
  assert.ok(f.ctx.sessions.has('one'))
  assert.equal(await readFile(f.log('one'), 'utf8'), 'test')
})

test('a busy, locked or changed descendant protects the entire group and releases other leases', async t => {
  const f = await fixture(t)
  Object.assign(f.headers.get('old'), { origin: 'subagent', parentSession: 'child' })
  f.busy.add('old')
  const result = await f.request('delete', ['one', 'live'])
  const member = { id: 'one', child: 'test old', size: 3 }
  assert.deepEqual(result.failed, [{ ...member, reason: 'busy' }])
  assert.deepEqual(result.removed, ['live'])
  f.busy.clear()
  f.locks.add('old')
  assert.deepEqual((await f.request('delete', ['one'])).failed, [{ ...member, reason: 'locked' }])
  assert.deepEqual([...f.locks], ['old'])
  f.locks.clear()
  const store = f.ctx.sessionPersistence
  const stat = store.stat.bind(store)
  store.stat = async id => id === 'old' && f.locks.has(id) ? { ...await stat(id), revision: 'changed' } : stat(id)
  assert.deepEqual((await f.request('delete', ['one'])).failed, [{ ...member, reason: 'changed' }])
  assert.equal(f.locks.size, 0)
  for (const id of ['one', 'child', 'old']) assert.equal(await readFile(f.log(id), 'utf8'), 'test')
})

test('new or reparented children invalidate confirmation, orphans are independently removable', async t => {
  const f = await fixture(t)
  const list = () => f.manage({ action: 'list', sessionId: 'one' })
  const remove = ({ ticket }) => f.manage({ action: 'delete', ids: ['one'], confirmed: 1, confirmedSubagents: 1, ticket })
  const before = await list()
  Object.assign(f.headers.get('live'), { origin: 'subagent', parentSession: 'one' })
  assert.deepEqual((await remove(before)).failed, [{ id: 'one', reason: 'changed' }])
  f.headers.get('live').parentSession = 'missing'
  const second = await list()
  f.headers.get('child').parentSession = 'old'
  assert.deepEqual((await remove(second)).failed, [{ id: 'one', reason: 'changed', child: 'test child', size: 2 }])
  assert.equal(f.removed.length, 0)
  assert.deepEqual((await f.request('delete', ['live'])).removed, ['live'])
  assert.equal(f.locks.size, 0)
})

test('a batch shares one locked family scan and releases all leases when the scan fails', async t => {
  const f = await fixture(t)
  const { ticket } = await f.manage({ action: 'list' })
  let scans = 0
  f.ctx.sessionQuery.listSessions = async () => {
    scans++
    assert.equal(f.locks.size, 4)
    throw new Error('unavailable')
  }
  const result = await f.manage({ action: 'delete', ids: ['one', 'old', 'live'], confirmed: 3, confirmedSubagents: 1, ticket })
  assert.equal(scans, 1)
  assert.deepEqual(result.failed.map(row => row.reason), ['unavailable', 'unavailable', 'unavailable'])
  assert.equal(f.locks.size, 0)
  assert.deepEqual(result.removed, [])
  for (const id of f.headers.keys()) assert.equal(await readFile(f.log(id), 'utf8'), 'test')
})

async function interrupted(f, committed) {
  const store = f.ctx.sessionPersistence
  const entries = ['one', 'child'].map(id => ({ row: f.headers.get(id), physicalDir: f.folder(id) }))
  return withJournal(store, false, async journal => {
    await stageDeletion(journal, entries)
    const [name] = await readdir(journal.base)
    const dir = join(journal.base, name)
    assert.equal(journal.base, join(f.dir, '.dgs-delete-sessions'))
    assert.ok(!(await readdir(join(f.root, '--demo--'))).some(name => name.startsWith('.dgs-delete-')))
    if (!committed) {
      await rename(join(dir, 'committed.json'), join(dir, 'pending.json'))
      // Simulate interruption after only the child was moved.
      await rename(join(dir, '1'), f.folder('one'))
    }
    return dir
  })
}

test('startup restores a partially staged family outside the scanner and never overwrites a replacement', async t => {
  const f = await fixture(t)
  const dir = await interrupted(f, false)
  await mkdir(f.folder('child'))
  await writeFile(f.log('child'), 'new')
  const warnings = []
  await recoverSessionDeletions(f.ctx, f.index, { warn: (...args) => warnings.push(args) })
  assert.equal(warnings.length, 1)
  assert.equal(await readFile(f.log('child'), 'utf8'), 'new')
  assert.equal(await readFile(join(dir, '0', 'session.v4.jsonl.zstd'), 'utf8'), 'test')
  await rename(f.folder('child'), join(f.dir, 'replacement'))
  await recoverSessionDeletions(f.ctx, f.index)
  for (const id of ['one', 'child']) assert.equal(await readFile(f.log(id), 'utf8'), 'test')
  assert.deepEqual(f.removed, [])
  await assert.rejects(lstat(dir), { code: 'ENOENT' })
})

test('pending rollback protects an apparently childless parent but not unrelated groups', async t => {
  const f = await fixture(t)
  const before = await f.manage({ action: 'list', sessionId: 'one' })
  const dir = await interrupted(f, false)
  // An empty replacement directory obstructs rollback without providing a
  // readable session. Only the parent is visible to the next corpus scan.
  await mkdir(f.folder('child'))
  const warnings = []
  await recoverSessionDeletions(f.ctx, f.index, { warn: (...args) => warnings.push(args) })
  assert.equal(warnings.length, 1)
  f.ctx.sessionQuery.listSessions = async () =>
    (await Promise.all([...f.headers.keys()].map(id => f.ctx.sessionPersistence.stat(id)))).filter(Boolean)
  const expected = [{ id: 'one', reason: 'recoveryPending' }]
  const late = await f.manage({ action: 'delete', ticket: before.ticket, ids: ['one'], confirmed: 1, confirmedSubagents: 1 })
  assert.deepEqual(late.failed, expected)
  const quick = await f.manage({ action: 'list', sessionId: 'one' })
  assert.equal(quick.rows[0].descendants.length, 0)
  assert.equal(quick.rows[0].recoveryPending, true)
  const result = await f.request('delete', ['old', 'one'])
  assert.deepEqual(result.removed, ['old'])
  assert.deepEqual(result.failed, expected)
  assert.equal(await readFile(f.log('one'), 'utf8'), 'test')
  assert.equal(await readFile(join(dir, '0', 'session.v4.jsonl.zstd'), 'utf8'), 'test')
  await rename(f.folder('child'), join(f.dir, 'replacement'))
  await recoverSessionDeletions(f.ctx, f.index)
  const recovered = await f.manage({ action: 'list', sessionId: 'one' })
  assert.ok(!recovered.rows[0].recoveryPending)
  assert.deepEqual(recovered.rows[0].descendants.map(row => row.id), ['child'])
  assert.deepEqual((await f.request('delete', ['one'])).removed, ['child', 'one'])
})

test('a replacement blocks committed cleanup for the whole family before any notification', async t => {
  const f = await fixture(t)
  f.headers.get('child').origin = 'side'
  const dir = await interrupted(f, true)
  await mkdir(f.folder('one'))
  await writeFile(f.log('one'), 'replacement')
  await recoverSessionDeletions(f.ctx, f.index)
  assert.equal(await readFile(f.log('one'), 'utf8'), 'replacement')
  assert.ok((await lstat(dir)).isDirectory())
  assert.deepEqual(f.removed, [])
  assert.deepEqual(f.flushed, [])
  assert.deepEqual(f.announced, [])
})

test('startup completes committed cleanup once, including stale workspace and index references', async t => {
  const f = await fixture(t)
  const dir = await interrupted(f, true)
  await recoverSessionDeletions(f.ctx, f.index)
  await recoverSessionDeletions(f.ctx, f.index)
  assert.deepEqual(f.removed, ['child', 'one'])
  assert.deepEqual(f.announced, [f.removed])
  assert.deepEqual(f.flushed, f.removed.map(id => [id, f.folder(id)]))
  assert.deepEqual(f.workspace.sessionIds, ['old', 'live'])
  assert.equal(f.index.sessions.has('child'), false)
  await assert.rejects(lstat(dir), { code: 'ENOENT' })
  assert.equal(await readFile(f.log('old'), 'utf8'), 'test')
})

test('a locked cold child does not detach an idle live parent', async t => {
  const f = await fixture(t)
  const sessions = f.ctx.sessions
  const parent = { id: 'one', seq: 2, data: { close() {} } }
  sessions.set('one', parent)
  sessions.flush = async () => true
  sessions.liveEntryFor = session => ({ session, announcement: 'complete' })
  sessions.detachEntered = entry => sessions.delete(entry.session.id)
  f.locks.add('child')
  const first = await f.request('delete', ['one'])
  assert.deepEqual(first.detached, [])
  assert.equal(first.failed[0].child, 'test child')
  assert.equal(sessions.get('one'), parent)
  f.locks.clear()
  f.locks.add('one')
  const second = await f.request('delete', ['one'])
  assert.deepEqual(second.detached, ['one'])
  assert.equal(await readFile(f.log('child'), 'utf8'), 'test')
})

test('a late directory move failure restores the already staged descendants', async t => {
  const f = await fixture(t)
  const entries = ['one', 'child'].map(id => ({ row: f.headers.get(id), physicalDir: f.folder(id) }))
  let visits = 0
  await withJournal(f.ctx.sessionPersistence, false, async journal => {
    await assert.rejects(stageDeletion(journal, entries, row => {
      if (row?.id === 'one' && ++visits === 2) throw new Error('move failed')
    }), /move failed/)
    assert.deepEqual(await readdir(journal.base), [])
  })
  assert.equal(await readFile(f.log('one'), 'utf8'), 'test')
  assert.equal(await readFile(f.log('child'), 'utf8'), 'test')
  assert.ok(!(await readdir(join(f.root, '--demo--'))).some(name => name.startsWith('.dgs-delete-')))
  assert.ok(f.cached.has('child'))
})

test('a busy grandchild is identified even if the host also reports activity for both ancestors', async t => {
  const f = await fixture(t)
  Object.assign(f.headers.get('live'), { origin: 'subagent', parentSession: 'child' })
  for (const id of ['one', 'child', 'live']) f.busy.add(id)
  const result = await f.request('delete', ['one'])
  assert.deepEqual(result.failed, [{ id: 'one', reason: 'busy', child: 'test live', size: 3 }])
  assert.deepEqual(f.removed, [])
})

test('a subagent cycle cannot authorize a deletion', async t => {
  const f = await fixture(t)
  Object.assign(f.headers.get('one'), { origin: 'subagent', parentSession: 'child' })
  const list = await f.manage({ action: 'list' })
  assert.deepEqual(list.rows.filter(row => row.anomaly).map(row => row.id), ['one', 'child'])
  await assert.rejects(f.request('archive', ['child']), /invalid/)
  await assert.rejects(f.request('delete', ['one']), /invalid/)
  await assert.rejects(f.request('delete', ['child']), /invalid/)
  assert.equal(f.removed.length, 0)
})

test('refuse wrong ownership, shared storage, changed revisions and busy leases', async t => {
  const f = await fixture(t)
  const storage = f.ctx.sessionPersistence
  const orig = storage.stat.bind(storage)
  f.headers.get('child').origin = 'rewind'
  f.locks.add('live')
  let reads = 0
  storage.stat = async id => {
    const row = await orig(id)
    if (id === 'one') row.location.path = f.log('old')
    if (id === 'old') row.location.kind = 'sqlite'
    if (id === 'child') row.revision = String(++reads)
    return row
  }
  const result = await f.request('delete', [...f.headers.keys()])
  assert.deepEqual(result.failed.map(r => r.reason), ['unsafe', 'unsupported', 'locked', 'changed'])
  assert.equal(f.removed.length, 0)
  for (const id of f.headers.keys()) assert.equal(await readFile(f.log(id), 'utf8'), 'test')
})

test('a cleanup failure reports a warning, still clears search and never offers the deleted log for retry', async t => {
  const f = await fixture(t)
  const detach = f.workspace.detachSession
  f.workspace.detachSession = async () => { throw new Error('registry offline') }
  const result = await f.request('delete', ['one'])
  assert.deepEqual(result.warnings, ['one'])
  assert.deepEqual(result.removed, ['child', 'one'])
  assert.deepEqual(result.failed, [])
  assert.equal(f.index.sessions.has('one'), false)
  assert.equal(f.cached.has('one'), false)
  f.workspace.detachSession = detach
  await recoverSessionDeletions(f.ctx, f.index)
  assert.deepEqual(f.workspace.sessionIds, ['old', 'live'])
  assert.deepEqual(f.announced, [['child', 'one']])
})

test('a redirected DSH home permits deletion of just the selected blank session', async t => {
  const f = await fixture(t)
  f.headers.get('child').origin = 'rewind'
  const alias = await mkdtemp(join(tmpdir(), 'dgs-home-'))
  t.after(() => rm(alias, { recursive: true, force: true }))
  const home = join(alias, '.dsh')
  await symlink(f.dir, home, 'junction')
  const store = f.ctx.sessionPersistence
  store.root = join(home, 'sessions')
  const logical = join(store.root, '--demo--', 'one')
  const held = new Set([logical])
  store.acquireLease = async (id, cwd, dir) => {
    if (id === 'dgs-delete-journal') return { release() {} }
    assert.ok(dir === logical || dir === f.folder('one'))
    if (held.has(dir)) throw new Error('locked')
    held.add(dir)
    return { release: () => held.delete(dir) }
  }
  store.locate = ({ id }) => ({ kind: 'jsonl', path: join(store.root, '--demo--', id, 'session.v4.jsonl.zstd') })
  store.stat = async id => ({ header: f.headers.get(id), location: store.locate({ id }), revision: 'same' })
  f.index.sessions.set('one', { title: '', docs: [] })
  f.ctx.sessionQuery.listEvents = async () => []
  assert.deepEqual((await f.request('delete', ['one'])).failed, [{ id: 'one', reason: 'locked' }])
  assert.equal(await readFile(f.log('one'), 'utf8'), 'test')
  held.delete(logical)
  if (process.platform === 'win32') {
    held.add(f.folder('one'))
    assert.deepEqual((await f.request('delete', ['one'])).failed, [{ id: 'one', reason: 'locked' }])
    assert.equal(held.has(logical), false)
    held.delete(f.folder('one'))
  }
  const result = await f.request('delete', ['one'])
  assert.equal(held.size, 0)
  assert.deepEqual(result.failed, [])
  assert.deepEqual(result.removed, ['one'])
  await assert.rejects(lstat(f.folder('one')), { code: 'ENOENT' })
  assert.equal(await readFile(f.log('old'), 'utf8'), 'test')
})

test('a junction inside storage cannot redirect a project even with a matching session id', async t => {
  const f = await fixture(t)
  const store = f.ctx.sessionPersistence
  await symlink(join(f.root, '--demo--'), join(f.root, '--redirect--'), 'junction')
  store.locate = ({ id }) => ({ kind: 'jsonl', path: join(f.root, '--redirect--', id, 'session.v4.jsonl.zstd') })
  store.stat = async id => ({ header: f.headers.get(id), location: store.locate({ id }), revision: 'same' })
  const result = await f.request('delete', ['one'])
  assert.deepEqual(result.failed, [{ id: 'one', reason: 'unsafe', child: 'test child', size: 2 }])
  assert.equal(await readFile(f.log('one'), 'utf8'), 'test')
})

test('a redirected session folder cannot remove another session', async t => {
  const f = await fixture(t)
  const id = 'redirect'
  f.headers.set(id, { id, createdAt: 100 })
  await symlink(f.folder('old'), f.folder(id), 'junction')
  const result = await f.request('delete', [id])
  assert.equal(result.failed[0].reason, 'unsafe')
  assert.equal(await readFile(f.log('old'), 'utf8'), 'test')
})

test('an idle DSH session releases its exact writer and pin; running or pending work is never cancelled', async t => {
  const f = await fixture(t)
  const { sessions, agents } = f.ctx
  const live = { id: 'live', data: { close: async () => f.locks.delete('live') } }
  f.locks.add('live')
  sessions.set('live', live)
  sessions.flush = async () => true
  sessions.liveEntryFor = session => ({ session, announcement: 'complete' })
  sessions.detachEntered = entry => sessions.delete(entry.session.id)
  const agent = { session: live, status: 'running', phase: { kind: 'idle' }, inbox: { hasPending: true }, scope: { dispose() {} } }
  agents.set('live', agent)
  agents.store = new Map([['live', { agent }]])
  agents.detachEntered = entry => agents.delete(entry.agent.session.id)
  const remove = () => f.request('delete', ['live'])
  assert.equal((await remove()).failed[0].reason, 'busy')
  agent.status = 'idle'
  assert.equal((await remove()).failed[0].reason, 'busy')
  assert.equal(agents.get('live'), agent)
  agent.inbox.hasPending = false
  assert.deepEqual((await remove()).removed, ['live'])
  assert.equal(f.pinned.size, 0)
  assert.equal(f.locks.size, 0)
})

test('version and API checks guard listing and recheck deletion after a host change', async t => {
  for (const version of [undefined, 'unknown', '0.3.9', '0.4.0-beta.3', '0.4.0-rc.1']) assert.equal(supportsHost(version), false)
  for (const version of ['0.4.0-rc.2', '0.4.0-rc.10', '0.4.0', '0.4.1+build', '1.0.0']) assert.equal(supportsHost(version), true)
  const f = await fixture(t)
  f.index.runtime = { hostVersion: '0.4.0-rc.1' }
  assert.equal((await f.manage({ action: 'list' })).deletionIssue, 'hostVersion')
  assert.equal((await f.request('delete', ['one'])).failed[0].reason, 'hostVersion')
  f.index.runtime.hostVersion = '0.4.0-rc.2'
  const { ticket, deletionIssue } = await f.manage({ action: 'list' })
  assert.equal(deletionIssue, undefined)
  f.ctx.sessionPersistence.capabilities = () => { throw new Error('unloaded') }
  const result = await f.manage({ action: 'delete', ticket, ids: ['old'], confirmed: 1 })
  assert.equal(result.failed[0].reason, 'unsupported')
  assert.equal(await readFile(f.log('old'), 'utf8'), 'test')
})
