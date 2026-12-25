import { randomUUID } from 'node:crypto'
import { lstat, mkdir, readFile, readdir, realpath, rename, rm, rmdir, unlink, writeFile } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, resolve } from 'node:path'

function check(ok) {
  if (!ok) throw new Error('unsafe')
}

async function info(path) {
  try { return await lstat(path, { bigint: true }) }
  catch (error) { if (error.code !== 'ENOENT') throw error }
}

async function directory(path) {
  const stat = await info(path)
  check(stat?.isDirectory() && !stat.isSymbolicLink() && await realpath(path) === path)
  return stat.dev + ':' + stat.ino
}

// Use a sibling of the physical root. rc.5 scans even hidden directories
// inside a project and rejects a renamed session whose header still names it.
async function journalLocation(storage, recoverOnly) {
  if (recoverOnly && (!storage?.root || !await info(storage.root))) return
  if (typeof storage?.root !== 'string' || !isAbsolute(storage.root) ||
      typeof storage.acquireLease !== 'function') throw new Error('unsupported')
  const root = await realpath(storage.root)
  check(dirname(root) !== root && !(await info(storage.root)).isSymbolicLink())
  const base = join(dirname(root), '.dgs-delete-' + basename(root))
  const existing = await info(base)
  if (!existing && recoverOnly) return
  if (!existing) await mkdir(base, { mode: 0o700 })
  await directory(base)
  check((await info(root)).dev === (await info(base)).dev)
  return { storage, root, base }
}

export async function withJournal(storage, recoverOnly, work) {
  const journal = await journalLocation(storage, recoverOnly)
  if (!journal) return
  // Reuse the host's cross-process lease so a second instance cannot
  // mistake an in-progress transaction for an interrupted one.
  const lease = await storage.acquireLease('dgs-delete-journal', undefined, journal.base)
  try { return await work(journal) }
  finally { await lease.release() }
}

function destination(journal, member) {
  const { storage, root } = journal
  const { id, cwd } = member
  check(typeof id === 'string' && id.length && (cwd === undefined || typeof cwd === 'string'))
  const dir = dirname(resolve(storage.locate({ id, cwd }).path))
  const encoded = id.replace(/[^A-Za-z0-9._-]/g, c => '~' + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0'))
  check(dirname(dirname(dir)) === resolve(storage.root) && basename(dir) === encoded &&
    /^(?:_no-cwd|--.+--)$/.test(basename(dirname(dir))))
  return join(root, basename(dirname(dir)), encoded)
}

async function finish(dir, phase) {
  await unlink(join(dir, phase))
  await rmdir(dir)
}

async function rollback(journal, dir, members) {
  // Never overwrite an existing session, even if a new writer reused its ID.
  for (let i = members.length - 1; i >= 0; i--) {
    const staged = join(dir, String(i))
    if (!await info(staged)) continue
    const target = destination(journal, members[i])
    await directory(dirname(target))
    check(await directory(staged) === members[i].identity && !await info(target))
    await rename(staged, target)
  }
  await finish(dir, 'pending.json')
}

async function purge(dir, members) {
  for (const [i, member] of members.entries()) {
    const staged = join(dir, String(i))
    if (!await info(staged)) continue
    check(await directory(staged) === member.identity)
    await rm(staged, { recursive: true, force: false, maxRetries: 2 })
  }
}

export async function stageDeletion(journal, entries, inspecting = () => {}) {
  const dir = join(journal.base, randomUUID())
  const members = []
  const ordered = entries.slice().reverse()
  for (const { row, physicalDir } of ordered) {
    inspecting(row)
    const { id, cwd } = row
    check(destination(journal, { id, cwd }) === physicalDir)
    members.push({ id, cwd, identity: await directory(physicalDir) })
  }
  inspecting(undefined)
  await mkdir(dir, { mode: 0o700 })
  const pending = join(dir, 'pending.json')
  await writeFile(pending, JSON.stringify({ version: 1, members }), { flag: 'wx', mode: 0o600, flush: true })
  try {
    for (const [i, member] of members.entries()) {
      inspecting(ordered[i].row)
      const source = destination(journal, member)
      check(await directory(source) === member.identity)
      await rename(source, join(dir, String(i)))
    }
    inspecting(undefined)
    // This rename is the commit point. Only a committed transaction may
    // erase files. Before it, every moved member can still be put back.
    await rename(pending, join(dir, 'committed.json'))
  } catch (error) {
    try { await rollback(journal, dir, members) }
    catch { throw new Error('rollbackFailed') }
    throw error
  }
  return async needsRetry => {
    await purge(dir, members)
    if (!needsRetry) await finish(dir, 'committed.json')
  }
}

const transactionName = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/

async function readMembers(journal, path) {
  check((await info(path))?.isFile())
  const { version, members } = JSON.parse(await readFile(path, 'utf8'))
  check(version === 1 && Array.isArray(members) && members.length > 0)
  for (const member of members) destination(journal, member)
  return members
}

// The list uses a read-only snapshot. The actual deletion must repeat this
// check under the journal lease, even for tickets issued before a failed rollback.
export async function pendingSessionIds(storage, lockedJournal) {
  const journal = lockedJournal ?? await journalLocation(storage, true)
  const pending = new Set()
  if (!journal) return pending
  for (const name of await readdir(journal.base)) {
    if (!transactionName.test(name)) continue
    const dir = join(journal.base, name)
    await directory(dir)
    const path = join(dir, 'pending.json')
    if (!await info(path)) continue
    // An already restored parent can have children still outside the corpus.
    // Keep every ID in the transaction protected until the whole rollback ends.
    for (const member of await readMembers(journal, path)) pending.add(member.id)
  }
  return pending
}

export async function recoverJournal(storage, cleanup, report) {
  await withJournal(storage, true, async journal => {
    for (const name of await readdir(journal.base)) {
      if (!transactionName.test(name)) continue
      const dir = join(journal.base, name)
      try {
        await directory(dir)
        const phases = (await readdir(dir)).filter(file => ['pending.json', 'committed.json'].includes(file))
        if (!phases.length) { await rmdir(dir); continue }
        check(phases.length === 1)
        const members = await readMembers(journal, join(dir, phases[0]))
        if (phases[0] === 'pending.json') await rollback(journal, dir, members)
        else {
          for (const member of members) {
            check(!await info(destination(journal, member)) && !await storage.stat(member.id))
            await cleanup(member.id)
          }
          await purge(dir, members)
          await finish(dir, phases[0])
        }
      } catch (error) { report(name, error) }
    }
  })
}
