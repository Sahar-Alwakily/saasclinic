import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../APIFirebase/firebase';
import { PROVIDER_TYPES } from '../config/providerTypes';

export default function PublicProvider() {
  const { clinicId } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    httpsCallable(functions, 'getPublicProvider')({ clinicId })
      .then((r) => setData(r.data))
      .catch(() => setError('المحل غير موجود أو ما وصلنا للسيرفر'));
  }, [clinicId]);
  if (error) return <main dir="rtl" className="min-h-screen bg-[#F2FAF6] p-6 text-center"><p>{error}</p><Link to="/" className="font-bold text-[#047857]">ارجع للرئيسية</Link></main>;
  if (!data) return <main dir="rtl" className="min-h-screen bg-[#F2FAF6] p-6 text-center">جاري التحميل…</main>;
  const { provider: p, services, offers, stories } = data;
  return (
    <main dir="rtl" className="min-h-screen bg-[#F2FAF6] p-4 text-[#0F172A]">
      <div className="mx-auto max-w-3xl space-y-4">
        <Link to="/" className="font-bold text-[#047857]">← كل المحلات</Link>
        <header className="rounded-3xl bg-white p-5 shadow-sm">
          <h1 className="text-2xl font-extrabold">{p.name}</h1>
          <p className="text-[#64748B]">{PROVIDER_TYPES.find((t) => t.id === p.providerType)?.name}{p.address ? ` · ${p.address}` : ''}</p>
          <Link to={`/book/${p.id}`} className="mt-4 block rounded-2xl bg-[#059669] py-3 text-center font-extrabold text-white">احجز موعد</Link>
        </header>
        {stories.length > 0 && (
          <section className="flex gap-3 overflow-x-auto">
            {stories.map((s) => (
              <div key={s.id} className="w-36 shrink-0 overflow-hidden rounded-3xl bg-white shadow-sm">
                {s.image && <img src={s.image} alt="" className="h-44 w-full object-cover" />}
                {s.text && <p className="p-3 text-sm font-bold">{s.text}</p>}
              </div>
            ))}
          </section>
        )}
        {offers.length > 0 && (
          <section className="rounded-3xl bg-white p-5 shadow-sm"><h2 className="mb-3 font-extrabold">العروض</h2>
            {offers.map((o) => <div key={o.id}>{o.image && <img src={o.image} alt="" className="mb-2 h-44 w-full rounded-2xl object-cover" />}<p className="mb-2 rounded-2xl bg-[#ECFDF5] px-3 py-2 font-bold text-[#047857]">🎁 {o.title}{o.value ? ` · ${o.value}${o.discountType === 'percent' ? '%' : ' شيكل'}` : ''}</p></div>)}
          </section>
        )}
        <section className="rounded-3xl bg-white p-5 shadow-sm"><h2 className="mb-3 font-extrabold">الخدمات</h2>
          {!services.length && <p className="text-[#64748B]">ما في خدمات معروضة بعد</p>}
          {services.map((s) => (
            <Link key={s.id} to={`/book/${p.id}/service/${s.id}`} className="mb-2 flex items-center justify-between rounded-2xl border border-[#E7F5EE] px-4 py-3">
              <span><b>{s.name}</b>{s.section && <small className="block text-[#64748B]">{s.section}</small>}</span>
              {s.price != null && <b className="text-[#047857]">{s.price} شيكل</b>}
            </Link>
          ))}
        </section>
      </div>
    </main>
  );
}
