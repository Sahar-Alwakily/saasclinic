import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ref, onValue, update, remove, push, set } from 'firebase/database';
import { database } from '../APIFirebase/firebase';
import { useClinic } from '../context/ClinicContext';
import { toast, ToastContainer } from 'react-toastify';
import { FaPen, FaTrash } from 'react-icons/fa';
import moment from 'moment';
import 'moment/locale/ar';
import SessionStampModal from '../components/customers/SessionStampModal';
import WhatsAppInstructionsModal, { WHATSAPP_TEMPLATE_ID } from '../components/customers/WhatsAppInstructionsModal';
import CustomerFormModal from '../components/customers/CustomerFormModal';
import { APT_STATUSES } from '../utils/statuses';
import { customerAppointments } from '../utils/appointmentOps';

moment.locale('ar');

function formatWhen(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('ar', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

const CustomerProfile = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const { clinicPath, hasCap, hasFeature = () => true } = useClinic();
  const careEnabled = hasCap('treatments');
  const healthEnabled = hasFeature('health');

  const [customer, setCustomer] = useState(null);
  const [services, setServices] = useState([]);
  const [templates, setTemplates] = useState({});
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('sessions');
  const [warafBookings, setWarafBookings] = useState([]);
  const [showSessionModal, setShowSessionModal] = useState(false);
  const [waModal, setWaModal] = useState({ show: false, client: null, treatment: null });
  const [showMedicalForm, setShowMedicalForm] = useState(false);
  const [showEditForm, setShowEditForm] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [savingNote, setSavingNote] = useState(false);
  const migrationDoneRef = useRef(false);

  useEffect(() => {
    if (!id || !clinicPath) {
      setLoading(false);
      return undefined;
    }
    if (!clinicPath('customers')) {
      setLoading(false);
      return undefined;
    }
    const unsubs = [
      onValue(ref(database, `${clinicPath('customers')}/${id}`), (snap) => {
        setCustomer(snap.exists() ? { id, ...snap.val() } : null);
        setLoading(false);
      }),
      onValue(ref(database, clinicPath('services')), (s) => {
        setServices(s.val() ? Object.entries(s.val()).map(([sid, v]) => ({ id: sid, ...v })) : []);
      }),
      onValue(ref(database, clinicPath('treatments/templates')), (s) => setTemplates(s.val() || {})),
    ];
    return () => unsubs.forEach((u) => u());
  }, [id, clinicPath]);

  useEffect(() => {
    if (!id || !clinicPath) return undefined;
    const apptPath = clinicPath('appointments');
    if (!apptPath) return undefined;
    const unsub = onValue(ref(database, apptPath), (snap) => {
      const val = snap.val() || {};
      const list = customerAppointments(
        Object.entries(val).map(([aid, v]) => ({ id: aid, ...v })),
        { id, phone: customer?.phone },
      ).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      setWarafBookings(list);
    });
    return () => unsub();
  }, [id, clinicPath, customer?.phone]);

  useEffect(() => {
    if (!careEnabled) setActiveTab(healthEnabled ? 'medical' : 'waraf');
  }, [careEnabled, healthEnabled]);

  const sortedSessions = useMemo(
    () => [...(customer?.sessions || [])].sort((a, b) => new Date(b.recordedAt || 0) - new Date(a.recordedAt || 0)),
    [customer],
  );

  const treatmentsList = useMemo(() => {
    const obj = customer?.treatments || {};
    return Object.entries(obj)
      .map(([tid, t]) => ({ id: tid, ...t }))
      .sort((a, b) => new Date(b.phaseStartedAt || b.createdAt || 0) - new Date(a.phaseStartedAt || a.createdAt || 0));
  }, [customer]);

  const handleSaveSession = async (sessionData) => {
    if (migrationDoneRef.current) return;
    migrationDoneRef.current = true;
    try {
      const batch = Array.isArray(sessionData) ? sessionData : [sessionData];
      const now = new Date().toISOString();
      const existingSessions = Array.isArray(customer.sessions) ? customer.sessions : [];
      const treatments = { ...(customer.treatments || {}) };
      const createdThisBatch = {};

      const normalized = batch.map((sess) => {
        const labels = sess.laserZonesLabels || [];
        const title = labels.length
          ? `${sess.serviceTitle || 'جلسة'} — ${labels.join(' ، ')}`
          : (sess.serviceTitle || 'جلسة');
        return { ...sess, serviceTitle: title, recordedAt: sess.recordedAt || now };
      });

      const newSessions = [...existingSessions, ...normalized];

      for (const sess of normalized) {
        const serviceName = sess.serviceTitle.split(' — ')[0];
        let treatmentId = Object.keys(treatments).find((tid) => treatments[tid].serviceName === serviceName)
          || Object.keys(createdThisBatch).find((tid) => createdThisBatch[tid].serviceName === serviceName);

        const sessionEntry = {
          sessionId: sess.id,
          sessionNumber: 1,
          date: String(sess.recordedAt).split('T')[0],
          time: new Date(sess.recordedAt).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
          notes: sess.note || '',
          recordedAt: sess.recordedAt,
        };

        if (treatmentId) {
          const t = treatments[treatmentId] || createdThisBatch[treatmentId];
          const tSessions = [...(t.sessions || [])];
          sessionEntry.sessionNumber = tSessions.length + 1;
          tSessions.push(sessionEntry);
          const next = { ...t, sessions: tSessions, updatedAt: now };
          treatments[treatmentId] = next;
          createdThisBatch[treatmentId] = next;
        } else {
          const treatRef = push(ref(database, clinicPath(`customers/${id}/treatments`)));
          treatmentId = treatRef.key;
          const templateId = Object.keys(templates).find((k) => templates[k]?.name === serviceName) || '';
          const created = {
            templateId,
            serviceName,
            category: sess.category || 'beauty',
            currentPhase: 'during',
            phaseStartedAt: sess.recordedAt || now,
            sessions: [{ ...sessionEntry, sessionNumber: 1 }],
            createdAt: now,
            status: 'active',
            autoCreated: true,
          };
          treatments[treatmentId] = created;
          createdThisBatch[treatmentId] = created;
        }
      }

      await update(ref(database, clinicPath(`customers/${id}`)), {
        sessions: newSessions,
        treatments,
        updatedAt: Date.now(),
      });

      if (normalized.length === 1) toast.success(`✅ تسجلت جلسة "${normalized[0].serviceTitle}"`);
      else toast.success(`✨ تسجلت ${normalized.length} جلسات`);
      setShowSessionModal(false);
    } catch (e) {
      console.error(e);
      toast.error('ما انحفظت، جربي مرة ثانية');
    } finally {
      migrationDoneRef.current = false;
    }
  };

  const handleDeleteSession = async (session) => {
    if (!window.confirm('تحذفي هالجلسة؟')) return;
    try {
      const sessions = (customer.sessions || []).filter((s) => s.id !== session.id);
      const treatments = { ...(customer.treatments || {}) };
      Object.keys(treatments).forEach((tid) => {
        const t = treatments[tid];
        treatments[tid] = {
          ...t,
          sessions: (t.sessions || []).filter((x) => x.sessionId !== session.id),
          updatedAt: new Date().toISOString(),
        };
      });
      await update(ref(database, clinicPath(`customers/${id}`)), { sessions, treatments, updatedAt: Date.now() });
      toast.success('انحذفت الجلسة');
    } catch {
      toast.error('ما انحذفت، جربي مرة ثانية');
    }
  };

  const handleEditSessionNote = async (session) => {
    const next = window.prompt('عدلي الملاحظة', session.note || '');
    if (next == null) return;
    const sessions = (customer.sessions || []).map((s) => (s.id === session.id ? { ...s, note: next, updatedAt: new Date().toISOString() } : s));
    const treatments = { ...(customer.treatments || {}) };
    Object.keys(treatments).forEach((tid) => {
      const t = treatments[tid];
      treatments[tid] = {
        ...t,
        sessions: (t.sessions || []).map((x) => (x.sessionId === session.id ? { ...x, notes: next } : x)),
        updatedAt: new Date().toISOString(),
      };
    });
    try {
      await update(ref(database, clinicPath(`customers/${id}`)), { sessions, treatments, updatedAt: Date.now() });
      toast.success('تعدلت الجلسة');
    } catch (error) {
      console.error(error);
      toast.error('ما انحفظ تعديل الجلسة، جربي مرة ثانية');
    }
  };

  const handleChangePhase = async (tid, newPhase) => {
    const t = customer.treatments?.[tid] || {};
    const now = new Date().toISOString();
    const patch = { currentPhase: newPhase, phaseStartedAt: now };
    const days = Number(templates[t.templateId]?.phases?.after?.followUpDays);
    if (newPhase === 'after' && days) {
      patch.followUpDate = moment().add(days, 'days').format('YYYY-MM-DD');
    } else {
      // Leaving "after" (or having no configured follow-up) must not keep a stale date.
      patch.followUpDate = null;
    }
    try {
      await update(ref(database, clinicPath(`customers/${id}/treatments/${tid}`)), patch);
      toast.success('تعدلت حالتها');
    } catch (error) {
      console.error(error);
      toast.error('ما انحفظت حالتها، جربي مرة ثانية');
    }
  };

  const handleDeleteTreatment = async (tid) => {
    if (!window.confirm('تحذفي هالعلاج؟ جلساتها بتضل.')) return;
    try {
      await remove(ref(database, clinicPath(`customers/${id}/treatments/${tid}`)));
      toast.success('انحذف العلاج');
    } catch {
      toast.error('ما انحذفت، جربي مرة ثانية');
    }
  };

  const medicalRows = useMemo(() => {
    const m = customer?.medicalInfo || {};
    const rows = [
      ['الحساسية', m.allergies],
      ['أمراض عندها', m.chronicDiseases],
      ['أدوية بتاخدها', m.currentMedications],
      ['عمليات عملتها', m.previousSurgeries],
      ['ملاحظات صحية', m.notes],
    ].filter(([, v]) => v);
    if (customer?.gender === 'female') {
      if (m.isPregnant) rows.push(['حمل', 'نعم']);
      if (m.isBreastfeeding) rows.push(['رضاعة', 'نعم']);
    }
    return rows;
  }, [customer]);

  const ownerNotes = useMemo(() => {
    const obj = customer?.ownerNotes || {};
    return Object.entries(obj)
      .map(([nid, note]) => ({ id: nid, ...(note || {}) }))
      .filter((note) => String(note.text || '').trim())
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }, [customer]);

  const handleAddNote = async () => {
    const text = noteDraft.trim();
    if (!text || savingNote) return;
    setSavingNote(true);
    try {
      const noteRef = push(ref(database, clinicPath(`customers/${id}/ownerNotes`)));
      await set(noteRef, { text, createdAt: Date.now() });
      setNoteDraft('');
      toast.success('انحفظت الملاحظة');
    } catch {
      toast.error('ما انحفظت الملاحظة، جربي مرة ثانية');
    } finally {
      setSavingNote(false);
    }
  };

  const handleDeleteNote = async (noteId) => {
    if (!window.confirm('تحذفي هالملاحظة؟')) return;
    try {
      await remove(ref(database, clinicPath(`customers/${id}/ownerNotes/${noteId}`)));
      toast.success('انحذفت الملاحظة');
    } catch {
      toast.error('ما انحذفت، جربي مرة ثانية');
    }
  };

  const afterCount = treatmentsList.filter((t) => t.currentPhase === 'after').length;
  const allergy = String(customer?.medicalInfo?.allergies || '').trim();
  const flags = [
    allergy && !/^(لا يوجد|لا توجد|لا|none|n\/a|—|-)$/i.test(allergy) ? allergy : '',
    customer?.medicalInfo?.isPregnant ? 'حمل' : '',
    customer?.medicalInfo?.isBreastfeeding ? 'رضاعة' : '',
  ].filter(Boolean);
  const initials = `${(customer?.firstName || '?')[0]}${(customer?.lastName || '')[0] || ''}`;
  const ghost = 'inline-flex items-center justify-center gap-2 rounded-full border border-[#DCEBE2] bg-white px-3.5 py-2 text-[12.5px] font-bold text-[#334155] transition hover:border-[#A7F3D0] hover:text-[#047857]';
  const primary = 'inline-flex items-center justify-center gap-2 rounded-full bg-[#059669] px-4 py-2 text-[12.5px] font-bold text-white shadow-[0_10px_20px_-12px_rgba(5,150,105,0.8)] transition hover:bg-[#047857]';
  const card = 'rounded-3xl border border-[#DCEBE2] bg-white shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)]';
  const actionGhost = 'inline-flex min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-full border border-[#DCEBE2] bg-white px-1.5 py-2 text-[9.5px] font-bold text-[#334155] transition hover:border-[#A7F3D0] hover:text-[#047857] sm:flex-none sm:px-3.5 sm:text-[12.5px]';
  const actionPrimary = 'inline-flex min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-full bg-[#059669] px-1.5 py-2 text-[9.5px] font-bold text-white shadow-[0_10px_20px_-12px_rgba(5,150,105,0.8)] transition hover:bg-[#047857] sm:flex-none sm:px-4 sm:text-[12.5px]';

  if (loading) return <div className="flex justify-center py-20"><div className="h-10 w-10 animate-spin rounded-full border-2 border-[#DCEBE2] border-t-[#059669]" /></div>;
  if (!customer) return <div className="py-20 text-center text-[13px] text-[#64748B]">ما لقينا هالزبونة</div>;

  const tabs = [
    ...(careEnabled ? [['sessions', 'الجلسات'], ['treatments', 'العلاجات']] : []),
    ['waraf', `مواعيدها ${warafBookings.length}`],
    ...(healthEnabled ? [['medical', 'صحتها']] : []),
    ['notes', 'ملاحظات'],
  ];
  const kpis = careEnabled ? [
    { label: 'جلساتها', value: String(sortedSessions.length), note: 'بملفها', accent: '#059669' },
    { label: 'علاجاتها', value: String(treatmentsList.length), note: 'كل علاجاتها', accent: '#059669' },
    { label: 'بعد العلاج', value: String(afterCount), note: 'لسا بالمتابعة', accent: '#B45309' },
  ] : [
    { label: 'مواعيدها', value: String(warafBookings.length), note: 'كل مواعيدها', accent: '#059669' },
  ];

  return (
    <div dir="rtl" className="mx-auto max-w-[1360px] space-y-3 text-[#0F172A] sm:space-y-4">
      <ToastContainer position="top-left" rtl />
      <header className={`${card} p-4 sm:p-5`}>
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#ECFDF5] text-[14px] font-extrabold text-[#047857]">{initials}</span>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[20px] font-extrabold tracking-tight sm:text-[24px]">{customer.firstName} {customer.lastName}</h1>
            <p className="mt-0.5 truncate text-[12.5px] text-[#64748B]">
              <span dir="ltr">{customer.phone || '—'}</span>
              {customer.birthDate ? ` · ${customer.birthDate}` : ''}
              {customer.idNumber ? ` · ${customer.idNumber}` : ''}
            </p>
          </div>
          <button type="button" onClick={() => navigate('/customers')} className={`${ghost} shrink-0`}>الزبونات ←</button>
        </div>
        {flags.length > 0 && (
          <p className="mt-3 inline-flex rounded-full border border-[#F7D3D3] bg-[#FEF2F2] px-3 py-1 text-[11.5px] font-bold text-[#DC2626]">انتبهي: {flags.join(' · ')}</p>
        )}
        <div className="mt-3 flex flex-nowrap items-center gap-1.5 sm:gap-2">
          {careEnabled && (
            <button type="button" onClick={() => setShowSessionModal(true)} className={actionPrimary}>+ جلسة جديدة</button>
          )}
          <button type="button" onClick={() => setShowEditForm(true)} className={actionGhost}>عدلي بياناتها</button>
          <button
            type="button"
            onClick={async () => {
              const next = !customer.doNotContact;
              try {
                await update(ref(database, clinicPath(`customers/${id}`)), { doNotContact: next, winbackOptOut: next, optOutAt: next ? Date.now() : null });
                toast.success(next ? 'وقفنا عروضها' : 'رجعنا عروضها');
              } catch (error) {
                console.error(error);
                toast.error('ما انحفظ، جربي مرة ثانية');
              }
            }}
            className={`${customer.doNotContact || customer.winbackOptOut ? 'inline-flex min-w-0 flex-1 items-center justify-center gap-1 whitespace-nowrap rounded-full border border-[#F7D3D3] bg-[#FEF2F2] px-1.5 py-2 text-[9.5px] font-bold text-[#DC2626] sm:flex-none sm:px-3.5 sm:text-[12.5px]' : actionGhost} ${hasCap('winback') ? '' : 'hidden'}`}
          >
            {customer.doNotContact || customer.winbackOptOut ? 'رجعي عروضها' : 'وقفي عروضها'}
          </button>
        </div>
      </header>

      <section aria-label="أرقام ملفها" className={`grid gap-2 sm:gap-3 ${kpis.length > 1 ? 'grid-cols-3' : 'grid-cols-1'}`}>
        {kpis.map((k) => (
          <div key={k.label} className="min-w-0 rounded-2xl border border-[#DCEBE2] bg-white p-2.5 shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)] sm:rounded-3xl sm:p-4">
            <p className="flex items-center gap-1.5 truncate text-[11px] font-bold text-[#64748B]"><span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: k.accent }} />{k.label}</p>
            <p className="mt-1.5 text-[19px] font-extrabold leading-none tabular-nums sm:text-[28px]">{k.value}</p>
            <p className="mt-1.5 hidden text-[11px] text-[#94A3B8] sm:block">{k.note}</p>
          </div>
        ))}
      </section>

      <div className="flex gap-1 rounded-full border border-[#DCEBE2] bg-white p-1 shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)]">
        {tabs.map(([tid, label]) => (
          <button
            key={tid}
            type="button"
            onClick={() => setActiveTab(tid)}
            className={`min-w-0 flex-1 truncate rounded-full px-1 py-2 text-[11.5px] font-bold transition sm:text-[12.5px] ${activeTab === tid ? 'bg-[#059669] text-white shadow-[0_10px_20px_-12px_rgba(5,150,105,0.8)]' : 'text-[#334155] hover:bg-[#ECFDF5] hover:text-[#047857]'}`}
          >
            {label}
          </button>
        ))}
      </div>

      <section>
        {activeTab === 'sessions' && (
          <div className="space-y-3">
            {sortedSessions.length === 0 ? (
              <div className="rounded-3xl border border-[#DCEBE2] bg-white px-4 py-10 text-center shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)]">
                <p className="text-[14px] font-bold">ما في جلسات بعد</p>
                <p className="mt-1 text-[12.5px] text-[#64748B]">سجلي أول جلسة وبتطلع هون.</p>
              </div>
            ) : sortedSessions.map((session) => (
              <article key={session.id} className="relative overflow-hidden rounded-3xl border border-[#DCEBE2] bg-white px-4 py-3.5 shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)]">
                <span className="absolute inset-y-0 start-0 w-[3px] bg-[#059669]" />
                <div className="flex items-start justify-between gap-3 ps-1.5">
                  <div className="min-w-0">
                    <p className="text-[14px] font-bold">{session.serviceTitle || 'جلسة'}</p>
                    <p className="mt-0.5 text-[11.5px] text-[#64748B]">{formatWhen(session.recordedAt)} · {session.recordedBy || '—'}</p>
                    {session.note && <p className="mt-2 rounded-2xl border border-[#E3F2E9] bg-[#F6FBF8] px-3 py-2 text-[12px] leading-relaxed text-[#334155]">{session.note}</p>}
                    {session.signature && <img src={session.signature} alt="توقيعها" className="mt-2 h-12 rounded-2xl border border-[#DCEBE2] bg-white" />}
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button type="button" onClick={() => handleEditSessionNote(session)} className="grid h-9 w-9 place-items-center rounded-full border border-[#DCEBE2] bg-white text-[#047857] transition hover:bg-[#ECFDF5]" aria-label="تعديل الملاحظة"><FaPen className="text-[11px]" /></button>
                    <button type="button" onClick={() => handleDeleteSession(session)} className="grid h-9 w-9 place-items-center rounded-full border border-[#F7D3D3] bg-[#FEF2F2] text-[#DC2626]" aria-label="حذف الجلسة"><FaTrash className="text-[11px]" /></button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}

        {activeTab === 'waraf' && (
          <div className="space-y-3">
            {warafBookings.length === 0 ? (
              <div className="rounded-3xl border border-[#DCEBE2] bg-white px-4 py-10 text-center shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)]">
                <p className="text-[14px] font-bold">ما في مواعيد بعد</p>
                <p className="mt-1 text-[12.5px] text-[#64748B]">مواعيدها من الحجز بتطلع هون.</p>
              </div>
            ) : warafBookings.map((apt) => (
              <article key={apt.id} className="relative overflow-hidden rounded-3xl border border-[#DCEBE2] bg-white px-4 py-3.5 shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)]">
                <span className="absolute inset-y-0 start-0 w-[3px] bg-[#059669]" />
                <div className="flex flex-wrap items-start justify-between gap-2 ps-1.5">
                  <div className="min-w-0">
                    <p className="text-[14px] font-bold">{apt.service || apt.treatment || 'موعد'}</p>
                    <p className="mt-0.5 text-[11.5px] text-[#64748B]" dir="ltr">{apt.date} · {apt.time}</p>
                    {apt.notes && <p className="mt-2 rounded-2xl border border-[#E3F2E9] bg-[#F6FBF8] px-3 py-2 text-[12px] leading-relaxed text-[#334155]">{apt.notes}</p>}
                  </div>
                  <span className="shrink-0 rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-2.5 py-1 text-[10.5px] font-bold text-[#047857]">
                    {APT_STATUSES.find((s) => s.id === apt.status)?.short || apt.status || '—'}
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}

        {activeTab === 'treatments' && (
          <div className="space-y-3">
            {treatmentsList.length === 0 && (
              <div className="rounded-3xl border border-[#DCEBE2] bg-white px-4 py-10 text-center shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)]">
                <p className="text-[14px] font-bold">ما في علاجات بعد</p>
                <p className="mt-1 text-[12.5px] text-[#64748B]">أول جلسة بتنشئ علاجها لحالها.</p>
              </div>
            )}
            {treatmentsList.map((t) => {
              const after = t.currentPhase === 'after';
              const accent = after ? '#B45309' : '#059669';
              return (
                <article key={t.id} className="relative overflow-hidden rounded-3xl border border-[#DCEBE2] bg-white px-4 py-3.5 shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)]">
                  <span className="absolute inset-y-0 start-0 w-[3px]" style={{ background: accent }} />
                  <div className="flex flex-wrap items-start justify-between gap-3 ps-1.5">
                    <div>
                      <p className="text-[14px] font-bold">{t.serviceName}</p>
                      <p className="mt-0.5 text-[11.5px] text-[#64748B]">{t.sessions?.length || 0} جلسة</p>
                    </div>
                    <span className={`rounded-full border px-2.5 py-1 text-[11px] font-bold ${after ? 'border-[#F6E4C4] bg-[#FFFBEB] text-[#B45309]' : 'border-[#C9EEE0] bg-[#ECFDF5] text-[#047857]'}`}>{after ? 'بعد العلاج' : 'لسا بالعلاج'}</span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-[#E3F2E9] ps-1.5 pt-3">
                    <button type="button" onClick={() => handleChangePhase(t.id, 'during')} className={`rounded-full px-3 py-1.5 text-[11.5px] font-bold transition ${!after ? 'bg-[#059669] text-white' : 'border border-[#DCEBE2] bg-white text-[#334155] hover:text-[#047857]'}`}>لسا بالعلاج</button>
                    <button type="button" onClick={() => handleChangePhase(t.id, 'after')} className={`rounded-full px-3 py-1.5 text-[11.5px] font-bold transition ${after ? 'bg-[#B45309] text-white' : 'border border-[#DCEBE2] bg-white text-[#334155] hover:text-[#B45309]'}`}>بعد العلاج</button>
                    <button
                      type="button"
                      onClick={() => setWaModal({
                        show: true,
                        client: { clientId: id, customerName: `${customer.firstName} ${customer.lastName}`.trim(), phoneNumber: customer.phone },
                        treatment: { ...t, templateId: WHATSAPP_TEMPLATE_ID },
                      })}
                      className="rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-3 py-1.5 text-[11.5px] font-bold text-[#047857] transition hover:bg-[#D1FAE5]"
                    >
                      ابعتي تعليماتها واتساب
                    </button>
                    <button type="button" onClick={() => handleDeleteTreatment(t.id)} className="rounded-full border border-[#F7D3D3] bg-[#FEF2F2] px-3 py-1.5 text-[11.5px] font-bold text-[#DC2626]">احذفي العلاج</button>
                  </div>
                  {(t.sessions || []).length > 0 && (
                    <div className="mt-3 space-y-1 ps-1.5">
                      {(t.sessions || []).map((s, i) => (
                        <p key={s.sessionId || i} className="flex items-center gap-1.5 text-[11.5px] text-[#64748B]"><span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#059669]" />جلسة {s.sessionNumber || i + 1} · {s.date} {s.time} {s.notes ? `· ${s.notes}` : ''}</p>
                      ))}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}

        {activeTab === 'notes' && (
          <div className="space-y-3">
            <div className="rounded-3xl border border-[#DCEBE2] bg-white p-4 shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)]">
              <textarea
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                rows={3}
                placeholder="اكتبي ملاحظة عنها…"
                className="w-full resize-none rounded-2xl border border-[#DCEBE2] bg-[#F6FBF8] px-3.5 py-3 text-[13px] outline-none transition focus:border-[#059669] focus:bg-white"
              />
              <button
                type="button"
                disabled={savingNote || !noteDraft.trim()}
                onClick={handleAddNote}
                className={`${primary} mt-3 disabled:opacity-40`}
              >
                احفظي الملاحظة
              </button>
            </div>
            {ownerNotes.length === 0 ? (
              <div className="rounded-3xl border border-[#DCEBE2] bg-white px-4 py-10 text-center shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)]">
                <p className="text-[14px] font-bold">ما في ملاحظات بعد</p>
                <p className="mt-1 text-[12.5px] text-[#64748B]">اكتبي أول ملاحظة عنها فوق.</p>
              </div>
            ) : ownerNotes.map((note) => (
              <article key={note.id} className="relative overflow-hidden rounded-3xl border border-[#DCEBE2] bg-white px-4 py-3.5 shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)]">
                <span className="absolute inset-y-0 start-0 w-[3px] bg-[#059669]" />
                <div className="flex items-start gap-3 ps-1.5">
                  <div className="min-w-0 flex-1">
                    <p className="text-[11.5px] text-[#64748B]">{formatWhen(note.createdAt)}</p>
                    <p className="mt-2 whitespace-pre-wrap text-[13px] text-[#0F172A]">{note.text}</p>
                  </div>
                  <button type="button" onClick={() => handleDeleteNote(note.id)} className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-[#F7D3D3] bg-[#FEF2F2] text-[#DC2626]" aria-label="حذف الملاحظة">
                    <FaTrash className="text-[11px]" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}

        {healthEnabled && activeTab === 'medical' && (
          <div className="space-y-3">
            <div className="flex sm:justify-end">
              <button type="button" onClick={() => setShowMedicalForm(true)} className={`${primary} flex-1 sm:flex-none`}>عدلي صحتها</button>
            </div>
            {medicalRows.length === 0
              ? <p className="rounded-3xl border border-[#DCEBE2] bg-white px-4 py-10 text-center text-[13px] font-bold text-[#64748B] shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)]">ما في معلومات صحية بعد.</p>
              : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {medicalRows.map(([label, val]) => (
                    <div key={label} className="rounded-3xl border border-[#DCEBE2] bg-white px-4 py-3.5 shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)]">
                      <p className="text-[11px] font-bold text-[#047857]">{label}</p>
                      <p className="mt-1 text-[13px] font-bold text-[#0F172A]">{String(val)}</p>
                    </div>
                  ))}
                </div>
              )}
          </div>
        )}
      </section>

      <SessionStampModal
        show={showSessionModal}
        onClose={() => setShowSessionModal(false)}
        onSave={handleSaveSession}
        services={services}
      />
      <CustomerFormModal
        show={showEditForm}
        title={`بيانات ${customer.firstName || ''} ${customer.lastName || ''}`.trim()}
        initial={customer}
        onClose={() => setShowEditForm(false)}
        onSubmit={async (form) => {
          try {
            await update(ref(database, clinicPath(`customers/${id}`)), {
              firstName: form.firstName,
              lastName: form.lastName || '',
              phone: form.phone,
              birthDate: form.birthDate || '',
              idNumber: form.idNumber || '',
              gender: form.gender || 'female',
              medicalInfo: form.medicalInfo || {},
              adsStamp: form.adsStamp || null,
              updatedAt: Date.now(),
            });
            toast.success('تعدل ملفها');
            setShowEditForm(false);
          } catch {
            toast.error('ما انحفظت بياناتها، جربي مرة ثانية');
          }
        }}
      />
      <CustomerFormModal
        show={showMedicalForm}
        medicalOnly
        startTab="medical"
        title={`صحة ${customer.firstName || ''} ${customer.lastName || ''}`.trim()}
        initial={customer}
        onClose={() => setShowMedicalForm(false)}
        onSubmit={async (form) => {
          try {
            await update(ref(database, clinicPath(`customers/${id}`)), {
              medicalInfo: form.medicalInfo || {},
              gender: form.gender || customer.gender || 'female',
              updatedAt: Date.now(),
            });
            toast.success('انحفظت معلوماتها الصحية');
            setShowMedicalForm(false);
          } catch {
            toast.error('ما انحفظت معلوماتها الصحية، جربي مرة ثانية');
          }
        }}
      />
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

export default CustomerProfile;
