import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../APIFirebase/firebase';
import { PROVIDER_TYPES } from '../config/providerTypes';

const typeName = (id) => PROVIDER_TYPES.find((t) => t.id === id)?.name || 'محل';
const distKm = (a, b) => {
  if (!a || b.lat == null || b.lng == null) return null;
  const r = (x) => (x * Math.PI) / 180;
  const d = 2 * 6371 * Math.asin(Math.sqrt(Math.sin(r(b.lat - a.lat) / 2) ** 2
    + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2));
  return d;
};

export default function Marketplace() {
  const [providers, setProviders] = useState(null);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [type, setType] = useState('all');
  const [pos, setPos] = useState(null);

  useEffect(() => {
    httpsCallable(functions, 'getPublicMarketplace')({})
      .then((r) => setProviders(r.data.providers || []))
      .catch(() => { setProviders([]); setError('ما وصلنا للسيرفر، جرّب كمان مرة بعد شوي'); });
  }, []);

  const list = useMemo(() => (providers || [])
    .filter((p) => (type === 'all' || p.providerType === type)
      && (!query.trim() || p.name.includes(query.trim()) || p.address.includes(query.trim())))
    .map((p) => ({ ...p, distance: distKm(pos, p) }))
    .sort((a, b) => (a.distance ?? 1e9) - (b.distance ?? 1e9)), [providers, type, query, pos]);

  const nearest = () => navigator.geolocation?.getCurrentPosition(
    (p) => setPos({ lat: p.coords.latitude, lng: p.coords.longitude }),
    () => setError('ما قدرنا نحدد موقعك، عادي كمّل بدونها'),
  );

  return (
    <main dir="rtl" className="min-h-screen bg-[#F2FAF6] p-4 text-[#0F172A]">
      <div className="mx-auto max-w-3xl space-y-4">
        <header className="rounded-3xl bg-[#059669] p-5 text-white">
          <h1 className="text-2xl font-extrabold">وَرَفَ</h1>
          <p className="text-sm opacity-90">محلات الصحة والجمال القريبة منك، واحجز بسهولة</p>
        </header>
        <div className="flex gap-2">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="دوّر على محل أو منطقة"
            className="min-w-0 flex-1 rounded-2xl border border-[#C9EEE0] bg-white px-4 py-3" />
          <button type="button" onClick={nearest} className="rounded-2xl bg-white px-4 font-bold text-[#047857] shadow-sm">📍 الأقرب</button>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {[{ id: 'all', name: 'الكل' }, ...PROVIDER_TYPES].map((t) => (
            <button key={t.id} type="button" onClick={() => setType(t.id)}
              className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-bold ${type === t.id ? 'bg-[#059669] text-white' : 'bg-white text-[#047857]'}`}>{t.name}</button>
          ))}
        </div>
        {error && <p className="rounded-2xl bg-[#FEF2F2] p-3 text-sm font-bold text-[#B91C1C]">{error}</p>}
        {providers === null && <p className="p-6 text-center">جاري التحميل…</p>}
        {providers !== null && !list.length && <p className="rounded-3xl bg-white p-6 text-center">ما في محلات هون بعد</p>}
        {list.map((p) => (
          <Link key={p.id} to={`/place/${p.id}`} className="block rounded-3xl border border-[#E7F5EE] bg-white p-4 shadow-sm">
            <div className="flex items-center gap-3">
              {p.logo ? <img src={p.logo} alt="" className="h-14 w-14 rounded-2xl object-cover" />
                : <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#ECFDF5] text-2xl">🌿</span>}
              <div className="min-w-0 flex-1">
                <h2 className="truncate font-extrabold">{p.name}</h2>
                <p className="text-sm text-[#64748B]">{typeName(p.providerType)}{p.address ? ` · ${p.address}` : ''}</p>
                {p.distance != null && <p className="text-sm font-bold text-[#047857]">📍 {p.distance < 1 ? `${Math.round(p.distance * 1000)} متر` : `${p.distance.toFixed(1)} كم`}</p>}
              </div>
              {p.stories?.length > 0 && <span className="rounded-full bg-[#ECFDF5] px-2 py-1 text-xs font-bold text-[#047857]">ستوري</span>}
            </div>
            {p.offers?.[0] && <p className="mt-3 rounded-2xl bg-[#ECFDF5] px-3 py-2 text-sm font-bold text-[#047857]">🎁 {p.offers[0].title}</p>}
          </Link>
        ))}
        <p className="text-center text-sm"><Link to="/register" className="font-bold text-[#047857]">عندك محل؟ افتح حساب لمحلك</Link></p>
      </div>
    </main>
  );
}
