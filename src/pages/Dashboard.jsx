import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ref, onValue, set } from 'firebase/database';
import { database } from '../APIFirebase/firebase';
import { useClinic } from '../context/ClinicContext';
import {
  clinicHealth, dailyTasks, interventionAlerts, occupancyInsights, toYmd, hourFromTime,
} from '../utils/clinicInsights';
import { APT_STATUSES } from '../utils/statuses';
import { parseTime } from '../utils/timeParse';
import SetupChecklist from '../components/dashboard/SetupChecklist';

// نفس ألوان سحر المعتمدة (الأخضر) لكن أنعم: بطاقات بيضاء، مساحات، وظل خفيف.
const GREEN = '#059669';
const GREEN_SOFT = '#10B981';
const TEAL = '#0FA3A3';
const RED = '#DC2626';
const AMBER = '#B45309';

// تسميات الحالات من المصدر الواحد (APT_STATUSES) + ألوان الشرائح محلية
const APT_CLS = {
  pending: 'bg-[#FFFBEB] text-[#B45309] border-[#F3E2C2]',
  confirmed: 'bg-[#ECFDF5] text-[#047857] border-[#C9EEE0]',
  cancelled: 'bg-[#FEF2F2] text-[#DC2626] border-[#F7D3D3]',
  attended: 'bg-[#ECFDF5] text-[#047857] border-[#C9EEE0]',
  noshow: 'bg-[#FEF2F2] text-[#DC2626] border-[#F7D3D3]',
  rescheduled: 'bg-[#ECFEFF] text-[#0E7490] border-[#C8EDF2]',
};
const APT_STATUS = Object.fromEntries(
  APT_STATUSES.map((s) => [s.id, { label: s.short, cls: APT_CLS[s.id] || 'bg-slate-50 text-slate-500 border-slate-200' }]),
);

const APT_ACCENT = {
  confirmed: GREEN,
  attended: GREEN,
  pending: '#D97706',
  cancelled: RED,
  noshow: RED,
  rescheduled: TEAL,
};

const panel = 'rounded-3xl border border-[#DCEBE2] bg-white shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)]';
// أسماء قصيرة لأعمدة خريطة الازدحام على التلفون (الأحد=0)
const DAY_SHORT = ['أحد', 'إثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة', 'سبت'];
const linkTone = 'font-bold text-[#0FA3A3] hover:text-[#059669]';

const Dashboard = () => {
  const { clinicInfo, clinicPath, clinicId, loadingClinic, userRole, userCategory, hasCap, hasFeature = () => true } = useClinic();
  const navigate = useNavigate();

  const [appointments, setAppointments] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [schedules, setSchedules] = useState({});
  const [branches, setBranches] = useState([]);
  const [waitlist, setWaitlist] = useState([]);
  const [messages, setMessages] = useState([]);
  const [orders, setOrders] = useState([]);
  const [products, setProducts] = useState([]);
  const [settings, setSettings] = useState(null);
  const [loadingData, setLoadingData] = useState(true);
  const [editingTarget, setEditingTarget] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 60000);
    return () => clearInterval(t);
  }, []);
  const [targetDraft, setTargetDraft] = useState('');
  const [targetError, setTargetError] = useState('');

  useEffect(() => {
    if (loadingClinic || !clinicId || !clinicPath) return undefined;
    const appointmentsPath = clinicPath('appointments');
    if (!appointmentsPath) return undefined;
    setLoadingData(true);
    const fail = () => setLoadingData(false);
    const unsubs = [
      onValue(ref(database, appointmentsPath), (snap) => {
        let all = snap.val() ? Object.entries(snap.val()).map(([id, item]) => ({ id, ...item })) : [];
        if (userRole === 'worker' && userCategory) {
          all = all.filter((apt) => apt.category === userCategory);
        }
        setAppointments(all);
        setLoadingData(false);
      }, fail),
      onValue(ref(database, clinicPath('customers')), (snap) => {
        setCustomers(snap.val() ? Object.entries(snap.val()).map(([id, item]) => ({ id, ...item })) : []);
      }, fail),
      onValue(ref(database, clinicPath('scheduleSettings')), (s) => setSchedules(s.val() || {}), fail),
      onValue(ref(database, clinicPath('branches')), (s) => setBranches(s.val() ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v })) : []), fail),
      onValue(ref(database, clinicPath('waitlist')), (s) => setWaitlist(s.val() ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v })) : []), fail),
      onValue(ref(database, clinicPath('winbackMessages')), (s) => setMessages(s.val() ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v })) : []), fail),
      onValue(ref(database, clinicPath('orders')), (s) => setOrders(s.val() ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v })) : []), fail),
      onValue(ref(database, clinicPath('products')), (s) => setProducts(s.val() ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v })) : []), fail),
      onValue(ref(database, clinicPath('appointmentSettings')), (s) => setSettings(s.val()), fail),
    ];
    return () => unsubs.forEach((u) => u());
  }, [clinicPath, clinicId, loadingClinic, userRole, userCategory]);

  const health = useMemo(() => clinicHealth({ appointments, customers }), [appointments, customers]);
  const tasks = useMemo(
    () => dailyTasks({ appointments, schedules, branches, messages, settings }),
    [appointments, schedules, branches, messages, settings],
  );
  const alerts = useMemo(
    () => interventionAlerts({ appointments, customers, waitlist, tasks, health }),
    [appointments, customers, waitlist, tasks, health],
  );
  const occupancy = useMemo(
    () => occupancyInsights({ appointments, schedules, branches }),
    [appointments, schedules, branches],
  );

  if (loadingClinic || loadingData) {
    return (
      <div className="flex justify-center items-center h-64" role="status" aria-label="جاري التحميل">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-[#0FA3A3]" />
      </div>
    );
  }

  const score = health.score;
  const now = new Date(nowMs);
  // التحية بتوقيت المحل (القدس) لا توقيت الجهاز، والصباح من ٥ حتى الظهر
  let hour = now.getHours();
  try {
    hour = Number(new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Jerusalem', hour: 'numeric', hourCycle: 'h23',
    }).format(now)) % 24;
  } catch { /* يبقى توقيت الجهاز */ }
  const greet = hour >= 5 && hour < 12 ? 'صباح الخير' : 'مساء الخير';
  const who = clinicInfo?.ownerName || clinicInfo?.name || 'وَرَفَ';
  const todayYmd = toYmd(new Date());
  const todayApts = appointments.filter((a) => a.date === todayYmd);
  const pendingToday = todayApts.filter((a) => a.status === 'pending').length;
  const cancelledToday = todayApts.filter((a) => a.status === 'cancelled').length;
  const attendRate = health.curr?.attendRate;
  const visibleAlerts = alerts.filter((a) => {
    if (a.to === '/winback' && !hasCap('winback')) return false;
    return true;
  });

  // ----- هدف الشهر (مواعيد فقط) -----
  const monthlyTarget = Number(settings?.dashboardBookingTarget) || 0;
  const monthTotal = health.curr?.total ?? 0;
  const targetPct = monthlyTarget ? Math.min(100, Math.round((monthTotal / monthlyTarget) * 100)) : 0;

  const saveTarget = async () => {
    const value = Math.round(Number(targetDraft));
    if (!Number.isFinite(value) || value <= 0) {
      setTargetError('أدخل رقماً أكبر من صفر');
      return;
    }
    try {
      await set(ref(database, clinicPath('appointmentSettings/dashboardBookingTarget')), value);
      setEditingTarget(false);
      setTargetError('');
    } catch {
      setTargetError('ما زمّت الحفظ — تحقق من الصلاحية');
    }
  };

  // ----- شريط المؤشرات -----
  const kpis = [
    {
      id: 'today',
      label: 'مواعيد اليوم',
      value: todayApts.length,
      note: `${pendingToday} ناطر تأكيد · ${cancelledToday} ملغى`,
      accent: GREEN,
    },
    {
      id: 'month',
      label: 'مواعيد هذا الشهر',
      value: monthTotal,
      note: monthlyTarget ? `الهدف ${monthlyTarget} · ${targetPct}%` : `كل المواعيد ${appointments.length}`,
      accent: TEAL,
    },
    {
      id: 'customers',
      label: 'الزباين',
      value: customers.length,
      note: 'مسجّلات في العيادة',
      accent: '#94A3B8',
    },
    {
      id: 'attend',
      label: 'صحة العيادة',
      value: score == null ? '—' : score,
      note: attendRate == null ? 'لا عيّنة حضور بعد' : `نسبة الحضور ${attendRate}%`,
      accent: score != null && score < 70 ? RED : GREEN_SOFT,
    },
  ];

  // ----- جدول اليوم -----
  const hourMap = {};
  todayApts.forEach((a) => {
    const h = hourFromTime(a.time);
    if (h == null) return;
    (hourMap[h] = hourMap[h] || []).push(a);
  });
  const busyHours = Object.keys(hourMap).map(Number).sort((a, b) => a - b);
  // الساعات اللي فيها مواعيد بس — صفوف فاضية من 9 لـ5 كانت تزحم الشاشة
  const tlHours = busyHours;
  const hourLabel = (h) => `${h % 12 === 0 ? 12 : h % 12}:00 ${h < 12 ? 'ص' : 'م'}`;

  // ----- النبض: الموعد الجاري والقادم -----
  const minutesNow = now.getHours() * 60 + now.getMinutes();
  const toTimed = (a) => {
    const h = hourFromTime(a.time);
    if (h == null) return null;
    const [, m] = parseTime(a.time);
    return { ...a, minutes: h * 60 + m };
  };
  const timed = todayApts
    .filter((a) => !['cancelled', 'noshow'].includes(a.status))
    .map(toTimed)
    .filter(Boolean)
    .sort((a, b) => a.minutes - b.minutes);
  const currentApt = timed.find((a) => a.status !== 'attended' && a.minutes <= minutesNow && minutesNow < a.minutes + 45);
  const nextApt = timed.find((a) => a.minutes > minutesNow);
  const minutesToNext = nextApt ? nextApt.minutes - minutesNow : null;
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowFirst = appointments
    .filter((a) => a.date === toYmd(tomorrow) && !['cancelled', 'noshow'].includes(a.status))
    .map(toTimed)
    .filter(Boolean)
    .sort((a, b) => a.minutes - b.minutes)[0];

  // ----- زباين بدون موعد والمتجر -----
  const waiting = waitlist.filter((w) => w.status === 'waiting' || w.status === 'offered');
  const nextGap = (occupancy.lookahead || []).find((d) => d.gaps > 0);
  const pendingOrders = orders.filter((o) => o.status === 'pending').length;
  const activeProducts = products.filter((p) => p.active !== false);
  const lowStock = activeProducts.filter((p) => Number(p.stock) <= 5);

  // ----- خريطة حرارة الازدحام (يوم × ساعة) -----
  const heatSince = new Date(now);
  heatSince.setDate(heatSince.getDate() - 60);
  const heatSinceYmd = toYmd(heatSince);
  const heatSample = appointments.filter((a) => a.status !== 'cancelled' && a.date >= heatSinceYmd && a.date <= todayYmd);
  const heatHours = occupancy.byHour.map((h) => h.hour);
  const heatMatrix = occupancy.byDay.map(() => heatHours.map(() => 0));
  heatSample.forEach((a) => {
    const h = hourFromTime(a.time);
    const d = new Date(`${a.date}T12:00:00`);
    if (h == null || Number.isNaN(d.getTime())) return;
    const hi = heatHours.indexOf(h);
    if (hi < 0) return;
    heatMatrix[d.getDay()][hi] += 1;
  });
  const heatMax = Math.max(1, ...heatMatrix.flat());

  const tallyBranch = (list) => {
    const row = { total: 0, pending: 0, attended: 0, noshow: 0, today: 0 };
    list.forEach((a) => {
      if (a.status === 'cancelled') return;
      row.total += 1;
      if (a.status === 'pending') row.pending += 1;
      if (a.status === 'attended') row.attended += 1;
      if (a.status === 'noshow') row.noshow += 1;
      if (a.date === todayYmd) row.today += 1;
    });
    return row;
  };
  const branchRows = branches.map((b) => ({
    id: b.id,
    name: b.name || 'فرع',
    address: b.address || '',
    phone: b.phone || '',
    ...tallyBranch(appointments.filter((a) => a.branchId === b.id || (b.name && a.branchName === b.name))),
  }));
  const weekBooked = (occupancy.lookahead || []).reduce((n, d) => n + d.booked, 0);
  const weekGaps = (occupancy.lookahead || []).reduce((n, d) => n + d.gaps, 0);

  const railTasks = [
    { to: '/appointments', label: 'بانتظار التأكيد', count: tasks.pending.length, tone: tasks.pending.length ? AMBER : GREEN },
    { to: '/appointments/attendance', label: 'غياب اليوم', count: tasks.noshowToday.length, tone: tasks.noshowToday.length ? RED : GREEN },
    ...(hasCap('ops') ? [{ to: '/appointments/gaps', label: 'أوقات فاضية', count: tasks.gaps.length, tone: TEAL }] : []),
    ...(hasCap('winback') ? [{ to: '/winback', label: 'رسائل فاشلة', count: tasks.failed.length, tone: tasks.failed.length ? RED : GREEN }] : []),
  ];

  return (
    <div className="max-w-[1360px] mx-auto space-y-5 sm:space-y-7 text-[#0F172A]">
      <SetupChecklist />
      {/* ---------- ترويسة ---------- */}
      <header className="overflow-hidden rounded-[28px] border border-[#C9EEE0] bg-gradient-to-l from-[#ECFDF5] via-white to-white px-5 py-6 shadow-[0_16px_40px_-28px_rgba(5,150,105,0.45)] sm:px-7">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-[24px] font-extrabold leading-snug sm:text-[28px]">{greet}، {who}</h1>
            <p className="mt-1 text-[13px] text-[#4B5D6E]">نظرة سريعة على محلك اليوم — كل شي مهم بمكان واحد.</p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/appointments?new=1"
              className="inline-flex items-center gap-2 rounded-full bg-[#059669] px-5 py-2.5 text-[13.5px] font-bold text-white shadow-[0_10px_20px_-12px_rgba(5,150,105,0.8)] transition hover:bg-[#047857]"
            >
              + موعد جديد
            </Link>
            <Link
              to="/appointments"
              className="inline-flex items-center gap-2 rounded-full border border-[#C9EEE0] bg-white px-5 py-2.5 text-[13.5px] font-bold text-[#047857] transition hover:bg-[#ECFDF5]"
            >
              جدول اليوم
            </Link>
          </div>
        </div>
      </header>

      {/* ---------- شريط المؤشرات ---------- */}
      <section aria-label="مؤشرات العيادة" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {kpis.map((k) => (
          <div
            key={k.id}
            className="rounded-3xl border border-[#DCEBE2] bg-white p-4 shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)] sm:p-5"
          >
            <p className="flex items-center gap-2 text-[12px] font-bold text-[#4B5D6E]">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[#ECFDF5]">
                <span className="h-2 w-2 rounded-full" style={{ background: k.accent }} />
              </span>
              {k.label}
            </p>
            <p className="mt-3 text-[34px] font-extrabold leading-none tabular-nums">{k.value}</p>
            {k.id === 'month' ? (
              editingTarget ? (
                <div className="mt-1.5 flex items-center gap-1">
                  <input
                    type="number"
                    min="1"
                    dir="ltr"
                    aria-label="هدف الشهر بالمواعيد"
                    value={targetDraft}
                    onChange={(e) => setTargetDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') saveTarget();
                      if (e.key === 'Escape') setEditingTarget(false);
                    }}
                    className="h-6 w-16 rounded border border-[#CBD5E1] px-1.5 text-[11px] tabular-nums outline-none focus:border-[#0FA3A3]"
                  />
                  <button type="button" onClick={saveTarget} className="text-[10.5px] font-bold text-[#059669]">حفظ</button>
                  <button type="button" onClick={() => { setEditingTarget(false); setTargetError(''); }} className="text-[10.5px] text-[#94A3B8]">إلغاء</button>
                </div>
              ) : monthlyTarget ? (
                <button
                  type="button"
                  onClick={() => {
                    setTargetDraft(String(monthlyTarget));
                    setTargetError('');
                    setEditingTarget(true);
                  }}
                  className="mt-2 block w-full text-start text-[11.5px] leading-relaxed text-[#5F6F7E] hover:text-[#047857]"
                  title="تعديل هدف الشهر"
                >
                  {k.note}
                </button>
              ) : (
                <p className="mt-2 text-[11.5px] leading-relaxed text-[#5F6F7E]">{k.note}</p>
              )
            ) : (
              <p className="mt-2 text-[11.5px] leading-relaxed text-[#5F6F7E]">{k.note}</p>
            )}
            {k.id === 'month' && monthlyTarget > 0 && !editingTarget && (
              <div className="mt-1.5 flex h-0.5 w-full justify-end overflow-hidden rounded-full bg-[#E4EAEE]" dir="ltr">
                <div className="h-full rounded-full bg-[#0FA3A3]" style={{ width: `${targetPct}%` }} />
              </div>
            )}
            {k.id === 'month' && targetError && <p className="mt-1 text-[9px] text-[#DC2626]">{targetError}</p>}
          </div>
        ))}
      </section>

      {/* ---------- جدول اليوم + عمود المتابعة ---------- */}
      <div className="grid gap-4 sm:gap-5 xl:grid-cols-[1.6fr_0.8fr]">
        <section className={panel}>
          <div className="border-b border-[#E4EAEE] px-5 py-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-extrabold">جدول اليوم</h2>
                <p className="mt-0.5 text-[11px] text-[#64748B]">
                  {todayApts.length} موعد · {occupancy.todayBooked} محجوز · {occupancy.gapsToday} وقت فاضي
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-2 py-0.5 text-[10.5px] font-bold text-[#047857]">
                  امتلاء {occupancy.todayFill == null ? '—' : `${occupancy.todayFill}%`}
                </span>
                <Link to="/appointments" className="text-[11px] font-bold text-[#0FA3A3] hover:text-[#059669]">الجدول الكامل ←</Link>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[#EDF1F4] pt-2.5 text-[11px]">
              <span className="flex min-w-0 items-center gap-1.5">
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${currentApt ? 'bg-[#059669]' : 'bg-[#CBD5E1]'}`} />
                <span className="text-[#94A3B8]">الآن</span>
                {currentApt ? (
                  <Link to="/appointments" className="truncate font-bold hover:text-[#0E7490]">{currentApt.time} · {currentApt.customerName}</Link>
                ) : (
                  <span className="text-[#64748B]">لا موعد جارٍ</span>
                )}
              </span>
              <span className="h-3 w-px bg-[#E4EAEE]" aria-hidden="true" />
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#0FA3A3]" />
                <span className="text-[#94A3B8]">التالي</span>
                {nextApt ? (
                  <>
                    <Link to="/appointments" className="truncate font-bold hover:text-[#0E7490]">{nextApt.time} · {nextApt.customerName}</Link>
                    {minutesToNext != null && <span className="shrink-0 text-[#94A3B8]">بعد {minutesToNext} د</span>}
                  </>
                ) : tomorrowFirst ? (
                  <>
                    <Link to="/appointments" className="truncate font-bold hover:text-[#0E7490]">غداً {tomorrowFirst.time} · {tomorrowFirst.customerName}</Link>
                    <span className="shrink-0 text-[#94A3B8]">أول موعد</span>
                  </>
                ) : (
                  <span className="text-[#64748B]">لا مواعيد قادمة</span>
                )}
              </span>
            </div>
          </div>

          <div className="px-5 py-4">
            {todayApts.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#64748B]">لا مواعيد مسجّلة اليوم — ابدأ بإضافة موعد.</p>
            ) : (
              <div className="space-y-0">
                {tlHours.map((h) => {
                  const items = (hourMap[h] || []).slice().sort((a, b) => String(a.time).localeCompare(String(b.time)));
                  return (
                    <div key={h} className="grid grid-cols-[54px_1fr] gap-3">
                      <span className="pt-1.5 text-[10.5px] tabular-nums text-[#94A3B8]">{hourLabel(h)}</span>
                      <div className="space-y-2 py-1.5">
                        {items.length === 0 && <p className="pt-1 text-[10.5px] text-[#CBD5E1]">—</p>}
                        {items.map((a) => {
                          const st = APT_STATUS[a.status] || { label: a.status || '—', cls: 'bg-slate-50 text-slate-500 border-slate-200' };
                          return (
                            <Link
                              key={a.id}
                              to="/appointments"
                              className="block rounded-2xl border border-[#DCEBE2] bg-[#F7FBF8] px-4 py-3 transition hover:border-[#A7F3D0] hover:bg-[#ECFDF5]"
                              style={{
                                borderInlineStartWidth: 3,
                                borderInlineStartColor: APT_ACCENT[a.status] || '#94A3B8',
                              }}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <p className="truncate text-[12.5px] font-bold">{a.customerName || 'زبون'}</p>
                                <span className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-bold ${st.cls}`}>{st.label}</span>
                              </div>
                              <p className="mt-0.5 truncate text-[10.5px] text-[#64748B]">
                                {a.service || 'خدمة غير محددة'}
                                {a.branchName ? ` · ${a.branchName}` : ''}
                                {a.specialistName ? ` · ${a.specialistName}` : ''}
                              </p>
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        <aside className="space-y-5">
          {/* تنبيهات المتابعة */}
          <section className={panel}>
            <div className="flex items-center justify-between border-b border-[#E4EAEE] px-5 py-3.5">
              <h2 className="text-[14px] font-extrabold">تنبيهات المتابعة</h2>
              <span className="rounded-full border border-[#F7D3D3] bg-[#FEF2F2] px-2 py-0.5 text-[10.5px] font-bold text-[#DC2626]">{visibleAlerts.length}</span>
            </div>
            <div className="space-y-2 p-4 pt-3">
              {visibleAlerts.length === 0 && (
                <p className="rounded-lg border border-[#C9EEE0] bg-[#ECFDF5] px-3 py-3 text-center text-[12.5px] font-bold text-[#047857]">
                  لا بند يحتاج تدخلاً الآن.
                </p>
              )}
              {visibleAlerts.slice(0, 4).map((a) => (
                <article
                  key={a.id}
                  className="relative overflow-hidden rounded-lg border border-[#E4EAEE] bg-[#F8FBFC] px-3 py-2.5 ps-4"
                >
                  <span
                    className="absolute inset-y-0 start-0 w-[3px]"
                    style={{ background: a.severity === 'high' ? '#DC2626' : a.severity === 'warn' ? '#B45309' : '#0FA3A3' }}
                  />
                  <p className="text-[12.5px] font-bold leading-snug text-[#0F172A]">{a.title}</p>
                  <p className="mt-1 text-[10.5px] leading-relaxed text-[#64748B]">{a.detail}</p>
                  {a.to && (
                    <button type="button" onClick={() => navigate(a.to)} className={`mt-1.5 text-[10.5px] ${linkTone}`}>
                      فتح ←
                    </button>
                  )}
                </article>
              ))}
            </div>
          </section>

          {/* زباين بدون موعد */}
          {hasCap('ops') && (
            <section className={panel}>
              <div className="flex items-center justify-between border-b border-[#E4EAEE] px-5 py-3.5">
                <h2 className="text-[14px] font-extrabold">زباين بدون موعد</h2>
                <span className={`rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${waiting.length ? 'border-[#F3E2C2] bg-[#FFFBEB] text-[#B45309]' : 'border-[#C9EEE0] bg-[#ECFDF5] text-[#047857]'}`}>
                  {waiting.length}
                </span>
              </div>
              <div className="px-5 py-2">
                <div className="flex items-center justify-between border-b border-[#F1F5F7] py-2 text-[12px]">
                  <span className="text-[#334155]">بالانتظار</span>
                  <span className="text-[15px] font-bold tabular-nums" style={{ color: waiting.length ? AMBER : GREEN }}>{waiting.length}</span>
                </div>
                <div className="flex items-center justify-between gap-3 py-2 text-[12px]">
                  <span className="shrink-0 text-[#334155]">أقرب وقت فاضي</span>
                  <span className="text-start text-[10.5px] font-bold text-[#0E7490]">
                    {nextGap ? `${nextGap.name} · ${nextGap.gaps} ${nextGap.gaps >= 3 && nextGap.gaps <= 10 ? 'أوقات فاضية' : 'وقت فاضي'}` : 'ما في وقت فاضي بـ٧ أيام'}
                  </span>
                </div>
                <Link to="/appointments/waitlist" className={`inline-block pb-1 text-[10.5px] ${linkTone}`}>عرض زباين بدون موعد ←</Link>
              </div>
            </section>
          )}

          {/* المتجر — بس للنوع اللي عنده منتجات */}
          {hasFeature('products') && (
          <section className={panel}>
            <div className="flex items-center justify-between border-b border-[#E4EAEE] px-5 py-3.5">
              <h2 className="text-[14px] font-extrabold">المتجر</h2>
              <Link to="/products?tab=orders" className="text-[10.5px] font-bold text-[#0FA3A3] hover:text-[#059669]">فتح ←</Link>
            </div>
            <div className="px-5 py-2">
              <Link to="/products?tab=orders" className="flex items-center justify-between border-b border-[#F1F5F7] py-2 text-[12px] hover:text-[#0FA3A3]">
                <span className="text-[#334155]">طلبات بانتظار التنفيذ</span>
                <span className="text-[15px] font-bold tabular-nums" style={{ color: pendingOrders ? AMBER : GREEN }}>{pendingOrders}</span>
              </Link>
              <Link to="/products" className="flex items-center justify-between border-b border-[#F1F5F7] py-2 text-[12px] hover:text-[#0FA3A3]">
                <span className="text-[#334155]">مخزون منخفض</span>
                <span className="text-[15px] font-bold tabular-nums" style={{ color: lowStock.length ? RED : GREEN }}>{lowStock.length}</span>
              </Link>
              <div className="flex items-center justify-between py-2 text-[12px]">
                <span className="text-[#334155]">منتجات نشطة</span>
                <span className="text-[15px] font-bold tabular-nums text-[#64748B]">{activeProducts.length}</span>
              </div>
              <p className="pb-1 text-[9.5px] text-[#94A3B8]">تنبيه المخزون عند ٥ وحدات أو أقل</p>
            </div>
          </section>
          )}

          {/* مهام سريعة */}
          <section className={panel}>
            <div className="flex items-center justify-between border-b border-[#E4EAEE] px-5 py-3.5">
              <h2 className="text-[14px] font-extrabold">مهام اليوم</h2>
              <span className="text-[10.5px] font-bold text-[#64748B]">{tasks.pending.length + tasks.followups.length + tasks.failed.length + tasks.noshowToday.length}</span>
            </div>
            <ul className="px-5 py-2">
              {railTasks.map((t) => (
                <li key={t.to + t.label}>
                  <Link to={t.to} className="flex items-center justify-between gap-2 border-b border-[#F1F5F7] py-2 text-[12px] last:border-0 hover:text-[#0FA3A3]">
                    <span className="text-[#334155]">{t.label}</span>
                    <span className="text-[15px] font-bold tabular-nums" style={{ color: t.tone }}>{t.count}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>

      {/* ---------- الفروع ---------- */}
      <section>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-[15px] font-extrabold">{branchRows.length === 2 ? 'الفرعان' : branchRows.length === 1 ? 'الفرع' : 'الفروع'}</h2>
          <Link to="/branches" className="text-[11px] font-bold text-[#0FA3A3] hover:text-[#059669]">الفروع والجداول</Link>
        </div>
        {branchRows.length === 0 && <p className={`${panel} p-5 text-sm text-[#64748B]`}>لا فروع محفوظة بعد.</p>}
        {branchRows.length > 0 && (
          <div className={`grid gap-4 ${branchRows.length === 1 ? 'grid-cols-1' : 'md:grid-cols-2'}`}>
            {branchRows.map((b) => {
              const seen = b.attended + b.noshow;
              const rate = seen ? Math.round((b.attended / seen) * 100) : 0;
              return (
                <article key={b.id} className={`${panel} p-5`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="truncate text-[15px] font-extrabold">{b.name}</h3>
                      {b.address && <p className="mt-1 text-[11px] text-[#64748B]">{b.address}</p>}
                      {b.phone && <p className="mt-0.5 text-[11px] text-[#64748B]" dir="ltr">{b.phone}</p>}
                    </div>
                    <span className="shrink-0 rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-2 py-1 text-[10.5px] font-bold text-[#047857]">{b.today} اليوم</span>
                  </div>
                  <div className="mt-4 grid grid-cols-3 divide-x divide-[#E4EAEE] border-y border-[#E4EAEE] text-center [direction:rtl]">
                    <div className="py-2.5">
                      <p className="text-[10px] text-[#64748B]">المواعيد</p>
                      <p className="text-[17px] font-bold tabular-nums">{b.total}</p>
                    </div>
                    <div className="py-2.5">
                      <p className="text-[10px] text-[#B45309]">ناطر تأكيد</p>
                      <p className="text-[17px] font-bold tabular-nums text-[#B45309]">{b.pending}</p>
                    </div>
                    <div className="py-2.5">
                      <p className="text-[10px] text-[#047857]">حضر</p>
                      <p className="text-[17px] font-bold tabular-nums text-[#047857]">{b.attended}</p>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center gap-2">
                    <div className="flex h-1.5 flex-1 justify-end overflow-hidden rounded-full bg-[#EDF3F5]" dir="ltr">
                      <div className="h-full rounded-full bg-[#0FA3A3]" style={{ width: `${rate}%` }} />
                    </div>
                    <span className="text-[11px] font-bold text-[#0E7490]">{rate}% حضور</span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* ---------- خريطة الازدحام + ملاحظات ---------- */}
      {/* min-w-0 مهم: بدونه عرض الخريطة بيكسر الشبكة وبيزحلق الصفحة عالتلفون */}
      <div className="grid min-w-0 gap-5 xl:grid-cols-[1.3fr_0.7fr]">
        <section className={`${panel} min-w-0 overflow-hidden`}>
          <div className="flex flex-col gap-2 border-b border-[#E4EAEE] px-4 py-4 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between sm:gap-3 sm:px-5">
            <div className="min-w-0">
              <h2 className="text-[15px] font-extrabold">خريطة الازدحام الأسبوعية</h2>
              <p className="mt-0.5 text-[12px] leading-relaxed text-[#5F6F7E]">آخر 60 يوماً · {heatSample.length} موعد · اليوم × الساعة</p>
            </div>
            <div className="flex shrink-0 items-center gap-1 text-[11px] text-[#5F6F7E]" aria-label="مفتاح الألوان: الأغمق يعني ازدحاماً أكثر">
              أقل
              {[0.15, 0.35, 0.55, 0.8].map((v) => (
                <span key={v} className="h-3 w-3 rounded-[4px]" style={{ background: `rgba(5,150,105,${v})` }} />
              ))}
              أكثر
            </div>
          </div>
          {/* بلا عرض أدنى وبلا تمرير أفقي: الأعمدة السبعة بتتقاسم عرض التلفون */}
          <div className="px-3 pb-4 pt-4 sm:px-5 sm:pt-5">
            <div
              className="grid gap-1 sm:gap-1.5"
              style={{ gridTemplateColumns: '32px repeat(7, minmax(0, 1fr))' }}
              role="img"
              aria-label={`خريطة ازدحام آخر 60 يوماً، ${heatSample.length} موعد موزعة على أيام الأسبوع والساعات`}
            >
              <span />
              {occupancy.byDay.map((d) => (
                <span key={d.i} className="min-w-0 pb-1 text-center text-[10px] font-bold leading-tight text-[#4B5D6E] sm:text-[11px]">
                  <span className="sm:hidden">{DAY_SHORT[d.i] || d.name}</span>
                  <span className="hidden sm:inline">{d.name}</span>
                </span>
              ))}
              {heatHours.map((h, hi) => (
                <React.Fragment key={h}>
                  <span className="flex items-center justify-end pe-0.5 text-[10px] tabular-nums text-[#5F6F7E]">{hourLabel(h)}</span>
                  {occupancy.byDay.map((d) => {
                    const c = heatMatrix[d.i]?.[hi] || 0;
                    const ratio = c / heatMax;
                    return (
                      <div
                        key={`${d.i}-${h}`}
                        title={`${d.name} ${hourLabel(h)}: ${c}`}
                        className="grid h-7 min-w-0 place-items-center rounded-md text-[10px] font-semibold tabular-nums sm:h-6 sm:rounded-lg"
                        style={{
                          background: c ? `rgba(5,150,105,${(0.12 + ratio * 0.78).toFixed(2)})` : '#F1F7F3',
                          color: ratio > 0.5 ? '#FFFFFF' : '#3F5548',
                        }}
                      >
                        {c || ''}
                      </div>
                    );
                  })}
                </React.Fragment>
              ))}
            </div>
            <p className="mt-3 text-[11px] leading-relaxed text-[#5F6F7E]">
              الرقم داخل المربع = عدد المواعيد في تلك الساعة، والأخضر الأغمق يعني ازدحاماً أكثر. السبت عادةً مغلق.
            </p>
          </div>
          <div className="grid grid-cols-3 divide-x divide-[#E4EAEE] border-t border-[#E4EAEE] text-center [direction:rtl]">
            <div className="min-w-0 px-1 py-3">
              <p className="text-[11px] leading-tight text-[#047857]">محجوز 7 أيام</p>
              <p className="mt-0.5 text-[16px] font-bold tabular-nums text-[#047857]">{weekBooked}</p>
            </div>
            <div className="min-w-0 px-1 py-3">
              <p className="text-[11px] leading-tight text-[#5F6F7E]">أوقات فاضية 7 أيام</p>
              <p className="mt-0.5 text-[16px] font-bold tabular-nums text-[#4B5D6E]">{weekGaps}</p>
            </div>
            <div className="min-w-0 px-1 py-3">
              <p className="text-[11px] leading-tight text-[#5F6F7E]">امتلاء اليوم</p>
              <p className="mt-0.5 text-[16px] font-bold tabular-nums">{occupancy.todayFill == null ? '—' : `${occupancy.todayFill}%`}</p>
            </div>
          </div>
        </section>

        <section className={`${panel} min-w-0 overflow-hidden`}>
          <div className="border-b border-[#E4EAEE] px-4 py-4 sm:px-5">
            <h2 className="text-[15px] font-extrabold">ملاحظات ذكية</h2>
            <p className="mt-0.5 text-[12px] text-[#5F6F7E]">من مواعيد آخر 60 يوماً</p>
          </div>
          <ul className="space-y-2.5 px-4 py-4 sm:px-5">
            {(occupancy.tips || []).map((tip) => (
              <li key={tip} className="flex min-w-0 gap-2.5 rounded-2xl bg-[#F0F9F4] px-3.5 py-3 text-[13px] leading-relaxed text-[#243B31]">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#059669]" />
                <span className="min-w-0 [overflow-wrap:anywhere]">{tip}</span>
              </li>
            ))}
            {health.curr?.attendRate != null && (
              <li className="flex min-w-0 gap-2.5 rounded-2xl bg-[#ECFDF5] px-3.5 py-3 text-[13px] font-semibold leading-relaxed text-[#047857]">
                <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-[#059669]" />
                <span className="min-w-0 [overflow-wrap:anywhere]">نسبة الحضور هذا الشهر {health.curr.attendRate}%.</span>
              </li>
            )}
            {(occupancy.tips || []).length === 0 && health.curr?.attendRate == null && (
              <li className="rounded-2xl bg-[#F0F9F4] px-3.5 py-3 text-[13px] leading-relaxed text-[#4B5D6E]">
                لسا ما في ملاحظات — بتظهر هون بس تتجمع مواعيد أكثر.
              </li>
            )}
            {(occupancy.services || []).length > 0 && (
              <li className="min-w-0 rounded-2xl border border-[#DCEBE2] px-3.5 py-3">
                <p className="mb-2 text-[12px] font-bold text-[#4B5D6E]">أكثر الخدمات حجزاً</p>
                <div className="space-y-1.5">
                  {occupancy.services.map((s) => (
                    <p key={s.name} className="flex min-w-0 items-baseline justify-between gap-3 text-[13px]">
                      <span className="min-w-0 [overflow-wrap:anywhere]">{s.name}</span>
                      <span className="shrink-0 rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[12px] font-bold tabular-nums text-[#047857]">{s.count}</span>
                    </p>
                  ))}
                </div>
              </li>
            )}
          </ul>
        </section>
      </div>

    </div>
  );
};

export default Dashboard;
