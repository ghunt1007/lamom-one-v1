// "วางข้อความแชท ให้ช่วยกรอก" — เซลส์ก๊อปข้อความลูกค้าจาก Facebook/LINE/TikTok มาวาง ระบบดึงเบอร์/LINE/รุ่น/ที่มาให้เอง
// ส่วนนี้ทำในเครื่องล้วน (ไม่ส่งข้อมูลออก) — ชื่อลูกค้าให้ AI ช่วยเดาได้ โดยปิดเบอร์โทรก่อนส่ง (maskContacts)
const PHONE_RE = /(?:\+?66[\s-]?|0)\d(?:[\s-]?\d){7,8}/g

export function maskContacts(text) {
  return String(text || '').replace(PHONE_RE, '[เบอร์]').replace(/@[\w.\-]{3,}/g, '[LINE]')
}

/** "เพื่อนวิภาชื่อก้อง" → { name: 'ก้อง', via: 'เพื่อนวิภา' } | null */
export function kinName(t = '') {
  const m = String(t).trim().match(/^((?:เพื่อน|พี่(?:สาว|ชาย)?|น้อง(?:สาว|ชาย)?|แฟน|ญาติ|ลูก(?:สาว|ชาย)?|พ่อ|แม่|สามี|ภรรยา)\s*(?:ของ)?\s*(?:คุณ)?\s*[ก-๙]{2,20}?)\s*ชื่อ\s*(?:คุณ)?\s*([ก-๙A-Za-z][ก-๙A-Za-z. ]*)$/)
  if (m) return { name: m[2].trim(), via: m[1].trim() }
  // (v1.0.2962) "มาลีแนะนำเพื่อนชื่อ สมใจ" / "สมใจ เพื่อนมาลี" → ชื่อสมใจ คนแนะนำคือมาลี
  const by = String(t).trim().match(/^(?:คุณ\s*)?([ก-๙]{2,20}?)\s*แนะนำ\s*(?:(?:เพื่อน|ญาติ|แฟน|พี่(?:สาว|ชาย)?|น้อง(?:สาว|ชาย)?|ลูกค้า|คน)\s*)?(?:มา|ให้)?\s*(?:ชื่อ|คือ)?\s*(?:คุณ\s*)?([ก-๙]{2,20}(?:\s+[ก-๙]{2,30})?)$/)
  if (by && !/^(?:ลูกค้า|เพื่อน|ลูกค้าเก่า)$/.test(by[1])) return { name: by[2].trim(), via: by[1].trim() }
  const of = String(t).trim().match(/^([ก-๙]{2,20}(?:\s+[ก-๙]{2,30})?)\s+((?:เพื่อน|ญาติ)\s*(?:ของ)?\s*(?:คุณ)?\s*[ก-๙]{2,20})$/)
  return of ? { name: of[1].trim(), via: of[2].trim() } : null
}

export function parseLeadText(text, models = []) {
  const t = String(text || '')
  const out = { contact: '', model: '', source: '', hot: false, name: '' }
  const ph = t.match(PHONE_RE)
  if (ph) {
    let d = ph[0].replace(/\D/g, '')
    if (d.startsWith('66') && d.length === 11) d = '0' + d.slice(2)
    out.contact = d
  } else {
    const line = t.match(/(@[\w.\-]{3,})/) || t.match(/(?:ไลน์|line\s*id|line)\s*[:：]?\s*([a-z0-9][\w.\-]{2,})/i)
    if (line) out.contact = line[1]
  }
  // ชื่อที่บอกชัดๆ ("คุณสมชาย 08x..." / "ชื่อ วิภา ค่ะ") — ต้องมีช่องว่าง/ตัวเลข/คำลงท้ายตามหลัง กันกินคำอื่นติดมา
  const nm = t.match(/(?:คุณ|ชื่อ)\s*([ก-๙a-zA-Z]{2,20}?)(?=\s|\d|$|[,.!?]|ค่ะ|คะ|ครับ|นะ)/)
  if (nm && !/^(ลูกค้า|ครับ|ค่ะ)$/.test(nm[1])) out.name = nm[1]
  const low = t.toLowerCase()
  // (v1.0.1872) ชื่อรุ่นต้องอยู่เป็นคำ (กัน "7" ของ Jaecoo ไปจับใน "S07") · ไม่ต้องพิมพ์ปี "S07 (2024)" ก็จับได้
  const esc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const inText = k => !!k && new RegExp(`(?:^|[^a-z0-9])${esc(k)}(?![a-z0-9])`).test(low)
  const keys = m => { const k = String(m || '').trim().toLowerCase(); const y = k.replace(/\s*\(\d{4}\)$/, ''); return y && y !== k ? [k, y] : [k] }
  // (v1.0.2776) ไม่บอกปี → ปีล่าสุด (เดิม "S07" ได้ "S07 (2024)" เพราะอยู่ก่อนในรายการ)
  const yr = m => Number(String(m).match(/\((\d{4})\)/)?.[1]) || 0
  const hit = [...models].map(m => [m, keys(m).find(inText)]).filter(([, k]) => k).sort((a, b) => b[1].length - a[1].length || yr(b[0]) - yr(a[0]))[0]?.[0]
  // พูด/พิมพ์แค่ชื่อรุ่นไม่มียี่ห้อ (เช่น "สนใจ S05") ก็ยังจับรุ่นเต็ม "DEEPAL S05" ได้
  const tail = m => String(m).trim().split(/\s+/).slice(1).join(' ').toLowerCase()
  const hit2 = hit || [...models].filter(m => tail(m).length >= 3).sort((a, b) => tail(b).length - tail(a).length || yr(b) - yr(a)).find(m => inText(tail(m)))
  if (hit2) out.model = hit2
  if (/facebook|เฟส|เฟซ|fb\b|เพจ/i.test(t)) out.source = 'facebook'
  else if (/tiktok|ติ[๊้]?กต[็๊่้]?อ[กค]/i.test(t)) out.source = 'tiktok'
  else if (/instagram|ไอจี|\big\b/i.test(t)) out.source = 'instagram'
  else if (/ไลน์|line/i.test(t)) out.source = 'line'
  else if (/แนะนำ|เพื่อนบอก|ญาติบอก/.test(t) || kinName(t.split(/\s*(?:\d|@)/)[0])) out.source = 'referral'
  out.hot = /อยากได้เลย|จองเลย|พร้อมซื้อ|ซื้อเลย|ด่วน|ภายในเดือนนี้|ดาวน์เท่าไ|ผ่อนเดือนละ|ขอใบเสนอราคา|ขอราคา/.test(t)
  return out
}

export function buildLeadNamePrompt(maskedText) {
  return `จากข้อความแชทของลูกค้าที่สนใจซื้อรถด้านล่าง ตอบเป็น JSON อย่างเดียว:
{"name": "ชื่อลูกค้า (ถ้าไม่มีให้เป็น \\"\\")", "model": "รุ่นรถที่สนใจ (ถ้าไม่มีให้เป็น \\"\\")", "summary": "ลูกค้าต้องการอะไร 1 ประโยคสั้นๆ"}
ห้ามเดาชื่อที่ไม่มีในข้อความ
ข้อความ:
${String(maskedText).slice(0, 1500)}`
}

export function parseLeadNameReply(text) {
  const raw = String(text || '').match(/\{[\s\S]*\}/)?.[0]
  if (!raw) return null
  try {
    const o = JSON.parse(raw)
    const s = v => (typeof v === 'string' ? v.trim().slice(0, 80) : '')
    return { name: s(o.name), model: s(o.model), summary: s(o.summary) }
  } catch { return null }
}

// (v1.0.1831) เซลส์เพิ่มลีดทาง LINE: "ลีดใหม่ สมชาย 0812345678 S07 hot" · "เพิ่มลีด คุณวิภา @vipa สนใจ S05 จากเฟส"
// ต้องมีเบอร์หรือ LINE ID (@…) · ชื่อ = ข้อความก่อนเบอร์ · ที่เหลือ = รุ่น/ที่มา/โน้ต (ใช้ parseLeadText)
export function parseLineLead(t = '', models = []) {
  // (v1.0.2050) "walk in วิภา 0812345678 สนใจ S07" / "ลูกค้าโทรเข้า สมชาย 081…" — คำนำหน้าบอกที่มาด้วย
  const m = String(t).trim().match(/^((?:ลูกค้าใหม่|ลีดใหม่)\s*(?:walk\s*-?\s*in|วอล์?ค\s*อิน)|ลีดใหม่|เพิ่มลีด|เพิ่มลูกค้า|ลูกค้าใหม่|(?:ลูกค้า\s*)?(?:walk\s*-?\s*in|วอล์?ค\s*อิน)|ลูกค้าเดินเข้า(?:มา)?|(?:ลูกค้า|ลีด)โทรเข้า(?:มา)?)\s+(.+)$/i)
  if (!m) return null
  const body = m[2]
  const pre = m[1]
  const ph = body.match(/(?:\+?66[\s-]?|0)\d(?:[\s-]?\d){7,8}/)
  const ln = ph ? null : body.match(/@[\w.\-]{3,}/)
  const hit = ph || ln
  if (!hit) return null
  let name = body.slice(0, hit.index).replace(/^(?:คุณ|ชื่อ)\s*(?:คุณ)?\s*/, '').replace(/[\s,:]*(?:เบอร์(?:โทร(?:ศัพท์)?)?|โทร(?:ศัพท์)?|มือถือ|tel\.?|ไลน์|line)\s*(?:id)?[\s:.]*$/i, '').trim()
  // (v1.0.2944) "เพื่อนวิภาชื่อก้อง 089…" = ชื่อก้อง คนแนะนำคือวิภา (เดิมได้ลีดชื่อ "เพื่อนวิภาชื่อก้อง")
  const kin = kinName(name)
  if (kin) name = kin.name
  if (!name || name.length > 60) return null
  let contact = hit[0]
  if (ph) { let d = contact.replace(/\D/g, ''); if (d.startsWith('66') && d.length === 11) d = '0' + d.slice(2); contact = d }
  const rest = body.slice(hit.index + hit[0].length).trim()
  const p = parseLeadText(rest, models)
  const source = p.source || (kin ? 'referral' : '') || (/โทรเข้า/.test(pre) ? 'phone' : /walk|วอล|เดินเข้า/i.test(pre) ? 'walk-in' : /โทรเข้า/.test(rest) ? 'phone' : /บูธ|งาน(?:อีเว้นท์|event)/i.test(rest) ? 'event' : 'walk-in')
  const hot = p.hot || /\b(?:hot)\b|ร้อน|สนใจมาก/i.test(rest)
  return { name, contact, model: p.model || '', source, hot, note: [kin && `${kin.via}แนะนำมา`, rest].filter(Boolean).join(' · ').slice(0, 300) }
}
