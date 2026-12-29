# Native Home Screen Widget — LAMOM ONE

## สิ่งที่เพิ่ม
- Android AppWidget ชื่อ LAMOM Executive แสดง Lead ใหม่, งานติดตาม, นัดส่งมอบ และรายการส่งมอบที่ยังต้องกรอกรายได้
- แตะวิดเจ็ตเพื่อเปิดหน้า `/crm/my-day`
- ข้อมูลที่แสดงเป็นตัวเลขรวมเท่านั้น ไม่ส่งชื่อหรือเบอร์โทรลูกค้าไปยังวิดเจ็ต
- หน้าเว็บ/PWA ใน browser ไม่เรียก Native Plugin และยังทำงานได้ตามปกติ

## การอัปเดตข้อมูล
วิดเจ็ตอัปเดตเมื่อผู้ใช้ที่ติดตั้งแอป Android เปิดหน้า My Day และข้อมูลของหน้านั้นถูกคำนวณแล้ว หากยังไม่เคยเปิด My Day หลังติดตั้ง วิดเจ็ตจะแสดงค่าเริ่มต้น 0 พร้อมคำแนะนำให้เปิดแอป
ปัจจุบันยังไม่มี background sync หรือการดึง Firestore จาก widget โดยตรง จึงไม่ควรตีความตัวเลขว่าเป็นข้อมูลสดในขณะที่แอปไม่ได้เปิด

## Build / ทดสอบ
1. `npm ci`
2. `npm test`
3. `npm run build`
4. `npx cap sync android`
5. จากโฟลเดอร์ `android` รัน `gradlew.bat assembleDebug` บน Windows หรือ `./gradlew assembleDebug` บน macOS/Linux
6. ติดตั้ง APK debug บนอุปกรณ์ Android และตรวจสอบว่า LAMOM ONE เปิดได้, ล็อกอินได้, เปิด My Day แล้วตัวเลขวิดเจ็ตเปลี่ยน, แตะวิดเจ็ตแล้วกลับไปหน้า My Day ได้

## เพิ่มวิดเจ็ตบน Huawei
หลังติดตั้ง APK ที่มีการเปลี่ยนแปลงนี้:
1. เปิด LAMOM ONE และล็อกอิน
2. เข้า My Day หนึ่งครั้งเพื่อให้แอปส่งตัวเลขสรุปไปยังวิดเจ็ต
3. กลับหน้า Home ของ Huawei
4. กดค้างพื้นที่ว่างบนหน้า Home แล้วเลือก Widgets / วิดเจ็ต (ชื่อเมนูอาจต่างกันตาม EMUI)
5. ค้นหา LAMOM Executive แล้วลากวางบนหน้า Home
6. หากไม่พบ ให้ตรวจสอบว่า launcher/EMUI อนุญาตวิดเจ็ตจากแอปที่ติดตั้งหรือไม่ และรีสตาร์ต launcher/อุปกรณ์ก่อนลองอีกครั้ง

## ข้อจำกัดและความปลอดภัย
- นี่เป็น Android native widget ไม่ใช่ PWA widget
- ไม่อ่านข้อมูลลูกค้าโดยตรงจาก widget และไม่มีชื่อ/เบอร์โทรใน widget
- ไม่มีการเปลี่ยน Firebase schema หรือ Firestore rules
- ไม่แก้ production deploy, Cloudflare Pages project, Firebase data หรือ secrets
- ต้องทดสอบบน Huawei Mate 80 Pro จริงก่อนยืนยันความเข้ากันได้กับ EMUI 15
