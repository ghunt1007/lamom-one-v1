// (v1.0.2925) ถามหากลุ่มลูกค้า: "โปรใหม่โทรหาใครดี" · "ลูกค้าข้าราชการมีใครบ้าง" · "ลูกค้าอยู่บางบัวทอง" · ใช้ร่วม LAMI + LINE (ฟังก์ชันล้วน)
import { campaignLeads } from './campaignLeads.js'
import { occupationFromText } from './finDocList.js'
import { normalizeProgram } from './salesPrograms.js'
import { modelMatches } from './salesAi.js'
import { VEHICLES } from '../data/vehicleList.js'

const ASK = '\\s*(?:มี)?\\s*(?:ใครบ้าง|กี่คน|คนไหนบ้าง|บ้าง)?\\s*[?？]*$'
const PROMO = /^(?:ลูกค้า(?:ที่|คนไหน)?|ใคร)(?:ที่)?(?:ควร|น่าจะ|ต้อง)(?:ได้|รู้|แจ้ง|บอก|โทรบอก|ได้รู้)*(?:เรื่อง)?โปร(?:ใหม่|นี้)?(?:บ้าง)?$|^(?:โปร|แคมเปญ)(?:ใหม่|นี้|เดือนนี้)?(?:ควร|ต้อง|น่าจะ)?(?:โทรหา|บอก|แจ้ง|ช่วย|โทรบอก|เหมาะกับ)(?:ใคร|ลูกค้าคนไหน)(?:ได้|ดี|บ้าง)*$|^(?:โปร|แคมเปญ)(?:ใหม่|นี้)?(?:มี)?ลูกค้าคนไหน(?:สนใจ|ได้ใช้|เข้าเงื่อนไข)(?:บ้าง)?$/
const OCC = new RegExp(`^(?:มี)?\\s*ลูกค้า\\s*(?:ที่)?\\s*(?:เป็น|ทำ|อาชีพ|กลุ่ม)*\\s*(ข้าราชการ|ราชการ|รัฐวิสาหกิจ|ครู|หมอ|พยาบาล|ตำรวจ|ทหาร|พนักงานบริษัท|พนักงานประจำ|มนุษย์เงินเดือน|เจ้าของกิจการ|ธุรกิจส่วนตัว|ค้าขาย|ฟรีแลนซ์|อาชีพอิสระ|เกษตรกร)${ASK}`)
const AREA = new RegExp(`^(?:มี)?\\s*ลูกค้า\\s*(?:ที่)?\\s*(?:บ้าน)?\\s*(?:อยู่|แถว|ย่าน|ในเขต)\\s*(?:แถว|ที่|ใน|จังหวัด|อำเภอ|เขต)?\\s*([ก-๙]{3,20}?)${ASK}`)
const STAGE = /^(?:ตอนนี้)?ลูกค้า(?:ทั้งหมด|ของฉัน|ของเรา|ผม|ฉัน)?(?:ตอนนี้)?(?:อยู่|แต่ละ|แยกตาม|ค้าง|ติด)+(?:ใน|ที่|ตาม)?(?:ขั้น(?:ตอน)?|สถานะ|สเตจ)(?:ไหน|อะไร|ละ)?(?:มี)?(?:กี่คน|เท่าไหร่|บ้าง)*$|^(?:แต่ละขั้น|ขั้นละ|แต่ละสถานะ)มี(?:ลูกค้า)?กี่คน$/
const STEPS = [['lead', '🧲 ลีดใหม่'], ['pp', '📇 กำลังคุย'], ['booking', '📝 จองแล้ว'], ['delivered', '✅ ส่งมอบแล้ว']]
const NOT_AREA = /^(?:ไหน|ขั้น|สถานะ|ระหว่าง|กับ|ใคร|นี้|ตอนนี้|เซลส์|ไกล|ใกล้|ดูแล|คิว|รายการ|ระบบ|โชว์รูม|ร้าน)/

/** → { kind:'custgroup', by:'promo'|'occ'|'area'|'stage'|'line'|'areatop'|'agetop', v } หรือ null */
export function custGroupAsk(q = '') {
  const s = String(q).trim().replace(/(?:\s*(?:ครับ|คับ|ค่ะ|คะ))+$/, '')
  if (s.length < 6 || s.length > 60) return null
  if (STAGE.test(s.replace(/\s+/g, ''))) return { kind: 'custgroup', by: 'stage' }
  if (PROMO.test(s.replace(/\s+/g, ''))) return { kind: 'custgroup', by: 'promo' }
  if (/^(?:ลูกค้า)?\s*(?:กลุ่ม)?\s*อาชีพ\s*(?:ไหน|อะไร)\s*(?:ที่)?\s*(?:ซื้อ|จอง|ออก)\s*(?:รถ)?\s*(?:เยอะ|มาก|บ่อย)/.test(s)) return { kind: 'custgroup', by: 'occtop' } // (v1.0.3272)
  // (v1.0.3275) ผูก LINE แล้ว/ยัง · อยู่ที่ไหนเยอะ · อายุเท่าไหร่ซื้อเยอะ
  const t = s.replace(/\s+/g, '').replace(/ไลน์/g, 'LINE').replace(/line/gi, 'LINE')
  if (/^(?:มี)?(?:ลูกค้า|ใคร|คนไหน)(?:ที่|คนไหน)?(?:ยัง)?(?:ไม่|ไม่ได้)?(?:มี|ใช้|ผูก|ต่อ|เชื่อม)(?:กับ)?LINE(?:แล้ว|กับร้าน|ไว้|เลย)*(?:มี)?(?:ใครบ้าง|กี่คน|บ้าง)?[?？]?$/.test(t)) return { kind: 'custgroup', by: 'line', no: /ไม่/.test(t) }
  if (/^(?:มี)?ลูกค้า(?:ที่)?(?:บ้าน)?(?:อยู่)?(?:ไกล|ต่างจังหวัด)(?:มี)?(?:กี่คน|ใครบ้าง|บ้าง)?[?？]?$/.test(t)) return { kind: 'custgroup', by: 'areatop' } // (v1.0.3286)
  if (/^ลูกค้า(?:ส่วนใหญ่|ที่ซื้อ|ของเรา)*(?:อยู่|มาจาก|บ้านอยู่)(?:ที่|แถว)?(?:จังหวัด|อำเภอ|เขต|แถว|ย่าน|โซน|พื้นที่)?(?:ไหน)(?:เยอะ|มาก|บ้าง|บ่อย)?(?:ที่?สุด|สุด)?[?？]?$/.test(t)) return { kind: 'custgroup', by: 'areatop' }
  if (/^ลูกค้า(?:ส่วนใหญ่|ที่ซื้อ|ของเรา|ช่วง)*อายุ(?:ประมาณ|ช่วง|ราว)?(?:เท่าไ(?:หร่|ร)|ไหน|กี่ปี)(?:ที่)?(?:ซื้อ|จอง|ออก)?(?:รถ)?(?:เยอะ|มาก|บ่อย)?(?:ที่?สุด|สุด)?[?？]?$/.test(t)) return { kind: 'custgroup', by: 'agetop' }
  const o = s.match(OCC)
  if (o) return { kind: 'custgroup', by: 'occ', v: o[1] }
  const a = s.match(AREA)
  return a && !NOT_AREA.test(a[1]) ? { kind: 'custgroup', by: 'area', v: a[1] } : null
}

// อำเภอ/เขต + จังหวัดจากที่อยู่ในแฟ้ม (อ่านไม่ออก = '' ไม่เดา)
export function areaOf(c = {}) {
  const a = String(c.address || ''), d = a.match(/(?:อำเภอ|เขต|อ\.)\s*([ก-๙]{2,25})/)?.[1] || '', p = (String(c.province || '').trim() || a.match(/(?:จังหวัด|จ\.)\s*([ก-๙]{2,25})/)?.[1] || (/กรุงเทพ|กทม/.test(a) ? 'กรุงเทพมหานคร' : '')).replace(/^(?:จังหวัด|จ\.)\s*/, '')
  return [d, p].filter(Boolean).join(' ')
}
export function ageBand(birth, today) {
  const m = String(birth || '').match(/^(\d{4})-(\d{2})-(\d{2})/), t = String(today || '').slice(0, 10)
  if (!m || !t) return ''
  const y = Number(m[1]) > 2400 ? Number(m[1]) - 543 : Number(m[1]), age = Number(t.slice(0, 4)) - y - (t.slice(5) < `${m[2]}-${m[3]}` ? 1 : 0)
  return age < 18 || age > 100 ? '' : age < 25 ? 'อายุ 18–24 ปี' : age >= 65 ? 'อายุ 65 ปีขึ้นไป' : (lo => `อายุ ${lo}–${lo + 9} ปี`)(Math.floor((age - 25) / 10) * 10 + 25)
}
const nm = c => [c.firstName, c.lastName].filter(Boolean).join(' ') || 'ไม่มีชื่อ'
const MAX = 10
/** customers = เฉพาะที่ผู้ถามเห็นได้ */
export function custGroupAnswer(customers = [], spec = {}, { programs = [], today = '' } = {}) {
  const live = customers.filter(c => c && !c.deleted)
  const more = n => n > MAX ? [`… อีก ${n - MAX} คน`] : []
  if (spec.by === 'promo') {
    const memo = new Map(), brandOf = m => { if (!memo.has(m)) memo.set(m, modelMatches(m, VEHICLES, 1)[0]?.brand || '?'); return memo.get(m) }
    const rows = campaignLeads(programs.filter(p => p && !p.deleted).map(p => ({ ...normalizeProgram(p), id: p.id })), live, { today, brandOf })
    if (!rows.length) return { n: 0, text: '🎁 ตอนนี้ไม่มีลูกค้าที่ต้องรีบบอกโปร (นับคนที่สนใจรุ่นซึ่งโปรเพิ่งเริ่มใน 3 วัน หรือจะหมดใน 7 วัน และวันนี้ยังไม่ได้คุย)' }
    const why = r => r.reason === 'ending' ? (r.left === 0 ? 'โปรหมดวันนี้' : `โปรหมดใน ${r.left} วัน`) : r.reason === 'lost' ? `เคยติด${r.lostWhy} ตอนนี้มีโปรใหม่` : 'โปรใหม่'
    return { n: rows.length, text: [`🎁 ลูกค้าที่ควรโทรบอกโปร ${rows.length} คน`, ...rows.slice(0, MAX).map(r => `• ${r.name} · 🚗 ${r.model} · ${why(r)}${r.c.phone ? ` · 📞 ${r.c.phone}` : ''}`), ...more(rows.length), '💡 โทรแล้วพิมพ์ "โทรแล้ว ชื่อ ผลที่คุย"'].join('\n') }
  }
  if (spec.by === 'stage') {
    const open = live.filter(c => !c.isLost), of = k => open.filter(c => (c.stage === 'booked' ? 'booking' : c.stage || 'lead') === k)
    const row = ([k, l]) => { const r = of(k), hot = r.filter(c => c.temperature === 'hot').length; return `${l} ${r.length} คน${hot && (k === 'lead' || k === 'pp') ? ` (🔥 HOT ${hot})` : ''}` }
    const lost = live.length - open.length
    return { n: live.length, text: [`👥 ลูกค้าทั้งหมด ${live.length} คน`, ...STEPS.map(row), ...(lost ? [`✖️ เสียดีล ${lost} คน`] : []), '💡 พิมพ์ "ใครควรโทรวันนี้" ดูคนที่ควรตามก่อน'].join('\n') }
  }
  if (spec.by === 'occtop') {
    const buy = live.filter(c => !c.isLost && ['booked', 'booking', 'delivered'].includes(c.stage)), filled = buy.filter(c => String(c.occupation || '').trim()), by = new Map()
    filled.forEach(c => { const k = String(c.occupation).trim(); by.set(k, (by.get(k) || 0) + 1) })
    if (!filled.length) return { n: 0, text: `👥 ลูกค้าที่จองหรือซื้อ ${buy.length} คน ยังไม่มีใครใส่อาชีพไว้\n💡 ใส่อาชีพในแฟ้มลูกค้า แล้วระบบจะบอกได้ว่ากลุ่มไหนซื้อเยอะ` }
    return { n: filled.length, text: [`👥 อาชีพของลูกค้าที่จองหรือซื้อรถ ${filled.length} คน`, ...[...by].sort((a, b) => b[1] - a[1]).slice(0, MAX).map(([k, n], i) => `${i + 1}. ${k} ${n} คน (${Math.round(n / filled.length * 100)}%)`), ...(buy.length > filled.length ? [`ℹ️ อีก ${buy.length - filled.length} คนยังไม่ได้ใส่อาชีพ`] : [])].join('\n') }
  }
  if (spec.by === 'line') {
    const open = live.filter(c => !c.isLost), on = open.filter(c => c.lineUserId), l = spec.no ? open.filter(c => !c.lineUserId) : on
    const sort = c => ({ booking: 0, booked: 0, pp: 1 }[c.stage] ?? 2) * 10 + ({ hot: 0, warm: 1 }[c.temperature] ?? 2)
    l.sort((a, b) => sort(a) - sort(b))
    return { n: l.length, text: [`💚 ลูกค้าที่ผูก LINE กับร้านแล้ว ${on.length} จาก ${open.length} คน`, ...(spec.no && l.length ? ['ยังไม่ผูก (จองอยู่/กำลังคุยขึ้นก่อน)'] : []),
      ...l.slice(0, MAX).map(c => `• ${nm(c)}${c.interestedModel ? ` · 🚗 ${c.interestedModel}` : ''}${c.phone ? ` · 📞 ${c.phone}` : ''}`), ...more(l.length),
      ...(on.length < open.length ? ['💡 ชวนผูกได้ในหน้าใบจอง กด "🔗 ยังไม่ผูก LINE" ผูกแล้วระบบแจ้งสถานะรถและเตือนนัดให้เอง'] : [])].join('\n') }
  }
  if (spec.by === 'areatop' || spec.by === 'agetop') {
    const buy = live.filter(c => !c.isLost && ['booked', 'booking', 'delivered'].includes(c.stage)), age = spec.by === 'agetop'
    const of = c => age ? ageBand(c.birthDate, today) : areaOf(c), rows = buy.map(of).filter(Boolean), by = new Map()
    rows.forEach(k => by.set(k, (by.get(k) || 0) + 1))
    const what = age ? 'วันเกิด' : 'ที่อยู่', head = age ? '🎂 อายุของลูกค้าที่จองหรือซื้อรถ' : '📍 ลูกค้าที่จองหรือซื้อรถมาจาก'
    if (!rows.length) return { n: 0, text: `👥 ลูกค้าที่จองหรือซื้อ ${buy.length} คน ยังไม่มีใครมี${what}ในแฟ้ม\n💡 ถ่ายบัตรประชาชนตอนจอง ระบบกรอกให้เอง` }
    return { n: rows.length, text: [`${head} (${rows.length} คน)`, ...[...by].sort((a, b) => b[1] - a[1]).slice(0, MAX).map(([k, n], i) => `${i + 1}. ${k} ${n} คน (${Math.round(n / rows.length * 100)}%)`),
      ...(rows.length < buy.length ? [`ℹ️ อีก ${buy.length - rows.length} คนยังไม่มี${what}ในแฟ้ม`] : [])].join('\n') }
  }
  const occ = spec.by === 'occ' ? occupationFromText(spec.v) : ''
  const hit = live.filter(c => spec.by === 'occ' ? (String(c.occupation || '').includes(spec.v) || (occ && c.occupation === occ)) : String(c.address || '').replace(/\s+/g, '').includes(spec.v))
  const label = spec.by === 'occ' ? `อาชีพ ${occ || spec.v}` : `ที่อยู่ ${spec.v}`, none = live.filter(c => !String((spec.by === 'occ' ? c.occupation : c.address) || '').trim()).length
  const tail = none ? [`ℹ️ อีก ${none} คนยังไม่ได้ใส่${spec.by === 'occ' ? 'อาชีพ' : 'ที่อยู่'} — โยนรูป${spec.by === 'occ' ? 'สลิปเงินเดือน' : 'บัตรประชาชน'}ให้ AI ระบบเติมให้เอง`] : []
  if (!hit.length) return { n: 0, text: [`👥 ยังไม่มีลูกค้า${label}`, ...tail].join('\n') }
  const rank = c => (c.isLost ? 9 : 0) + ({ hot: 0, warm: 1 }[c.temperature] ?? 2)
  hit.sort((a, b) => rank(a) - rank(b))
  return { n: hit.length, text: [`👥 ลูกค้า${label} ${hit.length} คน`, ...hit.slice(0, MAX).map(c => `• ${nm(c)}${c.temperature ? ` · ${c.temperature.toUpperCase()}` : ''}${c.interestedModel ? ` · 🚗 ${c.interestedModel}` : ''}${c.isLost ? ' · เสียดีลแล้ว' : ''}${c.phone ? ` · 📞 ${c.phone}` : ''}`), ...more(hit.length), ...tail].join('\n') }
}
