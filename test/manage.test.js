import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, mkdir, writeFile, rm, readFile, lstat, realpath, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createSessionManager } from '../lib/session-manager.js'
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
  const cached = new Set()
  const index = new SessionIndex({ cacheDir })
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
      unpinSession: id => pinned.delete(id),
    },
    sessionPersistence: {
      root, locate: header => ({ kind: 'jsonl', path: log(header.id) }),
      async stat(id) {
        const header = headers.get(id)
        if (header && await lstat(log(id)).catch(() => false)) {
          return { header, revision: 'abc', location: this.locate(header) }
        }
      },
      async acquireLease(id, cwd, path) {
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
    const { ticket } = await manage({ action: 'list' })
    return manage({ action, ids, ticket, confirmed: ids.length })
  }
  return { dir, root, folder, log, headers, archived, pinned, busy, locks, removed, cached,
    index, ctx, workspace, manage, request }
}

test('manager lists both states and partial archive / restore affects only the selection', async t => {
  const { manage, request, busy, archived } = await fixture(t)
  const { rows } = await manage({ action: 'list' })
  assert.equal(rows.length, 4)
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
  ctx.sessionQuery.readTitleSnapshots = async ids => ids.map(sessionId => ({
    sessionId, value: { title: { title: sessionId === 'old' ? 'Recovered' : sessionId } },
  }))
  const { rows } = await manage({ action: 'list' })
  assert.deepEqual(rows.map(row => row.title), ['First question', 'Recovered', 'test live', 'test child'])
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
    { id: 'root', title: 'Project', path: '/work', sessionIds: ['one'] },
    { id: 'sub', title: 'Nested', path: '/work/src', sessionIds: [] },
  ]
  headers.get('one').cwd = '/work/src'
  headers.get('old').cwd = '/work/src/lib'
  headers.get('live').cwd = '/workshop'
  headers.get('child').cwd = undefined
  const list = await manage({ action: 'list' })
  assert.deepEqual(list.workspaces.map(s => s.id), ['root', 'sub'])
  assert.deepEqual(list.rows.map(row => row.workspaceId), ['root', 'sub', undefined, undefined])
})

test('workspace lists and tickets stay scoped even for duplicate names, nested folders and missing workspaces', async t => {
  const { ctx, manage, headers } = await fixture(t)
  ctx.workspaceRegistry.list = () => [
    { id: 'root', title: 'Demo', path: '/work', sessionIds: ['one'] },
    { id: 'sub', title: 'Demo', path: '/work/src', sessionIds: ['old'] },
  ]
  headers.get('one').cwd = '/work/src'
  headers.get('live').cwd = '/work/src/lib'
  const list = await manage({ action: 'list', workspaceId: 'sub' })
  assert.deepEqual(list.rows.map(row => row.id), ['old', 'live'])
  assert.deepEqual(list.workspaces.map(space => space.id), ['sub'])
  await assert.rejects(manage({ action: 'delete', ids: ['one'], confirmed: 1, ticket: list.ticket }), /invalid/)
  const missing = await manage({ action: 'list', workspaceId: 'gone' })
  assert.deepEqual(missing.rows, [])
  assert.deepEqual(missing.workspaces, [])
})

test('delete requires the exact list, a matching confirmation count and an unused ticket', async t => {
  const { manage, log } = await fixture(t)
  const { ticket } = await manage({ action: 'list', sessionId: 'one' })
  const command = { ticket, action: 'delete', ids: ['one'], confirmed: 1 }
  await assert.rejects(manage({ ...command, ids: ['child'] }), /invalid/)
  await assert.rejects(manage({ ...command, confirmed: 0 }), /invalid/)
  await assert.rejects(manage({ ...command, ids: ['one', 'one'], confirmed: 2 }), /invalid/)
  await assert.rejects(manage({ ...command, ids: ['../one'] }), /invalid/)
  assert.equal(await readFile(log('one'), 'utf8'), 'test')
  const result = await manage(command)
  assert.deepEqual(result.removed, ['one'])
  await assert.rejects(manage(command), /expired/)
})

test('only confirmed JSONL session directories and caches are removed, never projects or child sessions', async t => {
  const f = await fixture(t)
  const project = join(f.dir, 'project.txt')
  await writeFile(project, 'keep')
  f.busy.add('live')
  const result = await f.request('delete', ['one', 'live', 'old'])
  assert.deepEqual(result.removed, ['one', 'old'])
  assert.deepEqual(result.failed, [{ id: 'live', reason: 'busy' }])
  assert.deepEqual(result.warnings, [])
  assert.deepEqual(f.removed, ['one', 'old'])
  assert.deepEqual(f.workspace.sessionIds, ['live', 'child'])
  assert.deepEqual([...f.cached], ['live', 'child'])
  assert.equal(f.archived.size, 0)
  assert.equal(f.locks.size, 0)
  for (const id of result.removed) {
    assert.equal(f.index.sessions.has(id), false)
    await assert.rejects(lstat(f.folder(id)), { code: 'ENOENT' })
    await assert.rejects(lstat(join(f.index.cacheDir, id + '.json')), { code: 'ENOENT' })
  }
  for (const id of ['live', 'child']) assert.equal(await readFile(f.log(id), 'utf8'), 'test')
  assert.equal(await readFile(project, 'utf8'), 'keep')
})

test('refuse wrong ownership, shared storage, changed revisions and busy leases', async t => {
  const f = await fixture(t)
  const storage = f.ctx.sessionPersistence
  const orig = storage.stat.bind(storage)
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
  f.workspace.detachSession = async () => { throw new Error('registry offline') }
  const result = await f.request('delete', ['one'])
  assert.deepEqual(result.warnings, ['one'])
  assert.deepEqual(result.removed, ['one'])
  assert.deepEqual(result.failed, [])
  assert.equal(f.index.sessions.has('one'), false)
  assert.equal(f.cached.has('one'), false)
})

test('a redirected DSH home permits deletion of just the selected blank session', async t => {
  const f = await fixture(t)
  const alias = await mkdtemp(join(tmpdir(), 'dgs-home-'))
  t.after(() => rm(alias, { recursive: true, force: true }))
  const home = join(alias, '.dsh')
  await symlink(f.dir, home, 'junction')
  const store = f.ctx.sessionPersistence
  store.root = join(home, 'sessions')
  store.locate = ({ id }) => ({ kind: 'jsonl', path: join(store.root, '--demo--', id, 'session.v4.jsonl.zstd') })
  store.stat = async id => ({ header: f.headers.get(id), location: store.locate({ id }), revision: 'same' })
  f.index.sessions.set('one', { title: '', docs: [] })
  f.ctx.sessionQuery.listEvents = async () => []
  const result = await f.request('delete', ['one'])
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
  assert.deepEqual(result.failed, [{ id: 'one', reason: 'unsafe' }])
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

test('an idle rc.4 session releases its exact writer and pin; running or pending work is never cancelled', async t => {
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
