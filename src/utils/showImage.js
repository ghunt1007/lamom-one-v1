// (v1.0.2158) 📤 ส่งเป็นรูป — การ์ด "โชว์ลูกค้า" (showCustomer.js) วาดเป็นรูป PNG แล้วแชร์เข้า LINE/แชตจากมือถือได้เลย
// (มือถือ: เมนูแชร์ของเครื่อง → เลือก LINE · คอม/เครื่องที่แชร์ไฟล์ไม่ได้: ดาวน์โหลดรูปแทน)
// วาดเองด้วย canvas ไม่ใช้ไลบรารีเพิ่ม · ท้ายรูปมีชื่อร้าน เบอร์ร้าน และชื่อเซลส์ (ไม่มีข้อมูลภายใน)

// ฟังก์ชันล้วน: การ์ด → รายการบรรทัดที่จะวาด (ทดสอบได้)
export function imageLines(card = {}, { shop = '', shopPhone = '', seller = '' } = {}) {
  const out = []
  if (shop) out.push({ k: 'shop', t: shop })
  out.push({ k: 'title', t: card.title || '' })
  if (card.sub) out.push({ k: 'sub', t: card.sub })
  if (card.big) out.push({ k: 'big', t: card.big.label, v: card.big.value })
  ;(card.rows || []).forEach(([t, v, s]) => out.push({ k: 'row', t, v, s: s || '' }))
  if (card.gifts?.length) out.push({ k: 'gift', t: '🎁 ' + card.gifts.join(' · ') })
  if (card.table?.rows?.length) {
    out.push({ k: 'head', t: card.table.title })
    card.table.rows.forEach(([t, v, s]) => out.push({ k: 'row', t, v, s: s || '' }))
  }
  if (card.note) out.push({ k: 'note', t: card.note })
  const contact = [seller ? 'ติดต่อ ' + seller : '', shopPhone ? '📞 ' + shopPhone : ''].filter(Boolean).join(' · ')
  if (contact) out.push({ k: 'foot', t: contact })
  return out
}

const FONT = "'IBM Plex Sans Thai', 'Sarabun', 'Noto Sans Thai', sans-serif"
function wrap(ctx, text, maxW) {
  const words = String(text).split(/(\s+)/)
  const lines = []
  let cur = ''
  for (const w of words) {
    const next = cur + w
    if (ctx.measureText(next).width > maxW && cur.trim()) { lines.push(cur.trim()); cur = w.trimStart() } else cur = next
    // คำไทยยาวไม่มีเว้นวรรค → ตัดทีละตัวอักษร
    while (ctx.measureText(cur).width > maxW && cur.length > 1) {
      let i = cur.length
      while (i > 1 && ctx.measureText(cur.slice(0, i)).width > maxW) i--
      lines.push(cur.slice(0, i)); cur = cur.slice(i)
    }
  }
  if (cur.trim()) lines.push(cur.trim())
  return lines
}

export function drawCardImage(lines, { width = 1080 } = {}) {
  const c = document.createElement('canvas')
  const pad = 64, W = width, inner = W - pad * 2
  const ctx = c.getContext('2d')
  // วัดความสูงก่อน แล้ววาดจริง (สองรอบ)
  const pass = draw => {
    let y = pad
    const font = (size, weight = 400) => { ctx.font = `${weight} ${size}px ${FONT}` }
    for (const ln of lines) {
      if (ln.k === 'shop') { font(30, 600); if (draw) { ctx.fillStyle = '#2F57D6'; ctx.fillText(ln.t, pad, y + 30) } y += 54 }
      else if (ln.k === 'title') { font(52, 800); for (const l of wrap(ctx, ln.t, inner)) { if (draw) { ctx.fillStyle = '#0F172A'; ctx.fillText(l, pad, y + 52) } y += 66 } }
      else if (ln.k === 'sub') { font(34); if (draw) { ctx.fillStyle = '#475569'; ctx.fillText(ln.t, pad, y + 34) } y += 56 }
      else if (ln.k === 'big') {
        y += 16
        if (draw) {
          const g = ctx.createLinearGradient(pad, y, W - pad, y + 220); g.addColorStop(0, '#2F57D6'); g.addColorStop(1, '#0E7368')
          ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(pad, y, inner, 220, 36) : ctx.rect(pad, y, inner, 220); ctx.fill()
          ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; font(34); ctx.fillText(ln.t, W / 2, y + 66); font(96, 800); ctx.fillText(ln.v, W / 2, y + 176); ctx.textAlign = 'left'
        }
        y += 252
      } else if (ln.k === 'row') {
        font(36, ln.s === 'cur' || ln.s === 'strong' ? 800 : 400)
        if (draw) {
          if (ln.s === 'cur') { ctx.fillStyle = '#EEF2FF'; ctx.fillRect(pad - 16, y, inner + 32, 72) }
          ctx.fillStyle = ln.s === 'cur' ? '#2F57D6' : '#475569'; ctx.fillText(ln.t, pad, y + 48)
          ctx.textAlign = 'right'; ctx.fillStyle = ln.s === 'good' ? '#046C4E' : ln.s === 'strong' || ln.s === 'cur' ? '#2F57D6' : '#0F172A'
          font(ln.s === 'strong' ? 44 : 38, 800); ctx.fillText(ln.v, W - pad, y + 50); ctx.textAlign = 'left'
          ctx.fillStyle = '#E2E8F0'; ctx.fillRect(pad, y + 71, inner, 2)
        }
        y += 74
      } else if (ln.k === 'gift') {
        font(34); const ls = wrap(ctx, ln.t, inner - 48)
        if (draw) { ctx.fillStyle = '#FEF3C7'; ctx.fillRect(pad, y + 12, inner, ls.length * 48 + 36); ctx.fillStyle = '#78350F'; ls.forEach((l, i) => ctx.fillText(l, pad + 24, y + 60 + i * 48)) }
        y += ls.length * 48 + 64
      } else if (ln.k === 'head') { y += 20; font(32, 600); if (draw) { ctx.fillStyle = '#64748B'; ctx.fillText(ln.t, pad, y + 32) } y += 52 }
      else if (ln.k === 'note') { y += 16; font(28); for (const l of wrap(ctx, ln.t, inner)) { if (draw) { ctx.fillStyle = '#64748B'; ctx.fillText(l, pad, y + 28) } y += 40 } }
      else if (ln.k === 'foot') { y += 20; font(32, 600); if (draw) { ctx.fillStyle = '#0F172A'; ctx.fillText(ln.t, pad, y + 32) } y += 52 }
    }
    return y + pad
  }
  c.width = W; c.height = 10
  const H = pass(false)
  c.width = W; c.height = H
  ctx.fillStyle = '#F7F9FC'; ctx.fillRect(0, 0, W, H)
  pass(true)
  return c
}

// แชร์รูป (มือถือ) หรือดาวน์โหลด (คอม) · คืน 'shared' | 'downloaded' | 'cancel'
export async function shareCardImage(card, footer = {}, fileName = 'lamom-ค่างวด.png') {
  try { await document.fonts?.ready } catch { /* ใช้ฟอนต์ที่มี */ }
  const canvas = drawCardImage(imageLines(card, footer))
  const blob = await new Promise(res => canvas.toBlob(res, 'image/png'))
  if (!blob) throw new Error('สร้างรูปไม่สำเร็จ')
  const file = new File([blob], fileName, { type: 'image/png' })
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: card.title || 'ค่างวด' }); return 'shared' } catch (e) { if (e?.name === 'AbortError') return 'cancel' }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob); a.download = fileName
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
  return 'downloaded'
}
