/**
 * schoolLogo.js — แปลงลิงก์โลโก้โรงเรียน (รองรับทั้งไฟล์อัปโหลด, Google Drive ID, และลิงก์แชร์ Google Drive/URL ทั่วไป)
 */

export function normalizeImageUrl(rawUrl) {
  const url = String(rawUrl || '').trim();
  if (!url) return '';
  if (url.startsWith('data:image/')) return url;

  // แปลงลิงก์แชร์ Google Drive อัตโนมัติ เช่น https://drive.google.com/file/d/FILE_ID/view
  const driveMatch =
    url.match(/drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/) ||
    url.match(/drive\.google\.com\/open\?id=([a-zA-Z0-9_-]+)/) ||
    url.match(/drive\.google\.com\/uc\?.*id=([a-zA-Z0-9_-]+)/);

  if (driveMatch && driveMatch[1]) {
    return `https://drive.google.com/thumbnail?id=${driveMatch[1]}&sz=w400`;
  }
  return url;
}

export function resolveSchoolLogoUrl(schoolInfo = {}) {
  if (!schoolInfo) return '';
  if (schoolInfo.logo_url) return normalizeImageUrl(schoolInfo.logo_url);
  if (schoolInfo.logo_data_url) return schoolInfo.logo_data_url;
  if (schoolInfo.logo_drive_id) {
    return `https://drive.google.com/thumbnail?id=${schoolInfo.logo_drive_id}&sz=w400`;
  }
  return '';
}

/**
 * ย่อขนาดโลโก้โรงเรียนฝั่งเบราว์เซอร์ (คงพื้นหลังโปร่งใสสำหรับไฟล์ PNG)
 */
export function resizeLogoImage(file, maxDim = 320) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('ไม่สามารถอ่านไฟล์ภาพได้'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('ไฟล์ภาพไม่ถูกต้อง'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.round(width * ratio);
          height = Math.round(height * ratio);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        const isPng = file.type === 'image/png' || file.name?.toLowerCase().endsWith('.png');
        resolve({
          dataUrl: isPng ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.88),
          mimeType: isPng ? 'image/png' : 'image/jpeg',
        });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
