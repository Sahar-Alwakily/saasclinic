import crypto from 'node:crypto';
import { getDatabase, ServerValue } from 'firebase-admin/database';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import {
  appendHistory,
  bookableSlots,
  bookedSlotKeys,
  BOOKABLE_STATUSES,
  claimSlot,
  cleanText,
  isFutureBookingSlot,
  makeToken,
  mergeAptSettings,
  releaseSlot,
  slotKey,
  validatePublicAppointmentInput,
} from './shared/appointmentCore.js';
import {
  evaluateWinbackDiscount,
  leafPatch,
  normalizePhoneKey,
  phoneVariants,
  validateProductOrderInput,
} from './shared/winbackCore.js';

const db = () => getDatabase();

function pathKey(value, max = 100) {
  return String(value || '').replace(/[.#$[\]/]/g, '').slice(0, max);
}

function assertClinicId(clinicId) {
  const clean = pathKey(clinicId, 80);
  if (!/^[A-Za-z0-9_-]{3,80}$/.test(clean)) {
    throw new HttpsError('invalid-argument', 'clinicId غير صالح');
  }
  return clean;
}

function assertToken(token) {
  const clean = pathKey(token, 100);
  if (!/^[A-Za-z0-9_-]{8,100}$/.test(clean)) {
    throw new HttpsError('invalid-argument', 'الرابط غير صالح');
  }
  return clean;
}

function relativeManageUrl(clinicId, token) {
  return `/book/${clinicId}/manage/${token}`;
}

async function loadClinicData(clinicId, { requirePublished = false } = {}) {
  const refs = await Promise.all([
    db().ref(`clinics/${clinicId}/info`).get(),
    db().ref(`clinics/${clinicId}/appointmentSettings`).get(),
    db().ref(`clinics/${clinicId}/scheduleSettings`).get(),
    db().ref(`clinics/${clinicId}/branches`).get(),
    db().ref(`clinics/${clinicId}/services`).get(),
  ]);
  const info = refs[0].val() || {};
  if (!refs[0].exists()) throw new HttpsError('not-found', 'العيادة غير موجودة');
  if (requirePublished && (info.isActive === false || info.websitePublished === false)) {
    throw new HttpsError('failed-precondition', 'الحجز غير متاح حالياً');
  }
  return {
    info,
    settings: mergeAptSettings(refs[1].val()),
    schedules: refs[2].val() || {},
    branches: refs[3].val() || {},
    services: refs[4].val() || {},
  };
}

function branchAllowed(info, branches, branchId) {
  const real = Object.entries(branches).filter(([, b]) => b && (b.name || b.address || b.phone));
  if (real.some(([id]) => id === branchId)) return true;
  const hasClinicPlace = Boolean(String(info.address || '').trim() || String(info.phone || info.whatsapp || '').trim());
  return real.length === 0 && branchId === 'main' && hasClinicPlace;
}

async function assertSlotAvailable({ clinicId, branchId, specialistId, date, time, schedules, settings, excludeId = '' }) {
  const slots = bookableSlots(schedules, branchId, specialistId, date, settings);
  if (!slots.includes(time)) throw new HttpsError('invalid-argument', 'هذا الوقت غير متاح للحجز');
  if (!isFutureBookingSlot(date, time)) throw new HttpsError('failed-precondition', 'انتهت مهلة هذا الوقت');
  const key = slotKey(branchId, specialistId, date, time);
  const booked = await bookedSlotKeys(clinicId, excludeId);
  if (booked.includes(key)) throw new HttpsError('failed-precondition', 'هذا الوقت محجوز');
  return key;
}

async function resolveManagedAppointment(clinicId, token) {
  const tokenSnap = await db().ref(`clinics/${clinicId}/manageTokens/${token}`).get();
  const aptId = pathKey(tokenSnap.val()?.appointmentId, 100);
  if (!aptId) throw new HttpsError('not-found', 'الرابط غير صالح أو انتهت صلاحيته');
  const aptSnap = await db().ref(`clinics/${clinicId}/appointments/${aptId}`).get();
  if (!aptSnap.exists()) throw new HttpsError('not-found', 'الموعد غير موجود');
  return { aptId, apt: { id: aptId, ...aptSnap.val() } };
}

async function managedView(clinicId, token) {
  const { aptId, apt } = await resolveManagedAppointment(clinicId, token);
  const [infoSnap, settingsSnap, schedulesSnap] = await Promise.all([
    db().ref(`clinics/${clinicId}/info`).get(),
    db().ref(`clinics/${clinicId}/appointmentSettings`).get(),
    db().ref(`clinics/${clinicId}/scheduleSettings`).get(),
  ]);
  const info = infoSnap.val() || {};
  return {
    ok: true,
    clinic: { name: info.name || '', primaryColor: info.primaryColor || '' },
    settings: mergeAptSettings(settingsSnap.val()),
    schedules: schedulesSnap.val() || {},
    bookedKeys: await bookedSlotKeys(clinicId, aptId),
    apt,
  };
}

// Leaf paths only: a partial object at meta/clinics/{id} in a root update wipes the whole node.
function metaLeafPatch(clinicId, fields) {
  return leafPatch(`meta/clinics/${clinicId}`, fields);
}

function bookingMetaPatch(clinicId, now = Date.now()) {
  return metaLeafPatch(clinicId, { bookingCount: ServerValue.increment(1), lastActivityAt: now });
}

// ملف الزبون بينعمل مع الموعد إذا ما كان موجودًا: المطابقة برقم الهاتف
// بصيغه المختلفة، وبدون رقم بالاسم الكامل. الكتابة نفسها بتصير ضمن
// تحديث الموعد، فإذا فشل الحجز ما بينترك ملف يتيم.
async function customerPatchForAppointment(clinicId, name, phone, now = Date.now()) {
  const fullName = String(name || '').trim().replace(/\s+/g, ' ');
  if (!fullName) return { customerId: '', patch: {} };
  const phoneKey = normalizePhoneKey(phone);
  if (phoneKey) {
    const snapshots = await Promise.all(
      phoneVariants(phone).map((variant) => db().ref(`clinics/${clinicId}/customers`)
        .orderByChild('phone').equalTo(variant).limitToFirst(1).get()),
    );
    for (const snap of snapshots) {
      if (snap.exists()) return { customerId: Object.keys(snap.val() || {})[0] || '', patch: {} };
    }
  } else {
    const snap = await db().ref(`clinics/${clinicId}/customers`).get();
    const existing = Object.entries(snap.val() || {}).find(([, customer]) => (
      [customer?.firstName, customer?.lastName].filter(Boolean).join(' ').trim().replace(/\s+/g, ' ') === fullName
    ));
    if (existing) return { customerId: existing[0], patch: {} };
  }
  const [firstName, ...rest] = fullName.split(' ');
  const customerId = db().ref(`clinics/${clinicId}/customers`).push().key;
  return {
    customerId,
    patch: {
      [`clinics/${clinicId}/customers/${customerId}`]: {
        firstName,
        lastName: rest.join(' '),
        phone: String(phone || '').trim(),
        birthDate: '',
        idNumber: '',
        gender: '',
        medicalInfo: {},
        sessions: [],
        treatments: {},
        source: 'appointment',
        createdAt: now,
        updatedAt: now,
      },
    },
  };
}

/** Basic anonymous abuse control (same pattern as groupOffers). */
async function consumeRateLimit(scope, fingerprintParts, max, windowMs) {
  const fingerprint = crypto.createHash('sha256').update(fingerprintParts.join(':')).digest('hex');
  const ref = db().ref(`platform/rateLimits/${scope}/${fingerprint}`);
  const now = Date.now();
  const current = (await ref.get()).val() || {};
  if (current.expiresAt > now && Number(current.count || 0) >= max) {
    throw new HttpsError('resource-exhausted', 'تم تسجيل عدة محاولات. حاول لاحقاً');
  }
  await ref.transaction((value) => {
    const prev = value && value.expiresAt > now ? value : { count: 0, expiresAt: now + windowMs };
    return { count: Number(prev.count || 0) + 1, expiresAt: prev.expiresAt, updatedAt: now };
  });
}

async function loadWinback(clinicId, campaignId) {
  if (!campaignId) return { campaign: null, offer: null };
  const campSnap = await db().ref(`clinics/${clinicId}/winbackCampaigns/${campaignId}`).get();
  if (!campSnap.exists()) return { campaign: null, offer: null };
  const campaign = { id: campaignId, ...campSnap.val() };
  let offer = null;
  if (campaign.offerId) {
    const offerSnap = await db().ref(`clinics/${clinicId}/winbackOffers/${campaign.offerId}`).get();
    if (offerSnap.exists()) offer = { id: campaign.offerId, ...offerSnap.val() };
  }
  return { campaign, offer };
}

/** Public visitors only receive occupied slot keys, never patient records. */
export const getPublicBookingAvailability = onCall(async (request) => {
  const clinicId = assertClinicId(request.data?.clinicId);
  await loadClinicData(clinicId, { requirePublished: true });
  return { ok: true, bookedKeys: await bookedSlotKeys(clinicId) };
});

/** Creates an appointment, its manage token and its slot lock from a trusted boundary. */
export const createPublicAppointment = onCall(async (request) => {
  const { error, value } = validatePublicAppointmentInput(request.data);
  if (error) throw new HttpsError('invalid-argument', error);
  const { clinicId } = value;
  await consumeRateLimit('publicBooking', [clinicId, String(value.phoneNumber || '').replace(/\D/g, '')], 5, 10 * 60 * 1000);
  const { info, settings, schedules, branches, services } = await loadClinicData(clinicId, { requirePublished: true });
  if (!branchAllowed(info, branches, value.branchId)) {
    throw new HttpsError('invalid-argument', 'الفرع غير صالح');
  }
  if (value.serviceId && !services[value.serviceId]) {
    throw new HttpsError('invalid-argument', 'الخدمة غير صالحة');
  }
  const key = await assertSlotAvailable({
    clinicId,
    branchId: value.branchId,
    specialistId: value.specialistId,
    date: value.date,
    time: value.time,
    schedules,
    settings,
  });

  const customer = await customerPatchForAppointment(clinicId, value.customerName, value.phoneNumber);
  const aptRef = db().ref(`clinics/${clinicId}/appointments`).push();
  const aptId = aptRef.key;
  const locked = await claimSlot(clinicId, key, aptId);
  if (!locked) throw new HttpsError('failed-precondition', 'هذا الوقت لم يعد متاحاً');

  // Winback discount is decided here, never by the client. One use per offer+phone,
  // claimed by transaction (mirror of vacancyClaims); released if the write fails.
  let discount = null;
  let discountReason = '';
  let claimRef = null;
  if (value.campaignId) {
    const { campaign, offer } = await loadWinback(clinicId, value.campaignId);
    const evaluated = evaluateWinbackDiscount({
      campaign,
      offer,
      serviceId: value.serviceId,
      service: services[value.serviceId],
      phone: value.phoneNumber,
    });
    discountReason = evaluated.reason;
    if (evaluated.eligible) {
      claimRef = db().ref(`clinics/${clinicId}/winbackOfferClaims/${evaluated.offerId}_${evaluated.phoneKey}`);
      const claim = await claimRef.runTransaction((current) => {
        if (current?.taken) return;
        return { taken: true, at: Date.now(), campaignId: value.campaignId, appointmentId: aptId };
      });
      if (claim.committed) {
        discount = evaluated;
        discountReason = 'ok';
      } else {
        claimRef = null;
        discountReason = 'already_used';
      }
    }
  }

  const token = makeToken();
  const now = Date.now();
  const status = settings.autoConfirm ? 'confirmed' : 'pending';
  const appointment = {
    customerId: customer.customerId,
    customerName: value.customerName,
    phoneNumber: value.phoneNumber,
    service: value.service,
    serviceId: value.serviceId,
    specialistId: value.specialistId,
    specialistName: value.specialistName,
    date: value.date,
    time: value.time,
    branchId: value.branchId,
    branchName: value.branchName,
    campaignId: value.campaignId,
    ...(discount ? {
      price: discount.finalPrice,
      basePrice: discount.basePrice,
      discountAmount: discount.discountAmount,
      offerId: discount.offerId,
      discountType: discount.discountType,
      discountValue: discount.discountValue,
    } : {}),
    status,
    extraConfirmRequired: false,
    manageToken: token,
    reminderVariant: Math.random() < 0.5 ? 'A' : 'B',
    slotKey: key,
    createdAt: now,
    history: appendHistory({}, { action: 'created', by: 'customer', status }),
  };

  try {
    await db().ref('/').update({
      [`clinics/${clinicId}/appointments/${aptId}`]: appointment,
      [`clinics/${clinicId}/manageTokens/${token}`]: { appointmentId: aptId, createdAt: now },
      ...customer.patch,
      ...bookingMetaPatch(clinicId, now),
      ...(discount ? { [`clinics/${clinicId}/winbackOffers/${discount.offerId}/usedBy/${discount.phoneKey}`]: true } : {}),
    });
  } catch {
    await Promise.all([
      db().ref(`clinics/${clinicId}/appointments/${aptId}`).remove().catch(() => {}),
      db().ref(`clinics/${clinicId}/manageTokens/${token}`).remove().catch(() => {}),
      releaseSlot(clinicId, key, aptId).catch(() => {}),
      ...(claimRef ? [claimRef.remove().catch(() => {})] : []),
    ]);
    throw new HttpsError('internal', 'تعذّر حفظ الحجز');
  }

  return {
    ok: true,
    appointmentId: aptId,
    manageToken: token,
    manageUrl: relativeManageUrl(clinicId, token),
    discountApplied: Boolean(discount),
    ...(value.campaignId ? { discountReason } : {}),
    ...(discount ? {
      basePrice: discount.basePrice,
      discountAmount: discount.discountAmount,
      finalPrice: discount.finalPrice,
      discountLabel: discount.discountLabel,
    } : {}),
  };
});

/** Resolves a management link without exposing the token map to anonymous clients. */
export const resolveManageToken = onCall(async (request) => {
  const clinicId = assertClinicId(request.data?.clinicId);
  const token = assertToken(request.data?.token);
  await consumeRateLimit('manageToken', [clinicId, token], 30, 10 * 60 * 1000);
  return managedView(clinicId, token);
});

/** All token-holder changes go through the server, including slot-lock updates. */
export const manageAppointmentAction = onCall(async (request) => {
  const clinicId = assertClinicId(request.data?.clinicId);
  const token = assertToken(request.data?.token);
  await consumeRateLimit('manageAction', [clinicId, token], 30, 10 * 60 * 1000);
  const action = cleanText(request.data?.action, 24);
  const { aptId, apt } = await resolveManagedAppointment(clinicId, token);
  if (!BOOKABLE_STATUSES.includes(apt.status)) {
    throw new HttpsError('failed-precondition', 'لا يمكن تعديل هذا الموعد');
  }

  if (action === 'confirm') {
    await db().ref(`clinics/${clinicId}/appointments/${aptId}`).update({
      status: 'confirmed',
      extraConfirmedAt: Date.now(),
      history: appendHistory(apt, { action: 'confirmed', by: 'customer' }),
    });
    return { ok: true };
  }

  if (action === 'cancel') {
    const reason = cleanText(request.data?.reason, 300);
    const now = Date.now();
    const vacancyRef = db().ref(`clinics/${clinicId}/waitlistEvents`).push();
    await db().ref('/').update({
      // Leaf paths: a partial object here would wipe the whole appointment.
      ...leafPatch(`clinics/${clinicId}/appointments/${aptId}`, {
        status: 'cancelled',
        cancelReason: reason,
        cancelledAt: now,
        history: appendHistory(apt, { action: 'cancelled', by: 'customer', reason }),
      }),
      [`clinics/${clinicId}/waitlistEvents/${vacancyRef.key}`]: {
        type: 'vacancy',
        fromAppointmentId: aptId,
        service: apt.service || '',
        serviceId: apt.serviceId || '',
        branchId: apt.branchId || '',
        specialistId: apt.specialistId || '',
        date: apt.date,
        time: apt.time,
        price: 0,
        createdAt: now,
        open: true,
      },
    });
    const oldKey = apt.slotKey || slotKey(apt.branchId, apt.specialistId, apt.date, apt.time);
    await releaseSlot(clinicId, oldKey, aptId).catch(() => {});
    return { ok: true };
  }

  if (action === 'reschedule') {
    const date = cleanText(request.data?.date, 10);
    const time = cleanText(request.data?.time, 24);
    const { settings, schedules } = await loadClinicData(clinicId);
    const newKey = await assertSlotAvailable({
      clinicId,
      branchId: apt.branchId,
      specialistId: apt.specialistId,
      date,
      time,
      schedules,
      settings,
      excludeId: aptId,
    });
    const oldKey = apt.slotKey || slotKey(apt.branchId, apt.specialistId, apt.date, apt.time);
    if (newKey !== oldKey) {
      const claimed = await claimSlot(clinicId, newKey, aptId);
      if (!claimed) throw new HttpsError('failed-precondition', 'هذا الوقت لم يعد متاحاً');
      await releaseSlot(clinicId, oldKey, aptId).catch(() => {});
    }
    try {
      await db().ref(`clinics/${clinicId}/appointments/${aptId}`).update({
        date,
        time,
        slotKey: newKey,
        status: settings.autoConfirm ? 'confirmed' : 'rescheduled',
        history: appendHistory(apt, {
          action: 'rescheduled',
          by: 'customer',
          from: `${apt.date} ${apt.time}`,
          to: `${date} ${time}`,
        }),
      });
    } catch {
      if (newKey !== oldKey) await releaseSlot(clinicId, newKey, aptId).catch(() => {});
      throw new HttpsError('internal', 'تعذّر تغيير الموعد');
    }
    return { ok: true };
  }

  throw new HttpsError('invalid-argument', 'عملية غير معروفة');
});

/** Reads a waitlist offer by its secret link without exposing the offers index. */
export const getWaitlistOffer = onCall(async (request) => {
  const clinicId = assertClinicId(request.data?.clinicId);
  const token = assertToken(request.data?.token);
  await consumeRateLimit('waitlistOffer', [clinicId, token], 30, 10 * 60 * 1000);
  const [offerSnap, infoSnap, settingsSnap] = await Promise.all([
    db().ref(`clinics/${clinicId}/waitlistOffers/${token}`).get(),
    db().ref(`clinics/${clinicId}/info`).get(),
    db().ref(`clinics/${clinicId}/appointmentSettings`).get(),
  ]);
  if (!offerSnap.exists()) throw new HttpsError('not-found', 'العرض غير موجود');
  const info = infoSnap.val() || {};
  return {
    ok: true,
    offer: offerSnap.val(),
    clinic: { name: info.name || '', primaryColor: info.primaryColor || '' },
    settings: mergeAptSettings(settingsSnap.val()),
  };
});

/** Atomically accepts the first valid waitlist offer and provisions its appointment. */
export const acceptWaitlistOffer = onCall(async (request) => {
  const clinicId = assertClinicId(request.data?.clinicId);
  const token = assertToken(request.data?.token);
  await consumeRateLimit('waitlistAccept', [clinicId, token], 10, 10 * 60 * 1000);
  const offerRef = db().ref(`clinics/${clinicId}/waitlistOffers/${token}`);
  const offerSnap = await offerRef.get();
  if (!offerSnap.exists()) throw new HttpsError('not-found', 'العرض غير موجود');
  const offer = offerSnap.val();

  if (offer.status !== 'open') throw new HttpsError('failed-precondition', 'هذا العرض لم يعد متاحاً');
  if (offer.expiresAt && Date.now() > Number(offer.expiresAt)) {
    throw new HttpsError('failed-precondition', 'انتهت مهلة قبول العرض');
  }

  const { info, settings, schedules, branches } = await loadClinicData(clinicId);
  if (!branchAllowed(info, branches, offer.branchId)) {
    throw new HttpsError('invalid-argument', 'الفرع غير صالح');
  }
  const key = await assertSlotAvailable({
    clinicId,
    branchId: offer.branchId,
    specialistId: offer.specialistId || '',
    date: offer.date,
    time: offer.time,
    schedules,
    settings,
  });

  const customer = await customerPatchForAppointment(clinicId, offer.name, offer.phone);
  const claimRef = db().ref(`clinics/${clinicId}/vacancyClaims/${offer.vacancyId}`);
  const claim = await claimRef.runTransaction((current) => {
    if (current?.taken) return;
    return { taken: true, by: offer.waitlistId || '', at: Date.now(), offerToken: token };
  });
  if (!claim.committed) {
    await offerRef.update({ status: 'lost' }).catch(() => {});
    throw new HttpsError('failed-precondition', 'الموعد امتلأ قبل القبول');
  }

  const aptId = db().ref(`clinics/${clinicId}/appointments`).push().key;
  const locked = await claimSlot(clinicId, key, aptId);
  if (!locked) {
    await Promise.all([
      claimRef.remove().catch(() => {}),
      offerRef.update({ status: 'lost' }).catch(() => {}),
    ]);
    throw new HttpsError('failed-precondition', 'تعذر تثبيت الموعد — ربما حُجز');
  }

  const manageToken = makeToken();
  const now = Date.now();
  const status = settings.autoConfirm ? 'confirmed' : 'pending';
  const appointment = {
    customerId: customer.customerId,
    customerName: offer.name || '',
    phoneNumber: offer.phone || '',
    service: offer.service || '',
    serviceId: offer.serviceId || '',
    specialistId: offer.specialistId || '',
    specialistName: offer.specialistName || '',
    date: offer.date,
    time: offer.time,
    branchId: offer.branchId,
    branchName: offer.branchName || '',
    price: Number(offer.price || 0),
    status,
    manageToken,
    slotKey: key,
    filledFromCancelledId: offer.fromAppointmentId || '',
    cancelledSourceAt: offer.cancelledAt || now,
    createdAt: now,
    history: appendHistory({}, { action: 'waitlist-accepted', by: 'customer' }),
  };

  try {
    await db().ref('/').update({
      [`clinics/${clinicId}/appointments/${aptId}`]: appointment,
      [`clinics/${clinicId}/manageTokens/${manageToken}`]: { appointmentId: aptId, createdAt: now },
      ...customer.patch,
      ...leafPatch(`clinics/${clinicId}/waitlistOffers/${token}`, { status: 'accepted', appointmentId: aptId }),
      ...leafPatch(`clinics/${clinicId}/waitlistEvents/${offer.vacancyId}`, { open: false }),
      ...bookingMetaPatch(clinicId, now),
      ...(offer.waitlistId ? leafPatch(`clinics/${clinicId}/waitlist/${offer.waitlistId}`, { status: 'booked' }) : {}),
    });
  } catch {
    await Promise.all([
      db().ref(`clinics/${clinicId}/appointments/${aptId}`).remove().catch(() => {}),
      db().ref(`clinics/${clinicId}/manageTokens/${manageToken}`).remove().catch(() => {}),
      claimRef.remove().catch(() => {}),
      releaseSlot(clinicId, key, aptId).catch(() => {}),
    ]);
    throw new HttpsError('internal', 'تعذّر حفظ الموعد');
  }

  return {
    ok: true,
    appointmentId: aptId,
    manageToken,
    manageUrl: relativeManageUrl(clinicId, manageToken),
  };
});

/** Tells a ?wb= visitor before booking whether her number earns the discount. */
export const getWinbackOfferPreview = onCall(async (request) => {
  const clinicId = assertClinicId(request.data?.clinicId);
  const campaignId = pathKey(request.data?.campaignId, 80);
  const phone = cleanText(request.data?.phone, 40);
  const serviceId = pathKey(request.data?.serviceId, 80);
  if (!campaignId || phone.replace(/\D/g, '').length < 7) {
    throw new HttpsError('invalid-argument', 'بيانات غير صالحة');
  }
  await consumeRateLimit('winbackPreview', [clinicId, campaignId, phone.replace(/\D/g, '')], 20, 10 * 60 * 1000);
  const [{ campaign, offer }, servicesSnap] = await Promise.all([
    loadWinback(clinicId, campaignId),
    db().ref(`clinics/${clinicId}/services`).get(),
  ]);
  const services = servicesSnap.val() || {};
  const effectiveServiceId = serviceId || offer?.serviceId || '';
  const evaluated = evaluateWinbackDiscount({
    campaign,
    offer,
    serviceId: effectiveServiceId,
    service: services[effectiveServiceId],
    phone,
  });
  let { eligible, reason } = evaluated;
  if (eligible) {
    const claimSnap = await db()
      .ref(`clinics/${clinicId}/winbackOfferClaims/${evaluated.offerId}_${evaluated.phoneKey}`)
      .get();
    if (claimSnap.val()?.taken) {
      eligible = false;
      reason = 'already_used';
    }
  }
  return {
    ok: true,
    eligible,
    reason,
    offerTitle: offer?.title || '',
    discountLabel: evaluated.discountLabel || '',
    expiresAt: offer?.expiresAt || '',
    serviceId: offer?.serviceId || '',
    ...(evaluated.basePrice ? {
      basePrice: evaluated.basePrice,
      discountAmount: evaluated.discountAmount,
      finalPrice: evaluated.finalPrice,
    } : {}),
  };
});

/**
 * Guest product order from the public page. The client sends only ids+qty;
 * titles/prices/total are recomputed from the DB here.
 */
export const createPublicProductOrder = onCall(async (request) => {
  const { error, value } = validateProductOrderInput(request.data);
  if (error) throw new HttpsError('invalid-argument', error);
  const { clinicId, customer, items, idempotencyKey } = value;

  const infoSnap = await db().ref(`clinics/${clinicId}/info`).get();
  if (!infoSnap.exists()) throw new HttpsError('not-found', 'العيادة غير موجودة');
  const info = infoSnap.val() || {};
  if (info.isActive === false || info.websitePublished === false || info.showProducts === false) {
    throw new HttpsError('failed-precondition', 'الطلب غير متاح حالياً');
  }

  // Idempotency first, so a retry returns the same order instead of a second one.
  const orderId = db().ref(`clinics/${clinicId}/orders`).push().key;
  const keyRef = db().ref(`platform/productOrderKeys/${clinicId}_${idempotencyKey}`);
  const claim = await keyRef.runTransaction((current) => {
    if (current?.orderId) return;
    return { orderId, clinicId, at: Date.now() };
  });
  if (!claim.committed) {
    const existingId = claim.snapshot.val()?.orderId || '';
    const existing = existingId
      ? (await db().ref(`clinics/${clinicId}/orders/${existingId}`).get()).val()
      : null;
    return { ok: true, duplicate: true, orderId: existingId, total: Number(existing?.total || 0) };
  }

  try {
    await consumeRateLimit('productOrders', [clinicId, customer.phone.replace(/\D/g, '')], 5, 10 * 60 * 1000);
    const productsSnap = await db().ref(`clinics/${clinicId}/products`).get();
    const products = productsSnap.val() || {};
    const lines = items.map(({ id, qty }) => {
      const product = products[id];
      if (!product || product.active === false || product.isActive === false || product.hidden === true) {
        throw new HttpsError('invalid-argument', 'منتج غير متاح');
      }
      const price = Math.max(0, Math.round(Number(product.price || 0) * 100) / 100);
      return {
        id,
        title: cleanText(product.title || product.name || 'منتج', 120),
        price,
        qty,
        ...(product.imageUrl ? { imageUrl: cleanText(product.imageUrl, 500) } : {}),
      };
    });
    const total = Math.round(lines.reduce((sum, l) => sum + l.price * l.qty, 0) * 100) / 100;
    const now = Date.now();
    await db().ref('/').update({
      [`clinics/${clinicId}/orders/${orderId}`]: {
        customerInfo: customer,
        items: lines,
        total,
        status: 'pending',
        paymentStatus: 'unpaid',
        deliveryStatus: 'pending',
        createdAt: now,
      },
      [`platform/productOrders/${orderId}`]: {
        clinicId,
        clinicName: info.name || '',
        status: 'pending',
        paymentStatus: 'unpaid',
        deliveryStatus: 'pending',
        total,
        customerName: customer.name,
        customerPhone: customer.phone,
        itemSummary: lines.map((l) => `${l.title}×${l.qty}`).join('، '),
        createdAt: now,
      },
      ...metaLeafPatch(clinicId, { orderCount: ServerValue.increment(1), lastActivityAt: now }),
    });
    return { ok: true, duplicate: false, orderId, total };
  } catch (err) {
    await keyRef.remove().catch(() => {});
    throw err;
  }
});
