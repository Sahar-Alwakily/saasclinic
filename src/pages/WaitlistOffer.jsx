import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../APIFirebase/firebase';

const WaitlistOffer = () => {
  const { clinicId, token } = useParams();
  const [offer, setOffer] = useState(null);
  const [clinic, setClinic] = useState(null);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!clinicId || !token) return;
    setLoading(true);
    try {
      const getOffer = httpsCallable(functions, 'getWaitlistOffer');
      const res = await getOffer({ clinicId, token });
      setOffer(res.data?.offer || null);
      setClinic(res.data?.clinic || null);
    } catch {
      setOffer(null);
    } finally {
      setLoading(false);
    }
  }, [clinicId, token]);

  useEffect(() => {
    load();
  }, [load]);

  const accept = async () => {
    if (!offer || offer.status !== 'open' || busy) return;
    if (offer.expiresAt && Date.now() > offer.expiresAt) {
      setMsg('انتهت مهلة قبول العرض.');
      return;
    }
    setBusy(true);
    try {
      const acceptOffer = httpsCallable(functions, 'acceptWaitlistOffer');
      const res = await acceptOffer({ clinicId, token });
      if (!res.data?.ok) throw new Error('تعذّر حفظ الموعد');
      await load();
      setMsg('تم حجز الموعد لكِ.');
    } catch (err) {
      setMsg(err.message || 'تعذّر قبول العرض.');
      await load().catch(() => {});
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center">جاري التحميل...</div>;
  if (!offer) return <div className="min-h-screen flex items-center justify-center">العرض غير موجود.</div>;

  const expired = offer.expiresAt && Date.now() > offer.expiresAt;

  return (
    <div dir="rtl" className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-md mx-auto bg-white rounded-3xl p-6 space-y-3">
        <p className="text-xs text-gray-400">{clinic?.name}</p>
        <h1 className="text-xl font-bold">عرض موعد شاغر</h1>
        <p>{offer.service} — {offer.date} {offer.time}</p>
        {offer.expiresAt && <p className="text-xs text-gray-500">المهلة حتى {new Date(offer.expiresAt).toLocaleString('ar')}</p>}
        {msg && <p className="text-sm text-emerald-700">{msg}</p>}
        {offer.status === 'open' && !expired && (
          <button disabled={busy} onClick={accept} className="w-full py-3 rounded-xl bg-pink-500 text-white font-bold disabled:opacity-40">قبول الموعد</button>
        )}
        {(expired || offer.status !== 'open') && !msg && <p className="text-sm text-gray-500">هذا العرض لم يعد متاحاً.</p>}
      </div>
    </div>
  );
};

export default WaitlistOffer;
