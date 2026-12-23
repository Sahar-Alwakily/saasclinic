import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { onValue, push, ref, remove, set, update } from 'firebase/database';
import { database } from '../APIFirebase/firebase';
import { useClinic } from '../context/ClinicContext';
import { toast, ToastContainer } from 'react-toastify';
import { FaPen, FaTrash, FaTimes } from 'react-icons/fa';

const emptyProduct = { title: '', category: 'beauty', price: '', imageUrl: '' };
const field = 'w-full rounded-2xl border border-[#DCEBE2] bg-[#F2FAF6] px-4 py-2.5 text-[13px] outline-none transition focus:border-[#059669]';
const primary = 'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#059669] px-3 py-2 text-[11px] font-bold text-white shadow-[0_10px_20px_-12px_rgba(5,150,105,0.8)] transition hover:bg-[#047857] sm:px-4 sm:text-[12.5px]';
const card = 'rounded-3xl border border-[#DCEBE2] bg-white shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)]';

const STATUS = {
  pending: { label: 'ناطرة تأكيد', box: 'border-[#F6E4C4] bg-[#FFFBEB] text-[#B45309]', accent: '#B45309' },
  confirmed: { label: 'أكدتيها', box: 'border-[#C9EEE0] bg-[#ECFDF5] text-[#047857]', accent: '#059669' },
  delivered: { label: 'وصلتها', box: 'border-[#C9EEE0] bg-[#ECFDF5] text-[#047857]', accent: '#059669' },
  cancelled: { label: 'انلغت', box: 'border-[#F7D3D3] bg-[#FEF2F2] text-[#DC2626]', accent: '#DC2626' },
};

function money(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  return `${n.toLocaleString('ar')} شيكل`;
}

const Products = ({ initialTab } = {}) => {
  const { clinicPath, clinicInfo, isAdmin } = useClinic();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = initialTab === 'orders' || searchParams.get('tab') === 'orders' ? 'orders' : 'catalog';
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState(emptyProduct);
  const [editingId, setEditingId] = useState(null);

  useEffect(() => {
    if (!clinicPath) {
      setLoading(false);
      return undefined;
    }
    const u1 = onValue(ref(database, clinicPath('products')), (s) => {
      setProducts(s.val() ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v })) : []);
    });
    const u2 = onValue(ref(database, clinicPath('orders')), (s) => {
      const list = s.val()
        ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v })).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
        : [];
      setOrders(list);
      setLoading(false);
    });
    return () => { u1(); u2(); };
  }, [clinicPath]);

  const goTab = (id) => {
    if (initialTab === 'orders') {
      navigate(id === 'catalog' ? '/products' : '/orders');
      return;
    }
    setSearchParams(id === 'catalog' ? {} : { tab: 'orders' });
  };
  const showProducts = clinicInfo?.showProducts !== false;

  const statusOf = (o) => (STATUS[o.status] ? o.status : 'pending');

  const stats = useMemo(() => ({
    pending: orders.filter((o) => (STATUS[o.status] ? o.status : 'pending') === 'pending').length,
    confirmed: orders.filter((o) => o.status === 'confirmed').length,
    delivered: orders.filter((o) => o.status === 'delivered').length,
  }), [orders]);

  const openProduct = (item) => {
    setEditingId(item?.id || null);
    setForm(item ? {
      title: item.title || item.name || '',
      category: item.category || 'beauty',
      price: item.price ?? '',
      imageUrl: item.imageUrl || '',
    } : emptyProduct);
    setModal(true);
  };

  const saveProduct = async (e) => {
    e.preventDefault();
    if (!isAdmin || !clinicPath) return toast.error('بس صاحبة العيادة بتعدل هون');
    if (!form.title.trim()) return toast.error('اكتبي اسم المنتج');
    if (form.price === '' || Number.isNaN(Number(form.price))) return toast.error('اكتبي السعر');
    const payload = {
      title: form.title.trim(),
      category: form.category,
      price: Number(form.price),
      imageUrl: form.imageUrl.trim(),
    };
    try {
      if (editingId) {
        await update(ref(database, clinicPath(`products/${editingId}`)), { ...payload, updatedAt: Date.now() });
      } else {
        const row = push(ref(database, clinicPath('products')));
        await set(row, { ...payload, createdAt: Date.now() });
      }
      toast.success(editingId ? 'تسجل المنتج' : 'انضاف المنتج');
      setModal(false);
      setEditingId(null);
      setForm(emptyProduct);
    } catch {
      toast.error('ما انحفظ، جربي مرة ثانية');
    }
  };

  const deleteProduct = async (id) => {
    if (!isAdmin || !window.confirm('احذفي هالمنتج؟')) return;
    try {
      await remove(ref(database, clinicPath(`products/${id}`)));
      toast.success('انحذف');
    } catch {
      toast.error('ما انحذف، جربي مرة ثانية');
    }
  };

  const patchInfo = async (partial) => {
    if (!isAdmin || !clinicPath) return toast.error('بس صاحبة العيادة بتعدل هون');
    setSaving(true);
    try {
      await update(ref(database, clinicPath('info')), partial);
      toast.success('تسجل');
    } catch {
      toast.error('ما انحفظ، جربي مرة ثانية');
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateStatus = async (orderId, newStatus) => {
    try {
      const deliveryStatus = newStatus === 'delivered' ? 'delivered' : newStatus === 'cancelled' ? 'cancelled' : newStatus === 'confirmed' ? 'confirmed' : 'pending';
      const extra = { status: newStatus, deliveryStatus, updatedAt: Date.now() };
      await update(ref(database, clinicPath(`orders/${orderId}`)), extra);
      await update(ref(database, `platform/productOrders/${orderId}`), extra);
      toast.success('تسجلت حالة الطلبية');
    } catch {
      toast.error('ما زبطت، جربي مرة ثانية');
    }
  };

  const markPaid = async (orderId) => {
    try {
      const extra = { paymentStatus: 'paid', paidAt: Date.now(), updatedAt: Date.now() };
      await update(ref(database, clinicPath(`orders/${orderId}`)), extra);
      await update(ref(database, `platform/productOrders/${orderId}`), extra);
      toast.success('تسجل إنها دفعت');
    } catch {
      toast.error('ما زبطت، جربي مرة ثانية');
    }
  };

  const kpis = [
    { label: 'المنتجات', shortLabel: 'المنتجات', value: String(products.length), note: 'كل منتجاتك', accent: '#059669' },
    { label: 'ناطرة تأكيد', shortLabel: 'ناطرة', value: String(stats.pending), note: 'طلبيات بدها تأكيد', accent: '#B45309' },
    { label: 'أكدتيها', shortLabel: 'أكدتي', value: String(stats.confirmed), note: 'ناطرة توصل', accent: '#047857' },
    { label: 'وصلتها', shortLabel: 'وصلت', value: String(stats.delivered), note: 'خلصت ووصلت', accent: '#059669' },
  ];

  if (loading) {
    return <div className="flex h-64 items-center justify-center"><div className="h-10 w-10 animate-spin rounded-full border-2 border-[#E4EAEE] border-t-[#059669]" /></div>;
  }

  return (
    <div className="mx-auto min-w-0 max-w-[1360px] space-y-3 text-[#0F172A] sm:space-y-4" dir="rtl">
      <ToastContainer position="top-left" rtl />

      <header className="flex flex-nowrap items-center gap-2">
        <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-3 py-2 text-[11px] font-bold text-[#047857] sm:px-3.5 sm:text-[12.5px]">{tab === 'catalog' ? 'كل المنتجات' : 'كل الطلبيات'}</span>
        {tab === 'catalog' && isAdmin && (
          <button type="button" onClick={() => openProduct()} className={`${primary} ms-auto`}>+ منتج جديد</button>
        )}
      </header>

      <div className="flex gap-1 rounded-full border border-[#DCEBE2] bg-white p-1">
        <button type="button" onClick={() => goTab('catalog')} className={`flex-1 whitespace-nowrap rounded-full px-3 py-2 text-[11.5px] font-bold transition ${tab === 'catalog' ? 'bg-[#059669] text-white' : 'text-[#334155] hover:text-[#047857]'}`}>كل المنتجات {products.length}</button>
        <button type="button" onClick={() => goTab('orders')} className={`flex-1 whitespace-nowrap rounded-full px-3 py-2 text-[11.5px] font-bold transition ${tab === 'orders' ? 'bg-[#059669] text-white' : 'text-[#334155] hover:text-[#047857]'}`}>الطلبيات {orders.length}</button>
      </div>

      <section aria-label="أرقام المنتجات والطلبيات" className="grid grid-cols-4 gap-2 sm:gap-3">
        {kpis.map((k) => (
          <div key={k.label} className="min-w-0 rounded-2xl border border-[#DCEBE2] bg-white p-2.5 shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)] sm:rounded-3xl sm:p-4">
            <p className="flex items-center gap-1 whitespace-nowrap text-[10px] font-bold text-[#4B5D6E] sm:gap-1.5 sm:truncate sm:text-[12px]"><span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: k.accent }} /><span className="sm:hidden">{k.shortLabel}</span><span className="hidden sm:inline">{k.label}</span></p>
            <p className="mt-1.5 text-[20px] font-extrabold leading-none tabular-nums sm:mt-2.5 sm:text-[30px]" style={{ color: k.accent }}>{k.value}</p>
            <p className="mt-1.5 hidden truncate text-[11px] text-[#5F6F7E] sm:block">{k.note}</p>
          </div>
        ))}
      </section>

      {tab === 'catalog' && (
        <>
          <div className={`${card} flex items-center justify-between gap-4 px-4 py-3`}>
            <div>
              <p className="text-[13px] font-extrabold">بينوا المنتجات بالموقع</p>
              <p className="mt-1 text-[12px] text-[#5F6F7E]">{showProducts ? 'ظاهرين بصفحة الحجز' : 'مخفيين، والمنتجات والطلبيات محفوظة'}</p>
              <Link to="/website" className="mt-1 inline-block text-[12px] font-bold text-[#047857]">إعدادات الموقع</Link>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={showProducts}
              disabled={saving || !isAdmin}
              onClick={() => patchInfo({ showProducts: !showProducts })}
              className={`h-7 w-12 shrink-0 rounded-full transition ${showProducts ? 'bg-[#059669]' : 'bg-[#DCEBE2]'}`}
            >
              <span className={`mt-0.5 block h-6 w-6 rounded-full bg-white shadow transition ${showProducts ? 'mr-0.5' : 'mr-5'}`} />
            </button>
          </div>

          {products.length === 0 ? (
            <div className={`${card} px-4 py-12 text-center`}>
              <h3 className="text-[15px] font-extrabold">ما في منتجات بعد</h3>
              <p className="mt-1 text-[12.5px] text-[#5F6F7E]">ضيفي منتج عناية وبيبين بموقعك.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
              {products.map((p) => (
                <article key={p.id} className={`${card} min-w-0 p-4`}>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#ECFDF5] text-[14px] font-extrabold text-[#047857]">{(p.title || p.name || 'م').trim().charAt(0) || 'م'}</span>
                      <h3 className="truncate text-[15px] font-extrabold">{p.title || p.name || 'منتج بدون اسم'}</h3>
                    </div>
                    {isAdmin && (
                      <div className="flex shrink-0 gap-1.5">
                        <button type="button" onClick={() => openProduct(p)} className="grid h-8 w-8 place-items-center rounded-full border border-[#DCEBE2] bg-[#F2FAF6] text-[#047857] transition hover:border-[#A7F3D0]" aria-label="عدلي المنتج"><FaPen className="text-[11px]" /></button>
                        <button type="button" onClick={() => deleteProduct(p.id)} className="grid h-8 w-8 place-items-center rounded-full border border-[#F7D3D3] bg-[#FEF2F2] text-[#DC2626]" aria-label="احذفي المنتج"><FaTrash className="text-[11px]" /></button>
                      </div>
                    )}
                  </div>
                  {p.imageUrl && <img src={p.imageUrl} alt={p.title || p.name || ''} className="mt-3 h-28 w-full rounded-2xl border border-[#DCEBE2] object-cover" />}
                  <dl className="mt-3">
                    <div className="flex items-center justify-between gap-3 rounded-2xl bg-[#F2FAF6] px-3 py-2 text-[12.5px]">
                      <dt className="text-[10.5px] font-bold text-[#5F6F7E]">السعر</dt>
                      <dd className={`font-extrabold ${p.price === '' || p.price == null ? 'text-[#B45309]' : 'text-[#0F172A]'}`}>{p.price === '' || p.price == null ? 'ما انكتب' : money(p.price)}</dd>
                    </div>
                  </dl>
                </article>
              ))}
            </div>
          )}
        </>
      )}

      {tab === 'orders' && (
        orders.length === 0 ? (
          <div className={`${card} px-4 py-12 text-center`}>
            <h3 className="text-[15px] font-extrabold">ما في طلبيات بعد</h3>
            <p className="mt-1 text-[12.5px] text-[#5F6F7E]">أول ما زبونة تطلب من موقعك، طلبيتها بتبين هون.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {orders.map((order) => {
              const status = statusOf(order);
              const st = STATUS[status] || STATUS.pending;
              const info = order.customerInfo || {};
              const items = Array.isArray(order.items) ? order.items : [];
              const paid = order.paymentStatus === 'paid';
              return (
                <article key={order.id} className={`${card} relative overflow-hidden px-4 py-3`}>
                  <span className="absolute inset-y-0 start-0 w-[3px]" style={{ background: st.accent }} />
                  <div className="flex flex-wrap items-start justify-between gap-3 ps-1.5">
                    <div>
                      <h3 className="text-[15px] font-extrabold">{info.name || 'زبونة'}</h3>
                      <p className="mt-1 text-[12px] text-[#5F6F7E]">
                        <span className="text-[#5F6F7E]">تلفونها </span><span dir="ltr">{info.phone || '—'}</span>
                        <span className="mx-1.5 text-[#DCEBE2]">·</span>
                        <span className="text-[#5F6F7E]">عنوانها </span>{info.address || '—'}
                      </p>
                    </div>
                    <div className="text-end">
                      <p className="text-[11px] text-[#5F6F7E]">{order.createdAt ? new Date(order.createdAt).toLocaleString('ar') : ''}</p>
                      <div className="mt-1 flex flex-wrap justify-end gap-1.5">
                        <span className={`rounded-full border px-2.5 py-1 text-[11px] font-bold ${st.box}`}>{st.label}</span>
                        <span className={`rounded-full border px-2.5 py-1 text-[11px] font-bold ${paid ? 'border-[#C9EEE0] bg-[#ECFDF5] text-[#047857]' : 'border-[#DCEBE2] bg-[#F2FAF6] text-[#5F6F7E]'}`}>{paid ? 'دفعت' : 'لسا ما دفعت'}</span>
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 space-y-1.5 rounded-2xl bg-[#F2FAF6] px-3 py-2.5">
                    {items.length === 0 && <p className="text-[12.5px] text-[#5F6F7E]">ما في منتجات بالطلبية</p>}
                    {items.map((item, idx) => (
                      <div key={idx} className="flex items-center justify-between gap-3 text-[12.5px]">
                        <span>{item.title || 'منتج'} <span className="text-[#5F6F7E]">×{item.qty || 0}</span></span>
                        <span className="font-bold tabular-nums">{money((Number(item.price) || 0) * (Number(item.qty) || 0))}</span>
                      </div>
                    ))}
                    <div className="flex items-center justify-between gap-3 border-t border-[#DCEBE2] pt-2 text-[13px]">
                      <span className="font-bold text-[#5F6F7E]">كلها</span>
                      <span className="font-extrabold tabular-nums">{money(order.total)}</span>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2 ps-1.5">
                    {status === 'pending' && (
                      <button type="button" onClick={() => handleUpdateStatus(order.id, 'confirmed')} className={primary}>أكدي الطلبية</button>
                    )}
                    {status === 'confirmed' && (
                      <button type="button" onClick={() => handleUpdateStatus(order.id, 'delivered')} className={primary}>وصلتها</button>
                    )}
                    {status !== 'cancelled' && status !== 'delivered' && (
                      <button type="button" onClick={() => handleUpdateStatus(order.id, 'cancelled')} className="rounded-full border border-[#F7D3D3] bg-[#FEF2F2] px-3 py-2 text-[11px] font-bold text-[#DC2626] sm:text-[12.5px]">الغيها</button>
                    )}
                    {!paid && status !== 'cancelled' && (
                      <button type="button" onClick={() => markPaid(order.id)} className="rounded-full border border-[#DCEBE2] bg-white px-3 py-2 text-[11px] font-bold text-[#334155] transition hover:border-[#A7F3D0] hover:text-[#047857] sm:text-[12.5px]">دفعت</button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )
      )}

      {modal && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={saveProduct} className="w-full max-w-lg overflow-hidden rounded-3xl border border-[#DCEBE2] bg-white" dir="rtl">
            <div className="flex items-center justify-between border-b border-[#DCEBE2] px-5 py-4">
              <h3 className="text-[16px] font-extrabold">{editingId ? 'عدلي المنتج' : 'منتج جديد'}</h3>
              <button type="button" onClick={() => setModal(false)} className="grid h-8 w-8 place-items-center rounded-full border border-[#DCEBE2] text-[#5F6F7E]" aria-label="سكّري"><FaTimes className="text-[11px]" /></button>
            </div>
            <div className="space-y-3 p-5">
              <input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={field} placeholder="اسم المنتج" />
              <input required type="number" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} className={field} placeholder="السعر بالشيكل" dir="ltr" />
              <input type="url" value={form.imageUrl} onChange={(e) => setForm({ ...form, imageUrl: e.target.value })} className={field} placeholder="رابط الصورة (إذا عندك)" dir="ltr" />
              <button type="submit" className={`${primary} w-full justify-center`}>احفظي المنتج</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default Products;
