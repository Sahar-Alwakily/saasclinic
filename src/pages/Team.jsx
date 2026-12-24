import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ref, onValue } from 'firebase/database';
import { database } from '../APIFirebase/firebase';
import { useClinic } from '../context/ClinicContext';
import { parseHolidayDates } from '../utils/scheduleSlots';
import TeamNav from '../components/team/TeamNav';
import TeamStatStrip from '../components/team/TeamStatStrip';
import { FaUserTie, FaMapMarkerAlt, FaClock } from 'react-icons/fa';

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
      label: 'الموظفين',
      value: staff.length,
      hint: 'حساب كل موظف وقسمه وفرعه.',
      fact: 'موظفين شغالات',
      cta: 'افتح الموظفين',
      accent: '#059669',
      icon: FaUserTie,
    },
    {
      to: '/appointments/schedule',
      label: 'الدوام والعطل',
      value: scheduleCount,
      hint: 'أيام الدوام وساعاته لكل فرع.',
      fact: 'دوام مكتوب',
      cta: 'عدّل الدوام',
      accent: '#059669',
      icon: FaClock,
    },
    {
      to: '/branches',
      label: 'الفروع',
      value: branches.length,
      hint: 'عنوان كل فرع ورقمه.',
      fact: 'فروع العيادة',
      cta: 'افتح الفروع',
      accent: '#059669',
      icon: FaMapMarkerAlt,
    },
  ];

  const card = 'rounded-3xl border border-[#DCEBE2] bg-white shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)]';

  return (
    <div className="mx-auto min-w-0 max-w-[1360px] space-y-3 text-[#0F172A] sm:space-y-4" dir="rtl">
      <header className="flex flex-nowrap items-center gap-2">
        <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-3 py-2 text-[11px] font-bold text-[#047857] sm:px-3.5 sm:text-[12.5px]">موظفين ودوام وفروع</span>
        <span className="ms-auto inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-[#DCEBE2] bg-white px-3 py-2 text-[11px] font-bold text-[#334155] sm:px-3.5 sm:text-[12.5px]">{staff.length} موظف · {branches.length} فرع</span>
      </header>

      <TeamNav />

      <TeamStatStrip
        items={[
          { label: 'الموظفين', short: 'موظفين', value: staff.length, note: 'موظفين شغالات', accent: '#059669' },
          { label: 'الدوام المكتوب', short: 'دوام', value: scheduleCount, note: 'دوام مكتوب', accent: '#059669' },
          { label: 'الفروع', short: 'فروع', value: branches.length, note: 'فروع العيادة', accent: '#059669' },
          { label: 'عطل العيادة', short: 'عطل', value: holidays, note: 'العيادة مسكرة', accent: '#B45309' },
        ]}
      />

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {cards.map((cardItem) => {
          const Icon = cardItem.icon;
          return (
            <Link
              key={cardItem.to}
              to={cardItem.to}
              className={`${card} flex min-w-0 flex-col p-4 transition hover:border-[#A7F3D0]`}
            >
              <div className="flex min-w-0 items-start gap-2.5">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#ECFDF5] text-[#047857]">
                  <Icon className="text-[13px]" />
                </span>
                <div className="min-w-0">
                  <h3 className="truncate text-[15px] font-extrabold">{cardItem.label}</h3>
                  <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-relaxed text-[#5F6F7E]">{cardItem.hint}</p>
                </div>
              </div>
              <dl className="mt-3 grid grid-cols-2 gap-1.5">
                <div className="min-w-0 rounded-2xl bg-[#F2FAF6] px-3 py-2">
                  <dt className="text-[10.5px] font-bold text-[#5F6F7E]">{cardItem.fact}</dt>
                  <dd className="mt-0.5 truncate text-[12.5px] font-extrabold tabular-nums text-[#047857]">{cardItem.value}</dd>
                </div>
                <div className="min-w-0 rounded-2xl bg-[#F2FAF6] px-3 py-2">
                  <dt className="text-[10.5px] font-bold text-[#5F6F7E]">افتحها</dt>
                  <dd className="mt-0.5 truncate text-[12.5px] font-extrabold text-[#047857]">{cardItem.cta}</dd>
                </div>
              </dl>
            </Link>
          );
        })}
      </div>

      <section className={`${card} p-4`}>
        <h2 className="text-[15px] font-extrabold">كيف الدوام بيأثر عالمواعيد؟</h2>
        <div className="mt-3 grid gap-1.5 md:grid-cols-3">
          {[
            'أيام دوام الموظف وساعاتها هي الأوقات اللي الزبون بيقدر يحجز عنده.',
            'بيوم عطلة الموظف ما بينحجز عنده.',
            'وبيوم عطلة العيادة ما في حجز بالعيادة كلها.',
          ].map((text) => (
            <p key={text} className="rounded-2xl bg-[#F2FAF6] px-3 py-2.5 text-[12.5px] leading-relaxed text-[#5F6F7E]">{text}</p>
          ))}
        </div>
      </section>
    </div>
  );
};

export default Team;
