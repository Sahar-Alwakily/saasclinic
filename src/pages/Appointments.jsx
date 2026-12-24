import React, { useState, useEffect, useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { WaitlistView, GapsView, RemindersView, AttendanceView } from './appointment/AppointmentViews';
import { ref, onValue, update, push } from 'firebase/database';
import { database } from '../APIFirebase/firebase';
import { useClinic } from '../context/ClinicContext';
import { FaChevronRight, FaChevronLeft, FaClock, FaCheckCircle, FaWhatsapp, FaPhone } from 'react-icons/fa';
import { toast, ToastContainer } from 'react-toastify';
import ScheduleSettingsModal from '../components/settings/ScheduleSettingsModal';
import WeeklyBoard, { StatusLegend, STATUS_COLORS } from '../components/appointments/WeeklyBoard';
import MonthDatePicker from '../components/appointments/MonthDatePicker';
import { runConsoleAction } from '../utils/consoleActions';
import {
  appendHistory, claimSlot, findSlotConflict, releaseSlot, slotKey, manageUrl, waDigits,
} from '../utils/appointmentOps';
import { APT_STATUSES, BOOKABLE_STATUSES } from '../utils/statuses';
import { deliverAppointmentReminder } from '../utils/sendClinicWaReminder';
import { specialistLabel, specialistsFrom } from '../utils/specialists';
import {
  startOfWeek, addDays, toYmd, hoursRangeFromSchedules, formatHourLabel, parseHourFromLabel,
} from '../utils/scheduleSlots';

const AppointmentsCalendar = () => {
  const { clinicPath, clinicId, clinicInfo, hasCap = () => false } = useClinic();
  const [appointments, setAppointments] = useState([]);
  const [schedules, setSchedules] = useState({});
  const [loading, setLoading] = useState(true);
  const [weekAnchor, setWeekAnchor] = useState(() => startOfWeek(new Date()));
  const [selected, setSelected] = useState(null);
  const [cancelFor, setCancelFor] = useState(null);
  const [reason, setReason] = useState('');
  const [historyFor, setHistoryFor] = useState(null);
  const [reschedule, setReschedule] = useState({ date: '', time: '' });
  const [tab, setTab] = useState('calendar');
  const [range, setRange] = useState('day');
  const [dayAnchor, setDayAnchor] = useState(() => new Date());
  const [staffFilter, setStaffFilter] = useState('all');
  const [staff, setStaff] = useState([]);
  const [branches, setBranches] = useState([]);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({ name: '', phone: '', service: '', date: '', time: '' });

  useEffect(() => {
    if (!clinicPath) return undefined;
    const aptPath = clinicPath('appointments');
    const schPath = clinicPath('scheduleSettings');
    if (!aptPath) return undefined;
    const u1 = onValue(ref(database, aptPath), (snap) => {
      const val = snap.val();
      setAppointments(val ? Object.entries(val).map(([id, item]) => ({ id, ...item })) : []);
      setLoading(false);
    });
    const u2 = schPath
      ? onValue(ref(database, schPath), (s) => setSchedules(s.val() || {}))
      : () => {};
    const u3 = onValue(ref(database, clinicPath('users')), (s) => {
      const all = s.val() ? Object.entries(s.val()).map(([id, item]) => ({ id, ...item })) : [];
      setStaff(specialistsFrom(all));
    });
    const u4 = onValue(ref(database, clinicPath('branches')), (s) => {
      setBranches(s.val() ? Object.entries(s.val()).map(([id, item]) => ({ id, ...item })) : []);
    });
    return () => { u1(); u2(); u3(); u4(); };
  }, [clinicPath]);

  const weekStart = useMemo(() => startOfWeek(range === 'week' ? weekAnchor : dayAnchor), [weekAnchor, dayAnchor, range]);
  const dayStr = useMemo(() => toYmd(dayAnchor), [dayAnchor]);
  const weekDays = useMemo(() => Array.from({ length: 7 }, (_, i) => toYmd(addDays(weekStart, i))), [weekStart]);
  const weekApts = useMemo(
    () => appointments.filter((a) => weekDays.includes(a.date)),
    [appointments, weekDays],
  );
  const hours = useMemo(() => {
    const base = hoursRangeFromSchedules(schedules);
    let { start, end } = base;
    const source = range === 'day' ? appointments.filter((a) => a.date === dayStr) : weekApts;
    source.forEach((a) => {
      const h = parseHourFromLabel(a.time);
      if (h == null) return;
      start = Math.min(start, h);
      end = Math.max(end, h + 1);
    });
    if (end <= start) return { start: 8, end: 20 };
    return { start, end };
  }, [schedules, weekApts, appointments, dayStr, range]);

  const hourOptions = useMemo(() => {
    const list = [];
    for (let h = hours.start; h < hours.end; h += 1) list.push(formatHourLabel(h));
    return list;
  }, [hours]);

  const patch = async (apt, data, historyEntry) => {
    await update(ref(database, clinicPath(`appointments/${apt.id}`)), {
      ...data,
      history: appendHistory(apt, historyEntry),
    });
  };

  const handleStatus = async (apt, newStatus) => {
    try {
      if (newStatus === 'cancelled') {
        setCancelFor(apt);
        return;
      }
      await patch(apt, { status: newStatus }, { action: newStatus, by: 'staff' });
      if (newStatus === 'confirmed' && apt.phoneNumber) {
        await deliverAppointmentReminder({
          clinicId,
          clinicName: clinicInfo?.name,
          apt: { ...apt, status: 'confirmed' },
          eventId: 'confirm',
          hoursKey: 'confirm',
        });
      }
      toast.success('تم تحديث الحالة');
      setSelected((s) => (s?.id === apt.id ? { ...s, ...apt, status: newStatus } : s));
    } catch {
      toast.error('حدث خطأ أثناء التحديث');
    }
  };

  const confirmCancel = async () => {
    if (!cancelFor) return;
    await patch(cancelFor, { status: 'cancelled', cancelReason: reason, cancelledAt: Date.now() }, { action: 'cancelled', by: 'staff', reason });
    await releaseSlot(database, clinicId, slotKey(cancelFor.branchId, cancelFor.specialistId, cancelFor.date, cancelFor.time), cancelFor.id);
    await push(ref(database, clinicPath('waitlistEvents')), {
      type: 'vacancy',
      fromAppointmentId: cancelFor.id,
      service: cancelFor.service,
      serviceId: cancelFor.serviceId || '',
      branchId: cancelFor.branchId,
      specialistId: cancelFor.specialistId || '',
      date: cancelFor.date,
      time: cancelFor.time,
      price: 0,
      createdAt: Date.now(),
      open: true,
    });
    await deliverAppointmentReminder({
      clinicId,
      clinicName: clinicInfo?.name,
      apt: { ...cancelFor, status: 'cancelled' },
      eventId: 'cancel',
      hoursKey: 'cancelled',
    });
    toast.success('سُجّل الإلغاء وأُتيح الموعد لزباين بدون موعد — بلا عقوبة آلية');
    setCancelFor(null);
    setReason('');
    setSelected(null);
  };

  const saveReschedule = async () => {
    if (!selected || !reschedule.date || !reschedule.time) {
      toast.error('اختار تاريخاً وساعة');
      return;
    }
    if (reschedule.date === selected.date && reschedule.time === selected.time) {
      toast.info('هاد نفس الموعد');
      return;
    }
    const conflict = findSlotConflict(appointments, {
      branchId: selected.branchId,
      specialistId: selected.specialistId,
      date: reschedule.date,
      time: reschedule.time,
    }, selected.id);
    if (conflict) {
      toast.error('الساعة الجديدة محجوزة. اختار ساعة ثانية.');
      return;
    }
    const oldKey = selected.slotKey || slotKey(selected.branchId, selected.specialistId, selected.date, selected.time);
    const newKey = slotKey(selected.branchId, selected.specialistId, reschedule.date, reschedule.time);
    let claimed = false;
    try {
      if (newKey !== oldKey) {
        const locked = await claimSlot(database, clinicId, newKey, selected.id);
        if (!locked) {
          toast.error('الساعة الجديدة محجوزة. اختار ساعة ثانية.');
          return;
        }
        claimed = true;
      }
      try {
        await patch(selected, {
          date: reschedule.date,
          time: reschedule.time,
          status: 'rescheduled',
          slotKey: newKey,
        }, { action: 'rescheduled', by: 'staff', from: `${selected.date} ${selected.time}`, to: `${reschedule.date} ${reschedule.time}` });
      } catch (err) {
        if (claimed) await releaseSlot(database, clinicId, newKey, selected.id).catch(() => {});
        throw err;
      }
      if (claimed) await releaseSlot(database, clinicId, oldKey, selected.id).catch(() => {});
      const next = { ...selected, date: reschedule.date, time: reschedule.time, status: 'rescheduled', slotKey: newKey };
      await deliverAppointmentReminder({
        clinicId,
        clinicName: clinicInfo?.name,
        apt: next,
        eventId: 'reschedule',
        hoursKey: 'rescheduled',
      });
      toast.success('أُعيدت جدولة الموعد');
      setSelected(next);
    } catch {
      toast.error('تعذّرت إعادة الجدولة');
    }
  };

  const dayApts = useMemo(
    () => appointments.filter((a) => a.date === dayStr),
    [appointments, dayStr],
  );
  const bookingCounts = useMemo(() => {
    const map = {};
    appointments.forEach((a) => {
      if (!a.date || a.status === 'cancelled') return;
      map[a.date] = (map[a.date] || 0) + 1;
    });
    return map;
  }, [appointments]);
  const scopedApts = range === 'day' ? dayApts : weekApts;
  const visibleApts = staffFilter === 'all'
    ? scopedApts
    : scopedApts.filter((a) => (a.specialistId || 'none') === staffFilter);
  const unplaced = visibleApts.filter((a) => parseHourFromLabel(a.time) == null);
  const todayLive = dayApts.filter((a) => a.status !== 'cancelled');
  const confirmedN = todayLive.filter((a) => ['confirmed', 'attended', 'rescheduled'].includes(a.status)).length;
  const confirmRate = todayLive.length ? Math.round((confirmedN / todayLive.length) * 100) : 0;
  const pendingN = dayApts.filter((a) => a.status === 'pending').length;
  const attendedN = dayApts.filter((a) => a.status === 'attended').length;
  const openCreate = () => {
    setDraft({ name: '', phone: '', service: '', date: dayStr, time: hourOptions[0] || '' });
    setCreating(true);
  };

  // زر «موعد جديد» في الرئيسية يصل هنا بـ ?new=1 فيفتح نموذج الإضافة مباشرة
  const { search } = useLocation();
  useEffect(() => {
    if (new URLSearchParams(search).get('new') === '1') openCreate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  const createAppointment = async () => {
    if (!draft.name.trim() || !draft.date || !draft.time) {
      toast.error('الاسم والتاريخ والساعة مطلوبة');
      return;
    }
    const branch = branches.find((b) => b?.name) || branches[0];
    try {
      const res = await runConsoleAction({
        type: 'addAppointment',
        name: draft.name.trim(),
        phone: draft.phone.trim(),
        service: draft.service.trim(),
        date: draft.date,
        time: draft.time,
        branchId: branch?.id || '',
        branchName: branch?.name || '',
      }, { clinicPath, clinicId });
      if (res.ok === false) {
        toast.error(res.answer || 'الساعة محجوزة. اختار ساعة ثانية.');
        return;
      }
      toast.success(res.answer || 'تسجّل الموعد');
      setCreating(false);
    } catch {
      toast.error('تعذّر تسجيل الموعد');
    }
  };

  if (loading) return <div className="flex justify-center items-center h-64"><div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-[#0FA3A3]" /></div>;

  const weekLabel = `${weekStart.toLocaleDateString('ar', { day: 'numeric', month: 'short' })} — ${addDays(weekStart, 6).toLocaleDateString('ar', { day: 'numeric', month: 'short' })}`;
  const dayLabel = dayAnchor.toLocaleDateString('ar', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const dayLabelShort = dayAnchor.toLocaleDateString('ar', { weekday: 'short', day: 'numeric', month: 'short' });
  const tone = selected ? (STATUS_COLORS[selected.status] || STATUS_COLORS.pending) : null;
  const pickDate = (date) => {
    const next = new Date(date);
    next.setHours(12, 0, 0, 0);
    setDayAnchor(next);
    setWeekAnchor(startOfWeek(next));
  };
  const pick = (apt) => {
    setSelected(apt);
    setReschedule({ date: apt.date, time: apt.time });
    if (apt.date) pickDate(new Date(`${apt.date}T12:00:00`));
  };

  const card = 'rounded-2xl border border-[#DCEBE2] bg-white shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)] sm:rounded-3xl';
  const ghost = 'hidden shrink-0 sm:inline-flex items-center gap-2 rounded-full border border-[#DCEBE2] bg-white px-4 py-2.5 text-[13px] font-bold text-[#334155] transition hover:border-[#A7F3D0] hover:text-[#047857]';
  const seg = (on) => `shrink-0 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[12px] font-bold transition sm:px-4 sm:py-2 sm:text-[12.5px] ${on ? 'bg-[#059669] text-white shadow-[0_8px_16px_-10px_rgba(5,150,105,0.9)]' : 'text-[#5F6F7E] hover:text-[#047857]'}`;
  const shortcut = 'inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#DCEBE2] bg-white px-3 py-1.5 text-[12px] font-bold text-[#334155] shadow-[0_8px_20px_-16px_rgba(5,150,105,0.5)] transition hover:border-[#A7F3D0] hover:text-[#047857] sm:gap-2 sm:px-4 sm:py-2 sm:text-[12.5px]';
  const bookedHours = [...new Set(visibleApts.map((a) => parseHourFromLabel(a.time)).filter((h) => h != null))].sort((a, b) => a - b);
  const timelineHours = bookedHours.length
    ? Array.from({ length: bookedHours[bookedHours.length - 1] - bookedHours[0] + 1 }, (_, i) => bookedHours[0] + i)
    : [];
  const bookUrl = `${window.location.origin}/book/${clinicId}`;

  return (
    <div className="max-w-[1360px] mx-auto space-y-2.5 sm:space-y-5 text-[#0F172A]">
      <ToastContainer position="top-left" rtl />
      <header className="flex items-center gap-2">
        <nav aria-label="اختصارات المواعيد" className="no-scrollbar -mx-1 flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto px-1 py-0.5 sm:gap-2">
          {hasCap('ops') && (
            <Link to="/appointments/gaps" className={shortcut}>
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#0FA3A3]" />
              أوقات فاضية اليوم
            </Link>
          )}
          <Link to="/appointments/attendance" className={shortcut}>
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#059669]" /> الحضور
          </Link>
          <Link to="/appointments/schedule" className={shortcut}>
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#94A3B8]" /> جدول الموظفين
          </Link>
        </nav>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => navigator.clipboard.writeText(bookUrl).then(() => toast.success('تم نسخ الرابط'))}
            className={ghost}
          >
            نسخ رابط الحجز
          </button>
          {hasCap('ops') && (
            <Link to="/appointments/reminders" className="hidden shrink-0 items-center gap-2 rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-4 py-2.5 text-[13px] font-bold text-[#047857] transition hover:bg-[#D1FAE5] sm:inline-flex">
              تذكيرات الغد
            </Link>
          )}
          <button type="button" onClick={openCreate} className="inline-flex shrink-0 items-center gap-2 rounded-full bg-[#059669] px-4 py-2 text-[13px] font-bold text-white shadow-[0_10px_20px_-12px_rgba(5,150,105,0.8)] transition hover:bg-[#047857] sm:px-5 sm:py-2.5 sm:text-[13.5px]">
            + موعد جديد
          </button>
        </div>
      </header>

      <section aria-label="مؤشرات المواعيد" className="grid grid-cols-4 gap-1.5 sm:gap-4">
        {[
          { label: 'مواعيد اليوم', short: 'اليوم', value: String(todayLive.length), note: `${pendingN} ناطر تأكيد · ${attendedN} حضر`, accent: '#059669', width: '100%' },
          { label: 'نسبة التأكيد', short: 'التأكيد', value: todayLive.length ? `${confirmRate}%` : '—', note: 'من مواعيد اليوم غير الملغاة', accent: '#0FA3A3', width: `${confirmRate}%` },
          { label: 'ناطر تأكيد', short: 'ناطر', value: String(pendingN), note: 'بانتظار التأكيد', accent: '#B45309', width: todayLive.length ? `${Math.round((pendingN / todayLive.length) * 100)}%` : '0%' },
          { label: 'حضر', short: 'حضر', value: String(attendedN), note: `من ${todayLive.length} موعد غير ملغى`, accent: '#059669', width: todayLive.length ? `${Math.round((attendedN / todayLive.length) * 100)}%` : '0%' },
        ].map((item) => (
          <div key={item.label} className="min-w-0 rounded-xl border border-[#DCEBE2] bg-white px-2 py-2 shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)] sm:rounded-3xl sm:p-5">
            <p className="flex items-center gap-1 text-[10px] font-bold leading-tight text-[#4B5D6E] sm:gap-2 sm:text-[12px]">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full sm:hidden" style={{ background: item.accent }} />
              <span className="hidden h-7 w-7 shrink-0 place-items-center rounded-full bg-[#ECFDF5] sm:grid"><span className="h-2 w-2 rounded-full" style={{ background: item.accent }} /></span>
              <span className="min-w-0 break-words sm:hidden">{item.short}</span>
              <span className="hidden sm:inline">{item.label}</span>
            </p>
            <p className="mt-1 text-[19px] font-extrabold leading-none tabular-nums sm:mt-3 sm:text-[32px]" style={{ color: item.accent }}>{item.value}</p>
            <p className="mt-2 hidden text-[11.5px] leading-relaxed text-[#5F6F7E] sm:block">{item.note}</p>
            <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-[#E7F2EB] sm:mt-3 sm:h-1.5" dir="ltr">
              <div className="h-full rounded-full" style={{ width: item.width, background: item.accent }} />
            </div>
          </div>
        ))}
      </section>

      <div className={`${card} flex flex-col gap-2.5 px-3 py-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3 sm:px-4 sm:py-3.5`}>
        <div className="flex w-full items-center gap-1.5 sm:w-auto">
          <button type="button" onClick={() => (range === 'week' ? setWeekAnchor(addDays(weekStart, -7)) : setDayAnchor(addDays(dayAnchor, -1)))} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[#E4EAEE] text-[#334155] transition-colors hover:border-[#0FA3A3] hover:text-[#0E7490]" aria-label="السابق"><FaChevronRight className="text-[11px]" /></button>
          <span className="min-w-0 flex-1 break-words px-1 text-center text-[12px] font-bold leading-snug tabular-nums sm:min-w-[13rem] sm:flex-none sm:text-[12.5px]">
            {range === 'week' ? weekLabel : (<><span className="sm:hidden">{dayLabelShort}</span><span className="hidden sm:inline">{dayLabel}</span></>)}
          </span>
          <button type="button" onClick={() => (range === 'week' ? setWeekAnchor(addDays(weekStart, 7)) : setDayAnchor(addDays(dayAnchor, 1)))} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-[#E4EAEE] text-[#334155] transition-colors hover:border-[#0FA3A3] hover:text-[#0E7490]" aria-label="التالي"><FaChevronLeft className="text-[11px]" /></button>
          <button type="button" onClick={() => { setDayAnchor(new Date()); setWeekAnchor(startOfWeek(new Date())); }} className="shrink-0 rounded-lg border border-[#E4EAEE] px-2.5 py-1.5 text-[11.5px] font-bold text-[#334155] transition-colors hover:border-[#0FA3A3] hover:text-[#0E7490]">اليوم</button>
        </div>
        <div className="flex w-full items-center gap-2 sm:w-auto sm:flex-wrap">
          <select value={staffFilter} onChange={(e) => setStaffFilter(e.target.value)} aria-label="تصفية الفريق" className="h-8 min-w-0 max-w-[42%] shrink rounded-lg border border-[#E4EAEE] bg-white px-2 text-[11.5px] font-bold text-[#334155] outline-none focus:border-[#0FA3A3] sm:max-w-none">
            <option value="all">كل الفريق</option>
            {staff.map((s) => <option key={s.id} value={s.id}>{specialistLabel(s)}</option>)}
            {dayApts.some((a) => !a.specialistId) && <option value="none">بدون تعيين</option>}
          </select>
          <div className="no-scrollbar inline-flex min-w-0 flex-1 items-center justify-between gap-1 overflow-x-auto rounded-full border border-[#DCEBE2] bg-[#F7FBF8] p-1 sm:flex-none sm:justify-start">
            <button type="button" onClick={() => { setTab('calendar'); setRange('day'); }} className={seg(tab === 'calendar' && range === 'day')}>يومي</button>
            <button type="button" onClick={() => { setTab('calendar'); setRange('week'); }} className={seg(tab === 'calendar' && range === 'week')}>أسبوعي</button>
            <button type="button" onClick={() => setTab('log')} className={seg(tab === 'log')}>قائمة تفصيلية</button>
          </div>
        </div>
      </div>
      <StatusLegend />

      {tab === 'log' && (
        <div className={`${card} overflow-hidden`}>
          <table className="w-full text-[12.5px]">
            <thead>
              <tr className="border-b border-[#E4EAEE] text-[10.5px] font-bold tracking-wide text-[#94A3B8]">
                {['الزبون', 'الخدمة', 'الموعد', 'المختص', 'الحالة'].map((h) => <th key={h} className="px-4 py-2.5 text-start font-bold">{h}</th>)}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EDF1F4]">
              {visibleApts.length === 0 && (
                <tr><td colSpan={5} className="py-10 text-center text-[#94A3B8]">لا مواعيد في هذه الفترة.</td></tr>
              )}
              {visibleApts.map((a) => (
                <tr key={a.id} className={`cursor-pointer transition-colors hover:bg-[#F4F7F8] ${selected?.id === a.id ? 'bg-[#F4F7F8]' : ''}`} onClick={() => pick(a)}>
                  <td className="px-4 py-2.5 font-bold text-[#0F172A]">{a.customerName}</td>
                  <td className="px-4 py-2.5 text-[#64748B]">{a.service || '—'}</td>
                  <td className="px-4 py-2.5 tabular-nums text-[#334155]">{a.date} · {a.time}</td>
                  <td className="px-4 py-2.5 text-[#64748B]">{a.specialistName || '—'}</td>
                  <td className="px-4 py-2.5">
                    <span className={`text-[10.5px] font-bold px-2 py-0.5 rounded-full ${(STATUS_COLORS[a.status] || STATUS_COLORS.pending).chip}`}>
                      {APT_STATUSES.find((s) => s.id === a.status)?.label || a.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'calendar' && (
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_19rem]">
        {range === 'day' ? (
          <div className={`${card} overflow-hidden`}>
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E4EAEE] px-5 py-3.5">
              <div>
                <h2 className="text-[14px] font-extrabold">جدول اليوم</h2>
                <p className="mt-0.5 text-[11px] text-[#64748B]">{visibleApts.length} موعد · {timelineHours.length} ساعة معروضة</p>
              </div>
              {hasCap('ops') && (
                <Link to="/appointments/gaps" className="text-[11px] font-bold text-[#0E7490] hover:text-[#059669]">أوقات فاضية اليوم ←</Link>
              )}
            </div>
            {timelineHours.length === 0 && (
              <div className="px-5 py-12 text-center text-[12.5px] text-[#94A3B8]">لا مواعيد في هذا اليوم.</div>
            )}
            <div className="divide-y divide-[#EDF1F4]">
              {timelineHours.map((h) => {
                const row = visibleApts.filter((a) => parseHourFromLabel(a.time) === h);
                return (
                  <div key={h} className="grid grid-cols-[3.75rem_minmax(0,1fr)] gap-2 px-3 py-2.5 sm:grid-cols-[4.25rem_minmax(0,1fr)] sm:gap-3 sm:px-4">
                    <div className="pt-1 text-center">
                      <p className="text-[12px] font-bold tabular-nums text-[#334155]">{formatHourLabel(h).split(' ')[0]}</p>
                      <p className="text-[10px] text-[#94A3B8]">{formatHourLabel(h).split(' ')[1]}</p>
                    </div>
                    {row.length === 0 ? (
                      <div className="flex items-center justify-between gap-3 rounded-lg border border-dashed border-[#E4EAEE] bg-[#FAFCFC] px-3 py-2">
                        <span className="text-[11px] text-[#94A3B8]">وقت فاضي هون</span>
                        {hasCap('ops') && <Link to="/appointments/gaps" className="text-[10.5px] font-bold text-[#0E7490] hover:text-[#059669]">أوقات فاضية اليوم ←</Link>}
                      </div>
                    ) : (
                      <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
                        {row.map((a) => {
                          const c = STATUS_COLORS[a.status] || STATUS_COLORS.pending;
                          return (
                            <button
                              key={a.id}
                              type="button"
                              onClick={() => pick(a)}
                              className="relative overflow-hidden rounded-2xl border bg-[#F7FBF8] px-4 py-3 text-start transition hover:bg-[#ECFDF5]"
                              style={{ borderColor: selected?.id === a.id ? c.accent : '#E4EAEE', boxShadow: selected?.id === a.id ? `0 0 0 1px ${c.accent}` : 'none' }}
                            >
                              <span className="absolute inset-y-0 start-0 w-[3px]" style={{ background: c.accent }} />
                              <div className="flex items-start justify-between gap-2 ps-1.5">
                                <p className="truncate text-[13px] font-bold text-[#0F172A]">{a.customerName || 'زبون'}</p>
                                <span className="shrink-0 rounded-full border px-1.5 py-0.5 text-[9.5px] font-bold" style={{ background: c.soft, color: c.ink, borderColor: c.softBorder }}>{c.label}</span>
                              </div>
                              <p className="mt-1 truncate ps-1.5 text-[11px] text-[#64748B]">{a.service || '—'}{a.specialistName ? ` · ${a.specialistName}` : ''}</p>
                              <p className="mt-0.5 ps-1.5 text-[10.5px] font-bold tabular-nums text-[#94A3B8]">{a.time}</p>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ) : (
          <WeeklyBoard
            weekStart={weekStart}
            hourStart={hours.start}
            hourEnd={hours.end}
            appointments={visibleApts}
            selectedId={selected?.id}
            onSelect={pick}
            selectedYmd={dayStr}
            onSelectDay={pickDate}
          />
        )}

        <div className="flex max-h-[calc(100vh-7.5rem)] flex-col gap-4 overflow-y-auto lg:sticky lg:top-24">
          <MonthDatePicker selectedDate={dayAnchor} onSelect={pickDate} counts={bookingCounts} />
          {range === 'week' && (() => {
            const listed = dayApts
              .filter((a) => staffFilter === 'all' || (a.specialistId || 'none') === staffFilter)
              .slice()
              .sort((a, b) => String(a.time || '').localeCompare(String(b.time || ''), 'ar'));
            return (
            <section className={`${card} overflow-hidden`}>
              <div className="border-b border-[#E4EAEE] px-4 py-3">
                <h2 className="text-[13px] font-extrabold">مواعيد هذا التاريخ</h2>
                <p className="mt-0.5 text-[11px] text-[#64748B]">{listed.filter((a) => a.status !== 'cancelled').length} موعد غير ملغى</p>
              </div>
              <div className="max-h-72 space-y-2 overflow-y-auto p-3">
                {listed.length === 0 && (
                  <p className="rounded-lg border border-dashed border-[#E4EAEE] px-3 py-6 text-center text-[12px] text-[#94A3B8]">لا مواعيد في هذا التاريخ.</p>
                )}
                {listed.map((a) => {
                  const c = STATUS_COLORS[a.status] || STATUS_COLORS.pending;
                  return (
                    <button
                      key={a.id}
                      type="button"
                      onClick={() => pick(a)}
                      className="relative w-full overflow-hidden rounded-lg border border-[#E4EAEE] bg-white px-3 py-2 text-start hover:border-[#CBD5E1]"
                    >
                      <span className="absolute inset-y-0 start-0 w-[3px]" style={{ background: c.accent }} />
                      <span className="block ps-2 text-[12.5px] font-bold text-[#0F172A]">{a.customerName || 'زبون'}</span>
                      <span className="mt-0.5 block ps-2 text-[11px] text-[#64748B]">{a.time || '—'}{a.service ? ` · ${a.service}` : ''}</span>
                    </button>
                  );
                })}
              </div>
            </section>
            );
          })()}
        {selected && (
        <aside className={`${card} overflow-hidden`} style={{ boxShadow: `inset 0 2px 0 ${tone.accent}` }}>
          <div className="flex items-start justify-between gap-2 border-b border-[#E4EAEE] px-4 py-3">
            <div className="min-w-0">
              <p className="truncate text-[14px] font-extrabold text-[#0F172A]">{selected.customerName}</p>
              <p className="mt-0.5 text-[11px] tabular-nums text-[#64748B]">{selected.date} · {selected.time}</p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <span className="rounded-full border px-2 py-0.5 text-[10px] font-bold" style={{ background: tone.soft, color: tone.ink, borderColor: tone.softBorder }}>
                {APT_STATUSES.find((s) => s.id === selected.status)?.label || tone.label}
              </span>
              <button type="button" onClick={() => setSelected(null)} className="grid h-6 w-6 place-items-center rounded-md text-[#94A3B8] hover:bg-[#F4F7F8] hover:text-[#334155]" aria-label="إغلاق">✕</button>
            </div>
          </div>
          <div className="space-y-3 px-4 py-3">
            <dl className="space-y-1.5 text-[11.5px]">
              <div className="flex justify-between gap-3"><dt className="text-[#94A3B8]">الخدمة</dt><dd className="truncate font-bold text-[#334155]">{selected.service || '—'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-[#94A3B8]">المختص</dt><dd className="truncate text-[#334155]">{selected.specialistName || 'بدون تعيين'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-[#94A3B8]">الفرع</dt><dd className="truncate text-[#334155]">{selected.branchName || '—'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-[#94A3B8]">الهاتف</dt><dd className="flex items-center gap-1 truncate tabular-nums text-[#334155]" dir="ltr"><FaPhone className="text-[9px] text-[#94A3B8]" /> {selected.phoneNumber || '—'}</dd></div>
            </dl>
            <div className="flex flex-wrap gap-1.5 border-t border-[#EDF1F4] pt-3">
              {selected.status === 'pending' && (
                <button type="button" onClick={() => handleStatus(selected, 'confirmed')} className="inline-flex items-center gap-1.5 rounded-lg bg-[#059669] px-3 py-1.5 text-[11.5px] font-bold text-white transition-colors hover:bg-[#047857]">
                  <FaCheckCircle className="text-[10px]" /> تأكيد
                </button>
              )}
              {selected.status === 'rescheduled' && (
                <button type="button" onClick={() => handleStatus(selected, 'confirmed')} className="rounded-lg bg-[#059669] px-3 py-1.5 text-[11.5px] font-bold text-white transition-colors hover:bg-[#047857]">تأكيد الموعد الجديد</button>
              )}
              {BOOKABLE_STATUSES.includes(selected.status) && (
                <>
                  <button type="button" onClick={() => handleStatus(selected, 'attended')} className="rounded-lg border border-[#C9EEE0] bg-[#ECFDF5] px-3 py-1.5 text-[11.5px] font-bold text-[#047857] transition-colors hover:border-[#059669]">حضر</button>
                  <button type="button" onClick={() => handleStatus(selected, 'noshow')} className="rounded-lg border border-[#F7D3D3] bg-[#FEF2F2] px-3 py-1.5 text-[11.5px] font-bold text-[#DC2626] transition-colors hover:border-[#DC2626]">لم يحضر</button>
                  <button type="button" onClick={() => handleStatus(selected, 'cancelled')} className="rounded-lg border border-[#E4EAEE] bg-white px-3 py-1.5 text-[11.5px] font-bold text-[#DC2626] transition-colors hover:border-[#F7D3D3]">إلغاء</button>
                </>
              )}
              {selected.manageToken && (
                <a href={manageUrl(clinicId, selected.manageToken)} target="_blank" rel="noreferrer" className="rounded-lg border border-[#E4EAEE] bg-white px-3 py-1.5 text-[11.5px] font-bold text-[#334155] transition-colors hover:border-[#0FA3A3] hover:text-[#0E7490]">رابط الزبون</a>
              )}
              <button type="button" onClick={() => setHistoryFor(selected)} className="rounded-lg border border-[#E4EAEE] bg-white px-3 py-1.5 text-[11.5px] font-bold text-[#334155] transition-colors hover:border-[#0FA3A3] hover:text-[#0E7490]">السجل</button>
              <button type="button" onClick={() => window.open(`https://wa.me/${waDigits(selected.phoneNumber)}`, '_blank')} aria-label="واتساب" className="grid h-8 w-8 place-items-center rounded-lg border border-[#C9EEE0] bg-[#ECFDF5] text-[#059669] transition-colors hover:border-[#059669]">
                <FaWhatsapp />
              </button>
            </div>
            {BOOKABLE_STATUSES.includes(selected.status) && (
              <div className="space-y-2 border-t border-[#EDF1F4] pt-3">
                <p className="text-[10.5px] font-bold uppercase tracking-wide text-[#94A3B8]">إعادة جدولة</p>
                <input type="date" value={reschedule.date} onChange={(e) => setReschedule({ ...reschedule, date: e.target.value })} className="w-full min-w-0 max-w-full rounded-lg border border-[#E4EAEE] bg-white px-2.5 py-1.5 text-[12px] outline-none focus:border-[#0FA3A3]" />
                <select value={reschedule.time} onChange={(e) => setReschedule({ ...reschedule, time: e.target.value })} className="w-full rounded-lg border border-[#E4EAEE] bg-white px-2.5 py-1.5 text-[12px] outline-none focus:border-[#0FA3A3]">
                  {hourOptions.map((t) => <option key={t} value={t}>{t}</option>)}
                  {reschedule.time && !hourOptions.includes(reschedule.time) && <option value={reschedule.time}>{reschedule.time}</option>}
                </select>
                <button type="button" onClick={saveReschedule} className="w-full rounded-lg border border-[#C6EEEE] bg-[#ECFEFF] py-1.5 text-[11.5px] font-bold text-[#0E7490] transition-colors hover:border-[#0FA3A3]">حفظ كإعادة جدولة</button>
              </div>
            )}
          </div>
        </aside>
        )}
        </div>
      </div>
      )}

      {unplaced.length > 0 && (
        <p className="text-[11px] text-[#B45309]">{unplaced.length} موعد هذا الأسبوع بلا ساعة مقروءة — لن يظهر في الجدول.</p>
      )}

      {cancelFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-4">
          <div className="w-full max-w-md space-y-3 rounded-xl border border-[#E4EAEE] bg-white p-5" dir="rtl">
            <h3 className="text-[14px] font-extrabold">سبب الإلغاء (اختياري)</h3>
            <p className="text-[11px] text-[#94A3B8]">يُسجَّل السبب في سجل الموعد للرجوع إليه لاحقاً.</p>
            <input value={reason} onChange={(e) => setReason(e.target.value)} aria-label="سبب الإلغاء" className="w-full rounded-lg border border-[#E4EAEE] bg-white px-2.5 py-2 text-[12.5px] outline-none focus:border-[#0FA3A3]" />
            <div className="flex gap-2">
              <button type="button" onClick={() => setCancelFor(null)} className="flex-1 rounded-lg border border-[#E4EAEE] bg-white py-2 text-[12.5px] font-bold text-[#334155] hover:border-[#CBD5E1]">تراجع</button>
              <button type="button" onClick={confirmCancel} className="flex-1 rounded-lg bg-[#DC2626] py-2 text-[12.5px] font-bold text-white hover:bg-[#B91C1C]">تأكيد الإلغاء</button>
            </div>
          </div>
        </div>
      )}

      {creating && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-4">
          <div className="w-full max-w-md space-y-2.5 rounded-xl border border-[#E4EAEE] bg-white p-5" dir="rtl">
            <h3 className="text-[14px] font-extrabold">موعد جديد</h3>
            <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="اسم الزبون" className="w-full rounded-lg border border-[#E4EAEE] bg-white px-2.5 py-2 text-[12.5px] outline-none focus:border-[#0FA3A3]" />
            <input value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} placeholder="الهاتف" className="w-full rounded-lg border border-[#E4EAEE] bg-white px-2.5 py-2 text-[12.5px] outline-none focus:border-[#0FA3A3]" dir="ltr" />
            <input value={draft.service} onChange={(e) => setDraft({ ...draft, service: e.target.value })} placeholder="الخدمة" className="w-full rounded-lg border border-[#E4EAEE] bg-white px-2.5 py-2 text-[12.5px] outline-none focus:border-[#0FA3A3]" />
            <input type="date" value={draft.date} onChange={(e) => setDraft({ ...draft, date: e.target.value })} className="w-full rounded-lg border border-[#E4EAEE] bg-white px-2.5 py-2 text-[12.5px] outline-none focus:border-[#0FA3A3]" />
            <select value={draft.time} onChange={(e) => setDraft({ ...draft, time: e.target.value })} className="w-full rounded-lg border border-[#E4EAEE] bg-white px-2.5 py-2 text-[12.5px] outline-none focus:border-[#0FA3A3]">
              {hourOptions.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
            <div className="flex gap-2 pt-1">
              <button type="button" onClick={() => setCreating(false)} className="flex-1 rounded-lg border border-[#E4EAEE] bg-white py-2 text-[12.5px] font-bold text-[#334155] hover:border-[#CBD5E1]">تراجع</button>
              <button type="button" onClick={createAppointment} className="flex-1 rounded-lg bg-[#059669] py-2 text-[12.5px] font-bold text-white hover:bg-[#047857]">حفظ</button>
            </div>
          </div>
        </div>
      )}

      {historyFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/40 p-4" onClick={() => setHistoryFor(null)}>
          <div className="w-full max-w-md rounded-xl border border-[#E4EAEE] bg-white p-5 text-[12.5px]" dir="rtl" onClick={(e) => e.stopPropagation()}>
            <h3 className="mb-3 text-[14px] font-extrabold">سجل {historyFor.customerName}</h3>
            <div className="max-h-72 space-y-1.5 overflow-y-auto">
              {(historyFor.history || []).slice().reverse().map((h, i) => (
                <p key={i} className="border-b border-[#EDF1F4] pb-1.5 text-[11.5px] text-[#64748B] last:border-0">{new Date(h.at).toLocaleString('ar')} — {h.action} {h.reason || h.from || ''} {h.to ? `→ ${h.to}` : ''}</p>
              ))}
              {!(historyFor.history || []).length && <p className="text-[#94A3B8]">لا سجل بعد</p>}
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

const Appointments = () => {
  const { pathname } = useLocation();
  if (pathname === '/appointments/waitlist') return <WaitlistView />;
  if (pathname === '/appointments/gaps') return <GapsView />;
  if (pathname === '/appointments/reminders') return <RemindersView />;
  if (pathname === '/appointments/attendance') return <AttendanceView />;
  if (pathname === '/appointments/schedule') return <ScheduleSettingsModal embedded />;
  return <AppointmentsCalendar />;
};

export default Appointments;
