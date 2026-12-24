/**
 * sdqScoring.js — แบบประเมินจุดแข็งและจุดอ่อน SDQ (25 ข้อ ฉบับครูประเมิน) ตามเกณฑ์กรมสุขภาพจิต / สพฐ.
 * ตัวเลือกคะแนนดิบ: 0 = ไม่จริง, 1 = ค่อนข้างจริง, 2 = จริงแน่นอน
 * ข้อที่กลับคะแนน (reverse: true): ข้อ 7, 11, 14, 21, 25
 */

export const SDQ_QUESTIONS = [
  { id: 1, domain: 'prosocial', text: 'ห่วงใยความรู้สึกคนอื่น' },
  { id: 2, domain: 'hyper', text: 'อยู่ไม่นิ่ง นั่งนิ่งๆ ไม่ได้' },
  { id: 3, domain: 'emotional', text: 'มักจะบ่นว่าปวดศีรษะ ปวดท้อง หรือไม่สบาย' },
  { id: 4, domain: 'prosocial', text: 'เต็มใจแบ่งปันสิ่งของให้เพื่อน (ขนม ของเล่น ดินสอ เป็นต้น)' },
  { id: 5, domain: 'conduct', text: 'มักจะอาละวาด หรือโมโหร้าย' },
  { id: 6, domain: 'peer', text: 'ค่อนข้างแยกตัว ชอบเล่นคนเดียว' },
  { id: 7, domain: 'conduct', reverse: true, text: 'เชื่อฟัง มักจะทำตามที่ผู้ใหญ่ต้องการ' },
  { id: 8, domain: 'emotional', text: 'กังวลใจหลายเรื่อง ดูวิตกกังวลเสมอ' },
  { id: 9, domain: 'prosocial', text: 'เป็นที่พึ่งได้เวลาที่คนอื่นเสียใจ อารมณ์ไม่ดี หรือไม่สบายใจ' },
  { id: 10, domain: 'hyper', text: 'อยู่ไม่สุข วุ่นวายอย่างมาก' },
  { id: 11, domain: 'peer', reverse: true, text: 'มีเพื่อนสนิทอย่างน้อย 1 คน' },
  { id: 12, domain: 'conduct', text: 'มักจะมีเรื่องทะเลาะวิวาทกับเด็กอื่น หรือรังแกเด็กอื่น' },
  { id: 13, domain: 'emotional', text: 'ดูไม่มีความสุข ท้อแท้ ร้องไห้บ่อย' },
  { id: 14, domain: 'peer', reverse: true, text: 'เป็นที่ชื่นชอบของเพื่อนๆ' },
  { id: 15, domain: 'hyper', text: 'วอกแวกง่าย สมาธิสั้น' },
  { id: 16, domain: 'emotional', text: 'เครียด ไม่ยอมห่างในสถานการณ์ที่ไม่คุ้น ขาดความเชื่อมั่นในตนเอง' },
  { id: 17, domain: 'prosocial', text: 'ใจดีกับเด็กที่เล็กกว่า' },
  { id: 18, domain: 'conduct', text: 'ชอบโกหก หรือขี้โกง' },
  { id: 19, domain: 'peer', text: 'ถูกเด็กคนอื่นล้อเลียนหรือรังแก' },
  { id: 20, domain: 'prosocial', text: 'ชอบอาสาช่วยเหลือคนอื่น (พ่อแม่ ครู เด็กคนอื่น)' },
  { id: 21, domain: 'hyper', reverse: true, text: 'คิดก่อนทำ' },
  { id: 22, domain: 'conduct', text: 'ขโมยของจากที่บ้าน ที่โรงเรียน หรือที่อื่น' },
  { id: 23, domain: 'peer', text: 'เข้ากับผู้ใหญ่ได้ดีกว่าเด็กวัยเดียวกัน' },
  { id: 24, domain: 'emotional', text: 'ขี้กลัว รู้สึกหวาดกลัวได้ง่าย' },
  { id: 25, domain: 'hyper', reverse: true, text: 'ทำงานได้จนเสร็จ มีความตั้งใจในการทำงาน' },
];

export const SDQ_DOMAIN_META = {
  emotional: { label: 'ด้านอารมณ์', maxNormal: 4, maxRisk: 5 },
  conduct: { label: 'ด้านความประพฤติ/เกเร', maxNormal: 2, maxRisk: 3 },
  hyper: { label: 'ด้านพฤติกรรมอยู่ไม่นิ่ง/สมาธิสั้น', maxNormal: 5, maxRisk: 6 },
  peer: { label: 'ด้านความสัมพันธ์กับเพื่อน', maxNormal: 3, maxRisk: 4 },
  prosocial: { label: 'ด้านสัมพันธภาพทางสังคม (จุดแข็ง)', isStrength: true, minNormal: 6 },
};

export function evaluateSdq(answers = {}) {
  const scores = { emotional: 0, conduct: 0, hyper: 0, peer: 0, prosocial: 0 };
  let answeredCount = 0;

  SDQ_QUESTIONS.forEach((q) => {
    const raw = answers[q.id];
    if (raw === undefined || raw === null || raw === '') return;
    answeredCount++;
    const num = Number(raw);
    const val = q.reverse ? 2 - num : num;
    scores[q.domain] += val;
  });

  const totalDifficulties = scores.emotional + scores.conduct + scores.hyper + scores.peer;

  // เกณฑ์รวมพฤติกรรมที่มีปัญหา (ฉบับครูประเมิน): 0-11 ปกติ, 12-15 เสี่ยง, 16-40 มีปัญหา
  let overallResult = 'ยังประเมินไม่ครบ';
  if (answeredCount === 25) {
    if (totalDifficulties <= 11) overallResult = 'ปกติ';
    else if (totalDifficulties <= 15) overallResult = 'เสี่ยง';
    else overallResult = 'มีปัญหา';
  }

  const domainResults = {};
  Object.entries(SDQ_DOMAIN_META).forEach(([key, meta]) => {
    const sc = scores[key];
    if (meta.isStrength) {
      domainResults[key] = sc >= meta.minNormal ? 'มีจุดแข็ง' : 'ควรส่งเสริม';
    } else {
      domainResults[key] = sc <= meta.maxNormal ? 'ปกติ' : sc <= meta.maxRisk ? 'เสี่ยง' : 'มีปัญหา';
    }
  });

  return {
    answeredCount,
    scores,
    domainResults,
    totalDifficulties,
    overallResult,
  };
}
