# ระบบธุรการชั้นเรียนแบบครบวงจร — โรงเรียนบ้านดอนมุยหนองแฝก

สถาปัตยกรรม: **GitHub + Netlify (React + Vite + Tailwind CSS + PWA + Netlify Functions Proxy) + Google Apps Script (Google Sheets & Google Drive Backend)**

## ฟีเจอร์ครบสมบูรณ์ทั้ง 5 เฟส
1. **ยืนยันตัวตนและตั้งค่าระบบ:** ล็อกอินเลือกชื่อครู + รหัส PIN 4–6 หลัก (SHA-256 + Salt + ล็อกเมื่อผิดเกิน 5 ครั้ง), แยกสิทธิ์ครูประจำชั้น / ผู้บริหาร / แอดมิน, ตั้งค่าระดับชั้นและห้องเรียนได้เองอย่างยืดหยุ่น
2. **ทะเบียนนักเรียน + เช็กชื่อรายวัน + Dashboard:** นำเข้าข้อมูลนักเรียนทั้งโรงเรียนจากไฟล์ **DMC (`.xlsx`)** โดยข้ามแถววันที่และจับคู่ทุกคอลัมน์อัตโนมัติ, เช็กชื่อหน้าแถวบนมือถือ, สรุปเวลาเรียนรายเดือน, แจ้งเตือนภายในเว็บ
3. **ระบบดูแลช่วยเหลือนักเรียน:** บันทึกเยี่ยมบ้าน (ดึงพิกัด GPS + อัปโหลดหลายรูปลง Drive + ผู้บริหารกดรับทราบ), คัดกรอง 5 ด้าน, แบบประเมิน **SDQ 25 ข้อ** แปลผลอัตโนมัติ, ทะเบียนทุนการศึกษา
4. **สุขภาพ–โภชนาการ + พฤติกรรม–โฮมรูม + โปรไฟล์ 360°:** ชั่งน้ำหนัก–วัดส่วนสูงคำนวณเกณฑ์กรมอนามัยทั้งห้อง, อาหารกลางวัน–นมโรงเรียน, โฮมรูม, พฤติกรรมดี/ต้องดูแล, ติดต่อผู้ปกครอง และหน้านักเรียน 360°
5. **ศูนย์รายงาน A4 / Export Excel + เลื่อนชั้นอัตโนมัติ (Rollover) + PWA:** พิมพ์เอกสารจัดหน้า A4 ฟอนต์สารบรรณพร้อมหัวโรงเรียนและช่องลงนาม 3 ช่อง, Export `.xlsx`, ตัวช่วยเลื่อนชั้นอัตโนมัติขึ้นปีการศึกษาใหม่, และรองรับ Add to Home Screen บนมือถือ/ไอแพด

---

## เปิดดูตัวอย่างทันที (ไม่ต้องรันเซิร์ฟเวอร์)
ดับเบิลคลิกไฟล์ **`index_preview.html`** (รหัส PIN ทดสอบทุกบัญชี: **`123456`**) — สามารถอัปโหลดไฟล์ DMC `.xlsx` จริง, เช็กชื่อ, ทำ SDQ, พิมพ์ A4 และ Export Excel ทดสอบได้ทันที

---

## คู่มือติดตั้งใช้งานจริง (Production Deployment)

### ขั้นที่ 1: ติดตั้งหลังบ้าน Google Apps Script (`gas-backend/`)
1. เข้าไปที่ [script.google.com](https://script.google.com) สร้างโปรเจกต์ใหม่ชื่อ `ระบบธุรการชั้นเรียน_โรงเรียนบ้านดอนมุยหนองแฝก`
2. สร้างไฟล์ `.gs` ให้ครบทั้ง **10 ไฟล์** แล้วคัดลอกโค้ดจากโฟลเดอร์ `gas-backend/` ไปวาง:
   - `Code.gs`
   - `SetupService.gs`
   - `AuthService.gs`
   - `AdminService.gs`
   - `DriveService.gs`
   - `StudentService.gs`
   - `AttendanceService.gs`
   - `CareService.gs`
   - `HealthBehaviorService.gs`
   - `RolloverService.gs`
3. เปิดไฟล์ `SetupService.gs` เลือกฟังก์ชัน **`setupInitialDatabase`** แล้วกด **Run** (อนุญาตสิทธิ์เข้าถึง Google Sheets และ Google Drive)
4. ดู **Execution Log** ด้านล่างแล้วคัดลอกค่า **`GAS_API_SECRET`** เก็บไว้ (PIN แอดมินเริ่มต้นคือ `123456`)
5. กด **Deploy → New deployment → Web app**:
   - Execute as: **Me**
   - Who has access: **Anyone**
   - คัดลอก **Web app URL** เก็บไว้

### ขั้นที่ 2: นำโค้ดขึ้น GitHub และ Deploy บน Netlify
1. อัปโหลดโฟลเดอร์โปรเจกต์นี้ทั้งหมดขึ้น Repository บน **GitHub**
2. เข้าสู่ระบบ **Netlify → Add new site → Import an existing project** เลือก Repository จาก GitHub (Netlify จะอ่าน `netlify.toml` อัตโนมัติ)
3. ไปที่ **Site configuration → Environment variables** เพิ่ม 2 ค่า:
   - `GAS_WEBAPP_URL` = Web app URL จากขั้นที่ 1
   - `GAS_API_SECRET` = รหัสลับจาก Execution Log ขั้นที่ 1
4. กด **Trigger deploy** — เปิดลิงก์เว็บใช้งานได้ทั้งโรงเรียนทั้งบนคอมพิวเตอร์ แท็บเล็ต และมือถือ (กด "เพิ่มลงหน้าจอโฮม" เพื่อใช้เหมือนแอปได้ทันที)
