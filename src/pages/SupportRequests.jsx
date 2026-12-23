import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ref, onValue } from 'firebase/database';
import { database } from '../APIFirebase/firebase';
import { useClinic } from '../context/ClinicContext';
import { toast, ToastContainer } from 'react-toastify';
import {
  REQUEST_STATUS, REQUEST_TYPES, submitSupportRequest, typeLabel,
} from '../utils/supportRequest';

const field = 'w-full rounded-2xl border border-[#DCEBE2] bg-[#F2FAF6] px-4 py-2.5 text-[13px] outline-none transition focus:border-[#059669]';
const card = 'rounded-3xl border border-[#DCEBE2] bg-white shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)]';
const primary = 'inline-flex w-full shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#059669] px-4 py-2.5 text-[12.5px] font-bold text-white shadow-[0_10px_20px_-12px_rgba(5,150,105,0.8)] transition hover:bg-[#047857] disabled:opacity-60 sm:w-auto';
const ghost = 'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#DCEBE2] bg-white px-3 py-2 text-[11px] font-bold text-[#047857] transition hover:border-[#059669] sm:px-3.5 sm:text-[12.5px]';
const chipMint = 'rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-2.5 py-0.5 text-[10px] font-bold text-[#047857]';
const chipGold = 'rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-0.5 text-[10px] font-bold text-[#B45309]';
const chipRed = 'rounded-full border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-0.5 text-[10px] font-bold text-[#B91C1C]';
const chipMuted = 'rounded-full border border-[#DCEBE2] bg-[#F2FAF6] px-2.5 py-0.5 text-[10px] font-bold text-[#5F6F7E]';

function statusChip(status) {
  if (status === 'completed' || status === 'done' || status === 'resolved') return chipMint;
  if (status === 'rejected') return chipRed;
  if (status === 'new' || status === 'review' || status === 'progress' || status === 'waiting' || status === 'in_progress') return chipGold;
  return chipMuted;
}

function statusLabel(status) {
  if (status === 'done' || status === 'resolved') return 'خلص';
  if (status === 'in_progress') return 'عم يشتغلوا عليه';
  return REQUEST_STATUS[status] || status;
}

export default function SupportRequests() {
  const { clinicId, clinicInfo, isAdmin } = useClinic();
  const [mine, setMine] = useState([]);
  const [form, setForm] = useState({ type: 'support', description: '', priority: 'normal' });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!clinicId) return undefined;
    const unsub = onValue(ref(database, `clinics/${clinicId}/supportRequests`), (snap) => {
      const val = snap.val() || {};
      setMine(Object.entries(val)
        .map(([id, item]) => ({ id, ...item }))
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)));
    });
    return () => unsub();
  }, [clinicId]);

  const submit = async (e) => {
    e.preventDefault();
    if (!isAdmin || !clinicId || !form.description.trim()) return;
    setSaving(true);
    try {
      await submitSupportRequest({
        clinicId,
        clinicName: clinicInfo?.name || '',
        type: form.type,
        description: form.description,
        priority: form.priority,
        source: 'support',
      });
      setForm({ type: 'support', description: '', priority: 'normal' });
      toast.success('انبعت طلبك');
    } catch {
      toast.error('ما انبعت، جربي مرة ثانية');
    } finally {
      setSaving(false);
    }
  };

  const openCount = mine.filter((r) => ['new', 'review', 'progress', 'waiting', 'in_progress'].includes(r.status)).length;
  const doneCount = mine.filter((r) => ['completed', 'done', 'resolved'].includes(r.status)).length;
  const rejectedCount = mine.filter((r) => r.status === 'rejected').length;

  const kpis = [
    { label: 'كل الطلبات', short: 'الطلبات', value: String(mine.length), note: 'طلبات عيادتك', accent: '#059669' },
    { label: 'لسا ناطرة', short: 'ناطرة', value: String(openCount), note: 'عم يشتغلوا عليها', accent: '#B45309' },
    { label: 'خلصت', short: 'خلصت', value: String(doneCount), note: 'طلبات خلصت', accent: '#059669' },
    { label: 'انرفضت', short: 'انرفضت', value: String(rejectedCount), note: 'طلبات انرفضت', accent: '#B91C1C' },
  ];

  return (
    <div className="mx-auto min-w-0 max-w-[1360px] space-y-3 text-[#0F172A] sm:space-y-4" dir="rtl">
      <ToastContainer position="top-left" rtl />

      <header className="flex flex-nowrap items-center gap-2">
        <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-3 py-2 text-[11px] font-bold text-[#047857] sm:px-3.5 sm:text-[12.5px]">كل الطلبات</span>
        <Link to="/website" className={`${ghost} ms-auto`}>موقع العيادة</Link>
      </header>

      <p className="text-[12.5px] text-[#5F6F7E]">
        طلبك بيروح لفريق المنصة. المنتجات والمقالات بتعمليهم من{' '}
        <Link to="/website" className="font-bold text-[#047857] hover:underline">موقع العيادة</Link>
        {' '}بدون طلب.
      </p>

      <section aria-label="مؤشرات الطلبات" className="grid grid-cols-4 gap-2 sm:gap-3">
        {kpis.map((k) => (
          <div
            key={k.label}
            className="min-w-0 rounded-2xl border border-[#DCEBE2] bg-white p-2.5 shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)] sm:rounded-3xl sm:p-4"
          >
            <p className="flex items-center gap-1.5 truncate text-[10.5px] font-bold text-[#4B5D6E] sm:text-[12px]">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: k.accent }} />
              <span className="truncate sm:hidden">{k.short}</span>
              <span className="hidden truncate sm:inline">{k.label}</span>
            </p>
            <p
              className="mt-1.5 truncate text-[20px] font-extrabold leading-none tabular-nums sm:mt-2.5 sm:text-[30px]"
              style={{ color: k.accent }}
            >
              {k.value}
            </p>
            <p className="mt-1.5 hidden truncate text-[11px] text-[#5F6F7E] sm:block">{k.note}</p>
          </div>
        ))}
      </section>

      {isAdmin && (
        <form onSubmit={submit} className={`${card} space-y-3 p-4`}>
          <h2 className="text-[15px] font-extrabold">اطلبي من المنصة</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-[12px] font-bold text-[#4B5D6E]">
              شو بدك؟
              <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className={`${field} mt-1`}>
                {REQUEST_TYPES.filter((t) => t.id !== 'website_products' && t.id !== 'website_blog').map((t) => (
                  <option key={t.id} value={t.id}>{t.label}</option>
                ))}
              </select>
            </label>
            <label className="text-[12px] font-bold text-[#4B5D6E]">
              قديش مستعجل؟
              <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className={`${field} mt-1`}>
                <option value="low">مو مستعجل</option>
                <option value="normal">عادي</option>
                <option value="high">مستعجل</option>
              </select>
            </label>
          </div>
          <label className="block text-[12px] font-bold text-[#4B5D6E]">
            اكتبي طلبك
            <textarea
              required
              rows={4}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="احكيلنا شو بدك بالزبط"
              className={`${field} mt-1 min-h-28 resize-y`}
            />
          </label>
          <button type="submit" disabled={saving} className={primary}>
            {saving ? 'عم ينبعت...' : 'ابعتي الطلب'}
          </button>
        </form>
      )}

      <div className="space-y-2">
        <p className="text-[13px] font-extrabold">
          طلباتك قبل <span className="font-medium text-[#5F6F7E]">{mine.length}</span>
        </p>
        {mine.length === 0 && (
          <div className={`${card} px-4 py-12 text-center`}>
            <h3 className="text-[15px] font-extrabold">ما في طلبات بعد</h3>
            <p className="mt-1 text-[12.5px] text-[#5F6F7E]">اطلبي أول طلب من فوق.</p>
          </div>
        )}
        {mine.map((r) => (
          <article key={r.id} className={`${card} min-w-0 p-4`}>
            <div className="flex items-start justify-between gap-2">
              <div className="flex min-w-0 items-start gap-2.5">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#ECFDF5] text-[14px] font-extrabold text-[#047857]">{(typeLabel(r.type) || 'ط').trim().charAt(0) || 'ط'}</span>
                <div className="min-w-0">
                  <h3 className="truncate text-[15px] font-extrabold">{typeLabel(r.type)}</h3>
                  {r.createdAt ? (
                    <p className="mt-0.5 text-[11px] text-[#5F6F7E]">
                      {new Date(r.createdAt).toLocaleString('ar-IL')}
                    </p>
                  ) : null}
                </div>
              </div>
              <span className={`${statusChip(r.status)} shrink-0`}>{statusLabel(r.status)}</span>
            </div>
            <p className="mt-3 whitespace-pre-line rounded-2xl bg-[#F2FAF6] px-3.5 py-3 text-[13px] text-[#334155]">{r.description}</p>
          </article>
        ))}
      </div>
    </div>
  );
}
