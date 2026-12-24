/**
 * healthScoring.js — คำนวณอายุ (เดือน), ดัชนีมวลกาย (BMI) และแปลผลเกณฑ์การเจริญเติบโตเด็กไทย (กรมอนามัย)
 */

export function calcAgeMonths(dobIso) {
  if (!dobIso) return null;
  const dob = new Date(dobIso);
  if (isNaN(dob.getTime())) return null;
  const now = new Date();
  let months = (now.getFullYear() - dob.getFullYear()) * 12 + (now.getMonth() - dob.getMonth());
  if (now.getDate() < dob.getDate()) months -= 1;
  return Math.max(0, months);
}

/**
 * เกณฑ์ BMI ตามอายุ (ปี) สำหรับเด็กวัยอนุบาล–มัธยมต้น (อ้างอิงเกณฑ์กรมอนามัยโดยประมาณ)
 * คืนค่า: { bmi, status: 'ผอม' | 'ค่อนข้างผอม' | 'สมส่วน' | 'ท้วม' | 'เริ่มอ้วน' | 'อ้วน' }
 */
export function evaluateChildGrowth(weightKg, heightCm, dobIso) {
  const w = Number(weightKg);
  const h = Number(heightCm);
  if (!w || !h || w <= 0 || h <= 40) {
    return { bmi: null, status: '' };
  }
  const hm = h / 100;
  const bmi = Math.round((w / (hm * hm)) * 10) / 10;

  const ageMonths = calcAgeMonths(dobIso);
  const ageYears = ageMonths !== null ? ageMonths / 12 : 8;

  // เกณฑ์เส้นแบ่ง BMI ปรับตามช่วงอายุเด็กไทย (4–15 ปี)
  const shift = ageYears < 6 ? -0.6 : ageYears < 9 ? 0 : ageYears < 12 ? 1.2 : 2.5;
  const tThin = 13.5 + shift;
  const tSlightlyThin = 14.3 + shift;
  const tOver = 17.8 + shift;
  const tPreObese = 19.5 + shift;
  const tObese = 21.5 + shift;

  let status = 'สมส่วน';
  if (bmi < tThin) status = 'ผอม';
  else if (bmi < tSlightlyThin) status = 'ค่อนข้างผอม';
  else if (bmi < tOver) status = 'สมส่วน';
  else if (bmi < tPreObese) status = 'ท้วม';
  else if (bmi < tObese) status = 'เริ่มอ้วน';
  else status = 'อ้วน';

  return { bmi, status, ageMonths };
}

export function growthBadgeClass(status) {
  if (status === 'สมส่วน') return 'bg-emerald-100 text-emerald-800 border-emerald-200';
  if (status === 'ผอม' || status === 'อ้วน') return 'bg-rose-100 text-rose-800 border-rose-200';
  if (status === 'ค่อนข้างผอม' || status === 'ท้วม' || status === 'เริ่มอ้วน') {
    return 'bg-amber-100 text-amber-800 border-amber-200';
  }
  return 'bg-slate-100 text-slate-500 border-slate-200';
}
