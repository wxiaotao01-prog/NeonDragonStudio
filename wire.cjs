'use strict'

// Minimal wire reader for the two known Antigravity message envelopes.
// Skip unknown fields and reject truncated lengths before slicing the buffer.
function fields(input) {
  const buf = Buffer.from(input || [])
  const out = new Map()
  let pos = 0
  function varint() {
    let n = 0
    for (let i = 0; i < 10 && pos < buf.length; i++) {
      const b = buf[pos++]
      n += (b & 127) * 128 ** i
      if (b < 128) return n
    }
    throw Error('invalid varint')
  }
  while (pos < buf.length) {
    const tag = varint()
    const field = Math.floor(tag / 8)
    const wire = tag % 8
    if (!field) throw Error('invalid field')
    let value
    if (!wire) value = varint()
    else {
      const length = wire === 2 ? varint() : wire === 1 ? 8 : wire === 5 ? 4 : -1
      if (length < 0 || length > buf.length - pos) throw Error('invalid size')
      value = buf.subarray(pos, pos + length)
      pos += length
    }
    if (!out.has(field)) out.set(field, value)
  }
  return out
}

function timestamp(metadata) {
  try {
    return Number(fields(fields(metadata).get(1)).get(1)) * 1000 || 0
  } catch {
    return 0
  }
}

function message(step) {
  const user = step.step_type === 14
  try {
    const body = fields(fields(step.body).get(user ? 19 : 20))
    const text = user ? body.get(2) : body.get(1) || body.get(8)
    if (Buffer.isBuffer(text))
      return { user, txt: text.toString('utf8'), time: timestamp(step.metadata) }
  } catch {
    /* An unknown envelope should not block other sessions. */
  }
}

module.exports = { message, timestamp }
