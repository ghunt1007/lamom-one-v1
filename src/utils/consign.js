/** (v1.0.3292) เงินของรถฝากขาย: ร้านได้ค่าคอมเท่าไหร่ ต้องจ่ายเจ้าของเท่าไหร่ */
export function consignMoney(r) {
  const price = Number(r?.soldAt) || 0, comm = Math.round(price * (Number(r?.commPct) || 0) / 100)
  return { price, comm, toOwner: price - comm }
}
