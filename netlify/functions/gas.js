/**
 * Netlify Serverless Function Proxy -> Google Apps Script Web App
 * Endpoint: POST /api/gas (mapped via netlify.toml)
 * - ซ่อน GAS_WEBAPP_URL และ GAS_API_SECRET ไว้ฝั่ง Server
 * - จัดการ Redirect 302 ของ Google Apps Script และ CORS ให้อัตโนมัติ
 */

export async function handler(event) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers, body: '' };
  }

  if (event.httpMethod !== 'POST') {
    return {
      statusCode: 405,
      headers,
      body: JSON.stringify({ ok: false, error: 'Method Not Allowed' }),
    };
  }

  const gasUrl = process.env.GAS_WEBAPP_URL;
  const gasSecret = process.env.GAS_API_SECRET || '';

  if (!gasUrl) {
    return {
      statusCode: 503,
      headers,
      body: JSON.stringify({
        ok: false,
        code: 'GAS_NOT_CONFIGURED',
        error: 'ยังไม่ได้ตั้งค่า GAS_WEBAPP_URL ใน Netlify Environment Variables',
      }),
    };
  }

  try {
    const incoming = JSON.parse(event.body || '{}');
    const upstreamPayload = {
      action: incoming.action,
      payload: incoming.payload || {},
      token: incoming.token || '',
      apiSecret: gasSecret,
    };

    const response = await fetch(gasUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(upstreamPayload),
      redirect: 'follow',
    });

    const text = await response.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      return {
        statusCode: 502,
        headers,
        body: JSON.stringify({
          ok: false,
          code: 'INVALID_UPSTREAM_JSON',
          error: 'Google Apps Script ตอบกลับไม่ใช่ JSON (ตรวจสอบสิทธิ์ Deploy เป็น Anyone)',
        }),
      };
    }

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify(data),
    };
  } catch (err) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({
        ok: false,
        code: 'PROXY_ERROR',
        error: err?.message || 'เกิดข้อผิดพลาดในการเชื่อมต่อ Google Apps Script',
      }),
    };
  }
}
