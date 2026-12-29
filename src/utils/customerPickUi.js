// (v1.0.1990) ช่องแนะนำลูกค้าเดิมใต้ช่องชื่อ/เบอร์ — ใช้ร่วมกันหลายฟอร์ม (นัดติดตาม, ทดลองขับ …)
// attachCustomerPicker({ nameEl, phoneEl, box, load, onPick }) · load() คืน Promise<customers[]> (โหลดครั้งแรกตอนพิมพ์)
// คืน { get id(), list() } — id = ลูกค้าที่เลือก (null = ยังไม่ได้เลือก) · list() = รายชื่อที่โหลดแล้ว (ไว้ผูกด้วยเบอร์ตอนบันทึก)
import { matchCustomers, customerFullName } from './customerPick.js'
import { escHtml } from './escape.js'

export function attachCustomerPicker({ nameEl, phoneEl, box, load, onPick } = {}) {
  if (nameEl) nameEl.dataset.cp = '1' // ฟอร์มนี้มีตัวเลือกลูกค้าของตัวเอง smartFormUi ไม่ต้องขึ้นซ้ำ
  let id = null, cache = null, tm = null
  const get = () => cache ? Promise.resolve(cache) : Promise.resolve(load?.()).then(r => (cache = r || [])).catch(() => (cache = []))
  const hide = () => { box.style.display = 'none'; box.innerHTML = '' }
  const linked = c => {
    box.style.display = ''
    box.innerHTML = `<span class="cp-linked">🔗 ผูกกับลูกค้า <b>${escHtml(customerFullName(c))}</b>${c.phone ? ' · ' + escHtml(c.phone) : ''}</span> <button type="button" class="btn btn-xs btn-ghost cp-unlink">ไม่ใช่คนนี้</button>`
    box.querySelector('.cp-unlink').addEventListener('click', () => { id = null; hide() })
  }
  const suggest = async txt => {
    if (id) return
    const rows = matchCustomers(await get(), txt, 4)
    if (id) return
    if (!rows.length) return hide()
    box.style.display = ''
    box.innerHTML = '<div class="cp-h">👤 ลูกค้าเดิม — กดเพื่อผูกกับลูกค้า</div>' + rows.map(c => `<button type="button" class="cp-i" data-cid="${escHtml(c.id)}"><b>${escHtml(customerFullName(c))}</b>${c.phone ? ' · ' + escHtml(c.phone) : ''}${c.interestedModel ? ' · ' + escHtml(c.interestedModel) : ''}</button>`).join('')
    box.querySelectorAll('[data-cid]').forEach(b => b.addEventListener('click', () => {
      const c = (cache || []).find(x => x.id === b.dataset.cid); if (!c) return
      id = c.id
      if (nameEl) nameEl.value = customerFullName(c)
      if (phoneEl && c.phone) phoneEl.value = c.phone
      linked(c); onPick?.(c)
    }))
  }
  const deb = e => { clearTimeout(tm); const v = e.target.value; tm = setTimeout(() => suggest(v), 200) }
  nameEl?.addEventListener('input', deb)
  phoneEl?.addEventListener('input', deb)
  hide()
  // use: เปิดฟอร์มแก้ของเดิมที่ผูกลูกค้าไว้แล้ว ให้ยังผูกคนเดิม
  return { get id() { return id }, use: c => { id = c?.id || null; id ? linked(c) : hide() }, list: () => cache || [] }
}
