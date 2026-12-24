import React from 'react';
import { Layers, CheckCircle2 } from 'lucide-react';

const MODULE_META = {
  students: {
    phase: 2,
    title: 'ทะเบียนนักเรียนรายบุคคล',
    items: ['ประวัติส่วนตัวและรูปถ่ายนักเรียนลง Google Drive', 'ข้อมูลผู้ปกครอง โทรออกได้ทันที + พิกัดบ้าน Google Maps', 'นำเข้าข้อมูลจำนวนมากจากไฟล์ Excel/CSV', 'จัดการย้ายเข้า-ออก และหน้านักเรียน 360°'],
  },
  attendance: {
    phase: 2,
    title: 'เช็กชื่อมาเรียนและเวลาเรียนรายวัน',
    items: ['เช็กชื่อหน้าแถวบนมือถือจบใน 1 นาที (มา/ขาด/ลาป่วย/ลากิจ/สาย)', 'ตารางบัญชีเรียกชื่อรายเดือนและสรุปร้อยละเวลาเรียน', 'แจ้งเตือนนักเรียนขาดเรียนติดกันเกินเกณฑ์อัตโนมัติ'],
  },
  care: {
    phase: 3,
    title: 'ระบบดูแลช่วยเหลือนักเรียน',
    items: ['บันทึกเยี่ยมบ้านพร้อมถ่ายรูปหลายรูป + ปักหมุดพิกัด GPS', 'ระบบคัดกรองนักเรียน 5 ด้าน (ปกติ/เสี่ยง/มีปัญหา)', 'แบบประเมิน SDQ 25 ข้อ แปลผลอัตโนมัติ', 'ทะเบียนทุนการศึกษาและการส่งต่อช่วยเหลือ'],
  },
  health: {
    phase: 4,
    title: 'สุขภาพและโภชนาการ',
    items: ['ชั่งน้ำหนัก–วัดส่วนสูง พร้อมคำนวณเกณฑ์กรมอนามัยอัตโนมัติ', 'บันทึกยอดอาหารกลางวันและนมโรงเรียนประจำวัน', 'บันทึกตรวจสุขภาพประจำปีและอาการเจ็บป่วย'],
  },
  behavior: {
    phase: 4,
    title: 'พฤติกรรมและกิจกรรมโฮมรูม',
    items: ['บันทึกกิจกรรมโฮมรูมรายสัปดาห์พร้อมแนบรูปภาพ', 'บันทึกพฤติกรรมดีเด่นและพฤติกรรมที่ต้องดูแล', 'บันทึกประวัติการติดต่อสื่อสารผู้ปกครอง'],
  },
  reports: {
    phase: 5,
    title: 'ศูนย์รายงานเอกสาร PDF A4 และ Export Excel',
    items: ['พิมพ์รายงาน A4 ฟอนต์สารบรรณพร้อมหัวโรงเรียนและช่องลงนาม', 'Export ไฟล์ Excel (.xlsx) / CSV ครบทุกโมดูล', 'ระบบเลื่อนชั้นอัตโนมัติ (Rollover Wizard) สำหรับปีการศึกษาใหม่'],
  },
};

export default function ComingSoonPage({ moduleId }) {
  const meta = MODULE_META[moduleId] || { phase: 2, title: 'โมดูลถัดไป', items: [] };
  return (
    <div className="max-w-2xl mx-auto bg-white rounded-3xl border border-slate-200 p-8 text-center shadow-xs">
      <div className="w-14 h-14 mx-auto rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center mb-4">
        <Layers className="w-7 h-7" />
      </div>
      <span className="inline-block text-xs font-medium px-3 py-1 rounded-full bg-amber-50 text-amber-700 border border-amber-200 mb-3">
        กำหนดพัฒนาในเฟสที่ {meta.phase}
      </span>
      <h1 className="font-heading font-bold text-xl text-slate-900 mb-2">{meta.title}</h1>
      <p className="text-sm text-slate-500 mb-6">
        โครงสร้างฐานข้อมูล Google Sheets และโฟลเดอร์ Drive สำหรับโมดูลนี้ถูกเตรียมไว้แล้วในเฟสที่ 1 พร้อมต่อยอดได้ทันทีครับ
      </p>
      <div className="text-left bg-slate-50 rounded-2xl p-4 space-y-2">
        {meta.items.map((item, idx) => (
          <div key={idx} className="flex items-start gap-2.5 text-sm text-slate-700">
            <CheckCircle2 className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
            <span>{item}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
