import React, { useEffect, useState } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { onValue, push, ref, remove, set, update } from 'firebase/database';
import { database } from '../APIFirebase/firebase';
import { useClinic } from '../context/ClinicContext';
import { siteStatus } from '../utils/clinicInsights';
import { SITE_POLICIES, policyText } from '../utils/sitePolicies';
import { toast, ToastContainer } from 'react-toastify';
import { FaPen, FaTimes, FaTrash, FaCopy } from 'react-icons/fa';

const field = 'w-full rounded-2xl border border-[#DCEBE2] bg-[#F2FAF6] px-4 py-2.5 text-[13px] outline-none transition focus:border-[#059669]';
const primary = 'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#059669] px-3 py-2 text-[11px] font-bold text-white shadow-[0_10px_20px_-12px_rgba(5,150,105,0.8)] transition hover:bg-[#047857] sm:px-4 sm:text-[12.5px]';
const ghost = 'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#DCEBE2] bg-white px-3 py-2 text-[11px] font-bold text-[#334155] transition hover:border-[#059669] hover:text-[#047857] sm:text-[12.5px]';
const card = 'rounded-3xl border border-[#DCEBE2] bg-white shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)]';
const emptyPost = { title: '', content: '', imageUrl: '' };
const THEME_LABEL = { beauty: 'تجميل', elegant: 'أنيق', minimal: 'بسيط' };

function durationLabel(value) {
  const text = String(value || '').trim();
  if (!text) return 'ما انكتبت';
  if (/دقيقة|ساعة/.test(text)) return text;
  if (/^\d+$/.test(text)) return `${text} دقيقة`;
  return text;
}

function PoliciesEditor({ clinicInfo, aptSettings, editing, form, saving, isAdmin, onEdit, onCancel, onChange, onSave }) {
  if (!editing) {
    return (
      <section className={`${card} p-4 sm:p-5`}>
        <div className="flex flex-nowrap items-start justify-between gap-2">
          <div>
            <h2 className="text-[15px] font-extrabold">قوانين الموقع</h2>
            <p className="mt-1 text-[12.5px] text-[#5F6F7E]">بتطلع للزبونة تحت بالموقع، وبتوافق عليها قبل ما تحجز.</p>
          </div>
          {isAdmin && (
            <button type="button" onClick={onEdit} className={ghost}>عدلي القوانين</button>
          )}
        </div>
        <dl className="mt-4 space-y-3">
          {SITE_POLICIES.map((item) => {
            const saved = String(clinicInfo?.[item.key] || '').trim();
            const shown = policyText(clinicInfo, aptSettings, item);
            return (
              <div key={item.id} className="rounded-2xl bg-[#F2FAF6] px-3.5 py-3">
                <dt className="text-[11px] font-bold text-[#5F6F7E]">{item.label}</dt>
                <dd className={`mt-1 whitespace-pre-wrap text-[13px] ${shown ? 'text-[#0F172A]' : 'font-bold text-[#B45309]'}`}>{shown || 'ما في كلام بعد'}</dd>
                {!saved && shown && (
                  <p className="mt-1 text-[11px] text-[#B45309]">هالكلام من قواعد المواعيد. احفظيه هون عشان يصير من الموقع.</p>
                )}
              </div>
            );
          })}
        </dl>
      </section>
    );
  }

  return (
    <section className={`${card} space-y-4 p-4 sm:p-5`}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-extrabold">تعديل القوانين</h2>
        <button type="button" onClick={onCancel} className="shrink-0 whitespace-nowrap rounded-full border border-[#F7D3D3] bg-[#FEF2F2] px-3 py-2 text-[11px] font-bold text-[#DC2626] sm:text-[12.5px]">إلغاء</button>
      </div>
      {SITE_POLICIES.map((item) => (
        <label key={item.id} className="block">
          <span className="mb-1 block text-[12.5px] font-bold text-[#334155]">{item.label}</span>
          <textarea
            rows={4}
            value={form[item.key] || ''}
            onChange={(e) => onChange(item.key, e.target.value)}
            className={`${field} resize-none`}
            placeholder={item.placeholder}
          />
        </label>
      ))}
      <button type="button" onClick={onSave} disabled={saving || !isAdmin} className={`${primary} w-full justify-center disabled:opacity-60`}>
        {saving ? 'عم ينحفظ...' : 'احفظي القوانين'}
      </button>
    </section>
  );
}

const Website = () => {
  const { clinicId, clinicInfo, clinicPath, isAdmin } = useClinic();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedTab = searchParams.get('tab');
  const tab = requestedTab === 'blog' || requestedTab === 'policies' ? requestedTab : 'info';
  const [services, setServices] = useState([]);
  const [blog, setBlog] = useState([]);
  const [products, setProducts] = useState([]);
  const [saving, setSaving] = useState(false);
  const [blogModal, setBlogModal] = useState(false);
  const [blogForm, setBlogForm] = useState(emptyPost);
  const [editingPost, setEditingPost] = useState(null);
  const [aptSettings, setAptSettings] = useState(null);
  const [editingPolicies, setEditingPolicies] = useState(false);
  const [policyForm, setPolicyForm] = useState({});

  useEffect(() => {
    if (!clinicPath) return undefined;
    const u1 = onValue(ref(database, clinicPath('services')), (s) => {
      setServices(s.val() ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v })) : []);
    });
    const u2 = onValue(ref(database, clinicPath('blog')), (s) => {
      setBlog(s.val() ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v })) : []);
    });
    const u3 = onValue(ref(database, clinicPath('products')), (s) => {
      setProducts(s.val() ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v })) : []);
    });
    const u4 = onValue(ref(database, clinicPath('appointmentSettings')), (s) => setAptSettings(s.val()));
    return () => { u1(); u2(); u3(); u4(); };
  }, [clinicPath]);

  const site = siteStatus({ clinicInfo, clinicId, services, blog });
  const showProducts = clinicInfo?.showProducts !== false;
  const showBlog = clinicInfo?.showBlog !== false;
  const goTab = (id) => setSearchParams(id === 'info' ? {} : { tab: id });

  const patchInfo = async (partial) => {
    if (!isAdmin || !clinicPath) {
      toast.error('التعديل لصاحبة العيادة بس');
      return false;
    }
    setSaving(true);
    try {
      await update(ref(database, clinicPath('info')), partial);
      toast.success('تسجل');
      return true;
    } catch {
      toast.error('ما انحفظ، جربي مرة ثانية');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const openPost = (item) => {
    setEditingPost(item?.id || null);
    setBlogForm(item ? {
      title: item.title || '',
      content: item.content || '',
      imageUrl: item.imageUrl || '',
    } : emptyPost);
    setBlogModal(true);
  };

  const savePost = async (e) => {
    e.preventDefault();
    if (!isAdmin || !clinicPath) return;
    if (!blogForm.title.trim() || !blogForm.content.trim()) return toast.error('اكتبي العنوان والكلام');
    const payload = {
      title: blogForm.title.trim(),
      content: blogForm.content.trim(),
      imageUrl: blogForm.imageUrl.trim(),
    };
    try {
      if (editingPost) {
        await update(ref(database, clinicPath(`blog/${editingPost}`)), { ...payload, updatedAt: Date.now() });
      } else {
        const row = push(ref(database, clinicPath('blog')));
        await set(row, { ...payload, createdAt: Date.now() });
      }
      toast.success(editingPost ? 'تسجل المقال' : 'نزل المقال');
      setBlogModal(false);
      setEditingPost(null);
      setBlogForm(emptyPost);
    } catch {
      toast.error('ما انحفظ، جربي مرة ثانية');
    }
  };

  const deletePost = async (id) => {
    if (!isAdmin || !window.confirm('تحذفي هالمقال؟')) return;
    try {
      await remove(ref(database, clinicPath(`blog/${id}`)));
      toast.success('انحذف');
    } catch {
      toast.error('ما انحذف، جربي مرة ثانية');
    }
  };

  const copyUrl = () => {
    if (!site.url) return;
    navigator.clipboard.writeText(site.url);
    toast.success('انسخ الرابط');
  };

  if (requestedTab === 'products') return <Navigate to="/products" replace />;

  const kpis = [
    { label: 'جاهز للنشر', shortLabel: 'جاهز', value: `${site.ready}/${site.total}`, note: site.published ? 'الموقع منشور' : 'لسا ناقصه شغلات', accent: site.published ? '#059669' : '#B45309' },
    { label: 'شكل الموقع', shortLabel: 'الشكل', value: THEME_LABEL[site.theme] || site.theme || 'ما انكتب', note: 'من إدارة المنصة', accent: '#047857' },
    { label: 'المنتجات', shortLabel: 'منتجات', value: String(products.length), note: showProducts ? 'طالعين بالموقع' : 'مخفيين عن الموقع', accent: '#059669' },
    { label: 'المقالات', shortLabel: 'مقالات', value: String(blog.length), note: showBlog ? 'طالعين بالموقع' : 'مخفيين عن الموقع', accent: '#047857' },
  ];

  return (
    <div className="mx-auto min-w-0 max-w-[1360px] space-y-3 text-[#0F172A] sm:space-y-4" dir="rtl">
      <ToastContainer position="top-left" rtl />

      <header className="flex flex-nowrap items-center gap-2">
        <span className="inline-flex min-w-0 items-center truncate whitespace-nowrap rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-3 py-2 text-[11px] font-bold text-[#047857] sm:px-3.5 sm:text-[12.5px]">{clinicInfo?.name || 'موقع العيادة'}</span>
        <div className="ms-auto flex shrink-0 flex-nowrap gap-1.5 sm:gap-2">
          {site.url && (
            <button type="button" onClick={copyUrl} className={ghost}><FaCopy className="text-[11px]" /> انسخي الرابط</button>
          )}
          <a href={site.url || `/book/${clinicId}`} target="_blank" rel="noreferrer" className={primary}>افتحي الموقع</a>
        </div>
      </header>

      <div className="flex gap-1 rounded-full border border-[#DCEBE2] bg-white p-1">
        <button type="button" onClick={() => goTab('info')} className={`flex-1 whitespace-nowrap rounded-full px-2 py-2 text-[11px] font-bold transition sm:text-[12.5px] ${tab === 'info' ? 'bg-[#059669] text-white' : 'text-[#334155] hover:text-[#047857]'}`}>معلومات الموقع</button>
        <button type="button" onClick={() => goTab('policies')} className={`flex-1 whitespace-nowrap rounded-full px-2 py-2 text-[11px] font-bold transition sm:text-[12.5px] ${tab === 'policies' ? 'bg-[#059669] text-white' : 'text-[#334155] hover:text-[#047857]'}`}>القوانين</button>
        <button type="button" onClick={() => goTab('blog')} className={`flex-1 whitespace-nowrap rounded-full px-2 py-2 text-[11px] font-bold transition sm:text-[12.5px] ${tab === 'blog' ? 'bg-[#059669] text-white' : 'text-[#334155] hover:text-[#047857]'}`}>المقالات {blog.length}</button>
      </div>

      <section aria-label="أرقام الموقع" className="grid grid-cols-4 gap-2 sm:gap-3">
        {kpis.map((k) => (
          <div key={k.label} className="min-w-0 rounded-2xl border border-[#DCEBE2] bg-white p-2.5 shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)] sm:rounded-3xl sm:p-4">
            <p className="flex items-center gap-1 whitespace-nowrap text-[10px] font-bold text-[#4B5D6E] sm:gap-1.5 sm:text-[12px]"><span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: k.accent }} /><span className="sm:hidden">{k.shortLabel}</span><span className="hidden sm:inline">{k.label}</span></p>
            <p className="mt-1.5 truncate text-[17px] font-extrabold leading-none sm:mt-2.5 sm:text-[26px]" style={{ color: k.accent }}>{k.value}</p>
            <p className="mt-1.5 hidden truncate text-[11px] text-[#5F6F7E] sm:block">{k.note}</p>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 items-start gap-3 sm:gap-4 lg:grid-cols-12">
      <div className="space-y-4 lg:col-span-7">

      {tab === 'info' && (
        <>
          <section className={`${card} p-4 sm:p-5`}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-[15px] font-extrabold">{clinicInfo?.name || 'اسم العيادة'}</h2>
                <p className="mt-1 break-all text-[12px] text-[#64748B]" dir="ltr">{site.url || 'ما في رابط بعد'}</p>
              </div>
              <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
                <span className="rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-2.5 py-1 text-[#047857]" dir="ltr">واتساب {clinicInfo?.whatsapp || '—'}</span>
                {clinicInfo?.phone && clinicInfo.phone !== clinicInfo.whatsapp && (
                  <span className="rounded-full border border-[#DCEBE2] bg-[#F2FAF6] px-2.5 py-1 text-[#334155]" dir="ltr">تلفون {clinicInfo.phone}</span>
                )}
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              {site.checks.map((c) => (
                <div key={c.id} className="flex min-w-0 items-center justify-between gap-2 rounded-2xl bg-[#F2FAF6] px-3 py-2.5">
                  <span className="min-w-0 truncate text-[12px] font-bold sm:text-[12.5px]">{c.label}</span>
                  <span className={`rounded-full border px-2 py-0.5 text-[10.5px] font-bold ${c.ok ? 'border-[#C9EEE0] bg-white text-[#047857]' : 'border-[#F6E4C4] bg-[#FFFBEB] text-[#B45309]'}`}>{c.ok ? 'جاهز' : 'ناقص'}</span>
                </div>
              ))}
            </div>
          </section>

          <div className="grid grid-cols-2 gap-2 sm:gap-3">
            <Link to="/products" className={`${card} min-w-0 p-3.5 transition hover:border-[#059669] sm:p-4`}>
              <p className="text-[13px] font-extrabold">المنتجات والطلبيات</p>
              <p className="mt-1 hidden text-[12px] text-[#5F6F7E] sm:block">منتجاتك وطلبيات الزبونات.</p>
              <p className="mt-3 text-[12px]"><span className="text-[#5F6F7E]">العدد </span><span className="font-bold">{products.length} منتج</span></p>
            </Link>
            <Link to="/services" className={`${card} min-w-0 p-3.5 transition hover:border-[#059669] sm:p-4`}>
              <p className="text-[13px] font-extrabold">خدمات الموقع</p>
              <p className="mt-1 hidden text-[12px] text-[#5F6F7E] sm:block">خدماتك اللي بتطلع للزبونات.</p>
              <p className="mt-3 text-[12px]"><span className="text-[#5F6F7E]">العدد </span><span className="font-bold">{services.length} خدمة</span></p>
            </Link>
          </div>

          <section className={`${card} p-4 sm:p-5`}>
            <div className="mb-3 flex flex-nowrap items-center justify-between gap-2">
              <h2 className="text-[15px] font-extrabold">خدماتك بالموقع</h2>
              <Link to="/services" className="shrink-0 whitespace-nowrap text-[12px] font-bold text-[#047857]">عدلي الخدمات</Link>
            </div>
            {site.services.length === 0 ? (
              <p className="py-6 text-center text-[13px] text-[#5F6F7E]">ما في خدمات بعد.</p>
            ) : (
              <div className="space-y-2">
                {site.services.map((s) => (
                  <div key={s.id} className="flex items-center justify-between gap-3 rounded-2xl bg-[#F2FAF6] px-3.5 py-3">
                    <div className="min-w-0">
                      <p className="text-[13px] font-bold">{s.name}</p>
                      <p className="mt-1 text-[11.5px] text-[#64748B]">
                        <span className="text-[#5F6F7E]">الوصف </span>{s.hasDesc ? 'مكتوب' : 'ما انكتب'}
                        <span className="mx-1.5 text-[#DCEBE2]">·</span>
                        <span className="text-[#5F6F7E]">المدة </span>{durationLabel(s.duration)}
                      </p>
                    </div>
                    {clinicId && (
                      <a href={`/book/${clinicId}/service/${s.id}`} target="_blank" rel="noreferrer" className="shrink-0 whitespace-nowrap rounded-full border border-[#DCEBE2] bg-white px-3 py-1.5 text-[11px] font-bold text-[#047857] transition hover:border-[#059669] sm:text-[11.5px]">شوفيها بالموقع</a>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {tab === 'policies' && (
        <PoliciesEditor
          clinicInfo={clinicInfo}
          aptSettings={aptSettings}
          editing={editingPolicies}
          form={policyForm}
          saving={saving}
          isAdmin={isAdmin}
          onEdit={() => {
            const next = {};
            SITE_POLICIES.forEach((item) => { next[item.key] = policyText(clinicInfo, aptSettings, item); });
            setPolicyForm(next);
            setEditingPolicies(true);
          }}
          onCancel={() => setEditingPolicies(false)}
          onChange={(key, value) => setPolicyForm((prev) => ({ ...prev, [key]: value }))}
          onSave={async () => {
            const payload = {};
            SITE_POLICIES.forEach((item) => { payload[item.key] = String(policyForm[item.key] || '').trim(); });
            const ok = await patchInfo(payload);
            if (ok) setEditingPolicies(false);
          }}
        />
      )}

      {tab === 'blog' && (
        <div className="space-y-4">
          <div className={`${card} flex items-center justify-between gap-4 px-4 py-3`}>
            <div>
              <p className="text-[13px] font-extrabold">بينوا المقالات بالموقع</p>
              <p className="mt-1 text-[12px] text-[#5F6F7E]">{showBlog ? 'طالعين بصفحة الحجز' : 'مخفيين، والمقالات محفوظة'}</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={showBlog}
              disabled={saving || !isAdmin}
              onClick={() => patchInfo({ showBlog: !showBlog })}
              className={`h-7 w-12 shrink-0 rounded-full transition ${showBlog ? 'bg-[#059669]' : 'bg-[#DCEBE2]'}`}
            >
              <span className={`mt-0.5 block h-6 w-6 rounded-full bg-white shadow transition ${showBlog ? 'mr-0.5' : 'mr-5'}`} />
            </button>
          </div>

          <div className="flex flex-nowrap items-center justify-between gap-2">
            <h2 className="text-[15px] font-extrabold">المقالات</h2>
            {isAdmin && (
              <button type="button" onClick={() => openPost()} className={primary}>+ مقال جديد</button>
            )}
          </div>

          {blog.length === 0 ? (
            <div className={`${card} px-4 py-12 text-center`}>
              <h3 className="text-[15px] font-extrabold">ما في مقالات بعد</h3>
              <p className="mt-1 text-[12.5px] text-[#5F6F7E]">ضيفي مقال إذا بدك مقالات بموقعك. مو إجباري.</p>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {blog.map((p) => (
                <article key={p.id} className={`${card} min-w-0 p-4`}>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-[14px] font-extrabold">{p.title || 'مقال بدون عنوان'}</h3>
                    {isAdmin && (
                      <div className="flex shrink-0 gap-1.5">
                        <button type="button" onClick={() => openPost(p)} className="grid h-8 w-8 place-items-center rounded-full border border-[#DCEBE2] bg-white text-[#047857]" aria-label="تعديل المقال"><FaPen className="text-[11px]" /></button>
                        <button type="button" onClick={() => deletePost(p.id)} className="grid h-8 w-8 place-items-center rounded-full border border-[#F7D3D3] bg-[#FEF2F2] text-[#DC2626]" aria-label="حذف المقال"><FaTrash className="text-[11px]" /></button>
                      </div>
                    )}
                  </div>
                  {p.imageUrl && <img src={p.imageUrl} alt="" className="mt-3 h-28 w-full rounded-2xl object-cover" />}
                  <p className="mt-3 line-clamp-2 text-[12.5px] text-[#5F6F7E]">{p.content || 'ما في كلام'}</p>
                  <p className="mt-2 text-[11.5px] text-[#5F6F7E]"><span>نزل </span>{p.createdAt ? new Date(p.createdAt).toLocaleDateString('ar') : 'ما انكتب تاريخه'}</p>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
      </div>

      <div className="h-fit lg:sticky lg:top-6 lg:col-span-5">
        <h2 className="mb-3 text-[13px] font-extrabold">هيك موقعك هسا</h2>
        <div className={`${card} overflow-hidden`}>
          <div className="truncate border-b border-[#DCEBE2] bg-[#F2FAF6] px-4 py-2.5 text-center text-[11px] text-[#5F6F7E]" dir="ltr">
            {site.url || 'ما في رابط بعد'}
          </div>
          {clinicId && (
            <iframe src={`/book/${clinicId}`} title="هيك موقعك هسا" className="h-[min(70vh,560px)] w-full border-0 bg-[#F2FAF6]" />
          )}
        </div>
      </div>
      </div>

      {blogModal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={savePost} className="w-full max-w-lg overflow-hidden rounded-3xl border border-[#DCEBE2] bg-white" dir="rtl">
            <div className="flex items-center justify-between border-b border-[#DCEBE2] px-5 py-4">
              <h3 className="text-[16px] font-extrabold">{editingPost ? 'تعديل مقال' : 'مقال جديد'}</h3>
              <button type="button" onClick={() => setBlogModal(false)} className="grid h-8 w-8 place-items-center rounded-full border border-[#DCEBE2] text-[#5F6F7E]" aria-label="إغلاق"><FaTimes className="text-[11px]" /></button>
            </div>
            <div className="space-y-3 p-5">
              <input required value={blogForm.title} onChange={(e) => setBlogForm({ ...blogForm, title: e.target.value })} className={field} placeholder="عنوان المقال" />
              <input type="url" value={blogForm.imageUrl} onChange={(e) => setBlogForm({ ...blogForm, imageUrl: e.target.value })} className={field} placeholder="رابط الصورة (إذا بدك)" dir="ltr" />
              <textarea required rows={6} value={blogForm.content} onChange={(e) => setBlogForm({ ...blogForm, content: e.target.value })} className={`${field} resize-none`} placeholder="كلام المقال" />
              <button type="submit" className={`${primary} w-full justify-center`}>احفظي المقال</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default Website;
