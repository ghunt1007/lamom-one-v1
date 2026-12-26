// (v1.0.1068) ถามข้อมูลรุ่นรถ: "ราคา AION V เท่าไหร่" / "S07 วิ่งได้กี่กิโล" / "S05 มีกี่รุ่นย่อย" / "เทียบ AION V กับ S07"
// → LAMI ตอบจากฐานข้อมูลรถทันที (ไม่ต้องรอ AI) พร้อมข้อความส่งลูกค้า · ฟังก์ชันล้วน ทดสอบได้
import { variantIn } from './variantPick.js'
import { carLabel } from './carLabel.js'

const norm = s => String(s || '').toLowerCase().replace(/[\s\-_.()]+/g, '')
const baht = n => '฿' + Math.round(n).toLocaleString('en-US')
const COMPARE = /เทียบ|เปรียบเทียบ|\bvs\.?\b|ต่างกัน|ต่างจาก|ดีกว่า/i
// (v1.0.2968) "S07 ไปเชียงใหม่ชาร์จกี่ครั้ง" · ระยะทางจากกรุงเทพโดยประมาณ (กม.) เพิ่มที่หมายได้ตรงนี้
const TRIP_KM = { พัทยา: 147, เขาใหญ่: 205, หัวหิน: 246, ชะอำ: 216, ชลบุรี: 90, ระยอง: 180, กาญจนบุรี: 130, โคราช: 260, นครราชสีมา: 260, นครสวรรค์: 240, ตราด: 315, พิษณุโลก: 380, ขอนแก่น: 450, อุดร: 565, อุบล: 615, เชียงใหม่: 690, เชียงราย: 785, สุราษฎร์: 645, กระบี่: 815, ภูเก็ต: 845, หาดใหญ่: 950 }
const TRIP = new RegExp(`(?:ไป|ถึง|เที่ยว|ขับ|กลับ)\\s*(?:ที่)?\\s*(${Object.keys(TRIP_KM).join('|')})`)
const LONG = 0.75 // ขับทางไกลเปิดแอร์ ได้ราว 75% ของระยะตามสเปก (ค่าเดียวกับหน้าวางแผนระยะทาง EV)
const INTENT = /(?:ไป|ถึง|เที่ยว|ขับ|กลับ)\s*(?:พัทยา|เขาใหญ่|หัวหิน|ชะอำ|ชลบุรี|ระยอง|กาญจนบุรี|โคราช|นครราชสีมา|นครสวรรค์|ตราด|พิษณุโลก|ขอนแก่น|อุดร|อุบล|เชียงใหม่|เชียงราย|สุราษฎร์|กระบี่|ภูเก็ต|หาดใหญ่)|ค่าไฟ|ประหยัด(?:ค่า|กว่า)?น้ำมัน|ท้ายรถ|ท้ายกว้าง|กระโปรงหลัง|ช่องเก็บของ|ใต้ท้องรถ|ถุงลม|ขับ(?:เคลื่อน)?\s?(?:4|สี่|หน้า|หลัง)|ซันรูฟ|หลังคาแก้ว|carplay|คาร์เพลย์|ราคา|เท่าไหร่|เท่าไร|กี่บาท|สเปค|สเป็ค|spec|รุ่นย่อย|กี่รุ่น|รุ่นไหนบ้าง|วิ่งได้|วิ่งไกล|ระยะทาง|กี่กิโล|กี่ กม|แบต|แรงม้า|กี่ที่นั่ง|รับประกัน|วารันตี|warranty|ชาร์จ|ขนาดตัวรถ|ยาวเท่า|กินน้ำมัน|อัตราสิ้นเปลือง|ข้อมูลรถ|รายละเอียดรถ|จุดเด่น|จุดขาย|จุดแข็ง|จุดอ่อน|ข้อดี|ข้อเสีย|น่าซื้อ|เหมาะกับ(?:ใคร|คนแบบไหน)|ช่วยขับ|adas|ปลอดภัย|ncap|กี่ดาว|มีสี|สีอะไร|กี่สี|สีไหนบ้าง/i
// คำที่บอกว่าเป็นเรื่องอื่น (สั่งบันทึก/ลูกค้า/การเงิน/สต็อก) — ปล่อยให้ตัวตอบอื่นหรือ AI จัดการ
const OTHER = /เช็[คก]\s*ระยะ|บำรุงรักษา|ค่า(?:ซ่อม|เซอร์วิส|โอน)|จดทะเบียน|ภาษี|ประกันชั้น|เบี้ยประกัน|พ\.?ร\.?บ|ลูกค้า|ลีด|lead|โทร|นัด|บันทึก|จด |แล้ว|ใบจอง|ส่งมอบ|ยอดขาย|เป้า|ค่าคอม|รายได้|ต้นทุน|กำไร|สต็อก|สต๊อก|พร้อมขาย|ผ่อน|ค่างวด|ดาวน์|ไฟแนนซ์|อะไหล่|ประกันภัย|มือสอง|เทิร์น|โปร/i

export function maybeModelQuestion(q) {
  const s = String(q || '')
  return s.length >= 3 && s.length <= 90 && (INTENT.test(s) || COMPARE.test(s)) && !OTHER.test(s)
}

// รุ่นที่ถูกพูดถึงในคำถาม เรียงตามตำแหน่งที่ปรากฏ · ชื่อยาวชนะชื่อสั้นที่ซ้อนกัน ("aion v" ไม่นับ "aion ut")
// รุ่นหลายปี ("S07 (2024)" / "S07 (2026)") ที่พิมพ์แค่ "S07" → ใช้รุ่นปีล่าสุด
// (v1.0.2886) รุ่นที่ชื่อเป็นตัวเลขล้วน (GLC 300 · CX-30) ต้องไม่ไปตรงกับยอดเงิน/งวด/% ("ดาวน์ 300000" ≠ GLC 300)
export const modelKeyAt = (n, k) => {
  if (!/^\d+$/.test(k)) return n.indexOf(k)
  const m = n.match(new RegExp(`(?<!\\d|\\d,)${k}(?!\\d|,\\d|%|งวด|เดือน|บาท|พัน|หมื่น|แสน|ล้าน|k\\b|วัน|ปี|คัน)`))
  return m ? m.index : -1
}
export function findModels(q, vehicles = []) {
  const n = norm(q)
  const list = vehicles.filter(v => v && v.model && Number(v.price) > 0)
  const names = [...new Set(list.map(v => String(v.model).trim()))]
  const yearOf = m => Math.max(...list.filter(v => String(v.model).trim() === m).map(v => Number(v.year) || 0))
  const cands = []
  names.forEach(m => {
    const full = norm(m)
    const base = norm(m.replace(/\s*\(\d{4}\)\s*$/, ''))
    // (v1.0.2895) "Jaecoo 6" ชื่อในฐานข้อมูลคือ "6 EV" → ยี่ห้อ+คำแรกของรุ่น
    const brands = /^\d$/.test(m.split(/\s+/)[0]) ? [...new Set(list.filter(v => String(v.model).trim() === m).map(v => norm(v.brand) + m.split(/\s+/)[0]))] : []
    const keys = [full, base, ...brands, ...m.split(/\s+/).filter(w => w.length >= 2 && /\d/.test(w) && !/^\(/.test(w)).map(norm)]
    for (const k of [...new Set(keys)]) {
      if (k.length < 2) continue
      const p = modelKeyAt(n, k)
      if (p >= 0 && /[a-z]$/.test(k) && /^[a-z](?![a-z0-9])/.test(n.slice(p + k.length))) continue // (v1.0.2963) "BYD Seal U" ไม่ใช่ BYD Seal
      if (p >= 0) { cands.push({ model: m, at: p, len: k.length, exact: k === full, year: yearOf(m) }); break }
    }
  })
  // เลือกทีละตัว: ยาวสุดก่อน, ตรงชื่อเต็มก่อน, ปีใหม่ก่อน — ข้ามตัวที่ทับช่วงตัวอักษรกับตัวที่เลือกแล้ว
  cands.sort((a, b) => b.len - a.len || (b.exact - a.exact) || b.year - a.year)
  const picked = []
  for (const c of cands) if (!picked.some(p => c.at < p.at + p.len && p.at < c.at + c.len)) picked.push(c)
  return picked.sort((a, b) => a.at - b.at).map(c => c.model)
}

// (v1.0.2892) ถามเจาะเรื่องเดียว ("S05 ชาร์จบ้านกี่ชั่วโมง") → ตอบเรื่องนั้นเป็นบรรทัดแรก แล้วค่อยตามด้วยสเปคทั้งหมด
const FOCUS = [
  ['trip', TRIP],
  ['batprice', /แบต.*(?:เปลี่ยน|ลูกละ|ก้อนละ|ราคา).*(?:เท่า|กี่บาท|ไหม)?|(?:เปลี่ยน|ราคา|ค่า)\s*แบต/], ['insfee', /(?:ค่า|เบี้ย)\s*ประกัน/], ['regfee', /ค่า(?:จด)?ทะเบียน|ค่าจด|ค่าโอน/], ['media', /รูป|ภาพ|วิดีโอ|คลิป|โบรชัวร์|แคตตาล็อก/], // (v1.0.2914)
  ['range', /วิ่ง(?:ได้|จริง)*\s*(?:กี่กิโล|กี่\s*กม|ไกล(?:แค่ไหน|เท่าไหร่|กี่))/], // (v1.0.2913) "วิ่งได้กี่กิโลต่อชาร์จ" ถามระยะทาง ไม่ใช่เวลาชาร์จ
  ['battery', /(?:ประกัน|รับประกัน|เสื่อม|วารันตี).*แบต|แบต.*(?:ประกัน|กี่ปี|เสื่อม)/i], ['warranty', /รับประกัน|วารันตี|warranty/i],
  ['elec', /ค่าไฟ|ประหยัด(?:ค่า)?น้ำมัน|ประหยัดกว่าน้ำมัน|ชาร์จ.*(?:กี่บาท|เท่าไหร่.*บาท)/], ['home', /ชาร์จ.*(?:บ้าน|ชั่วโมง|ชม)|(?:ที่)?บ้าน.*ชาร์จ/], ['fast', /ชาร์จ/], ['range', /วิ่งได้|วิ่งไกล|ระยะทาง|กี่กิโล/],
  ['boot', /ท้ายรถ|ท้ายกว้าง|กระโปรงหลัง|ช่องเก็บของ/], ['ground', /ใต้ท้องรถ/], ['airbags', /ถุงลม/], ['weak', /จุดอ่อน|ข้อเสีย/], ['good', /จุดเด่น|จุดขาย|จุดแข็ง|ข้อดี|น่าซื้อ|เหมาะกับ(?:ใคร|คนแบบไหน)/], ['adas', /ช่วยขับ|adas/i], ['safe', /ปลอดภัย|ncap|กี่ดาว/i], ['seats', /ที่นั่ง/],
  ['drive', /ขับ(?:เคลื่อน)?\s?(?:4|สี่|หน้า|หลัง)/], ['roof', /ซันรูฟ|หลังคาแก้ว/], ['carplay', /carplay|คาร์เพลย์/i], ['colors', /สีอะไร|กี่สี|มีสี/], ['power', /แรงม้า/],
]
const UNIT_BAHT = 5 // ค่าไฟบ้านต่อหน่วยที่ใช้ประมาณ
const uniq = l => [...new Set(l.filter(Boolean))]
// (v1.0.2911) ระยะที่ลูกค้าบอก: "ขับวันละ 50 กิโล" / "เดือนละ 2,000 กม." → กม./เดือน (ไม่บอก = 1,500)
export function kmPerMonth(q = '') {
  const m = String(q).match(/(วัน|เดือน|สัปดาห์|อาทิตย์|ปี)\s*ละ\s*(?:ประมาณ|ราว)?\s*([\d,]+)\s*(?:กม|กิโล|km)/i) || String(q).match(/(?:วิ่ง|ขับ)\D{0,10}([\d,]+)\s*(?:กม\.?|กิโล(?:เมตร)?|km)\s*(?:ต่อ|\/)\s*(วัน|เดือน|สัปดาห์|อาทิตย์|ปี)/i)
  if (!m) return 0
  const day = /^\D/.test(m[1]), n = Number(String(day ? m[2] : m[1]).replace(/,/g, '')), u = day ? m[1] : m[2]
  const km = Math.round(n * { วัน: 30, เดือน: 1, สัปดาห์: 4.3, อาทิตย์: 4.3, ปี: 1 / 12 }[u])
  return km >= 100 && km <= 20000 ? km : 0
}
const GAS_KM = 3 // รถน้ำมันราวกม.ละ 3 บาท (12 กม./ลิตร · ลิตรละ 36 บาท) — ค่าประมาณไว้เทียบ
function focusLine(about, vs, q = '') {
  const v = vs[0], each = f => uniq(vs.map(f))
  const has = re => vs.filter(x => (x.tech || []).some(t => re.test(t))).map(x => x.variant || 'รุ่นมาตรฐาน')
  const which = (label, re) => { const l = has(re); return l.length ? `✅ ${label}: มีใน ${l.length === vs.length ? 'ทุกรุ่นย่อย' : `${l.join(', ')} (รุ่นย่อยอื่นไม่ได้ระบุไว้ เช็คใบสเปคก่อนตอบลูกค้า)`}` : `ℹ️ ${label}: ไม่มีระบุในข้อมูลรถของระบบ เช็คกับใบสเปคก่อนตอบลูกค้า` }
  if (about === 'batprice') return `ℹ️ ยังไม่มีราคาเปลี่ยนแบตในระบบ${focusLine('battery', vs) ? `\n${focusLine('battery', vs)}` : ''}`
  if (about === 'insfee') return 'ℹ️ เบี้ยประกันขึ้นกับบริษัทประกัน ผู้ขับ และทุน ยังไม่มีตัวเลขในระบบ — ใส่ในใบเสนอราคาได้'
  if (about === 'regfee') return '📝 ค่าจดทะเบียนใส่แยกในใบเสนอราคา ดูยอดจริงได้ที่ใบเสนอของลูกค้า'
  if (about === 'media') return 'ℹ️ แชตนี้ส่งรูป/โบรชัวร์ให้ไม่ได้ — ข้อความสเปคด้านล่างคัดลอกส่งลูกค้าได้เลย'
  if (about === 'battery') { const m = String(v.warranty || '').match(/\(([^)]*battery[^)]*)\)/i); return m ? `🔋 ประกันแบต: ${m[1].replace(/^(?:HV\s*)?battery\s*/i, '')}` : v.warranty ? `🛡️ รับประกัน ${v.warranty} (ไม่ได้แยกระบุแบต เช็คกับใบสเปคก่อนตอบลูกค้า)` : '' }
  if (about === 'warranty') return v.warranty ? `🛡️ รับประกัน ${v.warranty}` : ''
  if (about === 'trip') {
    const place = q.match(TRIP)?.[1], km = TRIP_KM[place]
    if (!km) return ''
    if (!isEv(v) || /phev|reev/i.test(String(v.fuel))) return `🛣️ กรุงเทพ–${place} ราว ${km} กม. · รุ่นนี้มีเครื่องยนต์ เติมน้ำมันวิ่งต่อได้ ไม่ต้องรอชาร์จระหว่างทาง`
    const lines = vs.filter(x => !/phev|reev/i.test(String(x.fuel))).map(x => { const r = Number(x.range) * LONG; return r > 0 ? { r: Math.round(r / 5) * 5, n: km <= r * 0.9 ? 0 : Math.ceil((km - r * 0.8) / (r * 0.6)) } : null }).filter(Boolean)
    if (!lines.length) return ''
    const lo = Math.min(...lines.map(x => x.n)), hi = Math.max(...lines.map(x => x.n)), r = lines[0].r
    return `🛣️ กรุงเทพ–${place} ราว ${km} กม. · ${hi === 0 ? 'ชาร์จเต็มแล้วไปถึงโดยไม่ต้องแวะชาร์จ' : `แวะชาร์จราว ${lo === hi ? hi : `${lo}–${hi}`} ครั้ง (ขาเดียว ออกจากบ้านแบตเต็ม)`}\nℹ️ คิดที่วิ่งทางไกลได้ราว ${r} กม. (75% ของสเปก) แวะชาร์จถึง 80% · ความเร็วและจำนวนคนมีผล`
  }
  if (about === 'home') {
    const rows = vs.map(x => { const k = parseFloat(x.battery), a = Number(x.chargeAC); return isEv(x) && k > 0 && a > 0 ? { k, a, h: Math.ceil(k * 1.1 / a * 2) / 2 } : null }).filter(Boolean)
    if (!rows.length) return ''
    const by = uniq(rows.map(r => `แบต ${r.k} kWh ราว ${r.h} ชม. (ไฟ ${r.a} kW)`))
    return `🔌 ชาร์จที่บ้าน 0→100%: ${by.join(' · ')} — คำนวณจากขนาดแบต`
  }
  if (about === 'elec') {
    const rows = vs.filter(x => isEv(x) && parseFloat(x.battery) > 0 && Number(x.range) > 0).map(x => ({ k: parseFloat(x.battery), full: parseFloat(x.battery) * 1.1 * UNIT_BAHT, km: parseFloat(x.battery) * 1.1 * UNIT_BAHT / Number(x.range) }))
    if (!rows.length) return ''
    const r = rows[0], km = kmPerMonth(q) || 1500, save = /น้ำมัน|ประหยัด/.test(q)
    return `💡 ชาร์จเต็มที่บ้านราว ${baht(r.full)} (แบต ${r.k} kWh) · ตกกม.ละ ${r.km.toFixed(2)} บาท · ขับเดือนละ ${km.toLocaleString('en-US')} กม. ค่าไฟราว ${baht(r.km * km)} — คิดที่หน่วยละ ${UNIT_BAHT} บาท${save ? `\n⛽ เทียบรถน้ำมัน: ราว ${baht(GAS_KM * km)}/เดือน → ประหยัดราว ${baht((GAS_KM - r.km) * km)}/เดือน (คิดรถน้ำมัน 12 กม./ลิตร ลิตรละ 36 บาท)` : ''}`
  }
  if (about === 'fast') { const l = uniq(vs.map(x => x.chargeTime && `${x.chargeTime}${uniq(vs.map(y => y.fuel)).length > 1 ? ` [${x.fuel}]` : ''}`)); return isEv(v) && l.length ? `⚡ ชาร์จเร็ว: ${l.join(' / ')}` : '' }
  if (about === 'range') return isEv(v) ? `🔋 วิ่งได้ ${rangeText(vs)} ต่อการชาร์จเต็ม` : ''
  if (about === 'boot') { const l = each(x => x.bootSpace); return l.length ? `🧳 ท้ายรถ ${l.join('/')} ลิตร${v.frunk ? ` + ช่องเก็บของด้านหน้า ${v.frunk} ลิตร` : ''}` : '' }
  if (about === 'ground') { const l = each(x => x.groundClearance); return l.length ? `📏 ความสูงใต้ท้องรถ ${l.join('/')} มม.` : '' }
  if (about === 'airbags') { const l = each(x => x.airbags); return l.length ? `🎈 ถุงลม ${l.join('/')} ใบ` : '' }
  // (v1.0.2961) จุดเด่น/จุดอ่อน/ช่วยขับ/ความปลอดภัย — จากข้อมูลรุ่นรถในระบบ · บรรทัด ⚠️ ไว้ให้คนขายรู้ ไม่ติดไปในข้อความส่งลูกค้า
  const bullets = l => (l || []).map(x => `• ${x}`).join('\n')
  if (about === 'weak' || about === 'good') {
    const good = v.strengths?.length ? `💪 จุดเด่น\n${bullets(v.strengths)}` : '', weak = v.weaknesses?.length ? `⚠️ จุดที่ลูกค้าอาจถาม (เตรียมคำตอบไว้): ${v.weaknesses.join(' · ')}` : ''
    return (about === 'weak' ? [weak, good] : [good, weak]).filter(Boolean).join('\n')
  }
  if (about === 'adas') return v.adas?.length ? `🛣️ ระบบช่วยขับ\n${bullets(v.adas)}${vs.length > 1 ? '\n⚠️ รุ่นย่อยล่างอาจมีไม่ครบ เช็คใบสเปคของรุ่นย่อยที่ลูกค้าเลือก' : ''}` : ''
  if (about === 'safe') return [v.ncap && `🛡️ ผลทดสอบการชน: ${v.ncap}`, v.safety?.length && `✅ ความปลอดภัย: ${v.safety.join(' · ')}`].filter(Boolean).join('\n')
  if (about === 'seats') return v.seats ? `💺 ${each(x => x.seats).join('/')} ที่นั่ง` : ''
  if (about === 'drive') { const l = each(x => x.drivetrain); return l.length ? `🛞 ระบบขับเคลื่อน ${l.join(' / ')}` : '' }
  if (about === 'roof') return which('หลังคาแก้ว/ซันรูฟ', /roof/i)
  if (about === 'carplay') return which('CarPlay', /carplay/i)
  if (about === 'colors') return v.colors?.length ? `🎨 ภายนอก ${v.colors.length} สี: ${v.colors.join(', ')}${v.interiorColors?.length ? `\n🪑 ภายใน: ${v.interiorColors.join(', ')}` : ''}` : ''
  if (about === 'power') return v.power ? `🐎 ${each(x => x.power).join('/')} แรงม้า` : ''
  return ''
}

export function parseModelSpec(q, vehicles = []) {
  if (!maybeModelQuestion(q)) return null
  const s = String(q).trim().replace(/[?？]+$/, '')
  const models = findModels(s, vehicles)
  if (!models.length) return null
  if (COMPARE.test(s) && models.length >= 2) return { mode: 'compare', models: models.slice(0, 2) }
  if (COMPARE.test(s)) { // (v1.0.2897) เทียบรุ่นย่อยของรถรุ่นเดียว "S05 max กับ plus ต่างกันยังไง" · ไม่ระบุ = ทุกรุ่นย่อย
    const all = variantsOf(models[0], vehicles)
    const said = [...new Set(s.split(/กับ|และ|หรือ|ต่างจาก|ดีกว่า|\/|,|\bvs\.?/i).map(p => variantIn(p, all)).filter(Boolean))]
    if (all.length > 1 && (said.length >= 2 || /(?:แต่ละ|ทุก|รุ่น|ตัว)(?:รุ่น)?\s*(?:ย่อย)?\s*(?:มัน)?(?:ต่างกัน)|เทียบ(?:ทุก)?รุ่นย่อย/.test(s))) return { mode: 'compare', models: [models[0]], variants: (said.length >= 2 ? said : all).slice(0, 6).map(v => v.variant) }
  }
  if (COMPARE.test(s) && !INTENT.test(s)) return null
  const about = FOCUS.find(([, re]) => re.test(s))?.[0]
  const vr = variantIn(s, variantsOf(models[0], vehicles))?.variant // (v1.0.2895) "ราคา S05 max" → ตอบรุ่นย่อยนั้นก่อน
  return { mode: 'info', models: [models[0]], ...(about ? { about } : {}), ...(about === 'elec' || about === 'trip' ? { q: s } : {}), ...(vr ? { variant: vr } : {}) }
}

const variantsOf = (model, vehicles) => vehicles.filter(v => v && String(v.model).trim() === model && Number(v.price) > 0).sort((a, b) => a.price - b.price)
const isEv = v => Number(v.range) > 0 && /bev|ev|reev|phev/i.test(String(v.fuel))
const priceText = vs => vs.length > 1 && vs[0].price !== vs[vs.length - 1].price ? `${baht(vs[0].price)} – ${baht(vs[vs.length - 1].price)}` : baht(vs[0].price)
// (v1.0.3237) รุ่นที่มีทั้ง BEV และ REEV/PHEV ห้ามรวมช่วงระยะ — เดิม S05 บอก "170–550 กม." ลูกค้าเข้าใจผิด
const isHybrid = v => /reev|phev|range extender/i.test(`${v.fuel} ${v.variant} ${v.engine || ''}`)
const span = vs => {
  const r = vs.map(v => Number(v.range) || 0).filter(Boolean)
  if (!r.length) return ''
  const lo = Math.min(...r), hi = Math.max(...r)
  return lo === hi ? `${lo} กม.` : `${lo}–${hi} กม.`
}
const rangeText = vs => {
  const hy = span(vs.filter(isHybrid)), ev = span(vs.filter(v => !isHybrid(v)))
  return hy && ev ? `${ev} (รุ่น REEV/PHEV โหมดไฟฟ้า ${hy} มีเครื่องยนต์เสริม)` : ev || hy
}
const energyLine = vs => {
  const v = vs[0]
  if (isEv(v)) return `🔋 ${v.fuel} · วิ่งได้ ${rangeText(vs)}/ชาร์จ${v.battery ? ` · แบต ${[...new Set(vs.map(x => x.battery).filter(Boolean))].join(' / ')}` : ''}`
  return `⛽ ${v.fuel || ''}${v.engine ? ' · ' + v.engine : ''}${v.fuelEconomy ? ' · ' + v.fuelEconomy : ''}`
}
const name = vs => carLabel(vs[0].brand, vs[0].model.replace(/\s*\(\d{4}\)\s*$/, ''))

/** (v1.0.2914) ลูกค้ากังวล/ถามเรื่องรถ → ประเด็นคุยจากสเปคจริงของรุ่นที่เขาสนใจ ('' = ไม่มีข้อมูล) */
export function worryLines(text = '', model = '', vehicles = []) {
  const s = String(text), m = findModels(String(model), vehicles)[0], vs = m ? variantsOf(m, vehicles) : []
  if (!vs.length || !isEv(vs[0])) return ''
  const f = (a, q = '') => focusLine(a, vs, q), daily = Number((s.match(/(?:ขับ|วิ่ง|ใช้รถ|ไปกลับ)\S{0,6}?\s*(?:วันละ|ต่อวัน)?\s*(?:ประมาณ|ราว)?\s*(\d{2,3})\s*(?:กม|กิโล)/) || [])[1])
  let out = []
  if (daily && !/เดือนละ|ปีละ/.test(s)) {
    const ev = vs.filter(v => !isHybrid(v)), lo = Math.min(...(ev.length ? ev : vs).map(v => Number(v.range) || Infinity)), d = Math.floor(lo * 0.8 / daily) // (v1.0.3238) ไม่เอาระยะโหมดไฟฟ้าของ REEV มาคิดแทน BEV
    out = [d >= 1 ? `🔋 ขับวันละ ${daily} กม. ชาร์จเต็มครั้งหนึ่งใช้ได้ราว ${d} วัน (คิดที่ 80% ของ ${lo} กม.)` : `🔋 วิ่งได้ ${lo} กม./ชาร์จ ต้องชาร์จทุกวัน`, f('elec', `ขับวันละ ${daily} กม.`)]
  } else if (/แบต/.test(s)) out = [f('battery'), f('range')]
  else if (/ชาร์จ|คอนโด|หอพัก|อพาร์/.test(s)) out = [f('fast'), /คอนโด|ไม่มีที่|หอพัก|อพาร์/.test(s) ? '' : f('home'), f('range')]
  else if (/ไปต่างจังหวัด|เดินทางไกล|วิ่งไกล|ไม่ถึง/.test(s)) out = [f('range'), f('fast')]
  else if (/ค่าไฟ|น้ำมัน/.test(s)) out = [f('elec', s)]
  out = out.filter(Boolean)
  return out.length ? `💬 คุยกับลูกค้าได้เลย (${name(vs)})\n${out.join('\n')}` : ''
}

export function modelAnswer(spec, vehicles = []) {
  if (spec.mode === 'compare') return compareAnswer(spec, vehicles)
  const vs = variantsOf(spec.models[0], vehicles)
  if (!vs.length) return null
  const v = vs[0], top = vs[vs.length - 1]
  const one = spec.variant && vs.find(x => x.variant === spec.variant)
  const oneLine = one ? `${one.variant} ${baht(one.price)}${isEv(one) ? ` · วิ่งได้ ${one.range} กม.` : ''}${one.power ? ` · ${one.power} แรงม้า` : ''}` : ''
  const focus = [oneLine, spec.about ? focusLine(spec.about, one ? [one] : vs, spec.q) : ''].filter(Boolean).join('\n')
  const lines = [...(focus ? [`👉 ${name(vs)}`, focus, ''] : []), `🚗 ${name(vs)}${v.year ? ` (${v.year})` : ''} · ${priceText(vs)}`]
  if (vs.length > 1) vs.forEach(x => lines.push(`• ${x.variant || 'รุ่นมาตรฐาน'} → ${baht(x.price)}${isEv(x) ? ` · ${x.range} กม.` : ''}${x.power ? ` · ${x.power} แรงม้า` : ''}`))
  else if (v.variant) lines.push(`• ${v.variant}${v.power ? ` · ${v.power} แรงม้า` : ''}`)
  lines.push(energyLine(vs))
  if (isEv(v) && (top.chargeTime || top.chargeDC)) lines.push(`⚡ ${top.chargeTime || `DC สูงสุด ${top.chargeDC} kW`}`)
  const size = [v.type, v.seats ? `${v.seats} ที่นั่ง` : '', v.length ? `ยาว ${Number(v.length).toLocaleString('en-US')} มม.` : '', v.bootSpace ? `ท้าย ${v.bootSpace} ลิตร` : ''].filter(Boolean).join(' · ')
  if (size) lines.push(`📐 ${size}`)
  if (v.warranty) lines.push(`🛡️ รับประกัน ${v.warranty}`)
  if (v.colors?.length) lines.push(`🎨 ${v.colors.length} สี: ${v.colors.slice(0, 6).join(', ')}${v.colors.length > 6 ? ' …' : ''}`)
  lines.push('ℹ️ ราคาและสเปคจากฐานข้อมูลรถในระบบ ตรวจกับใบราคาล่าสุดก่อนยืนยันกับลูกค้า')
  const copy = [`${name(vs)}${v.year ? ` ปี ${v.year}` : ''}`, ((f) => /เช็ค/.test(f) ? '' : f)(focus.split('\n').filter(l => !l.startsWith('⚠️')).join('\n')), `ราคา ${priceText(vs)}`,
    ...(vs.length > 1 ? vs.map(x => `- ${x.variant || 'รุ่นมาตรฐาน'} ${baht(x.price)}${isEv(x) ? ` (วิ่งได้ ${x.range} กม.)` : ''}`) : []),
    isEv(v) ? `วิ่งได้ ${rangeText(vs)} ต่อการชาร์จ` : (v.fuelEconomy ? `อัตราสิ้นเปลือง ${v.fuelEconomy}` : ''),
    v.warranty ? `รับประกัน ${v.warranty}` : '', 'สนใจนัดทดลองขับได้เลยค่ะ/ครับ'].filter(Boolean).join('\n')
  const short = v.model.replace(/\s*\(\d{4}\)\s*$/, '')
  const other = [...new Set(vehicles.filter(x => x && x.brand === v.brand && x.model !== v.model && Number(x.price) > 0 && x.type === v.type).map(x => String(x.model).replace(/\s*\(\d{4}\)\s*$/, '')))].filter(m => m !== short)[0]
  return { text: lines.join('\n'), copy, query: short, vehicleId: v.id, next: [`ผ่อน ${short} เดือนละเท่าไหร่`, `${short} มีสีอะไรพร้อมขาย`, ...(other ? [`เทียบ ${short} กับ ${other}`] : [])] }
}

// (v1.0.2897) เทียบรุ่นย่อย: เรียงจากถูกไปแพง แล้วบอกว่าขยับขึ้นไปอีกตัว "จ่ายเพิ่มเท่าไหร่ ได้อะไรเพิ่ม"
function variantCompare(spec, vehicles) {
  const vs = variantsOf(spec.models[0], vehicles).filter(v => spec.variants.includes(v.variant))
  if (vs.length < 2) return null
  const lines = [`⚖️ ${name(vs)} เทียบรุ่นย่อย`]
  const copy = [`${name(vs)} แต่ละรุ่นต่างกันแบบนี้ค่ะ/ครับ`]
  vs.forEach((v, i) => {
    const head = `${v.variant} ${baht(v.price)}${isEv(v) ? ` · วิ่งไฟฟ้า ${v.range} กม.` : ''}${v.power ? ` · ${v.power} แรงม้า` : ''}`
    lines.push('', `▪️ ${head}`); copy.push(`- ${head}`)
    if (!i) return
    const p = vs.slice(0, i).reverse().find(x => x.fuel === v.fuel) || vs[i - 1], diff = [] // เทียบกับตัวรองที่ใช้พลังงานแบบเดียวกันก่อน
    if (v.price !== p.price) diff.push(`เพิ่ม ${baht(v.price - p.price)}`)
    if (v.fuel !== p.fuel) diff.push(`${p.fuel} → ${v.fuel}`)
    if (v.battery && p.battery && v.battery !== p.battery) diff.push(`แบต ${p.battery} → ${v.battery}`)
    if (v.drivetrain && p.drivetrain && v.drivetrain !== p.drivetrain) diff.push(`ขับเคลื่อน ${p.drivetrain} → ${v.drivetrain}`)
    lines.push(`   เทียบ ${p.variant}: ${diff.join(' · ') || 'ราคาเท่ากัน'}`)
    const more = (v.tech || []).filter(x => !(p.tech || []).includes(x)), less = (p.tech || []).filter(x => !(v.tech || []).includes(x))
    if (more.length) { lines.push(`   ➕ ${more.slice(0, 8).join(', ')}`); copy.push(`  ได้เพิ่ม: ${more.slice(0, 8).join(', ')}`) }
    if (less.length) lines.push(`   ➖ ไม่ได้ระบุ: ${less.slice(0, 6).join(', ')}`)
  })
  lines.push('', 'ℹ️ ข้อมูลจากฐานข้อมูลรถในระบบ ตรวจกับใบสเปคล่าสุดก่อนยืนยันกับลูกค้า')
  const m = vs[0].model.replace(/\s*\(\d{4}\)\s*$/, '')
  return { text: lines.join('\n'), copy: copy.join('\n'), ids: vs.slice(0, 3).map(v => v.id), next: [`ผ่อน ${m} ${vs[0].variant}`, `ผ่อน ${m} ${vs[1].variant}`] }
}

function compareAnswer(spec, vehicles) {
  if (spec.variants) return variantCompare(spec, vehicles)
  const [a, b] = spec.models.map(m => variantsOf(m, vehicles))
  if (!a.length || !b.length) return null
  const row = (label, f) => { const x = f(a), y = f(b); return x || y ? `${label}: ${x || '-'}  |  ${y || '-'}` : '' }
  const na = name(a), nb = name(b)
  const lines = [`⚖️ ${na}  |  ${nb}`,
    row('💰 ราคา', priceText),
    row('🔋 พลังงาน', vs => isEv(vs[0]) ? `${vs[0].fuel} ${rangeText(vs)}` : [vs[0].fuel, vs[0].fuelEconomy].filter(Boolean).join(' ')),
    row('🐎 แรงม้า', vs => { const p = vs.map(v => Number(v.power) || 0).filter(Boolean); return p.length ? (Math.min(...p) === Math.max(...p) ? `${p[0]}` : `${Math.min(...p)}–${Math.max(...p)}`) : '' }),
    row('📐 ยาว (มม.)', vs => vs[0].length ? Number(vs[0].length).toLocaleString('en-US') : ''),
    row('🧳 ท้ายรถ (ลิตร)', vs => vs[0].bootSpace ? String(vs[0].bootSpace) : ''),
    row('💺 ที่นั่ง', vs => vs[0].seats ? String(vs[0].seats) : ''),
    row('🛡️ รับประกัน', vs => vs[0].warranty || ''),
  ].filter(Boolean)
  // สรุปจุดต่างที่วัดได้ (ไม่ตัดสินแทน)
  const notes = []
  const pa = a[0].price, pb = b[0].price
  if (pa !== pb) notes.push(`${pa < pb ? na : nb} เริ่มต้นถูกกว่า ${baht(Math.abs(pa - pb))}`)
  const ra = Math.max(...a.map(v => Number(v.range) || 0)), rb = Math.max(...b.map(v => Number(v.range) || 0))
  if (ra && rb && ra !== rb) notes.push(`${ra > rb ? na : nb} วิ่งได้ไกลกว่า ${Math.abs(ra - rb)} กม.`)
  const la = Number(a[0].length) || 0, lb = Number(b[0].length) || 0
  if (la && lb && Math.abs(la - lb) >= 50) notes.push(`${la > lb ? na : nb} ตัวรถยาวกว่า ${Math.abs(la - lb)} มม.`)
  if (notes.length) lines.push('👉 ' + notes.join(' · '))
  lines.push('ℹ️ ข้อมูลจากฐานข้อมูลรถในระบบ ตรวจกับใบราคาล่าสุดก่อนยืนยันกับลูกค้า')
  const sa = a[0].model.replace(/\s*\(\d{4}\)\s*$/, ''), sb = b[0].model.replace(/\s*\(\d{4}\)\s*$/, '')
  return { text: lines.join('\n'), copy: '', ids: [a[0].id, b[0].id], next: [`ราคา ${sa} เท่าไหร่`, `ราคา ${sb} เท่าไหร่`, `ผ่อน ${sa} เดือนละเท่าไหร่`] }
}
