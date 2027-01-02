import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ref, onValue, push, set, update, remove } from 'firebase/database';
import { database } from '../APIFirebase/firebase';
import { useClinic } from '../context/ClinicContext';
import { FaTrash, FaTimes, FaPen } from 'react-icons/fa';
import { toast, ToastContainer } from 'react-toastify';
import { cleanLabel, presentServiceCategories, sectionLabel } from '../constants/clinicCare';
import { isOwner, specialistLabel, specialistsFrom } from '../utils/specialists';

const emptyServiceForm = {
  title: '',
  category: '',
  imageUrl: '',
  description: '',
  duration: '',
  price: '',
  specialistId: '',
  faqs: [{ q: '', a: '' }],
};

const field = 'w-full rounded-2xl border border-[#DCEBE2] bg-[#F2FAF6] px-4 py-2.5 text-[13px] outline-none transition focus:border-[#059669]';

function durationLabel(value) {
  const text = String(value || '').trim();
  if (!text) return 'ما انكتبت';
  if (/دقيقة|ساعة/.test(text)) return text;
  if (/^\d+$/.test(text)) return `${text} دقيقة`;
  return text;
}

function categoryName(id) {
  if (id === 'all') return 'كل الخدمات';
  return sectionLabel(id) || 'بدون قسم';
}

const Services = () => {
  const { clinicPath, isAdmin } = useClinic();
  // العامل بيقرأ الخدمات بس؛ الكتابة لصاحب المحل (قواعد Firebase أدمن/support)
  const readOnly = !isAdmin;
  const [services, setServices] = useState([]);
  const [users, setUsers] = useState([]);
  const [usersLoaded, setUsersLoaded] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const openedNewRef = useRef(false);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(emptyServiceForm);
  const [cat, setCat] = useState('all');

  useEffect(() => {
    if (!clinicPath) {
      setLoading(false);
      return undefined;
    }
    const servPath = clinicPath('services');
    const usersPath = clinicPath('users');
    if (!servPath) {
      setLoading(false);
      return undefined;
    }

    const unsubServ = onValue(ref(database, servPath), (snap) => {
      const val = snap.val();
      setServices(val ? Object.entries(val).map(([id, item]) => ({ id, ...item })) : []);
      setLoading(false);
    });

    const unsubUsers = usersPath
      ? onValue(ref(database, usersPath), (snap) => {
          const val = snap.val();
          const list = val ? Object.entries(val).map(([id, item]) => ({ id, ...item })) : [];
          setUsers(list);
          setUsersLoaded(true);
        })
      : () => {};

    return () => { unsubServ(); unsubUsers(); };
  }, [clinicPath]);

  const staff = specialistsFrom(users);
  const ownerSpecialist = staff.find(isOwner);

  const openAdd = () => {
    if (readOnly) return;
    setEditingId(null);
    setForm({ ...emptyServiceForm, specialistId: ownerSpecialist?.id || '' });
    setShowModal(true);
  };

  // رابط مباشر من قائمة التجهيز: /services?new=1 بيفتح خدمة جديدة معبّاة عليك
  useEffect(() => {
    if (readOnly || searchParams.get('new') !== '1' || !usersLoaded || openedNewRef.current) return;
    openedNewRef.current = true;
    openAdd();
    setSearchParams({}, { replace: true });
  }, [searchParams, usersLoaded]); // eslint-disable-line react-hooks/exhaustive-deps

  const openEditService = (item) => {
    if (readOnly) return;
    const faqs = Array.isArray(item.faqs) && item.faqs.length
      ? item.faqs.map((f) => ({ q: f.q || '', a: f.a || '' }))
      : [{ q: '', a: '' }];
    setEditingId(item.id);
    setForm({
      title: item.title || '',
      category: sectionLabel(item.category),
      imageUrl: item.imageUrl || '',
      description: item.description || '',
      duration: item.duration || '',
      price: item.price ?? '',
      specialistId: item.specialistId || '',
      faqs,
    });
    setShowModal(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (readOnly) return toast.error('أنت داخل كعامل: الخدمات للقراءة بس، والتعديل من صاحب المحل');
    if (!form.title.trim()) return toast.error('اكتب اسم الخدمة');
    if (!form.category.trim()) return toast.error('اكتب قسم الخدمة');
    const basePath = clinicPath('services');
    if (!basePath) return;

    const specialist = staff.find((s) => s.id === form.specialistId);
    const payload = {
      title: cleanLabel(form.title),
      category: cleanLabel(form.category),
      imageUrl: form.imageUrl.trim(),
      description: form.description.trim(),
      duration: form.duration.trim(),
      price: String(form.price ?? '').trim(),
      specialistId: form.specialistId || '',
      specialistName: specialist?.name || '',
      faqs: (form.faqs || []).filter((f) => f.q.trim() && f.a.trim()).map((f) => ({ q: cleanLabel(f.q), a: f.a.trim() })),
    };

    try {
      if (editingId) {
        await update(ref(database, `${basePath}/${editingId}`), { ...payload, updatedAt: Date.now() });
      } else {
        const newRef = push(ref(database, basePath));
        await set(newRef, { ...payload, createdAt: Date.now() });
      }
      toast.success(editingId ? 'تسجلت' : 'انضافت الخدمة');
      setShowModal(false);
      setEditingId(null);
      setForm({ ...emptyServiceForm });
    } catch (err) {
      toast.error(err?.code === 'PERMISSION_DENIED'
        ? 'ما عندك صلاحية تعدّل الخدمات؛ التعديل من صاحب المحل'
        : 'ما انحفظت، جرّب مرة ثانية');
    }
  };

  const handleDelete = async (id) => {
    if (readOnly) return;
    if (!window.confirm('تحذف هالخدمة؟')) return;
    const pathToDelete = clinicPath(`services/${id}`);
    if (!pathToDelete) return;
    try {
      await remove(ref(database, pathToDelete));
      toast.success('انحذفت');
    } catch (err) {
      toast.error(err?.code === 'PERMISSION_DENIED'
        ? 'ما عندك صلاحية تحذف خدمات؛ الحذف من صاحب المحل'
        : 'ما انحفظت، جرّب مرة ثانية');
    }
  };

  // الأقسام من خدمات المحل الفعلية بس، مو قائمة جاهزة
  const categories = useMemo(() => presentServiceCategories(services), [services]);

  useEffect(() => {
    if (cat !== 'all' && !categories.some((c) => c.id === cat)) setCat('all');
  }, [cat, categories]);

  const filtered = useMemo(
    () => services.filter((s) => cat === 'all' || s.category === cat),
    [services, cat],
  );

  const primary = 'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#059669] px-3 py-2 text-[11px] font-bold text-white shadow-[0_10px_20px_-12px_rgba(5,150,105,0.8)] transition hover:bg-[#047857] sm:px-4 sm:text-[12.5px]';
  const card = 'rounded-3xl border border-[#DCEBE2] bg-white shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)]';

  if (loading) {
    return <div className="flex h-64 items-center justify-center"><div className="h-10 w-10 animate-spin rounded-full border-2 border-[#DCEBE2] border-t-[#059669]" /></div>;
  }

  return (
    <div className="mx-auto min-w-0 max-w-[1360px] space-y-3 text-[#0F172A] sm:space-y-4" dir="rtl">
      <ToastContainer position="top-left" rtl />

      <header className="flex flex-nowrap items-center gap-2">
        <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-3 py-2 text-[11px] font-bold text-[#047857] sm:px-3.5 sm:text-[12.5px]">كل الخدمات</span>
        {!readOnly && <button type="button" onClick={openAdd} className={`${primary} ms-auto`}>+ خدمة جديدة</button>}
      </header>

      {readOnly && (
        <p className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] px-4 py-3 text-[12.5px] font-bold text-[#92400E]" role="note">
          أنت داخل كعامل: الخدمات هون للقراءة بس. إضافة خدمة أو تعديلها أو حذفها من صاحب المحل.
        </p>
      )}

      <div className="flex gap-1.5 overflow-x-auto pb-0.5">
        <button type="button" onClick={() => setCat('all')} className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-[11.5px] font-bold transition ${cat === 'all' ? 'border-[#059669] bg-[#059669] text-white' : 'border-[#DCEBE2] bg-white text-[#334155] hover:border-[#A7F3D0] hover:text-[#047857]'}`}>الكل {services.length}</button>
        {categories.map((c) => (
          <button key={c.id} type="button" onClick={() => setCat(c.id)} className={`shrink-0 whitespace-nowrap rounded-full border px-3 py-1.5 text-[11.5px] font-bold transition ${cat === c.id ? 'border-[#059669] bg-[#059669] text-white' : 'border-[#DCEBE2] bg-white text-[#334155] hover:border-[#A7F3D0] hover:text-[#047857]'}`}>{c.name} {services.filter((s) => s.category === c.id).length}</button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className={`${card} px-4 py-12 text-center`}>
          <h3 className="text-[15px] font-extrabold">ما في خدمات هون بعد</h3>
          <p className="mt-1 text-[12.5px] text-[#5F6F7E]">{readOnly ? 'صاحب المحل لسا ما ضاف خدمات.' : 'ضيف خدمة وبتطلع بالحجز وبملف الزبون.'}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((item) => {
            const linked = users.find((s) => s.id === item.specialistId);
            const specialist = item.specialistName || linked?.name || '';
            const facts = [
              ['القسم', categoryName(item.category)],
              ['المدة', durationLabel(item.duration)],
              ['السعر', item.price !== undefined && item.price !== null && String(item.price).trim() !== '' ? `₪${Number(item.price).toLocaleString('en-US')}` : 'السعر بالعيادة'],
              ['مين بيعملها', specialist || (item.specialistId ? 'معه مختص' : 'لسا ما تعيّن')],
            ];
            return (
              <article key={item.id} className={`${card} flex min-w-0 flex-col p-4`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#ECFDF5] text-[14px] font-extrabold text-[#047857]">{(item.title || 'خ').trim().charAt(0) || 'خ'}</span>
                    <div className="min-w-0">
                      <h3 className="truncate text-[15px] font-extrabold">{item.title || 'خدمة بدون اسم'}</h3>
                      <p className="mt-0.5 line-clamp-2 text-[11.5px] leading-relaxed text-[#5F6F7E]">{item.description || 'ما في وصف'}</p>
                    </div>
                  </div>
                  {!readOnly && (
                  <div className="flex shrink-0 gap-1.5">
                    <button type="button" onClick={() => openEditService(item)} className="grid h-8 w-8 place-items-center rounded-full border border-[#DCEBE2] bg-[#F2FAF6] text-[#047857] transition hover:border-[#A7F3D0]" aria-label="عدّل الخدمة"><FaPen className="text-[11px]" /></button>
                    <button type="button" onClick={() => handleDelete(item.id)} className="grid h-8 w-8 place-items-center rounded-full border border-[#F7D3D3] bg-[#FEF2F2] text-[#DC2626]" aria-label="احذف الخدمة"><FaTrash className="text-[11px]" /></button>
                  </div>
                  )}
                </div>
                {item.imageUrl && <img src={item.imageUrl} alt={item.title || ''} className="mt-3 h-28 w-full rounded-2xl border border-[#DCEBE2] object-cover" />}
                <dl className="mt-3 grid grid-cols-2 gap-1.5">
                  {facts.map(([label, value]) => (
                    <div key={label} className="min-w-0 rounded-2xl bg-[#F2FAF6] px-3 py-2">
                      <dt className="text-[10.5px] font-bold text-[#5F6F7E]">{label}</dt>
                      <dd className={`mt-0.5 truncate text-[12.5px] font-extrabold ${value === 'ما انكتبت' || value === 'لسا ما تعيّن' ? 'text-[#B45309]' : 'text-[#0F172A]'}`}>{value}</dd>
                    </div>
                  ))}
                </dl>
              </article>
            );
          })}
        </div>
      )}

      {showModal && !readOnly && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <div className="flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-[#DCEBE2] bg-white shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)]" dir="rtl">
            <div className="flex shrink-0 items-center justify-between border-b border-[#DCEBE2] px-5 py-4">
              <h3 className="text-[16px] font-extrabold">{editingId ? 'تعديل خدمة' : 'خدمة جديدة'}</h3>
              <button type="button" onClick={() => setShowModal(false)} className="grid h-8 w-8 place-items-center rounded-full border border-[#DCEBE2] bg-[#F2FAF6] text-[#5F6F7E]" aria-label="سكّر"><FaTimes className="text-[11px]" /></button>
            </div>

            <form onSubmit={handleSave} className="p-5 space-y-4 overflow-y-auto">
              <div>
                <label className="mb-1.5 block text-[12.5px] font-extrabold text-[#0F172A]">اسم الخدمة</label>
                <input type="text" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required className={field} />
              </div>
              <div>
                <label className="mb-1.5 block text-[12.5px] font-extrabold text-[#0F172A]">قسم الخدمة</label>
                <input type="text" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} list="service-sections" placeholder="اكتب القسم بنفسك، مثال: أسنان" required className={field} />
                <datalist id="service-sections">
                  {categories.map((c) => <option key={c.id} value={c.name} />)}
                </datalist>
                <p className="mt-1 text-[11px] text-[#5F6F7E]">اكتب قسم جديد أو اختار من أقسامك الموجودة.</p>
              </div>
              <div>
                <label className="mb-1.5 block text-[12.5px] font-extrabold text-[#0F172A]">مدة الجلسة</label>
                <input type="text" value={form.duration} onChange={(e) => setForm({ ...form, duration: e.target.value })} placeholder="مثال: 45 دقيقة" className={field} />
              </div>
              <div>
                <label className="mb-1.5 block text-[12.5px] font-extrabold text-[#0F172A]">السعر (₪)</label>
                <input type="number" min="0" step="1" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} placeholder="مثال: 500" className={field} dir="ltr" />
                <p className="mt-1 text-[11px] text-[#5F6F7E]">خليه فاضي إذا السعر بينقال بالعيادة.</p>
              </div>
              <div>
                <label className="mb-1.5 block text-[12.5px] font-extrabold text-[#0F172A]">مين بيعملها</label>
                <select value={form.specialistId} onChange={(e) => setForm({ ...form, specialistId: e.target.value })} className={field}>
                  <option value="">لسا ما تعيّن</option>
                  {[...staff, ...users.filter((u) => u.id === form.specialistId && !staff.some((s) => s.id === u.id))].map((s) => (
                    <option key={s.id} value={s.id}>{specialistLabel(s)}{sectionLabel(s.category) ? ` · ${sectionLabel(s.category)}` : ''}</option>
                  ))}
                </select>
                <p className="mt-1 text-[11px] text-[#5F6F7E]">الحجز بيروح على دوامه.</p>
              </div>
              <div>
                <label className="mb-1.5 block text-[12.5px] font-extrabold text-[#0F172A]">وصف الخدمة</label>
                <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} className={`${field} resize-none`} placeholder="شو بيصير بالجلسة" />
              </div>
              <div>
                <div className="flex justify-between items-center mb-1">
                  <label className="block text-sm font-medium text-[#111827]">أسئلة الزباين</label>
                  <button type="button" onClick={() => setForm({ ...form, faqs: [...(form.faqs || []), { q: '', a: '' }] })} className="text-xs text-emerald-700 font-bold">+ سؤال</button>
                </div>
                <div className="space-y-2">
                  {(form.faqs || []).map((faq, idx) => (
                    <div key={idx} className="space-y-1.5 rounded-2xl border border-[#DCEBE2] bg-[#F2FAF6] p-2">
                      <input
                        value={faq.q}
                        onChange={(e) => {
                          const faqs = [...form.faqs];
                          faqs[idx] = { ...faqs[idx], q: e.target.value };
                          setForm({ ...form, faqs });
                        }}
                        placeholder="السؤال"
                        className="w-full rounded-2xl border border-[#DCEBE2] bg-white px-3 py-2 text-[13px] outline-none transition focus:border-[#059669]"
                      />
                      <textarea
                        value={faq.a}
                        onChange={(e) => {
                          const faqs = [...form.faqs];
                          faqs[idx] = { ...faqs[idx], a: e.target.value };
                          setForm({ ...form, faqs });
                        }}
                        placeholder="الإجابة"
                        rows={2}
                        className="w-full resize-none rounded-2xl border border-[#DCEBE2] bg-white px-3 py-2 text-[13px] outline-none transition focus:border-[#059669]"
                      />
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-[12.5px] font-extrabold text-[#0F172A]">رابط الصورة</label>
                <input type="url" value={form.imageUrl} onChange={(e) => setForm({ ...form, imageUrl: e.target.value })} placeholder="https://..." className={field} dir="ltr" />
              </div>
              <button type="submit" className="w-full rounded-full bg-[#059669] py-2.5 text-[13px] font-bold text-white shadow-[0_10px_20px_-12px_rgba(5,150,105,0.8)] transition hover:bg-[#047857]">احفظ الخدمة</button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Services;
