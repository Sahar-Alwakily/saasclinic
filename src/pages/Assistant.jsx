import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ref, onValue } from 'firebase/database';
import { database } from '../APIFirebase/firebase';
import { useClinic } from '../context/ClinicContext';
import { mergeAptSettings } from '../utils/appointmentOps';
import { mergeSettings } from '../utils/winback';

const card = 'rounded-3xl border border-[#DCEBE2] bg-white shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)]';
const pill = 'inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-[#DCEBE2] bg-white px-3 py-2 text-[11px] font-bold text-[#334155] transition hover:border-[#A7F3D0] hover:text-[#047857] sm:px-3.5 sm:text-[12.5px]';

const Assistant = () => {
  const { clinicInfo, clinicPath } = useClinic();
  const [inbox, setInbox] = useState([]);
  const [aptSet, setAptSet] = useState(null);
  const [wbSet, setWbSet] = useState(null);

  useEffect(() => {
    if (!clinicPath) return undefined;
    const u = [
      onValue(ref(database, clinicPath('winbackInbox')), (s) => {
        setInbox(s.val() ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v })) : []);
      }),
      onValue(ref(database, clinicPath('appointmentSettings')), (s) => setAptSet(s.val())),
      onValue(ref(database, clinicPath('winbackSettings')), (s) => setWbSet(s.val())),
    ];
    return () => u.forEach((fn) => fn());
  }, [clinicPath]);

  const apt = useMemo(() => mergeAptSettings(aptSet), [aptSet]);
  const wb = useMemo(() => mergeSettings(wbSet), [wbSet]);
  const wa = clinicInfo?.whatsapp || clinicInfo?.phone || '';
  const openInbox = inbox.filter((r) => r.status === 'open' || !r.status).length;

  const kpis = [
    { short: 'محادثات', label: 'محادثات الزبونات', value: String(inbox.length), note: openInbox ? `${openInbox} بدها رد` : 'ما في بدها رد', accent: '#059669' },
    { short: 'هدوء', label: 'ساعات الهدوء', value: `${apt.quietStart}–${apt.quietEnd}`, note: 'ما منبعت فيها رسائل', accent: '#059669' },
    { short: 'رسائل', label: 'أكثر رسائل بالشهر', value: wb.contactCapPerMonth != null ? String(wb.contactCapPerMonth) : '—', note: 'لكل زبونة بالشهر', accent: '#B45309' },
  ];

  return (
    <div className="mx-auto max-w-[1360px] space-y-3 text-[#0F172A] sm:space-y-4" dir="rtl">
      <div className="flex flex-nowrap items-center justify-between gap-2">
        <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-3 py-2 text-[11px] font-bold text-[#047857] sm:px-3.5 sm:text-[12.5px]">محادثات الزبونات</span>
        <div className="flex flex-nowrap items-center gap-1.5 sm:gap-2">
          <Link to="/appointments/reminders" className={pill}>التذكيرات والقواعد</Link>
          <Link to="/winback" className={pill}>زبونات غابوا</Link>
        </div>
      </div>

      <section aria-label="مؤشرات المساعدة الذكية" className="grid grid-cols-3 gap-2 sm:gap-3">
        {kpis.map((k) => (
          <div key={k.label} className={`${card} min-w-0 px-3 py-3 sm:px-5 sm:py-4`}>
            <p className="flex items-center gap-1.5 whitespace-nowrap text-[11px] font-bold text-[#5F6F7E] sm:text-[12px]">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: k.accent }} />
              <span className="sm:hidden">{k.short}</span>
              <span className="hidden sm:inline">{k.label}</span>
            </p>
            <p className="mt-1.5 truncate text-[20px] font-extrabold leading-none tabular-nums sm:mt-2.5 sm:text-[30px]" style={{ color: k.accent }}>{k.value}</p>
            <p className="mt-1.5 hidden truncate text-[11px] text-[#5F6F7E] sm:block">{k.note}</p>
          </div>
        ))}
      </section>

      <div className="grid gap-3 md:grid-cols-3">
        <article className={`${card} p-4`}>
          <p className="text-[11px] font-bold text-[#5F6F7E]">رقم الواتساب</p>
          <p className="mt-2 truncate text-[20px] font-extrabold tabular-nums" dir="ltr">{wa || 'ما انربط بعد'}</p>
          <p className="mt-2 text-[11.5px] text-[#5F6F7E]">بينربط من إدارة المنصة</p>
        </article>
        <article className={`${card} p-4`}>
          <p className="text-[11px] font-bold text-[#5F6F7E]">ساعات الهدوء</p>
          <p className="mt-2 text-[20px] font-extrabold tabular-nums">{apt.quietStart}:00 – {apt.quietEnd}:00</p>
          <Link to="/appointments/reminders" className="mt-2 inline-block rounded-full bg-[#ECFDF5] px-3 py-1.5 text-[11.5px] font-bold text-[#047857] transition hover:bg-[#D1FAE5]">التذكيرات والقواعد</Link>
        </article>
        <article className={`${card} p-4`}>
          <p className="text-[11px] font-bold text-[#5F6F7E]">أكثر رسائل بالشهر</p>
          <p className="mt-2 text-[20px] font-extrabold tabular-nums">{wb.contactCapPerMonth ?? '—'}</p>
          <Link to="/winback" className="mt-2 inline-block rounded-full bg-[#ECFDF5] px-3 py-1.5 text-[11.5px] font-bold text-[#047857] transition hover:bg-[#D1FAE5]">زبونات غابوا</Link>
        </article>
      </div>

      <section className={`${card} p-4`}>
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[15px] font-extrabold">محادثات الزبونات</h2>
          <span className="shrink-0 rounded-full bg-[#ECFDF5] px-2.5 py-1 text-[11px] font-bold text-[#047857]">{inbox.length}</span>
        </div>
        <p className="mt-1 text-[12px] text-[#5F6F7E]">ردود الزبونات اللي وصلت عالواتساب.</p>
        {inbox.length === 0 ? (
          <div className="px-4 py-10 text-center">
            <p className="text-[14px] font-extrabold">ما في محادثات بعد</p>
            <p className="mt-1 text-[12.5px] text-[#5F6F7E]">أول ما زبونة ترد عالواتساب، محادثتها بتبين هون.</p>
          </div>
        ) : (
          <ul className="mt-3 space-y-2">
            {inbox.slice(0, 20).map((row) => (
              <li
                key={row.id}
                className="relative overflow-hidden rounded-2xl border border-[#DCEBE2] bg-[#F2FAF6] p-3 text-[13px]"
              >
                <span className="absolute inset-y-0 start-0 w-[3px]" style={{ background: row.status === 'open' || !row.status ? '#059669' : '#DCEBE2' }} />
                <div className="flex flex-wrap items-start justify-between gap-2 ps-1.5">
                  <p className="flex min-w-0 items-center gap-2 font-extrabold">
                    <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white text-[12px] font-extrabold text-[#047857]">{(row.name || row.phone || 'ز').trim().charAt(0) || 'ز'}</span>
                    <span className="truncate">{row.name || row.phone || 'زبونة'}</span>
                  </p>
                  {(row.status === 'open' || !row.status) && (
                    <span className="shrink-0 rounded-full border border-[#C9EEE0] bg-white px-2.5 py-0.5 text-[10.5px] font-bold text-[#047857]">بدها رد</span>
                  )}
                </div>
                <p className="mt-1.5 line-clamp-2 ps-1.5 text-[12px] text-[#5F6F7E]">{row.body || row.message || row.preview || 'ما في كلام'}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

export default Assistant;
