import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { onValue, ref, set, update } from 'firebase/database';
import { FaCheck } from 'react-icons/fa';
import { database } from '../../APIFirebase/firebase';
import { useAuth } from '../../context/AuthContext';
import { useClinic } from '../../context/ClinicContext';
import { arNumber, deriveSetupSteps, isWhatsAppOnline } from '../../utils/setupChecklist';
import { ownerBackfillPatch } from '../../utils/specialists';

const GREEN = '#059669';

/**
 * قائمة تجهيز المحل في الشاشة الأولى، للإدارة فقط.
 * الحالة مشتقة من البيانات؛ وتختفي عند إنجاز كل الخطوات فعليًا أو إخفائها.
 * الخطوة المؤجلة («بعدين») تبقى ظاهرة وغير محسوبة في التقدم.
 */
const SetupChecklist = () => {
  const { clinicId, clinicInfo, clinicPath, userRole } = useClinic();
  const { user } = useAuth();
  const [branches, setBranches] = useState(null);
  const [services, setServices] = useState(null);
  const [users, setUsers] = useState(null);
  const [schedules, setSchedules] = useState(null);
  const [onboarding, setOnboarding] = useState(undefined);
  const [busy, setBusy] = useState('');
  const backfilledFor = useRef('');

  const isOwnerAdmin = userRole === 'admin' && !!user?.uid;

  useEffect(() => {
    if (!isOwnerAdmin || !clinicPath || !clinicId) return undefined;
    const list = (snap) => (snap.val() ? Object.entries(snap.val()).map(([id, v]) => ({ id, ...v })) : []);
    const unsubs = [
      onValue(ref(database, clinicPath('branches')), (s) => setBranches(list(s)), () => setBranches([])),
      onValue(ref(database, clinicPath('services')), (s) => setServices(list(s)), () => setServices([])),
      onValue(ref(database, clinicPath('users')), (s) => setUsers(list(s)), () => setUsers([])),
      onValue(ref(database, clinicPath('scheduleSettings')), (s) => setSchedules(s.val() || {}), () => setSchedules({})),
      onValue(ref(database, `clinics/${clinicId}/messaging/onboarding`), (s) => setOnboarding(s.val()), () => setOnboarding(null)),
    ];
    return () => unsubs.forEach((u) => u());
  }, [isOwnerAdmin, clinicPath, clinicId]);

  const owner = useMemo(
    () => (users || []).find((u) => u.id === user?.uid) || (users || []).find((u) => u.role === 'admin') || null,
    [users, user?.uid],
  );

  // تعبئة هادية مرة وحدة: صاحب محل قديم بدون نوع/فرع، وبس إذا في فرع
  useEffect(() => {
    if (!isOwnerAdmin || !clinicPath || !owner || !branches) return;
    const patch = ownerBackfillPatch(owner, branches);
    if (!patch) return;
    const key = `${owner.id}:${Object.keys(patch).sort().join(',')}`;
    if (backfilledFor.current === key) return;
    backfilledFor.current = key;
    update(ref(database, clinicPath(`users/${owner.id}`)), patch).catch(() => {
      backfilledFor.current = '';
    });
  }, [isOwnerAdmin, clinicPath, owner, branches]);

  const state = useMemo(() => deriveSetupSteps({
    branches: branches || [],
    schedules: schedules || {},
    owner,
    services: services || [],
    whatsappOnline: isWhatsAppOnline(onboarding),
    info: clinicInfo,
  }), [branches, schedules, owner, services, onboarding, clinicInfo]);

  if (!isOwnerAdmin || !clinicId) return null;
  // ما منبيّن تقدم غلط قبل ما توصل البيانات
  if (branches === null || services === null || users === null || schedules === null || onboarding === undefined) return null;
  if (state.allDone || state.dismissed) return null;

  const bookingUrl = `${window.location.origin}/book/${clinicId}`;
  const saveChecklist = (key) => set(ref(database, clinicPath(`info/setupChecklist/${key}`)), Date.now());

  const share = async () => {
    setBusy('share');
    try {
      if (navigator.share) {
        try {
          await navigator.share({ title: clinicInfo?.name || 'محلي', text: 'احجز موعدك من هون', url: bookingUrl });
        } catch (err) {
          if (err?.name === 'AbortError') return; // ألغت بنفسها، ما منعلّمها خالصة
          await navigator.clipboard.writeText(bookingUrl);
        }
      } else {
        await navigator.clipboard.writeText(bookingUrl);
      }
      await saveChecklist('sharedAt');
    } catch {
      /* ما انشارك الرابط، بتضل الخطوة مفتوحة */
    } finally {
      setBusy('');
    }
  };

  const toggleSpecialist = async () => {
    if (!owner) return;
    setBusy('specialist');
    try {
      await set(ref(database, clinicPath(`users/${owner.id}/isSpecialist`)), owner.isSpecialist === false);
    } catch {
      /* بتضل الحالة زي ما هي */
    } finally {
      setBusy('');
    }
  };

  const ownerOn = owner?.isSpecialist !== false;

  return (
    <section
      aria-label="تجهيز محلك"
      className="min-w-0 rounded-3xl border border-[#C9EEE0] bg-white p-4 shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)] sm:p-5"
      dir="rtl"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-[16px] font-extrabold text-[#0F172A]">خلينا نجهّز محلك</h2>
          <p className="mt-0.5 text-[12.5px] text-[#5F6F7E]">
            تم إنجاز {arNumber(state.doneCount)} من {arNumber(state.total)}
            {state.skippedCount > 0 && <> — منها {arNumber(state.skippedCount)} مؤجلة لم تُنجز بعد</>}
            {' '}— خطوات قليلة ويصبح الحجز متاحًا للزبائن.
          </p>
        </div>
        <button
          type="button"
          onClick={() => saveChecklist('dismissedAt').catch(() => {})}
          className="shrink-0 whitespace-nowrap rounded-full border border-[#DCEBE2] bg-white px-3 py-1.5 text-[11px] font-bold text-[#5F6F7E] transition hover:border-[#059669] hover:text-[#047857]"
        >
          اخفي هالقائمة
        </button>
      </div>

      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#ECFDF5]" role="progressbar" aria-valuenow={state.doneCount} aria-valuemin={0} aria-valuemax={state.total}>
        <div
          className="h-full rounded-full transition-all"
          style={{ width: `${(state.doneCount / state.total) * 100}%`, background: GREEN }}
        />
      </div>

      <ol className="mt-3 space-y-2">
        {state.steps.map((step) => {
          const isNext = step.id === state.nextStepId;
          return (
            <li
              key={step.id}
              className={`flex min-w-0 flex-wrap items-center gap-2.5 rounded-2xl border px-3.5 py-3 ${
                isNext ? 'border-[#059669] bg-[#ECFDF5]' : step.skipped ? 'border-[#F3E2C2] bg-[#FFFBEB]' : 'border-[#DCEBE2] bg-[#F8FCFA]'
              }`}
            >
              <span
                className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-[11px] font-extrabold ${
                  step.done ? 'text-white' : step.skipped ? 'border border-[#F3E2C2] bg-white text-[#B45309]' : 'border border-[#C9EEE0] bg-white text-[#047857]'
                }`}
                style={step.done ? { background: GREEN } : undefined}
                aria-hidden="true"
              >
                {step.done ? <FaCheck className="text-[10px]" /> : arNumber(state.steps.indexOf(step) + 1)}
              </span>
              <div className="min-w-0 flex-1 basis-40">
                <p className={`flex flex-wrap items-center gap-1.5 text-[13.5px] font-extrabold ${step.done ? 'text-[#047857]' : 'text-[#0F172A]'}`}>
                  {step.label}
                  {step.skipped && (
                    <span className="rounded-full border border-[#F3E2C2] bg-white px-2 py-0.5 text-[10px] font-bold text-[#B45309]">مؤجلة — غير منجزة</span>
                  )}
                </p>
                <p className="mt-0.5 text-[11.5px] leading-relaxed text-[#5F6F7E]">
                  {step.done ? 'تم إنجازها' : step.skipped ? 'تم تأجيلها، ويمكن إكمالها في أي وقت' : step.hint}
                </p>
                {step.id === 'schedule' && (
                  <label className="mt-1.5 flex cursor-pointer items-center gap-2 text-[12px] font-bold text-[#334155]">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={ownerOn}
                      aria-label="أنا بعمل الجلسات"
                      disabled={busy === 'specialist' || !owner}
                      onClick={toggleSpecialist}
                      className={`relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-60 ${ownerOn ? 'bg-[#059669]' : 'bg-[#DCEBE2]'}`}
                    >
                      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${ownerOn ? 'right-0.5' : 'right-[22px]'}`} />
                    </button>
                    أنا بعمل الجلسات
                  </label>
                )}
              </div>
              {!step.done && (
                <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                  {step.id === 'share' ? (
                    <>
                      <button
                        type="button"
                        disabled={busy === 'share'}
                        onClick={share}
                        className={`whitespace-nowrap rounded-full px-4 py-2 text-[12px] font-bold transition disabled:opacity-60 ${
                          isNext ? 'text-white hover:bg-[#047857]' : 'border border-[#C9EEE0] bg-white text-[#047857] hover:border-[#059669]'
                        }`}
                        style={isNext ? { background: GREEN } : undefined}
                      >
                        {busy === 'share' ? 'لحظة...' : step.actionLabel}
                      </button>
                      <a
                        href={`/book/${clinicId}?preview=1`}
                        target="_blank"
                        rel="noreferrer"
                        className="whitespace-nowrap rounded-full border border-[#DCEBE2] bg-white px-3 py-2 text-[12px] font-bold text-[#334155] transition hover:border-[#059669] hover:text-[#047857]"
                      >
                        شوف موقعك
                      </a>
                    </>
                  ) : (
                    <>
                      <Link
                        to={step.to}
                        className={`whitespace-nowrap rounded-full px-4 py-2 text-[12px] font-bold transition ${
                          isNext ? 'text-white hover:bg-[#047857]' : 'border border-[#C9EEE0] bg-white text-[#047857] hover:border-[#059669]'
                        }`}
                        style={isNext ? { background: GREEN } : undefined}
                      >
                        {step.actionLabel}
                      </Link>
                      {(step.id === 'whatsapp' || step.id === 'location') && !step.skipped && (
                        <button
                          type="button"
                          onClick={() => saveChecklist(step.id === 'whatsapp' ? 'whatsappSkippedAt' : 'locationSkippedAt').catch(() => {})}
                          className="whitespace-nowrap rounded-full px-2 py-2 text-[12px] font-bold text-[#5F6F7E] transition hover:text-[#047857]"
                        >
                          بعدين
                        </button>
                      )}
                    </>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
};

export default SetupChecklist;
