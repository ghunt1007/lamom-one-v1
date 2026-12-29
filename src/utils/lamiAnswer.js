// (v1.0.3321) คำตอบทันทีจากข้อมูลจริงของร้าน ชุดเดียวสำหรับทุกที่ที่ถามได้: แผง 🤖 · หน้าถาม LAMI · ทีมผู้ช่วย AI
// เดิมแต่ละหน้าไล่ตัวตอบเอง หน้าถาม LAMI จึงขาดเรื่องเงิน อะไหล่ รายงาน และค่าที่ร้านตั้ง ถามคำถามเดียวกันได้คำตอบคนละแบบ
const quiet = p => p.catch(() => null)

/** คำตอบเรื่องร้าน → { text, next[], go, go2, copy, show } · ไม่มีตัวไหนรู้ = null · raw = คำถามก่อนแปลงคำ */
export async function shopAnswer(q, raw, cust) {
  if (!q) return null
  const pc = await import('./postCheck.js'), post = pc.postCheckAsk(raw) // (v1.0.3232) "ตรวจโพสต์ <ข้อความ>"
  if (post) {
    const [{ postWarnings }, { todayBangkok }] = await Promise.all([import('../pages/marketing/channelsPostSched.js'), import('./format.js')])
    const warns = await postWarnings(post, todayBangkok()).catch(() => null)
    return { text: warns ? pc.postCheckReply(warns, todayBangkok()) : '⚠️ ดึงข้อมูลแคมเปญไม่สำเร็จ ยังตรวจไม่ได้ ลองใหม่อีกครั้งครับ', next: [] }
  }
  const card = await import('./lamiCommandCard.js')
  if (await card.askedOfCustomer(q, cust).catch(() => false)) return null // (v1.0.2942) ถามถึงลูกค้าคนหนึ่ง → ให้สรุปลูกค้าตอบ
  // (v1.0.2993) "ซื้อสดใช้เอกสารอะไร" มีข้อความพร้อมส่งอยู่แล้ว เดิมถูกอ่านเป็นข้อมูลลูกค้า
  const howto = (await import('./saleHowto.js')).howtoAsk(q)
  const tb = await quiet(card.loadShopAsk(q, raw)) || await quiet(card.loadShopFaq(raw)) || (howto && await quiet(card.loadOpsAnswer(q, cust))) ||
    await quiet(card.loadBookingOpen(q, cust)) || await quiet(card.loadShareLinkAnswer(q)) || await quiet(card.loadHolidayAnswer(q)) || await quiet(card.loadOfficeAnswer(q)) ||
    await quiet(card.loadRivalAnswer(q, cust)) || await quiet(card.loadRivalPromoAnswer(q)) || await quiet(card.loadQuoteViewsAnswer(q)) || await quiet(card.loadCallStatsAnswer(q, cust)) ||
    await quiet(card.loadTodayBrief(q, cust)) || await quiet(card.loadAheadBrief(q, cust)) || await quiet(card.loadMonthBrief(q)) || await quiet(card.loadIncomeBrief(q)) ||
    await quiet(card.loadTeamBrief(q, cust)) || await quiet(card.loadQuoteAnswer(q)) || await quiet(card.loadOpsAnswer(q, cust)) || await quiet(card.loadCarPick(q)) ||
    await quiet(card.loadStockAnswer(q)) || await quiet(card.loadFinDocsAnswer(q, cust)) || await quiet(card.loadPayAnswer(q, cust)) || await quiet(card.loadPromoAnswer(q)) || await quiet(card.loadModelAnswer(q))
  return tb ? { ...tb, next: Array.isArray(tb.next) ? tb.next : [] } : null // (v1.0.2565) คำตอบบางแบบไม่มีปุ่มถามต่อ
}

/** ขอให้ช่วยคิดหรือเขียนโพสต์ แคปชัน สคริปต์ = งานเขียน ไม่ใช่คำถามข้อมูล (เดิม "ช่วยคิดโพสต์ชวนทดลองขับ" ได้รายการนัดทดลองขับ) */
export const isWriting = t => /^(?:ช่วย|ขอ|ลอง)*\s*(?:คิด|เขียน|แต่ง|ร่าง|ทำ)\s*(?:โพสต์|โพส|แคปชั่?น|คอนเทนต์|สคริปต์|คำโฆษณา|ข้อความโฆษณา)/.test(String(t || '').trim())

/** ถามต่อจากคำถามก่อน + แปลงคำ → { raw, q } · ขอให้เขียนข้อความส่งลูกค้า = q ว่าง (ให้ AI เขียน) */
export async function readAsk(text, prev = '') {
  const raw = (await import('./lamiFollow.js')).followUpAsk(text, prev) || text
  const q = (await import('./queryNormalize.js')).normalizeQuery(raw)
  return { raw, q: isWriting(raw) || (await import('./draftTemplates.js')).isMsgAsk(q) ? '' : q }
}

const listed = (intro, cmds) => [intro, ...cmds.map(c => `• ${c.label}${c.desc ? ' — ' + c.desc : ''}`)].join('\n')

/** คำตอบแบบข้อความล้วนสำหรับหน้าที่ไม่มีการ์ดคำสั่ง (ทีมผู้ช่วย AI) → { text, next[], go } | null */
export async function plainAnswer(text, prev = '') {
  const card = await import('./lamiCommandCard.js'), cust = card.visibleCustomersForCommands().catch(() => [])
  const { raw, q } = await readAsk(text, prev)
  if (!q) return null
  const tb = await shopAnswer(q, raw, cust)
  if (tb) return { text: tb.text, next: tb.next, go: tb.go }
  const br = await quiet(card.loadCustomerBrief(q, cust))
  if (br) return { text: br.text, next: [] }
  const l = await quiet(card.loadBookingListCommands(q, cust)) || await quiet(card.loadListCommands(q, cust))
  if (l) return { text: listed(l.intro, l.cmds), next: [] }
  if ((await import('./callList.js')).isCallListQuestion(q)) { const c = await card.loadCallListCommands(cust).catch(() => []); return { text: listed(card.callListIntro(c), c), next: [] } }
  return null
}
