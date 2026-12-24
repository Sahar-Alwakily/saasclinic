import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ref, onValue, push, set, update, remove } from 'firebase/database';
import { database } from '../APIFirebase/firebase';
import { useClinic } from '../context/ClinicContext';
import { withinBranchLimit } from '../config/plans';
import { FaTrash, FaTimes, FaPen } from 'react-icons/fa';
import { toast, ToastContainer } from 'react-toastify';
import TeamNav from '../components/team/TeamNav';
import TeamStatStrip from '../components/team/TeamStatStrip';
import LocationPicker from '../components/LocationPicker';
import { cleanLocation, mapsLink } from '../utils/location';

const field = 'w-full rounded-2xl border border-[#DCEBE2] bg-[#F2FAF6] px-4 py-2.5 text-[13px] outline-none transition focus:border-[#059669]';
const card = 'rounded-3xl border border-[#DCEBE2] bg-white shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)]';
const primary = 'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#059669] px-3 py-2 text-[11px] font-bold text-white shadow-[0_10px_20px_-12px_rgba(5,150,105,0.8)] transition hover:bg-[#047857] sm:px-4 sm:text-[12.5px]';

const Branches = () => {
  const { clinicPath, clinicInfo, plan, planConfig, isSupport } = useClinic();
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const openedEditRef = useRef('');

  const [form, setForm] = useState({ name: '', phone: '', address: '', whatsapp: '', hours: '', location: null });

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

  const openAdd = () => {
    setEditingId(null);
    setForm({ name: '', phone: '', address: '', whatsapp: '', hours: '', location: null });
    setShowModal(true);
  };

  const openEdit = (branch) => {
    setEditingId(branch.id);
    setForm({
      name: branch.name || '',
      phone: branch.phone || '',
      address: branch.address || '',
      whatsapp: branch.whatsapp || '',
      hours: branch.hours || '',
      location: branch.location
        ? { ...branch.location, address: branch.location.address || branch.address || '' }
        : (branch.address ? { address: branch.address } : null),
    });
    setShowModal(true);
  };

  // رابط مباشر من قائمة التجهيز: /branches?edit=<id> بيفتح تعديل الفرع
  useEffect(() => {
    const editId = searchParams.get('edit');
    if (!editId) { openedEditRef.current = ''; return; }
    if (loading || openedEditRef.current === editId) return;
    const branch = branches.find((b) => b.id === editId);
    if (!branch) return;
    openedEditRef.current = editId;
    openEdit(branch);
    setSearchParams({}, { replace: true });
  }, [searchParams, branches, loading]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.name || !form.phone) return toast.error('اكتب اسم الفرع وتلفونه');
    if (!editingId && !isSupport && !withinBranchLimit(clinicInfo, branches.length, planConfig)) {
      return toast.error(`باقتك بتسمح بـ ${Number.isFinite(plan?.maxBranches) ? plan.maxBranches : '—'} فروع بس`);
    }

    const location = cleanLocation(form.location);
    const payload = {
      name: form.name.trim(),
      phone: form.phone.trim(),
      address: form.address?.trim() || location?.address || '',
      location,
      whatsapp: form.whatsapp || '',
      hours: form.hours || '',
    };
    try {
      if (editingId) {
        await update(ref(database, clinicPath(`branches/${editingId}`)), payload);
        toast.success('تسجل الفرع');
      } else {
        const newRef = push(ref(database, clinicPath('branches')));
        await set(newRef, { ...payload, createdAt: Date.now() });
        toast.success('انضاف الفرع');
      }
      setShowModal(false);
      setEditingId(null);
      setForm({ name: '', phone: '', address: '', whatsapp: '', hours: '', location: null });
    } catch {
      toast.error(editingId ? 'ما تسجل الفرع، جرّب مرة ثانية' : 'ما انضاف الفرع، جرّب مرة ثانية');
    }
  };

  const handleDelete = async (id, e) => {
    e.stopPropagation();
    if (!window.confirm('متأكد بدك تحذف هالفرع؟')) return;

    try {
      await remove(ref(database, clinicPath(`branches/${id}`)));
      toast.success('انحذف الفرع');
    } catch {
      toast.error('ما انحذف الفرع، جرّب مرة ثانية');
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#DCEBE2] border-t-[#059669]" />
      </div>
    );
  }

  const maxBranches = Number.isFinite(plan?.maxBranches) ? plan.maxBranches : null;

  return (
    <div className="mx-auto min-w-0 max-w-[1360px] space-y-3 text-[#0F172A] sm:space-y-4" dir="rtl">
      <ToastContainer position="top-left" rtl />

      <header className="flex flex-nowrap items-center gap-2">
        <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-3 py-2 text-[11px] font-bold text-[#047857] sm:px-3.5 sm:text-[12.5px]">كل الفروع</span>
          <button
            type="button"
            onClick={() => {
              if (!isSupport && !withinBranchLimit(clinicInfo, branches.length, planConfig)) {
                return toast.error('وصلت حد الفروع بباقتك');
              }
              openAdd();
            }}
            className={`${primary} ms-auto`}
          >
            + فرع جديد
          </button>
      </header>

      <TeamNav />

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
        <div className={`${card} px-4 py-12 text-center`}>
          <h3 className="text-[15px] font-extrabold">ما في فروع بعد</h3>
          <p className="mt-1 text-[12.5px] text-[#5F6F7E]">ضيف أول فرع وحط الموظفين عليه.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {branches.map((branch) => {
            const facts = [
              ['تلفون الفرع', branch.phone || 'ما انكتب'],
              ['العنوان', branch.address || 'ما انكتب'],
              ['دوام الفرع', branch.hours || 'ما انكتب'],
              ['واتساب', branch.whatsapp || 'ما انكتب'],
            ];
            return (
              <article key={branch.id} className={`${card} flex min-w-0 flex-col p-4`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#ECFDF5] text-[14px] font-extrabold text-[#047857]">{(branch.name || 'ف').trim().charAt(0) || 'ف'}</span>
                    <div className="min-w-0">
                      <h3 className="truncate text-[15px] font-extrabold">{branch.name}</h3>
                      <p className="mt-0.5 truncate text-[11.5px] leading-relaxed text-[#5F6F7E]" dir="ltr">{branch.phone}</p>
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEdit(branch)}
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-[#DCEBE2] bg-[#F2FAF6] text-[#047857] transition hover:border-[#059669]"
                    aria-label={`عدّل ${branch.name}`}
                  >
                    <FaPen className="text-[11px]" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => handleDelete(branch.id, e)}
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-[#F7D3D3] bg-[#FEF2F2] text-[#DC2626]"
                    aria-label={`حذف ${branch.name}`}
                  >
                    <FaTrash className="text-[11px]" />
                  </button>
                  </div>
                </div>
                <dl className="mt-3 grid grid-cols-2 gap-1.5">
                  {facts.map(([label, value]) => (
                    <div key={label} className="min-w-0 rounded-2xl bg-[#F2FAF6] px-3 py-2">
                      <dt className="text-[10.5px] font-bold text-[#5F6F7E]">{label}</dt>
                      <dd className={`mt-0.5 truncate text-[12.5px] font-extrabold ${value === 'ما انكتب' ? 'text-[#B45309]' : 'text-[#0F172A]'}`}>{value}</dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-2 flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEdit(branch)}
                    className="inline-flex rounded-full border border-[#DCEBE2] bg-[#F2FAF6] px-3 py-1.5 text-[11.5px] font-bold text-[#047857] transition hover:border-[#059669]"
                  >
                    {cleanLocation(branch.location) ? '📍 تعديل الموقع على الخريطة' : '📍 إضافة الموقع على الخريطة'}
                  </button>
                  {mapsLink(branch.location) && (
                    <a href={mapsLink(branch.location)} target="_blank" rel="noreferrer" className="inline-flex rounded-full border border-[#DCEBE2] bg-white px-3 py-1.5 text-[11.5px] font-bold text-[#334155] transition hover:border-[#059669] hover:text-[#047857]">عرض الموقع</a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className={`flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden ${card}`} dir="rtl">
            <div className="flex shrink-0 items-center justify-between border-b border-[#DCEBE2] px-5 py-4">
              <h3 className="text-[16px] font-extrabold">{editingId ? 'عدّل فرعك' : 'فرع جديد'}</h3>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="grid h-8 w-8 place-items-center rounded-full border border-[#DCEBE2] bg-[#F2FAF6] text-[#5F6F7E]"
                aria-label="سكّر"
              >
                <FaTimes className="text-[11px]" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-4 overflow-y-auto p-5">
              <label className="block text-[12.5px] font-extrabold text-[#0F172A]">اسم الفرع / المدينة
                <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required className={`${field} mt-1`} placeholder="مثال: فرع رهط" />
              </label>
              <label className="block text-[12.5px] font-extrabold text-[#0F172A]">تلفون الفرع
                <input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required className={`${field} mt-1`} dir="ltr" placeholder="05..." />
              </label>
              <div className="block text-[12.5px] font-extrabold text-[#0F172A]">موقع الفرع على الخريطة (اختياري)
                <div className="mt-1 font-normal"><LocationPicker
                    value={form.location}
                    onChange={(location) => setForm((prev) => ({
                      ...prev,
                      location,
                      address: location?.address || '',
                    }))}
                  /></div>
              </div>
              <label className="block text-[12.5px] font-extrabold text-[#0F172A]">واتساب (اختياري)
                <input type="tel" value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: e.target.value })} className={`${field} mt-1`} dir="ltr" placeholder="05..." />
              </label>
              <label className="block text-[12.5px] font-extrabold text-[#0F172A]">دوام الفرع (اختياري)
                <input type="text" value={form.hours} onChange={(e) => setForm({ ...form, hours: e.target.value })} className={`${field} mt-1`} placeholder="مثال: الأحد–الخميس 9:00–17:00" />
              </label>

              <button type="submit" className="mt-1 w-full rounded-full bg-[#059669] py-2.5 text-[13px] font-bold text-white shadow-[0_10px_20px_-12px_rgba(5,150,105,0.8)] transition hover:bg-[#047857]">
                {editingId ? 'احفظ التعديل' : 'احفظ الفرع'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Branches;
