import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, readFile, readdir, rm, writeFile, mkdir, link, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { Catalog } from '../lib/catalog.js'
import { ResourceCatalog } from '../lib/resources.js'
import { SessionIndex, sessionWorkspaces } from '../lib/session-index.js'
import { collectMatches, findSession, findExcerpt, matchPage } from '../lib/session-find.js'
import { isInsideRoots, readPreview, searchFiles } from '../lib/file-search.js'
import { buildSnippet, parseQuery, scoreText } from '../lib/text.js'
import { runtimeInfo } from '../lib/roots.js'
import { apply } from '../lib/index.js'

async function temp(t) {
  const dir = await mkdtemp(join(tmpdir(), 'dgs-test-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  return dir
}

test('terms must all match, literal phrase ranks higher', () => {
  const query = parseQuery('会话 西瓜')
  assert.equal(scoreText('会话内容', query).score, 0)
  assert.ok(scoreText('会话 西瓜', query).score > scoreText('西瓜和会话', query).score)
})

test('a snippet ending at the last character keeps its entire highlight', () => {
  const text = '前'.repeat(60) + '中文'
  const snippet = buildSnippet(text, [[60, 62]])
  assert.equal(snippet.text.slice(...snippet.ranges[0]), '中文')
})

test('title outranks body, respects filters and archived status', () => {
  const idx = new SessionIndex({})
  idx.archived.add('title')
  for (const [id, title, type, text] of [
    ['tool', '', 'tool/result', '项目复盘'],
    ['user', '', 'user/message', '项目复盘'],
    ['title', '项目复盘', 'assistant/message', '其他内容'],
  ]) idx.sessions.set(id, { id, title, header: {}, docs: [{ seq: 1, type, text, time: 30 }] })
  const hits = idx.search('项目复盘').sessions
  assert.deepEqual(hits.map(item => item.sessionId), ['title', 'user', 'tool'])
  assert.ok(hits[0].titleOnly && hits[0].archived)
  assert.equal(idx.search('复盘', { filters: { eventTypes: ['user'] } }).total, 1)
  assert.equal(idx.search('复盘', { filters: { sinceMs: 31 } }).total, 0)
  assert.equal(idx.search('复盘', { filters: { archived: 'no' } }).total, 2)
  assert.equal(idx.event('title', -1).around[0].text, '其他内容')
})

test('restore and re-archive are reflected in searches and file references before the next index sync', () => {
  const registry = { archivedSessionIds: ['demo'] }
  const idx = new SessionIndex({ workspaceRegistry: registry })
  idx.sessions.set('demo', { id: 'demo', header: {}, docs: [{ seq: 1, type: 'user/message', text: 'a.txt' }] })
  for (const archived of [true, false, true]) {
    registry.archivedSessionIds = archived ? ['demo'] : []
    assert.equal(idx.search('a.txt').sessions[0].archived, archived)
    assert.equal(idx.sessionsMentioning('a.txt')[0].archived, archived)
  }
})

test('workspace filter and labels respect explicit ownership and the nearest nested fallback', () => {
  const idx = new SessionIndex({ workspaceRegistry: {
    environments: {
      get: path => ({ resources: [{ kind: 'dir', path }] }),
      mainDirectory: path => path,
    },
    list: () => [
      { id: 'root', defaultEnvironmentId: '/work/', sessionIds: ['explicit'] },
      { id: 'child', defaultEnvironmentId: '/work/pkg/', sessionIds: ['linked'] },
    ],
  } })
  for (const [id, cwd] of [['explicit', '/work/pkg'], ['nested', '\\work\\pkg\\lib'], ['linked', 'D:/elsewhere'], ['unassigned', '/workshop']]) {
    idx.sessions.set(id, { id, header: { cwd }, title: 'demo', docs: [] })
  }
  const search = workspaceId => idx.search('demo', { filters: { workspaceId } }).sessions
  assert.deepEqual(search('root').map(row => row.sessionId), ['explicit'])
  assert.deepEqual(search('child').map(row => row.sessionId), ['nested', 'linked'])
  assert.ok(search('child').every(row => row.workspace.id === 'child'))
  assert.equal(search('missing').length, 0)
  assert.equal(search().length, 4)
})

test('expanded Unicode lowercase maps back to original titles, text, tool previews and excerpts', async () => {
  const text = 'İ 😀 ABC! İ ABC?'
  const events = [
    { seq: 1, type: 'user/message', data: { content: text } },
    { seq: 2, type: 'tool/result', data: { message: { content: text } } },
  ]
  const api = { readSession: async () => ({ events }), readEvent: async () => ({ target: events[0] }) }
  const idx = new SessionIndex({ sessionQuery: api })
  idx.writeCache = async () => {}
  await idx.buildOne({ header: { id: 'test' } }, '1')
  idx.sessions.get('test').title = text
  const hit = idx.search('abc').sessions[0]
  const highlighted = (text, ranges) => ranges.map(([a, b]) => text.slice(a, b))
  assert.deepEqual(highlighted(hit.title, hit.titleRanges), ['ABC', 'ABC'])
  assert.deepEqual(highlighted(hit.snippet, hit.ranges), ['ABC', 'ABC'])
  const snapshot = await collectMatches(api, 'test', 'abc')
  for (const scope of ['chat', 'other']) {
    const page = matchPage(snapshot, scope)
    assert.deepEqual(page.items.map(row => highlighted(row.text, row.ranges)[0]), ['ABC', 'ABC'])
  }
  const excerpt = await findExcerpt(api, 'test', 'abc', 1, 1)
  assert.deepEqual(highlighted(excerpt.text, excerpt.ranges), ['ABC'])
  const partial = matchPage(await collectMatches(api, 'test', 'i')).items[0]
  assert.deepEqual(highlighted(partial.text, partial.ranges), ['İ'])
})

test('Unicode case expansion does not move filename or content hits onto the next line', async t => {
  const dir = await temp(t)
  await writeFile(join(dir, 'İ ABC.txt'), 'İİİİABC\nsecond')
  await writeFile(join(dir, 'İ ABC.md'), 'ignored')
  const { files } = await searchFiles([{ id: 'ws', path: dir }], 'abc')
  assert.equal(files.length, 2)
  for (const file of files) assert.equal(file.snippet.slice(...file.ranges[0]), 'ABC')
  assert.equal(files.find(file => file.matchIn === 'content').line, 1)
})

test('rename with unchanged message revision, including beyond the first batch', async () => {
  const ids = Array.from({ length: 205 }, (_, i) => String(i))
  const idx = new SessionIndex({
    sessionPersistence: { list: () => ids.map(id => ({ header: { id }, revision: 1 })) },
    sessionQuery: {
      listSessions: () => ids.map(id => ({ header: { id } })),
      readTitleSnapshots: batch => batch.map(sessionId => ({
        sessionId, status: 'fulfilled', value: { title: { title: '新标题' + sessionId } },
      })),
    },
  })
  idx.writeCache = async () => {}
  for (const id of ids) idx.sessions.set(id, { id, revision: '1', header: {}, docs: [], title: '旧标题' })
  await idx.sync()
  assert.equal(idx.search('新标题204').total, 1)
  assert.equal(idx.search('旧标题').total, 0)
})

test('raw recovery keeps tool arguments out of chat and retries without caching degraded data', async t => {
  const cacheDir = await temp(t)
  const header = { id: 'demo' }
  const events = [
    { type: 'assistant/message', data: { message: { content: [
      { type: 'text', text: 'reply' }, { type: 'tool-call', name: 'read', arguments: 'needle' },
    ] } } },
    { type: 'tool/call', data: { name: 'read', arguments: 'needle' } },
    { type: 'user/message', data: { source: { kind: 'notice' }, content: 'needle' } },
    { type: 'user/message', surfaceOp: { op: 'replace' }, data: { content: 'needle' } },
    { type: 'user/message', data: { content: 'needle' } },
  ].map((event, seq) => ({ ...event, seq }))
  const records = events.map(({ type, seq }) => ({ type, seq, surface: 'current' }))
  let recover = true
  let reads = 0
  const sessionQuery = {
    listSessions: () => [{ header }],
    readSession() {
      if (recover) throw new Error('replay failed')
      return { events }
    },
    listEvents: () => records,
    readEvent({ seq }) {
      reads++
      return { target: events[seq], events: events.slice(seq, seq + 3) }
    },
    readTitleSnapshots: () => [{ sessionId: 'demo', status: 'fulfilled', value: { title: { title: 'renamed' } } }],
  }
  const idx = new SessionIndex({ sessionQuery, cacheDir, sessionPersistence: { list: () => [{ header, revision: 1 }] } })
  await idx.sync()
  assert.equal(reads, 2)
  const hit = idx.search('needle').sessions[0]
  assert.equal(hit.matches, 1)
  assert.equal(hit.otherMatches, 2)
  assert.deepEqual(await readdir(cacheDir), [])
  const recovered = await findSession(sessionQuery, 'demo', 'needle')
  assert.deepEqual(recovered.chat.map(row => row.seq), [4])
  const semantic = { ...sessionQuery, listEvents: undefined,
    filterEvents: () => records.map(record => ({ ...record, text: 'needle' })) }
  assert.deepEqual((await collectMatches(semantic, 'demo', 'needle')).totals, { chat: 1, thinking: 0, other: 2 })
  const original = idx.sessions.get('demo')
  const read = sessionQuery.readEvent
  sessionQuery.readEvent = req => {
    if (req.seq >= 3) throw new Error('window failed')
    return read(req)
  }
  await idx.sync()
  assert.equal(idx.sessions.get('demo'), original)
  assert.deepEqual(await readdir(cacheDir), [])
  recover = false
  await idx.sync()
  assert.deepEqual(await readdir(cacheDir), ['demo.json'])
  assert.deepEqual(await findSession(sessionQuery, 'demo', 'needle'), recovered)
})

test('v5 and unclassified cache entries rebuild to include thinking', async t => {
  const cacheDir = await temp(t)
  for (const [id, chat] of [['valid', true], ['tool', false], ['stale', null], ['v5', true]]) {
    await writeFile(join(cacheDir, id + '.json'), JSON.stringify({
      v: id === 'v5' ? 5 : 6, id, header: { id }, docs: [[1, 'assistant/message', 0, 'current', 'needle', chat]],
    }))
  }
  const idx = new SessionIndex({ cacheDir })
  await idx.loadCache()
  assert.deepEqual([...idx.sessions.keys()].sort(), ['tool', 'valid'])
})

test('UI settings survive filtering, secrets never enter config search or detail', async () => {
  const cat = new Catalog({ configEditor: { configuration: () => [{
    name: 'theme-demo', id: 'demo', override: {
      apiKey: 'sensitive-test', authData: [{ password: 'sensitive-test', region: '华东' }],
      headers: { Authorization: 'sensitive-test' }, request: 'https://example.test/?token=sensitive-test',
    },
  }] } })
  cat.buildUiEntries = async () => [{ id: 'ui:demo', kind: 'setting-ui', title: '暗色主题',
    fields: [], lowerTitle: '暗色主题', lowerBody: 'dark', lowerDescription: 'theme', english: 'Dark', description: 'theme' }]
  await cat.ensure()
  assert.equal(cat.search('暗色主题').settings[0].id, 'ui:demo')
  assert.equal(cat.search('dark').settings[0].id, 'ui:demo')
  assert.equal(cat.search('华东').settings.length, 1)
  assert.equal(cat.search('sensitive-test').settings.length, 0)
  assert.doesNotMatch(JSON.stringify(cat.detail('config:demo')), /sensitive-test/)
})

test('overlapping roots, aliases and hard links yield one row per physical file before pagination', async t => {
  const base = await temp(t)
  const folder = join(base, 'folder')
  const alias = join(base, 'alias')
  await mkdir(folder)
  await mkdir(join(folder, 'sub'))
  const file = join(folder, 'same.txt')
  await writeFile(file, 'needle needle')
  await link(file, join(folder, 'other.txt'))
  await writeFile(join(folder, 'sub', 'same.txt'), 'needle')
  await symlink(folder, alias, process.platform === 'win32' ? 'junction' : 'dir')
  const roots = [{ id: 'a', path: folder }, { id: 'b', path: alias }, { id: 'c', path: join(folder, 'sub') }]
  const found = await searchFiles(roots, 'needle')
  assert.equal(found.total, 2)
  assert.deepEqual(found.files.map(row => row.matches), [2, 1])
  assert.equal(found.scanned, 3)
  assert.equal((await searchFiles(roots, 'needle', { limit: 1 })).total, 2)
  assert.equal((await searchFiles(roots, 'needle', { filters: { workspaceId: 'b' } })).total, 2)
  assert.equal((await searchFiles(roots, 'other.txt')).files[0].name, 'other.txt')
  await writeFile(join(folder, 'photo.png'), 'ignored')
  await link(join(folder, 'photo.png'), join(folder, 'photo-copy.png'))
  assert.equal((await searchFiles(roots, 'photo')).total, 1)
})

test('path-only hard links merge even if the deadline expires before reading content', async t => {
  const dir = await temp(t)
  const file = join(dir, 'a-photo.txt')
  await writeFile(file, 'demo')
  await link(file, join(dir, 'b-photo.txt'))
  // The root and both names fit the budget. The first content read does not.
  let tick = 0
  t.mock.method(Date, 'now', () => ++tick)
  const found = await searchFiles([{ path: dir }], 'photo', { deadlineMs: 3 })
  assert.equal(found.scanned, 2)
  assert.equal(found.truncated, true)
  assert.equal(found.total, 1)
  assert.equal(found.files.length, 1)
})

test('exact filename after 24 body matches wins, multi-word file terms must all match', async t => {
  const dir = await temp(t)
  const roots = [{ id: 'w', path: dir }]
  for (let i = 0; i < 24; i++) await writeFile(join(dir, 'a' + i + '.txt'), 'target.txt')
  await writeFile(join(dir, 'target.txt'), '西瓜\n会话')
  const result = await searchFiles(roots, 'target.txt', { limit: 12, deadlineMs: 10000 })
  assert.equal(result.total, 25)
  assert.equal(result.files[0].name, 'target.txt')
  await writeFile(join(dir, 'many.txt'), '重复 重复\n'.repeat(40))
  const grouped = await searchFiles(roots, '重复')
  assert.equal(grouped.total, 1)
  assert.equal(grouped.files[0].matches, 80)
  assert.equal(result.files.length, 12)
  assert.equal((await searchFiles(roots, '会话 香蕉')).files.length, 0)
  const separate = await searchFiles(roots, '会话 西瓜')
  assert.equal(separate.files.length, 1)
  assert.equal(separate.files[0].separateTerms, true)
  assert.equal((await searchFiles(roots, '会话', { deadlineMs: -1 })).truncated, true)
  assert.equal(await readPreview(roots, join(dir, '..', 'outside.txt')), undefined)
  assert.equal((await readPreview(roots, join(dir, 'target.txt'), 2)).text, '西瓜\n…')
})

test('host pages all matches and invalidates snapshots and previews after session management', async t => {
  const dir = await temp(t)
  const old = process.env.DSH_HOME
  process.env.DSH_HOME = dir
  t.after(() => { if (old === undefined) delete process.env.DSH_HOME
    else process.env.DSH_HOME = old })
  const routes = new Map()
  const archivedSessionIds = []
  const records = Array.from({ length: 95 }, (_, i) => ({ header: { id: String(i) }, live: true }))
  const sessions = new Map(records.map(({ header }) => [header.id, { seq: 3 }]))
  let reads = 0
  await mkdir(join(dir, 'memory'))
  await apply({
    webServer: { register(route) { routes.set(route.path.split('/').pop(), route.handler); return () => {} } },
    effect: fn => t.after(fn()),
    sessions,
    sessionQuery: { listSessions: () => records, readSession: () => {
      reads++
      return { events: [
        { data: { content: '分页测试'.repeat(43) }, type: 'user/message', seq: 1 },
        { data: { message: { content: [{ type: 'reasoning', text: '分页思考'.repeat(41) }] } }, type: 'assistant/message', seq: 3 },
        { data: { message: { content: '分页工具' } }, type: 'tool/result', seq: 2 },
      ] }
    } },
    workspaceRegistry: {
      list: () => [{ id: 'demo', title: 'Demo', defaultEnvironmentId: 'env' }],
      environments: {
        get: () => ({ resources: [{ kind: 'dir', path: dir }] }),
        mainDirectory: () => dir,
      },
      archivedSessionIds,
      archiveSession: id => archivedSessionIds.push(id),
    },
  })
  async function call(path, body) {
    const req = Object.assign(Readable.from([Buffer.from(JSON.stringify(body))]), {
      socket: { remoteAddress: '127.0.0.1' }, method: 'POST',
      headers: { 'x-dsh-pinpoint-search': '1', 'content-type': 'application/json' },
    })
    let result
    await routes.get(path)(req, { writeHead(code) { assert.equal(code, 200) }, end(data) { result = JSON.parse(data) } })
    return result
  }
  for (let i = 0; i < 500 && (await call('status', {})).index.phase !== 'ready'; i++) {
    await new Promise(resolve => setTimeout(resolve, 10))
  }
  const status = await call('status', {})
  assert.equal(status.index.indexed, 95)
  assert.equal(status.workspaces[0].id, 'demo')
  const target = join(dir, '分页测试')
  await writeFile(target, 'demo')
  const long = join(dir, 'long.txt')
  await writeFile(long, 'a'.repeat(130000) + 'end')
  const source = await call('detail', { kind: 'file-source', path: long })
  assert.ok(source.file.text.endsWith('end'))
  assert.equal((await call('detail', { kind: 'file-source', path: join(dir, '..', 'outside') })).ok, false)
  const related = await call('detail', { kind: 'file', path: target })
  const check = path => call('detail', { kind: 'file-check', path })
  assert.deepEqual(await check(target), { ok: true, modified: related.file.modified, bytes: 4 })
  assert.equal((await check(dir)).ok, false)
  assert.equal((await check(join(dir, '..', 'outside'))).ok, false)
  const archive = join(dir, 'old.zip')
  await writeFile(archive, Buffer.from([1, 0, 3]))
  assert.equal((await readPreview([{ path: dir }], archive)).binary, true)
  assert.equal((await call('detail', { kind: 'file-source', path: archive })).ok, false)
  await rm(archive)
  assert.equal((await check(archive)).ok, false)
  assert.equal((await call('detail', { kind: 'file', path: archive })).ok, false)
  assert.equal((await call('reveal', { path: archive })).ok, false)
  assert.equal((await call('detail', { kind: 'file-source', path: long })).file.bytes, 130003)
  assert.equal((await searchFiles([{ path: dir }], 'end')).files.find(row => row.path === long).longLine, true)
  await writeFile(long, 'a'.repeat(400000))
  assert.equal((await call('detail', { kind: 'file-source', path: long })).ok, false)
  assert.equal(related.relatedSessionTotal, 95)
  assert.equal(related.sessions.length, 5)
  assert.ok(related.sessions.every(row => row.matches === 43 && row.otherMatches === 0))
  const quick = await call('query', { query: '分页', kinds: ['sessions', 'files'], deferFiles: true, limit: 1 })
  assert.equal(quick.filesPending, true)
  assert.equal(quick.totals.sessions, 95)
  assert.equal(quick.scanned, 0)
  await writeFile(join(dir, '分页新增.txt'), 'demo')
  const scan = { snapshot: quick.snapshot, group: 'files', scanFiles: true }
  const later = await call('query', scan)
  assert.equal(later.files.length, 1)
  assert.ok(later.total >= 2)
  const moreFiles = await call('query', { snapshot: quick.snapshot, group: 'files', offset: 1 })
  assert.ok(moreFiles.rows.length)
  const excluded = await call('query', { query: '分页', kinds: ['sessions', 'files'], deferFiles: true,
    filters: { workspaceId: 'missing' } })
  assert.equal((await call('query', { ...scan, snapshot: excluded.snapshot })).total, 0)
  assert.ok((await call('query', scan)).expired)
  const first = await call('query', { query: '分页', kinds: ['sessions'] })
  assert.equal(first.scanned, 0)
  assert.equal(first.totals.sessions, 95)
  assert.equal(first.sessions.length, 12)
  assert.equal(first.sessions[0].matches, 43)
  const matchRequest = { kind: 'session-matches', sessionId: first.sessions[0].sessionId, query: '分页' }
  reads = 0
  const page = await call('detail', matchRequest)
  assert.equal(reads, 0)
  assert.equal(page.indexed, undefined)
  assert.deepEqual(page.totals, { chat: 43, thinking: 41, other: 1 })
  const thinking = await call('detail', { ...matchRequest, scope: 'thinking', page: 1, token: page.token })
  assert.equal(reads, 1)
  assert.equal(thinking.items[0].number, 41)
  assert.deepEqual(thinking.positions, [])
  assert.equal(thinking.scope, 'thinking')
  assert.equal(page.items.length, 40)
  assert.equal(page.items[0].context, undefined)
  const preview = await call('detail', { ...matchRequest, token: page.token, includeContext: true })
  assert.ok(preview.items[0].context.text.length > page.items[0].text.length)
  const last = await call('detail', { ...matchRequest, page: 1, token: page.token })
  assert.equal(last.token, page.token)
  assert.deepEqual(last.items.map(row => row.number), [41, 42, 43])
  assert.equal(last.items[0].occurrence, 40)
  assert.equal(last.positions[0].count, 43)
  assert.equal(reads, 1)
  const refresh = await call('detail', { ...matchRequest, kind: 'session-find' })
  assert.deepEqual(refresh.chat, last.positions)
  const filtered = await call('detail', { ...matchRequest, kind: 'session-find', filters: { eventTypes: ['assistant'] } })
  assert.deepEqual(filtered.chat, [])
  const tools = await call('detail', { ...matchRequest, scope: 'other', token: page.token })
  assert.equal(tools.items[0].seq, 2)
  assert.equal(tools.items[0].type, 'tool/result')
  assert.deepEqual(tools.positions, [])
  const reopened = await call('detail', matchRequest)
  assert.notEqual(reopened.token, page.token)
  sessions.get(matchRequest.sessionId).seq++
  const previousReads = reads
  await call('detail', matchRequest)
  assert.equal(reads, previousReads + 1)
  const all = [...first.sessions]
  const next = { group: 'sessions', snapshot: first.snapshot }
  for (const offset of [12, 52, 92]) all.push(...(await call('query', { ...next, offset })).rows)
  assert.equal(new Set(all.map(item => item.sessionId)).size, 95)
  await call('query', { query: '其他', kinds: ['sessions'] })
  assert.ok((await call('query', next)).expired)
  const resume = { query: '分页', kinds: ['sessions'], visible: { sessions: 52 } }
  assert.equal((await call('query', resume)).sessions.length, 52)
  const resumed = await call('query', { ...resume, more: 'sessions' })
  assert.deepEqual(resumed.sessions, all.slice(0, 92))
  const tail = await call('query', { ...next, snapshot: resumed.snapshot, offset: 92 })
  assert.deepEqual(tail.rows, all.slice(92))
  const list = await call('manage', { action: 'list' })
  assert.equal(list.rows.length, 95)
  const before = await call('detail', matchRequest)
  const selected = first.sessions[0].sessionId
  const archived = await call('manage', { action: 'archive', ticket: list.ticket, ids: [selected] })
  assert.deepEqual(archived.failed, [])
  assert.deepEqual(archivedSessionIds, [selected])
  assert.equal((await call('query', { ...next, snapshot: resumed.snapshot })).expired, true)
  assert.notEqual((await call('detail', { ...matchRequest, token: before.token })).token, before.token)
  const refreshed = await call('query', { query: '分页', kinds: ['sessions'], filters: { archived: 'yes' } })
  assert.deepEqual(refreshed.sessions.map(row => row.sessionId), [selected])
})

test('default environment directories share a filter, support previews and avoid duplicate hits', async t => {
  const main = await temp(t)
  const secondary = await temp(t)
  const nested = join(main, 'nested')
  await mkdir(nested)
  const file = join(secondary, 'demo.txt')
  await writeFile(file, 'needle')
  await writeFile(join(nested, 'demo.txt'), 'needle')
  const registry = {
    list: () => [{ id: 'ws', defaultEnvironmentId: 'env' }, { id: 'missing', sessionIds: ['registered'] }],
    environments: {
      get: id => id === 'env' ? { resources: [
        { kind: 'dir', path: secondary }, { kind: 'dir', path: main }, { kind: 'dir', path: nested },
        { kind: 'url', path: tmpdir() }, { kind: 'dir', path: 'relative' },
      ] } : undefined,
      mainDirectory: () => main,
    },
  }
  const { spaces, resolveWorkspace } = sessionWorkspaces(registry)
  assert.deepEqual(spaces[0].directories, [main, secondary, nested])
  assert.equal(spaces[0].path, main)
  assert.equal(resolveWorkspace('registered', secondary).id, 'missing')
  assert.equal(resolveWorkspace('other', secondary).id, 'ws')
  const roots = new SessionIndex({ workspaceRegistry: registry }).workspaces()
  const { files } = await searchFiles(roots, 'needle', { filters: { workspaceId: 'ws' } })
  assert.equal(files.length, 2)
  assert.equal(isInsideRoots(roots, file), true)
  assert.equal(isInsideRoots(roots, join(tmpdir(), 'outside')), false)
  assert.equal((await readPreview(roots, file)).text, 'needle')
  const catalog = new ResourceCatalog({ ctx: { workspaceRegistry: registry }, home: main })
  await catalog.ensure()
  const hits = catalog.search(secondary).resources
  assert.deepEqual(hits.map(row => row.link), [{ type: 'workspace', value: 'ws' }])
})

test('local thinking persists, upgrades delegated v6 entries and never rereads logs on queries', async t => {
  const cacheDir = await temp(t)
  const reads = []
  const headers = ['a', 'b', 'large', 'live'].map(id => ({ id }))
  const sessionQuery = {
    listSessions: () => headers.map(header => ({ header, live: header.id === 'live' })),
    readSession(id) {
      reads.push(id)
      const text = id === 'large' ? 'large'.repeat(100) : id === 'a' ? 'a.txt a.txt' : id + '.txt'
      return { events: [{ type: 'assistant/message', seq: 2, data: { message: { content: [{ type: 'reasoning', text }] } } }] }
    },
  }
  const options = { cacheDir, sessionQuery, sessionPersistence: { list: () => headers.map(header => ({ header, revision: 'r' })) } }
  const idx = new SessionIndex(options)
  await idx.loadCache()
  await idx.sync()
  const path = join(cacheDir, 'a.json')
  const old = JSON.parse(await readFile(path, 'utf8'))
  assert.equal(old.docs[0][4], 'a.txt a.txt')
  await writeFile(path, JSON.stringify({ ...old, nativeThinking: true, docs: [] }))
  const restored = new SessionIndex(options)
  await restored.loadCache()
  assert.equal(restored.sessions.has('a'), false)
  assert.equal(restored.search('large').sessions[0].thinkingMatches, 100)
  assert.equal(restored.search('live.txt').sessions[0].thinkingMatches, 1)
  reads.length = 0
  await restored.sync()
  assert.deepEqual(reads.filter(id => id !== 'live'), ['a'])
  reads.length = 0
  for (const query of ['a.txt', 'txt', 'a.txt']) {
    const result = restored.search(query, { filters: { eventTypes: ['thinking'] } })
    assert.equal(result.sessions.find(row => row.sessionId === 'a').thinkingMatches, 2)
    assert.equal(restored.sessionsMentioning(query).find(row => row.sessionId === 'a').thinkingMatches, 2)
  }
  assert.deepEqual(reads, [])
  assert.equal(JSON.parse(await readFile(path, 'utf8')).nativeThinking, undefined)
})

test('runtime checks the installed workspace manifest', async t => {
  const dir = await temp(t)
  const pkg = join(dir, '@deepseek-ai', 'dsh-workspace')
  await mkdir(pkg, { recursive: true })
  await writeFile(join(pkg, 'package.json'), JSON.stringify({ version: '0.4.0-rc.2' }))
  assert.equal(runtimeInfo([dir]).hostVersion, '0.4.0-rc.2')
  assert.equal(runtimeInfo([]).hostVersion, undefined)
})

test('CJK search skips lowercasing and keeps highlight offsets after mixed case text', () => {
  const idx = new SessionIndex({})
  const doc = { seq: 1, type: 'assistant/thinking', chat: false, text: 'İ Hello 示例 示例' }
  idx.sessions.set('a', { id: 'a', header: { id: 'a' }, docs: [doc] })
  const first = idx.search('示例').sessions[0]
  assert.equal(first.thinkingMatches, 2)
  assert.equal(idx.folded.has(doc), false)
  assert.equal(first.snippet.slice(...first.ranges[0]), '示例')
  const mixed = idx.search('hello 示例').sessions[0]
  assert.equal(mixed.snippet.slice(...mixed.ranges[0]), 'Hello 示例')
  assert.equal(idx.search('示例 示例').sessions[0].thinkingMatches, 1)
})
