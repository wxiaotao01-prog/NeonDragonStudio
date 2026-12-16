'use strict'
const http = require('node:http')
const path = require('node:path')
const fs = require('node:fs')
const { randomBytes } = require('node:crypto')
const { monitor } = require('./activity.cjs')
const { jobs } = require('./jobs.cjs')

const sources = { codex: 'Codex', cli: '反重力 CLI', desktop: '反重力桌面版' }
function sampler({ home = require('node:os').homedir(), codexHome, details = false } = {}) {
  const snapshot = monitor(home, codexHome)
  const history = jobs(home, details)
  return () => {
    const now = Date.now()
    const current = snapshot(now)
    const issues = []
    for (const [key, status] of Object.entries(current.sources)) {
      if (status === 'error') issues.push(sources[key] + ' 读取失败')
      if (status === 'partial') issues.push(sources[key] + ' 部分记录不可用')
    }
    if (Object.values(current.sources).every((s) => s === 'missing')) issues.push('未找到本地数据源')
    const active = new Set(current.seats.filter((s) => s.source === 'cli').map((s) => s.key))
    let rows = []
    try {
      rows = history(active)
    } catch {
      issues.push('派单记录读取失败')
    }
    const staff = current.seats.map(({ key, source, seconds }) => {
      const task = source === 'cli' && rows.find((r) => r.id === key)
      const name =
        task && task.by === '任务标记'
          ? task.who + ' 的委托'
          : (source === 'codex' ? 'GPT' : 'Gemini') + ' · ' + key.slice(0, 4).toUpperCase()
      return {
        id: key,
        name,
        source: sources[source],
        at: now - seconds * 1000,
        kind: source === 'codex' ? 'gpt' : 'cat',
        status: seconds > 120 ? '等待响应' : '回合进行中',
      }
    })
    return { staff, rows, issues, sources: current.sources, details }
  }
}

// Serve only the files the dashboard needs. No directory listing, uploads or proxy.
const assets = new Map([
  ['/', 'index.html'],
  ['/icon.svg', 'icon.svg'],
  ['/app.js', 'app.js'],
  ['/office.js', 'office.js'],
  ['/jobs.js', 'jobs.js'],
  ['/base.css', 'base.css'],
  ['/studio.css', 'studio.css'],
  ['/motion.css', 'motion.css'],
])
for (const name of ['sky', 'dragon', 'gemini', 'dragon-tap', 'gemini-tap']) {
  const file = 'art/' + name + '.webp'
  assets.set('/' + file, file)
}
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
}

async function start(options = {}) {
  const read = options.read || sampler(options)
  const key = randomBytes(24).toString('hex')
  let host,
    last = 0,
    payload
  const server = http.createServer((req, res) => {
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; connect-src 'self'; img-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; frame-ancestors 'none'; base-uri 'none'",
    )
    function fail(code) {
      res.writeHead(code)
      res.end()
    }
    if (req.headers.host !== host || req.method !== 'GET') return fail(403)
    if (req.url === '/data') {
      if (req.headers['x-panel'] !== key) return fail(403)
      try {
        if (!payload || Date.now() - last >= 1000) {
          payload = JSON.stringify(read())
          last = Date.now()
        }
        res.setHeader('Content-Type', 'application/json; charset=utf-8')
        return res.end(payload)
      } catch {
        return fail(503)
      }
    }
    const file = assets.get(req.url)
    if (!file) return fail(404)
    res.setHeader('Content-Type', types[path.extname(file)])
    const stream = fs.createReadStream(path.join(__dirname, 'public', file))
    stream.on('error', () => (res.headersSent ? res.destroy() : fail(404)))
    stream.pipe(res)
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  host = '127.0.0.1:' + server.address().port
  return { server, url: 'http://' + host + '/#' + key }
}

if (require.main === module) {
  const details = process.argv.includes('--details')
  start({ details })
    .then(({ url }) => {
      if (details) console.log('本机详情模式已开启，浏览器可见派单正文和目录。')
      console.log(
        'NeonDragonStudio · Ctrl+C to stop\nOpen locally only / 仅在本机打开，请勿分享此链接\n' + url,
      )
      if (process.argv.includes('--open') && process.platform === 'win32') {
        const child = require('node:child_process').spawn(
          'rundll32.exe',
          ['url.dll,FileProtocolHandler', url],
          { windowsHide: true },
        )
        child.on('error', () => console.log('请手动打开上面的地址。'))
      }
    })
    .catch(() => {
      console.error('Could not start local server.')
      process.exitCode = 1
    })
}
module.exports = { start, sampler }
