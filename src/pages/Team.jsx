import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ref, onValue } from 'firebase/database';
import { database } from '../APIFirebase/firebase';
import { useClinic } from '../context/ClinicContext';
import { parseHolidayDates } from '../utils/scheduleSlots';
import TeamNav from '../components/team/TeamNav';
import TeamStatStrip from '../components/team/TeamStatStrip';
import { FaUserTie, FaMapMarkerAlt, FaClock, FaChevronLeft } from 'react-icons/fa';

const Team = () => {
  const { clinicPath } = useClinic();
  const [staff, setStaff] = useState([]);
  const [branches, setBranches] = useState([]);
  const [schedules, setSchedules] = useState({});

  useEffect(() => {
    if (!clinicPath) return undefined;
    const u = [
      onValue(ref(database, clinicPath('users')), (s) => {
        const list = s.val() ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v })) : [];
        setStaff(list.filter((x) => x.role !== 'admin'));
      }),
      onValue(ref(database, clinicPath('branches')), (s) => setBranches(s.val() ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v })) : [])),
      onValue(ref(database, clinicPath('scheduleSettings')), (s) => setSchedules(s.val() || {})),
    ];
    return () => u.forEach((fn) => fn());
  }, [clinicPath]);

  const scheduleCount = Object.keys(schedules).filter((key) => key !== '_clinicHolidays').length;
  const holidays = parseHolidayDates(schedules._clinicHolidays?.holidays).length;

  const cards = [
    {
      to: '/staff',
      label: 'الموظفات',
      value: staff.length,
      hint: 'حساب كل موظفة وقسمها وفرعها.',
      cta: 'افتحي الموظفات',
      accent: '#059669',
      icon: FaUserTie,
    },
    {
      to: '/appointments/schedule',
      label: 'الدوام والعطل',
      value: scheduleCount,
      hint: 'أيام الدوام وساعاته لكل فرع.',
      cta: 'عدلي الدوام',
      accent: '#059669',
      icon: FaClock,
    },
    {
      to: '/branches',
      label: 'الفروع',
      value: branches.length,
      hint: 'عنوان كل فرع ورقمه.',
      cta: 'افتحي الفروع',
      accent: '#059669',
      icon: FaMapMarkerAlt,
    },
  ];

  return (
    <div className="mx-auto max-w-[1360px] space-y-5 text-[#0F172A]" dir="rtl">
      <header className="space-y-2">
        <span className="inline-flex whitespace-nowrap rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-3 py-2 text-[11px] font-bold text-[#047857] sm:text-[12.5px]">موظفات ودوام وفروع</span>
        <TeamNav />
      </header>

      <TeamStatStrip
        items={[
          { label: 'الموظفات', short: 'موظفات', value: staff.length, note: 'موظفات شغالات', accent: '#059669' },
          { label: 'الدوام المكتوب', short: 'دوام', value: scheduleCount, note: 'دوام مكتوب', accent: '#059669' },
          { label: 'الفروع', short: 'فروع', value: branches.length, note: 'فروع العيادة', accent: '#059669' },
          { label: 'عطل العيادة', short: 'عطل', value: holidays, note: 'العيادة مسكرة', accent: '#B45309' },
        ]}
      />

      <div className="grid gap-3 md:grid-cols-3">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.to}
              to={card.to}
              className="group relative overflow-hidden rounded-3xl border border-[#E7F5EE] bg-white p-3.5 shadow-[0_2px_12px_rgba(5,150,105,0.06)] transition-colors hover:border-[#C9EEE0] sm:p-4"
            >
              <span className="absolute inset-y-0 start-0 w-[3px]" style={{ background: card.accent }} />
              <div className="flex items-start justify-between gap-3 ps-1.5">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#ECFDF5]" style={{ color: card.accent }}>
                      <Icon className="text-[11px]" />
                    </span>
                    <p className="text-[12.5px] font-bold text-[#334155]">{card.label}</p>
                  </div>
                  <p className="mt-2 text-[24px] font-bold leading-none tabular-nums sm:text-[32px] sm:font-light" style={{ color: card.accent }}>
                    {card.value}
                  </p>
                  <p className="mt-2 hidden text-[10.5px] text-[#94A3B8] sm:block">{card.hint}</p>
                </div>
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full border border-[#E7F5EE] text-[#94A3B8] transition-colors group-hover:border-[#059669] group-hover:text-[#047857]">
                  <FaChevronLeft className="text-[9px]" />
                </span>
              </div>
              <p className="mt-2.5 border-t border-[#E7F5EE] ps-1.5 pt-2 text-[11px] font-bold text-[#047857]">{card.cta}</p>
            </Link>
          );
        })}
      </div>

      <section className="rounded-3xl border border-[#E7F5EE] bg-white px-4 py-3.5 shadow-[0_2px_12px_rgba(5,150,105,0.06)] sm:px-5 sm:py-4">
        <h2 className="text-[13px] font-extrabold">كيف الدوام بيأثر عالمواعيد؟</h2>
        <div className="mt-2 grid gap-2.5 text-[11.5px] text-[#64748B] md:grid-cols-3">
          <p><span className="me-1.5 inline-block h-1.5 w-1.5 rounded-full bg-[#059669]" /> أيام دوام الموظفة وساعاتها هي الأوقات اللي الزبونة بتقدر تحجز عندها.</p>
          <p><span className="me-1.5 inline-block h-1.5 w-1.5 rounded-full bg-[#059669]" /> بيوم عطلة الموظفة ما بينحجز عندها.</p>
          <p><span className="me-1.5 inline-block h-1.5 w-1.5 rounded-full bg-[#B45309]" /> وبيوم عطلة العيادة ما في حجز بالعيادة كلها.</p>
        </div>
      </section>
    </div>
  );
};

export default Team;
