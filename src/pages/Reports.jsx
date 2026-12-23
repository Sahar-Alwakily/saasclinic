import React, { useEffect, useMemo, useState } from 'react';
import { ref, onValue } from 'firebase/database';
import { Download } from 'lucide-react';
import { toast, ToastContainer } from 'react-toastify';
import { database } from '../APIFirebase/firebase';
import { useClinic } from '../context/ClinicContext';
import { statusRates } from '../utils/appointmentOps';
import { buildClinicReport, deltaText } from '../utils/clinicReport';
import { filesReportHtml, numbersReportHtml, openReportPdf } from '../utils/reportPrint';

const STATUS = {
  review: 'مراجعة',
  active: 'شغالة',
  paused: 'واقفة شوي',
  stopped: 'واقفة',
};

const card = 'rounded-3xl border border-[#E7F5EE] bg-white shadow-[0_2px_12px_rgba(5,150,105,0.06)]';
const primary = 'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#059669] px-3 py-2 text-[11px] font-bold text-white shadow-[0_10px_20px_-12px_rgba(5,150,105,0.8)] transition hover:bg-[#047857] sm:px-4 sm:text-[12.5px]';
const ghost = 'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-3 py-2 text-[11px] font-bold text-[#047857] transition hover:border-[#059669] sm:text-[12.5px]';
const chipMint = 'rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-2.5 py-0.5 text-[10px] font-bold text-[#047857]';
const chipRose = 'rounded-full border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-0.5 text-[10px] font-bold text-[#B91C1C]';
const chipGold = 'rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-0.5 text-[10px] font-bold text-[#B45309]';
const chipSky = 'rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-2.5 py-0.5 text-[10px] font-bold text-[#047857]';
const chipMuted = 'rounded-full border border-[#E7F5EE] bg-[#F0FDF9] px-2.5 py-0.5 text-[10px] font-bold text-[#64748B]';

const Reports = () => {
  const { clinicPath, clinicInfo } = useClinic();
  const [appointments, setAppointments] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [services, setServices] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [messages, setMessages] = useState([]);
  const [offers, setOffers] = useState([]);
  const [groupOffers, setGroupOffers] = useState([]);
  const [blog, setBlog] = useState([]);
  const [orders, setOrders] = useState([]);
  const [settings, setSettings] = useState(null);
  const [optOuts, setOptOuts] = useState({});
  const [ready, setReady] = useState(false);
  const [openClient, setOpenClient] = useState(null);

  useEffect(() => {
    if (!clinicPath) {
      setReady(false);
      return undefined;
    }
    const settled = Array(11).fill(false);
    const mark = (index) => {
      if (settled[index]) return;
      settled[index] = true;
      if (settled.every(Boolean)) setReady(true);
    };
    const read = (path, setter, index) => onValue(
      ref(database, clinicPath(path)),
      (s) => {
        const val = s.val();
        setter(val ? Object.entries(val).map(([id, v]) => ({ id, ...(typeof v === 'object' && v ? v : { value: v }) })) : []);
        mark(index);
      },
      () => mark(index),
    );
    const u = [
      read('appointments', setAppointments, 0),
      read('customers', setCustomers, 1),
      read('services', setServices, 2),
      read('winbackCampaigns', setCampaigns, 3),
      read('winbackMessages', setMessages, 4),
      read('winbackOffers', setOffers, 5),
      read('groupOffers', setGroupOffers, 6),
      read('blog', setBlog, 7),
      read('orders', setOrders, 8),
      onValue(ref(database, clinicPath('winbackSettings')), (s) => {
        setSettings(s.val());
        mark(9);
      }, () => mark(9)),
      onValue(ref(database, clinicPath('winbackOptOuts')), (s) => {
        setOptOuts(s.val() || {});
        mark(10);
      }, () => mark(10)),
    ];
    return () => u.forEach((fn) => fn());
  }, [clinicPath]);

  const report = useMemo(
    () => buildClinicReport({
      appointments, customers, services, settings, messages, optOuts, campaigns, offers, groupOffers, blog, orders,
    }),
    [appointments, customers, services, settings, messages, optOuts, campaigns, offers, groupOffers, blog, orders],
  );
  const rates = statusRates(appointments);
  const clinicName = clinicInfo?.name || 'العيادة';

  const download = (kind) => {
    const ok = kind === 'files'
      ? openReportPdf({ title: 'ملفات الزبونات وجلساتهن', clinicName, html: filesReportHtml(report.files) })
      : openReportPdf({ title: 'تقرير المواعيد والعروض', clinicName, html: numbersReportHtml(report) });
    if (!ok) toast.error('ما تجهز الملف، جربي مرة ثانية واختاري حفظ PDF.');
  };

  const downloadClient = (client) => {
    const ok = openReportPdf({
      title: `ملف ${client.name}`,
      clinicName,
      html: filesReportHtml([client]),
    });
    if (!ok) toast.error('ما تجهز الملف، جربي مرة ثانية واختاري حفظ PDF.');
  };

  if (!ready) {
    return <div className="flex h-64 items-center justify-center"><div className="h-10 w-10 animate-spin rounded-full border-2 border-[#E4EAEE] border-t-[#059669]" /></div>;
  }

  const { health, today, campaigns: camp, marketing, returns, files } = report;

  const kpis = [
    { label: 'مواعيد هالشهر', short: 'مواعيد', value: String(health.curr.total), note: deltaText(health.deltas.book), accent: '#059669' },
    {
      label: 'نسبة الحضور',
      short: 'حضور',
      value: health.curr.attendRate == null ? '—' : `${health.curr.attendRate}%`,
      note: `الشهر الماضي ${health.prev.attendRate == null ? '—' : `${health.prev.attendRate}%`}`,
      accent: '#059669',
    },
    { label: 'مواعيد اليوم', short: 'اليوم', value: String(today.total), note: `${today.pending} ناطرة · ${today.cancelled} انلغت`, accent: '#B45309' },
    { label: 'الزبونات', short: 'زبونات', value: String(customers.length), note: `رجعوا ${returns.cameBack.length} · غابوا ${returns.stayedAway.length}`, accent: '#059669' },
  ];

  return (
    <div className="mx-auto max-w-[1360px] space-y-5 text-[#0F172A]" dir="rtl">
      <ToastContainer position="top-left" rtl />
      <header className="flex flex-nowrap items-center justify-between gap-2">
        <span className="shrink-0 whitespace-nowrap rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-3 py-2 text-[11px] font-bold text-[#047857] sm:text-[12.5px]">كل التقارير</span>
        <div className="flex flex-nowrap gap-2">
          <button type="button" onClick={() => download('numbers')} className={primary}>
            <Download size={14} /> نزّلي الأرقام
          </button>
          <button type="button" onClick={() => download('files')} className={ghost}>
            <Download size={14} /> ملفات الزبونات
          </button>
        </div>
      </header>

      <section aria-label="أرقام التقارير" className="grid grid-cols-4 gap-2 lg:gap-3">
        {kpis.map((k) => (
          <div key={k.label} className="min-w-0 rounded-3xl border border-[#E7F5EE] bg-white px-2.5 py-3 shadow-[0_2px_12px_rgba(5,150,105,0.06)] sm:px-5 sm:py-4">
            <p className="flex items-center gap-1 text-[10px] font-bold leading-tight text-[#64748B] sm:text-[11px]">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: k.accent }} />
              <span className="sm:hidden">{k.short}</span>
              <span className="hidden sm:inline">{k.label}</span>
            </p>
            <p className="mt-1.5 text-[20px] font-bold leading-none tabular-nums sm:text-[30px] sm:font-light" style={{ color: k.accent }}>{k.value}</p>
            <p className="mt-1.5 hidden truncate text-[10.5px] text-[#7C8A99] sm:block">{k.note}</p>
          </div>
        ))}
      </section>

      <section className={`${card} p-4`}>
        <h2 className="text-[15px] font-bold">كيف تغيّرت المواعيد</h2>
        <p className="mt-1 text-[12px] text-[#64748B]">من أول الشهر لليوم، مقابل نفس الأيام من الشهر الماضي.</p>
        <div className="mt-4 overflow-hidden rounded-2xl border border-[#E7F5EE]">
          <table className="w-full text-[12.5px] sm:text-[13px]">
            <thead className="bg-[#F0FDF9] text-[11px] font-bold text-[#64748B]">
              <tr>
                <th className="p-2.5 text-right sm:p-3">شو</th>
                <th className="p-2.5 text-right sm:p-3">هالشهر</th>
                <th className="p-2.5 text-right sm:p-3">الشهر الماضي</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7F5EE]">
              {[
                ['المواعيد', health.curr.total, health.prev.total],
                ['إجت', health.curr.attended, health.prev.attended],
                ['ما إجت', health.curr.noshow, health.prev.noshow],
                ['انلغت', health.curr.cancelled, health.prev.cancelled],
                ['ناطرة', health.curr.pending, health.prev.pending],
                ['أكدت', health.curr.confirmed, health.prev.confirmed],
              ].map(([label, now, prev]) => (
                <tr key={label}>
                  <td className="p-2.5 font-bold sm:p-3">{label}</td>
                  <td className="p-2.5 tabular-nums sm:p-3">{now}</td>
                  <td className="p-2.5 tabular-nums text-[#64748B] sm:p-3">{prev}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <span className={chipMint}>إجت {rates.attended}</span>
          <span className={chipRose}>ما إجت {rates.noshow}</span>
          <span className={chipGold}>انلغت {rates.cancelled}</span>
          <span className={chipSky}>ناطرة {rates.pending}</span>
          <span className={chipMuted}>أكدت {rates.confirmed}</span>
        </div>
      </section>

      <section className={`${card} p-4`}>
        <h2 className="text-[15px] font-bold">الحملات والمواعيد</h2>
        <p className="mt-1 text-[12px] text-[#64748B]">
          إجوا من حملة {camp.linked} · بدون حملة {camp.plain}.
        </p>
        {camp.rows.length === 0 && <p className="mt-4 text-[13px] text-[#94A3B8]">ما في حملات بعد.</p>}
        <div className="mt-3 space-y-2">
          {camp.rows.map((r) => (
            <article key={r.id} className="relative overflow-hidden rounded-2xl bg-[#F0FDF9] px-4 py-3 ps-5 text-[13px]">
              <span className="absolute inset-y-0 start-0 w-[3px] bg-[#059669]" />
              <p className="font-bold">
                {r.name}{' '}
                <span className={r.status === 'active' ? chipMint : chipMuted}>{STATUS[r.status] || r.status}</span>
              </p>
              <p className="mt-1 text-[12px] text-[#64748B]">
                انبعتت لـ {r.targets} · حجزوا {r.bookings} · إجوا {r.attended} · رسائل {r.sent} · ما وصلت {r.failed} · ردوا {r.replied}
              </p>
              <p className="mt-1 text-[11px] text-[#94A3B8]">
                {r.before30 == null
                  ? 'الحملة لسا ما انبعتت.'
                  : `قبل الحملة ${r.before30} حجز · بعدها ${r.after30} حجز`}
              </p>
            </article>
          ))}
        </div>
      </section>

      <section className={`${card} p-4`}>
        <h2 className="text-[15px] font-bold">عروض للزبونات</h2>
        <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-3">
          <Fact label="الحملات" value={`${marketing.campaigns} · شغالة ${marketing.active}`} />
          <Fact label="الرسائل" value={`${marketing.sent} وصلت · ${marketing.failed} ما وصلت · ${marketing.read} قرأوها`} />
          <Fact label="العروض" value={`${marketing.approvedOffers} موافق عليها من ${marketing.offers}`} />
          <Fact label="عروض جماعية" value={`${marketing.openGroups} شغالة من ${marketing.groupOffers}`} />
          <Fact label="المقالات" value={`${marketing.blog} مقال`} />
          <Fact label="الطلبيات" value={`${marketing.orders}`} />
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <NameList title="زبونات رجعوا" hint="إجوا أكثر من مرة ولسا بيجوا، أو عندهن موعد جاي." rows={returns.cameBack} empty="ما في زبونات رجعوا بعد." />
        <NameList title="زبونات غابوا" hint="صارلهن زمان ما إجوا، وما عندهن موعد جاي." rows={returns.stayedAway} away empty="ما في زبونات غابوا." />
      </section>

      <section className={`${card} p-4`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-[15px] font-bold">ملفات الزبونات وجلساتهن</h2>
            <p className="mt-1 text-[12px] text-[#64748B]">نزّلي ملف كل زبونة مع جلساتها الموقعة.</p>
          </div>
          <button type="button" onClick={() => download('files')} className={primary}>
            <Download size={14} /> نزّلي الكل
          </button>
        </div>
        {files.length === 0 && <p className="mt-6 text-center text-[13px] text-[#94A3B8]">ما في ملفات بعد.</p>}
        <div className="mt-4 space-y-2">
          {files.map((c) => (
            <article key={c.id} className="overflow-hidden rounded-2xl border border-[#E7F5EE] bg-white">
              <div className="flex items-center gap-2 px-3 py-2">
                <button type="button" onClick={() => setOpenClient(openClient === c.id ? null : c.id)} className="min-w-0 flex-1 py-1 text-right">
                  <span className="block truncate font-bold">{c.name}</span>
                  <span className="text-[11px] text-[#64748B]" dir="ltr">{c.phone || '—'} · {c.stamps.length} جلسة موقعة</span>
                </button>
                <button type="button" onClick={() => downloadClient(c)} className={`${ghost} shrink-0`}>
                  <Download size={14} /> PDF
                </button>
              </div>
              {openClient === c.id && (
                <div className="space-y-3 border-t border-[#E7F5EE] px-4 pb-4 pt-3 text-[13px]">
                  {c.doNotContact && <p className={`inline-flex ${chipRose}`}>وقفي عروضها</p>}
                  {c.medical.length === 0 && <p className="text-[12px] text-[#94A3B8]">ما في معلومات صحية مكتوبة</p>}
                  {c.medical.map(([k, v]) => <p key={k}><span className="font-bold">{k}: </span>{v}</p>)}
                  {c.stamps.length === 0 && <p className="text-[12px] text-[#94A3B8]">ما في جلسات موقعة بعد</p>}
                  {c.stamps.map((s) => (
                    <div key={s.id} className="rounded-2xl bg-[#F0FDF9] p-3">
                      <p className="font-bold">{s.services.map((svc) => (svc.zones ? `${svc.title} (${svc.zones})` : svc.title)).join('، ')}</p>
                      <p className="mt-1 text-[11px] text-[#64748B]">
                        {s.recordedAt ? new Date(s.recordedAt).toLocaleString('ar') : '—'} · {s.recordedBy || '—'}
                      </p>
                      {s.note && <p className="mt-2 text-[12px]">{s.note}</p>}
                      {String(s.signature || '').startsWith('data:image') && (
                        <img src={s.signature} alt="توقيع الجلسة" className="mt-2 h-12 rounded-2xl border border-[#E7F5EE] bg-white" />
                      )}
                    </div>
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      </section>
    </div>
  );
};

function Fact({ label, value }) {
  return (
    <div className="min-w-0 rounded-2xl bg-[#F0FDF9] px-3 py-2.5 sm:px-4 sm:py-3">
      <p className="text-[11px] font-bold text-[#64748B]">{label}</p>
      <p className="mt-1 text-[13px] font-bold text-[#0F172A]">{value}</p>
    </div>
  );
}

function NameList({ title, hint, rows, empty, away }) {
  return (
    <div className={`${card} p-4`}>
      <h2 className="text-[15px] font-bold">{title}</h2>
      <p className="mt-1 text-[12px] text-[#64748B]">{hint}</p>
      {rows.length === 0 && <p className="mt-4 text-[13px] text-[#94A3B8]">{empty}</p>}
      <ul className="mt-3 max-h-80 space-y-2 overflow-y-auto">
        {rows.map((j) => (
          <li key={j.phoneKey} className="flex justify-between gap-2 rounded-2xl bg-[#F0FDF9] px-3 py-2 text-[13px]">
            <span className="font-bold">{j.displayName}</span>
            <span className={`text-[11px] font-bold tabular-nums ${away ? 'text-[#B91C1C]' : 'text-[#047857]'}`}>
              {away ? `غايبة ${j.daysSince} يوم` : `إجت ${j.visitCount} مرات`}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default Reports;