/**
 * Workspace file search: name matches plus literal content matches under every
 * registered workspace directory, bounded by a deadline so a keystroke never
 * waits on a huge tree.
 */
import { open, readdir, readFile, realpath, stat } from 'node:fs/promises'
import { basename, extname, join, relative, resolve, sep } from 'node:path'
import { buildSnippet, collapse, countOccurrences, lower, parseQuery, scoreText, queryRanges, sourceRangeMapper } from './text.js'

const IGNORED_DIRS = new Set([
  'node_modules', '.git', '.hg', '.svn', 'dist', 'build', 'out', 'target',
  '.next', '.nuxt', '.output', '.turbo', '.cache', '__pycache__', '.venv',
  'venv', '.idea', 'coverage', '.pnpm', 'vendor', '.gradle', '.mypy_cache',
])

const BINARY_EXTENSIONS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.bmp', '.tiff', '.psd',
  '.pdf', '.zip', '.gz', '.zst', '.zstd', '.7z', '.rar', '.tar', '.exe', '.dll',
  '.so', '.dylib', '.bin', '.wasm', '.class', '.jar', '.woff', '.woff2', '.ttf',
  '.otf', '.eot', '.mp3', '.mp4', '.mov', '.avi', '.mkv', '.wav', '.flac',
  '.sqlite', '.db', '.pyc', '.node', '.asar', '.lockb', '.iso', '.dmg', '.img', '.o',
  '.doc', '.docx', '.xls', '.xlsx', '.ppt', '.pptx', '.odt', '.ods', '.odp',
  '.tgz', '.bz2', '.xz', '.webm', '.flv', '.wmv', '.m4v', '.ogg', '.m4a', '.aac',
  '.wma', '.opus', '.oga', '.ogv', '.avif', '.heic', '.heif', '.tif',
])

const MAX_ENTRIES = 20000
export const MAX_FILE_BYTES = 384 * 1024
const MAX_FILES = 24
const READ_CONCURRENCY = 6
const DEADLINE_MS = 1600

const CODE_EXT = new Set([
  '.js', '.mjs', '.cjs', '.ts', '.tsx', '.jsx', '.py', '.rs', '.go', '.java',
  '.c', '.h', '.cc', '.cpp', '.hpp', '.cs', '.rb', '.php', '.swift', '.kt',
  '.sh', '.ps1', '.bat', '.sql', '.vue', '.svelte', '.lua', '.dart', '.m',
])
const DOC_EXT = new Set(['.md', '.mdx', '.txt', '.rst', '.adoc', '.org', '.tex'])
const CONFIG_EXT = new Set([
  '.json', '.jsonc', '.yaml', '.yml', '.toml', '.ini', '.env', '.conf',
  '.properties', '.xml', '.csv', '.lock', '.gitignore', '.editorconfig',
])

function fileKindOf(name) {
  const ext = (extname(name) || name).toLowerCase()
  if (CODE_EXT.has(ext)) return 'code'
  if (DOC_EXT.has(ext)) return 'doc'
  if (CONFIG_EXT.has(ext)) return 'config'
  return undefined
}

function isBinaryExtension(name) {
  return BINARY_EXTENSIONS.has(extname(name).toLowerCase())
}

/** Sniff for NUL bytes in the head of a candidate text file. */
function looksBinary(buffer) {
  const limit = Math.min(buffer.length, 4096)
  for (let index = 0; index < limit; index += 1) {
    if (buffer[index] === 0) return true
  }
  return false
}

function directories(roots) {
  return roots.flatMap(root => root.directories?.map(path => ({ ...root, path })) ?? [root])
    .filter(root => typeof root.path === 'string' && root.path.length > 0)
}

async function walkFiles(root, canonical, visit, state) {
  // A workspace may also be registered through a junction or an older path.
  // Keep its display path, but walk the physical directory only once.
  const stack = [{ dir: root, canonical, depth: 0 }]
  while (stack.length > 0) {
    if (state.signal?.aborted || state.entries >= MAX_ENTRIES || Date.now() > state.deadline) {
      state.truncated = true
      return
    }
    const current = stack.pop()
    const key = process.platform === 'win32' ? current.canonical.toLowerCase() : current.canonical
    if (state.visited.has(key)) continue
    state.visited.add(key)
    let entries
    try {
      entries = await readdir(current.dir, { withFileTypes: true })
    } catch {
      continue
    }
    for (const entry of entries) {
      if (state.signal?.aborted || state.entries >= MAX_ENTRIES || Date.now() > state.deadline) {
        state.truncated = true
        return
      }
      const full = join(current.dir, entry.name)
      if (entry.isDirectory()) {
        if (current.depth >= 12) { state.truncated = true; continue }
        if (IGNORED_DIRS.has(entry.name)) continue
        if (entry.name.startsWith('.')) continue
        stack.push({ dir: full, canonical: join(current.canonical, entry.name), depth: current.depth + 1 })
        continue
      }
      if (!entry.isFile()) continue
      state.entries += 1
      await visit(full, entry.name)
    }
  }
}

/**
 * Search every workspace root.
 * @param roots - `{ id, title, path }` workspace rows.
 * @param rawQuery - the user query.
 */
export async function searchFiles(roots, rawQuery, options = {}) {
  const query = parseQuery(rawQuery)
  if (query.empty) return { files: [], truncated: false, scanned: 0 }
  // Skip folding for uncased searches such as pure CJK.
  const foldCase = query.lower.toUpperCase() !== query.lower
  const candidates = []
  const state = { signal: options.signal, entries: 0, visited: new Set(),
    deadline: Date.now() + (options.deadlineMs ?? DEADLINE_MS), truncated: false }
  const filters = options.filters ?? {}
  const wantedKinds = Array.isArray(filters.fileKinds) && filters.fileKinds.length > 0
    ? new Set(filters.fileKinds)
    : undefined
  const since = Number.isFinite(filters.sinceMs) ? Number(filters.sinceMs) : undefined
  const until = Number.isFinite(filters.untilMs) ? Number(filters.untilMs) : undefined
  // Nested directories belong to the most specific selected root. Walk once.
  for (const root of directories(roots).sort((a, b) => b.path.length - a.path.length)) {
    if (filters.workspaceId !== undefined && root.id !== filters.workspaceId) continue
    if (options.signal?.aborted) break
    const absolute = resolve(root.path)
    const canonical = await realpath(absolute).catch(() => absolute)
    await walkFiles(absolute, canonical, async (full, name) => {
      if (wantedKinds && !wantedKinds.has(fileKindOf(name))) return
      const relPath = relative(absolute, full).split(sep).join('/')
      const nameLower = lower(name)
      const pathScore = nameLower === query.lower ? 600
        : nameLower.includes(query.lower) ? 320
        : scoreText(lower(relPath), query).score
      // Path hits survive when the content scan runs out of time. Resolve
      // their file identity now, before the worker can skip a hard link.
      let info
      if (pathScore || since !== undefined || until !== undefined) {
        try { info = await stat(full, { bigint: true }) } catch { return }
        if (since !== undefined && info.mtimeMs < since) return
        if (until !== undefined && info.mtimeMs > until) return
      }
      candidates.push({ root, full, name, relPath, pathScore, info })
    }, state)
  }

  // Discover names before spending the remaining time on file contents.
  const readable = candidates.filter(row => !isBinaryExtension(row.name))
  let next = 0
  async function worker() {
    while (next < readable.length) {
      if (options.signal?.aborted || Date.now() > state.deadline) {
        state.truncated = true
        break
      }
      const row = readable[next++]
      try {
        const info = row.info ?? await stat(row.full, { bigint: true })
        if (!info.isFile() || !info.size || info.size > MAX_FILE_BYTES) continue
        const buffer = await readFile(row.full, { signal: options.signal })
        if (!looksBinary(buffer)) row.content = scanContent(buffer.toString('utf8'), query, foldCase)
        if (row.content) row.info = info
      } catch {
        // A file can disappear during a scan.
      }
    }
  }
  await Promise.all(Array.from({ length: READ_CONCURRENCY }, worker))
  const results = []
  const linked = new Map()
  for (const { root, full, name, relPath, pathScore, content: bestContent, info } of candidates) {
    const total = pathScore + (bestContent?.score ?? 0)
    if (!total) continue
    const snippet = bestContent
      ? buildSnippet(bestContent.line, bestContent.ranges, { before: 30, after: 150 })
      : { text: relPath, ranges: queryRanges(relPath, query, { phraseLimit: 0 }) }
    const result = {
      kind: 'file',
      workspaceId: root.id,
      workspace: root.title,
      path: full,
      relPath,
      name,
      dir: relPath.includes('/') ? relPath.slice(0, relPath.lastIndexOf('/')) : '',
      line: bestContent?.lineNumber,
      matchIn: bestContent ? 'content' : 'path',
      matches: bestContent?.hits ?? 1,
      separateTerms: bestContent?.phrase === false,
      longLine: bestContent?.longLine,
      snippet: snippet.text,
      ranges: snippet.ranges,
      score: Math.round(total),
    }
    // A hard link can have a different name. Keep the most relevant spelling
    // and count the contents just once, before computing totals or paging.
    if (info.nlink > 1 && info.ino) {
      const identity = info.dev + ':' + info.ino
      if (!linked.has(identity) || linked.get(identity).score < result.score) linked.set(identity, result)
    } else results.push(result)
  }
  for (const row of linked.values()) results.push(row)
  results.sort((a, b) => b.score - a.score || a.relPath.localeCompare(b.relPath))
  return {
    files: results.slice(0, options.limit ?? MAX_FILES),
    total: results.length,
    truncated: state.truncated,
    scanned: state.entries,
  }
}

/** Find the best matching lines inside one file's text. */
function scanContent(text, query, foldCase) {
  const haystack = foldCase ? lower(text) : text
  const phrase = haystack.includes(query.lower)
  let hits = 0
  let first = Infinity
  for (const term of phrase ? [query.lower] : query.lowerTerms) {
    const at = haystack.indexOf(term)
    if (at < 0) return undefined
    first = Math.min(first, at)
    hits += countOccurrences(haystack, term, Infinity)
  }
  const [anchor] = sourceRangeMapper(text, haystack)([first, first + 1])
  // Slice the containing line by offsets instead of splitting the whole file:
  // a 384 KB file would otherwise allocate thousands of line strings per scan.
  const lineStart = text.lastIndexOf('\n', anchor) + 1
  const newline = text.indexOf('\n', anchor)
  const lineText = text.slice(lineStart, newline < 0 ? text.length : newline)
  let lineNumber = 1
  for (let at = text.indexOf('\n'); at >= 0 && at < lineStart; at = text.indexOf('\n', at + 1)) lineNumber += 1
  // Ranges come from the same collapsed string the snippet is cut from, so a
  // line with leading or repeated whitespace cannot shift the highlight.
  const collapsed = collapse(lineText)
  return {
    line: collapsed,
    lineNumber,
    ranges: queryRanges(collapsed, query, { phraseLimit: 8, termLimit: 4 }),
    hits, phrase,
    // Better Sidebar uses paged mode for long lines. Don't force a full
    // editor for these files just to show the search controls.
    longLine: text.length >= 20_000 && text.split('\n').some(line => line.length >= 20_000) || undefined,
    score: phrase ? 80 + Math.min(60, hits * 6) : 50,
  }
}

/** True when `target` resolves inside one of the workspace roots. */
export function isInsideRoots(roots, target) {
  const absolute = resolve(target)
  return directories(roots).some((root) => {
    const base = resolve(root.path)
    return absolute === base || absolute.startsWith(base.endsWith(sep) ? base : `${base}${sep}`)
  })
}

/** Validate the current target again before opening a previous search hit. */
export async function workspaceFile(roots, target) {
  if (!target) return undefined
  const absolute = resolve(target)
  if (!isInsideRoots(roots, absolute)) return undefined
  const resolved = await realpath(absolute).catch(() => undefined)
  if (!resolved) return undefined
  const bases = await Promise.all(directories(roots).map(async root => ({
    path: await realpath(root.path).catch(() => undefined),
  })))
  if (!isInsideRoots(bases, resolved)) return undefined
  const info = await stat(resolved).catch(() => undefined)
  if (!info?.isFile()) return undefined
  return { resolved, path: absolute, name: basename(absolute), bytes: info.size, modified: info.mtimeMs }
}

/** Read a bounded preview of a file that lives inside one of the roots. */
export async function readPreview(roots, target, limit = 120_000) {
  const checked = await workspaceFile(roots, target)
  if (!checked) return undefined
  const { resolved, ...file } = checked
  if (isBinaryExtension(resolved)) return { ...file, binary: true, text: '' }
  try {
    const handle = await open(resolved, 'r')
    let buffer
    try {
      const chunk = Buffer.alloc(Math.min(file.bytes, limit * 4 + 4))
      const { bytesRead } = await handle.read(chunk, 0, chunk.length, 0)
      buffer = chunk.subarray(0, bytesRead)
    } finally {
      await handle.close()
    }
    if (looksBinary(buffer)) return { ...file, binary: true, text: '' }
    const text = buffer.toString('utf8')
    const clipped = text.length > limit ? `${text.slice(0, limit)}\n…` : text
    return { ...file, binary: false, text: clipped }
  } catch {
    return undefined
  }
}
