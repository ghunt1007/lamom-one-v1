// (v1.0.2983) ไฟแนนซ์อนุมัติแบบมีเงื่อนไข + เรื่องคนค้ำ: ใครติดอะไร · ใครมีคนค้ำแล้ว · คนค้ำของลูกค้าคนนี้คือใคร ขาดเอกสารอะไร · ฟังก์ชันล้วน
const MAX = 12
const NAME = '(?:คุณ|พี่|น้อง|ลูกค้า)?([ก-๙A-Za-z]{2,20}(?: [ก-๙]{2,25})?)'
const NOT = /^(?:ใคร|ลูกค้า|คนไหน|แบงก์|ธนาคาร|ไฟแนนซ์|ต้อง|ไม่|มี|ประกัน|คน|ผู้|รถ|เอกสาร|ใช้|หา|ขอ|ถ้า|กรณี|บริษัท)|ต้อง|ไหม|อะไร|กี่/
/** → { kind:'condfin', m:'cond'|'guar'|'has'|'who', name? } หรือ null */
export function condFinAsk(q = '') {
  const raw = String(q).replace(/\s+/g, ' ').replace(/[?？!]+$/, '').replace(/(?:\s*(?:ครับ|คับ|ค่ะ|คะ|บ้าง|หน่อย))+$/, '').trim(), s = raw.replace(/\s+/g, '')
  if (!s || s.length > 45) return null
  const K = '(?:คน|ผู้)ค้ำ(?:ประกัน)?'
  if (new RegExp(`^(?:มี)?(?:ใคร|ลูกค้า(?:คนไหน|ที่)?|คนไหน|เคสไหน)(?:ที่)?(?:มี|ได้|ส่ง|หา)(?:เอกสาร)?${K}(?:ได้|มา)?แล้ว$`).test(s)) return { kind: 'condfin', m: 'has' }
  if (new RegExp(`^(?:มี)?(?:ใคร|ลูกค้า(?:คนไหน|ที่)?|คนไหน|เคสไหน)(?:ที่)?(?:ยัง)?(?:ต้อง|ขาด|รอ|ติด|ไม่มี)(?:มี|หา|ใช้|ใส่|เพิ่ม|เรื่อง)*${K}(?:เพิ่ม)?(?:มีใคร)?$|^(?:แบงก์|แบงค์|ธนาคาร|ไฟแนนซ์)(?:ให้|ขอ)(?:หา|เพิ่ม|มี|ใส่)*${K}(?:เพิ่ม)?(?:มี)?(?:ใคร|กี่คน|กี่ราย)$`).test(s)) return { kind: 'condfin', m: 'guar' }
  if (/^(?:มี)?(?:ใคร|ลูกค้า(?:คนไหน|ที่)?|คนไหน|เคสไหน)(?:ที่)?(?:ไฟแนนซ์|แบงก์|ธนาคาร)?(?:ติด|ผ่าน|อนุมัติ)(?:แบบ)?(?:มี|ติด)?เงื่อนไข(?:ของ)?(?:ไฟแนนซ์|แบงก์|ธนาคาร)?$|^(?:ไฟแนนซ์|แบงก์|ธนาคาร)(?:อนุมัติ|ผ่าน)?(?:แบบ)?(?:มี|ติด)เงื่อนไข(?:มี)?(?:ใคร|กี่คน|กี่ราย)$|^(?:ไฟแนนซ์|แบงก์|แบงค์|ธนาคาร)ขอ(?:เอกสาร|อะไร)เพิ่ม(?:มี)?(?:จาก)?(?:ใคร|กี่คน|กี่ราย)$/.test(s)) return { kind: 'condfin', m: 'cond' }
  const m = raw.match(new RegExp(`^${K}\\s*(?:ของ)?\\s*${NAME}\\s*(?:ชื่อ\\s*อะไร|คือ\\s*ใคร|เป็น\\s*ใคร|ใคร|ขาด\\s*(?:เอกสาร)?\\s*อะไร|ส่งเอกสาร(?:ครบ|มา)?(?:หรือ)?ยัง|(?:เอกสาร)?ครบ(?:หรือ)?ยัง)$`))
    || raw.match(new RegExp(`^${NAME}\\s*(?:มี|หา|ใช้)\\s*(?:ใคร(?:เป็น)?\\s*)?${K}\\s*(?:ได้)?\\s*(?:หรือ|รึ)?\\s*(?:ยัง|แล้วยัง|คือใคร|ชื่ออะไร|ใคร)$`)) || raw.match(new RegExp(`^(?:ใคร)(?:เป็น)?\\s*${K}\\s*(?:ให้|ของ)?\\s*${NAME}$`))
  const name = m?.[1]?.replace(/(?:ชื่อ|คือ|ขาด|ส่ง|มี|หา)$/, '').trim()
  return name && name.length >= 2 && !NOT.test(name) ? { kind: 'condfin', m: 'who', name } : null
}

const OPEN = ['draft', 'submitted', 'pending']
const GUAR = /(?:คน|ผู้)\s*ค้ำ|กู้\s*ร่วม/
/** เงื่อนไขล่าสุดในหมายเหตุใบยื่น ('' = ไม่มี) */
export function condText(a) {
  const line = String(a?.note || '').split('\n').filter(x => /เงื่อนไข(?:ไฟแนนซ์)?\s*[:：]/.test(x)).pop()
  return line ? line.replace(/^.*?เงื่อนไข(?:ไฟแนนซ์)?\s*[:：]\s*/, '').replace(/\s*\(AI อ่านเอกสาร[^)]*\)\s*$/, '').trim() : ''
}
// เอกสารชุดพื้นฐานของผู้ค้ำ (ธนาคารอาจขอเพิ่ม)
const NEED = [['บัตรประชาชน', /บัตร\s*(?:ประจำตัว)?\s*ประชาชน/], ['ทะเบียนบ้าน', /ทะเบียนบ้าน/], ['เอกสารรายได้', /สลิปเงินเดือน|รับรองเงินเดือน|หนังสือรับรอง|statement|สเตท|เดินบัญชี|50\s*ทวิ|รายได้/i]]
/** คนที่ส่งเอกสารในแฟ้มลูกค้าคนนี้แต่ไม่ใช่ตัวลูกค้า → [{ name, have, miss }] */
export function guarDocs(custId, docs = [], extra = null) {
  const by = new Map()
  const put = (name, txt) => { const k = String(name).replace(/\s+/g, ''); const r = by.get(k) || { name, txt: '' }; r.txt += ` ${txt}`; by.set(k, r) }
  for (const d of docs || []) if (d && !d.deleted && d.status === 'saved' && d.category === 'customer_doc' && d.savedTo?.customerId === custId && d.savedTo?.other) put(d.savedTo.other, `${d.title || ''} ${(d.savedTo.docTypes || []).join(' ')}`)
  if (extra?.name) put(extra.name, `${extra.title || ''} ${(extra.docTypes || []).join(' ')}`)
  return [...by.values()].map(r => ({ name: r.name, have: NEED.filter(([, rx]) => rx.test(r.txt)).map(x => x[0]), miss: NEED.filter(([, rx]) => !rx.test(r.txt)).map(x => x[0]) }))
}
const docsLine = g => `👥 ${g.name}: ${g.have.length ? `ได้ ${g.have.join(', ')}` : 'มีเอกสารในแฟ้ม'}${g.miss.length ? ` · ขาด ${g.miss.join(', ')}` : ' · ครบชุดพื้นฐาน ✅'}`
/** บันทึกเอกสารผู้ค้ำเสร็จ → บอกว่าคนนี้ขาดอะไร และแบงก์ที่รอคนค้ำอยู่ ('' = ไม่มีอะไรจะบอก) */
export function guarSavedLine(custId, other, r, docs = [], apps = []) {
  if (!other || r?.category !== 'customer_doc') return ''
  const g = guarDocs(custId, docs, { name: other, title: r.title, docTypes: r.customer?.docTypes }).find(x => x.name.replace(/\s+/g, '') === other.replace(/\s+/g, ''))
  if (!g || !g.have.length) return ''
  const a = (apps || []).find(x => x && !x.deleted && x.customerId === custId && OPEN.includes(x.status) && GUAR.test(condText(x)))
  return `📋 ถ้าใช้เป็นผู้ค้ำ: ${g.miss.length ? `ยังขาด ${g.miss.join(' · ')}` : 'ครบชุดพื้นฐานแล้ว'}${a ? `\n🏦 ${a.bank || 'ไฟแนนซ์'} ขอผู้ค้ำอยู่${g.miss.length ? '' : ' — ส่งต่อให้ไฟแนนซ์ได้เลย'}` : ''}`
}

const nameOf = c => [c?.firstName, c?.lastName].filter(Boolean).join(' ').trim() || 'ลูกค้า'
const at = x => String(x?.time || x?.createdAt || '')
const noteGuar = (custId, notes) => (notes || []).filter(x => x && !x.deleted && x.customerId === custId && GUAR.test(String(x.text || '')) && !/^👥/.test(String(x.text))).sort((x, y) => at(y).localeCompare(at(x)))[0]
const cut = t => { const s = String(t).replace(/\s+/g, ' ').trim(); return s.length > 110 ? s.slice(0, 110) + '…' : s }
export function condFinAnswer({ m = 'cond', name = '' } = {}, { apps = [], docs = [], notes = [], customers = [] } = {}) {
  const live = (customers || []).filter(c => c && !c.deleted)
  if (m === 'who') {
    const k = name.replace(/\s+/g, '').toLowerCase(), hit = live.filter(c => [c.firstName, c.nickname, `${c.firstName || ''}${c.lastName || ''}`].some(x => String(x || '').replace(/\s+/g, '').toLowerCase() === k))
    if (!hit.length) return { n: 0, text: `🔍 ไม่พบลูกค้า "${name}" (ค้นเฉพาะลูกค้าที่คุณดูแล)` }
    const out = hit.slice(0, 5).map(c => {
      const g = guarDocs(c.id, docs), nt = noteGuar(c.id, notes), a = (apps || []).find(x => x && !x.deleted && x.customerId === c.id && OPEN.includes(x.status) && condText(x))
      const f = String(c.firstName || name).trim()
      return [`🤝 คนค้ำของ ${nameOf(c)}`, ...g.map(docsLine), nt ? `📝 ${cut(nt.text)}` : '', a ? `🏦 ${a.bank || 'ไฟแนนซ์'} ขอ: ${cut(condText(a))}` : '', !g.length && !nt ? `ยังไม่มีในระบบ — จดได้ พิมพ์: จด ${f} คนค้ำชื่อ… หรือโยนรูปบัตรคนค้ำแล้วเลือกแฟ้ม ${f}` : ''].filter(Boolean).join('\n')
    })
    return { n: hit.length, text: out.join('\n\n') }
  }
  if (m === 'has') {
    const rows = live.map(c => ({ c, g: guarDocs(c.id, docs), nt: noteGuar(c.id, notes) })).filter(x => x.g.length || (x.nt && !/(?:ไม่มี|ต้องหา|หา|ขาด|ขอ)\s*(?:เพิ่ม\s*)?(?:คน|ผู้)\s*ค้ำ/.test(x.nt.text)))
    if (!rows.length) return { n: 0, text: '🤝 ยังไม่มีลูกค้าที่บันทึกเรื่องคนค้ำไว้\n📥 โยนรูปบัตรคนค้ำแล้วเลือกแฟ้มลูกค้า ระบบเก็บให้เอง' }
    return { n: rows.length, text: [`🤝 ลูกค้าที่มีเอกสารหรือโน้ตเรื่องคนค้ำ ${rows.length} คน`, ...rows.slice(0, MAX).map(({ c, g, nt }) => `• ${nameOf(c)}${g.length ? ` · ${g.map(docsLine).join(' / ')}` : ` · 📝 ${cut(nt.text)}`}`), ...(rows.length > MAX ? [`…และอีก ${rows.length - MAX} คน`] : []), ...(rows.some(x => x.g.length) ? ['ℹ️ 👥 = คนที่ส่งเอกสารแทน อาจเป็นคู่สมรสหรือผู้กู้ร่วมก็ได้'] : [])].join('\n') }
  }
  const rows = (apps || []).filter(a => a && !a.deleted && OPEN.includes(a.status)).map(a => ({ a, t: condText(a) })).filter(x => x.t && (m !== 'guar' || GUAR.test(x.t)))
  if (!rows.length) return { n: 0, text: m === 'guar' ? '🤝 ตอนนี้ไม่มีเคสที่ไฟแนนซ์ขอคนค้ำค้างอยู่\n(นับจากใบยื่นที่มีเงื่อนไขไฟแนนซ์ — ถ่ายผลจากไฟแนนซ์ส่งมา AI ใส่ให้เอง)' : '🏦 ตอนนี้ไม่มีใบยื่นที่ติดเงื่อนไขไฟแนนซ์\n(ถ่ายผลจากไฟแนนซ์ส่งมา AI ใส่เงื่อนไขให้เอง)' }
  return { n: rows.length, text: [m === 'guar' ? `🤝 ไฟแนนซ์ขอคนค้ำ ${rows.length} ราย` : `📝 ไฟแนนซ์มีเงื่อนไขค้าง ${rows.length} ราย`, ...rows.slice(0, MAX).flatMap(({ a, t }) => { const g = GUAR.test(t) && a.customerId ? guarDocs(a.customerId, docs) : []; return [`• ${a.custName || 'ลูกค้า'}${a.bank ? ` · ${a.bank}` : ''} · ${cut(t)}`, ...g.map(x => `   ${docsLine(x)}`)] }), ...(rows.length > MAX ? [`…และอีก ${rows.length - MAX} ราย`] : []), '📥 ลูกค้าส่งเอกสารมาแล้วโยนรูปให้ AI เก็บเข้าแฟ้มได้เลย'].join('\n') }
}
