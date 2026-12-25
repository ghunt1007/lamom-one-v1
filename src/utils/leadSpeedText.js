// (v1.0.3146) ข้อความ "ใครติดต่อลีดใหม่เร็ว/ช้า" จากผล speedToLead (เรียงจากช้าสุดไปเร็วสุดอยู่แล้ว)
const TH_M = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.']
const monthLabel = ym => `${TH_M[Number(ym.slice(5, 7)) - 1] || ''} ${Number(ym.slice(0, 4)) + 543}`

export function leadSpeedText(rows = [], ym = '') {
  const list = (rows || []).filter(r => r && r.total > 0)
  if (!list.length) return `⏱ ${monthLabel(ym)} ยังไม่มีลีดใหม่ที่วัดความเร็วได้ — ระบบนับเวลาจากตอนเพิ่มลูกค้าถึงครั้งแรกที่กด 📞 โทร/บันทึกการติดต่อ`
  const real = list.filter(r => r.name !== '(ยังไม่มีผู้ดูแล)')
  const lines = [`⏱ ติดต่อลีดใหม่ภายใน 24 ชม. — ${monthLabel(ym)} (เรียงจากช้าสุด)`]
  list.forEach(r => lines.push(`• ${r.name} — ทันใน 24 ชม. ${r.fast}/${r.total} (${r.rate}%)${r.slow ? ` · ช้า ${r.slow}` : ''}${r.none ? ` · ยังไม่ติดต่อ ${r.none}` : ''}`))
  if (real.length >= 2) {
    const best = [...real].sort((a, b) => b.rate - a.rate || a.none - b.none)[0], worst = real[0]
    if (best.name !== worst.name && best.rate !== worst.rate) lines.push(`🏆 เร็วสุด ${best.name} (${best.rate}%) · ⚠️ ช้าสุด ${worst.name} (${worst.rate}%)`)
  }
  const none = list.reduce((s, r) => s + r.none, 0)
  if (none) lines.push(`💡 ยังมีลีด ${none} คนที่ไม่เคยติดต่อเลย — ถาม "ลีดที่ยังไม่มีใครโทร" เพื่อดูรายชื่อ`)
  return lines.join('\n')
}
