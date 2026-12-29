// (v1.0.3319) สุขภาพแบตรถ EV — เก็บทุกครั้งที่ตรวจ (ev_battery_checks) จึงเห็นว่าเสื่อมลงเท่าไร
// รวมสองหน้าเดิมที่เก็บแยกกัน (ev_battery_vehicles เก็บเฉพาะผลล่าสุด) ให้อยู่ในประวัติเดียว
export const BATTERY_STATUS = {
  excellent: { label: 'ดีมาก', color: 'success', min: 90 },
  good: { label: 'ดี', color: 'primary', min: 80 },
  fair: { label: 'พอใช้', color: 'warning', min: 70 },
  poor: { label: 'ต้องเฝ้าระวัง', color: 'danger', min: 0 },
}
export const batStatus = health => Object.keys(BATTERY_STATUS).find(k => Number(health) >= BATTERY_STATUS[k].min) || 'poor'

const flat = v => String(v || '').replace(/[\s-]/g, '').toUpperCase()
const day = v => String(v || '').slice(0, 10)
const num = v => v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v)

/** ผลตรวจจากทะเบียนเดิม → รูปแบบเดียวกับผลตรวจใหม่ */
export const oldToCheck = r => ({ id: r.id, _col: 'ev_battery_vehicles', plate: r.plate || '', vin: '', model: r.model || '', customer: r.owner && r.owner !== '-' ? r.owner : '', health: r.soh, soc: r.soc, cycles: r.cycles, capacityNew: r.originalCapacity, checkDate: day(r.lastCheck), nextCheck: day(r.nextCheck), note: r.note || '' })

/** รถแต่ละคัน + ประวัติตรวจเก่าไปใหม่ (จับคู่ด้วยเลขตัวถังหรือทะเบียน) เรียงแบตต่ำสุดก่อน */
export function batteryCars(checks = [], today = '') {
  const cars = []
  for (const r of [...checks].filter(r => r && !r.deleted && (flat(r.vin) || flat(r.plate)) && num(r.health) > 0).sort((a, b) => day(a.checkDate).localeCompare(day(b.checkDate)))) {
    const keys = [flat(r.vin), flat(r.plate)].filter(Boolean)
    let car = cars.find(c => keys.some(k => c.keys.has(k)))
    if (!car) cars.push(car = { keys: new Set(), history: [] })
    keys.forEach(k => car.keys.add(k)); car.history.push(r)
  }
  return cars.map(({ history }) => {
    const last = history.at(-1), first = history[0], pick = k => [...history].reverse().map(r => r[k]).find(v => v !== undefined && v !== null && v !== '')
    const health = num(last.health), days = (Date.parse(day(last.checkDate)) - Date.parse(day(first.checkDate))) / 86400000
    return {
      id: last.id, last, history, health, plate: pick('plate') || '', vin: pick('vin') || '', model: pick('model') || '', customer: pick('customer') || '', phone: pick('phone') || '',
      soc: num(last.soc), cycles: num(last.cycles), capacity: num(pick('capacityNew')), date: day(last.checkDate), next: day(last.nextCheck), late: !!last.nextCheck && !!today && day(last.nextCheck) < today,
      drop: history.length > 1 ? Math.round((num(first.health) - health) * 10) / 10 : null, months: days >= 28 ? Math.round(days / 30.4) : null, status: batStatus(health),
    }
  }).sort((a, b) => a.health - b.health)
}

// หัวชาร์จที่เคยเพิ่มไว้ในหน้า "สถานีชาร์จ EV" เดิม → หัวชาร์จของหน้าจุดชาร์จในศูนย์
export function oldCharger(s) {
  const kw = num(String(s.power || '').replace(/[^\d.]/g, '')) || null, dc = /DC/i.test(s.type || '')
  return { name: s.name || 'หัวชาร์จ', type: dc ? (kw > 100 ? 'dc_150' : 'dc_50') : kw > 11 ? 'ac_22' : 'ac_7', power: kw, rate: num(s.rate) || null, status: ['offline', 'maintenance'].includes(s.status) ? s.status : 'available', vehicle: null, startTime: null }
}
