import React, { useState, useEffect, useMemo } from 'react';
import { ref, onValue, update } from 'firebase/database';
import { database } from '../APIFirebase/firebase';
import { useClinic } from '../context/ClinicContext';
import { toast, ToastContainer } from 'react-toastify';
import { useNavigate } from 'react-router-dom';
import moment from 'moment';
import WhatsAppInstructionsModal, { WHATSAPP_TEMPLATE_ID } from '../components/customers/WhatsAppInstructionsModal';
import InstructionsList from '../components/customers/InstructionsList';
import { DEFAULT_INSTRUCTIONS, matchInstructionKey, presentServiceCategories } from '../constants/clinicCare';

function Ms({ name, size = 18 }) {
  return (
    <span className="material-symbols-outlined" style={{ fontSize: size, lineHeight: 1, fontVariationSettings: '"FILL" 0, "wght" 400, "GRAD" 0, "opsz" 22' }}>
      {name}
    </span>
  );
}

function initialsOf(client) {
  const a = String(client.firstName || '').trim().charAt(0);
  const b = String(client.lastName || '').trim().charAt(0);
  if (a && b) return `${a}.${b}`;
  return a || '؟';
}

function ageOf(birthDate) {
  if (!birthDate) return null;
  const d = new Date(birthDate);
  if (Number.isNaN(d.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - d.getFullYear();
  const m = now.getMonth() - d.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < d.getDate())) age -= 1;
  return age >= 0 && age < 120 ? age : null;
}

function phaseLine(treatment) {
  const sessions = treatment.sessions?.length || 0;
  if (treatment.currentPhase !== 'after') return `لسا بالعلاج (${sessions} جلسة)`;
  if (!treatment.phaseStartedAt) return 'بعد العلاج';
  const days = Math.max(0, moment().startOf('day').diff(moment(treatment.phaseStartedAt).startOf('day'), 'days'));
  return days ? `بعد العلاج (اليوم ${days} من المتابعة)` : 'بعد العلاج (اليوم نفسه)';
}

const TreatmentTracker = () => {
  const { clinicPath } = useClinic();
  const navigate = useNavigate();

  const [customers, setCustomers] = useState([]);
  const [services, setServices] = useState([]);
  const [templates, setTemplates] = useState({});
  const [loading, setLoading] = useState(true);
  const [activePhase, setActivePhase] = useState('all');
  const [panel, setPanel] = useState('track');
  const [searchTerm, setSearchTerm] = useState('');
  const [cat, setCat] = useState('all');
  const [sort, setSort] = useState('recent');
  const [selectedKey, setSelectedKey] = useState(null);
  const [waModal, setWaModal] = useState({ show: false, client: null, treatment: null });

  useEffect(() => {
    if (!clinicPath?.('customers')) {
      setLoading(false);
      return undefined;
    }
    const unsubCust = onValue(ref(database, clinicPath('customers')), (snap) => {
      const val = snap.val();
      setCustomers(val ? Object.entries(val).map(([id, item]) => ({ id, ...item })) : []);
      setLoading(false);
    });
    const unsubTpl = onValue(ref(database, clinicPath('treatments/templates')), (s) => setTemplates(s.val() || {}));
    const unsubSvc = onValue(ref(database, clinicPath('services')), (s) => {
      setServices(s.val() ? Object.entries(s.val()).map(([id, item]) => ({ id, ...item })) : []);
    });
    return () => { unsubCust(); unsubTpl(); unsubSvc(); };
  }, [clinicPath]);

  const clientsWithTreatments = useMemo(() => customers
    .filter((c) => c.treatments && Object.keys(c.treatments).length > 0)
    .map((c) => ({
      ...c,
      treatmentsList: Object.entries(c.treatments).map(([tid, t]) => ({ id: tid, ...t })),
    })), [customers]);

  const categories = useMemo(
    () => presentServiceCategories(services),
    [services],
  );

  useEffect(() => {
    if (cat !== 'all' && !categories.some((c) => c.id === cat)) setCat('all');
  }, [cat, categories]);

  const rows = useMemo(() => {
    const term = searchTerm.toLowerCase();
    const list = [];
    clientsWithTreatments.forEach((client) => {
      client.treatmentsList.forEach((t) => {
        if (activePhase === 'done') {
          if (t.status !== 'completed') return;
        } else if (activePhase !== 'all' && t.currentPhase !== activePhase) return;
        if (cat !== 'all' && t.category !== cat) return;
        const name = `${client.firstName || ''} ${client.lastName || ''}`.toLowerCase();
        if (term && !name.includes(term) && !String(t.serviceName || '').toLowerCase().includes(term)) return;
        list.push({ key: `${client.id}:${t.id}`, client, treatment: t });
      });
    });
    list.sort((a, b) => {
      if (sort === 'name') return `${a.client.firstName || ''}`.localeCompare(`${b.client.firstName || ''}`, 'ar');
      if (sort === 'after') return Number(b.treatment.currentPhase === 'after') - Number(a.treatment.currentPhase === 'after');
      if (sort === 'sessions') return (b.treatment.sessions?.length || 0) - (a.treatment.sessions?.length || 0);
      const ta = new Date(a.treatment.phaseStartedAt || a.treatment.updatedAt || 0).getTime();
      const tb = new Date(b.treatment.phaseStartedAt || b.treatment.updatedAt || 0).getTime();
      return tb - ta;
    });
    return list;
  }, [clientsWithTreatments, activePhase, searchTerm, cat, sort]);

  const phaseCounts = useMemo(() => {
    let during = 0;
    let after = 0;
    let done = 0;
    let sessions = 0;
    let wa = 0;
    clientsWithTreatments.forEach((c) => {
      c.treatmentsList.forEach((t) => {
        if (t.status === 'completed') done += 1;
        else if (t.currentPhase === 'during') during += 1;
        else if (t.currentPhase === 'after') after += 1;
        sessions += t.sessions?.length || 0;
        if (c.phone && t.status !== 'completed') wa += 1;
      });
    });
    const all = during + after;
    return { during, after, done, all, sessions, wa, waPct: all ? Math.round((wa / all) * 100) : 0 };
  }, [clientsWithTreatments]);

  const handleChangePhase = async (customerId, treatmentId, newPhase, treatment) => {
    try {
      const patch = {
        currentPhase: newPhase,
        phaseStartedAt: new Date().toISOString(),
      };
      const days = Number(templates[treatment?.templateId]?.phases?.after?.followUpDays);
      if (newPhase === 'after' && days) {
        patch.followUpDate = moment().add(days, 'days').format('YYYY-MM-DD');
      }
      await update(ref(database, clinicPath(`customers/${customerId}/treatments/${treatmentId}`)), patch);
      toast.success('تحدثت حالة علاجها');
    } catch {
      toast.error('ما انحفظت، جربي مرة ثانية');
    }
  };

  if (loading) {
    return <div className="flex justify-center items-center h-64"><div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-emerald-600" /></div>;
  }

  const selected = rows.find((r) => r.key === selectedKey) || rows[0] || null;
  const openWa = (client, treatment) => setWaModal({
    show: true,
    client: { clientId: client.id, customerName: `${client.firstName || ''} ${client.lastName || ''}`.trim(), phoneNumber: client.phone },
    treatment: { ...treatment, templateId: WHATSAPP_TEMPLATE_ID },
  });
  const exportCsv = () => {
    const head = ['الاسم', 'الهاتف', 'الخدمة', 'وين وصلت', 'الجلسات', 'موعد المتابعة'];
    const body = rows.map(({ client, treatment }) => [
      `${client.firstName || ''} ${client.lastName || ''}`.trim(),
      client.phone || '',
      treatment.serviceName || '',
      treatment.currentPhase === 'after' ? 'بعد العلاج' : 'لسا بالعلاج',
      treatment.sessions?.length || 0,
      treatment.followUpDate || '',
    ]);
    const csv = [head, ...body].map((line) => line.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n');
    const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'treatments.csv';
    a.click();
    URL.revokeObjectURL(url);
  };
  const countIn = (id) => clientsWithTreatments.reduce((n, c) => n + c.treatmentsList.filter((t) => (
    (activePhase === 'all' || (activePhase === 'done' ? t.status === 'completed' : t.currentPhase === activePhase))
    && (id === 'all' || t.category === id)
  )).length, 0);
  const guideFor = (treatment) => DEFAULT_INSTRUCTIONS[matchInstructionKey(treatment.serviceName)]?.[treatment.currentPhase === 'after' ? 'after' : 'during'] || [];
  const cautionOf = (client) => {
    const med = client.medicalInfo || {};
    const bits = [];
    if (String(med.allergies || '').trim()) bits.push(String(med.allergies).trim());
    if (String(med.chronicDiseases || '').trim()) bits.push(String(med.chronicDiseases).trim());
    if (med.isPregnant) bits.push('حمل');
    if (med.isBreastfeeding) bits.push('رضاعة');
    return bits;
  };

  const pill = (id, label, count) => (
    <button
      key={id}
      type="button"
      onClick={() => setActivePhase(id)}
      className={`inline-flex min-w-0 items-center justify-center gap-1 rounded-full border px-1.5 py-2 text-[10.5px] font-bold sm:gap-1.5 sm:px-3 sm:py-1.5 sm:text-[11.5px] ${activePhase === id ? 'border-[#059669] bg-[#059669] text-white' : 'border-[#DCEBE2] bg-white text-[#334155]'}`}
    >
      {id !== 'all' && id !== 'done' && <span className={`w-2 h-2 rounded-full ${id === 'during' ? 'bg-[#059669]' : 'bg-[#B45309]'}`} />}
      {id === 'done' && <Ms name="check_circle" size={14} />}
      <span>{label}</span>
      <span className={`rounded-full px-1.5 font-mono text-[10.5px] ${activePhase === id ? 'bg-white/25 text-white' : 'bg-[#ECFDF5] text-[#047857]'}`}>{count}</span>
    </button>
  );

  const treatKpis = [
    { label: 'لسا بالعلاج', value: String(phaseCounts.during), note: 'لسا شغالة', accent: '#059669' },
    { label: 'بعد العلاج', value: String(phaseCounts.after), note: 'بالمتابعة', accent: '#B45309' },
    { label: 'تعليمات واتساب', value: `${phaseCounts.waPct}%`, note: `${phaseCounts.wa} علاج برقم واتساب`, accent: '#059669' },
  ];

  return (
    <div className="mx-auto max-w-[1360px] space-y-3 text-[#0F172A] sm:space-y-5" dir="rtl">
      <ToastContainer position="top-left" rtl />
      <header>
        <div className="flex w-full flex-nowrap items-center gap-1.5 sm:justify-end sm:gap-2">
          <button type="button" onClick={exportCsv} className="inline-flex min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-full border border-[#E4EAEE] bg-white px-1.5 py-2 text-[9.5px] font-bold text-[#334155] hover:border-[#059669] hover:text-[#047857] sm:flex-none sm:px-3 sm:text-[13px]">نزّلي القائمة</button>
          <button type="button" onClick={() => setPanel(panel === 'instructions' ? 'track' : 'instructions')} className="inline-flex min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-1.5 py-2 text-[9.5px] font-bold text-[#047857] sm:flex-none sm:px-4 sm:py-2.5 sm:text-[13px]">تعليمات العلاج</button>
          <button type="button" onClick={() => navigate('/customers')} className="inline-flex min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-full bg-[#059669] px-1.5 py-2 text-[9.5px] font-bold text-white transition hover:bg-[#047857] sm:flex-none sm:px-4 sm:py-2.5 sm:text-[13px]">+ علاج جديد</button>
        </div>
      </header>

      {panel === 'instructions' && (
          <section className="rounded-3xl border border-[#DCEBE2] bg-white p-4 shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)] sm:p-5">
            <h3 className="text-sm font-bold text-slate-900 mb-1">تعليمات العلاج</h3>
            <p className="text-xs text-slate-500 mb-4">كلام للزبونة وهي بالعلاج وبعده لكل خدمة. الإرسال من بطاقة علاجها.</p>
            <InstructionsList embedded />
          </section>
        )}

        {panel === 'track' && (
          <>
            <section aria-label="مؤشرات العلاجات" className="grid grid-cols-3 gap-2 sm:gap-3">
              {treatKpis.map((k) => (
                <div key={k.label} className="min-w-0 rounded-3xl border border-[#DCEBE2] bg-white p-3 shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)] sm:p-4">
                  <p className="flex items-center gap-1 text-[10.5px] font-bold leading-tight text-[#64748B] sm:gap-1.5 sm:text-[11px]"><span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: k.accent }} />{k.label}</p>
                  <p className="mt-1.5 text-[20px] font-extrabold leading-none tabular-nums tracking-tight sm:mt-2 sm:text-[32px] sm:font-light">{k.value}</p>
                  <p className="mt-2 hidden text-[11px] text-[#94A3B8] sm:block">{k.note}</p>
                  <span className="mt-2 hidden h-[2px] w-10 rounded-full sm:block" style={{ background: k.accent }} />
                </div>
              ))}
            </section>

            <div className="space-y-3">
              <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between lg:gap-3">
                <div className="grid grid-cols-4 gap-1.5 sm:flex sm:flex-wrap sm:items-center sm:gap-2">
                  {pill('all', 'الكل', phaseCounts.all)}
                  {pill('during', 'بالعلاج', phaseCounts.during)}
                  {pill('after', 'بعد العلاج', phaseCounts.after)}
                  {pill('done', 'خلصت', phaseCounts.done)}
                </div>
                <div className="flex items-center gap-2 text-[11.5px] font-bold text-[#64748B]">
                  <span className="shrink-0">رتّبي</span>
                  <select value={sort} onChange={(e) => setSort(e.target.value)} className="min-w-0 flex-1 rounded-full border border-[#DCEBE2] bg-white px-3 py-2 text-[11.5px] font-bold text-[#334155] outline-none focus:border-[#059669] lg:flex-none">
                    <option value="recent">الأحدث</option>
                    <option value="after">بعد العلاج أولاً</option>
                    <option value="sessions">عدد الجلسات</option>
                    <option value="name">حسب الاسم</option>
                  </select>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
                <button type="button" onClick={() => setCat('all')} className={`order-2 shrink-0 rounded-full border px-3 py-1.5 font-bold ${cat === 'all' ? 'border-[#059669] bg-[#059669] text-white' : 'border-[#DCEBE2] bg-white text-[#334155]'}`}>الكل {countIn('all')}</button>
                {categories.map((c) => (
                  <button key={c.id} type="button" onClick={() => setCat(c.id)} className={`order-2 shrink-0 rounded-full border px-3 py-1.5 font-bold ${cat === c.id ? 'border-[#059669] bg-[#059669] text-white' : 'border-[#DCEBE2] bg-white text-[#334155]'}`}>{c.name} {countIn(c.id)}</button>
                ))}
                <input value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="بحث بالاسم أو العلاج" className="order-1 h-10 w-full rounded-full border border-[#DCEBE2] bg-white px-4 text-[12.5px] outline-none transition focus:border-[#059669] sm:order-3 sm:ms-auto sm:w-auto sm:min-w-[12rem]" />
              </div>
            </div>

            {!services.length && (
              <p className="text-[11.5px] font-bold text-[#64748B]">ضيفي خدماتك من قسم الخدمات، وبتظهر أنواعها هون.</p>
            )}
            <div className="grid grid-cols-1 items-start gap-3 sm:gap-5 xl:grid-cols-12">
              <div className="flex flex-col gap-3 xl:col-span-7">
                {rows.length === 0 && <div className="rounded-3xl border border-[#DCEBE2] bg-white p-8 text-center text-[13px] text-[#64748B]">ما في علاجات هون بعد. الجلسة بتتسجل من ملف الزبونة.</div>}
                {rows.map(({ key, client, treatment }) => {
                  const on = selected?.key === key;
                  const after = treatment.currentPhase === 'after';
                  const sessions = treatment.sessions?.length || 0;
                  const guide = guideFor(treatment);
                  const lastNote = [...(treatment.sessions || [])].reverse().find((s) => s.notes)?.notes;
                  const age = ageOf(client.birthDate);
                  const accent = after ? '#B45309' : '#059669';
                  return (
                    <article
                      key={key}
                      onClick={() => setSelectedKey(key)}
                      className="relative cursor-pointer overflow-hidden rounded-3xl border bg-white p-3.5 shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)] transition hover:border-[#A7F3D0] sm:p-4"
                      style={{ borderColor: on ? accent : '#DCEBE2', boxShadow: on ? `0 0 0 1px ${accent}` : undefined }}
                    >
                      <span className="absolute inset-y-0 start-0 w-[3px]" style={{ background: accent }} />
                      <div className="flex items-start justify-between gap-3 ps-1.5">
                        <div className="flex min-w-0 items-center gap-3">
                          <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#ECFDF5] text-[12px] font-extrabold text-[#047857]">{initialsOf(client)}</div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-[14px] font-bold text-[#0F172A]">{client.firstName} {client.lastName}</h3>
                              {client.phone && <span className="rounded-full bg-[#F7FBF8] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#64748B]" dir="ltr">{client.phone}</span>}
                            </div>
                            <p className="mt-0.5 text-[11.5px] text-[#64748B]">{age != null ? `${age} سنة` : 'بدون تاريخ ميلاد'}</p>
                          </div>
                        </div>
                        <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-bold ${after ? 'border-[#F6E4C4] bg-[#FFFBEB] text-[#B45309]' : 'border-[#C9EEE0] bg-[#ECFDF5] text-[#047857]'}`}>
                          <span className="h-1.5 w-1.5 rounded-full" style={{ background: accent }} />
                          {phaseLine(treatment)}
                        </span>
                      </div>
                      <div className="mt-3 flex items-center justify-between gap-2 rounded-2xl border border-[#E3EFE7] bg-[#F7FBF8] px-3 py-2.5">
                        <div className="min-w-0">
                          <p className="text-[12.5px] font-bold text-[#0F172A]">{treatment.serviceName || 'علاج'}</p>
                          {lastNote && <p className="mt-0.5 truncate text-[11.5px] text-[#64748B]">{lastNote}</p>}
                        </div>
                        <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold tabular-nums text-[#047857]">{sessions} جلسة</span>
                      </div>
                      {on && guide.length > 0 && (
                        <div className="mt-3 space-y-1.5 rounded-2xl border border-[#C9EEE0] bg-[#ECFDF5] p-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-900">
                              <Ms name="mark_chat_read" size={16} />
                              <span>تعليماتها واتساب</span>
                            </div>
                            <span className="text-[10px] font-mono font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-full">جاهز للإرسال</span>
                          </div>
                          {guide.map((line) => <p key={line} className="text-[11px] text-emerald-800 leading-relaxed">{line}</p>)}
                          {treatment.followUpDate && (
                            <div className="flex items-center gap-1.5 pt-1 text-[11px] font-medium text-emerald-950">
                              <Ms name="event_available" size={14} />
                              <span>موعد المتابعة: <strong className="font-bold underline decoration-emerald-400">{treatment.followUpDate}</strong></span>
                            </div>
                          )}
                        </div>
                      )}
                      <div className="mt-3 grid grid-cols-3 gap-1.5 border-t border-[#E3EFE7] pt-3 sm:flex sm:flex-wrap sm:items-center sm:gap-2" onClick={(e) => e.stopPropagation()}>
                        <button type="button" onClick={() => navigate(`/customers/${client.id}`)} className="rounded-full border border-[#DCEBE2] bg-white px-1.5 py-2 text-[11px] font-bold text-[#334155] transition hover:border-[#A7F3D0] hover:text-[#047857] sm:px-3 sm:py-1.5 sm:text-[11.5px]">افتحي ملفها</button>
                        <button type="button" onClick={() => openWa(client, treatment)} className="rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-1.5 py-2 text-[11px] font-bold text-[#047857] sm:px-3 sm:py-1.5 sm:text-[11.5px]">ابعتي واتساب</button>
                        {after ? (
                          <button type="button" onClick={() => handleChangePhase(client.id, treatment.id, 'during', treatment)} className="rounded-full bg-[#059669] px-1.5 py-2 text-[11px] font-bold text-white transition hover:bg-[#047857] sm:px-3 sm:py-1.5 sm:text-[11.5px]">رجعيها للعلاج</button>
                        ) : (
                          <button type="button" onClick={() => handleChangePhase(client.id, treatment.id, 'after', treatment)} className="rounded-full bg-[#059669] px-1.5 py-2 text-[11px] font-bold text-white transition hover:bg-[#047857] sm:px-3 sm:py-1.5 sm:text-[11.5px]">انقليها لبعد العلاج</button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>

              <div className="xl:col-span-5">
                {selected && (
                  <aside className="space-y-3 overflow-hidden rounded-3xl border border-[#DCEBE2] bg-white p-4 shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)] sm:space-y-4 sm:p-5 xl:sticky xl:top-24">
                    <div className="-mx-4 -mt-4 mb-1 h-1 bg-[#059669] sm:-mx-5 sm:-mt-5" />
                    <div className="flex items-center justify-between border-b border-[#E3EFE7] pb-3">
                      <h3 className="text-[13px] font-extrabold text-[#0F172A]">تفاصيل علاجها</h3>
                      {selected.client.phone && <span className="rounded-full bg-[#F7FBF8] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#334155]" dir="ltr">{selected.client.phone}</span>}
                    </div>
                    <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#E3EFE7] bg-[#F7FBF8] p-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#ECFDF5] text-[12px] font-extrabold text-[#047857]">{initialsOf(selected.client)}</div>
                        <div className="min-w-0">
                          <h4 className="text-[13px] font-bold text-[#0F172A]">{selected.client.firstName} {selected.client.lastName}</h4>
                          <p className="text-[11.5px] text-[#64748B]">{ageOf(selected.client.birthDate) != null ? `${ageOf(selected.client.birthDate)} سنة` : 'بدون تاريخ ميلاد'}</p>
                          <div className="mt-1 flex flex-wrap items-center gap-1.5">
                            <span className="rounded-full border border-[#DCEBE2] bg-white px-2 py-0.5 text-[10px] font-bold text-[#334155]">{selected.treatment.serviceName || 'علاج'}</span>
                            <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${selected.treatment.currentPhase === 'after' ? 'border-[#F6E4C4] bg-[#FFFBEB] text-[#B45309]' : 'border-[#C9EEE0] bg-[#ECFDF5] text-[#047857]'}`}>
                              {selected.treatment.currentPhase === 'after' ? 'بعد العلاج' : 'لسا بالعلاج'}
                            </span>
                          </div>
                        </div>
                      </div>
                      <button type="button" onClick={() => navigate(`/customers/${selected.client.id}`)} aria-label="افتحي ملفها" className="shrink-0 rounded-full border border-[#DCEBE2] bg-white p-2 text-[#64748B] transition hover:border-[#A7F3D0] hover:text-[#047857]"><Ms name="open_in_new" size={18} /></button>
                    </div>
                    {cautionOf(selected.client).length > 0 && (
                      <div className="flex items-start gap-2.5 rounded-2xl border border-[#fde68a] bg-[#fffbeb] p-3 text-xs text-[#92400e]">
                        <Ms name="info" size={16} />
                        <div><span className="font-bold">تنبيه: </span>{cautionOf(selected.client).join(' · ')}</div>
                      </div>
                    )}
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <span className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5"><Ms name="timeline" size={16} />جلساتها</span>
                        <span className="text-[11px] text-slate-400 font-mono">{selected.treatment.sessions?.length || 0} جلسة</span>
                      </div>
                      <div className="space-y-3">
                        {(selected.treatment.sessions || []).length === 0 && <p className="text-xs text-slate-500">ما في جلسات بعد.</p>}
                        {(selected.treatment.sessions || []).map((s, i) => (
                          <div key={s.sessionId || i} className="flex items-start gap-3">
                            <span className="w-3.5 h-3.5 rounded-full bg-emerald-600 ring-4 ring-emerald-100 shrink-0 mt-1" />
                            <div className="flex-1 rounded-2xl border border-[#E3EFE7] bg-[#F7FBF8] p-3">
                              <div className="flex items-center justify-between text-xs gap-2">
                                <strong className="font-bold text-slate-800">الجلسة {s.sessionNumber || i + 1}</strong>
                                <span className="text-emerald-700 font-bold text-[10px] bg-emerald-100 px-1.5 py-0.5 rounded font-mono">انعملت</span>
                              </div>
                              {s.notes && <p className="text-[11px] text-slate-500 mt-1">{s.notes}</p>}
                              <span className="text-[10px] text-slate-400 font-mono mt-1 block">{s.date || String(s.recordedAt || '').slice(0, 10)}{s.time ? ` • ${s.time}` : ''}</span>
                            </div>
                          </div>
                        ))}
                        {selected.treatment.followUpDate && (
                          <div className="flex items-start gap-3">
                            <span className="w-3.5 h-3.5 rounded-full bg-slate-300 ring-4 ring-slate-100 shrink-0 mt-1" />
                            <div className="flex-1 rounded-2xl border border-[#DCEBE2] bg-white p-3">
                              <div className="flex items-center justify-between text-xs">
                                <strong className="font-bold text-slate-700">موعد المتابعة</strong>
                                <span className="text-slate-500 text-[10px] bg-slate-100 px-1.5 py-0.5 rounded font-mono">محدد</span>
                              </div>
                              <span className="text-[10px] font-bold text-emerald-700 font-mono mt-1 block">{selected.treatment.followUpDate}</span>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="space-y-2 rounded-2xl border border-[#C9EEE0] bg-[#ECFDF5] p-3.5">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-950">
                        <Ms name="forum" size={16} />
                        تعليماتها الجاهزة
                      </div>
                      <div className="rounded-2xl border border-[#C9EEE0] bg-white p-3 text-[11.5px] leading-relaxed text-[#334155]">
                        {guideFor(selected.treatment).join(' ') || 'ما في تعليمات لهالخدمة.'}
                      </div>
                    </div>
                    <div className="pt-2 flex flex-col gap-2">
                      <button type="button" onClick={() => openWa(selected.client, selected.treatment)} className="inline-flex w-full items-center justify-center gap-1 rounded-full bg-[#059669] py-2.5 text-[12px] font-bold text-white transition hover:bg-[#047857]">
                        ابعتي واتساب
                      </button>
                      <div className="grid grid-cols-2 gap-2">
                        <button type="button" onClick={() => navigate(`/customers/${selected.client.id}`)} className="rounded-full border border-[#DCEBE2] bg-white py-2.5 text-[11.5px] font-bold text-[#334155] transition hover:border-[#A7F3D0] hover:text-[#047857]">
                          افتحي ملفها
                        </button>
                        <button
                          type="button"
                          onClick={() => handleChangePhase(selected.client.id, selected.treatment.id, selected.treatment.currentPhase === 'after' ? 'during' : 'after', selected.treatment)}
                          className="rounded-full bg-[#059669] py-2.5 text-[11.5px] font-bold text-white transition hover:bg-[#047857]"
                        >
                          {selected.treatment.currentPhase === 'after' ? 'رجعيها للعلاج' : 'انقليها لبعد العلاج'}
                        </button>
                      </div>
                    </div>
                  </aside>
                )}
              </div>
            </div>

            <div className="rounded-3xl border border-[#DCEBE2] bg-white p-4 shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)] sm:p-5">
              <div className="border-b border-[#E3EFE7] pb-3">
                <h3 className="text-[13px] font-extrabold text-[#0F172A]">تعليمات جاهزة</h3>
                <p className="mt-0.5 text-[11.5px] text-[#64748B]">كلام للزبونة وهي بالعلاج وبعده. شوفي الكلام من هون، والإرسال من بطاقة علاجها.</p>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:mt-3.5 sm:gap-3 md:grid-cols-3">
                {[
                  ['filler', 'الفيلر'],
                  ['laser', 'الليزر'],
                  ['botox', 'البوتوكس'],
                ].map(([id, title]) => (
                  <div key={id} className="flex flex-col justify-between rounded-2xl border border-[#E3EFE7] bg-[#F7FBF8] p-3.5">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[12px] font-bold text-[#0F172A]">{title}</span>
                        <span className="rounded-full bg-[#ECFDF5] px-2 py-0.5 text-[10px] font-bold text-[#047857]">جاهز</span>
                      </div>
                      <p className="mt-1.5 text-[11.5px] leading-relaxed text-[#64748B]">{DEFAULT_INSTRUCTIONS[id].after[0]}</p>
                    </div>
                    <div className="mt-2 flex items-center justify-between border-t border-[#E3EFE7] pt-3 text-[11px] text-[#64748B]">
                      <span>بعد العلاج</span>
                      <button type="button" onClick={() => setPanel('instructions')} className="rounded-full border border-[#C9EEE0] bg-white px-3 py-1 font-bold text-[#047857] transition hover:bg-[#ECFDF5]">شوفي الكلام</button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

      <WhatsAppInstructionsModal
        show={waModal.show}
        onClose={() => setWaModal({ show: false, client: null, treatment: null })}
        client={waModal.client}
        treatment={waModal.treatment}
        activePhase={waModal.treatment?.currentPhase}
      />
    </div>
  );
};

export default TreatmentTracker;
