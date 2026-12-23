import React, { useState, useEffect } from 'react';
import { ref, onValue, push, set, remove } from 'firebase/database';
import { database } from '../APIFirebase/firebase';
import { useClinic } from '../context/ClinicContext';
import { withinBranchLimit } from '../config/plans';
import { FaPlus, FaMapMarkerAlt, FaPhone, FaTrash, FaTimes, FaStore, FaWhatsapp } from 'react-icons/fa';
import { toast, ToastContainer } from 'react-toastify';
import TeamNav from '../components/team/TeamNav';
import TeamStatStrip from '../components/team/TeamStatStrip';

const field = 'w-full rounded-2xl border border-[#D1FAE5] bg-[#F0FDF9] px-3.5 py-2.5 text-[13px] outline-none transition focus:border-[#059669]';

const Branches = () => {
  const { clinicPath, clinicInfo, plan, planConfig, isSupport } = useClinic();
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  const [form, setForm] = useState({ name: '', phone: '', address: '', whatsapp: '', hours: '' });

  useEffect(() => {
    if (!clinicPath) return;
    const branchesRef = ref(database, clinicPath('branches'));

    const unsub = onValue(branchesRef, (snap) => {
      const val = snap.val();
      setBranches(val ? Object.entries(val).map(([id, item]) => ({ id, ...item })) : []);
      setLoading(false);
    });
    return () => unsub();
  }, [clinicPath]);

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name || !form.phone) return toast.error('اكتبي اسم الفرع وتلفونه');
    if (!isSupport && !withinBranchLimit(clinicInfo, branches.length, planConfig)) {
      return toast.error(`باقتك بتسمح بـ ${Number.isFinite(plan?.maxBranches) ? plan.maxBranches : '—'} فروع بس`);
    }

    try {
      const branchesRef = ref(database, clinicPath('branches'));
      const newRef = push(branchesRef);
      await set(newRef, {
        name: form.name,
        phone: form.phone,
        address: form.address || '',
        whatsapp: form.whatsapp || '',
        hours: form.hours || '',
        createdAt: Date.now()
      });
      toast.success('انضاف الفرع');
      setShowModal(false);
      setForm({ name: '', phone: '', address: '', whatsapp: '', hours: '' });
    } catch {
      toast.error('ما انضاف الفرع، جربي مرة ثانية');
    }
  };

  const handleDelete = async (id, e) => {
    e.stopPropagation();
    if (!window.confirm('متأكدة بدك تحذفي هالفرع؟')) return;

    try {
      await remove(ref(database, clinicPath(`branches/${id}`)));
      toast.success('انحذف الفرع');
    } catch {
      toast.error('ما انحذف الفرع، جربي مرة ثانية');
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#E4EAEE] border-t-[#059669]" />
      </div>
    );
  }

  const maxBranches = Number.isFinite(plan?.maxBranches) ? plan.maxBranches : null;

  return (
    <div className="mx-auto max-w-[1360px] space-y-5 text-[#0F172A]" dir="rtl">
      <ToastContainer position="top-left" rtl />

      <header className="space-y-2">
        <div className="flex flex-nowrap items-center justify-between gap-2">
          <span className="shrink-0 whitespace-nowrap rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-3 py-2 text-[11px] font-bold text-[#047857] sm:text-[12.5px]">كل الفروع</span>
          <button
            type="button"
            onClick={() => {
              if (!isSupport && !withinBranchLimit(clinicInfo, branches.length, planConfig)) {
                return toast.error('وصلتي حد الفروع بباقتك');
              }
              setShowModal(true);
            }}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#059669] px-3 py-2 text-[11px] font-bold text-white shadow-[0_10px_20px_-12px_rgba(5,150,105,0.8)] transition hover:bg-[#047857] sm:px-4 sm:text-[12.5px]"
          >
            <FaPlus className="text-[11px]" /> فرع جديد
          </button>
        </div>
        <TeamNav />
      </header>

      <TeamStatStrip
        items={[
          { label: 'الفروع', short: 'فروع', value: branches.length, note: 'فروع العيادة', accent: '#059669' },
          { label: 'عناوين مكتوبة', short: 'عناوين', value: branches.filter((b) => b.address).length, note: 'بتطلع بالحجز', accent: '#059669' },
          { label: 'رقم واتساب', short: 'واتساب', value: branches.filter((b) => b.whatsapp).length, note: 'رقم واتساب الفرع', accent: '#059669' },
          {
            label: 'حد الفروع',
            short: 'الحد',
            value: maxBranches ? `${branches.length} / ${maxBranches}` : branches.length,
            note: maxBranches ? `باقة ${plan?.name || 'الحالية'}` : 'بدون حد',
            accent: '#B45309',
          },
        ]}
      />

      {branches.length === 0 ? (
        <section className="rounded-3xl border border-[#E7F5EE] bg-white px-5 py-10 text-center shadow-[0_2px_12px_rgba(5,150,105,0.06)]">
          <h3 className="text-[13.5px] font-bold text-[#334155]">ما في فروع بعد</h3>
          <p className="mt-1 text-[11.5px] text-[#94A3B8]">ضيفي أول فرع وحطي الموظفات عليه.</p>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {branches.map((branch) => (
            <article key={branch.id} className="relative overflow-hidden rounded-3xl border border-[#E7F5EE] bg-white p-4 shadow-[0_2px_12px_rgba(5,150,105,0.06)]">
              <span className="absolute inset-y-0 start-0 w-[3px] bg-[#059669]" />
              <div className="flex items-start gap-3 ps-1.5">
                <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#ECFDF5] text-[#047857]">
                  <FaStore className="text-[13px]" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="truncate text-[13.5px] font-bold text-[#0F172A]">{branch.name}</h3>
                  <p className="mt-1 flex items-center gap-1.5 text-[10.5px] text-[#64748B]" dir="ltr">
                    <FaPhone className="shrink-0 text-[9px] text-[#94A3B8]" /> {branch.phone}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={(e) => handleDelete(branch.id, e)}
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-[#F7D3D3] bg-[#FEF2F2] text-[#DC2626] transition-colors hover:border-[#DC2626]"
                  aria-label={`حذف ${branch.name}`}
                >
                  <FaTrash className="text-[10px]" />
                </button>
              </div>

              {branch.address && (
                <div className="mt-3 flex items-start gap-2 rounded-2xl bg-[#F0FDF9] px-3 py-2 text-[11.5px] text-[#475569]">
                  <FaMapMarkerAlt className="mt-0.5 shrink-0 text-[9px] text-[#059669]" />
                  <p>{branch.address}</p>
                </div>
              )}

              <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-[10.5px] text-[#94A3B8]">
                {branch.hours && <span>الدوام: {branch.hours}</span>}
                {branch.whatsapp && (
                  <span className="inline-flex items-center gap-1" dir="ltr">
                    <FaWhatsapp className="text-[9px] text-[#059669]" /> {branch.whatsapp}
                  </span>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/50 p-4">
          <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-3xl border border-[#E7F5EE] bg-white shadow-xl" dir="rtl">
            <div className="flex items-center justify-between gap-3 border-b border-[#E7F5EE] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-[#ECFDF5] text-[#047857]"><FaStore className="text-[11px]" /></span>
                <h3 className="text-[14px] font-extrabold">فرع جديد</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="grid h-8 w-8 place-items-center rounded-full border border-[#E7F5EE] text-[#64748B] transition-colors hover:border-[#059669] hover:text-[#047857]"
                aria-label="إغلاق"
              >
                <FaTimes className="text-[11px]" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3 p-5">
              <label className="block text-[10.5px] font-bold text-[#64748B]">اسم الفرع / المدينة
                <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required className={`${field} mt-1`} placeholder="مثال: فرع رهط" />
              </label>
              <label className="block text-[10.5px] font-bold text-[#64748B]">تلفون الفرع
                <input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required className={`${field} mt-1`} dir="ltr" placeholder="05..." />
              </label>
              <label className="block text-[10.5px] font-bold text-[#64748B]">العنوان (اختياري)
                <textarea value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} rows={2} className={`${field} mt-1 resize-none`} placeholder="الشارع، الحي..." />
              </label>
              <label className="block text-[10.5px] font-bold text-[#64748B]">واتساب (اختياري)
                <input type="tel" value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} className={`${field} mt-1`} dir="ltr" placeholder="05..." />
              </label>
              <label className="block text-[10.5px] font-bold text-[#64748B]">دوام الفرع (اختياري)
                <input type="text" value={form.hours} onChange={(e) => setForm({ ...form, hours: e.target.value })} className={`${field} mt-1`} placeholder="مثال: الأحد–الخميس 9:00–17:00" />
              </label>

              <button type="submit" className="mt-1 w-full rounded-full bg-[#059669] py-2.5 text-[13px] font-bold text-white shadow-[0_10px_20px_-12px_rgba(5,150,105,0.8)] transition hover:bg-[#047857]">
                احفظي الفرع
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Branches;
