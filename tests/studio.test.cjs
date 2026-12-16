'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { randomUUID } = require('node:crypto')
const { DatabaseSync } = require('node:sqlite')
const { sampler, start } = require('../studio.cjs')
const { message } = require('../wire.cjs')

function fixture(t) {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'neon-studio-'))
  const codexHome = path.join(home, '.codex')
  const cli = path.join(home, '.gemini', 'antigravity-cli')
  fs.mkdirSync(path.join(codexHome, 'sessions'), { recursive: true })
  fs.mkdirSync(path.join(cli, 'conversations'), { recursive: true })
  t.after(() => fs.rmSync(home, { recursive: true, force: true }))
  return { home, codexHome, cli }
}

function db(file, schema, insert, ...args) {
  const handle = new DatabaseSync(file)
  try {
    handle.exec(schema)
    handle.prepare(insert).run(...args)
  } finally {
    handle.close()
  }
}

test('missing sources leave an empty office', (t) => {
  const result = sampler(fixture(t))()
  assert.equal(result.staff.length, 0)
  assert.equal(result.rows.length, 0)
  assert.deepEqual(result.sources, { codex: 'missing', cli: 'missing', desktop: 'missing' })
})

test('find active Codex turns across large lines and detect completion', (t) => {
  const config = fixture(t)
  const id = randomUUID()
  const file = path.join(config.codexHome, 'sessions', 'fixture.jsonl')
  const event = (type) =>
    JSON.stringify({ timestamp: new Date().toISOString(), type: 'event_msg', payload: { type } }) + '\n'
  db(
    path.join(config.codexHome, 'state_5.sqlite'),
    'CREATE TABLE threads(id,rollout_path,archived,updated_at)',
    'INSERT INTO threads VALUES(?,?,0,?)',
    id,
    file,
    Math.floor(Date.now() / 1000),
  )
  fs.writeFileSync(file, event('task_started') + JSON.stringify({ private: 'x'.repeat(170000) }) + '\n')
  const read = sampler(config)
  const first = read()
  assert.equal(first.staff[0].kind, 'gpt')
  assert.equal(first.staff[0].id, read().staff[0].id)
  assert(!JSON.stringify(first).includes(id))
  fs.appendFileSync(file, event('task_complete'))
  assert.equal(read().staff.length, 0)
})

test('CLI messages are opt-in and raw identifiers stay local', (t) => {
  const config = fixture(t)
  const id = randomUUID()
  db(
    path.join(config.cli, 'conversation_summaries.db'),
    'CREATE TABLE conversation_summaries(conversation_id,killed,workspace_uris,last_modified_time,status)',
    "INSERT INTO conversation_summaries VALUES(?,0,?,?,'RUNNING')",
    id,
    '["file:///C:/private-project"]',
    new Date().toISOString(),
  )
  db(
    path.join(config.cli, 'conversations', id + '.db'),
    'CREATE TABLE steps(idx,step_type,status,error_details,metadata,step_payload)',
    'INSERT INTO steps VALUES(1,14,3,NULL,NULL,?)',
    Buffer.from([154, 1, 8, 18, 6, ...Buffer.from('secret')]),
  )
  const result = sampler(config)()
  assert.equal(result.rows[0].state, '处理中')
  assert.equal(result.staff[0].id, result.rows[0].id)
  for (const value of [id, 'secret', 'private-project']) assert(!JSON.stringify(result).includes(value))
  const detailed = sampler({ ...config, details: true })()
  assert.equal(detailed.rows[0].msg[0].txt, 'secret')
  assert.match(detailed.rows[0].dir, /private-project/)
})

test('malformed message envelopes are skipped', () => {
  assert.equal(message({ step_type: 14, body: Buffer.from([154, 1, 40]) }), undefined)
})

test('only the current local key can read the snapshot', async (t) => {
  const { server, url } = await start({ read: () => ({ test: true }) })
  t.after(() => server.close())
  assert.equal(server.address().address, '127.0.0.1')
  const [base, key] = url.split('#')
  assert.equal((await fetch(base)).status, 200)
  assert.equal((await fetch(base + 'studio.cjs')).status, 404)
  assert.equal((await fetch(base + 'data')).status, 403)
  assert.equal((await fetch(base + 'data', { method: 'POST' })).status, 403)
  const ok = await fetch(base + 'data', { headers: { 'X-Panel': key } })
  assert.equal(ok.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await ok.json(), { test: true })
})
