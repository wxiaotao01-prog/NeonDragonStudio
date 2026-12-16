'use strict'
const offlineDemo = location.protocol === 'file:'
$('credit').onclick = () => $('credits').showModal()
let key = ''
if (!offlineDemo) {
  key = location.hash.slice(1)
  try {
    key ||= sessionStorage.getItem('panel')
    if (key) sessionStorage.setItem('panel', key)
  } catch {
    /* Storage may be disabled. The current page still works. */
  }
  if (location.hash) history.replaceState(null, '', location.pathname)
}

function examples() {
  const now = Date.now()
  return {
    staff: [sample[0], sample[1]],
    rows: ['整理图标库', '检查窗口大小', '记录配色方案'].map((summary, i) => ({
      id: 'sample-' + i,
      who: sample[i * 2].name,
      by: '模拟数据',
      dir: '',
      start: now - (i + 1) * 60000,
      end: now - i * 60000,
      count: 3 + i,
      state: i ? '已回复' : '处理中',
      summary,
      msg: [
        { user: true, time: now - (i + 1) * 60000, txt: summary },
        ...(i
          ? [
              {
                user: false,
                time: now - i * 60000,
                txt: i === 1 ? '已检查桌面和窄屏布局。' : '记录了薄荷绿和淡紫色。',
              },
            ]
          : []),
      ],
    })),
    issues: [],
    sources: {},
  }
}

function status(text, notice = '') {
  $('live').textContent = text
  $('notice').textContent = notice
}
async function refresh(force = false) {
  if (fetching || (paused && !force)) return
  fetching = true
  try {
    let data
    if (offlineDemo) data = examples()
    else {
      const res = await fetch('/data', {
        headers: { 'X-Panel': key },
        signal: AbortSignal.timeout(10000),
      })
      if (!res.ok) throw Error()
      data = await res.json()
    }
    const signature = JSON.stringify(data.rows)
    $('search').placeholder =
      offlineDemo || data.details ? '搜索派单、回复、目录或 ID' : '搜索匿名编号或 ID'
    if (signature !== last) {
      rows = data.rows
      render()
      last = signature
    }
    office(data)
    $('foot').textContent = offlineDemo
      ? '示例数据 · 未读取本机记录'
      : '更新于 ' + time(Date.now()) + '　·　每 4 秒刷新'
    $('live').title = Object.entries(data.sources)
      .map(([k, v]) => k + ' · ' + v)
      .join('\n')
    status(
      paused ? 'Ⅱ 已暂停' : offlineDemo ? '● 演示' : '● 监控中',
      data.details ? '本机详情已开启' : '',
    )
  } catch {
    status('● 离线', '数据可能已过期，请打开终端中的完整链接')
  } finally {
    fetching = false
  }
}
$('pause').onclick = () => {
  paused = !paused
  tool('pause', paused ? 'resume' : 'pause', paused ? '继续刷新' : '暂停刷新')
  $('pause').setAttribute('aria-pressed', String(paused))
  if (paused) $('live').textContent = 'Ⅱ 已暂停'
  else refresh()
}
$('sync').onclick = () => refresh(true)
$('search').oninput = () => {
  manual = false
  prior = ''
  render()
}
if (offlineDemo) {
  $('pause').hidden = true
  $('sync').hidden = true
}
refresh()
if (!offlineDemo) setInterval(refresh, 4000)
