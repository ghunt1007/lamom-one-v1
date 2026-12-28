// (v1.0.3287) งานเร็ว งานตัวถัง และล้างรถ เคยเก็บแยกกัน เงินไม่เข้ารายได้ศูนย์ ไม่ขึ้นรอเก็บ และไม่อยู่ในประวัติรถ
// เสร็จแล้วมีค่าบริการ = เปิดใบงานซ่อมที่ปิดแล้วให้หนึ่งใบ ทุกหน้าที่นับจากใบงานจึงเห็นตรงกัน
export const SIDE_KIND = {
  quick: { col: 'quick_lane_jobs', prefix: 'QL', type: 'service', word: 'งานเร็ว' },
  body: { col: 'body_repair_jobs', prefix: 'BP', type: 'accident', word: 'ตัวถังและสี' },
  pack: { col: 'service_packages', prefix: 'PK', type: 'service', word: 'แพ็กเกจ' },
  wash: { col: 'wash_queue', prefix: 'WS', type: 'service', word: 'ล้างรถ' },
}

export function sideJobCard(kind, src, { amount, desc, now = new Date().toISOString(), companyId = null } = {}) {
  const k = SIDE_KIND[kind], money = Math.round((Number(amount) || 0) * 100) / 100
  if (!k || !src?.id || !(money > 0) || src.jobCardId) return null
  const uid = kind === 'pack' ? now.replace(/\D/g, '').slice(4, 14) : String(src.id).slice(-5).toUpperCase()
  const known = v => (v && !['—', '-', 'EV'].includes(v) ? v : '')
  return {
    companyId: src.companyId || companyId, jobNo: `${k.prefix}-${now.slice(0, 4)}-${uid}`,
    custName: known(src.customer) || src.plate || 'ลูกค้า', phone: src.phone || '', model: known(src.model), plate: src.plate || '',
    type: k.type, desc: [k.word, known(desc)].filter(Boolean).join(': '), techName: known(src.tech || src.staff), labor: money, parts: [], partsCost: 0,
    status: 'delivered', doneAt: now, createdAt: now, fromSide: kind, fromId: src.id,
  }
}

/** ปิดงาน + เปิดใบงานในครั้งเดียว · db ส่งเข้ามาเพื่อทดสอบได้ · คืน id ใบงาน หรือ '' ถ้าไม่มีค่าบริการ */
export async function closeSideJob(db, kind, src, patch, opts) {
  const card = sideJobCard(kind, src, opts)
  // เปิดใบงานก่อน: ถ้าพลาดตรงนี้ งานยังไม่ปิดและกดใหม่ได้ เงินไม่หายเงียบ ๆ
  const id = card ? await db.createDoc('job_cards', card) : ''
  // แพ็กเกจหนึ่งรายการขายได้หลายครั้ง จึงไม่จำเลขใบงานไว้ที่แพ็กเกจ
  await db.updateDocData(SIDE_KIND[kind].col, src.id, { ...patch, ...(id && kind !== 'pack' ? { jobCardId: id } : {}) })
  return id
}
