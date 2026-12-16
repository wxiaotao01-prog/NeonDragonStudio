'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { fileURLToPath } = require('node:url')
const { query, seat } = require('./activity.cjs')
const { message, timestamp } = require('./wire.cjs')

function readJob(file, details) {
  const [last] = query(
    file,
    'SELECT step_type,status,length(error_details) AS err,' +
      '(SELECT count(*) FROM steps) AS n FROM steps ORDER BY idx DESC LIMIT 1',
  )
  const [first] = query(file, 'SELECT metadata FROM steps ORDER BY idx LIMIT 1')
  const msg = []
  if (details) {
    const steps = query(
      file,
      'SELECT step_type,metadata,step_payload AS body FROM steps ' +
        'WHERE step_type IN (14,15) ORDER BY idx DESC LIMIT 60',
    )
    for (const step of steps.reverse()) {
      const m = message(step)
      if (m?.txt) msg.push(m)
    }
  }
  return {
    count: last?.n || 0,
    start: timestamp(first?.metadata),
    msg,
    failed: !!last?.err,
    replied: last?.step_type === 15 && last.status === 3,
  }
}

// Cache only the most recent CLI jobs. Details are explicitly enabled at startup.
function jobs(home, details = false) {
  const root = path.join(home, '.gemini', 'antigravity-cli')
  const dir = path.join(root, 'conversations')
  const cache = new Map()
  return function read(active) {
    if (!fs.existsSync(dir)) return []
    const meta = new Map()
    const db = path.join(root, 'conversation_summaries.db')
    if (fs.existsSync(db)) {
      const columns = details ? 'conversation_id,killed,workspace_uris' : 'conversation_id,killed'
      for (const m of query(db, 'SELECT ' + columns + ' FROM conversation_summaries'))
        meta.set(m.conversation_id, m)
    }
    const files = []
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isFile() || !/^[\da-f-]{36}\.db$/i.test(entry.name)) continue
      const file = path.join(dir, entry.name)
      const stat = fs.statSync(file, { throwIfNoEntry: false })
      if (!stat) continue
      const wal = fs.statSync(file + '-wal', { throwIfNoEntry: false })
      const end = Math.max(stat.mtimeMs, wal?.size ? wal.mtimeMs : 0)
      const raw = entry.name.slice(0, -3)
      const id = seat('cli', raw, 0).key
      files.push({ file, end, raw, id, rank: Number(active.has(id)) })
    }
    const recent = files.sort((a, b) => b.rank - a.rank || b.end - a.end).slice(0, 50)
    const keep = new Set(recent.map((f) => f.id))
    for (const key of cache.keys()) if (!keep.has(key)) cache.delete(key)
    return recent.map(({ file, end, raw, id }) => {
      const m = meta.get(raw)
      let data = cache.get(id)
      if (data?.end !== end) {
        try {
          data = { ...readJob(file, details), end }
          cache.set(id, data)
        } catch {
          return {
            id,
            end,
            start: 0,
            state: '读取失败',
            msg: [],
            count: 0,
            dir: '',
            who: 'CLI',
            by: '读取失败',
          }
        }
      }
      const state =
        m?.killed || data.failed
          ? '已中断'
          : active.has(id)
            ? '处理中'
            : data.replied
              ? '已回复'
              : '待确认'
      let dir = '',
        who = 'CLI · ' + id.slice(0, 4),
        by = '匿名编号'
      if (details) {
        try {
          dir = fileURLToPath(JSON.parse(m?.workspace_uris)[0])
        } catch {}
        const task = data.msg.find((item) => item.user)
        const label = task?.txt.match(/^(?:\/plan\s+)?【派单方[：:]([^】\n]{1,24})】/)
        if (label) {
          who = label[1]
          by = '任务标记'
        }
      }
      return {
        id,
        end,
        state,
        who,
        by,
        dir,
        start: data.start || end,
        msg: data.msg,
        count: data.count,
      }
    })
  }
}
module.exports = { jobs }
