import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ref, onValue } from 'firebase/database';
import { CalendarPlus, Image as ImageIcon, Lock, RefreshCw, UserRound, Users } from 'lucide-react';
import { FaBars } from 'react-icons/fa';
import { database } from '../APIFirebase/firebase';
import { useClinic } from '../context/ClinicContext';
import { useShellNav } from '../components/layout/shellNav';
import ThemeToggle from '../components/dashboard/ThemeToggle';
import NotificationBell from '../components/layout/NotificationBell';
import { toYmd } from '../utils/clinicInsights';
import {
  appointmentsTodayPhrase,
  formatTimelineTime,
  greetingForHour,
  lapsedPatients,
  lapsedPhrase,
  monthIncomeStats,
  newPatientStats,
  noShowStats,
  reviewPhrase,
  reviewSummary,
  sortAppointmentsByTime,
  todayAppointmentStats,
  tomorrowUnconfirmed,
  unconfirmedTomorrowPhrase,
  unrepliedReviews,
} from '../utils/dashboardHome';

const card = 'rounded-[22px] bg-white shadow-[0_16px_40px_-28px_rgba(15,23,42,0.55)] dark:ring-1 dark:ring-[#2a3944]';

function Trend({ delta }) {
  if (delta == null) return null;
  const up = delta > 0;
  const down = delta < 0;
  const tone = up ? 'text-[#1F8A5B]' : down ? 'text-[#C45C4A]' : 'text-[#94A3B8]';
  const arrow = up ? '↑' : down ? '↓' : '–';
  return (
    <p className={`mt-3 inline-flex items-center gap-1 text-[12.5px] font-bold tabular-nums ${tone}`}>
      <span aria-hidden="true">{arrow}</span>
      <span>{Math.abs(delta)}%</span>
    </p>
  );
}

function StatCard({ label, value, delta, bubble, icon }) {
  return (
    <article className={`${card} px-5 py-5`}>
      <div className={`grid h-11 w-11 place-items-center rounded-full ${bubble}`}>{icon}</div>
      <p className="mt-4 text-[13px] font-medium text-[#64748B]">{label}</p>
      <p className="mt-1 text-[32px] font-extrabold leading-none tracking-tight text-[#0F172A] tabular-nums">{value}</p>
      <Trend delta={delta} />
    </article>
  );
}

function statusView(status) {
  if (status === 'confirmed') return { label: 'أكدت', tone: 'ok' };
  if (status === 'pending') return { label: 'ابعت التذكير', tone: 'nudge', remind: true };
  if (status === 'attended') return { label: 'حضرت', tone: 'ok' };
  if (status === 'rescheduled') return { label: 'أُعيد', tone: 'ok' };
  if (status === 'noshow') return { label: 'لم تحضر', tone: 'muted' };
  if (status === 'cancelled') return { label: 'ملغى', tone: 'muted' };
  return { label: '—', tone: 'muted' };
}

const CHIP = {
  ok: 'bg-[#E5F6EC] text-[#217A52] dark:bg-[rgba(16,185,129,0.18)] dark:text-[#6EE7B7]',
  nudge: 'bg-[#FDE8D8] text-[#C56B3A] dark:bg-[rgba(180,83,9,0.2)] dark:text-[#F0C4A8]',
  muted: 'bg-[#F3F5F7] text-[#64748B] dark:bg-[#1a2830] dark:text-[#9aa7b0]',
};

const DOT = {
  ok: 'bg-[#3E8F6A]',
  nudge: 'bg-[#E2A57A]',
  muted: 'bg-[#C5CDD4]',
};

const Dashboard = () => {
  const { clinicInfo, clinicPath, clinicId, loadingClinic, userRole, userCategory, hasCap } = useClinic();
  const navigate = useNavigate();
  const { setOpen } = useShellNav();
  const [appointments, setAppointments] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [orders, setOrders] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [loadingData, setLoadingData] = useState(true);
  const [reviewOpen, setReviewOpen] = useState(false);

  useEffect(() => {
    if (loadingClinic) return undefined;
    if (!clinicId || !clinicPath) {
      setLoadingData(false);
      return undefined;
    }
    const appointmentsPath = clinicPath('appointments');
    if (!appointmentsPath) {
      setLoadingData(false);
      return undefined;
    }
    setLoadingData(true);
    let left = 4;
    const done = () => {
      left -= 1;
      if (left <= 0) setLoadingData(false);
    };
    const fail = () => setLoadingData(false);
    const read = (path, setter) => onValue(ref(database, path), (snap) => {
      const val = snap.val();
      setter(val ? Object.entries(val).map(([id, item]) => ({ id, ...item })) : []);
      done();
    }, fail);
    const unsubs = [
      onValue(ref(database, appointmentsPath), (snap) => {
        let all = snap.val() ? Object.entries(snap.val()).map(([id, item]) => ({ id, ...item })) : [];
        if (userRole === 'worker' && userCategory) all = all.filter((apt) => apt.category === userCategory);
        setAppointments(all);
        done();
      }, fail),
      read(clinicPath('customers'), setCustomers),
      read(clinicPath('orders'), setOrders),
      read(clinicPath('reviews'), setReviews),
    ];
    return () => unsubs.forEach((u) => u());
  }, [clinicPath, clinicId, loadingClinic, userRole, userCategory]);

  if (loadingClinic || loadingData) {
    return (
      <div className="flex h-64 items-center justify-center" role="status" aria-label="جاري التحميل">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#E4EAEE] border-t-[#3E8F6A]" />
      </div>
    );
  }

  const now = new Date();
  const todayYmd = toYmd(now);
  const todayStats = todayAppointmentStats(appointments, now);
  const patients = newPatientStats(customers, now);
  const missed = noShowStats(appointments, now);
  const income = monthIncomeStats(orders, now);
  const agenda = sortAppointmentsByTime(appointments.filter((a) => a.date === todayYmd && a.status !== 'cancelled'));
  const unconfirmed = tomorrowUnconfirmed(appointments, now);
  const lapsed = lapsedPatients(customers, appointments, now);
  const pendingReviews = unrepliedReviews(reviews);
  const latestReview = pendingReviews[0] ? reviewSummary(pendingReviews[0]) : null;
  const who = clinicInfo?.ownerName || clinicInfo?.name || 'أهلًا';
  const greet = greetingForHour(now.getHours());

  const attention = [
    unconfirmed.length > 0 && {
      id: 'tomorrow',
      text: unconfirmedTomorrowPhrase(unconfirmed.length),
      label: 'ذكّريهم',
      icon: UserRound,
      chip: 'bg-[#E5F6EC] text-[#2F7D57] dark:bg-[rgba(16,185,129,0.18)] dark:text-[#6EE7B7]',
      onClick: () => navigate('/appointments'),
    },
    lapsed.length > 0 && {
      id: 'lapsed',
      text: lapsedPhrase(lapsed.length),
      label: 'راسلهم',
      icon: Lock,
      chip: 'bg-[#F3EEF8] text-[#7A6A9A] dark:bg-[rgba(139,92,246,0.16)] dark:text-[#DDD6FE]',
      onClick: () => navigate(hasCap('winback') ? '/winback' : '/customers'),
    },
    pendingReviews.length > 0 && {
      id: 'review',
      text: reviewPhrase(pendingReviews.length),
      label: 'اعرضي',
      icon: Lock,
      chip: 'bg-[#EAF1FB] text-[#5E7EA8] dark:bg-[rgba(14,116,144,0.16)] dark:text-[#BAE6FD]',
      onClick: () => setReviewOpen((open) => !open),
    },
  ].filter(Boolean);

  const openCreate = () => navigate('/appointments', { state: { openCreate: true } });

  return (
    <div className="space-y-6 text-[#0F172A]">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <button
            type="button"
            className="mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-white text-[#64748B] shadow-sm lg:hidden dark:bg-[#152029] dark:text-[#E8EEEA]"
            aria-label="فتح القائمة"
            onClick={() => setOpen(true)}
          >
            <FaBars size={14} />
          </button>
          <div className="min-w-0">
            <h1 className="truncate text-[26px] font-extrabold tracking-tight sm:text-[30px]">{greet} {who}</h1>
            <p className="mt-1 text-[13.5px] text-[#94A3B8]">{appointmentsTodayPhrase(todayStats.count)}</p>
          </div>
          <div className="mt-1 hidden items-center gap-2 sm:flex">
            <ThemeToggle />
            <NotificationBell />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 sm:hidden">
            <ThemeToggle />
            <NotificationBell />
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#3E8F6A] px-5 py-2.5 text-[14px] font-bold text-white shadow-[0_10px_24px_-14px_rgba(62,143,106,0.95)] transition-colors hover:bg-[#347A5B]"
          >
            موعد جديد
            <span aria-hidden="true">+</span>
          </button>
        </div>
      </header>

      <section aria-label="مؤشرات اليوم" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="مواعيد اليوم"
          value={todayStats.count}
          delta={todayStats.delta}
          bubble="bg-[#E7F6EE] text-[#2F8F62] dark:bg-[rgba(16,185,129,0.16)] dark:text-[#6EE7B7]"
          icon={<CalendarPlus size={18} strokeWidth={1.75} />}
        />
        <StatCard
          label="مرضى جدد"
          value={patients.count}
          delta={patients.delta}
          bubble="bg-[#FDEEE4] text-[#D08A62] dark:bg-[rgba(180,83,9,0.16)] dark:text-[#F0C4A8]"
          icon={<Users size={18} strokeWidth={1.75} />}
        />
        <StatCard
          label="لم يحضروا"
          value={missed.count}
          delta={missed.delta}
          bubble="bg-[#F3EEF8] text-[#B09BCF] dark:bg-[rgba(139,92,246,0.16)] dark:text-[#DDD6FE]"
          icon={<ImageIcon size={18} strokeWidth={1.75} />}
        />
        <StatCard
          label="دخل الشهر"
          value={(
            <span dir="ltr" className="inline-flex items-baseline gap-1">
              <span className="text-[0.62em] font-bold" style={{ fontFamily: 'IBM Plex Sans, system-ui, sans-serif' }}>₪</span>
              {Math.round(income.amount).toLocaleString('en-US')}
            </span>
          )}
          delta={income.delta}
          bubble="bg-[#EEF3FB] text-[#8EADD4] dark:bg-[rgba(14,116,144,0.16)] dark:text-[#BAE6FD]"
          icon={<RefreshCw size={18} strokeWidth={1.75} />}
        />
      </section>

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_300px]">
        <section className={`${card} px-5 py-5 sm:px-6`} aria-label="جدول اليوم">
          <h2 className="text-[16px] font-extrabold">جدول اليوم</h2>
          {agenda.length === 0 ? (
            <p className="py-10 text-center text-[13.5px] text-[#64748B]">ما في مواعيد على جدول اليوم.</p>
          ) : (
            <ol className="relative mt-4">
              <span className="absolute bottom-3 top-3 w-px bg-[#E6EEE8] dark:bg-[#2a3944]" style={{ insetInlineStart: 4 }} aria-hidden="true" />
              {agenda.map((apt) => {
                const view = statusView(apt.status);
                return (
                  <li key={apt.id} className="relative flex items-center gap-3 py-3">
                    <span className={`relative z-10 h-2.5 w-2.5 shrink-0 rounded-full ring-4 ring-white dark:ring-[#152029] ${DOT[view.tone]}`} />
                    <span className="w-12 shrink-0 text-[13.5px] font-bold tabular-nums">{formatTimelineTime(apt.time)}</span>
                    <span className="w-[4.5rem] shrink-0 truncate text-[13.5px] font-semibold sm:w-24">{apt.customerName || 'مريضة'}</span>
                    <span className="min-w-0 flex-1 truncate text-[13px] text-[#94A3B8]">{apt.service ? `— ${apt.service}` : '—'}</span>
                    {view.remind ? (
                      <button
                        type="button"
                        onClick={() => navigate('/appointments')}
                        title="يفتح الحجوزات. الإرسال ما بيصير من هون."
                        className={`shrink-0 rounded-full px-3 py-1 text-[11.5px] font-bold ${CHIP.nudge}`}
                      >
                        {view.label}
                      </button>
                    ) : (
                      <span className={`shrink-0 rounded-full px-3 py-1 text-[11.5px] font-bold ${CHIP[view.tone]}`}>{view.label}</span>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <aside className={`${card} px-5 py-5`} aria-label="بدها انتباه">
          <h2 className="text-[16px] font-extrabold">بدها انتباه</h2>
          {attention.length === 0 ? (
            <p className="py-8 text-center text-[13px] text-[#64748B]">ما في بند بده انتباه هلق.</p>
          ) : (
            <ul className="mt-2">
              {attention.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.id} className="border-b border-[#F1F5F7] py-3 last:border-0">
                    <div className="flex items-center justify-between gap-3">
                      <p className="min-w-0 text-[13.5px] font-medium leading-snug">{item.text}</p>
                      <button
                        type="button"
                        onClick={item.onClick}
                        className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${item.chip}`}
                      >
                        <Icon size={12} strokeWidth={1.75} />
                        {item.label}
                      </button>
                    </div>
                    {item.id === 'review' && reviewOpen && latestReview && (
                      <p className="mt-2 text-[12px] leading-relaxed text-[#64748B]">
                        {latestReview.name}
                        {latestReview.rating != null ? ` · ${latestReview.rating}/5` : ''}
                        {latestReview.text ? ` — ${latestReview.text}` : ' — بلا نص'}
                      </p>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </aside>
      </div>
    </div>
  );
};

export default Dashboard;
