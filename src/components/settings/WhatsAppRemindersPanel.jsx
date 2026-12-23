import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ref, onValue } from 'firebase/database';
import { httpsCallable } from 'firebase/functions';
import { database, functions } from '../../APIFirebase/firebase';
import { useClinic } from '../../context/ClinicContext';
import { toast } from 'react-toastify';
import {
  WA_REMINDER_EVENTS, SAMPLE_TEMPLATE_VARS, STATUS_LABELS_AR,
  bodyHasRequiredVars, mergeTemplateRecord, previewTemplateBody, policyBindingForEvent,
  parseReminderHours,
} from '../../utils/waReminderTemplates';

const field = 'w-full rounded-2xl border border-[#DCEBE2] bg-[#F7FBF8] px-3 py-2.5 text-[13px] leading-relaxed outline-none transition focus:border-[#059669] focus:bg-white';
const card = 'rounded-3xl border border-[#DCEBE2] bg-white shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)]';

const VAR_HINT = {
  waitlist: '{{1}} الاسم · {{2}} العيادة · {{3}} التاريخ والساعة · {{4}} رابط الموافقة',
  followup: '{{1}} الاسم · {{2}} العيادة · {{3}} آخر زيارة · {{4}} رابط الحجز',
};

const SAMPLE_BY_EVENT = {
  waitlist: { 3: '28/10/2026 10:00 ص', 4: 'رابط الموافقة' },
  followup: { 3: 'زيارة سابقة', 4: 'رابط الحجز' },
};

const statusTone = {
  draft: 'bg-[#F8FAFC] text-[#64748B] border-[#E2E8F0]',
  pending: 'bg-[#FFFBEB] text-[#B45309] border-[#F3E2C2]',
  approved: 'bg-[#ECFDF5] text-[#047857] border-[#C9EEE0]',
  rejected: 'bg-[#FEF2F2] text-[#DC2626] border-[#F7D3D3]',
  unavailable: 'bg-[#F8FAFC] text-[#94A3B8] border-[#E2E8F0]',
};

const WhatsAppRemindersPanel = ({ policy = {} }) => {
  const { clinicPath, clinicId, clinicInfo } = useClinic();
  const [messaging, setMessaging] = useState(null);
  const [records, setRecords] = useState({});
  const [busy, setBusy] = useState('');
  const [drafts, setDrafts] = useState({});

  useEffect(() => {
    if (!clinicPath) return undefined;
    const u1 = onValue(ref(database, clinicPath('messaging')), (s) => setMessaging(s.val()));
    const u2 = onValue(ref(database, clinicPath('waReminderTemplates')), (s) => setRecords(s.val() || {}));
    return () => { u1(); u2(); };
  }, [clinicPath]);

  const connected = Boolean(messaging?.twilio?.hasAuthToken && messaging?.twilio?.whatsappFrom && messaging?.numberActive);
  const sender = messaging?.twilio?.whatsappFrom || messaging?.displayNumber || '';

  const cards = useMemo(
    () => WA_REMINDER_EVENTS.map((ev) => {
      const rec = mergeTemplateRecord(ev.id, records[ev.id]);
      const body = drafts[ev.id] != null ? drafts[ev.id] : rec.body;
      return { ev, rec: { ...rec, body } };
    }),
    [records, drafts],
  );

  const saveLocal = async (eventId, patch) => {
    setBusy(`draft-${eventId}`);
    try {
      const fn = httpsCallable(functions, 'saveWaReminderTemplateDraft');
      const res = await fn({
        clinicId,
        eventId,
        body: patch.body,
        enabled: patch.enabled !== false,
      });
      if (res.data?.template) {
        setRecords((prev) => ({ ...prev, [eventId]: res.data.template }));
      }
    } catch (err) {
      toast.error(err.message || 'ما قدرنا نحفظ الرسالة');
    } finally {
      setBusy('');
    }
  };

  const submit = async (eventId, body) => {
    if (!bodyHasRequiredVars(body)) return toast.error('خلي {{1}} {{2}} {{3}} {{4}} بالنص، هي اللي بتتبدل لحالها');
    setBusy(eventId);
    try {
      const fn = httpsCallable(functions, 'submitWaReminderTemplate');
      const res = await fn({ clinicId, eventId, body });
      if (res.data?.ok) toast.success('انبعتت لموافقة واتساب');
      else toast.info(res.data?.error || 'واتساب لسا ما وافقت');
    } catch (err) {
      toast.error(err.message || 'ما قدرنا نبعتها، الخادم لسا مو جاهز');
    } finally {
      setBusy('');
    }
  };

  const sync = async (eventId) => {
    setBusy(`sync-${eventId}`);
    try {
      const fn = httpsCallable(functions, 'syncWaReminderTemplate');
      const res = await fn({ clinicId, eventId });
      if (!res.data?.ok) toast.info(res.data?.error || 'ما قدرنا نحدث الحالة');
      else toast.success('تحدثت حالة الموافقة');
    } catch (err) {
      toast.error(err.message || 'تحديث الحالة بده الخادم');
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="space-y-3 sm:space-y-4" dir="rtl">
      <div className={`${card} p-4 sm:p-5`}>
        <h3 className="text-[15px] font-extrabold">رسائل الواتساب الجاهزة</h3>
        <p className="mt-1 text-[11.5px] text-[#5F6F7E]">
          هاي الرسائل بتشتغل حسب قواعد التذكير فوق: قبل الموعد بـ {parseReminderHours(policy).join(' و ') || '—'} ساعة · أكثر شي {policy.reminderCap ?? 3} رسائل للموعد.
        </p>
        <div className="mt-3 rounded-2xl border border-[#E3EFE7] bg-[#F7FBF8] p-3 text-[12px] text-[#334155]">
          {connected ? (
            <p className="flex flex-wrap items-center gap-1.5"><span className="h-1.5 w-1.5 rounded-full bg-[#059669]" /> واتساب شغال · الرقم <span dir="ltr" className="font-mono font-bold text-[#047857]">{sender}</span></p>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <p>واتساب مو مربوط، الرسائل ما بتنبعت.</p>
              <Link to="/settings?tab=whatsapp" className="rounded-full border border-[#C9EEE0] bg-white px-3 py-1 text-[11.5px] font-bold text-[#047857] transition hover:bg-[#ECFDF5]">الإعدادات ← واتساب</Link>
            </div>
          )}
        </div>
      </div>

      {cards.map(({ ev, rec }) => {
        const preview = previewTemplateBody(rec.body, {
          ...SAMPLE_TEMPLATE_VARS,
          2: clinicInfo?.name || SAMPLE_TEMPLATE_VARS[2],
          ...(SAMPLE_BY_EVENT[ev.id] || {}),
        });
        const status = rec.approvalStatus || 'draft';
        return (
          <article key={ev.id} className={`${card} space-y-3 p-4`}>
            <div className="flex flex-wrap items-start gap-3">
              <div className="flex-1 min-w-0">
                <h4 className="text-[14px] font-extrabold text-[#0F172A]">{ev.label}</h4>
                {(() => {
                  const bind = policyBindingForEvent(ev.id, policy);
                  return (
                    <p className={`mt-1 text-[11.5px] ${bind.bound ? 'text-[#047857]' : 'text-[#B45309]'}`}>{bind.rule}</p>
                  );
                })()}
              </div>
              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${statusTone[status] || statusTone.draft}`}>
                {STATUS_LABELS_AR[status] || status}
              </span>
              <label className="flex items-center gap-1.5 rounded-full border border-[#E3EFE7] bg-[#F7FBF8] px-2.5 py-1 text-[11px] font-bold text-[#334155]">
                <input
                  type="checkbox"
                  className="accent-[#059669]"
                  checked={rec.enabled !== false}
                  onChange={(e) => saveLocal(ev.id, { enabled: e.target.checked, body: rec.body })}
                />
                شغالة
              </label>
            </div>
            <textarea
              dir="rtl"
              className={field}
              rows={3}
              value={rec.body}
              onChange={(e) => setDrafts((d) => ({ ...d, [ev.id]: e.target.value }))}
              onBlur={() => saveLocal(ev.id, { body: rec.body, enabled: rec.enabled !== false })}
            />
            <p className="text-[11px] text-[#5F6F7E]">الكلمات اللي بتتبدل لحالها: {VAR_HINT[ev.id] || '{{1}} الاسم · {{2}} العيادة · {{3}} التاريخ · {{4}} الساعة'}</p>
            <div className="rounded-2xl border border-[#C9EEE0] bg-[#ECFDF5] p-3.5 text-[12.5px] leading-relaxed text-[#065F46]" dir="rtl">
              <p className="mb-1 text-[10.5px] font-extrabold text-[#047857]">هيك بتوصل الزبونة</p>
              {preview}
            </div>
            {status === 'pending' && <p className="text-[10.5px] text-[#B45309]">ناطرة موافقة واتساب، ما بتنبعت قبل ما توافق عليها.</p>}
            {status === 'rejected' && <p className="text-[10.5px] text-[#DC2626]">واتساب رفضتها{rec.rejectionReason ? `: ${rec.rejectionReason}` : ''}. عدّلي الكلام وابعتيها مرة ثانية.</p>}
            {status === 'unavailable' && <p className="text-[10.5px] text-[#94A3B8]">مو شغالة عهالرقم. اربطي واتساب أو حدّثي الحالة.</p>}
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={!!busy || !connected} onClick={() => submit(ev.id, rec.body)} className="rounded-full bg-[#059669] px-4 py-2 text-[12px] font-bold text-white transition hover:bg-[#047857] disabled:opacity-40">
                {busy === ev.id ? 'عم تنبعت…' : rec.contentSid ? 'ابعتيها للموافقة مرة ثانية' : 'ابعتيها لموافقة واتساب'}
              </button>
              <button type="button" disabled={!!busy || !rec.contentSid} onClick={() => sync(ev.id)} className="rounded-full border border-[#DCEBE2] bg-white px-4 py-2 text-[12px] font-bold text-[#334155] transition hover:border-[#A7F3D0] hover:text-[#047857] disabled:opacity-40">
                حدّثي الحالة
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
};

export default WhatsAppRemindersPanel;
