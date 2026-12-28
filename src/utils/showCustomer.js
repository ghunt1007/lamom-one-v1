import { quoteValidThru } from './quoteQuestions.js'
// (v1.0.2152) 📺 โชว์ลูกค้า — หันจอมือถือให้ลูกค้าดูตัวเลขชัดๆ ตัวใหญ่ พื้นสว่าง ไม่มีข้อมูลภายใน (คอม/มาร์จิ้น/ชื่อเซลส์)
// ใช้ในใบเสนอราคา (รายละเอียดใบ) และหน้าคำนวณค่างวด · แตะ ✕ หรือปุ่มย้อนกลับเพื่อปิด
import { escHtml } from './escape.js'

const baht = n => '฿' + Math.round(Number(n) || 0).toLocaleString('en-US')

// (v1.0.2155) ตารางดาวน์ → ค่างวด (ดอกเบี้ยคงที่ flat แบบเดียวกับหน้าคำนวณค่างวด) — ลูกค้าถามบ่อยสุด "ดาวน์เท่านี้ผ่อนเท่าไหร่"
export function downOptions(price, rate, term, current = null, downs = [10, 15, 20, 25, 30]) {
  const P = Number(price) || 0, r = rate == null || rate === '' ? NaN : Number(rate), n = Number(term)
  if (!P || !(r >= 0) || !n) return []
  const list = [...new Set([...downs, ...(current != null && current >= 0 && current < 100 ? [Math.round(current)] : [])])].sort((a, b) => a - b)
  return list.map(d => {
    const down = Math.round(P * d / 100), loan = P - down
    return { pct: d, down, pay: Math.round((loan + loan * r / 100 * n / 12) / n), current: current != null && Math.round(current) === d }
  })
}
const downRows = opts => opts.map(o => [`ดาวน์ ${o.pct}% (${baht(o.down)})`, baht(o.pay) + '/ด.', o.current ? 'cur' : ''])

// ใบเสนอราคา: แถวที่ไฮไลต์ = ดาวน์จริงในใบ (ตัวเลขตรงกับใบเป๊ะ) แทนแถว % ที่ใกล้กัน
function quoteDownOptions(q) {
  const opts = downOptions(q.finalPrice, q.rate, q.term)
  const down = Number(q.downPayment) || 0
  if (!opts.length || !q.monthlyPayment) return opts
  const pct = Math.round(down * 1000 / q.finalPrice) / 10
  const mine = { pct, down, pay: Number(q.monthlyPayment), current: true }
  return [...opts.filter(o => Math.abs(o.pct - pct) >= 1), mine].sort((a, b) => a.pct - b.pct)
}

// ฟังก์ชันล้วน: ใบเสนอราคา → แถวที่โชว์ลูกค้า
export function quoteShowCard(q = {}, fmt = d => d) {
  const rows = [['ราคารถ', baht(q.basePrice)]]
  if (q.regFee) rows.push(['ค่าจดทะเบียน', baht(q.regFee)])
  // ไม่มีช่องส่วนลดแต่ราคาสุทธิต่ำกว่า (ส่วนลดรวมไว้ในราคา) → โชว์ส่วนต่างเป็นส่วนลด ลูกค้าจะได้ไม่งงว่าตัวเลขหายไปไหน
  const gap = (Number(q.basePrice) || 0) + (Number(q.regFee) || 0) - (Number(q.tradeIn) || 0) - (Number(q.finalPrice) || 0)
  if (q.discount) rows.push(['ส่วนลด', '− ' + baht(q.discount), 'good'])
  else if (q.finalPrice && gap > 0) rows.push(['ส่วนลด', '− ' + baht(gap), 'good'])
  if (q.tradeIn) rows.push(['รถเก่าเทิร์น', '− ' + baht(q.tradeIn), 'good'])
  rows.push(['ราคาสุทธิ', baht(q.finalPrice), 'strong'])
  if (q.downPayment) rows.push(['เงินดาวน์', baht(q.downPayment)])
  const free = (Array.isArray(q.accessories) ? q.accessories : []).filter(a => a && a.free && a.name).map(a => a.name)
  return {
    title: [q.vehicleLabel, q.color].filter(Boolean).join(' · ') || 'ใบเสนอราคา',
    sub: q.customerName ? `สำหรับคุณ${String(q.customerName).replace(/^คุณ\s*/, '')}` : '',
    big: q.monthlyPayment ? { label: `ผ่อนต่อเดือน${q.term ? ` (${q.term} งวด)` : ''}`, value: baht(q.monthlyPayment) } : null,
    rows,
    gifts: free,
    table: q.rate != null && q.term && q.finalPrice ? { title: `ถ้าเปลี่ยนเงินดาวน์ (${q.term} งวด)`, rows: downRows(quoteDownOptions(q)) } : null,
    note: (vt => vt.date ? 'ราคานี้ใช้ได้ถึง ' + fmt(vt.date) + (vt.promo ? ' (ตามแคมเปญ)' : '') : '')(quoteValidThru(q)),
  }
}

// ฟังก์ชันล้วน: ผลคำนวณค่างวด → การ์ด (bank = ไฟแนนซ์ที่ค่างวดต่ำสุด, others = อีกสูงสุด 3 เจ้า)
export function loanShowCard({ model = '', price = 0, downPct = 0, term = 60, results = [] } = {}) {
  const downAmt = Math.round(price * downPct / 100)
  const best = results[0]
  return {
    title: model || 'ค่างวดโดยประมาณ',
    sub: 'ค่างวดโดยประมาณ',
    big: best ? { label: `ผ่อนต่อเดือน (${term} งวด)`, value: baht(best.pay) } : null,
    rows: [['ราคารถ', baht(price)], [`เงินดาวน์ ${downPct}%`, baht(downAmt)], ['ยอดจัดไฟแนนซ์', baht(price - downAmt)], ...(best ? [['ดอกเบี้ย', `${best.rate}% ต่อปี`]] : [])],
    gifts: [],
    others: results.slice(1, 4).map(r => [r.name, baht(r.pay) + '/ด.']),
    table: best ? { title: `ถ้าเปลี่ยนเงินดาวน์ (${term} งวด · ${best.name})`, rows: downRows(downOptions(price, best.rate, term, downPct)) } : null,
    note: 'ตัวเลขเบื้องต้น อัตราจริงขึ้นกับการอนุมัติของไฟแนนซ์',
  }
}

// (v1.0.2156) จากหน้าลูกค้า (เครื่องคิดค่างวดในรายละเอียดลูกค้า): รุ่นที่สนใจ + ค่างวด + โปรเดือนนี้ + ตารางดาวน์
export function modelShowCard({ title = '', customerName = '', price = 0, downPct = 20, term = 72, rate = 0, promos = [] } = {}) {
  const opts = downOptions(price, rate, term, downPct)
  const cur = opts.find(o => o.current)
  return {
    title: title || 'รถที่สนใจ',
    sub: customerName ? `สำหรับคุณ${String(customerName).replace(/^คุณ\s*/, '')}` : '',
    big: cur ? { label: `ผ่อนต่อเดือน (ดาวน์ ${downPct}% · ${term} งวด)`, value: baht(cur.pay) } : null,
    rows: [['ราคารถ', baht(price)], ...(cur ? [['เงินดาวน์', baht(cur.down)], ['ดอกเบี้ย', `${rate}% ต่อปี`]] : [])],
    gifts: (promos || []).filter(Boolean).slice(0, 6),
    table: opts.length ? { title: `ถ้าเปลี่ยนเงินดาวน์ (${term} งวด)`, rows: downRows(opts) } : null,
    note: 'ตัวเลขเบื้องต้น อัตราจริงขึ้นกับการอนุมัติของไฟแนนซ์ · โปรเป็นไปตามเงื่อนไขบริษัท',
  }
}

// (v1.0.2167) เทียบหลายรุ่นในจอเดียว — ราคา + ค่างวดที่ดาวน์/งวดเดียวกัน (ลูกค้าลังเลระหว่าง 2–4 รุ่น)
export function compareShowCard(cars = [], { downPct = 20, term = 72, rate = null, customerName = '' } = {}) {
  const list = (cars || []).filter(c => c && Number(c.price) > 0)
  const pay = c => downOptions(c.price, rate, term, downPct).find(o => o.current)
  const cheapest = Math.min(...list.map(c => pay(c)?.pay || Infinity))
  return {
    title: 'เทียบรุ่น',
    sub: customerName ? `สำหรับคุณ${String(customerName).replace(/^คุณ\s*/, '')}` : '',
    big: null,
    rows: list.map(c => [c.title, baht(c.price)]),
    table: list.length && pay(list[0]) ? { title: `ผ่อนต่อเดือน (ดาวน์ ${downPct}% · ${term} งวด · ดอกเบี้ย ${rate}%)`, rows: list.map(c => { const o = pay(c); return [`${c.title} (ดาวน์ ${baht(o?.down)})`, baht(o?.pay) + '/ด.', o?.pay === cheapest && list.length > 1 ? 'cur' : ''] }) } : null,
    note: 'ตัวเลขเบื้องต้น อัตราจริงขึ้นกับการอนุมัติของไฟแนนซ์ · โปรเป็นไปตามเงื่อนไขบริษัท',
  }
}

export function openShowCustomer(card) {
  document.getElementById('show-cust')?.remove()
  const el = document.createElement('div')
  el.id = 'show-cust'
  el.className = 'show-cust'
  el.setAttribute('role', 'dialog')
  el.innerHTML = `
    <button type="button" class="show-cust-x" aria-label="ปิด">✕</button>
    <div class="show-cust-in">
      <div class="show-cust-t">${escHtml(card.title)}</div>
      ${card.sub ? `<div class="show-cust-s">${escHtml(card.sub)}</div>` : ''}
      ${card.big ? `<div class="show-cust-big"><div>${escHtml(card.big.label)}</div><b>${escHtml(card.big.value)}</b></div>` : ''}
      <div class="show-cust-rows">${card.rows.map(([k, v, t]) => `<div class="show-cust-r${t ? ' ' + t : ''}"><span>${escHtml(k)}</span><b>${escHtml(v)}</b></div>`).join('')}</div>
      ${card.gifts?.length ? `<div class="show-cust-g">🎁 ${card.gifts.length > 2 ? 'โปร/ของแถม' : 'ของแถม'}: ${card.gifts.map(escHtml).join(' · ')}</div>` : ''}
      ${card.table?.rows?.length ? `<div class="show-cust-o"><div>${escHtml(card.table.title)}</div>${card.table.rows.map(([k, v, t]) => `<div class="show-cust-r${t ? ' ' + t : ''}"><span>${escHtml(k)}</span><b>${escHtml(v)}</b></div>`).join('')}</div>` : ''}
      ${card.others?.length ? `<div class="show-cust-o"><div>ไฟแนนซ์อื่น</div>${card.others.map(([k, v]) => `<div class="show-cust-r"><span>${escHtml(k)}</span><b>${escHtml(v)}</b></div>`).join('')}</div>` : ''}
      ${card.note ? `<div class="show-cust-n">${escHtml(card.note)}</div>` : ''}
      <button type="button" class="show-cust-share">📤 ส่งเป็นรูปให้ลูกค้า (LINE)</button>
    </div>`
  document.body.appendChild(el)
  let lock = null
  try { navigator.wakeLock?.request('screen').then(l => { lock = l }).catch(() => {}) } catch { /* จอดับเองตามปกติ */ }
  const close = () => { el.remove(); try { lock?.release() } catch { /* */ } window.removeEventListener('popstate', close) }
  el.querySelector('.show-cust-x').addEventListener('click', close)
  // (v1.0.2158) วาดการ์ดเป็นรูป → แชร์เข้า LINE (มือถือ) / ดาวน์โหลด (คอม) · ท้ายรูปมีชื่อร้าน เบอร์ร้าน ชื่อเซลส์
  el.querySelector('.show-cust-share').addEventListener('click', async e => {
    const b = e.currentTarget
    b.disabled = true
    try {
      const [{ shareCardImage }, { getOrgInfo }, { getState, showToast }] = await Promise.all([import('./showImage.js'), import('./print.js'), import('../core/store.js')])
      const org = getOrgInfo()
      const r = await shareCardImage(card, { shop: org.name || '', shopPhone: org.phone || '', seller: getState('user')?.displayName || '' })
      if (r === 'downloaded') showToast('🖼️ บันทึกรูปแล้ว — ส่งรูปนี้ใน LINE ได้เลย', 'success')
    } catch (err) {
      import('../core/store.js').then(m => m.showToast('สร้างรูปไม่สำเร็จ: ' + (err?.message || ''), 'error'))
    } finally { b.disabled = false }
  })
  window.addEventListener('popstate', close)
  return close
}
