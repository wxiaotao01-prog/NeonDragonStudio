const $ = (s) => document.getElementById(s)
let rows = [],
  filter = '全部',
  id = '',
  paused = false,
  fetching = false,
  last = '',
  prior = '',
  manual = false
function el(tag, cl, t) {
  const n = document.createElement(tag)
  n.className = cl
  n.textContent = t ?? ''
  return n
}
const time = (t) => (t ? new Date(t).toLocaleTimeString('zh-CN', { hour12: false }) : '—'),
  date = (t) => (t ? new Date(t).toLocaleDateString('zh-CN') : '—'),
  group = (r) => (['处理中', '已回复'].includes(r.state) ? r.state : '其他'),
  badge = (r) =>
    el(
      'span',
      'pill ' + (group(r) === '处理中' ? 'busy' : group(r) === '已回复' ? 'done' : ''),
      r.state,
    )
function copy(b, s) {
  navigator.clipboard
    .writeText(s)
    .then(() => {
      b.textContent = '已复制'
      setTimeout(() => (b.textContent = '复制'), 1200)
    })
    .catch(() => (b.textContent = '请手动复制'))
}
function render() {
  let q = $('search').value.trim().toLowerCase(),
    data = rows.filter(
      (r) =>
        !q || [r.dir, r.id, r.who, ...r.msg.map((m) => m.txt)].some((t) => t.toLowerCase().includes(q)),
    )
  $('metrics').textContent =
    '今日 ' +
    rows.filter((r) => date(r.start) === date(Date.now())).length +
    ' 单　 /　 共 ' +
    rows.length +
    ' 个会话'
  $('tabs').replaceChildren(
    ...['全部', '处理中', '已回复', '其他'].map((k) => {
      let b = el(
        'button',
        k === filter ? 'on' : '',
        k + ' ' + data.filter((r) => k === '全部' || group(r) === k).length,
      )
      b.onclick = () => {
        filter = k
        manual = false
        prior = ''
        render()
      }
      return b
    }),
  )
  data = data.filter((r) => filter === '全部' || group(r) === filter)
  if (!manual || !data.some((r) => r.id === id)) id = data[0]?.id || ''
  let list = $('list'),
    detail = $('detail'),
    y = list.scrollTop
  list.replaceChildren(
    ...data.map((r) => {
      let b = el('button', 'job ' + (id === r.id ? 'chosen' : '')),
        line = el('div', 'row'),
        w = el('span', 'who clip grow', r.who + (r.by.includes('推断') ? ' · 推测' : ''))
      w.title = r.by
      line.append(badge(r), w, el('span', '', time(r.start)))
      let text = (r.msg.find((m) => m.user)?.txt || r.summary || '未显示正文')
        .replace(/^\/plan\s+/, '')
        .replace(/^【派单方[：:][^】]+】\s*/, '')
      b.append(
        line,
        el('div', 'excerpt', text),
        el('div', 'dim clip', (r.dir.split('\\').pop() || '无目录') + '　·　' + r.id.slice(0, 8)),
      )
      b.onclick = () => {
        id = r.id
        manual = true
        render()
      }
      return b
    }),
  )
  list.scrollTop = manual ? y : 0
  let r = data.find((r) => r.id === id)
  if (!r) {
    list.append(el('div', 'empty', '没有匹配的任务'))
    detail.replaceChildren(el('div', 'empty', '请选择其他筛选条件'))
    prior = ''
    return
  }
  let sig = JSON.stringify(r)
  if (prior === sig) return
  prior = sig
  let same = detail.dataset.id === id,
    top = detail.scrollTop
  detail.dataset.id = id
  detail.replaceChildren()
  let bar = el('div', 'bar')
  bar.append(
    el('h2', '', r.who === '未标注' ? '派单方未标注' : r.who + ' → 反重力'),
    badge(r),
    el('small', '', r.by),
    el('span', 'grow'),
  )
  let follow = el('button', '', manual ? '跟随最新' : '已跟随最新')
  follow.onclick = () => {
    manual = false
    prior = ''
    render()
  }
  bar.append(follow)
  detail.append(
    bar,
    el(
      'div',
      'path',
      r.dir ||
        (r.msg.length
          ? r.by === '模拟数据'
            ? '演示派单 · 虚构内容'
            : '无目录信息'
          : '本机隐私模式 · 未显示目录和对话正文'),
    ),
    el(
      'div',
      'dim',
      date(r.start) +
        '　' +
        time(r.start) +
        ' → ' +
        time(r.end) +
        '　 ·　' +
        r.count +
        ' 步　 ·　' +
        r.id.slice(0, 8),
    ),
  )
  for (let m of r.msg) {
    let line = el('div', 'pair ' + (m.user ? '' : 'reply')),
      b = el('button', '', '复制')
    b.onclick = () => copy(b, m.txt)
    line.append(
      el('span', '', m.user ? '派单原文' : '反重力回复'),
      el('small', '', time(m.time)),
      el('span', 'grow'),
      b,
    )
    detail.append(line, el('pre', m.user ? '' : 'answer', m.txt))
  }
  if (!r.msg.length)
    detail.append(el('div', 'empty', r.summary || '使用 --details 启动可查看本机派单原文'))
  else if (r.state !== '已回复')
    detail.append(
      el('div', 'empty', r.state === '处理中' ? '等待反重力回复…' : '尚未确认最终回复 · ' + r.state),
    )
  detail.scrollTop = same ? top : 0
}
