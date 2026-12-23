/** Pure winback helpers shared by Cloud Functions, the client and unit tests. No Firebase imports. */

/** Local 9-digit key used in campaign targetIds / usedBy / opt-outs. */
export function normalizePhoneKey(phone) {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if ((d.startsWith('970') || d.startsWith('972')) && d.length >= 12) return d.slice(-9);
  if (d.startsWith('0')) return d.replace(/^0+/, '').slice(-9);
  return d.length >= 9 ? d.slice(-9) : d;
}

/**
 * WhatsApp digits (no +). Local 05x / bare 9-digit numbers become 972…,
 * 00972/00970 and 9720… are repaired, short junk returns ''.
 */
export function waDigits(phone) {
  let d = String(phone || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('00')) d = d.slice(2);
  if ((d.startsWith('972') || d.startsWith('970')) && d[3] === '0' && d.length === 13) {
    d = d.slice(0, 3) + d.slice(4);
  }
  if ((d.startsWith('972') || d.startsWith('970')) && d.length === 12) return d;
  if (d.startsWith('0') && d.length === 10) return `972${d.slice(1)}`;
  if (d.length === 9 && d.startsWith('5')) return `972${d}`;
  // Other international numbers already carrying a country code.
  if (!d.startsWith('0') && d.length >= 11 && d.length <= 15) return d;
  return '';
}

/** Recipient E.164 from any stored format; '' when unusable. Senders stay strict (toE164). */
export function recipientE164(phone) {
  const digits = waDigits(phone);
  return digits ? `+${digits}` : '';
}

/** Every key/format an opt-out or customer record may be stored under. */
export function phoneVariants(phone) {
  const key = normalizePhoneKey(phone);
  const full = waDigits(phone);
  return [...new Set([
    key,
    full,
    full ? `+${full}` : '',
    key.length === 9 ? `0${key}` : '',
    String(phone || '').trim(),
  ].filter(Boolean))];
}

export function discountLabel(offer) {
  if (!offer) return '';
  const value = Number(offer.value || 0);
  if (!(value > 0)) return '';
  return offer.discountType === 'percent' ? `خصم ${value}%` : `خصم ${value} ₪`;
}

/** End of the expiry day (local clinic date string YYYY-MM-DD), or null when unset. */
export function offerExpiryEnd(offer) {
  const raw = String(offer?.expiresAt || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return null;
  const end = new Date(`${raw}T23:59:59.999`);
  return Number.isNaN(end.getTime()) ? null : end.getTime();
}

/** Returns an Arabic error string, or null when the offer may be approved. */
export function validateOfferForApprove(offer, now = Date.now()) {
  const value = Number(offer?.value);
  if (offer?.discountType === 'percent') {
    if (!Number.isFinite(value) || value < 1 || value > 100) return 'نسبة الخصم لازم تكون بين 1 و100';
  } else if (offer?.discountType === 'amount') {
    if (!Number.isFinite(value) || value <= 0) return 'قيمة الخصم لازم تكون أكبر من صفر';
  } else {
    return 'نوع الخصم غير معروف';
  }
  const end = offerExpiryEnd(offer);
  if (offer?.expiresAt && end == null) return 'تاريخ انتهاء العرض غير صالح';
  if (end != null && end < now) return 'العرض منتهي، ما بينفع نوافق عليه';
  return null;
}

const round2 = (n) => Math.round(Number(n || 0) * 100) / 100;

export function calcDiscount(basePrice, offer) {
  const base = Math.max(0, round2(basePrice));
  const value = Number(offer?.value || 0);
  let discount = 0;
  if (base > 0 && value > 0) {
    discount = offer.discountType === 'percent'
      ? base * (Math.min(value, 100) / 100)
      : Math.min(value, base);
  }
  discount = Math.min(round2(discount), base);
  return { basePrice: base, discountAmount: discount, finalPrice: round2(base - discount) };
}

/**
 * Decides whether a booking through ?wb=<campaignId> earns the discount.
 * Pure: claim/one-use is enforced by the caller with a transaction.
 */
export function evaluateWinbackDiscount({ campaign, offer, serviceId, service, phone, now = Date.now() }) {
  const phoneKey = normalizePhoneKey(phone);
  const base = { eligible: false, phoneKey, offerId: offer?.id || campaign?.offerId || '' };
  if (!campaign) return { ...base, reason: 'campaign_not_found' };
  if (campaign.status !== 'active') return { ...base, reason: 'campaign_not_active' };
  if (!offer) return { ...base, reason: 'no_offer' };
  if (offer.adminApproved !== true) return { ...base, reason: 'not_approved' };
  if (validateOfferForApprove(offer, now)) return { ...base, reason: 'offer_invalid_or_expired' };
  if (offer.serviceId && offer.serviceId !== serviceId) return { ...base, reason: 'service_mismatch' };
  const targets = (campaign.targetIds || []).map(normalizePhoneKey);
  if (!phoneKey || !targets.includes(phoneKey)) return { ...base, reason: 'not_target' };
  const calc = calcDiscount(Number(service?.price), offer);
  if (!(calc.basePrice > 0) || !(calc.discountAmount > 0)) return { ...base, reason: 'no_price', ...calc };
  return {
    ...base,
    eligible: true,
    reason: 'ok',
    ...calc,
    discountType: offer.discountType,
    discountValue: Number(offer.value),
    discountLabel: discountLabel(offer),
    offerTitle: String(offer.title || ''),
    expiresAt: offer.expiresAt || '',
  };
}

/** Root multi-path update entries for leaf fields only — never replaces the parent node. */
export function leafPatch(prefix, fields) {
  const out = {};
  Object.entries(fields || {}).forEach(([key, value]) => {
    if (value !== undefined) out[`${prefix}/${key}`] = value;
  });
  return out;
}

const WEEKDAYS_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

export function formatSlotLabel(slot) {
  if (!slot?.date) return '';
  const d = new Date(`${slot.date}T12:00:00`);
  const day = Number.isNaN(d.getTime()) ? slot.date : `${WEEKDAYS_AR[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`;
  return slot.time ? `${day} الساعة ${slot.time}` : day;
}

export function formatSlots(slots) {
  return (slots || []).slice(0, 3).map(formatSlotLabel).filter(Boolean).join('، ');
}

/** Concise {{3}} for the winback template: service + offer + slots. */
export function winbackVar3({ serviceTitle, offer, slots }) {
  const parts = [];
  if (serviceTitle) parts.push(`اشتقنالك بجلسة ${serviceTitle}`);
  const label = discountLabel(offer);
  if (offer?.adminApproved && label) {
    parts.push(`عرض «${offer.title || 'رجوع'}»: ${label}${offer.expiresAt ? ` حتى ${String(offer.expiresAt).slice(0, 10)}` : ''}`);
  }
  const slotText = formatSlots(slots);
  if (slotText) parts.push(`أوقات فاضية: ${slotText}`);
  return parts.join(' · ').slice(0, 180) || 'زيارة سابقة';
}

/**
 * Full manual (wa.me) body. One booking link only, carrying ?wb= so the
 * discount is applied server-side; no fake code line.
 */
export function buildWinbackMessage({ clinicName, clinicId, campaignId, journey, offer, slots, services, origin = '', variant = 'A' }) {
  const name = journey?.firstName || journey?.displayName || 'عزيزتي';
  const svc = (services || []).find((s) => s.id === journey?.lastServiceId || s.title === journey?.lastService)
    || (offer?.serviceId ? (services || []).find((s) => s.id === offer.serviceId) : null);
  const serviceTitle = svc?.title || journey?.lastService || '';
  const bookUrl = `${origin}/book/${clinicId || ''}${campaignId ? `?wb=${campaignId}` : ''}`;
  const label = discountLabel(offer);
  const lines = [
    `مرحباً ${name}،`,
    variant === 'B'
      ? `معك ${clinicName || 'العيادة'}، مرّ وقت على آخر زيارة وحابين نشوفك كمان مرة.`
      : `تواصل من ${clinicName || 'العيادة'}، مرّ وقت على آخر زيارة${serviceTitle ? ` (${serviceTitle})` : ''} وحابين نحجزلك موعد.`,
  ];
  if (offer?.adminApproved && label) {
    lines.push(`عرض رجوع إلك: «${offer.title || 'عرض الرجوع'}» — ${label}${serviceTitle ? ` على ${serviceTitle}` : ''}${offer.expiresAt ? `، صالح حتى ${String(offer.expiresAt).slice(0, 10)}` : ''}. الخصم بينحسب لحاله لما تحجزي من الرابط.`);
  }
  const slotText = formatSlots(slots);
  if (slotText) lines.push(`أوقات فاضية قريبة: ${slotText}.`);
  lines.push(`للحجز: ${bookUrl}`);
  return {
    body: lines.join('\n'),
    bookUrl,
    serviceTitle,
    discountLabel: offer?.adminApproved ? label : '',
    var3: winbackVar3({ serviceTitle, offer, slots }),
  };
}

/** Validates/bounds a guest product order; prices are recomputed by the caller from DB. */
export function validateProductOrderInput(data) {
  const clinicId = String(data?.clinicId || '').trim();
  const name = String(data?.customer?.name || data?.name || '').trim().slice(0, 80);
  const phone = String(data?.customer?.phone || data?.phone || '').trim().slice(0, 40);
  const address = String(data?.customer?.address || data?.address || '').trim().slice(0, 300);
  const idempotencyKey = String(data?.idempotencyKey || '').replace(/[.#$[\]/]/g, '').slice(0, 80);
  if (!/^[A-Za-z0-9_-]{3,80}$/.test(clinicId)) return { error: 'clinicId غير صالح' };
  if (name.length < 2) return { error: 'الاسم مطلوب' };
  if (phone.replace(/\D/g, '').length < 7 || phone.replace(/\D/g, '').length > 15) return { error: 'رقم الهاتف غير صالح' };
  if (!address) return { error: 'العنوان مطلوب' };
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(idempotencyKey)) return { error: 'مفتاح الطلب غير صالح' };
  const rawItems = Array.isArray(data?.items) ? data.items : [];
  if (!rawItems.length || rawItems.length > 20) return { error: 'السلة غير صالحة' };
  const byId = new Map();
  for (const item of rawItems) {
    const id = String(item?.id || '').replace(/[.#$[\]/]/g, '').slice(0, 80);
    const qty = Number(item?.qty);
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) return { error: 'منتج غير صالح' };
    if (!Number.isInteger(qty) || qty < 1 || qty > 20) return { error: 'الكمية غير صالحة' };
    byId.set(id, Math.min(20, (byId.get(id) || 0) + qty));
  }
  return {
    value: {
      clinicId,
      customer: { name, phone, address },
      items: [...byId.entries()].map(([id, qty]) => ({ id, qty })),
      idempotencyKey,
    },
  };
}
