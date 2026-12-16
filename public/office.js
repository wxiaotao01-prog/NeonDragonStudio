const icons = {
  viewOffice:
    '<rect x="3" y="4" width="18" height="13" rx="2"/><path d="M8 21h8m-4-4v4m-3-8 2-2-2-2m4 4h3"/>',
  viewJobs:
    '<rect x="4" y="5" width="16" height="16" rx="3"/><rect x="8" y="2" width="8" height="5" rx="1" fill="#8883af"/><path d="M8 12h8m-8 4h5"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="3"/>',
  resume: '<path d="M6 4l13 8-13 8Z"/>',
  sync: '<path d="M20 10a8.2 8.2 0 1 0-.5 6M20 4v6h-6"/>',
  demo: '<path d="M7 3l2.4 5.6L15 11l-5.6 2L7 19l-2.3-6L1 11l3.7-2.4L7 3Zm11 9 1.4 4 3.6 1.5-3.6 1.4L18 23l-1.4-4.1-3.7-1.4 3.7-1.5L18 12Zm0-10v6m-3-3h6"/>',
  motion: '<path d="M2 10v4m5-8v12m5-15v18m5-14v10m5-7v4"/>',
  game: '<path d="M6 6h12c4 0 6 15 2 13l-5-4H9l-5 4C0 21 2 6 6 6ZM6 11h4M8 9v4m7-2h.1m2-2h.1"/>',
  phone: '<rect x="5" y="2" width="14" height="20" rx="3"/><path d="M10 18h4"/>',
  sleep: '<path d="M20 15A9 9 0 0 1 9 3a9 9 0 1 0 11 12ZM14 4h6l-6 6h6"/>',
  snack: '<path d="M3 9h14v5a6 6 0 0 1-6 6H9a6 6 0 0 1-6-6Zm14 1h2a3 3 0 1 1 0 6h-2M7 6V3m5 3V3"/>',
  close: '<path d="M6 6l12 12M6 18 18 6"/>',
}
function icon(k) {
  return '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">' + icons[k] + '</svg>'
}
function tool(k, type, label, text = '') {
  let b = $(k)
  b.title = label
  b.setAttribute('aria-label', label)
  b.innerHTML = icon(type) + text
}
tool('viewOffice', 'viewOffice', '工位实况', '工位实况')
tool('viewJobs', 'viewJobs', '派单记录', '派单记录')
tool('pause', 'pause', '暂停刷新')
tool('sync', 'sync', '立即刷新')
tool('preview', 'demo', '试看所有人工作', '全员演示')
for (let j = 0; j < 30; j++) {
  let s = el('i', '', '✦')
  s.style.cssText =
    'left:' +
    ((j * 47) % 99) +
    '%;top:' +
    (3 + ((j * 67) % 91)) +
    '%;--size:' +
    (7 + (j % 5) * 2) +
    'px;--d:-' +
    j * 0.83 +
    's'
  $('sparkles').append(s)
}
const sample = ['开发龙', '代码猫', '策划龙', '美术猫', '代码龙', '测试猫'].map((name, i) => ({
  id: 'demo' + i,
  name,
  kind: i % 2 ? 'cat' : 'gpt',
  source: '演示',
  status: '模拟工作中',
}))
let selection = '',
  demo = false,
  liveData = { staff: [], issues: [] },
  seats = [],
  liveSeats = []
// Preserve seats across refreshes; fill matching vacant desks before converting the other type.
function layout(staff, old) {
  const count = Math.max(6, Math.ceil(staff.length / 3) * 3)
  const pool = staff.slice(),
    assigned = Array(count).fill(null)
  for (let i = 0; i < count; i++) {
    const at = pool.findIndex((a) => a.id === old[i]?.id)
    if (at >= 0) assigned[i] = pool.splice(at, 1)[0]
  }
  const preferred = (i) => (i % 2 ? 'cat' : 'gpt')
  for (let r of pool) {
    let i = assigned.findIndex((a, i) => !a && preferred(i) === r.kind)
    if (i < 0) i = assigned.indexOf(null)
    assigned[i] = r
  }
  return assigned.map((a, i) => {
    if (a) return a
    const prev = old[i]
    const keep =
      prev?.kind === 'gpt' &&
      prev.name &&
      !prev.parentName &&
      !prev.id?.startsWith('demo') &&
      !staff.some((a) => a.name === prev.name) &&
      preferred(i) === 'gpt'
    return { kind: preferred(i), id: '', name: keep ? prev.name : '' }
  })
}
function posture(r, i) {
  if (r.id) return 'work'
  return ['snack', 'game', 'sleep', 'snack', 'game', 'sleep'][i % 6]
}
function word(r, pose) {
  if (pose === 'work') return r.status === '等待响应' ? '等待中' : '敲代码'
  if (pose === 'sleep') return '打盹'
  if (pose === 'snack') return r.kind === 'cat' ? '吃点心' : '喝茶'
  return r.kind === 'cat' ? '打游戏' : '刷手机'
}
function titleOf(r) {
  return r.name || (r.kind === 'cat' ? 'Gemini 猫娘' : 'GPT 龙娘')
}
function seatContent(b, r, i, pose) {
  const cat = r.kind === 'cat',
    action = word(r, pose)
  const key = [r.id, r.name, cat, pose, action].join('|')
  if (b.dataset.key === key) return
  b.dataset.key = key
  b.dataset.pose = pose
  b.style.setProperty('--lag', -i * 0.83 - 0.36 + 's')
  b.style.setProperty('--speed', 1.04 + (i % 4) * 0.09 + 's')
  let art = el('div', 'portrait')
  art.setAttribute('aria-hidden', 'true')
  art.append(el('div', 'art'))
  if (r.id) {
    art.append(el('div', 'alt lids'))
    if (r.status !== '等待响应') art.append(el('div', 'alt hand'))
  }
  const fx = pose === 'sleep' ? 'Z' : pose === 'game' ? '♥' : '✦'
  art.append(el('span', 'fx', fx), el('span', 'fx second', fx))
  let tag = el('div', 'tag'),
    status = el('span', 'action')
  if (r.id) status.innerHTML = '<span class="bands"><i></i><i></i><i></i><i></i></span>'
  else status.innerHTML = icon(!cat && pose === 'game' ? 'phone' : pose)
  status.append(document.createTextNode(action))
  tag.append(el('span', 'num', String(i + 1).padStart(2, '0')), el('strong', '', titleOf(r)), status)
  b.replaceChildren(art, tag)
}
function office(data = liveData) {
  liveData = data
  const staff = demo ? sample : data.staff
  seats = layout(staff, seats)
  $('total').textContent = (demo ? '演示 · ' : '') + staff.length + ' 人工作中'
  $('dragons').textContent = staff.filter((r) => r.kind === 'gpt').length
  $('cats').textContent = staff.filter((r) => r.kind === 'cat').length
  $('hint').textContent = demo ? '模拟数据' : data.issues.length ? data.issues.join(' · ') : ''
  let root = $('chairs')
  while (root.children.length > seats.length) root.lastChild.remove()
  seats.forEach((r, i) => {
    const b = root.children[i] || root.appendChild(el('button', 'seat'))
    b.className =
      'seat' +
      (r.id ? ' working' : '') +
      (r.kind === 'cat' ? ' kitten' : '') +
      (selection === String(i) ? ' selected' : '')
    b.setAttribute('aria-pressed', String(selection === String(i)))
    b.title = r.id ? [r.name, r.nickname, r.source, r.status].filter(Boolean).join(' · ') : '摸鱼中'
    seatContent(b, r, i, posture(r, i))
    b.onclick = () => {
      selection = selection === String(i) ? '' : String(i)
      office()
    }
  })
  let sel = seats[selection],
    box = $('info')
  box.hidden = !sel
  if (!sel) {
    box.replaceChildren()
    return
  }
  const tag = el('b', '', titleOf(sel))
  if (sel.id) {
    box.replaceChildren(tag)
    if (sel.parentName)
      box.append(
        el('span', '', '子代理 ' + (sel.nickname || sel.agentPath || '') + ' · 来自 ' + sel.parentName),
      )
    box.append(
      el('span', '', sel.source + ' · ' + sel.status),
      el(
        'small',
        '',
        sel.at
          ? (sel.kind === 'gpt' && sel.model ? sel.model + '　' : '') + '最近活动 ' + time(sel.at)
          : '仅供演示',
      ),
    )
    if (sel.source === '反重力 CLI' && rows.some((r) => r.id === sel.id)) {
      let b = el('button', '', '查看派单')
      b.onclick = () => {
        filter = '全部'
        $('search').value = sel.id
        id = sel.id
        manual = true
        showLogs(true)
        render()
      }
      box.append(b)
    }
  } else
    box.replaceChildren(
      tag,
      el(
        'span',
        '',
        '工位 ' +
          (Number(selection) + 1) +
          '　·　空闲中，正在' +
          word(sel, posture(sel, Number(selection))),
      ),
    )
  const close = el('button', '')
  close.innerHTML = icon('close')
  close.title = '关闭工位详情'
  close.setAttribute('aria-label', close.title)
  close.onclick = () => {
    selection = ''
    office()
  }
  box.append(close)
}
function showLogs(on) {
  document.body.classList.toggle('logs', on)
  $('viewOffice').classList.toggle('on', !on)
  $('viewJobs').classList.toggle('on', on)
}
$('viewOffice').onclick = () => showLogs(false)
$('viewJobs').onclick = () => showLogs(true)
$('preview').onclick = () => {
  if (!demo) liveSeats = seats
  demo = !demo
  selection = ''
  seats = demo ? [] : liveSeats
  const back = offlineDemo ? '返回示例' : '返回实时'
  tool('preview', 'demo', demo ? back : '试看所有人工作', demo ? back : '全员演示')
  $('preview').classList.toggle('on', demo)
  office()
}
function motion(v) {
  document.body.classList.toggle('still', v)
  tool('motion', v ? 'resume' : 'motion', v ? '开启动画' : '暂停动画')
  $('motion').setAttribute('aria-pressed', String(v))
}
motion(matchMedia('(prefers-reduced-motion: reduce)').matches)
$('motion').onclick = () => motion(!document.body.classList.contains('still'))
document.addEventListener('visibilitychange', () =>
  document.body.classList.toggle('hidden', document.hidden),
)
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && selection !== '') {
    selection = ''
    office()
  }
})
office()
