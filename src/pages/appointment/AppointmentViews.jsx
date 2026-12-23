import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FaWhatsapp, FaClock, FaPlus } from 'react-icons/fa';
import { ref, onValue, push, set, update } from 'firebase/database';
import { database } from '../../APIFirebase/firebase';
import { useClinic } from '../../context/ClinicContext';
import { useAuth } from '../../context/AuthContext';
import { toast, ToastContainer } from 'react-toastify';
import {
  mergeAptSettings, DEFAULT_APT_SETTINGS, rankWaitlist, upcomingGaps, reminderDue,
  noshowFollowupBody, noshowManualPatch, noshowConfirmPatch, reminderOutcome,
  waDigits, makeToken, appendHistory,
} from '../../utils/appointmentOps';
import { BOOKABLE_STATUSES } from '../../utils/statuses';
import { addDays, toYmd, parseTimeOffset, isFutureSlot } from '../../utils/scheduleSlots';
import { deliverAppointmentReminder, deliverUtilityNotice } from '../../utils/sendClinicWaReminder';
import { canUseWaMeFallback } from '../../utils/waFallback';
import WhatsAppRemindersPanel from '../../components/settings/WhatsAppRemindersPanel';
import { specialistLabel, specialistsFrom } from '../../utils/specialists';
import {
  shiftsFromDay, openShift, shiftMs, dayWorkedMs, monthWorkedMs, monthDaysPresent,
  formatDurationAr, formatHms, clockLabel, monthPrefixFromYmd, monthTitleAr,
} from '../../utils/staffHours';


const WAIT_STATUS = {
  waiting: { label: 'لسا ناطرة', accent: '#B45309', soft: '#FFFBEB', softBorder: '#F3E2C2', ink: '#B45309' },
  offered: { label: 'وصلها عرض', accent: '#059669', soft: '#ECFDF5', softBorder: '#C9EEE0', ink: '#047857' },
  booked: { label: 'أخذت موعد', accent: '#059669', soft: '#ECFDF5', softBorder: '#C9EEE0', ink: '#047857' },
};

function waitAgo(ts) {
  if (!ts) return '';
  const mins = Math.max(1, Math.round((Date.now() - ts) / 60000));
  if (mins < 60) return `منذ ${mins} د`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `منذ ${hours} ساعة`;
  return `منذ ${Math.round(hours / 24)} يوم`;
}

function preferredLabel(value) {
  if (value === 'morning') return 'صباح';
  if (value === 'afternoon') return 'بعد الظهر';
  return 'أي وقت';
}

function useAptDesk() {
  const { clinicPath, clinicId, clinicInfo } = useClinic();
  const [appointments, setAppointments] = useState([]);
  const [waitlist, setWaitlist] = useState([]);
  const [vacancies, setVacancies] = useState([]);
  const [schedules, setSchedules] = useState({});
  const [branches, setBranches] = useState([]);
  const [services, setServices] = useState([]);
  const [staff, setStaff] = useState([]);
  const [settingsRaw, setSettingsRaw] = useState(null);
  const [form, setForm] = useState(DEFAULT_APT_SETTINGS);
  const [waitForm, setWaitForm] = useState({
    name: '', phone: '', serviceId: '', branchId: '', specialistId: '', preferredTimes: 'any',
  });

  const settings = useMemo(() => mergeAptSettings(settingsRaw), [settingsRaw]);

  useEffect(() => {
    if (!clinicPath) return undefined;
    const fail = () => {};
    const unsubs = [
      onValue(ref(database, clinicPath('appointments')), (s) => setAppointments(s.val() ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v })) : []), fail),
      onValue(ref(database, clinicPath('waitlist')), (s) => setWaitlist(s.val() ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v })) : []), fail),
      onValue(ref(database, clinicPath('waitlistEvents')), (s) => setVacancies(s.val() ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v })) : []), fail),
      onValue(ref(database, clinicPath('scheduleSettings')), (s) => setSchedules(s.val() || {}), fail),
      onValue(ref(database, clinicPath('branches')), (s) => setBranches(s.val() ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v })) : []), fail),
      onValue(ref(database, clinicPath('services')), (s) => setServices(s.val() ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v })) : []), fail),
      onValue(ref(database, clinicPath('users')), (s) => {
        const list = s.val() ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v })) : [];
        setStaff(list);
      }, fail),
      onValue(ref(database, clinicPath('appointmentSettings')), (s) => {
        const val = s.val();
        setSettingsRaw(val);
        setForm(mergeAptSettings(val));
      }, fail),
    ];
    return () => unsubs.forEach((u) => u());
  }, [clinicPath]);

  const today = new Date();
  const todayStr = toYmd(today);
  const tomStr = toYmd(addDays(today, 1));
  const openVacancies = vacancies.filter((v) => v.open && isFutureSlot(v.date, v.time, today));
  const gapsToday = upcomingGaps({ schedules, appointments, branches, dateStr: todayStr });
  const gapsTom = upcomingGaps({ schedules, appointments, branches, dateStr: tomStr });

  const logAudit = async (action, detail) => {
    await push(ref(database, clinicPath('appointmentAudit')), { action, detail, at: Date.now() });
  };

  const addWaitlist = async (e) => {
    e.preventDefault();
    if (!waitForm.name || !waitForm.phone) return toast.error('الاسم والهاتف مطلوبان');
    const svc = services.find((s) => s.id === waitForm.serviceId);
    await push(ref(database, clinicPath('waitlist')), {
      ...waitForm,
      service: svc?.title || '',
      duration: svc?.duration || '',
      status: 'waiting',
      createdAt: Date.now(),
    });
    toast.success('أُضيفت لزبونات بدون موعد');
    setWaitForm({ name: '', phone: '', serviceId: '', branchId: '', specialistId: '', preferredTimes: 'any' });
  };

  const sendOffers = async (vacancy) => {
    const ranked = rankWaitlist(waitlist, vacancy).slice(0, 5);
    if (!ranked.length) return toast.info('ما في زبونة يناسبها هالوقت');
    const expiresAt = Date.now() + Number(settings.waitlistOfferMinutes || 30) * 60000;
    let manualFallbacks = 0;
    let blockedNotices = 0;
    await Promise.all(ranked.map(async (entry) => {
      const token = makeToken();
      await set(ref(database, clinicPath(`waitlistOffers/${token}`)), {
        vacancyId: vacancy.id,
        waitlistId: entry.id,
        name: entry.name,
        phone: entry.phone,
        service: vacancy.service,
        serviceId: vacancy.serviceId,
        branchId: vacancy.branchId,
        specialistId: vacancy.specialistId || entry.specialistId || '',
        date: vacancy.date,
        time: vacancy.time,
        price: 0,
        fromAppointmentId: vacancy.fromAppointmentId || '',
        cancelledAt: vacancy.createdAt,
        status: 'open',
        expiresAt,
        createdAt: Date.now(),
      });
      await update(ref(database, clinicPath(`waitlist/${entry.id}`)), { status: 'offered' });
      const url = `${window.location.origin}/book/${clinicId}/offer/${token}`;
      const notice = await deliverUtilityNotice({
        clinicId,
        eventId: 'waitlist',
        toPhone: entry.phone,
        idempotencyKey: token,
        vars: {
          1: entry.name || 'زبونتنا',
          2: clinicInfo?.name || 'العيادة',
          3: `${vacancy.date} ${vacancy.time}`,
          4: url,
        },
      });
      if (!notice.ok) {
        if (canUseWaMeFallback(notice)) {
          const body = `فضي وقت لجلسة ${vacancy.service} يوم ${vacancy.date} ${vacancy.time}. إذا بناسبك ردّي خلال ${settings.waitlistOfferMinutes} دقيقة: ${url}`;
          window.open(`https://wa.me/${waDigits(entry.phone)}?text=${encodeURIComponent(body)}`, '_blank', 'noopener,noreferrer');
          manualFallbacks += 1;
        } else {
          blockedNotices += 1;
        }
      }
    }));
    await logAudit('waitlist-offers', { vacancyId: vacancy.id, count: ranked.length });
    const extras = [
      manualFallbacks ? `فُتح واتساب يدوياً لـ ${manualFallbacks}` : '',
      blockedNotices ? `لم تُرسل ${blockedNotices} لرفض القالب أو عدم الموافقة` : '',
    ].filter(Boolean).join(' · ');
    toast.success(`أُنشئت العروض — أول قبول يثبت الموعد${extras ? ` (${extras})` : ''}`);
  };

  const offerFromGap = async (gap) => {
    if (!rankWaitlist(waitlist, gap).length) return toast.info('ما في زبونة يناسبها هالوقت');
    const rec = {
      open: true,
      date: gap.date,
      time: gap.time,
      branchId: gap.branchId || '',
      specialistId: gap.specialistId || '',
      branchName: gap.branchName || '',
      service: gap.service || '',
      createdAt: Date.now(),
      fromSchedule: true,
    };
    const snap = await push(ref(database, clinicPath('waitlistEvents')), rec);
    await sendOffers({ id: snap.key, ...rec });
  };

  const sendReminder = async (apt, hoursKey) => {
    const count = Object.keys(apt.remindersSent || {}).length;
    if (count >= Number(settings.reminderCap || 3)) return toast.info('وصلت لأكثر عدد رسائل لهالموعد');
    const result = await deliverAppointmentReminder({
      clinicId,
      clinicName: clinicInfo?.name,
      apt,
      hoursKey,
    });
    const outcome = reminderOutcome(result, apt, hoursKey);
    toast[outcome.toast](outcome.message);
    if (outcome.aptPatch) {
      await update(ref(database, clinicPath(`appointments/${apt.id}`)), outcome.aptPatch);
    }
    if (outcome.audit) {
      await logAudit('reminder', { appointmentId: apt.id, channel: result.channel, status: outcome.kind });
    }
  };

  const followNoshow = async (apt) => {
    if (apt.noshowFollowupSent) return toast.info('أُرسلت متابعة مسبقاً');
    const body = noshowFollowupBody(clinicInfo?.name, apt, clinicId);
    const opened = window.open(`https://wa.me/${waDigits(apt.phoneNumber)}?text=${encodeURIComponent(body)}`, '_blank');
    if (!opened) return toast.error('ما انفتح واتساب، اسمحي بالنوافذ وجربي كمان');
    await update(ref(database, clinicPath(`appointments/${apt.id}`)), noshowManualPatch());
    return toast.info('انفتح واتساب — أكّدي هون بعد ما تبعتي');
  };

  const confirmNoshow = async (apt) => {
    if (apt.noshowFollowupSent) return toast.info('أُرسلت متابعة مسبقاً');
    await update(ref(database, clinicPath(`appointments/${apt.id}`)), noshowConfirmPatch(apt));
    return toast.success('تسجّلت متابعة الغياب مبعوتة');
  };

  const savePolicy = async () => {
    const reminderHours = String(form.reminderHoursText ?? (form.reminderHours || []).join(','))
      .split(/[,\s]+/)
      .map(Number)
      .filter((n) => n > 0);
    if (!reminderHours.length) return toast.error('اكتبي ساعة واحدة على الأقل، مثل 24, 3');
    const rest = { ...form };
    delete rest.reminderHoursText;
    try {
      await set(ref(database, clinicPath('appointmentSettings')), { ...rest, reminderHours });
      setForm((prev) => ({ ...prev, reminderHours, reminderHoursText: undefined }));
      toast.success('انحفظت القواعد');
    } catch {
      toast.error('ما قدرنا نحفظ القواعد');
    }
  };

  const patchApt = async (apt, data, historyEntry) => {
    await update(ref(database, clinicPath(`appointments/${apt.id}`)), {
      ...data,
      history: appendHistory(apt, historyEntry),
    });
  };

  return {
    clinicPath, clinicId, clinicInfo, appointments, waitlist, vacancies, schedules, branches, services, staff,
    settings, form, setForm, waitForm, setWaitForm, todayStr, tomStr, openVacancies, gapsToday, gapsTom,
    addWaitlist, sendOffers, offerFromGap, sendReminder, followNoshow, confirmNoshow, savePolicy, patchApt,
  };
}

export function WaitlistView() {
  const d = useAptDesk();
  const [filter, setFilter] = useState('all');
  const [showAdd, setShowAdd] = useState(false);
  const waiting = d.waitlist.filter((w) => w.status === 'waiting');
  const offered = d.waitlist.filter((w) => w.status === 'offered');
  const booked = d.waitlist.filter((w) => w.status === 'booked');
  const visible = (filter === 'all' ? d.waitlist : d.waitlist.filter((w) => w.status === filter))
    .slice()
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  const staffName = (id) => d.staff.find((s) => s.id === id)?.name;
  const branchName = (id) => d.branches.find((b) => b.id === id)?.name;
  const filters = [
    { id: 'waiting', label: 'لسا ناطرة', short: 'ناطرة', n: waiting.length },
    { id: 'offered', label: 'وصلها عرض', short: 'عرض', n: offered.length },
    { id: 'booked', label: 'أخذت موعد', short: 'أخذت', n: booked.length },
    { id: 'all', label: 'الكل', short: 'الكل', n: d.waitlist.length },
  ];
  const card = 'rounded-3xl border border-[#DCEBE2] bg-white shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)]';
  const softField = 'w-full rounded-2xl border border-[#DCEBE2] bg-[#F7FBF8] px-3 py-2.5 text-[13px] outline-none transition focus:border-[#059669] focus:bg-white';
  const stats = [
    { label: 'لسا ناطرة', short: 'ناطرة', value: waiting.length, note: 'بانتظار وقت مناسب', accent: '#B45309' },
    { label: 'وصلها عرض', short: 'عرض', value: offered.length, note: `وقت الرد ${d.settings.waitlistOfferMinutes} د`, accent: '#059669' },
    { label: 'أخذت موعد', short: 'أخذت', value: booked.length, note: 'تحوّلت إلى موعد', accent: '#047857' },
    { label: 'أوقات فاضية', short: 'فاضية', value: d.openVacancies.length, note: 'جاهزة للعرض الآن', accent: '#059669' },
  ];

  return (
    <div className="mx-auto min-w-0 max-w-[1360px] space-y-3 text-[#0F172A] sm:space-y-4" dir="rtl">
      <ToastContainer position="top-left" rtl />
      <header className="flex items-center gap-2">
        <Link to="/appointments" className="inline-flex shrink-0 items-center rounded-full border border-[#DCEBE2] bg-white px-3.5 py-2 text-[12.5px] font-bold text-[#334155] transition hover:border-[#A7F3D0] hover:text-[#047857]">المواعيد ←</Link>
        <Link to="/appointments/gaps" className="inline-flex shrink-0 items-center rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-3.5 py-2 text-[12.5px] font-bold text-[#047857] transition hover:bg-[#D1FAE5]">أوقات فاضية اليوم</Link>
        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="ms-auto inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#059669] px-4 py-2 text-[12.5px] font-bold text-white shadow-[0_10px_20px_-12px_rgba(5,150,105,0.8)] transition hover:bg-[#047857] lg:hidden"
        >
          <FaPlus className="text-[10px]" /> زبونة
        </button>
      </header>

      <section aria-label="مؤشرات زبونات بدون موعد" className="grid grid-cols-4 gap-2 sm:gap-3">
        {stats.map((it) => (
          <div key={it.label} className="min-w-0 rounded-2xl border border-[#DCEBE2] bg-white p-2.5 shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)] sm:rounded-3xl sm:p-4">
            <p className="flex items-center gap-1 whitespace-nowrap text-[10.5px] font-bold text-[#4B5D6E] sm:gap-1.5 sm:truncate sm:text-[12px]">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: it.accent }} />
              <span className="sm:hidden">{it.short || it.label}</span>
              <span className="hidden sm:inline">{it.label}</span>
            </p>
            <p className="mt-1.5 text-[20px] font-extrabold leading-none tabular-nums sm:mt-2.5 sm:text-[30px]" style={{ color: it.accent }}>{it.value}</p>
            <p className="mt-1.5 hidden truncate text-[11px] text-[#5F6F7E] sm:block">{it.note}</p>
          </div>
        ))}
      </section>

      {d.openVacancies.length > 0 && (
        <section className={`${card} overflow-hidden`}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E3EFE7] px-4 py-3">
            <h2 className="text-[14px] font-extrabold">أوقات فاضية جاهزة للعرض</h2>
            <span className="text-[11px] text-[#5F6F7E]">وقت الرد {d.settings.waitlistOfferMinutes} دقيقة</span>
          </div>
          <div className="grid gap-2 p-3 md:grid-cols-2 xl:grid-cols-3">
            {d.openVacancies.slice(0, 6).map((v) => {
              const matches = rankWaitlist(d.waitlist, v);
              return (
                <div key={v.id} className="flex items-center gap-3 rounded-2xl border border-[#E3EFE7] bg-[#F7FBF8] px-3.5 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-bold text-[#0F172A]">{v.service || 'وقت فاضي'}</p>
                    <p className="mt-0.5 truncate text-[11.5px] tabular-nums text-[#5F6F7E]">{v.date} · {v.time}{v.branchName ? ` · ${v.branchName}` : ''}</p>
                    <p className="mt-0.5 text-[11px] font-bold text-[#047857]">{matches.length} زبونة يناسبها</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => d.sendOffers(v)}
                    disabled={!matches.length}
                    className="shrink-0 rounded-full bg-[#059669] px-4 py-2 text-[12px] font-bold text-white transition hover:bg-[#047857] disabled:opacity-40"
                  >
                    اعرضي الوقت عليهن
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <div className="grid items-start gap-3 sm:gap-4 lg:grid-cols-[1fr_20rem]">
        <section className={`${card} min-w-0 overflow-hidden`}>
          <div className="border-b border-[#E3EFE7] px-4 py-3">
            <div className="flex items-center gap-2">
              <h2 className="text-[15px] font-extrabold">زبونات بدون موعد</h2>
              <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-[#047857]">{d.waitlist.length}</span>
            </div>
            <div className="mt-3 grid grid-cols-4 gap-1 rounded-full border border-[#DCEBE2] bg-[#F7FBF8] p-1">
              {filters.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={`min-w-0 whitespace-nowrap rounded-full px-0.5 py-1.5 text-[10.5px] font-bold transition sm:truncate sm:px-2 sm:text-[12px] ${filter === f.id ? 'bg-[#059669] text-white shadow-[0_8px_16px_-10px_rgba(5,150,105,0.9)]' : 'text-[#5F6F7E] hover:text-[#047857]'}`}
                >
                  <span className="sm:hidden">{f.short}</span>
                  <span className="hidden sm:inline">{f.label}</span> <span className="tabular-nums">{f.n}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-2 p-3">
            {visible.map((w, i) => {
              const st = WAIT_STATUS[w.status] || WAIT_STATUS.waiting;
              const matches = d.openVacancies.filter((v) => rankWaitlist([w], v).length).length;
              return (
                <article key={w.id} className="relative overflow-hidden rounded-2xl border border-[#E3EFE7] bg-[#F7FBF8] px-3.5 py-3">
                  <span className="absolute inset-y-0 start-0 w-[3px]" style={{ background: st.accent }} />
                  <div className="flex items-start gap-3 ps-1">
                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#ECFDF5] text-[12px] font-extrabold text-[#047857]">
                      {w.status === 'waiting' ? i + 1 : (w.name || 'ع').trim().charAt(0)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="min-w-0 truncate text-[13.5px] font-extrabold text-[#0F172A]">{w.name || 'زبونة'}</p>
                        <span className="shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold" style={{ background: st.soft, color: st.ink, borderColor: st.softBorder }}>{st.label}</span>
                      </div>
                      <p className="mt-0.5 truncate text-[12px] text-[#4B5D6E]">{w.service || 'بدون خدمة'}{w.duration ? ` · ${w.duration}` : ''}</p>
                      <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[#5F6F7E]">
                        {w.phone && <span dir="ltr" className="tabular-nums">{w.phone}</span>}
                        {branchName(w.branchId) && <span>{branchName(w.branchId)}</span>}
                        {staffName(w.specialistId) && <span>{staffName(w.specialistId)}</span>}
                        <span>{preferredLabel(w.preferredTimes)}</span>
                        {w.createdAt && (
                          <span className="inline-flex items-center gap-1"><FaClock className="text-[9px]" /> {waitAgo(w.createdAt)}</span>
                        )}
                      </div>
                      {matches > 0 && w.status !== 'booked' && (
                        <p className="mt-1.5 text-[11px] font-bold text-[#047857]">{matches} وقت فاضي يناسبها الآن</p>
                      )}
                    </div>
                    {w.phone && (
                      <button
                        type="button"
                        onClick={() => window.open(`https://wa.me/${waDigits(w.phone)}`, '_blank')}
                        className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[#C9EEE0] bg-white text-[#059669] transition hover:bg-[#ECFDF5]"
                        aria-label="واتساب"
                      >
                        <FaWhatsapp />
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
            {!visible.length && (
              <div className="px-4 py-8 text-center">
                <p className="text-[13px] font-bold text-[#334155]">ما في زبونات هون بعد</p>
                <p className="mt-1 text-[11.5px] text-[#5F6F7E]">أضيفي زبونة من زر «+ زبونة» حتى تظهر هنا.</p>
              </div>
            )}
          </div>
        </section>

        <form onSubmit={d.addWaitlist} className={`${card} space-y-3 p-4 lg:sticky lg:top-24 ${showAdd ? 'block' : 'hidden'} lg:block`}>
          <div className="flex items-center gap-2 border-b border-[#E3EFE7] pb-3">
            <span className="grid h-8 w-8 place-items-center rounded-full bg-[#ECFDF5] text-[#047857]"><FaPlus className="text-[11px]" /></span>
            <h2 className="text-[14px] font-extrabold">إضافة زبونة بدون موعد</h2>
          </div>
          <label className="block text-[11px] font-bold text-[#4B5D6E]">الاسم
            <input value={d.waitForm.name} onChange={(e) => d.setWaitForm({ ...d.waitForm, name: e.target.value })} className={`${softField} mt-1`} />
          </label>
          <label className="block text-[11px] font-bold text-[#4B5D6E]">الهاتف
            <input value={d.waitForm.phone} onChange={(e) => d.setWaitForm({ ...d.waitForm, phone: e.target.value })} className={`${softField} mt-1`} dir="ltr" />
          </label>
          <label className="block text-[11px] font-bold text-[#4B5D6E]">الخدمة
            <select value={d.waitForm.serviceId} onChange={(e) => d.setWaitForm({ ...d.waitForm, serviceId: e.target.value })} className={`${softField} mt-1`}>
              <option value="">اختاري الخدمة</option>
              {d.services.map((s) => <option key={s.id} value={s.id}>{s.title} {s.duration ? `· ${s.duration}` : ''}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block min-w-0 text-[11px] font-bold text-[#4B5D6E]">الفرع
              <select value={d.waitForm.branchId} onChange={(e) => d.setWaitForm({ ...d.waitForm, branchId: e.target.value })} className={`${softField} mt-1`}>
                <option value="">أي فرع</option>
                {d.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </label>
            <label className="block min-w-0 text-[11px] font-bold text-[#4B5D6E]">المختصة
              <select value={d.waitForm.specialistId} onChange={(e) => d.setWaitForm({ ...d.waitForm, specialistId: e.target.value })} className={`${softField} mt-1`}>
                <option value="">أي مختصة</option>
                {specialistsFrom(d.staff).map((s) => <option key={s.id} value={s.id}>{specialistLabel(s)}</option>)}
              </select>
            </label>
          </div>
          <label className="block text-[11px] font-bold text-[#4B5D6E]">الوقت المفضّل
            <select value={d.waitForm.preferredTimes} onChange={(e) => d.setWaitForm({ ...d.waitForm, preferredTimes: e.target.value })} className={`${softField} mt-1`}>
              <option value="any">أي وقت</option>
              <option value="morning">صباح</option>
              <option value="afternoon">بعد الظهر</option>
            </select>
          </label>
          <button type="submit" className="w-full rounded-full bg-[#059669] py-3 text-[13px] font-bold text-white shadow-[0_10px_20px_-12px_rgba(5,150,105,0.8)] transition hover:bg-[#047857]">إضافة زبونة بدون موعد</button>
        </form>
      </div>
    </div>
  );
}

function groupGaps(gaps, staff) {
  const map = {};
  (gaps || []).forEach((g) => {
    const key = `${g.date}|${g.specialistId || ''}|${g.branchId || ''}`;
    if (!map[key]) {
      map[key] = {
        date: g.date,
        specialistId: g.specialistId,
        branchId: g.branchId,
        branchName: g.branchName,
        specialistName: staff.find((s) => s.id === g.specialistId)?.name || 'بدون تعيين',
        slots: [],
      };
    }
    map[key].slots.push(g);
  });
  Object.values(map).forEach((row) => {
    row.slots.sort((a, b) => (parseTimeOffset(a.time) ?? 99) - (parseTimeOffset(b.time) ?? 99));
  });
  return Object.values(map);
}

export function GapsView() {
  const d = useAptDesk();
  const [tab, setTab] = useState('today');
  const [staffFilter, setStaffFilter] = useState('all');
  const staffList = specialistsFrom(d.staff);
  const byStaff = (list) => (staffFilter === 'all' ? list : list.filter((g) => g.specialistId === staffFilter));
  const todayGaps = byStaff(d.gapsToday);
  const tomGaps = byStaff(d.gapsTom);
  const vacancies = byStaff(d.openVacancies);
  const waiting = d.waitlist.filter((w) => w.status === 'waiting' || w.status === 'offered').length;
  const matchCount = (slot) => rankWaitlist(d.waitlist, slot).length;
  const groups = groupGaps(tab === 'tomorrow' ? tomGaps : todayGaps, d.staff);
  const tabs = [
    { id: 'today', label: 'اليوم', n: todayGaps.length },
    { id: 'tomorrow', label: 'غداً', n: tomGaps.length },
    { id: 'cancelled', label: 'بعد إلغاء', n: vacancies.length },
  ];
  const card = 'rounded-3xl border border-[#DCEBE2] bg-white shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)]';
  const stats = [
    { label: 'فاضية اليوم', value: d.gapsToday.length, note: 'أوقات ما فيها موعد', accent: '#059669' },
    { label: 'فاضية غداً', value: d.gapsTom.length, note: 'من دوام الموظفات', accent: '#047857' },
    { label: 'بعد إلغاء', value: d.openVacancies.length, note: 'جاهزة للعرض', accent: '#B45309' },
    { label: 'لسا ناطرة', value: waiting, note: 'بدها وقت يناسبها', accent: '#059669' },
  ];

  return (
    <div className="mx-auto min-w-0 max-w-[1360px] space-y-3 text-[#0F172A] sm:space-y-4" dir="rtl">
      <ToastContainer position="top-left" rtl />
      <header className="flex items-center gap-2">
        <Link to="/appointments" className="inline-flex shrink-0 items-center rounded-full border border-[#DCEBE2] bg-white px-3.5 py-2 text-[12.5px] font-bold text-[#334155] transition hover:border-[#A7F3D0] hover:text-[#047857]">المواعيد ←</Link>
        <Link to="/appointments/waitlist" className="ms-auto inline-flex shrink-0 items-center rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-3.5 py-2 text-[12.5px] font-bold text-[#047857] transition hover:bg-[#D1FAE5]">زبونات بدون موعد</Link>
      </header>

      <section aria-label="مؤشرات الأوقات الفاضية" className="grid grid-cols-4 gap-2 sm:gap-3">
        {stats.map((it) => (
          <div key={it.label} className="min-w-0 rounded-2xl border border-[#DCEBE2] bg-white p-2.5 shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)] sm:rounded-3xl sm:p-4">
            <p className="flex items-center gap-1.5 truncate text-[10.5px] font-bold text-[#4B5D6E] sm:text-[12px]">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: it.accent }} />
              {it.label}
            </p>
            <p className="mt-1.5 text-[20px] font-extrabold leading-none tabular-nums sm:mt-2.5 sm:text-[30px]" style={{ color: it.accent }}>{it.value}</p>
            <p className="mt-1.5 hidden truncate text-[11px] text-[#5F6F7E] sm:block">{it.note}</p>
          </div>
        ))}
      </section>

      <div className="flex items-center gap-2">
        <div className="grid flex-1 grid-cols-3 gap-1 rounded-full border border-[#DCEBE2] bg-white p-1">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-w-0 truncate rounded-full px-1 py-1.5 text-[11.5px] font-bold transition sm:text-[12.5px] ${tab === t.id ? 'bg-[#059669] text-white shadow-[0_8px_16px_-10px_rgba(5,150,105,0.9)]' : 'text-[#5F6F7E] hover:text-[#047857]'}`}
            >
              {t.label} <span className="tabular-nums">{t.n}</span>
            </button>
          ))}
        </div>
        <select
          value={staffFilter}
          onChange={(e) => setStaffFilter(e.target.value)}
          aria-label="تصفية الفريق"
          className="h-10 shrink-0 rounded-full border border-[#DCEBE2] bg-white px-3 text-[12px] font-bold text-[#334155] outline-none focus:border-[#059669]"
        >
          <option value="all">كل الفريق</option>
          {staffList.map((s) => <option key={s.id} value={s.id}>{specialistLabel(s)}</option>)}
        </select>
      </div>

      {tab === 'cancelled' && (
        <section className="grid gap-2 sm:gap-3 md:grid-cols-2 xl:grid-cols-3">
          {vacancies.map((v) => {
            const n = matchCount(v);
            return (
              <article key={v.id} className={`${card} relative overflow-hidden p-4`}>
                <span className="absolute inset-y-0 start-0 w-[3px] bg-[#B45309]" />
                <div className="ps-1.5">
                  <p className="truncate text-[13.5px] font-extrabold text-[#0F172A]">{v.service || 'وقت فاضي'}</p>
                  <p className="mt-1 truncate text-[11.5px] tabular-nums text-[#5F6F7E]">{v.date} · {v.time}{v.branchName ? ` · ${v.branchName}` : ''}</p>
                  <p className="mt-1.5 text-[11px] font-bold text-[#047857]">{n} زبونة يناسبها هالوقت</p>
                  <button
                    type="button"
                    onClick={() => d.sendOffers(v)}
                    disabled={!n}
                    className="mt-3 w-full rounded-full bg-[#059669] py-2.5 text-[12.5px] font-bold text-white transition hover:bg-[#047857] disabled:opacity-40"
                  >
                    اعرضي الوقت عليهن · وقت الرد {d.settings.waitlistOfferMinutes} د
                  </button>
                </div>
              </article>
            );
          })}
          {!vacancies.length && (
            <div className={`${card} px-4 py-8 text-center md:col-span-2 xl:col-span-3`}>
              <p className="text-[13px] font-bold text-[#334155]">ما في وقت فاضي من إلغاء هسا</p>
              <p className="mt-1 text-[11.5px] text-[#5F6F7E]">أول ما يلتغي موعد بيبين هون عشان تعرضيه على زبونات بدون موعد.</p>
            </div>
          )}
        </section>
      )}

      {tab !== 'cancelled' && (
        <div className="space-y-2 sm:space-y-3">
          {groups.map((row) => (
            <section key={`${row.date}-${row.specialistId}-${row.branchId}`} className={`${card} overflow-hidden`}>
              <div className="flex items-center gap-2.5 border-b border-[#E3EFE7] px-4 py-3">
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[#ECFDF5] text-[12px] font-extrabold text-[#047857]">
                  {(row.specialistName || 'ع').trim().charAt(0)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[13.5px] font-extrabold text-[#0F172A]">{row.specialistName}</p>
                  <p className="truncate text-[11px] tabular-nums text-[#5F6F7E]">{row.date}{row.branchName ? ` · ${row.branchName}` : ''}</p>
                </div>
                <span className="shrink-0 rounded-full bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-extrabold tabular-nums text-[#047857]">{row.slots.length} وقت فاضي</span>
              </div>
              <div className="grid grid-cols-3 gap-2 p-3 sm:grid-cols-4 lg:grid-cols-6">
                {row.slots.map((slot) => {
                  const n = matchCount(slot);
                  return (
                    <button
                      key={`${slot.time}-${slot.specialistId}`}
                      type="button"
                      onClick={() => d.offerFromGap(slot)}
                      className={`min-w-0 rounded-2xl border px-2 py-2.5 text-center transition ${
                        n ? 'border-[#C9EEE0] bg-[#ECFDF5] hover:border-[#059669]' : 'border-[#E3EFE7] bg-[#F7FBF8] hover:border-[#A7F3D0]'
                      }`}
                    >
                      <p className="text-[13px] font-extrabold tabular-nums text-[#0F172A]">{slot.time}</p>
                      <p className={`mt-0.5 truncate text-[10.5px] ${n ? 'font-bold text-[#047857]' : 'text-[#94A3B8]'}`}>
                        {n ? `${n} زبونة يناسبها` : 'ما في زبونة'}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>
          ))}
          {!groups.length && (
            <div className={`${card} px-4 py-8 text-center`}>
              <p className="text-[13px] font-bold text-[#334155]">ما في أوقات فاضية بهاليوم</p>
              <p className="mt-1 text-[11.5px] text-[#5F6F7E]">بنحسبها من دوام الموظفات ناقص المواعيد اللي ما التغت.</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function RemindersView() {
  const d = useAptDesk();
  const due = d.appointments.filter((a) => reminderDue(a, d.settings).length > 0);
  const pending = d.appointments.filter((a) => a.status === 'pending' && a.date >= d.todayStr);
  const card = 'rounded-3xl border border-[#DCEBE2] bg-white shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)]';
  const softField = 'w-full rounded-2xl border border-[#DCEBE2] bg-[#F7FBF8] px-3 py-2.5 text-[13px] outline-none transition focus:border-[#059669] focus:bg-white';
  const stats = [
    { label: 'تذكير هسا', value: due.length, note: 'جاهز ينبعت هسا', accent: '#059669' },
    { label: 'لسا ما أكدت', value: pending.length, note: 'مواعيد جاية ناطرة تأكيد', accent: '#B45309' },
    { label: 'رسائل للموعد', value: d.form.reminderCap, note: 'أكثر عدد للموعد الواحد', accent: '#047857' },
    { label: 'وقت الرد', value: `${d.form.waitlistOfferMinutes} د`, note: 'للرد عالوقت الفاضي', accent: '#059669' },
  ];

  return (
    <div className="mx-auto min-w-0 max-w-[1360px] space-y-3 text-[#0F172A] sm:space-y-4" dir="rtl">
      <ToastContainer position="top-left" rtl />
      <header className="flex items-center gap-2">
        <Link to="/appointments" className="inline-flex shrink-0 items-center rounded-full border border-[#DCEBE2] bg-white px-3.5 py-2 text-[12.5px] font-bold text-[#334155] transition hover:border-[#A7F3D0] hover:text-[#047857]">المواعيد ←</Link>
        <Link to="/appointments/gaps" className="inline-flex shrink-0 items-center rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-3.5 py-2 text-[12.5px] font-bold text-[#047857] transition hover:bg-[#D1FAE5]">أوقات فاضية</Link>
        <Link to="/appointments/waitlist" className="ms-auto inline-flex shrink-0 items-center rounded-full border border-[#DCEBE2] bg-white px-3.5 py-2 text-[12.5px] font-bold text-[#334155] transition hover:border-[#A7F3D0] hover:text-[#047857]">زبونات بدون موعد</Link>
      </header>

      <section aria-label="مؤشرات التذكيرات" className="grid grid-cols-4 gap-2 sm:gap-3">
        {stats.map((it) => (
          <div key={it.label} className="min-w-0 rounded-2xl border border-[#DCEBE2] bg-white p-2.5 shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)] sm:rounded-3xl sm:p-4">
            <p className="flex items-center gap-1.5 truncate text-[10.5px] font-bold text-[#4B5D6E] sm:text-[12px]">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: it.accent }} />
              {it.label}
            </p>
            <p className="mt-1.5 text-[20px] font-extrabold leading-none tabular-nums sm:mt-2.5 sm:text-[30px]" style={{ color: it.accent }}>{it.value}</p>
            <p className="mt-1.5 hidden truncate text-[11px] text-[#5F6F7E] sm:block">{it.note}</p>
          </div>
        ))}
      </section>

      <div className="grid items-start gap-3 sm:gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-3 sm:space-y-4">
          <section className={`${card} overflow-hidden`}>
            <div className="flex items-center gap-2 border-b border-[#E3EFE7] px-4 py-3">
              <h2 className="text-[14px] font-extrabold">تذكير هسا</h2>
              <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-[#047857]">{due.length}</span>
            </div>
            <div className="grid gap-2 p-3">
              {due.map((a) => {
                const hours = reminderDue(a, d.settings)[0];
                return (
                  <div key={a.id} className="flex items-center gap-3 rounded-2xl border border-[#E3EFE7] bg-[#F7FBF8] px-3.5 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-bold text-[#0F172A]">{a.customerName}</p>
                      <p className="mt-0.5 truncate text-[11.5px] tabular-nums text-[#5F6F7E]">{a.date} · {a.time} · {a.service}</p>
                    </div>
                    <button type="button" onClick={() => d.sendReminder(a, hours)} className="shrink-0 rounded-full bg-[#059669] px-4 py-2 text-[12px] font-bold text-white transition hover:bg-[#047857]">
                      ابعتي واتساب
                    </button>
                  </div>
                );
              })}
              {!due.length && <p className="px-2 py-4 text-center text-[12.5px] text-[#5F6F7E]">ما في تذكير هسا.</p>}
            </div>
          </section>

          <section className={`${card} overflow-hidden`}>
            <div className="flex items-center gap-2 border-b border-[#E3EFE7] px-4 py-3">
              <h2 className="text-[14px] font-extrabold">لسا ما أكدت</h2>
              <span className="rounded-full bg-[#FFFBEB] px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-[#B45309]">{pending.length}</span>
            </div>
            <div className="grid gap-2 p-3">
              {pending.map((a) => (
                <div key={a.id} className="flex items-center gap-3 rounded-2xl border border-[#E3EFE7] bg-[#F7FBF8] px-3.5 py-3">
                  <p className="min-w-0 flex-1 truncate text-[12.5px] font-bold text-[#334155]">{a.customerName} · <span className="tabular-nums font-normal text-[#5F6F7E]">{a.date} {a.time}</span></p>
                  <button type="button" onClick={() => d.sendReminder(a, 'confirm')} className="shrink-0 rounded-full border border-[#C9EEE0] bg-white px-3.5 py-1.5 text-[12px] font-bold text-[#047857] transition hover:bg-[#ECFDF5]">ذكّريها تأكد</button>
                </div>
              ))}
              {!pending.length && <p className="px-2 py-4 text-center text-[12.5px] text-[#5F6F7E]">ما في مواعيد ناطرة تأكيد.</p>}
            </div>
          </section>
        </div>

        <section className={`${card} min-w-0 space-y-3 p-4 sm:p-5`}>
          <div className="border-b border-[#E3EFE7] pb-3">
            <h2 className="text-[15px] font-extrabold">قواعد التذكير</h2>
            <p className="mt-0.5 text-[11.5px] text-[#5F6F7E]">هاي القواعد بتقرر متى تنبعت رسائل الواتساب تحت.</p>
          </div>
          <label className="flex items-center gap-2 rounded-2xl border border-[#E3EFE7] bg-[#F7FBF8] px-3.5 py-3 text-[12.5px] font-bold text-[#334155]">
            <input type="checkbox" className="h-4 w-4 accent-[#059669]" checked={!!d.form.autoConfirm} onChange={(e) => d.setForm({ ...d.form, autoConfirm: e.target.checked })} />
            أكّدي الموعد لحاله بعد الحجز
          </label>
          <label className="block text-[12px] font-bold text-[#334155]">ذكّريها قبل الموعد بـ (ساعات)
            <input
              value={d.form.reminderHoursText ?? (d.form.reminderHours || []).join(',')}
              onChange={(e) => d.setForm({ ...d.form, reminderHoursText: e.target.value })}
              className={`${softField} mt-1.5`}
              placeholder="24, 3"
            />
            <span className="mt-1 block text-[11px] font-normal text-[#5F6F7E]">مثال 24, 3 يعني قبل يوم وقبل 3 ساعات.</span>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-[12px] font-bold text-[#334155]">أكثر عدد رسائل للموعد
              <input type="number" value={d.form.reminderCap} onChange={(e) => d.setForm({ ...d.form, reminderCap: Number(e.target.value) })} className={`${softField} mt-1.5`} />
            </label>
            <label className="block text-[12px] font-bold text-[#334155]">وقت الرد عالوقت الفاضي (دقائق)
              <input type="number" value={d.form.waitlistOfferMinutes} onChange={(e) => d.setForm({ ...d.form, waitlistOfferMinutes: Number(e.target.value) })} className={`${softField} mt-1.5`} />
            </label>
          </div>
          <label className="block text-[12px] font-bold text-[#334155]">كلام الإلغاء للزبونة
            <textarea value={d.form.cancellationPolicy} onChange={(e) => d.setForm({ ...d.form, cancellationPolicy: e.target.value })} className={`${softField} mt-1.5`} rows={3} />
            <span className="mt-1 block text-[11px] font-normal text-[#5F6F7E]">بيبين بصفحة الحجز إذا ما في كلام إلغاء بموقع العيادة.</span>
          </label>
          <label className="block text-[12px] font-bold text-[#334155]">توقيت العيادة
            <input value={d.form.timezone} onChange={(e) => d.setForm({ ...d.form, timezone: e.target.value })} className={`${softField} mt-1.5`} />
          </label>
          <p className="text-[11px] text-[#5F6F7E]">هاي القواعد لعيادتك بس.</p>
          <button type="button" onClick={d.savePolicy} className="w-full rounded-full bg-[#059669] py-2.5 text-[13px] font-bold text-white shadow-[0_10px_20px_-12px_rgba(5,150,105,0.8)] transition hover:bg-[#047857]">حفظ القواعد</button>
        </section>
      </div>
      <WhatsAppRemindersPanel
        policy={{
          ...d.form,
          reminderHoursText: d.form.reminderHoursText ?? (d.form.reminderHours || []).join(','),
        }}
      />
    </div>
  );
}

export function AttendanceView() {
  const d = useAptDesk();
  const { user, userMeta } = useAuth();
  const [byDate, setByDate] = useState({});
  const [now, setNow] = useState(() => Date.now());
  const [tab, setTab] = useState('clients');
  const card = 'rounded-3xl border border-[#DCEBE2] bg-white shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)]';
  const todayApts = d.appointments.filter((a) => a.date === d.todayStr);
  const expected = todayApts
    .filter((a) => BOOKABLE_STATUSES.includes(a.status))
    .slice()
    .sort((a, b) => (parseTimeOffset(a.time) ?? 99) - (parseTimeOffset(b.time) ?? 99));
  const arrived = todayApts.filter((a) => a.status === 'attended');
  const missed = todayApts.filter((a) => a.status === 'noshow');
  const monthKey = monthPrefixFromYmd(d.todayStr);
  const attendance = byDate[d.todayStr] || {};

  useEffect(() => {
    if (!d.clinicPath) return undefined;
    return onValue(ref(database, d.clinicPath('staffAttendance')), (s) => {
      setByDate(s.val() || {});
    });
  }, [d.clinicPath]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const people = useMemo(() => {
    const map = new Map();
    d.staff.forEach((s) => map.set(s.id, s));
    if (user?.uid && !map.has(user.uid)) {
      map.set(user.uid, {
        id: user.uid,
        name: userMeta?.name || d.clinicInfo?.name || 'حسابي',
        role: userMeta?.role,
      });
    }
    const list = [...map.values()];
    list.sort((a, b) => {
      if (a.id === user?.uid) return -1;
      if (b.id === user?.uid) return 1;
      return String(a.name || '').localeCompare(String(b.name || ''), 'ar');
    });
    return list;
  }, [d.staff, d.clinicInfo?.name, user?.uid, userMeta?.name, userMeta?.role]);

  const workingCount = people.filter((p) => openShift(attendance[p.id])).length;

  const stamp = async (person, kind) => {
    if (!person?.id) return;
    const dayPath = d.clinicPath(`staffAttendance/${d.todayStr}/${person.id}`);
    const row = attendance[person.id];
    const open = openShift(row);
    if (kind === 'start') {
      if (open) return toast.info('هي بالشغل أصلاً — خلّصي شغلها بالأول');
      await update(ref(database, dayPath), {
        userId: person.id,
        name: person.name || '',
        role: person.role || '',
        category: person.category || '',
      });
      await push(ref(database, `${dayPath}/shifts`), { startAt: Date.now(), endAt: null });
      toast.success(`بلّشت شغل الساعة ${clockLabel(Date.now())}`);
    } else {
      if (!open?.id || open.id === 'legacy') {
        if (row?.inAt && !row?.outAt) {
          await update(ref(database, dayPath), { outAt: Date.now() });
          toast.success(`خلّصت شغل الساعة ${clockLabel(Date.now())}`);
          return;
        }
        return toast.info('بلّشي شغلها بالأول عشان تتسجّل ساعة الدخول');
      }
      await update(ref(database, `${dayPath}/shifts/${open.id}`), { endAt: Date.now() });
      toast.success(`خلّصت شغل الساعة ${clockLabel(Date.now())}`);
    }
  };

  const markClient = async (apt, status) => {
    await d.patchApt(apt, { status }, { action: 'status', from: apt.status, to: status });
    toast.success(status === 'attended' ? 'تسجّلت إنها إجت' : 'تسجّلت إنها ما إجت');
  };

  const stats = [
    { label: 'ناطرة تجي', value: expected.length, note: 'مواعيد اليوم اللي لسا ما إجت', accent: '#B45309' },
    { label: 'إجت', value: arrived.length, note: 'إجت اليوم', accent: '#059669' },
    { label: 'ما إجت', value: missed.length, note: 'ما إجت لموعدها', accent: '#DC2626' },
    { label: 'بالشغل هسا', value: workingCount, note: 'موظفات بالشغل هسا', accent: '#047857' },
  ];

  return (
    <div className="mx-auto min-w-0 max-w-[1360px] space-y-3 text-[#0F172A] sm:space-y-4" dir="rtl">
      <ToastContainer position="top-left" rtl />
      <header className="flex items-center gap-2">
        <Link to="/appointments" className="inline-flex shrink-0 items-center rounded-full border border-[#DCEBE2] bg-white px-3.5 py-2 text-[12.5px] font-bold text-[#334155] transition hover:border-[#A7F3D0] hover:text-[#047857]">المواعيد ←</Link>
        <Link to="/appointments/gaps" className="inline-flex shrink-0 items-center rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-3.5 py-2 text-[12.5px] font-bold text-[#047857] transition hover:bg-[#D1FAE5]">أوقات فاضية</Link>
        <Link to="/appointments/waitlist" className="ms-auto inline-flex shrink-0 items-center rounded-full border border-[#DCEBE2] bg-white px-3.5 py-2 text-[12.5px] font-bold text-[#334155] transition hover:border-[#A7F3D0] hover:text-[#047857]">زبونات بدون موعد</Link>
      </header>

      <section aria-label="مؤشرات الحضور" className="grid grid-cols-4 gap-2 sm:gap-3">
        {stats.map((it) => (
          <div key={it.label} className="min-w-0 rounded-2xl border border-[#DCEBE2] bg-white p-2.5 shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)] sm:rounded-3xl sm:p-4">
            <p className="flex items-center gap-1.5 truncate text-[10.5px] font-bold text-[#4B5D6E] sm:text-[12px]">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: it.accent }} />
              {it.label}
            </p>
            <p className="mt-1.5 text-[20px] font-extrabold leading-none tabular-nums sm:mt-2.5 sm:text-[30px]" style={{ color: it.accent }}>{it.value}</p>
            <p className="mt-1.5 hidden truncate text-[11px] text-[#5F6F7E] sm:block">{it.note}</p>
          </div>
        ))}
      </section>

      <div className="flex items-center gap-2">
        <div className="grid flex-1 grid-cols-2 gap-1 rounded-full border border-[#DCEBE2] bg-white p-1">
          {[
            { id: 'clients', label: 'الزبونات', n: expected.length + arrived.length + missed.length },
            { id: 'staff', label: 'الموظفات', n: people.length },
          ].map((t) => (
            <button key={t.id} type="button" onClick={() => setTab(t.id)} className={`min-w-0 truncate rounded-full px-2 py-1.5 text-[12px] font-bold transition sm:text-[12.5px] ${tab === t.id ? 'bg-[#059669] text-white shadow-[0_8px_16px_-10px_rgba(5,150,105,0.9)]' : 'text-[#5F6F7E] hover:text-[#047857]'}`}>
              {t.label} <span className="tabular-nums">{t.n}</span>
            </button>
          ))}
        </div>
        <span className="shrink-0 rounded-full border border-[#DCEBE2] bg-white px-3 py-2 text-[11.5px] font-bold tabular-nums text-[#4B5D6E]">{clockLabel(now)}</span>
      </div>

      {tab === 'clients' && (
        <div className="space-y-3 sm:space-y-4">
          <section className={`${card} overflow-hidden`}>
            <div className="flex items-center gap-2 border-b border-[#E3EFE7] px-4 py-3">
              <h2 className="text-[14px] font-extrabold">ناطرة تجي اليوم</h2>
              <span className="rounded-full bg-[#FFFBEB] px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-[#B45309]">{expected.length}</span>
            </div>
            <div className="grid gap-2 p-3">
              {expected.map((a) => (
                <div key={a.id} className="flex items-center gap-3 rounded-2xl border border-[#E3EFE7] bg-[#F7FBF8] px-3.5 py-3">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#ECFDF5] text-[12px] font-extrabold text-[#047857]">
                    {(a.customerName || 'ز').trim().charAt(0)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13px] font-bold text-[#0F172A]">{a.customerName}</p>
                    <p className="mt-0.5 truncate text-[11.5px] tabular-nums text-[#5F6F7E]">{a.time} · {a.service || '—'}{a.specialistName ? ` · ${a.specialistName}` : ''}</p>
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    <button type="button" onClick={() => markClient(a, 'attended')} className="rounded-full bg-[#059669] px-3.5 py-1.5 text-[12px] font-bold text-white transition hover:bg-[#047857]">إجت</button>
                    <button type="button" onClick={() => markClient(a, 'noshow')} className="rounded-full border border-[#F7D3D3] bg-white px-3.5 py-1.5 text-[12px] font-bold text-[#DC2626] transition hover:bg-[#FEF2F2]">ما إجت</button>
                  </div>
                </div>
              ))}
              {!expected.length && <p className="px-2 py-4 text-center text-[12.5px] text-[#5F6F7E]">ما في زبونة ناطرة تجي اليوم.</p>}
            </div>
          </section>

          {arrived.length > 0 && (
            <section className={`${card} overflow-hidden`}>
              <div className="flex items-center gap-2 border-b border-[#E3EFE7] px-4 py-3">
                <h3 className="text-[14px] font-extrabold">إجت اليوم</h3>
                <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-[#047857]">{arrived.length}</span>
              </div>
              <div className="divide-y divide-[#EDF5F0] px-4">
                {arrived.map((a) => (
                  <p key={a.id} className="truncate py-2.5 text-[12.5px] text-[#334155]"><span className="font-bold tabular-nums text-[#047857]">{a.time}</span> · {a.customerName} · <span className="text-[#5F6F7E]">{a.service || '—'}</span></p>
                ))}
              </div>
            </section>
          )}

          {missed.length > 0 && (
            <section className={`${card} overflow-hidden`}>
              <div className="flex items-center gap-2 border-b border-[#E3EFE7] px-4 py-3">
                <h3 className="text-[14px] font-extrabold">ما إجت</h3>
                <span className="rounded-full bg-[#FEF2F2] px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-[#DC2626]">{missed.length}</span>
              </div>
              <div className="divide-y divide-[#EDF5F0] px-4">
                {missed.map((a) => (
                  <div key={a.id} className="flex items-center justify-between gap-2 py-2.5 text-[12.5px]">
                    <span className="min-w-0 truncate text-[#334155]"><span className="font-bold tabular-nums text-[#DC2626]">{a.time}</span> · {a.customerName}</span>
                    {!a.noshowFollowupSent && a.noshowFollowupStatus === 'awaiting_manual' && (
                      <span className="flex shrink-0 gap-1.5">
                        <button type="button" className="rounded-full bg-[#059669] px-3 py-1 text-[11.5px] font-bold text-white transition hover:bg-[#047857]" onClick={() => d.confirmNoshow(a)}>بعتّها، أكّدي</button>
                        <button type="button" className="rounded-full border border-[#C9EEE0] bg-white px-3 py-1 text-[11.5px] font-bold text-[#047857] transition hover:bg-[#ECFDF5]" onClick={() => d.followNoshow(a)}>افتحي واتساب كمان</button>
                      </span>
                    )}
                    {!a.noshowFollowupSent && a.noshowFollowupStatus !== 'awaiting_manual' && (
                      <button type="button" className="shrink-0 rounded-full border border-[#C9EEE0] bg-white px-3 py-1 text-[11.5px] font-bold text-[#047857] transition hover:bg-[#ECFDF5]" onClick={() => d.followNoshow(a)}>ابعتي واتساب</button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {tab === 'staff' && (
        <div className="space-y-3 sm:space-y-4">
          {people.map((s) => {
            const row = attendance[s.id];
            const shifts = shiftsFromDay(row);
            const open = openShift(row);
            const todayMs = dayWorkedMs(row, now, { live: true });
            const monthMs = monthWorkedMs(byDate, s.id, monthKey, now);
            const days = monthDaysPresent(byDate, s.id, monthKey);
            const liveMs = open ? shiftMs(open, now) : todayMs;
            return (
              <article key={s.id} className={`${card} p-4`}>
                <div className="flex items-center gap-3">
                  <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-[12px] font-extrabold ${open ? 'bg-[#ECFDF5] text-[#047857]' : 'bg-[#F4F7F8] text-[#5F6F7E]'}`}>
                    {(s.name || 'م').trim().charAt(0)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[13.5px] font-bold text-[#0F172A]">{s.name}{s.id === user?.uid ? ' · أنتِ' : ''}</p>
                    {open ? (
                      <p className="mt-0.5 flex items-center gap-1.5 text-[11.5px] font-bold text-[#047857]">
                        <span className="h-1.5 w-1.5 rounded-full bg-[#059669]" /> بالشغل من {clockLabel(open.startAt)}
                      </p>
                    ) : shifts.length ? (
                      <p className="mt-0.5 text-[11.5px] text-[#5F6F7E]">خلّصت آخر مرة {clockLabel(shifts[shifts.length - 1].endAt)}</p>
                    ) : (
                      <p className="mt-0.5 text-[11.5px] text-[#5F6F7E]">لسا ما بلّشت شغل</p>
                    )}
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                    <button type="button" onClick={() => stamp(s, 'start')} disabled={!!open} className="rounded-full bg-[#059669] px-3.5 py-1.5 text-[12px] font-bold text-white transition hover:bg-[#047857] disabled:opacity-40">
                      بلّشت شغل
                    </button>
                    <button type="button" onClick={() => stamp(s, 'close')} disabled={!open} className="rounded-full border border-[#DCEBE2] bg-white px-3.5 py-1.5 text-[12px] font-bold text-[#334155] transition hover:border-[#A7F3D0] hover:text-[#047857] disabled:opacity-40">
                      خلّصت شغل
                    </button>
                  </div>
                </div>
                <div className="mt-3 rounded-2xl border border-[#E3EFE7] bg-[#F7FBF8] px-4 py-3 text-center">
                  <p className="text-[11px] font-bold text-[#5F6F7E]">{open ? 'شغلها هسا' : 'شغل اليوم'}</p>
                  <p className={`mt-1 text-[28px] font-extrabold leading-none tabular-nums ${open ? 'text-[#047857]' : 'text-[#334155]'}`} dir="ltr">{formatHms(liveMs)}</p>
                  <p className="mt-2 text-[11.5px] text-[#5F6F7E]">اليوم {formatDurationAr(todayMs)} · الشهر {formatDurationAr(monthMs)}</p>
                </div>
                {shifts.length > 0 && (
                  <ul className="mt-3 space-y-1 border-t border-[#EDF5F0] pt-2.5 text-[11.5px] text-[#5F6F7E]">
                    {shifts.map((sh) => (
                      <li key={sh.id} className="tabular-nums">
                        بلّشت {clockLabel(sh.startAt)}
                        {sh.endAt ? ` ← خلّصت ${clockLabel(sh.endAt)} · ${formatDurationAr(sh.endAt - sh.startAt)}` : ' ← لسا بالشغل'}
                      </li>
                    ))}
                  </ul>
                )}
                <p className="mt-2 text-[11.5px] text-[#5F6F7E]">{monthTitleAr(monthKey)}: {formatDurationAr(monthMs)} · {days} يوم شغل</p>
              </article>
            );
          })}
          {!people.length && (
            <div className={`${card} px-5 py-10 text-center text-[12.5px] text-[#5F6F7E]`}>ما في موظفات هون بعد.</div>
          )}
          {people.length > 0 && (
            <section className={`${card} overflow-hidden`}>
              <div className="border-b border-[#E3EFE7] px-4 py-3">
                <h3 className="text-[14px] font-extrabold">شغل {monthTitleAr(monthKey)}</h3>
              </div>
              <div className="divide-y divide-[#EDF5F0] px-4">
                {people.map((s) => (
                  <div key={s.id} className="flex justify-between gap-2 py-2.5 text-[12.5px]">
                    <span className="min-w-0 truncate text-[#334155]">{s.name}</span>
                    <b className="shrink-0 font-extrabold tabular-nums text-[#047857]">{formatDurationAr(monthWorkedMs(byDate, s.id, monthKey, now))}</b>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
