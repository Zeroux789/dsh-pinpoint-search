import { buildSnippet, collapse, countOccurrences, lower, parseQuery, scoreText, sourceRangeMapper } from './text.js'

// Keep tool arguments out of assistant prose. DSH also emits a tool/call
// event for the same arguments. Count them once in the separate scope.
function contentText(content) {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content.filter(block => block?.type === 'text').map(block => block.text).join(' ')
}

function project(event) {
  // The chat renders append-origin events even after compaction. Replacement
  // copies belong to model context and have no corresponding chat node.
  if (event.surfaceOp?.op === 'replace') return
  const { type, data } = event
  if (type === 'user/message') {
    return { chat: !data.source || data.source.kind === 'user', text: contentText(data.content) }
  }
  if (type === 'assistant/message') return { chat: true, text: contentText(data.message.content) }
  if (type === 'tool/call') return { chat: false, text: [data.name, data.arguments].join(' ') }
  if (type === 'tool/result') {
    return { chat: false, text: [contentText(data.message.content), data.error?.name,
      data.error?.code, data.error?.message].join(' ') }
  }
  if (type === 'todo/write') return { chat: false, text: data.todos.flatMap(todo => [todo.status, todo.content]).join(' ') }
  if (type === 'turn/end' && data.reason?.kind !== 'completed') {
    return { chat: false, text: [data.reason?.kind, data.reason?.error?.message].join(' ') }
  }
}

export function positionsFor(rows) {
  return rows.map(({ seq, count, needle }) => ({ seq, count, needle }))
}

// Refresh from the same untruncated messages and matching rules as the list.
export async function findSession(queryApi, sessionId, query, filters) {
  const { groups } = await collectMatches(queryApi, sessionId, query, filters)
  return { chat: positionsFor(groups.chat), thinking: positionsFor(groups.thinking), other: positionsFor(groups.other) }
}

// Only send a short excerpt on demand when the chat renderer hides a match.
export async function findExcerpt(queryApi, sessionId, query, seq, occurrence) {
  const parsed = parseQuery(query)
  if (parsed.empty || !Number.isSafeInteger(seq) || seq < 0 ||
      !Number.isSafeInteger(occurrence) || occurrence < 0) return null
  const { target } = await queryApi.readEvent({ sessionId, seq })
  const text = collapse(project(target)?.text)
  const folded = lower(text)
  const match = matchDocument(folded, parsed)
  if (!match || occurrence >= match.count) return null
  const needle = lower(match.needle)
  let from = 0
  for (let i = 0; i <= occurrence; i++) {
    const at = folded.indexOf(needle, from)
    if (at < 0) return null
    from = at + needle.length
    if (i === occurrence) return buildSnippet(text, [sourceRangeMapper(text, folded)([at, from])], { before: 48, after: 68 })
  }
  return null
}

// Semantic documents merge tool arguments into assistant text and omit
// source/surfaceOp. Recover the raw events in bounded windows instead.
async function* recoverDocuments(api, id) {
  const records = typeof api.listEvents === 'function'
    ? await api.listEvents(id) : await api.filterEvents(id, [])
  let window = new Map()
  let after = 50
  for (const record of records) {
    if (!window.has(record.seq)) {
      const request = { sessionId: id, seq: record.seq, after }
      let page
      try {
        page = await api.readEvent(request)
      } catch (error) {
        if (error?.code !== 'SESSION_QUERY_INVALID_WINDOW') throw error
        after = 0
        page = await api.readEvent({ ...request, after })
      }
      window = new Map((page.events ?? [page.target]).map(event => [event.seq, event]))
    }
    const event = window.get(record.seq)
    if (!event || event.type !== record.type) throw new Error('Session changed during event recovery')
    yield* eventDocuments(event, record.surface)
  }
}

function* eventDocuments(event, surface, preview) {
  if (preview === 'other' && event.type === 'assistant/message') return
  if (preview === 'thinking' && event.type !== 'assistant/message') return
  const doc = project(event)
  if (doc?.text) yield { seq: event.seq, type: event.type, time: event.time, chat: doc.chat, text: doc.text,
    surface, toolName: event.type === 'tool/call' ? event.data.name : undefined }
  // The same sequence may have an answer, visible reasoning and tool calls.
  // Never merge fields or read provider metadata, signatures or redacted blocks.
  if (!doc || event.type !== 'assistant/message') return
  const blocks = event.data.message.content
  if (!Array.isArray(blocks)) return
  const text = blocks.filter(block => block?.type === 'reasoning' && !block.redacted && typeof block.text === 'string')
    .map(block => block.text.trim()).filter(Boolean).join('\n')
  if (text) yield { seq: event.seq, type: 'assistant/thinking', time: event.time, chat: false, surface, text }
}

// Use one projection for global counts, the occurrence list and the find bar.
export async function* sessionDocuments(api, id, { rankSurface = false, onRecovery, preview } = {}) {
  let events
  try {
    events = (await api.readSession(id)).events
    if (!Array.isArray(events)) throw new Error('Missing session events')
  } catch (error) {
    if (typeof api.readEvent !== 'function') throw error
    onRecovery?.()
    yield* recoverDocuments(api, id)
    return
  }
  // Only sorting needs the model surface. Avoid a second read for normal
  // append-only logs and all in-session lookups. A missing label is neutral.
  const replaced = rankSurface && events.some(event => event.surfaceOp?.op === 'replace')
  let labels
  if (replaced && typeof api.listEvents === 'function') {
    try {
      const records = await api.listEvents(id)
      labels = new Map(records.map(record => [record.seq, record.surface]))
    } catch { /* Optional ranking metadata must not prevent indexing. */ }
  }
  for (const event of events) {
    const surface = labels?.get(event.seq) ?? event.surface ??
      (rankSurface && !replaced && event.surfaceOp === 'append' ? 'current' : undefined)
    yield* eventDocuments(event, surface, preview)
  }
}

export function bucket(doc) {
  if (doc.type === 'assistant/thinking') return 'thinking'
  if (doc.chat === false) return 'tool'
  if (doc.type === 'user/message') return 'user'
  if (doc.type === 'assistant/message') return 'assistant'
  return 'tool'
}

export function directQuery(query) {
  return /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}0-9 ]+$/u.test(query.text)
}

export function matchDocument(folded, query) {
  const { score, hits } = scoreText(folded, query, Infinity)
  if (!score) return undefined
  // For a non-contiguous AND query navigate the first term in qualifying
  // messages. A contiguous phrase always counts as a single occurrence.
  if (query.lowerTerms[0] === query.lower || folded.includes(query.lower)) {
    return { score, needle: query.text, count: hits }
  }
  const needle = query.text.split(' ')[0]
  return { score, needle, count: countOccurrences(folded, lower(needle), Infinity) }
}

export async function collectMatches(api, sessionId, raw, filters = {}, { indexed, preview, index } = {}) {
  const query = parseQuery(raw)
  const groups = { chat: [], thinking: [], other: [] }
  const totals = { chat: 0, thinking: 0, other: 0 }
  const last = {}
  const pending = {}
  if (!query.empty) {
    const docs = indexed?.docs ?? sessionDocuments(api, sessionId, { preview })
    const direct = indexed && directQuery(query)
    for await (const doc of docs) {
      if (Number.isFinite(filters.sinceMs) && (doc.time ?? 0) < filters.sinceMs) continue
      if (Number.isFinite(filters.untilMs) && (doc.time ?? 0) > filters.untilMs) continue
      const role = bucket(doc)
      if (filters.eventTypes?.length && !filters.eventTypes.includes(role)) continue
      const scope = role === 'tool' ? 'other' : role === 'thinking' ? 'thinking' : 'chat'
      if (preview && scope !== preview) continue
      const text = indexed ? doc.text : collapse(doc.text)
      if (!text) continue
      if (pending[scope]) {
        pending[scope].after = text.slice(0, 72)
        pending[scope] = undefined
      }
      // Filenames containing spaces must stay together, even on refresh.
      const folded = direct ? text : indexed ? index.foldedText(doc) : lower(text)
      if (filters.literal && !folded.includes(query.lower)) continue
      const match = matchDocument(folded, query)
      if (match) {
        // The index contains complete, normalized chat text. Preview rows
        // need original line breaks, tool names and untruncated results.
        if (indexed && scope !== 'chat') {
          totals[scope] += match.count
          continue
        }
        // Keep one line break per whitespace run in logs. Each run still
        // occupies exactly one character, as in the normalized search text.
        const excerpt = scope !== 'chat' && /[\r\n]/.test(doc.text)
          ? doc.text.trim().replace(/\s+/g, run => /[\r\n]/.test(run) ? '\n' : ' ')
          : text
        const row = { seq: doc.seq, time: doc.time, role, text: excerpt, type: doc.type,
          toolName: doc.toolName, count: match.count,
          needle: match.needle, start: totals[scope] }
        if (scope === 'chat' && text.length < 72) {
          row.before = last[scope]
          pending[scope] = row
        }
        totals[scope] += match.count
        groups[scope].push(row)
      }
      last[scope] = text.slice(-72)
    }
  }
  return { groups, totals }
}

export function detailScope(data, requested) {
  const scopes = ['chat', 'thinking', 'other'].filter(key => data.totals[key] ||
    (key === 'other' && (data.partialOther || data.checkedOther)))
  return scopes.includes(requested) ? requested : scopes[0] ?? 'chat'
}

// Only a page/tab request carrying the open pane's token can supply current.
// New opens always check the source again, even for the very same query.
export async function detailMatches(index, id, query, filters, requested, current) {
  let data = current
  if (!data) {
    // A tool-only result already requires the full transcript. Avoid an
    // extra version check and index pass before reading that same record.
    if (requested === 'other') return collectMatches(index.sessionQuery, id, query, filters)
    const indexed = await index.currentEntry(id)
    if (!indexed) return collectMatches(index.sessionQuery, id, query, filters)
    const result = await collectMatches(index.sessionQuery, id, query, filters, { indexed, index })
    const partialOther = indexed.truncated && (!filters.eventTypes?.length || filters.eventTypes.includes('tool'))
    data = { ...result, indexed, partialOther }
  }
  const scope = detailScope(data, requested)
  if (!data.indexed || scope === 'chat' || data.groups[scope].length ||
    (scope === 'other' && data.checkedOther)) return data

  const full = await collectMatches(index.sessionQuery, id, query, filters, { preview: scope })
  // A transcript may have changed while the pane was open or during the
  // read itself. Never combine rows from different revisions.
  if (await index.currentEntry(id) !== data.indexed) return collectMatches(index.sessionQuery, id, query, filters)
  return {
    ...data,
    groups: { ...data.groups, [scope]: full.groups[scope] },
    totals: { ...data.totals, [scope]: full.totals[scope] },
    partialOther: scope !== 'other' && data.partialOther,
    checkedOther: scope === 'other' || data.checkedOther,
  }
}

// Keep only matching messages on the host. A frequent word can occur tens
// of thousands of times, so materialize snippets for just one page.
export function matchPage(snapshot, scope = 'chat', offset = 0, limit = 40, includeContext = false) {
  const rows = snapshot.groups[scope]
  const items = []
  for (const row of rows) {
    if (row.start + row.count <= offset) continue
    if (items.length >= limit) break
    const text = lower(scope !== 'chat' ? row.text.replaceAll('\n', ' ') : row.text)
    const sourceRange = sourceRangeMapper(row.text, text)
    const needle = lower(row.needle)
    let from = 0
    for (let occurrence = 0; occurrence < row.count && items.length < limit; occurrence++) {
      const at = text.indexOf(needle, from)
      if (at < 0) break
      from = at + needle.length
      if (row.start + occurrence < offset) continue
      const ranges = [sourceRange([at, from])]
      const snippet = buildSnippet(row.text, ranges, scope !== 'chat'
        ? { before: 180, after: 300 } : { before: 64, after: 94 })
      // Archived conversations cannot be opened in place. Give truncated chat
      // hits a longer, still bounded excerpt centred on this exact occurrence.
      if (includeContext && scope === 'chat' && snippet.text !== row.text) {
        snippet.context = buildSnippet(row.text, ranges, { before: 400, after: 600 })
      }
      items.push({ seq: row.seq, occurrence, role: row.role, time: row.time,
        type: row.type, toolName: row.toolName,
        number: row.start + occurrence + 1, needle: row.needle,
        before: row.before, after: row.after, ...snippet })
    }
  }
  return { items, scope, totals: snapshot.totals }
}
