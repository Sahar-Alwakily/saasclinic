import { get, push, ref, remove, set, update } from 'firebase/database';
import { database } from '../APIFirebase/firebase';
import { appendHistory, claimSlot, makeToken, releaseSlot, slotKey } from './appointmentOps';
import { normalizePhone } from './winback';

// ملف الزبون بينعمل مع الموعد إذا ما كان موجودًا: المطابقة برقم الهاتف
// بصيغه المختلفة، وبدون رقم بالاسم الكامل، حتى ما يتكرر الملف مع كل موعد.
async function ensureCustomer(clinicPath, name, phone) {
  const fullName = String(name || '').trim().replace(/\s+/g, ' ');
  if (!fullName) return '';
  const phoneKey = normalizePhone(phone);
  const snap = await get(ref(database, clinicPath('customers')));
  const existing = Object.entries(snap.val() || {}).find(([, customer]) => {
    if (phoneKey) return normalizePhone(customer?.phone) === phoneKey;
    const customerName = [customer?.firstName, customer?.lastName].filter(Boolean).join(' ').trim().replace(/\s+/g, ' ');
    return customerName === fullName;
  });
  if (existing) return existing[0];
  const [firstName, ...rest] = fullName.split(' ');
  const row = push(ref(database, clinicPath('customers')));
  const now = Date.now();
  await set(row, {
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
  });
  return row.key;
}

export async function runConsoleAction(action, { clinicPath, clinicId }) {
  if (!clinicPath || !clinicId) throw new Error('no-clinic');
  if (action.type === 'addCustomer') {
    const row = push(ref(database, clinicPath('customers')));
    await set(row, {
      firstName: action.firstName,
      lastName: action.lastName || '',
      phone: action.phone,
      birthDate: '',
      idNumber: '',
      gender: '',
      medicalInfo: {},
      sessions: [],
      treatments: {},
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    return { ok: true, answer: `انضافت ${action.firstName} ${action.lastName || ''}`.trim() + '.' };
  }
  if (action.type === 'addProduct') {
    const row = push(ref(database, clinicPath('products')));
    await set(row, {
      title: action.title,
      category: 'beauty',
      price: action.price,
      imageUrl: '',
      createdAt: Date.now(),
    });
    return { ok: true, answer: `انضاف منتج ${action.title}.` };
  }
  if (action.type === 'addAppointment') {
    const key = slotKey(action.branchId, '', action.date, action.time);
    const aptRef = push(ref(database, clinicPath('appointments')));
    const locked = await claimSlot(database, clinicId, key, aptRef.key);
    if (!locked) return { ok: false, code: 'slot_conflict', answer: 'الساعة محجوزة. اختار ساعة ثانية.' };
    const token = makeToken();
    try {
      const customerId = await ensureCustomer(clinicPath, action.name, action.phone);
      await set(aptRef, {
        customerId,
        customerName: action.name,
        phoneNumber: action.phone || '',
        service: action.service || '',
        serviceId: action.serviceId || '',
        specialistId: '',
        specialistName: '',
        date: action.date,
        time: action.time,
        branchId: action.branchId,
        branchName: action.branchName || '',
        status: 'pending',
        extraConfirmRequired: false,
        manageToken: token,
        slotKey: key,
        createdAt: Date.now(),
        history: appendHistory({}, { action: 'created', by: 'staff', status: 'pending' }),
      });
      await set(ref(database, clinicPath(`manageTokens/${token}`)), { appointmentId: aptRef.key });
    } catch (err) {
      await releaseSlot(database, clinicId, key, aptRef.key).catch(() => {});
      throw err;
    }
    return { ok: true, answer: `تسجّل حجز ${action.name} بتاريخ ${action.date} الساعة ${action.time}.` };
  }
  if (action.type === 'cancelAppointments') {
    for (const apt of action.appointments || []) {
      await update(ref(database, clinicPath(`appointments/${apt.id}`)), {
        status: 'cancelled',
        cancelReason: 'المساعد',
        cancelledAt: Date.now(),
        history: appendHistory(apt, { action: 'cancelled', by: 'staff', reason: 'المساعد' }),
      });
      const key = apt.slotKey || slotKey(apt.branchId, apt.specialistId, apt.date, apt.time);
      await releaseSlot(database, clinicId, key, apt.id);
      await set(push(ref(database, clinicPath('waitlistEvents'))), {
        type: 'vacancy',
        fromAppointmentId: apt.id,
        service: apt.service || '',
        branchId: apt.branchId || '',
        specialistId: apt.specialistId || '',
        date: apt.date,
        time: apt.time,
        price: 0,
        createdAt: Date.now(),
        open: true,
      });
    }
    const n = (action.appointments || []).length;
    return { ok: true, answer: `انلغى ${n} حجز يوم ${action.label}.` };
  }
  if (action.type === 'updateCustomer') {
    const patch = { updatedAt: Date.now() };
    if (action.phone) patch.phone = action.phone;
    if (action.firstName) {
      patch.firstName = action.firstName;
      patch.lastName = action.lastName || '';
    }
    await update(ref(database, clinicPath(`customers/${action.id}`)), patch);
    return { ok: true, answer: 'انحفظ تعديل الزبون.' };
  }
  if (action.type === 'deleteCustomer') {
    await remove(ref(database, clinicPath(`customers/${action.id}`)));
    return { ok: true, answer: `انحذف ملف ${action.name}.` };
  }
  if (action.type === 'updateProduct') {
    const patch = { updatedAt: Date.now() };
    if (action.title) patch.title = action.title;
    if (action.price != null) patch.price = action.price;
    await update(ref(database, clinicPath(`products/${action.id}`)), patch);
    return { ok: true, answer: 'انحفظ تعديل المنتج.' };
  }
  if (action.type === 'deleteProduct') {
    await remove(ref(database, clinicPath(`products/${action.id}`)));
    return { ok: true, answer: `انحذف منتج ${action.title}.` };
  }
  if (action.type === 'updateAppointment') {
    const apt = action.appointment;
    const date = action.date || apt.date;
    const time = action.time || apt.time;
    const moved = date !== apt.date || time !== apt.time;
    const oldKey = apt.slotKey || slotKey(apt.branchId, apt.specialistId, apt.date, apt.time);
    const nextKey = moved ? slotKey(apt.branchId, apt.specialistId, date, time) : oldKey;
    const claimNew = moved && nextKey !== oldKey;
    if (claimNew) {
      const locked = await claimSlot(database, clinicId, nextKey, apt.id);
      if (!locked) return { ok: false, code: 'slot_conflict', answer: 'الساعة الجديدة محجوزة.' };
    }
    try {
      await update(ref(database, clinicPath(`appointments/${apt.id}`)), {
        date,
        time,
        slotKey: nextKey,
        service: action.service || apt.service || '',
        serviceId: action.serviceId || apt.serviceId || '',
        status: moved ? 'rescheduled' : (apt.status || 'pending'),
        history: appendHistory(apt, { action: moved ? 'rescheduled' : 'edited', by: 'staff' }),
      });
    } catch (err) {
      if (claimNew) await releaseSlot(database, clinicId, nextKey, apt.id).catch(() => {});
      throw err;
    }
    if (claimNew) await releaseSlot(database, clinicId, oldKey, apt.id).catch(() => {});
    return { ok: true, answer: moved ? `انتقل حجز ${apt.name} إلى ${date} الساعة ${time}.` : `تغيّرت خدمة حجز ${apt.name}.` };
  }
  if (action.type === 'deletePost') {
    await remove(ref(database, clinicPath(`blog/${action.id}`)));
    return { ok: true, answer: `انحذف مقال ${action.title}.` };
  }
  if (action.type === 'updatePost') {
    await update(ref(database, clinicPath(`blog/${action.id}`)), { content: action.content, updatedAt: Date.now() });
    return { ok: true, answer: 'انحفظ تعديل المقال.' };
  }
  if (action.type === 'cancelOrder') {
    const extra = { status: 'cancelled', deliveryStatus: 'cancelled', updatedAt: Date.now() };
    await update(ref(database, clinicPath(`orders/${action.id}`)), extra);
    await update(ref(database, `platform/productOrders/${action.id}`), extra);
    return { ok: true, answer: `انلغى طلب ${action.name}.` };
  }
  if (action.type === 'setPublished') {
    await update(ref(database), {
      [`clinics/${clinicId}/info/websitePublished`]: action.value,
      [`meta/clinics/${clinicId}/websitePublished`]: action.value,
    });
    return { ok: true, answer: action.value ? 'الموقع منشور.' : 'الموقع مخفي.' };
  }
  if (action.type === 'setPolicy') {
    await update(ref(database, clinicPath('info')), { [action.key]: action.text });
    return { ok: true, answer: 'انحفظت القوانين على الموقع.' };
  }
  if (action.type === 'addPost') {
    const row = push(ref(database, clinicPath('blog')));
    await set(row, { title: action.title, content: action.content, imageUrl: '', createdAt: Date.now() });
    return { ok: true, answer: `اننشر مقال «${action.title}».` };
  }
  throw new Error('unknown-action');
}
