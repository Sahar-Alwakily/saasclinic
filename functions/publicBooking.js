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

function bookingCountPatch(now = Date.now()) {
  return { bookingCount: ServerValue.increment(1), lastActivityAt: now };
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

  const aptRef = db().ref(`clinics/${clinicId}/appointments`).push();
  const aptId = aptRef.key;
  const locked = await claimSlot(clinicId, key, aptId);
  if (!locked) throw new HttpsError('failed-precondition', 'هذا الوقت لم يعد متاحاً');

  const token = makeToken();
  const now = Date.now();
  const status = settings.autoConfirm ? 'confirmed' : 'pending';
  const appointment = {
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
      [`meta/clinics/${clinicId}`]: bookingCountPatch(now),
    });
  } catch {
    await Promise.all([
      db().ref(`clinics/${clinicId}/appointments/${aptId}`).remove().catch(() => {}),
      db().ref(`clinics/${clinicId}/manageTokens/${token}`).remove().catch(() => {}),
      releaseSlot(clinicId, key, aptId).catch(() => {}),
    ]);
    throw new HttpsError('internal', 'تعذّر حفظ الحجز');
  }

  return {
    ok: true,
    appointmentId: aptId,
    manageToken: token,
    manageUrl: relativeManageUrl(clinicId, token),
  };
});

/** Resolves a management link without exposing the token map to anonymous clients. */
export const resolveManageToken = onCall(async (request) => {
  const clinicId = assertClinicId(request.data?.clinicId);
  const token = assertToken(request.data?.token);
  return managedView(clinicId, token);
});

/** All token-holder changes go through the server, including slot-lock updates. */
export const manageAppointmentAction = onCall(async (request) => {
  const clinicId = assertClinicId(request.data?.clinicId);
  const token = assertToken(request.data?.token);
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
      [`clinics/${clinicId}/appointments/${aptId}`]: {
        status: 'cancelled',
        cancelReason: reason,
        cancelledAt: now,
        history: appendHistory(apt, { action: 'cancelled', by: 'customer', reason }),
      },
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
      [`clinics/${clinicId}/waitlistOffers/${token}`]: { status: 'accepted', appointmentId: aptId },
      [`clinics/${clinicId}/waitlistEvents/${offer.vacancyId}`]: { open: false },
      [`meta/clinics/${clinicId}`]: bookingCountPatch(now),
      ...(offer.waitlistId ? { [`clinics/${clinicId}/waitlist/${offer.waitlistId}`]: { status: 'booked' } } : {}),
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
