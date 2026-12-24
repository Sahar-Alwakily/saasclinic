// موقع المحل على الخريطة: إحداثيات + عنوان مكتوب. بدون مفتاح ولا خدمة مدفوعة.
export function cleanLocation(value) {
  if (!value || typeof value !== 'object') return null;
  const lat = Number(value.lat);
  const lng = Number(value.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return {
    lat: Math.round(lat * 1e6) / 1e6,
    lng: Math.round(lng * 1e6) / 1e6,
    address: String(value.address || '').trim().slice(0, 300),
  };
}

export function mapsLink(location) {
  const clean = cleanLocation(location);
  return clean ? `https://www.google.com/maps?q=${clean.lat},${clean.lng}` : '';
}
