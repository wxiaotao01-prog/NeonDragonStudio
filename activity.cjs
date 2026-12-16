'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { randomBytes, createHmac } = require('node:crypto')
const { DatabaseSync } = require('node:sqlite')
const salt = randomBytes(32)
const EXPIRE = 10 * 60_000
const CHUNK = 64 * 1024
const MAX_SCAN = 8 * 1024 * 1024
const END = new Set([
  'task_complete',
  'turn_complete',
  'task_failed',
  'turn_failed',
  'turn_aborted',
  'task_aborted',
  'task_cancelled',
  'turn_cancelled',
  'turn_canceled',
])
const START = new Set(['task_started', 'turn_started', 'task_resumed'])
const ACTION = new Set([
  'reasoning',
  'function_call',
  'function_call_output',
  'custom_tool_call',
  'custom_tool_call_output',
  'web_search_call',
  'image_generation_call',
  'local_shell_call',
])

function query(file, sql, ...args) {
  const db = new DatabaseSync(file, { readOnly: true })
  try {
    return db.prepare(sql).all(...args)
  } finally {
    db.close()
  }
}

// Read only structural signals. Updated timestamps, settings, token counts, and
// developer messages alone are not evidence of a running model.
function signal(head) {
  const match = head.match(
    /^\s*\{\s*"timestamp"\s*:\s*"([^"]+)"[^{]{0,130}"type"\s*:\s*"(event_msg|response_item)"\s*,\s*"payload"\s*:\s*\{\s*"type"\s*:\s*"(\w+)"/,
  )
  if (!match) return
  const [, stamp, outer, type] = match
  const at = Date.parse(stamp)
  if (outer === 'event_msg') {
    if (END.has(type)) return false
    if (START.has(type)) return at
  } else if (type === 'message' && /"role"\s*:\s*"assistant"/.test(head.slice(0, 360))) {
    if (/"phase"\s*:\s*"final_answer"/.test(head)) return false
    if (/"phase"\s*:\s*"commentary"/.test(head)) return at
  } else if (ACTION.has(type)) return at
}

// Work backwards over line headers without loading the whole thread (which
// can exceed 1 GB). Skip over embedded media, retaining only short headers.
function latestSignal(file, stat, cache) {
  const hit = cache.get(file)
  if (hit?.size === stat.size && hit.mtime === stat.mtimeMs) return hit.at
  const fd = fs.openSync(file, 'r')
  let at,
    pos = stat.size,
    carry = Buffer.alloc(0)
  try {
    const buf = Buffer.allocUnsafe(Math.min(CHUNK, pos))
    while (pos && stat.size - pos < MAX_SCAN && at === undefined) {
      const n = Math.min(pos, CHUNK)
      pos -= n
      if (fs.readSync(fd, buf, 0, n, pos) !== n) return false
      const chunk = Buffer.concat([buf.subarray(0, n), carry])
      let end = chunk.length
      while (end > 0) {
        const start = chunk.lastIndexOf(10, end - 1) + 1
        if (!start && pos) break
        if (start < end) {
          at = signal(chunk.toString('utf8', start, Math.min(start + 1024, end)))
          if (at !== undefined) break
        }
        end = start - 1
      }
      carry = chunk.subarray(0, Math.max(0, Math.min(end, 1024)))
    }
  } finally {
    fs.closeSync(fd)
  }
  cache.set(file, { size: stat.size, mtime: stat.mtimeMs, at: at || false })
  return at
}

// The browser only gets ephemeral IDs, source names and relative time.
function seat(source, id, age) {
  const key = createHmac('sha256', salt)
    .update(source + '/' + id)
    .digest('hex')
    .slice(0, 16)
  return { source, key, seconds: Math.max(0, Math.floor(age / 1000)) }
}

function codex(root, now, cache) {
  const database = path.join(root, 'state_5.sqlite')
  if (!fs.existsSync(database)) return { status: 'missing', seats: [] }
  const rows = query(
    database,
    'SELECT id, rollout_path FROM threads WHERE archived=0 AND updated_at >= ? ORDER BY updated_at DESC LIMIT 150',
    Math.floor((now - EXPIRE) / 1000),
  )
  const seats = [],
    seen = new Set()
  let status = rows.length === 150 ? 'partial' : 'ready'
  for (const { id, rollout_path: file } of rows) {
    if (!file || !/\.jsonl$/i.test(file)) continue
    try {
      const real = fs.realpathSync.native(file)
      const rel = path.relative(fs.realpathSync.native(path.join(root, 'sessions')), real)
      if (rel.startsWith('..') || path.isAbsolute(rel) || seen.has(real)) continue
      const stat = fs.statSync(real)
      if (!stat.isFile() || now - stat.mtimeMs > EXPIRE) continue
      seen.add(real)
      const at = latestSignal(real, stat, cache)
      if (at && now - at < EXPIRE && at <= now + 30_000) seats.push(seat('codex', id, now - at))
    } catch {
      status = 'partial'
    }
  }
  for (const file of cache.keys()) if (!seen.has(file)) cache.delete(file)
  return { status, seats }
}

function antigravity(root, source, now, seen) {
  const database = path.join(root, 'conversation_summaries.db')
  if (!fs.existsSync(database)) return { status: 'missing', seats: [] }
  const rows = query(
    database,
    'SELECT conversation_id, last_modified_time, status FROM conversation_summaries ' +
      "WHERE COALESCE(killed,0)=0 AND status IN ('RUNNING','STREAMING','CASCADE_RUN_STATUS_RUNNING','CASCADE_RUN_STATUS_STREAMING','')",
  )
  const seats = []
  let status = 'ready'
  for (const row of rows) {
    const id = row.conversation_id
    if (!/^[a-f0-9-]{36}$/i.test(id) || seen.has(id)) continue
    const file = path.join(root, 'conversations', id + '.db')
    let at = Date.parse(row.last_modified_time) || 0
    for (const f of [file, file + '-wal']) {
      const stat = fs.statSync(f, { throwIfNoEntry: false })
      if (stat?.size) at = Math.max(at, stat.mtimeMs)
    }
    if (now - at >= EXPIRE || at > now + 30_000) continue
    // Some CLI builds omit run state. Check the last step without selecting text.
    if (!row.status) {
      if (source !== 'cli') continue
      try {
        const [last] = query(
          file,
          'SELECT step_type,status,length(error_details) AS err FROM steps ORDER BY idx DESC LIMIT 1',
        )
        if (!last || last.err || (last.step_type === 15 && last.status === 3)) continue
      } catch {
        status = 'partial'
        continue
      }
    }
    seen.add(id)
    seats.push(seat(source, id, now - at))
  }
  return { status, seats }
}

function monitor(
  home = require('node:os').homedir(),
  codexHome = process.env.CODEX_HOME || path.join(home, '.codex'),
) {
  const cache = new Map()
  return function snapshot(now = Date.now()) {
    const seen = new Set()
    const readers = {
      codex: () => codex(codexHome, now, cache),
      cli: () => antigravity(path.join(home, '.gemini', 'antigravity-cli'), 'cli', now, seen),
      desktop: () => antigravity(path.join(home, '.gemini', 'antigravity'), 'desktop', now, seen),
    }
    const sources = {},
      seats = []
    for (const [name, read] of Object.entries(readers)) {
      try {
        const result = read()
        sources[name] = result.status
        seats.push(...result.seats)
      } catch {
        sources[name] = 'error'
      }
    }
    return { sources, seats }
  }
}

module.exports = { monitor, signal, latestSignal, query, seat }
